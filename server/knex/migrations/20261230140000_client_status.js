// Clients that check in with the server - see lib/clientstatus.js. Their outages
// share Reader Health's incident and delivery tables, told apart by `type`.
exports.up = async function (db) {
    if (!await db.schema.hasTable('client_status')) {
        await db.schema.createTable('client_status', t => {
            t.string('id', 36).primary();
            t.string('key_id', 36).notNullable();
            // What the client calls itself, i.e. its PAGERMON_IDENTIFIER.
            t.string('identifier', 64).notNullable();
            t.string('name', 100);
            t.integer('muted').notNullable().defaultTo(0);
            t.bigInteger('last_seen').notNullable();
            // Set while offline, to the last check-in before the outage.
            t.bigInteger('offline_since');
            t.string('incident_id', 36);
            t.unique(['key_id', 'identifier'], 'client_status_unique');
        });
    }
    if (!await db.schema.hasColumn('reader_incidents', 'type')) {
        await db.schema.table('reader_incidents', t => { t.string('type', 12).notNullable().defaultTo('silence'); });
    }
};

exports.down = async function (db) {
    await db.schema.dropTableIfExists('client_status');
    if (await db.schema.hasColumn('reader_incidents', 'type')) {
        await db('reader_incidents').where('type', 'client').del();
        await db.schema.table('reader_incidents', t => { t.dropColumn('type'); });
    }
};
