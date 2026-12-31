// Creates an account with a generated temporary password and emails the login
// details to its owner.
//
// The password exists only in that email: it is never returned to the admin,
// logged, or stored other than as a hash. Email is not a safe place to keep a
// password, so the account is flagged mustchangepw and the temporary one is only
// good for choosing a new one - see middleware/mustchangepassword.js - and stops
// working after TTL_DAYS, so an unread invitation is not a standing way in.

var bcrypt = require('bcryptjs');
var crypto = require('crypto');
var logger = require('../log');
var mailer = require('../mail/mailer');
var mailTemplates = require('../mail/templates');
var passwordpolicy = require('./passwordpolicy');
var siteurl = require('./siteurl');

var BCRYPT_ROUNDS = 12;
var TTL_DAYS = 7;
// No 0/O, 1/l/I: people retype these from a phone.
var ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
var GROUP = 4;

function randomGroup() {
    var out = '';
    for (var i = 0; i < GROUP; i++) out += ALPHABET[crypto.randomInt(ALPHABET.length)];
    return out;
}

// Four groups is about 79 bits. More are added if the configured minimum password
// length asks for it.
function temporaryPassword(conf) {
    var min = passwordpolicy.minLength(conf);
    var groups = [];
    do { groups.push(randomGroup()); } while (groups.length < 4 || groups.join('-').length < min);
    return groups.join('-');
}

function expiry() {
    return Math.floor(Date.now() / 1000) + TTL_DAYS * 86400;
}

// Checked at login. Only a password still waiting to be changed can expire.
function isExpired(user) {
    return !!Number(user.mustchangepw) && !!user.temppwexpires &&
        Number(user.temppwexpires) <= Math.floor(Date.now() / 1000);
}

function refuse(status, error) {
    return { ok: false, status: status, error: error };
}

// Resolves { ok: true, id } or { ok: false, status, error }. Rejects only on an
// unexpected database error.
async function create(db, conf, fields) {
    if (!fields.username || !fields.email || !fields.givenname) {
        return refuse(400, 'Error - required field missing');
    }
    if (!mailer.isConfigured(conf)) {
        return refuse(400, 'Email is not set up. Configure Email and Site URL in Settings, or enter a password instead');
    }
    if (fields.status !== 'active') {
        return refuse(400, 'Login details can only be emailed for an active account');
    }
    var existing = await db('users')
        .where('username', fields.username)
        .orWhere('email', fields.email)
        .first('id');
    if (existing) return refuse(400, 'Username or Email exists');

    var password = temporaryPassword(conf);
    var inserted = await db('users')
        .insert({
            username: fields.username,
            password: await bcrypt.hash(password, BCRYPT_ROUNDS),
            givenname: fields.givenname,
            surname: fields.surname || '',
            email: fields.email,
            role: fields.role === 'admin' ? 'admin' : 'user',
            status: 'active',
            lastlogondate: null,
            mustchangepw: 1,
            temppwexpires: expiry(),
        })
        .returning('id');
    var id = Array.isArray(inserted) ? inserted[0] : inserted;

    var monitorName = conf.get('global:monitorName') || 'PagerMon';
    var message = mailTemplates.newAccount(
        fields, password, siteurl.build('/', conf), siteurl.build('/auth/login', conf), TTL_DAYS, monitorName
    );
    try {
        await mailer.send(conf, {
            to: fields.email, subject: message.subject, text: message.text, html: message.html,
        });
    } catch (err) {
        logger.main.error('Mail: failed to send login details for new user ' + id + ': ' + err.message);
        // Nobody knows this password, so the account is useless. Remove it so the
        // admin can fix the problem and simply submit the form again.
        await db('users').where('id', id).del();
        return refuse(502, 'The email could not be sent, so the user was not created: ' + err.message);
    }
    logger.auth.info('Created user ' + fields.username + ' and emailed login details');
    return { ok: true, id: id };
}

module.exports = { create: create, expiry: expiry, isExpired: isExpired, temporaryPassword: temporaryPassword };
