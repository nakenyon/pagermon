// Keeps an install administrable. Shared by DELETE /api/user/:id, the bulk
// POST /api/user/deleteMultiple, and the user edit in POST /api/user/:id.
//
// It used to be "user ID 1 can never be deleted", enforced by the single
// delete route and by the admin UI - but not by the bulk route, which deleted
// whatever it was sent. ID 1 is only the bootstrap account the users migration
// creates, often still holding the published default password, so protecting
// it kept exactly the account operators most want gone. What actually needs
// protecting is the ability to administer the install at all:
//
//   - an admin may not delete their own account from a session (an API key has
//     no account, so the rule does not apply to it)
//   - a delete may not remove the last active admin
//   - an edit may not demote or disable the last active admin, which locks the
//     install out just as surely as deleting it
//
// The check and the delete run in one transaction so two concurrent deletes
// cannot each see the other's admin as the one that remains.

function parseIds(ids) {
    if (!Array.isArray(ids) || ids.length === 0) return null;
    var out = [];
    for (var i = 0; i < ids.length; i++) {
        var n = Number(ids[i]);
        if (!Number.isInteger(n) || n <= 0) return null;
        if (out.indexOf(n) === -1) out.push(n);
    }
    return out;
}

// Resolves { ok: true, deleted: n } or { ok: false, status, error }.
function deleteUsers(db, ids, actor) {
    var list = parseIds(ids);
    if (!list) return Promise.resolve({ ok: false, status: 400, error: 'id list contained non-numbers' });
    // A session user carries a numeric id; the API-key principal does not.
    if (actor && !actor.apikey && actor.id != null && list.indexOf(Number(actor.id)) !== -1) {
        return Promise.resolve({ ok: false, status: 400, error: 'You cannot delete your own account' });
    }
    return db.transaction(function (trx) {
        return trx('users').where({ role: 'admin', status: 'active' }).select('id').then(function (admins) {
            var remaining = admins.filter(function (a) { return list.indexOf(a.id) === -1; });
            // Only refuse when this delete is what empties the list - an install
            // that already has no active admin (managed by API key) can still
            // remove other accounts.
            if (admins.length > 0 && remaining.length === 0) {
                return { ok: false, status: 400, error: 'At least one active admin must remain' };
            }
            return trx('users').whereIn('id', list).del().then(function (n) {
                return { ok: true, deleted: n };
            });
        });
    });
}

// For an edit of an existing user: resolves null when it is allowed, or
// { status, error } when it would leave no active admin.
function checkUpdate(db, id, role, status) {
    var target = Number(id);
    if (!Number.isInteger(target)) return Promise.resolve(null);
    if (role === 'admin' && status === 'active') return Promise.resolve(null);
    return db('users').where({ role: 'admin', status: 'active' }).select('id').then(function (admins) {
        var isActiveAdmin = admins.some(function (a) { return a.id === target; });
        if (isActiveAdmin && admins.length === 1) {
            return { status: 400, error: 'At least one active admin must remain' };
        }
        return null;
    });
}

module.exports = {
    deleteUsers: deleteUsers,
    checkUpdate: checkUpdate
};
