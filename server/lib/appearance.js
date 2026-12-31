// Per-visitor theme, font and text size.
//
// Logged in, the choice is saved on the account (users.appearance) and follows
// the user to every browser. Logged out it lives in cookies, because most
// installs let people read messages without an account. The navbar's Appearance
// menu writes both (see themes/_shared/partials/appearance.ejs). global:theme is
// the default for anyone who has not chosen, and is read per request so changing
// it needs no restart.
const fs = require('fs');
const path = require('path');
const cookie = require('cookie');
const express = require('express');
const nconf = require('nconf');
const csrf = require('../middleware/csrf');

const THEMES_DIR = path.join(__dirname, '..', 'themes');
const THEME_COOKIE = 'pagermon_theme';
const FONT_COOKIE = 'pagermon_font';
const SIZE_COOKIE = 'pagermon_fontsize';

// A directory is only a theme if it can be rendered, i.e. has a views/ dir.
// This leaves out _shared, which holds assets common to every theme.
const themes = fs.readdirSync(THEMES_DIR).filter(name => fs.existsSync(path.join(THEMES_DIR, name, 'views')));

// Files are themes/_shared/public/fonts/<id>-{regular,bold}.woff2.
const fonts = [
    { id: 'atkinson-hyperlegible', name: 'Atkinson Hyperlegible' },
    { id: 'ibm-plex-sans', name: 'IBM Plex Sans' },
    { id: 'inter', name: 'Inter' },
    { id: 'opendyslexic', name: 'OpenDyslexic' },
    { id: 'roboto', name: 'Roboto' },
    { id: 'fira-code', name: 'Fira Code', mono: true },
    { id: 'hack', name: 'Hack', mono: true },
    { id: 'ibm-plex-mono', name: 'IBM Plex Mono', mono: true },
    { id: 'jetbrains-mono', name: 'JetBrains Mono', mono: true }
];

// What each theme's own CSS uses, for the font menu's label. Themes not listed
// get Roboto from Bootswatch Paper.
const themeFonts = { 'Compact Dark': 'IBM Plex Sans', Dracula: 'Hack' };

function themeFont(theme) {
    return themeFonts[theme] || 'Roboto';
}

// Point sizes for message text; everything else scales with it. The themes' own
// size is 13px, just under 10pt, and is what "Default" leaves in place.
const sizes = [8, 9, 10, 11, 12, 14, 16];

function defaultTheme() {
    const configured = nconf.get('global:theme');
    return themes.includes(configured) ? configured : 'default';
}

// The choices are user input and the theme becomes part of a file path, so only
// ever return values from the lists above. Null means "use the default".
function clean(choice) {
    const { theme, font, size } = choice || {};
    return {
        theme: themes.includes(theme) ? theme : null,
        font: fonts.some(f => f.id === font) ? font : null,
        size: sizes.find(pt => String(pt) === String(size)) || null
    };
}

// Parses the header itself because this runs before cookie-parser, so that
// body-parser errors are themed too.
function fromCookies(req) {
    const cookies = cookie.parse(req.headers.cookie || '');
    return clean({ theme: cookies[THEME_COOKIE], font: cookies[FONT_COOKIE], size: cookies[SIZE_COOKIE] });
}

// Null if the user has never chosen, or the column cannot be read.
function fromUser(user) {
    if (!user || !user.appearance) return null;
    try {
        return clean(JSON.parse(user.appearance));
    } catch (err) {
        return null;
    }
}

// What to write to users.appearance.
function serialize(choice) {
    return JSON.stringify(clean(choice));
}

// Columns to update at login: the first time, an account takes on whatever the
// browser was already using, so nobody has to choose again.
function adopt(req, user) {
    const choice = fromCookies(req);
    if (user.appearance || !(choice.theme || choice.font || choice.size)) return {};
    return { appearance: serialize(choice) };
}

function describe(choice, onAccount) {
    const theme = choice.theme || defaultTheme();
    return {
        theme,
        themeFont: themeFont(theme),
        chosenTheme: choice.theme,
        defaultTheme: defaultTheme(),
        font: fonts.find(f => f.id === choice.font) || null,
        size: choice.size,
        onAccount,
        themes,
        fonts,
        sizes
    };
}

function middleware(req, res, next) {
    res.locals.appearance = describe(fromCookies(req), false);
    const render = res.render;
    res.render = function (view, ...args) {
        const file = path.isAbsolute(view) ? view : path.join(THEMES_DIR, res.locals.appearance.theme, 'views', view);
        // The menu needs the token to save, and its cookie does not outlive the
        // browser being closed, though the login does.
        if (res.locals.appearance.onAccount) csrf.ensure(req, res);
        return render.call(this, file, ...args);
    };
    next();
}

// Once the session has been read, the account's choice replaces the cookies'.
function accountMiddleware(req, res, next) {
    if (req.isAuthenticated() && req.user) {
        res.locals.appearance = describe(fromUser(req.user) || fromCookies(req), true);
    }
    next();
}

// Every theme serves the same URLs. The default ETag is only size and mtime,
// which can match between two themes' copies of a file (an image build gives
// them all one mtime), so a browser could keep the old theme's copy after a
// switch. Name the theme in it, and keep shared caches out.
const statics = {};
themes.forEach(theme => {
    statics[theme] = express.static(path.join(THEMES_DIR, theme, 'public'), {
        setHeaders(res, file, stat) {
            res.setHeader('ETag', `W/"${encodeURIComponent(theme)}-${stat.size.toString(16)}-${stat.mtime.getTime().toString(16)}"`);
            res.setHeader('Cache-Control', 'private, max-age=0');
        }
    });
});

function staticFiles(req, res, next) {
    statics[res.locals.appearance.theme](req, res, next);
}

module.exports = { themes, fonts, sizes, defaultTheme, serialize, adopt, middleware, accountMiddleware, staticFiles, THEMES_DIR };
