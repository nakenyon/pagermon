process.env.NODE_ENV = 'test';
const assert = require('assert');
const fs = require('fs');
const knex = require('knex');
const uuid = require('node-uuid');
const chai = require('chai');
chai.use(require('chai-http'));
const nconf = require('nconf');
const passportStub = require('passport-stub');
const app = require('../app');
const appDb = require('../knex/knex');
const { themes } = require('../lib/appearance');
const readerhealth = require('../lib/readerhealth');
const config = require('../lib/readerhealthconfig');
const clientstatus = require('../lib/clientstatus');
const csrfAgent = require('./helpers/csrfAgent');

describe('Client status (isolated database and clock)', function () {
    let db, values, conf, now, sent, keyA, keyB, dest, health, clients, importing;
    const start = () => {
        health = readerhealth.create(db, conf, { now: () => now, send: async (c, d, m) => sent.push(m) });
        clients = clientstatus.create(db, conf, health, { now: () => now, importing: async () => importing });
    };
    const minute = async () => { await clients.check(); await health.tick(); };
    // Runs the checker each minute, as cron does.
    const pass = async minutes => { for (let i = 0; i < minutes; i++) { now += 60; await minute(); } };
    const names = async () => (await clients.offline()).map(c => c.name);
    beforeEach(async function () {
        db = knex({ client: 'sqlite3', connection: { filename: ':memory:' }, useNullAsDefault: true, pool: { min: 1, max: 1 } });
        await require('../knex/migrations/20260816120000_reader_health').up(db);
        await require('../knex/migrations/20261230140000_client_status').up(db);
        await db.schema.createTable('users', t => { t.integer('id').primary(); t.string('email'); });
        await db('users').insert({ id: 1, email: 'one@example.com' });
        now = 100000; sent = []; importing = false;
        keyA = uuid.v4(); keyB = uuid.v4(); dest = uuid.v4();
        values = {
            'global:monitorName': 'Test',
            'auth:keys': [{ id: keyA, key: 'secretA', name: 'Key A' }, { id: keyB, key: 'secretB', name: 'Key B' }],
            readerHealth: { destinations: [{ id: dest, type: 'email', name: 'Ops', userIds: [1] }], monitors: [], clientDestinationIds: [dest] }
        };
        conf = { get: key => values[key] };
        start();
    });
    afterEach(() => db.destroy());

    it('has a migration that can be repeated and rolled back', async function () {
        const migration = require('../knex/migrations/20261230140000_client_status');
        await migration.up(db);
        await migration.down(db);
        assert.equal(await db.schema.hasTable('client_status'), false);
        assert.equal(await db.schema.hasColumn('reader_incidents', 'type'), false);
    });
    it('tolerates one missed check-in and reports the second, once', async function () {
        await clients.record(keyA, 'NORTH');
        await pass(9);
        await clients.record(keyA, 'NORTH'); // one missed at 5 minutes
        const last = now;
        await pass(11);
        assert.deepEqual(await names(), []);
        await pass(1);
        assert.deepEqual(await clients.offline(), [{ name: 'NORTH', since: last }]);
        await pass(60);
        assert.equal(sent.length, 1);
        assert(sent[0].title.includes('Client offline: NORTH'));
        assert(!JSON.stringify(sent).includes('secretA'));
    });
    it('clears and sends one recovery when the client is back, then can fail again', async function () {
        await clients.record(keyA, 'NORTH');
        await pass(12);
        await clients.record(keyA, 'NORTH');
        assert.deepEqual(await names(), []);
        await minute(); await minute();
        assert.equal(sent.length, 2);
        assert(sent[1].title.includes('Client back online: NORTH'));
        await pass(12);
        assert.equal(sent.length, 3);
    });
    it('tells clients apart by key and identifier', async function () {
        for (const c of [[keyA, 'NORTH'], [keyA, 'SOUTH'], [keyB, 'NORTH']]) await clients.record(...c);
        await pass(6);
        await clients.record(keyA, 'NORTH');
        await pass(6);
        assert.deepEqual((await names()).sort(), ['NORTH', 'SOUTH']);
        assert.equal((await clients.list()).filter(c => c.offline).length, 2);
    });
    it('gives clients the full time after a restart, without forgetting a known outage', async function () {
        await clients.record(keyA, 'NORTH');
        await pass(12);
        await clients.record(keyB, 'SOUTH');
        now += 7200;
        start();
        await pass(11);
        assert.deepEqual(await names(), ['NORTH']);
        await pass(1);
        assert.deepEqual(await names(), ['NORTH', 'SOUTH']);
        assert.equal(sent.length, 2);
    });
    it('does not report clients that are refused during an import', async function () {
        await clients.record(keyA, 'NORTH');
        importing = true; await pass(60);
        importing = false; await pass(11);
        assert.deepEqual(await names(), []);
        await pass(1);
        assert.deepEqual(await names(), ['NORTH']);
    });
    it('shows the banner without alerts when no destination is selected', async function () {
        delete values.readerHealth.clientDestinationIds;
        await clients.record(keyA, 'NORTH');
        await pass(12);
        assert.deepEqual(await names(), ['NORTH']);
        assert.equal(sent.length, 0);
        assert.equal((await health.status()).incidents[0].type, 'client');
    });
    it('uses the display name, and never reports a muted client', async function () {
        await clients.record(keyA, 'NORTH');
        const [{ id }] = await clients.list();
        assert.equal(await clients.update(id, { name: ' North County ' }), true);
        await pass(12);
        assert.deepEqual(await names(), ['North County']);
        await clients.update(id, { muted: true });
        assert.deepEqual(await names(), []);
        await clients.record(keyA, 'NORTH');
        await pass(30);
        assert.deepEqual(await names(), []);
        assert.equal(sent.length, 1);
        await clients.update(id, { muted: false });
        await pass(1);
        assert.deepEqual(await names(), ['North County']);
        assert.equal(await clients.update('nope', { muted: true }), false);
    });
    it('forgets a client that is removed or whose API key is deleted', async function () {
        await clients.record(keyA, 'NORTH'); await clients.record(keyB, 'SOUTH');
        await pass(12);
        const north = (await clients.list()).find(c => c.identifier === 'NORTH');
        assert.equal(await clients.remove(north.id), true);
        values['auth:keys'] = [];
        await pass(1);
        assert.deepEqual(await clients.list(), []);
        assert.equal(await db('reader_incidents').where('status', 'open').first(), undefined);
    });
    it('falls back to the key name without an identifier, and limits long ones', async function () {
        await clients.record(keyA, undefined);
        await clients.record(keyB, 'x'.repeat(500));
        await pass(12);
        assert.deepEqual((await names()).sort(), ['Key A', 'x'.repeat(64)]);
    });
    it('validates the alert destinations', async function () {
        const settings = extra => ({ auth: { keys: [] }, readerHealth: Object.assign({ destinations: [{ id: dest, type: 'email', name: 'Ops', userIds: [1] }], monitors: [] }, extra) });
        await config.prepare(settings(), {}, db);
        await assert.rejects(config.prepare(settings({ clientDestinationIds: [uuid.v4()] }), {}, db), /Unknown notification/);
        await assert.rejects(config.prepare(settings({ clientDestinationIds: 'x' }), {}, db), /Unknown notification/);
        await assert.rejects(config.prepare(settings({ clientDestinationIds: [dest] }), {}, db), /enable Email/);
    });
});

describe('Client status HTTP', function () {
    let original, keyId, agents;
    beforeEach(async function () {
        passportStub.install(app);
        passportStub.logout();
        await appDb.migrate.latest();
        await appDb.seed.run();
        original = fs.readFileSync('./config/config.json', 'utf8');
        const settings = JSON.parse(original);
        keyId = uuid.v4(); agents = [];
        settings.auth.keys = [{ id: keyId, name: 'Client test', key: 'client-test-secret' }];
        settings.messages.apiSecurity = false;
        fs.writeFileSync('./config/config.json', JSON.stringify(settings)); nconf.load();
    });
    afterEach(async function () {
        agents.forEach(a => a.close());
        passportStub.logout();
        passportStub.uninstall();
        fs.writeFileSync('./config/config.json', original); nconf.load();
        await appDb.migrate.rollback();
    });
    const beat = (key, body) => chai.request(app).post('/api/heartbeat').set('apikey', key).type('form').send(body || { identifier: 'NORTH' });
    const get = url => chai.request(app).get(url);

    it('records a check-in only with a valid API key', async function () {
        assert.equal((await beat('client-test-secret')).status, 200);
        const rows = await appDb('client_status').select('*');
        assert.equal(rows.length, 1);
        assert.equal(rows[0].key_id, keyId);
        assert.equal(rows[0].identifier, 'NORTH');
        assert.equal((await beat('wrong')).status, 401);
        passportStub.login({ username: 'admin', role: 'admin' });
        assert.equal((await chai.request(app).post('/api/heartbeat').send({ identifier: 'X' })).status, 400);
        assert.equal((await appDb('client_status').select('*')).length, 1);
    });

    it('shows the banner to the chosen audience only', async function () {
        await beat('client-test-secret');
        await appDb('client_status').update({ offline_since: 12345 });
        const people = { visitor: null, user: { username: 'u', role: 'user' }, admin: { username: 'a', role: 'admin' } };
        const expected = { undefined: 'user admin', users: 'user admin', everyone: 'visitor user admin', admins: 'admin', nobody: '', junk: 'user admin' };
        for (const setting of Object.keys(expected)) {
            nconf.set('global:clientBanner', setting === 'undefined' ? undefined : setting);
            for (const who of Object.keys(people)) {
                if (people[who]) passportStub.login(people[who]); else passportStub.logout();
                const allowed = expected[setting].split(' ').includes(who);
                const res = await get('/clientStatus');
                assert.equal(res.status, allowed ? 200 : 403, `${setting} ${who}`);
                if (allowed) assert.deepEqual(res.body, [{ name: 'NORTH', since: 12345 }]);
                for (const theme of themes) {
                    const page = await get('/').set('Cookie', `pagermon_theme=${encodeURIComponent(theme)}`);
                    assert.equal(page.text.includes('id="client-banner"'), allowed, `${setting} ${who} ${theme}`);
                }
            }
        }
    });

    it('lets only a logged-in admin, with a CSRF token, manage clients', async function () {
        await beat('client-test-secret');
        const [{ id }] = await appDb('client_status').select('id');
        assert.equal((await get('/admin/clients')).status, 403);
        assert.equal((await get('/admin/clients').set('apikey', 'client-test-secret')).status, 403);
        passportStub.login({ username: 'u', role: 'user' });
        assert.equal((await get('/admin/clients')).status, 403);
        passportStub.logout();
        const { agent, token } = await csrfAgent(app);
        agents.push(agent);
        passportStub.login({ username: 'a', role: 'admin' });
        const list = (await agent.get('/admin/clients')).body;
        assert.deepEqual(list.map(c => [c.identifier, c.key, c.offline]), [['NORTH', 'Client test', false]]);
        assert.equal((await agent.post(`/admin/clients/${id}`).send({ muted: true })).status, 403);
        const send = req => req.set('X-XSRF-TOKEN', token);
        assert.equal((await send(agent.post(`/admin/clients/${id}`)).send({ muted: true, name: 'North', key_id: 'x' })).status, 200);
        const row = await appDb('client_status').first();
        assert.deepEqual([row.muted, row.name, row.key_id], [1, 'North', keyId]);
        assert.equal((await send(agent.delete(`/admin/clients/${id}`))).status, 200);
        assert.equal((await send(agent.delete(`/admin/clients/${id}`))).status, 404);
    });
});
