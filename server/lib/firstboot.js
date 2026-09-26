// First-boot config and a startup check for published default credentials.
//
// config/default.json is public, and until now a new install - Docker or not -
// copied it verbatim, so every install started with the same sessionSecret and
// the same two example API keys, and the users migration created an active
// `admin` account with the default password `changeme`. freshConfig() is used
// wherever config.json is first created (app.js and docker-entrypoint.sh) so an
// install starts with its own secrets. warnings()/checkUsers() report installs
// that are still carrying any of the defaults, since existing configs are not
// rewritten - changing sessionSecret logs everyone out, and API keys are pasted
// into readers, so those are the operator's call.
//
// Requires nothing from the app, so the entrypoint can run it before app.js.

var crypto = require('crypto');

function randomSecret() {
    return crypto.randomBytes(24).toString('base64url');
}

// A copy of the defaults with a unique sessionSecret and API keys. The test
// suite authenticates with the example keys, so they are kept under NODE_ENV=test.
function freshConfig(defaults, env) {
    var config = JSON.parse(JSON.stringify(defaults));
    if ((env || process.env).NODE_ENV === 'test') return config;
    config.global = config.global || {};
    config.global.sessionSecret = randomSecret();
    if (config.auth && Array.isArray(config.auth.keys)) {
        config.auth.keys.forEach(function (k) { k.key = randomSecret(); });
    }
    return config;
}

// Config-level defaults still in use, as human-readable warnings.
function warnings(config, defaults) {
    var out = [];
    var g = config.global || {};
    if (g.sessionSecret && defaults.global && g.sessionSecret === defaults.global.sessionSecret) {
        out.push('global.sessionSecret is the published default from config/default.json - anyone can sign session cookies for this install. Set a long random value (this logs everyone out).');
    }
    var defaultKeys = ((defaults.auth && defaults.auth.keys) || []).map(function (k) { return k.key; });
    ((config.auth && config.auth.keys) || []).forEach(function (k) {
        if (k.key && defaultKeys.indexOf(k.key) !== -1) {
            out.push('API key "' + (k.name || '?') + '" is a published example key - anyone can post messages or administer this install with it. Replace it under Settings.');
        }
    });
    return out;
}

// Active accounts whose password hash is the published default (`changeme`).
function checkUsers(db, defaults) {
    var hash = defaults.auth && defaults.auth.encPass;
    if (!hash) return Promise.resolve([]);
    return db('users').where({ password: hash, status: 'active' }).select('username').then(function (rows) {
        return rows.map(function (r) {
            return 'User "' + r.username + '" is active with the published default password. Change it, or disable or delete the account.';
        });
    });
}

module.exports = {
    freshConfig: freshConfig,
    warnings: warnings,
    checkUsers: checkUsers
};
