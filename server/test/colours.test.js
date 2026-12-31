const chai = require('chai');
const fs = require('fs');
const path = require('path');
const colours = require('../themes/_shared/public/javascripts/colours');

chai.should();

const themesDir = path.join(__dirname, '..', 'themes');
const steps = [0, 51, 102, 153, 204, 255];
const all = [];
steps.forEach(r => steps.forEach(g => steps.forEach(b => all.push([r, g, b]))));

describe('alias and system colours', () => {
    it('text in any colour is readable on dark and light themes', () => {
        all.forEach(rgb => {
            colours.contrast(colours.readable(rgb, true), colours.DARK).should.be.at.least(4.5, `${rgb} on dark`);
            colours.contrast(colours.readable(rgb, true, 0.5), colours.DARK).should.be.at.least(4.5, `${rgb} lightened`);
            colours.contrast(colours.readable(rgb, false), colours.LIGHT).should.be.at.least(4.5, `${rgb} on light`);
        });
    });

    it('text on top of any colour is readable', () => {
        all.forEach(rgb => colours.contrast(colours.textOver(rgb), rgb).should.be.at.least(3.9, String(rgb)));
    });

    it('leaves a colour alone when it already reads well', () => {
        colours.readable([255, 165, 0], true).should.deep.equal([255, 165, 0]);
        colours.readable([0, 0, 255], false).should.deep.equal([0, 0, 255]);
        colours.textOver([255, 0, 0]).should.deep.equal([255, 255, 255]);
    });

    ['default', 'Dark', 'Compact Default', 'Compact Dark', 'Dracula'].forEach(theme => {
        it(`${theme}: never uses one unchecked for text`, () => {
            const files = ['views/index.ejs', 'public/templates/admin/aliases.html', 'public/templates/admin/aliasDetails.html'];
            files.forEach(file => {
                const html = fs.readFileSync(path.join(themesDir, theme, file), 'utf8');
                (html.match(/<[^>]*style="[^"]*\{\{[^"]*color[^"]*"/g) || []).forEach(tag => {
                    // A cell's text colour is set on the element inside it.
                    if (/^<td/.test(tag)) return;
                    tag.should.match(/\| (readable|textOver)/, `${file}: ${tag}`);
                });
            });
        });
    });
});
