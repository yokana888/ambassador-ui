require('babel-polyfill');
const jsdom = require('jsdom');
const document = jsdom.jsdom('<html><body></body></html>', { url: 'http://localhost/' });
global.window = document.defaultView;
global.document = document;
global.navigator = window.navigator;
global.Element = window.Element;
global.HTMLElement = window.HTMLElement;
global.SVGElement = window.SVGElement || window.Element;
Object.getOwnPropertyNames(window).filter(name => !(name in global)).forEach(name => {
	Object.defineProperty(global, name, Object.getOwnPropertyDescriptor(window, name));
});
require.extensions['.css'] = () => {};
require('babel-register')({ plugins: ['transform-decorators-legacy', 'transform-class-properties'] });
require('./unit/setup');
const Jasmine = require('jasmine');
const runner = new Jasmine();
runner.loadConfig({ spec_dir: '.', spec_files: ['test/unit/react-shell.spec.js'], random: false });
runner.execute();