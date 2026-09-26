process.env.NODE_ENV = 'test';

const assert = require('assert');
const firstboot = require('../lib/firstboot');
const defaults = require('../config/default.json');
const db = require('../knex/knex.js');

describe('First-boot config and default-credential warnings', function () {
    const prod = { NODE_ENV: 'production' };

    it('gives a new install its own session secret and API keys', function () {
        const a = firstboot.freshConfig(defaults, prod);
        const b = firstboot.freshConfig(defaults, prod);
        assert.notEqual(a.global.sessionSecret, defaults.global.sessionSecret);
        assert.notEqual(a.global.sessionSecret, b.global.sessionSecret);
        assert(a.global.sessionSecret.length >= 32);
        a.auth.keys.forEach((k, i) => {
            assert.notEqual(k.key, defaults.auth.keys[i].key);
            assert.equal(k.name, defaults.auth.keys[i].name);
        });
        assert.deepEqual(firstboot.warnings(a, defaults), []);
        // the shipped defaults themselves are untouched
        assert.equal(defaults.auth.keys[0].key, 'reallylongkeythatneedstobechanged');
    });

    it('keeps the example keys under NODE_ENV=test, which the suite logs in with', function () {
        const c = firstboot.freshConfig(defaults, { NODE_ENV: 'test' });
        assert.equal(c.auth.keys[0].key, defaults.auth.keys[0].key);
    });

    it('warns about a config still carrying the published defaults', function () {
        const ws = firstboot.warnings(defaults, defaults);
        assert.equal(ws.length, 1 + defaults.auth.keys.length);
        assert(ws[0].includes('sessionSecret'));
        assert(ws.some(w => w.includes('"example1"')));
        // no secret values are echoed into the log
        ws.forEach(w => assert(!w.includes(defaults.global.sessionSecret) && !w.includes('reallylongkey')));
    });

    it('reports active accounts that still have the default password', async function () {
        await db.migrate.latest();
        await db('users').insert({
            givenname: 'Default', username: 'defaultpw', password: defaults.auth.encPass,
            email: 'defaultpw@none.com', role: 'admin', status: 'active'
        });
        await db('users').insert({
            givenname: 'Default', username: 'defaultpwoff', password: defaults.auth.encPass,
            email: 'defaultpwoff@none.com', role: 'admin', status: 'disabled'
        });
        try {
            const ws = await firstboot.checkUsers(db, defaults);
            assert(ws.some(w => w.includes('"defaultpw"')), ws);
            assert(!ws.some(w => w.includes('"defaultpwoff"')), ws);
        } finally {
            await db('users').whereIn('username', ['defaultpw', 'defaultpwoff']).del();
        }
    });
});
