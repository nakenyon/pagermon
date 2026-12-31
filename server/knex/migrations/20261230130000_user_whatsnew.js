// The last "What's new" version the user dismissed - see lib/whatsnew.js.

exports.up = function (db, Promise) {
    return db.schema.hasColumn('users', 'whatsnew').then(function (exists) {
        if (exists) return Promise.resolve('Not Required');
        return db.schema.table('users', table => {
            table.string('whatsnew', 32);
        });
    });
};

exports.down = function (db, Promise) {
    return db.schema.hasColumn('users', 'whatsnew').then(function (exists) {
        if (!exists) return Promise.resolve('Not Required');
        return db.schema.table('users', table => {
            table.dropColumn('whatsnew');
        });
    });
};
