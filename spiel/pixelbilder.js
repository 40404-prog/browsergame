/*
 * Kleine animierte Pixelbilder [N] (Nuter, 04.12.2026): „bei dem einzelnen Bau gern pro Item ein kleines animiertes Pixelbild“.
 * [Lesart] Jedes Gebäude, jede Forschung, jedes Schiff und Geschütz bekommt ein eigenes 16×16-Pixelbild.
 *          Die Bilder werden aus dem Namen erzeugt (Thema nach Art, Form und Farben je Item verschieden),
 *          damit es ohne Bilddateien geht. Später kann man sie durch handgezeichnete ersetzen.
 * PIXEL.bild(key, px) liefert ein SVG. Die Bewegung kommt aus stil.css (Klassen px-…).
 */
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const C = node ? require('./config.js') : root.CONFIG;
  const TECH = node ? require('./techbaum.js') : root.TECH;
  const E = C.EINHEITEN, B = TECH.BAUM;

  function hashOf(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function zufallVon(key) { let z = hashOf(key) || 1; return () => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return z / 4294967296; }; }
  const hsl = (h, s, l) => `hsl(${Math.round(h) % 360},${s}%,${l}%)`;

  function maler() {
    const teile = [];
    const r = (x, y, w, h, f, cls, stil) => { teile.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"${cls ? ` class="${cls}"` : ''}${stil ? ` style="${stil}"` : ''}/>`); };
    const g = (cls, stil, fn) => { teile.push(`<g class="${cls}"${stil ? ` style="${stil}"` : ''}>`); fn(); teile.push('</g>'); };
    return { r, g, teile };
  }
  function farben(key, basisHue) {
    const z = zufallVon(key + '#f');
    const h = basisHue != null ? basisHue + (z() * 40 - 20) : z() * 360;
    return { h, dunkel: hsl(h, 30, 14), haupt: hsl(h, 45, 45), hell: hsl(h, 55, 65), akzent: hsl(h + 160 + z() * 40, 85, 60), glut: hsl(40 + z() * 20, 100, 60) };
  }
  const BODEN = '#2A2238', BODEN2 = '#3B3050';

  // ---------- Themen ----------
  function mine(key, m, kristall) {
    const z = zufallVon(key);
    const f = farben(key, kristall ? 190 : 25);
    const tief = /tiefe/.test(key), auto = /automatische/.test(key), zwei = /zweite/.test(key);
    m.r(0, 13, 16, 3, BODEN); m.r(0, 13, 16, 1, BODEN2);
    if (tief) { m.r(6, 13, 4, 3, '#120E1C'); }
    const tuerme = zwei ? [3, 10] : [5 + Math.floor(z() * 3)];
    tuerme.forEach((x, i) => {
      const hoch = 6 + Math.floor(z() * 3);
      m.r(x - 2, 13 - hoch, 1, hoch, f.dunkel); m.r(x + 2, 13 - hoch, 1, hoch, f.dunkel); m.r(x - 2, 13 - hoch, 5, 1, f.haupt);
      m.r(x - 1, 13 - hoch + 2, 3, 1, f.dunkel);
      m.g('px-bohr', `animation-delay:${i * 0.3}s`, () => { m.r(x, 13 - hoch + 1, 1, hoch - 1, '#9AA3B5'); m.r(x - 1, 12, 3, 1, '#C9D1E0'); });
    });
    const erz = kristall ? ['#7FE7FF', '#B98CFF', '#5FD0F0'] : ['#E8954A', '#C76A2E', '#F2C14E'];
    const n = 2 + Math.floor(z() * 3);
    for (let i = 0; i < n; i++) {
      const x = Math.floor(z() * 15), y = 14 + Math.floor(z() * 2);
      m.r(x, y, 1, 1, erz[i % erz.length], 'px-funkel', `animation-delay:${(z() * 1.5).toFixed(2)}s`);
    }
    if (auto) m.g('px-hoch', '', () => { m.r(12, 10, 3, 3, '#7C8AA5'); m.r(13, 11, 1, 1, f.akzent, 'px-blink'); });
    m.r(tuerme[0] - 1, 4 - (zwei ? 0 : 0), 1, 1, f.akzent, 'px-blink');
  }

  function gebaeude(key, m, thema) {
    const z = zufallVon(key), f = farben(key);
    m.r(0, 14, 16, 2, BODEN); m.r(0, 14, 16, 1, BODEN2);
    const w = 7 + Math.floor(z() * 6), h = 5 + Math.floor(z() * 5);
    const x0 = Math.floor((16 - w) / 2), y0 = 14 - h;
    m.r(x0, y0, w, h, f.haupt); m.r(x0, y0, w, 1, f.hell); m.r(x0, y0, 1, h, f.hell); m.r(x0 + w - 1, y0, 1, h, f.dunkel);
    // Dach
    const dach = Math.floor(z() * 4);
    if (dach === 1 || thema === 'observatorium' || thema === 'schild') { for (let i = 0; i < 3; i++) m.r(x0 + 1 + i, y0 - 1 - i, w - 2 - 2 * i, 1, i ? f.hell : f.haupt); }
    else if (dach === 2) { m.r(x0 + 1, y0 - 1, w - 2, 1, f.dunkel); }
    else if (dach === 3) { m.r(x0 + 2, y0 - 2, 2, 2, f.dunkel); }
    // Fenster
    for (let y = y0 + 2; y < 13; y += 2) for (let x = x0 + 2; x < x0 + w - 2; x += 2) {
      if (z() < 0.65) m.r(x, y, 1, 1, f.glut, z() < 0.5 ? 'px-fenster' : '', `animation-delay:${(z() * 3).toFixed(2)}s`);
      else m.r(x, y, 1, 1, f.dunkel);
    }
    m.r(x0 + Math.floor(w / 2), 12, 2, 2, f.dunkel);
    const mitte = x0 + Math.floor(w / 2);
    // Zusatz je Thema
    if (thema === 'werft') m.g('px-schwing', '', () => { m.r(1, 2, 1, 12, '#C9A23A'); m.r(1, 2, 8, 1, '#C9A23A'); m.r(8, 3, 1, 3, '#9AA3B5'); m.r(7, 6, 3, 1, '#9AA3B5'); });
    else if (thema === 'fabrik') { m.r(x0 + w - 3, y0 - 4, 2, 4, f.dunkel); for (let i = 0; i < 3; i++) m.r(x0 + w - 3, y0 - 5, 2, 1, '#8C8C99', 'px-rauch', `animation-delay:${i * 0.6}s`); }
    else if (thema === 'schild') m.r(x0 - 2, y0 - 5, w + 4, h + 5, 'none', 'px-puls', `stroke:${f.akzent};stroke-width:1;fill:none`);
    else if (thema === 'observatorium') m.g('px-dreh-langsam', 'transform-origin:' + (mitte + 0.5) + 'px ' + (y0 - 2) + 'px', () => { m.r(mitte, y0 - 6, 1, 4, '#C9D1E0'); });
    else if (thema === 'casino') for (let i = 0; i < w; i += 2) m.r(x0 + i, y0 - 1, 1, 1, hsl(i * 40, 90, 60), 'px-blink', `animation-delay:${i * 0.15}s`);
    else if (thema === 'reparatur') m.r(x0 + w, y0 + 2, 1, 1, '#FFE08A', 'px-funke');
    else if (thema === 'akademie') m.g('px-flagge', '', () => { m.r(mitte, y0 - 6, 1, 6, '#C9D1E0'); m.r(mitte + 1, y0 - 6, 3, 2, f.akzent); });
    else if (thema === 'hangar') m.r(x0 + 2, 11, w - 4, 3, '#120E1C', 'px-tor');
    else { m.r(mitte, y0 - 4 - (dach === 1 ? 2 : 0), 1, 4, '#9AA3B5'); m.r(mitte, y0 - 5 - (dach === 1 ? 2 : 0), 1, 1, f.akzent, 'px-blink'); }
  }

  function forschung(key, m, thema) {
    const z = zufallVon(key), f = farben(key);
    // kleines Labor-Pult als Sockel
    m.r(2, 13, 12, 3, '#1C2740'); m.r(2, 13, 12, 1, '#2C3B60'); m.r(4, 14, 1, 1, f.akzent, 'px-blink'); m.r(11, 14, 1, 1, f.glut, 'px-blink', 'animation-delay:.5s');
    if (thema === 'scan') {
      const sw = 3 + Math.floor(z() * 3), mast = 3 + Math.floor(z() * 3);
      m.r(7, 13 - mast, 2, mast, '#9AA3B5'); m.r(8 - sw, 11 - mast, sw * 2, 2, f.hell); m.r(9 - sw, 10 - mast, sw * 2 - 2, 1, f.haupt); m.r(7, 3, 2, 2, f.akzent);
      if (z() < 0.5) m.r(3 + Math.floor(z() * 9), 12, 1, 1, f.glut, 'px-blink');
      m.g('px-dreh', 'transform-origin:8px 5px', () => { m.r(8, 0, 1, 5, f.akzent); });
    } else if (thema === 'antrieb') {
      m.r(4, 4, 8, 6, f.haupt); m.r(4, 4, 8, 1, f.hell); m.r(6, 10, 4, 1, f.dunkel);
      m.g('px-flamme', '', () => { m.r(6, 11, 4, 1, f.glut); m.r(7, 12, 2, 1, '#FFF3B0'); });
      m.r(5, 6, 1, 1, f.akzent, 'px-blink');
    } else if (thema === 'waffe' || thema === 'artillerie' || thema === 'laser') {
      const bw = 4 + Math.floor(z() * 3), bh = 2 + Math.floor(z() * 3), lauf = 2 + Math.floor(z() * 3), zwei = z() < 0.4;
      const y = 11 - bh, ly = y + Math.floor(bh / 2);
      m.r(1, y, bw, bh, f.haupt); m.r(1, y, bw, 1, f.hell);
      for (const d of zwei ? [-1, 1] : [0]) m.r(1 + bw, ly + d, lauf, 1, '#9AA3B5');
      const sx = 1 + bw + lauf;
      m.g('px-schuss', `animation-delay:${(z() * 0.8).toFixed(2)}s`, () => { for (const d of zwei ? [-1, 1] : [0]) { if (thema === 'laser') m.r(sx, ly + d, 16 - sx, 1, f.akzent); else { m.r(sx, ly + d, thema === 'artillerie' ? 3 : 2, 1, f.glut); m.r(sx + 2, ly + d, 1, 1, '#FFF3B0'); } } });
      m.r(2, 11, 1, 2, f.dunkel); m.r(bw - 1, 11, 1, 2, f.dunkel);
    } else if (thema === 'stoerfeld' || thema === 'schild') {
      m.r(7, 7, 2, 2, f.akzent);
      m.r(4, 4, 8, 8, 'none', 'px-puls', `stroke:${f.hell};stroke-width:1;fill:none`);
      m.r(2, 2, 12, 10, 'none', 'px-puls', `stroke:${f.haupt};stroke-width:1;fill:none;animation-delay:.6s`);
    } else if (thema === 'roboter' || thema === 'ki') {
      m.g('px-hoch', '', () => { m.r(4, 3, 8, 7, '#7C8AA5'); m.r(4, 3, 8, 1, '#A9B6CF'); m.r(5, 5, 2, 2, f.akzent, 'px-blink'); m.r(9, 5, 2, 2, f.akzent, 'px-blink'); m.r(6, 8, 4, 1, f.dunkel); m.r(7, 1, 2, 2, '#9AA3B5'); m.r(7, 0, 2, 1, f.glut, 'px-blink'); });
    } else if (thema === 'rakete') {
      m.g('px-hoch', '', () => { m.r(7, 2, 2, 8, '#D8DEEA'); m.r(7, 1, 2, 1, f.akzent); m.r(6, 8, 1, 2, f.haupt); m.r(9, 8, 1, 2, f.haupt); m.r(7, 4, 2, 1, f.akzent); });
      m.g('px-flamme', '', () => { m.r(7, 10, 2, 2, f.glut); });
    } else if (thema === 'traktor' || thema === 'bergung' || thema === 'mine') {
      m.r(5, 2, 6, 3, f.haupt); m.r(5, 2, 6, 1, f.hell);
      for (let i = 0; i < 3; i++) m.r(6 + i, 5, 1, 7, f.akzent, 'px-strahl', `animation-delay:${i * 0.2}s`);
      m.r(7, 11, 2, 2, thema === 'mine' ? '#E8954A' : '#9AA3B5', 'px-hoch');
    } else if (thema === 'handel' || thema === 'hangar') {
      m.r(3, 6, 4, 4, f.haupt); m.r(9, 6, 4, 4, f.hell);
      m.g('px-hin', '', () => { m.r(7, 7, 2, 2, f.glut); });
    } else {
      // Kolben mit Blasen
      m.r(6, 3, 4, 2, '#C9D1E0'); m.r(5, 5, 6, 7, '#C9D1E0'); m.r(6, 7, 4, 5, f.haupt); m.r(6, 7, 4, 1, f.hell);
      for (let i = 0; i < 3; i++) m.r(6 + Math.floor(z() * 4), 10, 1, 1, f.akzent, 'px-blase', `animation-delay:${(i * 0.5).toFixed(1)}s`);
    }
  }

  function schiff(key, m) {
    const z = zufallVon(key), f = farben(key);
    const preis = E[key].kosten.metall + E[key].kosten.kristall;
    const len = Math.max(6, Math.min(15, Math.round(4 + Math.log2(preis / 1000) * 1.6)));
    const x0 = Math.floor((16 - len) / 2) + 1;
    m.g('px-schweb', `animation-delay:${(z() * 1.5).toFixed(2)}s`, () => {
      // Profil: Höhe je Spalte (oben/unten gespiegelt um Zeile 8)
      const prof = [];
      let hoehe = 1 + Math.floor(z() * 2);
      for (let i = 0; i < len; i++) {
        const rest = len - i;
        if (rest <= 2) hoehe = Math.max(0, rest - 1);
        else if (z() < 0.4) hoehe = Math.max(1, Math.min(Math.ceil(len / 3), hoehe + (z() < 0.5 ? 1 : -1)));
        prof.push(hoehe);
      }
      prof.forEach((hh, i) => { const x = x0 + i; m.r(x, 8 - hh, 1, hh * 2 + 1, f.haupt); m.r(x, 8 - hh, 1, 1, f.hell); m.r(x, 8 + hh, 1, 1, f.dunkel); });
      // Flügel bei größeren Schiffen
      if (len >= 9) { const wx = x0 + 1 + Math.floor(z() * 3); m.r(wx, 8 - prof[wx - x0] - 2, 3, 2, f.dunkel); m.r(wx, 8 + prof[wx - x0] + 1, 3, 2, f.dunkel); }
      // Cockpit und Lichter
      m.r(x0 + len - 3, 7, 1, 1, f.akzent);
      m.r(x0 + 1 + Math.floor(z() * Math.max(1, len - 4)), 8, 1, 1, f.glut, 'px-blink');
      // Antrieb
      m.g('px-flamme', '', () => { m.r(x0 - 1, 8, 1, 1, f.glut); m.r(x0 - 2, 8, 1, 1, '#FFF3B0'); if (len >= 10) { m.r(x0 - 1, 7, 1, 1, f.glut); m.r(x0 - 1, 9, 1, 1, f.glut); } });
    });
  }

  function geschuetz(key, m) {
    const z = zufallVon(key), f = farben(key);
    const preis = E[key].kosten.metall + E[key].kosten.kristall;
    const gross = Math.max(0, Math.min(3, Math.round(Math.log2(preis / 3000))));
    m.r(0, 14, 16, 2, BODEN); m.r(0, 14, 16, 1, BODEN2);
    m.r(4 - gross / 2, 11, 8 + gross, 3, '#3A4560'); m.r(4 - gross / 2, 11, 8 + gross, 1, '#55617F');
    m.r(5, 8 - gross, 6, 3 + gross, f.haupt); m.r(5, 8 - gross, 6, 1, f.hell);
    const laeufe = 1 + Math.floor(z() * 2);
    m.g('px-rueckstoss', '', () => { for (let i = 0; i < laeufe; i++) m.r(11, 9 - gross + i * 2, 4, 1, '#C9D1E0'); });
    for (let i = 0; i < laeufe; i++) m.r(15, 9 - gross + i * 2, 1, 1, f.glut, 'px-muendung');
    m.r(7, 9 - gross + 1, 1, 1, f.akzent, 'px-blink');
  }

  function thema(key) {
    const regeln = [[/kristallmine/, 'mine_k'], [/metallmine/, 'mine_m'], [/werft/, 'werft'], [/fabrik/, 'fabrik'], [/schild/, 'schild'],
      [/observatorium|taktik/, 'observatorium'], [/casino/, 'casino'], [/reparatur/, 'reparatur'], [/marineakademie|offensive|defensive|propaganda/, 'akademie'],
      [/hangar|traeger/, 'hangar'], [/scan|ortung|operations/, 'scan'], [/antrieb/, 'antrieb'], [/laser/, 'laser'], [/artillerie/, 'artillerie'],
      [/raketen|torpedo|plasma|kanone|bomben/, 'waffe'], [/stoerfeld|longsteen/, 'stoerfeld'], [/robotik|_ki$|fuehrung/, 'roboter'],
      [/raumfahrt/, 'rakete'], [/traktor/, 'traktor'], [/bergung/, 'bergung'], [/bergbau/, 'mine'], [/handel|datenbank|kommunikation|relais/, 'handel']];
    for (const [re, t] of regeln) if (re.test(key)) return t;
    return '';
  }

  const cache = {};
  function bild(key, px = 48, cls = '') {
    const k = key + '|' + px + '|' + cls;
    if (cache[k]) return cache[k];
    const m = maler();
    const t = thema(key);
    if (E[key] && E[key].geschuetz) geschuetz(key, m);
    else if (E[key]) schiff(key, m);
    else if (t === 'mine_m' || t === 'mine_k') mine(key, m, t === 'mine_k');
    else if (B[key] && B[key].art === 'forschung') forschung(key, m, t);
    else gebaeude(key, m, t);
    const name = (E[key] || B[key] || {}).name || key;
    return (cache[k] = `<svg class="pxbild ${cls}" viewBox="0 0 16 16" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="${String(name).replace(/"/g, '')}">${m.teile.join('')}</svg>`);
  }

  const PIXEL = { bild, thema };
  if (node) module.exports = PIXEL;
  else root.PIXEL = PIXEL;
})(typeof window !== 'undefined' ? window : globalThis);
