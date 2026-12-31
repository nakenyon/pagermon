process.env.NODE_ENV = 'test';

const chai = require('chai');
const chaiHttp = require('chai-http');
const ejs = require('ejs');
const fs = require('fs');
const path = require('path');
const nconf = require('nconf');
const passportStub = require('passport-stub');

chai.should();
chai.use(chaiHttp);

const server = require('../app');
const db = require('../knex/knex.js');

passportStub.install(server);

const themesDir = path.join(__dirname, '..', 'themes');
const themes = fs.readdirSync(themesDir).filter(t => fs.existsSync(path.join(themesDir, t, 'views')));

describe('Announcement banner', () => {
    let original;

    beforeEach(async () => {
        await db.migrate.rollback();
        await db.migrate.latest();
        await db.seed.run();
        original = JSON.parse(JSON.stringify(nconf.get('global')));
    });

    afterEach(async () => {
        nconf.set('global', original);
        passportStub.logout();
        await db.migrate.rollback();
    });

    const configure = onLogin => {
        const settings = Object.assign({}, original, {
            bannerEnable: true, bannerSeverity: 'info', bannerContent: 'maintenance tonight'
        });
        delete settings.bannerOnLogin;
        if (onLogin !== undefined) settings.bannerOnLogin = onLogin;
        nconf.set('global', settings);
    };
    const page = async url => (await chai.request(server).get(url)).text;

    it('shows on the login page when switched on', async () => {
        configure(true);
        (await page('/auth/login')).should.contain('maintenance tonight');
    });

    it('is hidden on the login page but not the message list when switched off', async () => {
        configure(false);
        (await page('/auth/login')).should.not.contain('maintenance tonight');
        (await page('/')).should.contain('maintenance tonight');
    });

    it('shows on the login page for configs saved before the setting existed', async () => {
        configure(undefined);
        (await page('/auth/login')).should.contain('maintenance tonight');
    });

    it('reports the setting as on to the settings page when unset', async () => {
        const fileConfig = JSON.parse(fs.readFileSync('./config/config.json', 'utf8'));
        passportStub.login({ username: 'adminactive', role: 'admin' });
        const res = await chai.request(server).get('/admin/settingsData');
        const saved = fileConfig.global.bannerOnLogin;
        res.body.settings.global.bannerOnLogin.should.equal(saved === undefined ? true : saved);
    });

    themes.forEach(theme => {
        it(`honours the setting and renders info as blue in ${theme}`, async () => {
            const views = path.join(themesDir, theme, 'views');
            const locals = {
                bannerEnable: true, bannerSeverity: 'info', bannerContent: 'x'
            };
            const banner = path.join(views, 'global', 'banner.ejs');
            ejs.render(fs.readFileSync(banner, 'utf8'), locals, { filename: banner }).should.contain('background-color: #1976d2');
            fs.readFileSync(path.join(views, 'auth.ejs'), 'utf8')
                .should.match(/<% if \(bannerOnLogin\) \{ %>\s*<% include global\/banner\.ejs %>\s*<% \} %>/);
            fs.readFileSync(path.join(themesDir, theme, 'public', 'templates', 'admin', 'settings.html'), 'utf8')
                .should.contain('ng-model="settings.global.bannerOnLogin"');
        });
    });
});
