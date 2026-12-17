import React from 'react';
import ReactDOM from 'react-dom';
import { Config } from 'aurelia-api';
import { TemplatingEngine } from 'aurelia-framework';
import { EventAggregator } from 'aurelia-event-aggregator';
import { RouteRecognizer } from 'aurelia-route-recognizer';
import { Login } from './login';

export class AureliaContent extends React.Component {
    componentDidMount() {
        this.host.innerHTML = '<compose view-model.bind="moduleId" model.bind="model"></compose>';
        try {
            this.root = this.props.aurelia.container.get(TemplatingEngine).enhance({
                container: this.props.aurelia.container.createChild(),
                resources: this.props.aurelia.resources,
                element: this.host,
                bindingContext: { moduleId: this.props.moduleId, model: this.props.model }
            });
        } catch (error) {
            if (this.root) this.dispose(this.root);
            this.root = null;
            this.setState({ error: true });
        }
    }

    componentWillUnmount() {
        if (this.root) this.dispose(this.root);
    }

    dispose(root) {
        root.detached();
        root.unbind();
    }

    render() {
        if (this.state && this.state.error) {
            return <div role="alert">Konten tidak dapat dimuat.</div>;
        }
        return <div ref={element => { this.host = element; }} />;
    }
}

export class ReactShell extends React.Component {
    constructor(props) {
        super(props);
        this.state = { loading: true, authenticated: false, username: '', password: '', error: '', busy: false, draft: '' };
        this.routes = new RouteRecognizer();
        this.routes.add({ path: '/', handler: { moduleId: 'welcome' } });
        this.routes.add({ path: '/welcome', handler: { moduleId: 'welcome' } });
        this.routes.add({ path: '/changepass', handler: { moduleId: 'changepass' } });
        this.routes.add({ path: '/content-form', handler: { moduleId: 'react-content-form' } });
        this.routeChanged = () => this.setState({ path: window.location.hash.slice(1) || '/' });
    }

    componentDidMount() {
        this.active = true;
        this.sessionVersion = 0;
        window.addEventListener('hashchange', this.routeChanged);
        this.authSubscription = this.props.aurelia.container.get(EventAggregator).subscribe('authentication-change', authenticated => {
            if (!authenticated) {
                this.sessionVersion++;
                this.props.session.stop();
                this.setState({ authenticated: false, password: '', draft: '' });
                window.location.hash = '/login';
            } else if (!this.state.authenticated && !this.state.busy) {
                this.restoreSession();
            }
        });
        this.routeChanged();
        this.restoreSession();
    }

    componentWillUnmount() {
        this.active = false;
        window.removeEventListener('hashchange', this.routeChanged);
        this.authSubscription.dispose();
        this.props.session.stop();
    }

    async restoreSession() {
        const version = ++this.sessionVersion;
        try {
            if (!this.props.authService.isAuthenticated()) {
                this.setState({ loading: false, authenticated: false });
                return;
            }
            const result = await this.props.authService.getMe();
            if (!this.active || version !== this.sessionVersion) return;
            const expires = result.data && result.data.expiredDateTime;
            const expiredAt = expires && new Date(expires);
            if (expires && isNaN(expiredAt.getTime())) throw new Error('Invalid session expiration');
            if (expiredAt && expiredAt.getFullYear() > 1 && expiredAt.getTime() <= Date.now()) {
                await this.logout();
                return;
            }
            const profile = await this.props.session.refresh();
            if (!profile) throw new Error('Session refresh failed');
            if (!this.active || version !== this.sessionVersion) return;
            this.props.session.stop();
            this.props.session.start();
            this.setState({ loading: false, authenticated: true, busy: false });
            if (window.location.hash === '#/login') window.location.hash = '/';
        } catch (error) {
            if (this.active && version === this.sessionVersion) await this.logout();
        }
    }

    async login(event) {
        event.preventDefault();
        if (this.state.busy) return;
        const login = new Login(this.props.authService, this.props.aurelia.container.get(Config));
        login.username = this.state.username;
        login.password = this.state.password;
        this.setState({ busy: true, error: '' });
        try {
            await login.login();
            if (!this.active) return;
            if (this.props.authService.isAuthenticated()) {
                this.setState({ password: '' });
                await this.restoreSession();
            } else {
                this.setState({ busy: false, error: login.generalError || login.usernameError || login.passwordError || 'Login gagal.' });
            }
        } catch (error) {
            if (this.active) this.setState({ busy: false, error: 'Login gagal. Silakan coba kembali.' });
        }
    }

    async logout() {
        this.sessionVersion++;
        this.props.session.stop();
        try {
            await this.props.authService.logout();
        } catch (error) {
            if (this.active) this.setState({ error: 'Logout gagal. Silakan coba kembali.', loading: false, busy: false });
            return;
        } finally {
            if (!this.props.authService.isAuthenticated()) {
                if (this.active) this.setState({ loading: false, authenticated: false, busy: false, password: '', draft: '' });
                window.location.hash = '/login';
            }
        }
    }

    navigate(event, path) {
        event.preventDefault();
        window.location.hash = path;
    }

    render() {
        if (this.state.loading) return <div className="container" role="status">Memeriksa session...</div>;
        if (!this.state.authenticated) {
            return <main className="container" style={{ maxWidth: 420, paddingTop: 48 }}>
                <h1>AIS</h1>
                <form onSubmit={event => this.login(event)}>
                    <div className="form-group">
                        <label htmlFor="react-username">Username</label>
                        <input id="react-username" className="form-control" autoComplete="username" required
                            value={this.state.username} onChange={event => this.setState({ username: event.target.value })} />
                    </div>
                    <div className="form-group">
                        <label htmlFor="react-password">Password</label>
                        <input id="react-password" type="password" className="form-control" autoComplete="current-password" required
                            value={this.state.password} onChange={event => this.setState({ password: event.target.value })} />
                    </div>
                    {this.state.error && <p className="text-danger" role="alert">{this.state.error}</p>}
                    <button className="btn btn-primary" disabled={this.state.busy} type="submit">
                        {this.state.busy ? 'Memproses...' : 'Masuk'}
                    </button>
                </form>
            </main>;
        }
        const matches = this.routes.recognize(this.state.path || '/');
        const route = matches && matches[0].handler;
        return <div>
            <nav className="navbar navbar-default">
                <div className="container-fluid" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', minHeight: 50 }}>
                    <a className="navbar-brand" style={{ float: 'none', marginLeft: 0 }} href={window.location.search + '#/'}
                        onClick={event => this.navigate(event, '/')}>AIS</a>
                    <a className="navbar-link" style={{ padding: '15px 12px' }} href={window.location.search + '#/content-form'}
                        onClick={event => this.navigate(event, '/content-form')}>Draf konten</a>
                    <button type="button" className="btn btn-default navbar-btn" style={{ marginLeft: 'auto', flexShrink: 0 }} onClick={() => this.logout()}>
                        <i className="fa fa-sign-out" aria-hidden="true" /> Keluar
                    </button>
                </div>
            </nav>
            <main className="container-fluid">
                {this.state.error && <p className="text-danger" role="alert">{this.state.error}</p>}
                {route ? <AureliaContent key={this.state.path} aurelia={this.props.aurelia} moduleId={route.moduleId}
                    model={Object.assign({}, matches.queryParams, {
                        value: this.state.draft,
                        onSave: value => this.setState({ draft: value })
                    })} /> :
                    <div role="alert">Halaman belum tersedia di mode React. <a href="./">Buka aplikasi lama</a></div>}
            </main>
        </div>;
    }
}

export function mountReactShell(aurelia, authService, session) {
    const host = document.createElement('div');
    host.id = 'react-root';
    document.body.innerHTML = '';
    document.body.appendChild(host);
    ReactDOM.render(<ReactShell aurelia={aurelia} authService={authService} session={session} />, host);
}