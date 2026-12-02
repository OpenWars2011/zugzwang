/* Zugzwang – core: store, helpers, board, worker, router */
(function (Z) {
'use strict';
const E = self.Engine;
Z.E = E;
const $ = Z.$ = (s, r = document) => r.querySelector(s);
Z.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = Z.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
Z.h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

/* ---------- pieces ---------- */
const FILL = Z.FILL = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟︎' };
const LINE = Z.LINE = { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' };
const pieceHTML = Z.pieceHTML = p => { const t = p.toLowerCase(); return p < 'a' ? `<span class="pc w"><b>${FILL[t]}</b><i>${LINE[t]}</i></span>` : `<span class="pc b"><b>${FILL[t]}</b></span>`; };
Z.fig = san => esc(san).replace(/[KQRBN]/g, c => `<span class="fig">${FILL[c.toLowerCase()]}</span>`);
Z.lastOf = uci => uci ? [E.sqIdx(uci.slice(0, 2)), E.sqIdx(uci.slice(2, 4))] : null;
Z.shortKey = f => f.split(' ').slice(0, 4).join(' ');
Z.fmtClock = ms => { ms = Math.max(0, ms); if (ms < 20000) { const s = ms / 1000; return '0:' + (s < 10 ? '0' : '') + s.toFixed(1); } const t = Math.ceil(ms / 1000); const h = Math.floor(t / 3600); const m = Math.floor(t % 3600 / 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(t % 60).padStart(2, '0'); };
Z.fmtDate = t => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
Z.fmtTime = t => new Date(t).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
Z.expected = (a, b) => 1 / (1 + Math.pow(10, (b - a) / 400));
// interpolate engine settings from an Elo number
const lerp = (pts, x) => { for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); } return pts[pts.length - 1][1]; };
Z.customBot = elo => {
  elo = Math.max(50, Math.min(3000, Math.round(elo / 50) * 50));
  const base = { id: 'custom-' + elo, name: 'Robo ' + elo, elo, glyph: elo >= 1800 ? '\u265A' : elo >= 1200 ? '\u265C' : elo >= 600 ? '\u265E' : '\u265F\uFE0E', tint: elo >= 2400 ? '#e0b34a' : elo >= 1800 ? '#7fb04a' : elo >= 1200 ? '#5b8fd6' : '#a8a49e', custom: true };
  if (elo >= 1800) {
    // Stockfish takes over: skill level 4…20, more thinking time the higher the Elo
    const skill = Math.max(0, Math.min(20, Math.round((elo - 1500) / 75)));
    return Object.assign(base, { sf: true, skill, time: Math.round(300 + (elo - 1800) / 1200 * 1700), depth: 64, noise: 0, blunder: 0, blurb: `Stockfish auf Stufe ${skill} von 20.` });
  }
  const depth = elo < 600 ? 1 : elo < 1000 ? 2 : elo < 1400 ? 3 : elo < 1650 ? 4 : 5;
  const noise = Math.round(lerp([[50, 700], [400, 300], [800, 160], [1200, 70], [1600, 20], [1800, 10]], elo));
  const blunder = Math.round(lerp([[50, 0.65], [400, 0.3], [800, 0.12], [1200, 0.05], [1600, 0.01], [1800, 0]], elo) * 100) / 100;
  return Object.assign(base, { depth, noise, blunder, time: Math.round(lerp([[50, 150], [1000, 500], [1800, 1100]], elo)), blurb: `Eigene Engine: Tiefe ${depth}, ${Math.round(blunder * 100)} % Zufallszüge.` });
};
Z.botById = id => id === 'coach' ? Z.COACH : String(id).startsWith('custom-') ? Z.customBot(+String(id).slice(7)) : Z.BOTS.find(b => b.id === id);
Z.fmtEval = (cp, mate) => mate ? (mate > 0 ? '#' + mate : '#-' + Math.abs(mate)) : (cp > 0 ? '+' : '') + (cp / 100).toFixed(1);
Z.captured = pos => {
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 }, have = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  const mat = { w: 0, b: 0 };
  for (const p of pos.b) { if (!p) continue; const t = p.toLowerCase(), c = p < 'a' ? 'w' : 'b'; if (t !== 'k') { have[c][t]++; mat[c] += { p: 1, n: 3, b: 3, r: 5, q: 9 }[t]; } }
  const taken = c => { const o = c === 'w' ? 'b' : 'w'; let s = ''; for (const t of ['q', 'r', 'b', 'n', 'p']) for (let i = 0; i < Math.max(0, start[t] - have[o][t]); i++) s += FILL[t]; return s; };
  return { w: taken('w'), b: taken('b'), diff: mat.w - mat.b };
};
Z.movesToPgn = (moves, startFen, tags) => {
  let p = E.parseFEN(startFen || E.START), out = '';
  const t = Object.assign({ Event: 'Zugzwang', Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'), White: '?', Black: '?', Result: '*' }, tags || {});
  if (startFen && startFen !== E.START) { t.SetUp = '1'; t.FEN = startFen; }
  const head = Object.entries(t).map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`).join('\n');
  moves.forEach((u, i) => { const m = E.fromUci(p, u); if (!m) return; if (p.turn === 'w') out += p.full + '. '; else if (i === 0) out += p.full + '... '; out += E.san(p, m) + ' '; p = E.play(p, m); });
  return head + '\n\n' + out + t.Result;
};
Z.parsePgnMoves = (txt, startFen) => {
  const body = txt.replace(/\[[^\]]*\]/g, ' ').replace(/\{[^}]*\}/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/\d+\.(\.\.)?/g, ' ').replace(/1-0|0-1|1\/2-1\/2|\*/g, ' ');
  let p = E.parseFEN(startFen || E.START); const out = [];
  for (const tok of body.split(/\s+/).filter(Boolean)) { const m = E.fromSan(p, tok.replace(/0/g, 'O')); if (!m) break; out.push(E.uci(m)); p = E.play(p, m); }
  return out;
};

Z.downloadText = async (name, text) => {
  try { const d = window.claude && window.claude.use ? await window.claude.use('downloads') : null; if (d) { await d.save({ filename: name, data: text }); return; } } catch (e) { /* fall back */ }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { Z.toast && Z.toast('Download nicht möglich. Nutze „PGN kopieren“.'); }
};
/* ---------- store ---------- */
const KEY = 'zugzwang.v2';
const defaults = () => ({
  name: 'Spieler', ratings: { rapid: 800, blitz: 800, bullet: 800, casual: 800 }, rh: { rapid: [800], blitz: [800], bullet: [800], casual: [800] },
  puzzle: { rating: 800, rh: [800], solved: {}, tries: 0, ok: 0 }, daily: {}, rush: { '3': 0, '5': 0, 'surv': 0 }, duel: { w: 0, l: 0 },
  games: [], days: [], sound: true, active: null, homeTc: '10', lessons: {}, drills: {}, vision: { best: 0 }, solo: { solved: 0 },
  collections: [{ id: 'fav', name: 'Favoriten', items: [] }], boardTheme: 'gruen', tour: null, tv: { table: {}, games: 0 }, league: {}, coachTips: true
});
let S = defaults();
try {
  let raw = localStorage.getItem(KEY);
  if (!raw) raw = localStorage.getItem('zugzwang.v1');
  if (raw) { const d = JSON.parse(raw); S = Object.assign(defaults(), d); S.puzzle = Object.assign(defaults().puzzle, d.puzzle || {}); S.rush = Object.assign(defaults().rush, d.rush || {}); }
} catch (e) { /* storage unavailable */ }
Z.S = S;
Z.save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };
const dayKey = Z.dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
Z.weekKey = (d = new Date()) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return t.getUTCFullYear() + '-W' + Math.ceil(((t - y) / 86400000 + 1) / 7); };
Z.markActive = () => { const k = dayKey(); if (!S.days.includes(k)) { S.days.push(k); if (S.days.length > 400) S.days.shift(); } };
Z.streak = () => { const set = new Set(S.days); const d = new Date(); let n = 0; if (!set.has(dayKey(d))) d.setDate(d.getDate() - 1); while (set.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); } return n; };
Z.addLeague = pts => { const wk = Z.weekKey(); if (S.league.week !== wk) S.league = { week: wk, pts: 0 }; S.league.pts += pts; Z.save(); Z.emit('league'); };
Z.leaguePts = () => S.league.week === Z.weekKey() ? S.league.pts : 0;
Z.LEAGUES = [{ min: 0, name: 'Holzliga' }, { min: 10, name: 'Bronzeliga' }, { min: 30, name: 'Silberliga' }, { min: 60, name: 'Goldliga' }, { min: 100, name: 'Kristallliga' }];
Z.leagueOf = pts => Z.LEAGUES.filter(l => pts >= l.min).pop();

/* ---------- events ---------- */
const subs = {};
Z.on = (ev, fn) => { (subs[ev] = subs[ev] || []).push(fn); };
Z.emit = (ev, data) => (subs[ev] || []).forEach(f => { try { f(data); } catch (e) { console.error(e); } });

/* ---------- toast ---------- */
Z.toast = (html, opts = {}) => {
  const box = $('#toasts'); const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = html;
  box.appendChild(t);
  const close = () => t.remove();
  t.addEventListener('click', e => { const b = e.target.closest('[data-toast]'); if (b) { opts.onAction && opts.onAction(b.dataset.toast); close(); } });
  setTimeout(close, opts.ms || 4500);
  return close;
};

/* ---------- sound ---------- */
let ac = null;
Z.clack = (capture) => {
  if (!S.sound) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const t = ac.currentTime, len = capture ? 0.09 : 0.05;
    const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * len), ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = capture ? 900 : 1500; f.Q.value = 1.2;
    const g = ac.createGain(); g.gain.value = capture ? 1.1 : 0.8;
    src.connect(f).connect(g).connect(ac.destination); src.start(t);
  } catch (e) { /* audio unavailable */ }
};
Z.ding = (good) => {
  if (!S.sound) return;
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = good ? 880 : 220; g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.18, ac.currentTime + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.25); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.26); } catch (e) { }
};

/* ---------- engine workers ---------- */
const WORKER_TAIL = '\nonmessage=function(e){var d=e.data,r=null;try{var E=self.Engine;if(d.fn==="search"){var p=E.parseFEN(d.fen,d.opts.variant);if(d.opts.checks)p.checks=d.opts.checks;r=E.search(p,d.opts);}else if(d.fn==="analyze"){r=E.analyzeGame(d.fen,d.moves,d.opts);}else if(d.fn==="scores"){r=E.rootScores(E.parseFEN(d.fen,d.opts.variant),d.opts.depth,d.opts);}else if(d.fn==="line"){r=E.line(E.parseFEN(d.fen,d.opts.variant),d.opts.n||4,d.opts);}}catch(err){r=null;}postMessage({id:d.id,r:r});};';
let engineSrc = null;
const pools = {};
async function getSrc() {
  if (engineSrc) return engineSrc;
  const tag = document.getElementById('engine-inline');
  if (tag && tag.textContent.length > 100) return (engineSrc = tag.textContent);
  try { const r = await fetch('engine.js'); if (r.ok) engineSrc = await r.text(); } catch (e) { /* fall back */ }
  return engineSrc;
}
// separate worker per lane so play, analysis and TV don't block each other
async function lane(name) {
  if (pools[name] !== undefined) return pools[name];
  const src = await getSrc();
  let w = null;
  if (src) { try { w = new Worker(URL.createObjectURL(new Blob([src + WORKER_TAIL], { type: 'text/javascript' }))); w.pending = new Map(); w.seq = 0; w.onmessage = e => { const p = w.pending.get(e.data.id); if (p) { w.pending.delete(e.data.id); p(e.data.r); } }; } catch (e) { w = null; } }
  pools[name] = w; return w;
}
Z.engine = async (laneName, msg) => {
  const w = await lane(laneName || 'play');
  if (w) return new Promise(res => { const id = ++w.seq; w.pending.set(id, res); w.postMessage(Object.assign({ id }, msg)); });
  await new Promise(r => setTimeout(r, 20));
  if (msg.fn === 'search') { const p = E.parseFEN(msg.fen, msg.opts.variant); if (msg.opts.checks) p.checks = msg.opts.checks; return E.search(p, msg.opts); }
  if (msg.fn === 'analyze') return E.analyzeGame(msg.fen, msg.moves, msg.opts);
  if (msg.fn === 'scores') return E.rootScores(E.parseFEN(msg.fen, msg.opts.variant), msg.opts.depth, msg.opts);
  if (msg.fn === 'line') return E.line(E.parseFEN(msg.fen, msg.opts.variant), msg.opts.n || 4, msg.opts);
  return null;
};
Z.resetLane = name => { const w = pools[name]; if (w) { w.terminate(); delete pools[name]; } };

/* ---------- board ---------- */
Z.makeBoard = function (el, cfg = {}) {
  const B = { flip: false, pos: null, sel: -1, last: null, hint: -1, marks: {}, badge: null, arrows: [], targets: [], coords: cfg.coords !== false, interactive: () => false, free: false, onMove: null, onSquare: null, _legal: null, _legalFen: null };
  el.classList.add('board'); el.innerHTML = '';
  const sqs = [];
  for (let i = 0; i < 64; i++) { const d = document.createElement('div'); d.className = 'sq'; d.dataset.i = i; el.appendChild(d); sqs.push(d); }
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg'); svg.setAttribute('class', 'arrows'); svg.setAttribute('viewBox', '0 0 800 800'); el.appendChild(svg);
  const toSq = i => (B.flip ? 63 - i : i);
  const toDisp = s => (B.flip ? 63 - s : s);
  B.legal = () => { const f = E.toFEN(B.pos) + B.pos.variant; if (f !== B._legalFen) { B._legal = E.legalMoves(B.pos); B._legalFen = f; } return B._legal; };
  B.set = (pos, last) => { B.pos = pos; B.last = last || null; B.sel = -1; B.targets = []; B.render(); };
  B.render = () => {
    const pos = B.pos; if (!pos) return;
    el.classList.toggle('interactive', !!B.interactive());
    const chk = pos.kings[pos.turn] >= 0 && E.inCheck(pos) ? pos.kings[pos.turn] : -1;
    const tset = new Set(B.targets);
    const vis = B.fog && Z.fogVisible ? Z.fogVisible(pos, B.fog) : null;
    for (let i = 0; i < 64; i++) {
      const s = toSq(i), d = sqs[i], r = s >> 3, f = s & 7;
      let cls = 'sq ' + (((r + f) & 1) ? 'd' : 'l');
      if (B.last && (s === B.last[0] || s === B.last[1])) cls += ' last';
      if (s === B.sel) cls += ' sel';
      if (s === B.hint) cls += ' hint';
      if (s === chk) cls += ' chk';
      if (B.marks[s]) cls += ' mk-' + B.marks[s];
      if (tset.has(s)) cls += pos.b[s] ? ' cap' : ' dot';
      const hidden = vis && !vis.has(s);
      if (hidden) cls = cls.replace(' last', '') + ' fog';
      if (d.className !== cls) d.className = cls;
      let html = pos.b[s] && !hidden ? Z.pieceHTML(pos.b[s]) : '';
      if (B.coords) { if ((i & 7) === 0) html += `<span class="rk">${8 - r}</span>`; if ((i >> 3) === 7) html += `<span class="fl">${'abcdefgh'[f]}</span>`; }
      if (B.badge && s === B.badge.sq) html += `<span class="badge" style="background:${B.badge.c.color}">${B.badge.c.sym}</span>`;
      if (d._h !== html) { d.innerHTML = html; d._h = html; }
    }
    // arrows
    let a = '';
    for (const ar of B.arrows) {
      const p1 = toDisp(ar.from), p2 = toDisp(ar.to);
      const x1 = (p1 & 7) * 100 + 50, y1 = (p1 >> 3) * 100 + 50, x2 = (p2 & 7) * 100 + 50, y2 = (p2 >> 3) * 100 + 50;
      const ang = Math.atan2(y2 - y1, x2 - x1), len = Math.hypot(x2 - x1, y2 - y1) - 30;
      const ex = x1 + Math.cos(ang) * len, ey = y1 + Math.sin(ang) * len;
      const col = ar.color || 'rgba(95,191,127,.85)';
      a += `<line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="${col}" stroke-width="18" stroke-linecap="round"/>`;
      const hx = x2 - Math.cos(ang) * 8, hy = y2 - Math.sin(ang) * 8;
      const l = 40, w = 26;
      a += `<polygon fill="${col}" points="${hx},${hy} ${hx - Math.cos(ang) * l - Math.sin(ang) * w},${hy - Math.sin(ang) * l + Math.cos(ang) * w} ${hx - Math.cos(ang) * l + Math.sin(ang) * w},${hy - Math.sin(ang) * l - Math.cos(ang) * w}"/>`;
    }
    if (svg._h !== a) { svg.innerHTML = a; svg._h = a; }
  };
  B.select = s => { B.sel = s; B.targets = s >= 0 ? B.legal().filter(m => m.from === s).map(m => m.to) : []; B.render(); };
  B.tryMove = (from, to) => {
    const ms = B.legal().filter(m => m.from === from && m.to === to);
    B.select(-1);
    if (!ms.length) return;
    if (ms.length > 1) return promoPicker(ms);
    B.onMove && B.onMove(E.uci(ms[0]));
  };
  function promoPicker(ms) {
    const white = B.pos.turn === 'w';
    const box = document.createElement('div'); box.className = 'promo';
    box.innerHTML = '<div class="promo-box" role="dialog" aria-label="Umwandlung wählen">' + ['q', 'r', 'n', 'b'].map(t => `<button type="button" data-p="${t}" aria-label="${{ q: 'Dame', r: 'Turm', n: 'Springer', b: 'Läufer' }[t]}">${Z.pieceHTML(white ? t.toUpperCase() : t)}</button>`).join('') + '</div>';
    box.addEventListener('pointerdown', e => {
      e.stopPropagation();
      const b = e.target.closest('button'); box.remove();
      if (!b) return;
      const m = ms.find(x => x.promo.toLowerCase() === b.dataset.p);
      B.onMove && B.onMove(E.uci(m));
    });
    el.appendChild(box);
  }
  let drag = null;
  const sqFromPoint = (x, y) => { const r = el.getBoundingClientRect(); const c = Math.floor((x - r.left) / r.width * 8), w = Math.floor((y - r.top) / r.height * 8); if (c < 0 || c > 7 || w < 0 || w > 7) return -1; return toSq(w * 8 + c); };
  el.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    const d = e.target.closest('.sq'); if (!d) return;
    const s = toSq(+d.dataset.i);
    if (B.onSquare) { B.onSquare(s, e); return; }
    if (!B.pos) return;
    // normal move when it's our turn, premove while the opponent is thinking
    const pre = !B.interactive() && B.premoveOK && B.premoveOK();
    if (!B.interactive() && !pre) return;
    const side = pre ? B.pmColor : B.pos.turn;
    const p = B.pos.b[s];
    if (B.sel >= 0 && B.targets.includes(s)) { if (pre) B.doPremove(B.sel, s); else B.tryMove(B.sel, s); return; }
    if (p && E.colorOf(p) === side) {
      const wasSel = B.sel === s;
      if (pre) { B.sel = s; B.targets = B.pmTargets ? B.pmTargets(s) : []; B.render(); } else B.select(s);
      const r = el.getBoundingClientRect(), size = r.width / 8;
      const g = document.createElement('div'); g.className = 'ghost'; g.style.width = g.style.height = size + 'px';
      g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px'; g.innerHTML = Z.pieceHTML(p);
      document.body.appendChild(g); d.classList.add('lift');
      drag = { from: s, g, d, wasSel, moved: false, x: e.clientX, y: e.clientY, pre };
      try { el.setPointerCapture(e.pointerId); } catch (_) { }
      e.preventDefault();
    } else { B.select(-1); if (pre && B.onPremoveCancel) B.onPremoveCancel(); }
  });
  // right click cancels all premoves
  el.addEventListener('contextmenu', e => { if (B.onPremoveCancel && B.premoveOK && B.premoveOK()) { e.preventDefault(); B.onPremoveCancel(); } });
  B.doPremove = (from, to) => { B.sel = -1; B.targets = []; B.onPremove && B.onPremove(from, to); };
  el.addEventListener('pointermove', e => {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 4) drag.moved = true;
    drag.g.style.left = e.clientX + 'px'; drag.g.style.top = e.clientY + 'px';
  });
  const endDrag = e => {
    if (!drag) return;
    const dr = drag; drag = null; dr.g.remove(); dr.d.classList.remove('lift');
    const s = e.type === 'pointercancel' ? -1 : sqFromPoint(e.clientX, e.clientY);
    if (s >= 0 && s !== dr.from && B.targets.includes(s)) { if (dr.pre) B.doPremove(dr.from, s); else B.tryMove(dr.from, s); }
    else if (s === dr.from && !dr.moved && dr.wasSel) B.select(-1);
    else B.render();
  };
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);
  return B;
};
Z.miniBoard = (fen, flip, last) => { const d = document.createElement('div'); const B = Z.makeBoard(d, { coords: false }); B.flip = !!flip; B.set(E.parseFEN(fen), last); d.classList.add('mini'); return d; };

/* ---------- player names ---------- */
Z.avatar = (glyph, tint, cls) => `<span class="avatar ${cls || ''}" style="color:${tint || '#c9d1db'}">${glyph}</span>`;

/* ---------- confirm button helper (two-step, in page) ---------- */
Z.twoStep = (btn, label, fn) => {
  if (btn.dataset.armed) { delete btn.dataset.armed; fn(); return; }
  const orig = btn.textContent; btn.dataset.armed = '1'; btn.textContent = label;
  setTimeout(() => { if (btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = orig; } }, 3500);
};

/* ---------- router ---------- */
Z.views = {};
Z.view = (id, def) => { Z.views[id] = Object.assign({ id }, def); };
Z.GROUPS = [
  { id: 'start', label: 'Start', icon: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>' },
  { id: 'spielen', label: 'Spielen', icon: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2"/><path d="M10 2h4"/>', items: ['bots', 'online', 'royale', 'coach', 'turniere', 'varianten', 'chatschach', 'statistik', 'partien'] },
  { id: 'taktik', label: 'Taktik', icon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>', items: ['feed', 'aufgaben', 'tagesaufgabe', 'rush', 'duell', 'training', 'solo'] },
  { id: 'lernen', label: 'Lernen', icon: '<path d="M2 8l10-5 10 5-10 5z"/><path d="M6 10v5c3 2 9 2 12 0v-5"/>', items: ['pfad', 'lektionen', 'artikel', 'begriffe', 'regeln'] },
  { id: 'trainieren', label: 'Trainieren', icon: '<path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"/>', items: ['analyse', 'review', 'eroeffnungen', 'endspiele', 'vision', 'explorer', 'klassenzimmer', 'einblicke'] },
  { id: 'zusehen', label: 'Zusehen', icon: '<circle cx="7" cy="14" r="4"/><circle cx="17" cy="14" r="4"/><path d="M10 13h4M3 13l2-7h4M21 13l-2-7h-4"/>', items: ['wm', 'tv', 'streamer', 'wetten', 'live', 'events'] },
  { id: 'community', label: 'Community', icon: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14c3 0 6 2 6 5"/>', items: ['profil', 'gilden', 'mitglieder', 'freunde', 'clubs', 'foren', 'blogs', 'bestenliste', 'liga'] },
  { id: 'andere', label: 'Andere', icon: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>', items: ['pass', 'shop', 'sammlungen', 'datenbank', 'eroeffnungen', 'begriffe', 'regeln', 'explorer', 'beratung', 'solo', 'tv', 'vision', 'tools', 'einstellungen'] }
];
let current = null, currentView = null;
Z.current = () => current;
Z.go = id => { if (location.hash === '#' + id) Z.route(); else location.hash = id; };
Z.groupOf = id => { const g = Z.GROUPS.find(g => g.id === id || (g.items || []).includes(id)); return g ? g.id : (Z.views[id] && Z.views[id].group) || 'start'; };
Z.route = () => {
  let id = location.hash.slice(1);
  if (!Z.views[id]) id = 'start';
  if (currentView && currentView.leave) { try { currentView.leave(); } catch (e) { console.error(e); } }
  current = id; currentView = Z.views[id];
  const root = $('#view'); root.innerHTML = ''; root.onclick = null; root.className = 'wrap view-' + id;
  const grp = Z.groupOf(id);
  Z.$$('.nav a').forEach(a => a.classList.toggle('on', a.dataset.v === grp || (a.dataset.v === 'mehr' && !['start', 'spielen', 'taktik', 'lernen'].includes(grp))));
  if (currentView.title && id !== grp && !currentView.noHead) {
    const g = Z.GROUPS.find(x => x.id === grp);
    root.appendChild(Z.h(`<div class="crumbs"><a href="#${grp}">${g ? g.label : ''}</a><span>/</span><b>${esc(currentView.title)}</b></div>`));
  }
  try { currentView.render(root); } catch (e) { console.error(e); root.appendChild(Z.h(`<div class="card empty"><b>Diese Seite konnte nicht geladen werden</b>${esc(e.message)}</div>`)); }
  window.scrollTo(0, 0);
};
window.addEventListener('hashchange', Z.route);

// hub pages for groups
const hubView = (g) => ({
  title: g.label, group: g.id, noHead: true,
  render(root) {
    root.appendChild(Z.h(`<div class="view-head"><h1>${g.label}</h1></div>`));
    const grid = Z.h('<div class="hub"></div>');
    for (const id of g.items) {
      const v = Z.views[id]; if (!v) continue;
      grid.appendChild(Z.h(`<a class="hub-tile" href="#${id}"><span class="hub-ico" style="background:${v.color || 'var(--panel-2)'}">${v.icon || '&#9823;'}</span><span class="hub-txt"><b>${esc(v.title)}</b><small>${esc(v.desc || '')}</small></span></a>`));
    }
    root.appendChild(grid);
  }
});
Z.initHubs = () => {
  for (const g of Z.GROUPS) if (g.items) Z.view(g.id, hubView(g));
  Z.view('mehr', { title: 'Mehr', group: 'mehr', noHead: true, render(root) {
    root.appendChild(Z.h('<div class="view-head"><h1>Mehr</h1></div>'));
    for (const g of Z.GROUPS.filter(g => !['start', 'spielen', 'taktik', 'lernen'].includes(g.id))) {
      root.appendChild(Z.h(`<h2 class="sec">${g.label}</h2>`));
      const grid = Z.h('<div class="hub"></div>');
      for (const id of g.items) { const v = Z.views[id]; if (v) grid.appendChild(Z.h(`<a class="hub-tile" href="#${id}"><span class="hub-ico" style="background:${v.color || 'var(--panel-2)'}">${v.icon || ''}</span><span class="hub-txt"><b>${esc(v.title)}</b><small>${esc(v.desc || '')}</small></span></a>`)); }
      root.appendChild(grid);
    }
  } });
};

/* ---------- games table ---------- */
Z.resultFor = g => g.result === '½-½' ? 'd' : ((g.result === '1-0') === (g.myColor === 'w') ? 'w' : 'l');
Z.gamesTable = (list, opts = {}) => {
  if (!list.length) return '<div class="empty"><b>Noch keine Partien</b>Starte eine Partie gegen einen Bot, online oder gegen einen Freund. Sie erscheint dann hier.</div>';
  return '<div class="table-wrap"><table><thead><tr><th>Art</th><th>Spieler</th><th>Ergebnis</th><th>Genauigkeit</th><th>Züge</th><th>Datum</th></tr></thead><tbody>' + list.map(g => {
    const bot = Z.botById(g.opp);
    const oppName = g.kind === 'online' ? esc(g.oppName || 'Gegner') + (g.oppRating ? ` (${g.oppRating})` : '') : bot ? `${bot.name} (${bot.elo})` : 'Freund am Brett';
    const me = `${esc(S.name)}${g.rating ? ` (${g.rating})` : ''}`;
    const white = g.myColor === 'w' ? me : oppName, black = g.myColor === 'w' ? oppName : me;
    const r = Z.resultFor(g);
    const chip = g.opp === 'local' ? `<span class="chip d">${g.result}</span>` : `<span class="chip ${r}">${{ w: '+', l: '−', d: '=' }[r]}</span>`;
    const delta = g.delta != null ? ` <span class="delta ${g.delta > 0 ? 'pos' : g.delta < 0 ? 'neg' : 'zero'}">${g.delta > 0 ? '+' : ''}${g.delta}</span>` : '';
    const tcInfo = Z.TC[g.tc] || Z.TC.none;
    const opName = (Z.openingOf(g.moves, g.startFen) || [])[1];
    const kind = { online: 'Online', bot: 'Bot', coach: 'Coach', local: 'Lokal', tourney: 'Turnier', drill: 'Übung' }[g.kind || (g.opp === 'local' ? 'local' : 'bot')] || 'Bot';
    const acc = g.acc && g.review ? `<button class="btn tiny" data-analyse="${g.id}" type="button">${g.myColor === 'w' ? g.acc.w : g.acc.b} · Review</button>` : g.acc ? `<span class="num">${g.myColor === 'w' ? g.acc.w : g.acc.b}</span><br><small class="note num">${g.myColor === 'w' ? g.acc.b : g.acc.w}</small>` : `<button class="btn tiny" data-analyse="${g.id}" type="button">Analysieren</button>`;
    return `<tr data-g="${g.id}"><td>${tcInfo.label}<br><small class="note">${kind}${g.variant && g.variant !== 'standard' ? ' · ' + (Z.VARIANTS.find(v => v.id === g.variant) || {}).name : ''}</small></td><td><div class="who"><span><i class="sw w"></i>${white}</span><span><i class="sw b"></i>${black}</span></div></td><td>${chip}${delta}<br><small class="note">${Z.REASON[g.reason] || ''}</small>${opName ? `<br><small class="op-name">${esc(opName)}</small>` : ''}</td><td>${acc}</td><td>${Math.ceil(g.moves.length / 2)}</td><td>${Z.fmtDate(g.date)}</td></tr>`;
  }).join('') + '</tbody></table></div>';
};
document.addEventListener('click', e => {
  const an = e.target.closest('[data-analyse]');
  if (an) { e.stopPropagation(); const g = S.games.find(x => String(x.id) === an.dataset.analyse); if (g) Z.openAnalysis({ startFen: g.startFen || E.START, moves: g.moves, variant: g.variant, gameId: g.id, review: true, title: 'Partieanalyse' }); return; }
  const tr = e.target.closest('tr[data-g]'); if (!tr) return;
  const g = S.games.find(x => String(x.id) === tr.dataset.g); if (g && Z.openReview) Z.openReview(g);
});

})(window.Z = window.Z || {});
