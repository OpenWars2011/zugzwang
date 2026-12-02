/* Zugzwang – drawn piece sets (original artwork), premium skins and the dragon knight */
(function (Z) {
'use strict';
const S = Z.S;
const BASE = '<rect x="10.5" y="35.5" width="24" height="5" rx="2.2"/>';
const SHAPES = {
  p: `${BASE}<path d="M14.5 36 C14.5 30.5 17.5 25.5 20 22.5 L25 22.5 C27.5 25.5 30.5 30.5 30.5 36 Z"/><ellipse cx="22.5" cy="21.8" rx="6.2" ry="2.1"/><circle cx="22.5" cy="13.6" r="5.6"/>`,
  r: `${BASE}<rect x="12" y="31.5" width="21" height="4.5" rx="1"/><path d="M14.8 31.8 L15.8 17.2 L29.2 17.2 L30.2 31.8 Z"/><rect x="11.8" y="13" width="21.4" height="4.6" rx="1"/><path d="M11.8 13.4 V7.6 H16 V10.4 H20.4 V7.6 H24.6 V10.4 H29 V7.6 H33.2 V13.4 Z"/><path class="d" d="M15.6 17.4 H29.4 M15.2 31.4 H29.8"/>`,
  n: `${BASE}<path d="M13.6 36 C13.4 31 15.8 27 18.6 22.6 C16.4 23.4 14.8 24.8 13 24.6 C10.6 24.4 9.8 22.4 10.6 19.8 C11.8 15.2 14.4 11.2 18.2 9 L19.6 5.2 L21.8 8.4 C26.4 8.2 30.4 11.2 31.6 16.4 C32.8 22 31.8 29.4 31.2 36 Z"/><path class="d" d="M18.6 22.6 C20.4 20.6 22 18.8 22.6 16"/><circle class="e" cx="18.4" cy="13.8" r="1.35"/><circle class="e" cx="12.4" cy="21" r=".9"/>`,
  b: `${BASE}<path d="M14.4 35.6 C16 33.4 19 32.4 22.5 32.4 C26 32.4 29 33.4 30.6 35.6 Z"/><ellipse cx="22.5" cy="31" rx="7.8" ry="2.3"/><path d="M15.6 30 C14 24.2 16.8 17.6 22.5 12.6 C28.2 17.6 31 24.2 29.4 30 Z"/><circle cx="22.5" cy="9.6" r="2.7"/><path class="d" d="M25.6 17.6 L20.2 23.4 M19.8 30.2 H25.2"/>`,
  q: `${BASE}<path d="M12.6 35.4 L9.4 15.4 L16.8 26.4 L16.2 12.4 L22.5 24.6 L28.8 12.4 L28.2 26.4 L35.6 15.4 L32.4 35.4 Z"/><ellipse cx="22.5" cy="33.2" rx="10.2" ry="2.3"/><circle cx="9.4" cy="14" r="2.4"/><circle cx="16.2" cy="10.9" r="2.4"/><circle cx="22.5" cy="9.6" r="2.5"/><circle cx="28.8" cy="10.9" r="2.4"/><circle cx="35.6" cy="14" r="2.4"/><path class="d" d="M13 30.4 C19 28.8 26 28.8 32 30.4"/>`,
  k: `${BASE}<path d="M12.4 35.4 C10.2 30 9.4 24.8 12.4 21.8 C15.6 18.8 20 20.8 22.5 25 C25 20.8 29.4 18.8 32.6 21.8 C35.6 24.8 34.8 30 32.6 35.4 Z"/><path d="M19.4 24.8 C18.8 20.4 20.4 17.4 22.5 15.6 C24.6 17.4 26.2 20.4 25.6 24.8 Z"/><ellipse cx="22.5" cy="33.2" rx="10.2" ry="2.3"/><path class="x" d="M22.5 4.6 V13.4 M18.6 8.6 H26.4"/><path class="y" d="M22.5 4.6 V13.4 M18.6 8.6 H26.4"/><path class="d" d="M13.2 30.4 C19 28.6 26 28.6 31.8 30.4"/>`
};
// dragon knight: horned head, open jaw, wing spines
const DRAGON = `${BASE}<path d="M13.4 36 C13 31 15.4 27 18.4 23.2 C16 24.2 13.6 25.2 11.4 24.6 C9.4 24 8.8 22 10.4 20 L8 17.4 L12 17.6 C13.4 14 15.8 11.2 19.2 9.6 L17.4 4.6 L22 8.6 L24.8 4 L26 9.2 C29.6 10.8 31.8 14 32.4 18.2 L36.6 15.8 L34.6 21.4 L37.4 22.6 L34 25 C33.8 29 32.6 32.6 31.6 36 Z"/><path class="d" d="M18.4 23.2 C20.6 21 22 18.6 22.4 15.8 M27.6 12.6 L30.6 10.6 M29.8 17 L33.6 15.6 M30.6 22 L34.4 21.6 M11.4 20.6 L14.6 20.8"/><circle class="e" cx="18.6" cy="13.6" r="1.5"/>`;
/* --- shape family: minimal (geometric) --- */
const MIN = {
  p: `<rect x="13" y="34" width="19" height="5" rx="1.5"/><path d="M16 34 L19.5 21 L25.5 21 L29 34 Z"/><circle cx="22.5" cy="15" r="5.5"/>`,
  r: `<rect x="12" y="34" width="21" height="5" rx="1.5"/><rect x="15" y="16" width="15" height="18"/><path d="M13 16 V9 H17.5 V12 H20.3 V9 H24.7 V12 H27.5 V9 H32 V16 Z"/>`,
  n: `<rect x="12" y="34" width="21" height="5" rx="1.5"/><path d="M15 34 L17 24 L12 22 L14 13 L22 7 L30 12 L31 34 Z"/><circle class="e" cx="21" cy="14" r="1.4"/>`,
  b: `<rect x="12" y="34" width="21" height="5" rx="1.5"/><path d="M16 34 L18 29 L27 29 L29 34 Z"/><ellipse cx="22.5" cy="20" rx="6.5" ry="9"/><circle cx="22.5" cy="8.5" r="2.5"/><path class="d" d="M25 15 L20 21"/>`,
  q: `<rect x="12" y="34" width="21" height="5" rx="1.5"/><path d="M13 34 L10 13 L16.5 22 L22.5 9 L28.5 22 L35 13 L32 34 Z"/><circle cx="10" cy="12" r="2.2"/><circle cx="22.5" cy="8" r="2.2"/><circle cx="35" cy="12" r="2.2"/>`,
  k: `<rect x="12" y="34" width="21" height="5" rx="1.5"/><path d="M14 34 L15.5 17 L29.5 17 L31 34 Z"/><path class="x" d="M22.5 4 V14 M18 8.5 H27"/><path class="y" d="M22.5 4 V14 M18 8.5 H27"/>`
};
/* --- shape family: pixel (8-bit) built from bitmaps --- */
const BITMAPS = {
  p: ['....##....', '...####...', '...####...', '....##....', '...####...', '....##....', '...####...', '..######..', '.########.'],
  r: ['.#.##.##.#', '.########.', '..######..', '..######..', '..######..', '..######..', '.########.', '##########', '##########'],
  n: ['....###...', '...######.', '..###.####', '.####..###', '.##...####', '.....#####', '....######', '...#######', '.#########'],
  b: ['....##....', '...####...', '..##.###..', '..#.####..', '..######..', '...####...', '....##....', '..######..', '.########.'],
  q: ['#...##...#', '##.####.##', '##########', '.########.', '..######..', '..######..', '...####...', '..######..', '.########.'],
  k: ['....##....', '..######..', '....##....', '.########.', '##########', '.########.', '..######..', '..######..', '.########.']
};
const PIX = {};
for (const [t, rows] of Object.entries(BITMAPS)) {
  // dark outline layer first (each pixel slightly larger), then the fill pixels on top: a clean 8-bit contour
  let back = '', front = ''; const cell = 3.6, ox = 4.5, oy = 6;
  rows.forEach((row, y) => row.split('').forEach((c, x) => { if (c !== '#') return; const px = ox + x * cell, py = oy + y * cell; back += `<rect class="o" x="${(px - 1).toFixed(1)}" y="${(py - 1).toFixed(1)}" width="${(cell + 2).toFixed(1)}" height="${(cell + 2).toFixed(1)}"/>`; front += `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${(cell + .1).toFixed(1)}" height="${(cell + .1).toFixed(1)}"/>`; }));
  PIX[t] = back + front;
}
/* --- shape family: letters (German notation) --- */
const LET = {}; const L = { k: 'K', q: 'D', r: 'T', b: 'L', n: 'S', p: 'B' };
for (const t of 'kqrbnp') LET[t] = `<circle cx="22.5" cy="22.5" r="16.5"/><text x="22.5" y="29.5" text-anchor="middle" font-family="Bricolage Grotesque, Segoe UI, sans-serif" font-weight="800" font-size="21">${L[t]}</text>`;
const SHAPESETS = { classic: SHAPES, minimal: MIN, pixel: PIX, letters: LET };
const STYLES = {
  minimal: { shapes: 'minimal', w: { fill: '#f4f2ee', stroke: '#2b2925', det: '#2b2925', eye: '#2b2925', inner: '#f4f2ee' }, b: { fill: '#2f2d2a', stroke: '#0c0b0a', det: '#e8e4dc', eye: '#e8e4dc', inner: '#5a5651' }, sw: 1.6 },
  pixel: { shapes: 'pixel', w: { fill: '#ffffff', stroke: '#1a1a1a', det: '#1a1a1a', eye: '#1a1a1a', inner: '#ffffff' }, b: { fill: '#2a2a36', stroke: '#c9cde0', det: '#c9cde0', eye: '#c9cde0', inner: '#2a2a36' }, sw: 0 },
  buchstaben: { shapes: 'letters', w: { fill: '#fbfaf7', stroke: '#3a3733', det: '#2b2925', eye: '#2b2925', inner: '#fbfaf7' }, b: { fill: '#2f2d2a', stroke: '#0c0b0a', det: '#f4f2ee', eye: '#f4f2ee', inner: '#2f2d2a' }, sw: 1.6 },
  holz: { w: { fill: 'url(#zzgh1)', stroke: '#5b3a1c', det: '#5b3a1c', eye: '#5b3a1c', inner: '#f6e2c2' }, b: { fill: 'url(#zzgh2)', stroke: '#1f1208', det: '#e5c79d', eye: '#e5c79d', inner: '#7a4b26' }, sw: 1.4 },
  ozean: { w: { fill: 'url(#zzgo1)', stroke: '#11425e', det: '#11425e', eye: '#11425e', inner: '#ffffff' }, b: { fill: 'url(#zzgo2)', stroke: '#061a26', det: '#9fe3ff', eye: '#9fe3ff', inner: '#2a7ea8' }, sw: 1.4 },
  rubin: { w: { fill: 'url(#zzgr1)', stroke: '#1d5b34', det: '#1d5b34', eye: '#1d5b34', inner: '#ffffff' }, b: { fill: 'url(#zzgr2)', stroke: '#3a0710', det: '#ffc2cc', eye: '#ffc2cc', inner: '#9c1c33' }, sw: 1.4 },
  klassisch: { w: { fill: 'url(#zzgw)', stroke: '#24211e', det: '#24211e', eye: '#24211e', inner: '#ffffff' }, b: { fill: 'url(#zzgb)', stroke: '#0e0d0c', det: '#e9e5dd', eye: '#e9e5dd', inner: '#6a6560' }, sw: 1.5 },
  flach: { w: { fill: '#fbfaf7', stroke: '#3a3733', det: '#3a3733', eye: '#3a3733', inner: '#fbfaf7' }, b: { fill: '#4b4844', stroke: '#1b1a18', det: '#d8d3ca', eye: '#d8d3ca', inner: '#6e6a65' }, sw: 1.2 },
  turnier: { w: { fill: '#f3e9d6', stroke: '#5a4630', det: '#5a4630', eye: '#5a4630', inner: '#f3e9d6' }, b: { fill: 'url(#zzgt)', stroke: '#1a120b', det: '#e7d2b2', eye: '#e7d2b2', inner: '#8a6040' }, sw: 1.4 },
  gold: { w: { fill: 'url(#zzgg)', stroke: '#6b4a08', det: '#6b4a08', eye: '#6b4a08', inner: '#fff3c4' }, b: { fill: 'url(#zzgz)', stroke: '#2e1606', det: '#f3c98a', eye: '#f3c98a', inner: '#b06a2c' }, sw: 1.4 },
  neon: { w: { fill: '#0f2a33', stroke: '#2ff3e0', det: '#2ff3e0', eye: '#2ff3e0', inner: '#2ff3e0' }, b: { fill: '#2a0f2b', stroke: '#ff4fd8', det: '#ff4fd8', eye: '#ff4fd8', inner: '#ff4fd8' }, sw: 1.8 },
  kristall: { w: { fill: 'url(#zzgi)', stroke: '#5b8fb0', det: '#4a7fa0', eye: '#4a7fa0', inner: '#ffffff' }, b: { fill: 'url(#zzgs)', stroke: '#141a22', det: '#c8d6e6', eye: '#c8d6e6', inner: '#55606e' }, sw: 1.3 }
};
Z.PIECE_SETS = [{ id: 'klassisch', name: 'Klassisch' }, { id: 'flach', name: 'Flach' }, { id: 'turnier', name: 'Turnier' }, { id: 'minimal', name: 'Minimal' }, { id: 'pixel', name: 'Pixel' }, { id: 'buchstaben', name: 'Buchstaben' }, { id: 'holz', name: 'Holz' }, { id: 'ozean', name: 'Ozean' }, { id: 'rubin', name: 'Rubin' }, { id: 'symbole', name: 'Symbole' }, { id: 'gold', name: 'Gold', premium: true }, { id: 'neon', name: 'Neon', premium: true }, { id: 'kristall', name: 'Kristall', premium: true }];
const DEFS = '<linearGradient id="zzgw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#f3f0ea"/><stop offset="1" stop-color="#d6d0c5"/></linearGradient>'
  + '<linearGradient id="zzgb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a5652"/><stop offset=".5" stop-color="#34312e"/><stop offset="1" stop-color="#1c1a18"/></linearGradient>'
  + '<linearGradient id="zzgt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7a5536"/><stop offset="1" stop-color="#3b2516"/></linearGradient>'
  + '<linearGradient id="zzgg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b0"/><stop offset=".5" stop-color="#e9b93b"/><stop offset="1" stop-color="#a8740f"/></linearGradient>'
  + '<linearGradient id="zzgz" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c98a4b"/><stop offset=".55" stop-color="#8a4f1f"/><stop offset="1" stop-color="#4a2709"/></linearGradient>'
  + '<linearGradient id="zzgi" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset="1" stop-color="#bfe2f5" stop-opacity=".85"/></linearGradient>'
  + '<linearGradient id="zzgs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6c7a8c" stop-opacity=".9"/><stop offset="1" stop-color="#1d242e" stop-opacity=".95"/></linearGradient>'
  + '<linearGradient id="zzgh1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8e6c8"/><stop offset=".6" stop-color="#e2bf8c"/><stop offset="1" stop-color="#c4955a"/></linearGradient>'
  + '<linearGradient id="zzgh2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8a5a32"/><stop offset=".6" stop-color="#5c3a1d"/><stop offset="1" stop-color="#3a220f"/></linearGradient>'
  + '<linearGradient id="zzgo1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#bfe6f7"/></linearGradient>'
  + '<linearGradient id="zzgo2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a7ea8"/><stop offset="1" stop-color="#0b2f45"/></linearGradient>'
  + '<linearGradient id="zzgr1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8fff0"/><stop offset="1" stop-color="#7fd39a"/></linearGradient>'
  + '<linearGradient id="zzgr2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e0405a"/><stop offset="1" stop-color="#6e0c1e"/></linearGradient>';
function paint(shape, st, c) {
  const col = st[c];
  return shape.replace(/<(rect|path|ellipse|circle)( class="(d|e|x|y|o)")?/g, (m0, tag, cl, kind) => {
    if (kind === 'o') return `<${tag} fill="${col.stroke}" stroke="none"`;
    if (kind === 'd') return `<${tag} fill="none" stroke="${col.det}" stroke-width="1.1" stroke-linecap="round"`;
    if (kind === 'e') return `<${tag} fill="${col.eye}" stroke="none"`;
    if (kind === 'y') return `<${tag} fill="none" stroke="${col.inner}" stroke-width="1.1" stroke-linecap="round"`;
    if (kind === 'x') return `<${tag} fill="none" stroke="${col.stroke}" stroke-width="2.6" stroke-linecap="round"`;
    return `<${tag} fill="${col.fill}" stroke="${col.stroke}" stroke-width="${st.sw}" stroke-linejoin="round"`;
  }).replace(/<text /g, `<text fill="${col.det}" `);
}
const shapesOf = st => SHAPESETS[(st && st.shapes) || 'classic'];
const dragonOn = () => S.eco && S.eco.equip && S.eco.equip.knight === 'drache';
function buildSprite() {
  const old = document.getElementById('zz-sprite'); if (old) old.remove();
  const cur = STYLES[S.pieceSet] || STYLES.klassisch;
  let sym = '';
  const curShapes = shapesOf(cur);
  for (const c of ['w', 'b']) for (const t of 'pnbrqk') sym += `<symbol id="zz-${c}${t}" viewBox="0 0 45 45">${paint(t === 'n' && dragonOn() && curShapes !== LET ? DRAGON : curShapes[t], cur, c)}</symbol>`;
  // previews: knight of every style, plus the dragon
  for (const [id, st] of Object.entries(STYLES)) for (const c of ['w', 'b']) sym += `<symbol id="zz-prev-${id}-${c}" viewBox="0 0 45 45">${paint(shapesOf(st).n, st, c)}</symbol>`;
  for (const c of ['w', 'b']) sym += `<symbol id="zz-dragon-${c}" viewBox="0 0 45 45">${paint(DRAGON, cur, c)}</symbol>`;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'zz-sprite'; svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
  svg.innerHTML = `<defs>${DEFS}</defs>${sym}`;
  document.body.prepend(svg);
  document.querySelectorAll('.sq').forEach(d => { d._h = null; });
}
Z.rebuildSprite = buildSprite;
Z.pieceSetPreview = id => id === 'symbole' ? glyphHTML('N') + glyphHTML('n') : `<svg class="pcs" viewBox="0 0 45 45"><use href="#zz-prev-${id}-w"/></svg><svg class="pcs" viewBox="0 0 45 45"><use href="#zz-prev-${id}-b"/></svg>`;
const glyphHTML = Z.pieceHTML;
Z.pieceHTML = p => {
  if (S.pieceSet === 'symbole') return glyphHTML(p);
  const c = p < 'a' ? 'w' : 'b', t = p.toLowerCase();
  return `<svg class="pcs" viewBox="0 0 45 45" aria-hidden="true"><use href="#zz-${c}${t}"/></svg>`;
};
const owns = id => { const set = Z.PIECE_SETS.find(x => x.id === id); return !set || !set.premium || (S.eco && S.eco.owned && S.eco.owned[id]); };
Z.setPieceSet = id => {
  if (!owns(id)) { if (Z.toast) Z.toast('Diesen Figurenstil gibt es im Shop gegen Edelsteine.'); return; }
  S.pieceSet = id; Z.save(); buildSprite();
  if (Z.current()) Z.route();
};
Z.nextPieceSet = () => { const list = Z.PIECE_SETS.filter(x => owns(x.id)); const i = list.findIndex(x => x.id === S.pieceSet); Z.setPieceSet(list[(i + 1) % list.length].id); };
if (!S.pieceSet) S.pieceSet = 'klassisch';
buildSprite();
})(window.Z = window.Z || {});
