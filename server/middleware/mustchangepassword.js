// Holds a user who signed in with a temporary password at the change-password
// page until they have chosen their own - see lib/invite.js.
//
// This is an allowlist enforced on the server: a redirect at login alone could be
// skipped by typing any other address, or by calling the API directly.

var ALLOWED = /^\/auth\/(login|logout|appearance|reset|reset-password(\/[^/]*)?)\/?$/i;

function check(req, res, next) {
    var pending = !!(req.isAuthenticated && req.isAuthenticated() && req.user && Number(req.user.mustchangepw));
    // Read by views/auth.ejs, to explain why the user has landed on that page.
    res.locals.mustChangePassword = pending;

    if (!pending || ALLOWED.test(req.path)) return next();

    if (req.method !== 'GET' || req.xhr || /^\/(api|post)(\/|$)/i.test(req.path) ||
        (req.get('accept') || '').indexOf('json') !== -1) {
        return res.status(403).json({
            status: 'failed',
            error: 'You must change your temporary password first',
        });
    }
    return res.redirect('/auth/reset');
}

module.exports = { check: check };
