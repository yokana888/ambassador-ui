import { AureliaContent, ReactShell } from '../../src/react-shell';
import { ReactContentForm } from '../../src/react-content-form';

describe('React shell integration', () => {
    let shell;
    let authService;
    let session;

    beforeEach(() => {
        authService = {
            isAuthenticated: () => true,
            getMe: () => Promise.resolve({ data: { expiredDateTime: '0001-01-01T00:00:00' } }),
            logout: jasmine.createSpy('logout').and.callFake(() => Promise.resolve())
        };
        session = {
            refresh: jasmine.createSpy('refresh').and.callFake(() => Promise.resolve({ username: 'tester' })),
            start: jasmine.createSpy('start'),
            stop: jasmine.createSpy('stop')
        };
        shell = new ReactShell({ authService, session });
        shell.active = true;
        shell.sessionVersion = 0;
        shell.setState = update => Object.assign(shell.state, update);
    });

    it('restores a valid shared session and starts idle monitoring', done => {
        shell.restoreSession().then(() => {
            expect(shell.state.authenticated).toBe(true);
            expect(session.start).toHaveBeenCalled();
            done();
        }).catch(done.fail);
    });

    it('logs out an expired session before rendering content', done => {
        authService.getMe = () => Promise.resolve({ data: { expiredDateTime: '2000-01-01T00:00:00' } });
        authService.logout.and.callFake(() => {
            authService.isAuthenticated = () => false;
            return Promise.resolve();
        });
        shell.restoreSession().then(() => {
            expect(authService.logout).toHaveBeenCalled();
            expect(session.start).not.toHaveBeenCalled();
            expect(shell.state.authenticated).toBe(false);
            done();
        }).catch(done.fail);
    });

    it('does not restore a session after logout while a profile request is pending', done => {
        let resolveProfile;
        authService.getMe = () => new Promise(resolve => { resolveProfile = resolve; });
        const restoring = shell.restoreSession();
        shell.logout().then(() => {
            resolveProfile({ data: {} });
            return restoring;
        }).then(() => {
            expect(session.start).not.toHaveBeenCalled();
            done();
        }).catch(done.fail);
    });

    it('recognizes password-change query parameters without starting an Aurelia router', () => {
        const matches = shell.routes.recognize('/changepass?Username=tester');
        expect(matches[0].handler.moduleId).toBe('changepass');
        expect(matches.queryParams.Username).toBe('tester');
        expect(shell.routes.recognize('/not-a-pilot-route')).toBeFalsy();
    });

    it('cleans up the enhanced view when React unmounts its host', () => {
        const view = { detached: jasmine.createSpy('detached'), unbind: jasmine.createSpy('unbind') };
        const container = { createChild: () => ({}), get: () => ({ enhance: () => view }) };
        const content = new AureliaContent({ aurelia: { container }, moduleId: 'welcome' });
        content.host = document.createElement('div');
        content.componentDidMount();
        content.componentWillUnmount();
        expect(view.detached).toHaveBeenCalled();
        expect(view.unbind).toHaveBeenCalled();
    });

    it('prevents base-URL navigation when changing the React route', () => {
        const event = { preventDefault: jasmine.createSpy('preventDefault') };
        shell.navigate(event, '/content-form');
        expect(event.preventDefault).toHaveBeenCalled();
        expect(window.location.hash).toBe('#/content-form');
    });

    it('clears the content draft when the session logs out', done => {
        shell.state.draft = 'Private draft';
        authService.logout.and.callFake(() => {
            authService.isAuthenticated = () => false;
            return Promise.resolve();
        });
        shell.logout().then(() => {
            expect(shell.state.draft).toBe('');
            done();
        }).catch(done.fail);
    });

    it('returns form changes to the React callback', () => {
        const onSave = jasmine.createSpy('onSave');
        const form = new ReactContentForm();
        form.activate({ value: 'Before', onSave });
        form.value = 'After';
        form.saveCallback();
        expect(onSave).toHaveBeenCalledWith('After');
    });
});