// The user's theme, font and font size as JSON - see lib/appearance.js. Null
// until they have chosen, which is different from having chosen the defaults.

exports.up = function (db, Promise) {
    return db.schema.hasColumn('users', 'appearance').then(function (exists) {
        if (exists) return Promise.resolve('Not Required');
        return db.schema.table('users', table => {
            table.string('appearance', 255);
        });
    });
};

exports.down = function (db, Promise) {
    return db.schema.hasColumn('users', 'appearance').then(function (exists) {
        if (!exists) return Promise.resolve('Not Required');
        return db.schema.table('users', table => {
            table.dropColumn('appearance');
        });
    });
};
