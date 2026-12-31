process.env.NODE_ENV = 'test';

// Filtering the message list by several aliases at once.

const chai = require('chai');

chai.should();
chai.use(require('chai-http'));

const fs = require('fs');
const path = require('path');
const nconf = require('nconf');

nconf.file({ file: './config/config.json' });
nconf.load();

const passportStub = require('passport-stub');
const server = require('../app');
const db = require('../knex/knex.js');

passportStub.install(server);

const THEMES = path.join(__dirname, '..', 'themes');

function setting(key, value) {
        nconf.set(key, value);
        nconf.save();
}

describe('Filtering by several aliases', () => {
        beforeEach(async () => {
                setting('messages:apiSecurity', false);
                setting('messages:HideCapcode', false);
                await db.migrate.rollback();
                await db.migrate.latest();
                await db.seed.run();
                await db('messages').del();
                await db('capcodes').del();
                const alias = (id, ignore, system) => ({
                        id, address: `100000${id}`, alias: `Station ${id}`, agency: 'FIRE', icon: 'fire', color: 'red', ignore, system_id: system,
                });
                await db('capcodes').insert(alias(1, 0, 1));
                await db('capcodes').insert(alias(2, 0, 1));
                await db('capcodes').insert(alias(3, 0, 2));
                await db('capcodes').insert(alias(4, 1, 1));
                const message = (id, aliasId, system, text) => ({
                        id, address: '1', message: text, source: 'x', timestamp: 1700000000 + id, alias_id: aliasId, system_id: system,
                });
                await db('messages').insert(message(1, 1, 1, 'alarm one'));
                await db('messages').insert(message(2, 2, 1, 'alarm two'));
                await db('messages').insert(message(3, 3, 2, 'alarm three'));
                await db('messages').insert(message(4, null, 1, 'alarm nobody'));
                await db('messages').insert(message(5, 1, 1, 'drill one'));
        });
        afterEach(async () => {
                setting('messages:apiSecurity', false);
                await db.migrate.rollback();
                passportStub.logout();
        });

        const get = url => chai.request(server).get(url);
        const ids = res => res.body.messages.map(m => m.id);

        ['messages', 'messageSearch'].forEach(route => {
                it(`${route} returns every alias asked for, and only those`, async () => {
                        ids(await get(`/api/${route}?alias=1`)).should.eql([5, 1]);
                        ids(await get(`/api/${route}?alias=1,3`)).should.eql([5, 3, 1]);
                });

                it(`${route} counts and pages the filtered list`, async () => {
                        const res = await get(`/api/${route}?alias=1,3&limit=2&page=2`);
                        ids(res).should.eql([1]);
                        res.body.init.msgCount.should.eql(3);
                        res.body.init.pageCount.should.eql(2);
                });

                it(`${route} combines aliases with the system filter`, async () => {
                        ids(await get(`/api/${route}?alias=1,3&system=2`)).should.eql([3]);
                });

                it(`${route} matches nothing when the aliases given are not ids`, async () => {
                        ids(await get(`/api/${route}?alias=nonsense`)).should.eql([]);
                });
        });

        it('keeps the alias filter while searching for text', async () => {
                ids(await get('/api/messageSearch?q=alarm&alias=1,2')).should.eql([2, 1]);
        });

        it('lists aliases without their capcodes, leaving ignored ones out', async () => {
                const res = await get('/api/aliases');
                res.status.should.eql(200);
                res.body.map(a => a.id).sort().should.eql([1, 2, 3]);
                Object.keys(res.body[0]).sort().should.eql(['agency', 'alias', 'id', 'system_id', 'system_label', 'system_name']);
        });

        it('keeps the alias list from visitors when a login is required', async () => {
                setting('messages:apiSecurity', true);
                const messages = await get('/api/messages').redirects(0);
                const res = await get('/api/aliases').redirects(0);
                res.status.should.eql(messages.status);
                res.status.should.not.eql(200);
        });

        it('is offered by every theme, and carried along by its search box', () => {
                fs.readdirSync(THEMES).filter(t => t !== '_shared').forEach(theme => {
                        const read = file => fs.readFileSync(path.join(THEMES, theme, 'views', file), 'utf8');
                        read('index.ejs').should.contain('_shared/partials/aliasfilter.ejs', theme);
                        read('global/search.ejs').should.contain('name="alias"', theme);
                });
        });
});
