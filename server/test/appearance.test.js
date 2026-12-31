process.env.NODE_ENV = 'test';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const chai = require('chai');
const chaiHttp = require('chai-http');
const nconf = require('nconf');

const server = require('../app');
const appearance = require('../lib/appearance');

chai.use(chaiHttp);

const get = (url, cookie) => {
    const req = chai.request(server).get(url);
    return cookie ? req.set('Cookie', cookie) : req;
};
const themeOf = html => decodeURIComponent(/style\.css\?v=[^&]*&(?:amp;|#38;)?t=([^"]*)"/.exec(html.replace(/&amp;/g, '&'))[1]);

describe('Per-visitor appearance', function () {
    let savedTheme;
    before(function () { savedTheme = nconf.get('global:theme'); });
    afterEach(function () { nconf.set('global:theme', savedTheme); });

    it('uses the configured theme without a cookie, and follows it without a restart', async function () {
        nconf.set('global:theme', 'Dark');
        assert.equal(themeOf((await get('/auth/login')).text), 'Dark');
        nconf.set('global:theme', 'default');
        assert.equal(themeOf((await get('/auth/login')).text), 'default');
    });

    appearance.themes.forEach(theme => {
        it(`serves ${theme}'s pages and files to a visitor who picked it`, async function () {
            const cookie = `pagermon_theme=${encodeURIComponent(theme)}`;
            const page = await get('/auth/login', cookie);
            assert.equal(page.status, 200);
            assert.equal(themeOf(page.text), theme);
            assert(page.text.includes(`<option value="${theme}" selected>`));
            const css = await get('/stylesheets/style.css', cookie).buffer(true);
            assert.equal(css.text, fs.readFileSync(path.join(appearance.THEMES_DIR, theme, 'public/stylesheets/style.css'), 'utf8'));
        });
    });

    it("names the current theme's own font in the font menu", async function () {
        const expected = { default: 'Roboto', Dark: 'Roboto', 'Compact Default': 'Roboto', 'Compact Dark': 'IBM Plex Sans', Dracula: 'Hack' };
        for (const theme of appearance.themes) {
            const { text } = await get('/auth/login', `pagermon_theme=${encodeURIComponent(theme)}; pagermon_font=inter`);
            assert(text.includes(`<option value="">Theme default (${expected[theme]})</option>`), theme);
        }
    });

    it('ignores unknown themes and path traversal', async function () {
        nconf.set('global:theme', 'default');
        for (const bad of ['nope', '_shared', '../../config', '%2e%2e%2f%2e%2e', '%E0%A4%A', '__proto__']) {
            const res = await get('/auth/login', `pagermon_theme=${bad}; pagermon_font=${bad}; pagermon_fontsize=${bad}`);
            assert.equal(res.status, 200, bad);
            assert.equal(themeOf(res.text), 'default', bad);
            assert(!res.text.includes('PagerMon User Font'), bad);
        }
    });

    it('falls back to the default theme when the configured one is not installed', async function () {
        nconf.set('global:theme', 'removed-theme');
        assert.equal(themeOf((await get('/auth/login')).text), 'default');
    });

    it("does not revalidate one theme's file as another's", async function () {
        const url = '/stylesheets/textAngular.css';
        const dark = await get(url, 'pagermon_theme=Dark');
        assert(/private/.test(dark.headers['cache-control']));
        const revalidate = theme => get(url, `pagermon_theme=${theme}`).set('If-None-Match', dark.headers.etag);
        assert.equal((await revalidate('Dark')).status, 304);
        assert.equal((await revalidate('default')).status, 200);
    });

    appearance.fonts.forEach(font => {
        it(`offers ${font.name} with its files and licence bundled`, async function () {
            const page = await get('/auth/login', `pagermon_font=${font.id}`);
            for (const weight of ['regular', 'bold']) {
                const url = `/fonts/${font.id}-${weight}.woff2`;
                assert(page.text.includes(url));
                assert.equal((await get(url)).status, 200, url);
            }
            const dir = path.join(appearance.THEMES_DIR, '_shared/public/fonts');
            assert(fs.readdirSync(dir).some(f => f.startsWith(`${font.id}-LICENSE`)));
        });
    });

    it('scales text to the chosen size, and leaves it alone otherwise', async function () {
        const scaled = /body, \.btn[^{]*\{ font-size: ([\d.]+)px/;
        assert(!scaled.test((await get('/auth/login')).text));
        assert(!scaled.test((await get('/auth/login', 'pagermon_fontsize=9000')).text));
        for (const size of appearance.sizes) {
            const { text } = await get('/auth/login', `pagermon_fontsize=${size}`);
            assert.equal(Number(scaled.exec(text)[1]), Math.round(size * 4 / 3 * 100) / 100);
            assert(text.includes(`<option value="${size}" selected>`));
        }
    });

    it('themes the error page raised before cookies are parsed', async function () {
        const res = await chai.request(server).post('/auth/login')
            .set('Content-Type', 'application/json').set('Cookie', 'pagermon_theme=Dracula').send('{not json');
        assert.equal(res.status, 400);
        assert.equal(themeOf(res.text), 'Dracula');
    });
});
