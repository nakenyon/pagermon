// Keeps text readable whatever colour an alias or system is given.
//
//   {{ colour | readable }}  a text colour: the one given, moved towards white on
//                            dark themes or black on light ones, only as far as needed.
//   {{ colour | textOver }}  white or black, for text on top of that colour. Add
//                            :'icon' for an icon on a disc of that colour.
//
// Colours are typed in by hand, so anything CSS accepts has to work. One CSS does
// not accept gives 'inherit', the same as if no colour had been set. A disc then
// takes the page's text colour, so its icon gets the opposite.
(function (root) {
  var WHITE = [255, 255, 255], BLACK = [0, 0, 0];
  // The backgrounds hardest to read against in the dark and light themes' tables.
  var DARK = [55, 55, 55], LIGHT = [240, 240, 240];
  var TEXT = 4.5;        // WCAG AA for normal text
  var WHITE_OVER = 3.9;  // white stays on pure red (4.0), as it always has been

  function luminance(rgb) {
    var c = rgb.map(function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) {
    a = luminance(a); b = luminance(b);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }
  function mix(from, to, amount) {
    return from.map(function (v, i) { return Math.round(v + (to[i] - v) * amount); });
  }
  function readable(rgb, dark, least) {
    var amount = least || 0, out = mix(rgb, dark ? WHITE : BLACK, amount);
    while (contrast(out, dark ? DARK : LIGHT) < TEXT && amount < 1) {
      amount = Math.min(1, amount + 0.05);
      out = mix(rgb, dark ? WHITE : BLACK, amount);
    }
    return out;
  }
  function textOver(rgb) {
    return contrast(rgb, WHITE) >= WHITE_OVER ? WHITE : BLACK;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { contrast: contrast, readable: readable, textOver: textOver, DARK: DARK, LIGHT: LIGHT };
    return;
  }

  // Let the browser read the colour, as names, hex, rgb() and hsl() are all allowed.
  var canvas = root.document.createElement('canvas');
  canvas.width = canvas.height = 1;
  var pen = canvas.getContext('2d', { willReadFrequently: true });
  function paint(colour, under) {
    pen.fillStyle = 'rgb(' + under.join() + ')';
    pen.fillRect(0, 0, 1, 1);
    pen.fillStyle = colour;
    pen.fillRect(0, 0, 1, 1);
    return [].slice.call(pen.getImageData(0, 0, 1, 1).data, 0, 3);
  }
  function valid(colour) {
    // An unreadable value leaves fillStyle as it was, so try from two starting points.
    pen.fillStyle = '#000'; pen.fillStyle = colour; var a = pen.fillStyle;
    pen.fillStyle = '#fff'; pen.fillStyle = colour;
    return a === pen.fillStyle;
  }

  var isDark;
  function darkTheme() {
    if (isDark !== undefined) return isDark;
    var el = root.document.getElementById('wrap') || root.document.body, bg = WHITE;
    for (; el; el = el.parentElement) {
      var c = root.getComputedStyle(el).backgroundColor;
      if (c && c !== 'transparent' && !/, 0\)$/.test(c)) { bg = paint(c, WHITE); break; }
    }
    isDark = luminance(bg) < 0.18;
    return isDark;
  }

  // Filters run on every digest, so each answer is worked out once. `under` is what
  // shows through a see-through colour on light themes.
  function filter(work, under) {
    var known = Object.create(null);
    return function () {
      return function (colour, option) {
        colour = String(colour || '').trim();
        var key = colour + '|' + option;
        if (!(key in known)) {
          known[key] = colour && valid(colour)
            ? 'rgb(' + work(paint(colour, darkTheme() ? DARK : under), option).join(', ') + ')'
            : option === 'icon' ? (darkTheme() ? 'black' : 'white') : 'inherit';
        }
        return known[key];
      };
    };
  }
  root.angular.module('colours', [])
    .filter('readable', filter(function (rgb, least) { return readable(rgb, darkTheme(), least); }, LIGHT))
    .filter('textOver', filter(textOver, WHITE));
})(this);
