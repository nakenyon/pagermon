// The "What's new" list shown to users after an update - see
// themes/_shared/partials/whatsnew.ejs.
//
// Entries live in whatsnew.json, newest first, and cover only what a user would
// notice; CHANGELOG.md has everything else. A release with nothing for users
// needs no entry, and then nobody is shown anything.
//
// The last version someone dismissed is kept in users.whatsnew when logged in and
// in a cookie when not, like lib/appearance.js.
const nconf = require('nconf');
const entries = require('./whatsnew.json');

const COOKIE = 'pagermon_whatsnew';

const position = version => entries.findIndex(e => e.version === version);

// Is `version` a listed version that is more recent than `than`?
function isNewer(version, than) {
    const a = position(version);
    const b = position(than);
    return a !== -1 && (b === -1 || a < b);
}

// Undefined, which leaves out the box and its link, for anyone not logged in,
// unless the admin has turned it on for sites that are read without an account.
function forRequest(req) {
    const onAccount = !!(req.isAuthenticated && req.isAuthenticated() && req.user);
    if (!onAccount && !nconf.get('global:whatsNewPublic')) return undefined;
    const seen = position(onAccount ? req.user.whatsnew : (req.cookies || {})[COOKIE]);
    return {
        entries,
        latest: entries[0].version,
        // How many of the entries are new to this person. Someone who has never
        // dismissed anything gets the latest, not the whole history.
        unseen: seen === -1 ? 1 : seen,
        // Not over the login and password forms; it waits for the next page.
        open: seen !== 0 && !/^\/auth(\/|$)/i.test(req.path),
        onAccount
    };
}

// Columns to update at login, so that what was dismissed in this browser while
// logged out does not come back.
function adopt(req, user) {
    const version = (req.cookies || {})[COOKIE];
    return isNewer(version, user.whatsnew) ? { whatsnew: version } : {};
}

module.exports = { entries, isNewer, forRequest, adopt };
