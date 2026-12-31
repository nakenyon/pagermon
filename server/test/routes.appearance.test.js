process.env.NODE_ENV = 'test';

const assert = require('assert');
const chai = require('chai');
chai.use(require('chai-http'));
const nconf = require('nconf');

const server = require('../app');
const db = require('../knex/knex.js');
const csrfAgent = require('./helpers/csrfAgent');

const USER = { username: 'useractive', password: 'changeme' };
const themeOf = html => decodeURIComponent(/style\.css\?v=[^&]*&t=([^"]*)"/.exec(html.replace(/&amp;/g, '&'))[1]);
const tokenIn = res => (res.headers['set-cookie'] || [])
    .map(c => /^XSRF-TOKEN=([^;]*)/.exec(c)).filter(Boolean).map(m => decodeURIComponent(m[1]))[0];

describe('appearance saved to the account', () => {
    let agents;
    let savedTheme;

    beforeEach(async () => {
        agents = [];
        savedTheme = nconf.get('global:theme');
        nconf.set('global:theme', 'default');
        await db.migrate.rollback();
        await db.migrate.latest();
        await db.seed.run();
        await db('protection').del().catch(() => {});
    });
    afterEach(async () => {
        nconf.set('global:theme', savedTheme);
        agents.forEach(a => a.close());
        await db.migrate.rollback();
    });

    const saved = async () => {
        const { appearance: value } = await db('users').where('username', USER.username).first();
        return value && JSON.parse(value);
    };
    // One browser: its own cookies and session. Returns the token a page gives it.
    async function browser(cookies) {
        const { agent, token } = await csrfAgent(server);
        agents.push(agent);
        const res = await agent.post('/auth/login').set('X-XSRF-TOKEN', token).set('Cookie', cookies || '').send(USER);
        assert.equal(res.status, 200);
        const page = await agent.get('/');
        return { agent, page, token: tokenIn(page) };
    }
    const save = (b, choice) => b.agent.post('/auth/appearance').set('X-XSRF-TOKEN', b.token).send(choice);

    it('applies in another browser, to pages, files and existing sessions', async () => {
        const one = await browser();
        const two = await browser();
        assert.equal((await save(one, { theme: 'Dracula', font: 'inter', size: '12' })).status, 200);
        assert.deepEqual(await saved(), { theme: 'Dracula', font: 'inter', size: 12 });
        for (const b of [two, await browser()]) {
            const { text } = await b.agent.get('/');
            assert.equal(themeOf(text), 'Dracula');
            assert(text.includes('/fonts/inter-regular.woff2'));
            assert(text.includes('<option value="12" selected>'));
            assert(text.includes('Saved to your account.'));
            const css = await b.agent.get('/stylesheets/style.css');
            assert(css.headers.etag.includes('Dracula'));
        }
    });

    it("does not affect visitors or other users", async () => {
        await save(await browser(), { theme: 'Dracula' });
        const visitor = await chai.request(server).get('/auth/login');
        assert.equal(themeOf(visitor.text), 'default');
        assert(visitor.text.includes('Saved in this browser only.'));
        const others = await db('users').whereNot('username', USER.username);
        assert(others.length && others.every(u => u.appearance === null));
    });

    it("takes on the browser's choice at the first login only", async () => {
        const first = await browser('pagermon_theme=Dark; pagermon_fontsize=11');
        assert.deepEqual(await saved(), { theme: 'Dark', font: null, size: 11 });
        assert.equal(themeOf(first.page.text), 'Dark');
        await browser('pagermon_theme=Dracula');
        assert.equal((await saved()).theme, 'Dark');
    });

    it('leaves the account unset when the browser has no valid choice', async () => {
        await browser('pagermon_theme=../../config');
        assert.equal(await saved(), null);
    });

    it('prefers an account set to the site default over the cookie', async () => {
        await save(await browser(), { theme: '', font: '', size: '' });
        const b = await browser('pagermon_theme=Dracula');
        assert.equal(themeOf((await b.agent.get('/').set('Cookie', 'pagermon_theme=Dracula')).text), 'default');
        assert.deepEqual(await saved(), { theme: null, font: null, size: null });
    });

    it('stores only known values, and survives a damaged column', async () => {
        const b = await browser();
        await save(b, { theme: '../../config', font: ['inter'], size: 9000, role: 'admin' });
        assert.deepEqual(await saved(), { theme: null, font: null, size: null });
        await db('users').where('username', USER.username).update({ appearance: '{broken' });
        const page = await b.agent.get('/');
        assert.equal(page.status, 200);
        assert.equal(themeOf(page.text), 'default');
    });

    it('refuses visitors and requests without a token', async () => {
        const { agent, token } = await csrfAgent(server);
        agents.push(agent);
        assert.equal((await save({ agent, token }, { theme: 'Dark' })).status, 401);
        const b = await browser();
        assert.equal((await b.agent.post('/auth/appearance').send({ theme: 'Dark' })).status, 403);
        assert.equal(await saved(), null);
    });

    it('works while a temporary password is waiting to be changed', async () => {
        const b = await browser();
        await db('users').where('username', USER.username).update({ mustchangepw: 1 });
        assert.equal((await save(b, { theme: 'Dark' })).status, 200);
        assert.equal(themeOf((await b.agent.get('/auth/reset')).text), 'Dark');
    });
});
