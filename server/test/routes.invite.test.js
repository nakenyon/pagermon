process.env.NODE_ENV = 'test';

const chai = require('chai');

const should = chai.should();
chai.use(require('chai-http'));
const nconf = require('nconf');

const server = require('../app');
const db = require('../knex/knex.js');
const mailer = require('../mail/mailer');
const invite = require('../lib/invite');
const csrfAgent = require('./helpers/csrfAgent');

const confFile = './config/config.json';
nconf.file({ file: confFile });
nconf.load();

const realSend = mailer.send;
const realIsConfigured = mailer.isConfigured;
const APIKEY = 'reallylongkeythatneedstobechanged';

// See routes.auth.reset.test.js for why these hooks are inside a describe and
// why the settings are applied after the migrations.
describe('emailed login details for new users', () => {
    let sent;
    let agent;
    let csrfToken;

    beforeEach(async () => {
        sent = [];
        mailer.isConfigured = () => true;
        mailer.send = (conf, message) => { sent.push(message); return Promise.resolve({}); };
        await db.migrate.rollback();
        await db.migrate.latest();
        await db.seed.run();
        await db('protection').del().catch(() => {});
        // Not nconf.set(): every API-key request reloads the config from disk.
        process.env.PAGERMON_URL = 'https://pagermon.test';
        ({ agent, token: csrfToken } = await csrfAgent(server));
    });
    afterEach(async () => {
        mailer.send = realSend;
        mailer.isConfigured = realIsConfigured;
        delete process.env.PAGERMON_URL;
        agent.close();
        await db.migrate.rollback();
    });

    const newUser = extra => Object.assign({
        username: 'newbie', email: 'newbie@example.com', givenname: 'New', role: 'user', status: 'active', invite: true,
    }, extra);
    const create = (body, path) => chai.request(server).post(path || '/api/user/new').set('apikey', APIKEY).send(body);
    const find = () => db('users').where('username', 'newbie').first();
    const passwordFromMail = () => /Temporary password: (\S+)/.exec(sent[0].text)[1];
    async function post(path, body) {
        const res = await agent.post(path).set('X-XSRF-TOKEN', csrfToken).send(body);
        (res.headers['set-cookie'] || []).forEach(cookie => {
            const match = /^XSRF-TOKEN=([^;]*)/.exec(cookie);
            if (match) csrfToken = decodeURIComponent(match[1]);
        });
        return res;
    }
    const login = password => post('/auth/login', { username: 'newbie', password });

    ['/api/user', '/api/user/new'].forEach(path => {
        it(`POST ${path} creates the user and emails the link, username and password`, async () => {
            const res = await create(newUser(), path);
            res.status.should.eql(200);
            const user = await find();
            res.body.should.eql({ status: 'ok', id: user.id, invited: true });
            Number(user.mustchangepw).should.eql(1);
            sent.length.should.eql(1);
            sent[0].to.should.eql('newbie@example.com');
            [sent[0].text, sent[0].html].forEach(body => {
                body.should.contain('https://pagermon.test/');
                body.should.contain('newbie');
                body.should.contain(passwordFromMail());
            });
            user.password.should.not.contain(passwordFromMail());
        });
    });

    it('ignores a password sent with an invite', async () => {
        await create(newUser({ password: 'chosen-by-the-admin' }));
        (await login('chosen-by-the-admin')).status.should.eql(401);
    });

    it('allows nothing but a password change until one is made', async () => {
        await create(newUser());
        const temporary = passwordFromMail();
        const loggedIn = await login(temporary);
        loggedIn.body.redirect.should.eql('/auth/reset');

        for (const path of ['/', '/auth/profile/', '/admin']) {
            const page = await agent.get(path).redirects(0).set('Accept', 'text/html');
            page.status.should.eql(302);
            page.headers.location.should.eql('/auth/reset');
        }
        for (const path of ['/api/messages', '/API/messages', '/auth/profile/me']) {
            (await agent.get(path).set('Accept', 'application/json')).status.should.eql(403);
        }
        (await post('/auth/profile/me', { username: 'newbie' })).status.should.eql(403);
        const form = await agent.get('/auth/reset').set('Accept', 'text/html');
        form.status.should.eql(200);
        form.text.should.contain('mustChangePassword: true');

        (await post('/auth/reset', { currentpassword: temporary, password: temporary })).status.should.eql(400);
        Number((await find()).mustchangepw).should.eql(1);

        const changed = await post('/auth/reset', { currentpassword: temporary, password: 'my-own-password' });
        changed.body.should.eql({ status: 'ok', redirect: '/' });
        Number((await find()).mustchangepw).should.eql(0);
        (await agent.get('/').redirects(0).set('Accept', 'text/html')).status.should.eql(200);
        (await agent.get('/api/messages').set('Accept', 'application/json')).status.should.eql(200);
    });

    it('refuses the temporary password after 7 days, until an admin resets it', async () => {
        await create(newUser());
        sent[0].text.should.contain('expires in 7 days');
        const temporary = passwordFromMail();
        const user = await find();
        const now = Math.floor(Date.now() / 1000);
        Number(user.temppwexpires).should.be.closeTo(now + 7 * 86400, 30);

        const age = seconds => db('users').where('id', user.id).update({ temppwexpires: seconds });
        await age(now - 1);
        const refused = await login(temporary);
        refused.status.should.eql(401);
        refused.body.error.should.contain('expired');
        (await login('wrong-password')).body.error.should.not.contain('expired');

        await chai.request(server).post(`/api/user/${user.id}`).set('apikey', APIKEY)
            .send(newUser({ newpassword: 'reset-by-the-admin' }));
        const again = await login('reset-by-the-admin');
        again.body.redirect.should.eql('/auth/reset');

        // Once they have their own password, nothing expires.
        await post('/auth/reset', { currentpassword: 'reset-by-the-admin', password: 'my-own-password' });
        should.not.exist((await find()).temppwexpires);
        await age(now - 1);
        (await login('my-own-password')).status.should.eql(200);
    });

    it('lets a restricted user log out', async () => {
        await create(newUser());
        await login(passwordFromMail());
        await agent.get('/auth/logout').redirects(0);
        (await agent.get('/').redirects(0).set('Accept', 'text/html')).status.should.eql(200);
    });

    it('does not create the user when the email fails, so it can be retried', async () => {
        const send = mailer.send;
        mailer.send = () => Promise.reject(new Error('connection refused'));
        const res = await create(newUser());
        res.status.should.eql(502);
        res.body.error.should.contain('connection refused');
        should.not.exist(await find());
        mailer.send = send;
        (await create(newUser())).status.should.eql(200);
    });

    it('refuses duplicates, disabled accounts and missing fields without sending', async () => {
        for (const extra of [{ username: 'useractive' }, { email: 'none1@none.com' }, { status: 'disabled' }, { givenname: '' }]) {
            (await create(newUser(extra))).status.should.eql(400);
        }
        sent.length.should.eql(0);
    });

    it('is admin only', async () => {
        (await chai.request(server).post('/api/user/new').send(newUser())).status.should.eql(401);
        should.not.exist(await find());
    });

    it('refuses when email is not configured, and tells the form', async () => {
        const form = () => chai.request(server).get('/api/user/new').set('apikey', APIKEY);
        (await form()).body.canInvite.should.eql(true);
        mailer.isConfigured = () => false;
        (await form()).body.canInvite.should.eql(false);
        (await create(newUser())).status.should.eql(400);
        should.not.exist(await find());
    });

    it('still accepts a password typed by the admin, with no email or forced change', async () => {
        await create(newUser({ invite: false, password: 'typed-by-the-admin' }));
        sent.length.should.eql(0);
        Number((await find()).mustchangepw).should.eql(0);
        (await login('typed-by-the-admin')).body.redirect.should.eql('/');
    });

    it('generates unique passwords that satisfy a long minimum length', () => {
        const conf = { get: () => 30 };
        const made = new Set(Array.from({ length: 200 }, () => invite.temporaryPassword(conf)));
        made.size.should.eql(200);
        made.forEach(p => p.length.should.be.at.least(30));
    });
});
