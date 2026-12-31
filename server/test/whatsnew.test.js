process.env.NODE_ENV = 'test';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const chai = require('chai');
const nconf = require('nconf');
chai.use(require('chai-http'));

const server = require('../app');
const db = require('../knex/knex.js');
const { themes } = require('../lib/appearance');
const { entries } = require('../lib/whatsnew');
const csrfAgent = require('./helpers/csrfAgent');

const USER = { username: 'useractive', password: 'changeme' };
const [latest, previous] = entries.map(e => e.version);
const seen = version => `pagermon_whatsnew=${version}`;
const isOpen = html => /id="whats-new" class="modal-content only-new"/.test(html);
const newCount = html => entries.length - html.split('<div class="seen">').length + 1;
const tokenIn = res => (res.headers['set-cookie'] || [])
    .map(c => /^XSRF-TOKEN=([^;]*)/.exec(c)).filter(Boolean).map(m => decodeURIComponent(m[1]))[0];
const visit = (cookie, url) => chai.request(server).get(url || '/').set('Cookie', cookie || '');

describe("What's new", () => {
    let agents;
    let savedSetting;
    beforeEach(async () => {
        agents = [];
        savedSetting = nconf.get('global:whatsNewPublic');
        nconf.set('global:whatsNewPublic', true);
        await db.migrate.rollback();
        await db.migrate.latest();
        await db.seed.run();
        await db('protection').del().catch(() => {});
    });
    afterEach(async () => {
        nconf.set('global:whatsNewPublic', savedSetting);
        agents.forEach(a => a.close());
        await db.migrate.rollback();
    });

    const saved = async () => (await db('users').where('username', USER.username).first()).whatsnew;
    async function browser(cookies) {
        const { agent, token } = await csrfAgent(server);
        agents.push(agent);
        const res = await agent.post('/auth/login').set('X-XSRF-TOKEN', token).set('Cookie', cookies || '').send(USER);
        assert.equal(res.status, 200);
        const page = await agent.get('/');
        return { agent, page, token: tokenIn(page) };
    }
    const dismiss = (b, version) => b.agent.post('/auth/whatsnew').set('X-XSRF-TOKEN', b.token).send({ version });

    it('has well-formed entries, each for a version in CHANGELOG.md', function () {
        entries.forEach(e => {
            assert(/^[\w.]{1,32}$/.test(e.version), e.version);
            assert(e.changes.length && e.changes.every(c => typeof c === 'string' && c), e.version);
        });
        assert.equal(new Set(entries.map(e => e.version)).size, entries.length);
        const file = path.join(__dirname, '../../CHANGELOG.md');
        if (!fs.existsSync(file)) return this.skip();
        const headings = fs.readFileSync(file, 'utf8').split('\n').filter(l => l.startsWith('# ')).map(l => l.slice(2).trim());
        return entries.forEach(e => assert(headings.includes(e.version), `${e.version} is not in CHANGELOG.md`));
    });

    themes.forEach(theme => {
        it(`opens for a visitor until dismissed, with a footer link, in ${theme}`, async () => {
            const cookie = `pagermon_theme=${encodeURIComponent(theme)}`;
            const first = (await visit(cookie)).text;
            assert(isOpen(first));
            assert.equal(newCount(first), 1);
            const after = (await visit(`${cookie}; ${seen(latest)}`)).text;
            assert(!isOpen(after));
            [first, after].forEach(html => assert(html.includes('id="whats-new-link"')));
            assert(after.includes(entries[entries.length - 1].version));
        });
    });

    [false, undefined].forEach(setting => {
        it(`is only for logged-in users when the visitor setting is ${setting}`, async () => {
            nconf.set('global:whatsNewPublic', setting);
            for (const url of ['/', '/auth/login', '/auth/forgot', '/no-such-page']) {
                for (const theme of themes) {
                    const { text } = await visit(`pagermon_theme=${encodeURIComponent(theme)}`, url);
                    assert(text.includes('id="footer"') || /^Found/.test(text), url);
                    assert(!/whats-?new/i.test(text), `${theme} ${url}`);
                }
            }
            const { page } = await browser();
            assert(isOpen(page.text));
            assert(page.text.includes('id="whats-new-link"'));
        });
    });

    it('shows everything missed since the last dismissed version', async () => {
        assert.equal(newCount((await visit(seen(previous))).text), 1);
        const { text } = await visit(seen(entries[2].version));
        assert(isOpen(text));
        assert.equal(newCount(text), 2);
        assert.equal(newCount((await visit(seen('0.0.1'))).text), 1);
    });

    it('does not open over the login form, but can be opened there', async () => {
        const { text } = await visit('', '/auth/login');
        assert(!isOpen(text));
        assert(text.includes('id="whats-new-link"'));
    });

    it('is dismissed for the account in every browser', async () => {
        const one = await browser();
        const two = await browser();
        assert(isOpen(one.page.text) && isOpen(two.page.text));
        assert.equal((await dismiss(one, latest)).status, 200);
        assert.equal(await saved(), latest);
        assert(!isOpen((await two.agent.get('/')).text));
        assert(!isOpen((await browser()).page.text));
    });

    it('ignores unknown and older versions', async () => {
        const b = await browser();
        for (const bad of ['nope', undefined, ['x'], { a: 1 }]) await dismiss(b, bad);
        assert.equal(await saved(), null);
        await dismiss(b, latest);
        await dismiss(b, previous);
        assert.equal(await saved(), latest);
    });

    it('carries a dismissal while logged out over to the account', async () => {
        assert(!isOpen((await browser(seen(latest))).page.text));
        assert.equal(await saved(), latest);
        await browser(seen(previous));
        assert.equal(await saved(), latest);
    });

    it('refuses visitors and requests without a token', async () => {
        const { agent, token } = await csrfAgent(server);
        agents.push(agent);
        assert.equal((await dismiss({ agent, token }, latest)).status, 401);
        const b = await browser();
        assert.equal((await b.agent.post('/auth/whatsnew').send({ version: latest })).status, 403);
    });
});
