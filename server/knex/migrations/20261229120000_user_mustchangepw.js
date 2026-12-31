// Set on accounts created with an emailed temporary password. While it is set,
// middleware/mustchangepassword.js lets the user do nothing but choose their own.
// temppwexpires (unix seconds) is when that temporary password stops working.

exports.up = function (db, Promise) {
    return db.schema.hasColumn('users', 'mustchangepw').then(function (exists) {
        if (exists) return Promise.resolve('Not Required');
        return db.schema.table('users', table => {
            table.integer('mustchangepw').notNullable().defaultTo(0);
            table.bigInteger('temppwexpires');
        });
    });
};

exports.down = function (db, Promise) {
    return db.schema.hasColumn('users', 'mustchangepw').then(function (exists) {
        if (!exists) return Promise.resolve('Not Required');
        return db.schema.table('users', table => {
            table.dropColumn('mustchangepw');
            table.dropColumn('temppwexpires');
        });
    });
};
