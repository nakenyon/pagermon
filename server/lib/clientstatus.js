// Which clients are up. Each one checks in every 5 minutes (client/reader.js) and
// counts as offline once two check-ins in a row are missed.
//
// Unlike Reader Health, which watches for pages, this is not fooled by a quiet
// paging network, but says nothing about reception. Clients appear by checking in,
// so ones too old to do so are never reported.
const uuid = require('node-uuid');
const config = require('./readerhealthconfig');
const logger = require('../log');

const INTERVAL = 5 * 60;
// Two intervals, plus a minute so a slightly late check-in is not a missed one.
const OFFLINE_AFTER = 2 * INTERVAL + 60;
const AUDIENCES = ['users', 'everyone', 'admins', 'nobody'];

function create(db, conf, health, options) {
    options = options || {};
    const clock = options.now || (() => Math.floor(Date.now() / 1000));
    const importing = options.importing || (() => Promise.resolve(false));
    // No check-ins could arrive before this moment: the server was down, or was
    // refusing them during an import. Clients get the full time from here.
    let listeningSince = clock();

    const keys = () => conf.get('auth:keys') || [];
    function label(row) {
        const key = keys().find(k => k.id === row.key_id);
        return row.name || row.identifier || (key && key.name) || 'Client';
    }

    async function record(keyId, identifier) {
        const now = clock();
        const who = { key_id: keyId, identifier: String(identifier || '').trim().slice(0, 64) };
        await health.serial(() => db.transaction(async trx => {
            const row = await trx('client_status').where(who).first();
            if (!row) {
                await trx('client_status').insert(Object.assign({ id: uuid.v4(), last_seen: now }, who));
                return;
            }
            await health.recoverIncident(trx, row.incident_id, now);
            await trx('client_status').where('id', row.id).update({ last_seen: now, offline_since: null, incident_id: null });
        }));
    }

    async function forget(trx, row) {
        await health.cancel(trx, row.incident_id, clock());
        await trx('client_status').where('id', row.id).del();
    }

    // Run every minute. Never rejects.
    async function check() {
        try {
            const now = clock();
            if (await importing()) {
                listeningSince = now;
                return;
            }
            await health.serial(() => db.transaction(async trx => {
                for (const row of await trx('client_status').select('*')) {
                    // Deleting its API key is how a client is retired.
                    if (!keys().some(k => k.id === row.key_id)) {
                        await forget(trx, row);
                        continue;
                    }
                    const last = Number(row.last_seen);
                    if (row.muted || row.offline_since || now - Math.max(last, listeningSince) <= OFFLINE_AFTER) continue;
                    const incident = await health.openIncident(trx, {
                        type: 'client', key_id: row.key_id, reader_name: label(row),
                        last_received: last, started_at: last + OFFLINE_AFTER
                    }, { destinationIds: config.health({ readerHealth: conf.get('readerHealth') }).clientDestinationIds || [], recoveryUserIds: [] }, now);
                    await trx('client_status').where('id', row.id).update({ offline_since: last, incident_id: incident });
                    logger.main.warn('Client offline: ' + label(row));
                }
            }));
        } catch (err) {
            logger.main.error('Client status check failed: ' + err);
        }
    }

    // For the admin page.
    async function list() {
        const rows = await db('client_status').select('*');
        return rows.map(row => ({
            id: row.id,
            name: row.name || '',
            identifier: row.identifier,
            key: (keys().find(k => k.id === row.key_id) || {}).name || '',
            lastSeen: Number(row.last_seen),
            muted: !!row.muted,
            offline: !!row.offline_since
        })).sort((a, b) => (a.name || a.identifier).localeCompare(b.name || b.identifier));
    }

    // For the banner.
    async function offline() {
        const rows = await db('client_status').whereNotNull('offline_since').where('muted', 0).orderBy('offline_since');
        return rows.map(row => ({ name: label(row), since: Number(row.offline_since) }));
    }

    // Both resolve to false if there is no such client.
    function update(id, changes) {
        return health.serial(() => db.transaction(async trx => {
            const row = await trx('client_status').where('id', id).first();
            if (!row) return false;
            const set = {};
            if (typeof changes.name === 'string') set.name = changes.name.trim().slice(0, 100) || null;
            if (typeof changes.muted === 'boolean') {
                set.muted = changes.muted ? 1 : 0;
                if (changes.muted) {
                    await health.cancel(trx, row.incident_id, clock());
                    // If still away when unmuted, the next check reports it again.
                    Object.assign(set, { offline_since: null, incident_id: null });
                }
            }
            if (Object.keys(set).length) await trx('client_status').where('id', id).update(set);
            return true;
        }));
    }
    function remove(id) {
        return health.serial(() => db.transaction(async trx => {
            const row = await trx('client_status').where('id', id).first();
            if (!row) return false;
            await forget(trx, row);
            return true;
        }));
    }

    return { record, check, list, offline, update, remove };
}

// Who sees the banner: global:clientBanner, by default anyone logged in.
function canSeeBanner(req, conf) {
    const setting = conf.get('global:clientBanner');
    const audience = AUDIENCES.includes(setting) ? setting : 'users';
    if (audience === 'nobody') return false;
    if (audience === 'everyone') return true;
    const user = req.isAuthenticated && req.isAuthenticated() && req.user;
    return !!user && (audience === 'users' || user.role === 'admin');
}

let singleton;
function instance() {
    if (!singleton) {
        singleton = create(require('../knex/knex'), require('nconf'), require('./readerhealth').instance(), {
            importing: () => require('./maintenance').activeImportJob()
        });
    }
    return singleton;
}
module.exports = { create, instance, canSeeBanner, OFFLINE_AFTER };
