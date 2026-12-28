// Per-visitor theme, font and text size.
//
// The choice lives in cookies rather than on the account: most installs let
// people read messages without logging in, and a phone and a desktop often want
// different fonts. The navbar's Appearance menu writes them (see
// themes/_shared/partials/appearance.ejs). global:theme is the default for
// anyone who has not chosen, and is read per request so changing it needs no
// restart.
const fs = require('fs');
const path = require('path');
const cookie = require('cookie');
const express = require('express');
const nconf = require('nconf');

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

// Point sizes for message text; everything else scales with it. The themes' own
// size is 13px, just under 10pt, and is what "Default" leaves in place.
const sizes = [8, 9, 10, 11, 12, 14, 16];

function defaultTheme() {
    const configured = nconf.get('global:theme');
    return themes.includes(configured) ? configured : 'default';
}

// Cookies are visitor input and the theme becomes part of a file path, so only
// ever return a name from the lists above. Parses the header itself because this
// runs before cookie-parser, so that body-parser errors are themed too.
function resolve(req) {
    const cookies = cookie.parse(req.headers.cookie || '');
    const chosen = themes.includes(cookies[THEME_COOKIE]) ? cookies[THEME_COOKIE] : null;
    return {
        theme: chosen || defaultTheme(),
        chosenTheme: chosen,
        defaultTheme: defaultTheme(),
        font: fonts.find(f => f.id === cookies[FONT_COOKIE]) || null,
        size: sizes.find(pt => String(pt) === cookies[SIZE_COOKIE]) || null,
        themes,
        fonts,
        sizes
    };
}

function middleware(req, res, next) {
    const appearance = resolve(req);
    res.locals.appearance = appearance;
    const render = res.render;
    res.render = function (view, ...args) {
        const file = path.isAbsolute(view) ? view : path.join(THEMES_DIR, appearance.theme, 'views', view);
        return render.call(this, file, ...args);
    };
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

module.exports = { themes, fonts, sizes, defaultTheme, resolve, middleware, staticFiles, THEMES_DIR };
