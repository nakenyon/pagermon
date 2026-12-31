const chai = require('chai');
const fs = require('fs');
const path = require('path');

chai.should();

const themesDir = path.join(__dirname, '..', 'themes');
const read = (...parts) => fs.readFileSync(path.join(themesDir, ...parts), 'utf8');
const sectionsIn = html => [...html.matchAll(/data-section="(\w+)"/g)].map(m => m[1]);

// The menu lists every settings section; a section missing from either side could
// not be reached, or would open an empty page.
describe('admin menu', () => {
    const script = read('_shared', 'public', 'javascripts', 'admin', 'admin.main.js');
    const list = script.match(/constant\('SettingsSections', \[([\s\S]*?)\]\)/)[1];
    const menu = [...list.matchAll(/id: '(\w+)'/g)].map(m => m[1]);
    const shared = sectionsIn(read('_shared', 'public', 'templates', 'admin', 'readerHealth.html'));

    ['default', 'Dark', 'Compact Default', 'Compact Dark', 'Dracula'].forEach(theme => {
        it(`${theme}: has the menu, and a page for each settings section`, () => {
            read(theme, 'views', 'admin.ejs').should.contain('_shared/partials/adminnav.ejs');
            const html = read(theme, 'public', 'templates', 'admin', 'settings.html');
            sectionsIn(html).concat(shared).sort().should.deep.equal(menu.slice().sort());
            sectionsIn(html).forEach(id => html.should.contain(`data-section="${id}" ng-show="section === '${id}'"`));
        });
    });
});
