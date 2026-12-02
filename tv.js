/* Zugzwang – ZugzwangTV: live tournaments (incl. World Championship) and top games via the public Lichess API,
   Twitch streams, and the bots' computer championship. */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S;
const LI = 'https://lichess.org';
const botTV = Z.views.tv; // computer championship from play.js
const inArtifact = () => !!(window.claude && window.claude.use) || location.hostname.endsWith('claudeusercontent.com');
const STREAMERS = [
  ['chess', 'Chess.com (offiziell)'], ['gmhikaru', 'Hikaru Nakamura'], ['gothamchess', 'GothamChess'], ['botezlive', 'BotezLive'],
  ['lichessdotorg', 'Lichess (offiziell)'], ['fide_chess', 'FIDE'], ['chessbrah', 'Chessbrah'], ['annacramling', 'Anna Cramling'], ['vanimio', 'Vanimio'], ['gmnaroditsky', 'Daniel Naroditsky Archiv']
];
let tab = 'live', T = { timers: [], aborts: [], tour: null, round: null, game: null };
const clearAll = () => { T.timers.forEach(clearInterval); T.timers = []; T.aborts.forEach(a => { try { a.abort(); } catch (e) { } }); T.aborts = []; };
async function getJSON(url) { const ctl = new AbortController(); T.aborts.push(ctl); const r = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json' } }); if (!r.ok) throw new Error(r.status); return r.json(); }
async function getText(url) { const ctl = new AbortController(); T.aborts.push(ctl); const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(r.status); return r.text(); }
const blocked = what => Z.h(`<div class="card empty"><b>${esc(what)} gibt es in der lokalen Version</b>In der Claude-Ansicht darf die App keine Daten von anderen Seiten laden. Starte Zugzwang auf deinem PC mit „Zugzwang starten“ und öffne <b>http://localhost:8080/#tv</b>. Dort laufen Live-Turniere, Top-Partien und Streams.</div>`);
const flag = fed => fed ? `<span class="fed">${esc(fed)}</span>` : '';
const title = t => t ? `<span class="ttl">${esc(t)}</span> ` : '';

/* ---------- PGN with clocks and evals ---------- */
function parseBroadcastPgn(text) {
  const games = text.split(/\n\n(?=\[Event )/).filter(g => g.trim());
  return games.map(g => {
    const tags = {}; g.replace(/\[(\w+) "([^"]*)"\]/g, (m, k, v) => { tags[k] = v; });
    const body = g.replace(/\[[^\]]*\]\s*/g, '');
    const tokens = []; const re = /\{([^}]*)\}|(\S+)/g; let m;
    while ((m = re.exec(body))) tokens.push(m[1] != null ? { c: m[1] } : { t: m[2] });
    let p = E.parseFEN(tags.FEN || E.START); const moves = [], clocks = [], evals = [], sans = [];
    for (const tk of tokens) {
      if (tk.c != null) { const ck = tk.c.match(/%clk ([\d:]+)/), ev = tk.c.match(/%eval (#?-?[\d.]+)/); if (moves.length) { if (ck) clocks[moves.length - 1] = ck[1]; if (ev) evals[moves.length - 1] = ev[1]; } continue; }
      const s = tk.t.replace(/^\d+\.+/, '').replace(/[?!]+$/, ''); if (!s || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(s) || /^\$\d+$/.test(s)) continue;
      const mv = E.fromSan(p, s); if (!mv) break;
      moves.push(E.uci(mv)); sans.push(E.san(p, mv)); p = E.play(p, mv);
    }
    const gid = (tags.GameURL || '').split('/').pop();
    return { tags, gid, moves, sans, clocks, evals, startFen: tags.FEN || E.START, result: tags.Result || '*' };
  });
}
const evalCp = s => { if (!s) return null; if (s[0] === '#') return +s.slice(1) > 0 ? 3000 : -3000; return Math.round(parseFloat(s) * 100); };

/* ---------- live tournaments ---------- */
async function renderLive(box) {
  box.innerHTML = '<div class="card"><div class="status think"><span class="dotp"></span>Lade Live-Turniere …</div></div>';
  let top;
  try { top = await getJSON(LI + '/api/broadcast/top?page=1'); } catch (e) { box.innerHTML = ''; box.appendChild(blocked('Live-Turniere')); return; }
  const active = (top.active || []).slice();
  const score = x => /world (chess )?championship|weltmeister/i.test(x.tour.name) ? 0 : /candidates|olympiad|grand chess|freestyle/i.test(x.tour.name) ? 1 : 2;
  active.sort((a, b) => score(a) - score(b) || (b.tour.tier || 0) - (a.tour.tier || 0));
  if (!T.tour && active.length) T.tour = active[0].tour.id;
  box.innerHTML = '';
  const strip = Z.h(`<div class="tour-strip">${active.slice(0, 16).map(x => `<button type="button" class="tour-chip ${x.tour.id === T.tour ? 'on' : ''}" data-tour="${esc(x.tour.id)}">${x.round && x.round.ongoing ? '<i class="live-dot"></i>' : ''}<span>${esc(x.tour.name)}</span></button>`).join('')}</div>`);
  const main = Z.h('<div class="stack"></div>');
  box.append(strip, main);
  strip.onclick = e => { const b = e.target.closest('[data-tour]'); if (!b) return; T.tour = b.dataset.tour; T.round = null; T.game = null; strip.querySelectorAll('.tour-chip').forEach(x => x.classList.toggle('on', x === b)); loadTour(main); };
  loadTour(main);
}
async function loadTour(main) {
  T.timers.forEach(clearInterval); T.timers = [];
  main.innerHTML = '<div class="card"><div class="status think"><span class="dotp"></span>Lade Turnier …</div></div>';
  let tour;
  try { tour = await getJSON(LI + '/api/broadcast/' + T.tour); } catch (e) { main.innerHTML = '<div class="card empty">Dieses Turnier konnte nicht geladen werden.</div>'; return; }
  const rounds = tour.rounds || [];
  if (!T.round) { const on = rounds.find(r => r.ongoing); const lastDone = rounds.filter(r => r.finished).pop(); T.round = (on || (tour.defaultRoundId && rounds.find(r => r.id === tour.defaultRoundId)) || lastDone || rounds[0] || {}).id; }
  const info = tour.tour.info || {};
  main.innerHTML = '';
  const head = Z.h(`<div class="card tour-head"><div><div class="eyebrow">${esc([info.location, info.tc].filter(Boolean).join(' · '))}</div><h2>${esc(tour.tour.name)}</h2>${info.players ? `<p class="note">${esc(info.players)}</p>` : ''}</div><div class="tour-ctrl"><select id="tv-round" aria-label="Runde">${rounds.map(r => `<option value="${esc(r.id)}" ${r.id === T.round ? 'selected' : ''}>${esc(r.name)}${r.ongoing ? ' · LIVE' : r.finished ? '' : ' · ' + (r.startsAt ? Z.fmtTime(r.startsAt) : 'geplant')}</option>`).join('')}</select><a class="btn tiny" href="${esc(tour.tour.url || LI + '/broadcast')}" target="_blank" rel="noopener">Auf Lichess</a></div></div>`);
  const body = Z.h('<div></div>');
  main.append(head, body);
  head.querySelector('#tv-round').onchange = e => { T.round = e.target.value; T.game = null; loadRound(body, rounds); };
  loadRound(body, rounds);
}
async function loadRound(body, rounds) {
  T.timers.forEach(clearInterval); T.timers = [];
  const r = rounds.find(x => x.id === T.round) || {};
  body.innerHTML = '<div class="card"><div class="status think"><span class="dotp"></span>Lade Partien …</div></div>';
  let games = [];
  const refresh = async () => {
    try { const txt = await getText(LI + '/api/broadcast/round/' + T.round + '.pgn'); games = parseBroadcastPgn(txt); } catch (e) { if (!games.length) { body.innerHTML = '<div class="card empty">Die Partien konnten nicht geladen werden.</div>'; return; } }
    if (!games.length) { body.innerHTML = `<div class="card empty"><b>Noch keine Partien</b>${r.startsAt ? 'Beginn: ' + esc(Z.fmtTime(r.startsAt)) : ''}</div>`; return; }
    if (Z.settleLive) Z.settleLive(games);
    if (games.length === 1 && !T.game) T.game = games[0].gid;
    T.game ? drawGame(body, games, r) : drawGrid(body, games, r);
  };
  await refresh();
  if (!r.finished) T.timers.push(setInterval(refresh, 15000));
}
function drawGrid(body, games, r) {
  body.innerHTML = '';
  const grid = Z.h('<div class="cards3"></div>');
  for (const g of games) {
    let p = E.parseFEN(g.startFen); for (const u of g.moves) p = E.play(p, E.fromUci(p, u));
    const w = g.tags.White, b = g.tags.Black;
    const c = Z.h(`<button type="button" class="card tile"><div class="mini-wrap"></div><div class="bc-players"><div><span>${title(g.tags.WhiteTitle)}${esc(w)}</span><b class="num">${g.result === '*' ? (g.clocks[g.moves.length - (g.moves.length % 2 === 1 ? 1 : 2)] || '') : g.result.split('-')[0].replace('1/2', '½')}</b></div><div><span>${title(g.tags.BlackTitle)}${esc(b)}</span><b class="num">${g.result === '*' ? (g.clocks[g.moves.length - (g.moves.length % 2 === 0 ? 1 : 2)] || '') : (g.result.split('-')[1] || '').replace('1/2', '½')}</b></div></div>${g.result === '*' && g.moves.length ? '<span class="live-tag"><i class="live-dot"></i>LIVE</span>' : ''}</button>`);
    c.querySelector('.mini-wrap').appendChild(Z.miniBoard(E.toFEN(p), false, g.moves.length ? Z.lastOf(g.moves[g.moves.length - 1]) : null));
    c.onclick = () => { T.game = g.gid; drawGame(body, games, r); };
    grid.appendChild(c);
  }
  body.appendChild(grid);
}
let viewer = null;
function drawGame(body, games, r) {
  const g = games.find(x => x.gid === T.game) || games[0];
  const follow = !viewer || viewer.gid !== g.gid || viewer.idx === viewer.len;
  const idx = follow ? g.moves.length : Math.min(viewer.idx, g.moves.length);
  if (!viewer || viewer.gid !== g.gid || !document.body.contains(viewer.el)) {
    body.innerHTML = '';
    const el = Z.h(`<div class="play"><div class="boardcol"><div class="pbar" id="bv-top"></div><div class="board-eval"><div class="evalbar"><i id="bv-evfill"></i><span id="bv-evtxt"></span></div><div class="boardbox"><div id="bv-board"></div></div></div><div class="pbar" id="bv-bot"></div></div><div class="side"><div class="card" id="bv-side"></div></div></div>`);
    body.appendChild(el);
    viewer = { el, B: Z.makeBoard($('#bv-board', el)), gid: g.gid };
    el.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      const v = viewer, gg = v.g;
      if (t.dataset.ply) v.idx = +t.dataset.ply;
      else if (t.dataset.nav) v.idx = Math.max(0, Math.min(gg.moves.length, { first: 0, prev: v.idx - 1, next: v.idx + 1, last: gg.moves.length }[t.dataset.nav]));
      else if (t.dataset.bv === 'back') { T.game = null; viewer = null; drawGrid(body, games, r); return; }
      else if (t.dataset.bv === 'flip') v.B.flip = !v.B.flip;
      else if (t.dataset.bv === 'analyse') return Z.openAnalysis({ startFen: gg.startFen, moves: gg.moves.slice(0, v.idx), title: gg.tags.White + ' – ' + gg.tags.Black });
      else if (t.dataset.bv === 'review') return Z.openGameReview({ startFen: gg.startFen, moves: gg.moves, title: gg.tags.White + ' – ' + gg.tags.Black, names: { w: gg.tags.White, b: gg.tags.Black } });
      paint();
    });
  }
  viewer.g = g; viewer.idx = idx; viewer.len = g.moves.length;
  function paint() {
    const v = viewer, gg = v.g, el = v.el;
    let p = E.parseFEN(gg.startFen); for (let i = 0; i < v.idx; i++) p = E.play(p, E.fromUci(p, gg.moves[i]));
    v.B.set(p, v.idx ? Z.lastOf(gg.moves[v.idx - 1]) : null);
    const clk = c => { for (let i = v.idx - 1; i >= 0; i--) if (((i % 2 === 0) ? 'w' : 'b') === c && gg.clocks[i]) return gg.clocks[i]; return ''; };
    const bar = c => `${Z.avatar(c === 'w' ? '&#9817;' : '&#9823;')}<div class="pinfo"><div class="pname">${title(gg.tags[c === 'w' ? 'WhiteTitle' : 'BlackTitle'])}${esc(gg.tags[c === 'w' ? 'White' : 'Black'])} <small class="num">${esc(gg.tags[c === 'w' ? 'WhiteElo' : 'BlackElo'] || '')}</small></div><div class="caps">${Z.captured(p)[c]}</div></div><div class="clock num ${gg.result === '*' && v.idx === gg.moves.length && p.turn === c ? 'run' : ''}">${esc(clk(c))}</div>`;
    const topC = v.B.flip ? 'w' : 'b';
    $('#bv-top', el).innerHTML = bar(topC); $('#bv-bot', el).innerHTML = bar(topC === 'w' ? 'b' : 'w');
    const ev = v.idx ? evalCp(gg.evals[v.idx - 1]) : 20;
    $('#bv-evfill', el).style.height = (ev == null ? 50 : E.winPct(ev)) + '%'; $('#bv-evtxt', el).textContent = ev == null ? '' : Z.fmtEval(ev);
    let rows = ''; for (let i = 0; i < gg.sans.length; i += 2) rows += `<div class="row"><span class="n">${i / 2 + 1}.</span><button type="button" data-ply="${i + 1}" class="${v.idx === i + 1 ? 'cur' : ''}">${Z.fig(gg.sans[i])}</button>${gg.sans[i + 1] ? `<button type="button" data-ply="${i + 2}" class="${v.idx === i + 2 ? 'cur' : ''}">${Z.fig(gg.sans[i + 1])}</button>` : '<span></span>'}</div>`;
    const op = Z.openingOf(gg.moves, gg.startFen);
    $('#bv-side', el).innerHTML = `<button class="btn tiny" data-bv="back" type="button">&lsaquo; Alle Partien der Runde</button><div><div class="eyebrow">${esc(r.name || '')}${gg.result === '*' && !gg.moves.length ? ' · noch nicht begonnen' : gg.result === '*' ? ' · <span class="live-tag inline"><i class="live-dot"></i>LIVE</span>' : ' · ' + esc(gg.result)}</div><h2>${esc(gg.tags.White)} – ${esc(gg.tags.Black)}</h2></div>${op ? `<div class="opening"><span class="eco">${op[0]}</span><span>${esc(op[1])}</span></div>` : ''}<div class="moves">${rows || '<div class="note" style="padding:12px">Die Partie hat noch nicht begonnen.</div>'}</div><div class="navbtns"><button class="btn" data-nav="first" type="button" aria-label="Anfang">&laquo;</button><button class="btn" data-nav="prev" type="button" aria-label="Zurück">&lsaquo;</button><button class="btn" data-nav="next" type="button" aria-label="Vor">&rsaquo;</button><button class="btn" data-nav="last" type="button" aria-label="Live">&raquo;</button></div>${Z.liveBetPanel && gg.result === '*' && gg.moves.length ? Z.liveBetPanel(gg, evalCp(gg.evals[gg.moves.length - 1])) : ''}<div class="actions"><button class="btn" data-bv="analyse" type="button">Analysieren</button><button class="btn" data-bv="review" type="button">Partie-Review</button></div><button class="btn" data-bv="flip" type="button">Brett drehen</button><p class="note">Daten: Lichess-Übertragung, aktualisiert alle 15 Sekunden.</p>`;
    const cur = $('#bv-side .moves .cur', el), mv = $('#bv-side .moves', el); if (cur && mv) mv.scrollTop = cur.offsetTop - mv.clientHeight / 2;
  }
  paint();
}

/* ---------- Lichess TV (top games) ---------- */
async function renderTop(box) {
  box.innerHTML = '<div class="card"><div class="status think"><span class="dotp"></span>Verbinde mit Lichess TV …</div></div>';
  let ch;
  try { ch = await getJSON(LI + '/api/tv/channels'); } catch (e) { box.innerHTML = ''; box.appendChild(blocked('Top-Partien')); return; }
  const names = { best: 'Beste Spieler', bullet: 'Bullet', blitz: 'Blitz', rapid: 'Schnellschach', classical: 'Klassisch', chess960: 'Chess960', kingOfTheHill: 'King of the Hill', threeCheck: 'Dreischach', bot: 'Bots', computer: 'Computer' };
  const keys = Object.keys(ch).filter(k => names[k] || /^[a-z]/i.test(k));
  let cur = T.channel || (keys.includes('best') ? 'best' : keys[0]);
  box.innerHTML = '';
  const strip = Z.h(`<div class="tour-strip">${keys.map(k => `<button type="button" class="tour-chip ${k === cur ? 'on' : ''}" data-ch="${esc(k)}"><span>${esc(names[k] || k)}</span>${ch[k] && ch[k].rating ? `<small class="num">${ch[k].rating}</small>` : ''}</button>`).join('')}</div>`);
  const el = Z.h('<div class="play"><div class="boardcol"><div class="pbar" id="lt-top"></div><div id="lt-board"></div><div class="pbar" id="lt-bot"></div></div><div class="side"><div class="card" id="lt-side"></div></div></div>');
  box.append(strip, el);
  const B = Z.makeBoard($('#lt-board', el));
  let st = null, tick = null;
  const paint = () => {
    if (!st) return;
    const p = E.parseFEN(st.fen.split(' ').length > 1 ? st.fen + (st.fen.split(' ').length === 2 ? ' - - 0 1' : '') : st.fen + ' w - - 0 1');
    B.flip = st.orientation === 'black'; B.set(p, st.lm ? Z.lastOf(st.lm) : null);
    const pl = c => st.players.find(x => x.color === c) || {};
    const bar = c => { const x = pl(c); const u = x.user || {}; const secs = c === 'white' ? st.wc : st.bc; const run = st.turn === c; const left = secs != null ? secs - (run ? (Date.now() - st.at) / 1000 : 0) : null; return `${Z.avatar(c === 'white' ? '&#9817;' : '&#9823;')}<div class="pinfo"><div class="pname">${title(u.title)}${esc(u.name || 'Anonym')} <small class="num">${x.rating || ''}</small></div><div class="caps">${Z.captured(p)[c[0]]}</div></div><div class="clock num ${run ? 'run' : ''}">${left != null ? Z.fmtClock(Math.max(0, left) * 1000) : ''}</div>`; };
    const topC = B.flip ? 'white' : 'black';
    $('#lt-top', el).innerHTML = bar(topC); $('#lt-bot', el).innerHTML = bar(topC === 'white' ? 'black' : 'white');
  };
  const connect = async () => {
    T.aborts.forEach(a => a.abort()); T.aborts = []; clearInterval(tick);
    $('#lt-side', el).innerHTML = `<div class="eyebrow">Lichess TV · ${esc(names[cur] || cur)}</div><h2>Top-Partie live</h2><div class="status think"><span class="dotp"></span>Verbinde …</div>`;
    const ctl = new AbortController(); T.aborts.push(ctl);
    try {
      const res = await fetch(LI + '/api/tv/' + cur + '/feed', { signal: ctl.signal });
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
      tick = setInterval(paint, 500); T.timers.push(tick);
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true }); let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
          let msg; try { msg = JSON.parse(line); } catch (e) { continue; }
          if (msg.t === 'featured') { st = { id: msg.d.id, orientation: msg.d.orientation, players: msg.d.players, fen: msg.d.fen, lm: null, wc: (msg.d.players.find(x => x.color === 'white') || {}).seconds, bc: (msg.d.players.find(x => x.color === 'black') || {}).seconds, at: Date.now() }; st.turn = / b/.test(msg.d.fen) ? 'black' : 'white';
            $('#lt-side', el).innerHTML = `<div class="eyebrow">Lichess TV · ${esc(names[cur] || cur)}</div><h2>Top-Partie live</h2><div class="status think"><span class="dotp"></span>Läuft gerade</div><a class="btn" href="${LI}/${esc(st.id)}" target="_blank" rel="noopener">Auf Lichess öffnen</a><p class="note">Sobald die Partie endet, schaltet Lichess TV automatisch auf die nächste Top-Partie.</p>`; }
          else if (msg.t === 'fen' && st) { st.fen = msg.d.fen; st.lm = msg.d.lm; st.wc = msg.d.wc; st.bc = msg.d.bc; st.at = Date.now(); st.turn = / b/.test(msg.d.fen) ? 'black' : (/ w/.test(msg.d.fen) ? 'white' : (st.turn === 'white' ? 'black' : 'white')); Z.clack(false); }
          paint();
        }
      }
    } catch (e) { if (e.name !== 'AbortError') $('#lt-side', el).innerHTML = '<div class="card empty">Verbindung zu Lichess TV verloren.</div>'; }
  };
  strip.onclick = e => { const b = e.target.closest('[data-ch]'); if (!b) return; cur = T.channel = b.dataset.ch; strip.querySelectorAll('.tour-chip').forEach(x => x.classList.toggle('on', x === b)); connect(); };
  connect();
}

/* ---------- streams ---------- */
function renderStreams(box) {
  let ch = T.stream || STREAMERS[0][0];
  const local = !inArtifact();
  const el = Z.h(`<div class="stream-wrap"><div class="stream-main card flush"><div id="st-player" class="stream-player"></div></div><div class="side"><div class="card stack"><h2 style="font-size:20px">Streamer</h2><div class="streamers">${STREAMERS.map(([id, n]) => `<button type="button" class="streamer ${id === ch ? 'on' : ''}" data-s="${id}"><span class="avatar">&#127909;</span><span><b>${esc(n)}</b><small>twitch.tv/${id}</small></span></button>`).join('')}</div><form class="inline-form" id="st-form"><input class="search" id="st-name" placeholder="Twitch-Kanal eingeben" aria-label="Twitch-Kanal" autocomplete="off"><button class="btn primary" type="submit">Ansehen</button></form><p class="note">Ist ein Kanal offline, zeigt Twitch die letzte Aufzeichnung oder einen Hinweis.</p></div></div></div>`);
  box.appendChild(el);
  const show = () => {
    const pl = $('#st-player', el);
    if (!local) { pl.innerHTML = `<div class="empty"><b>Streams laufen in der lokalen Version</b>In der Claude-Ansicht kann Twitch nicht eingebettet werden.<div style="margin-top:12px"><a class="btn primary" href="https://www.twitch.tv/${esc(ch)}" target="_blank" rel="noopener">twitch.tv/${esc(ch)} öffnen</a></div></div>`; return; }
    pl.innerHTML = `<iframe title="Twitch-Stream ${esc(ch)}" src="https://player.twitch.tv/?channel=${encodeURIComponent(ch)}&parent=${encodeURIComponent(location.hostname)}&muted=true&autoplay=true" allowfullscreen allow="autoplay; fullscreen"></iframe>`;
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; ch = T.stream = b.dataset.s; el.querySelectorAll('.streamer').forEach(x => x.classList.toggle('on', x === b)); show(); });
  $('#st-form', el).onsubmit = e => { e.preventDefault(); const v = $('#st-name', el).value.trim().toLowerCase().replace(/[^a-z0-9_]/g, ''); if (!v) return; ch = T.stream = v; el.querySelectorAll('.streamer').forEach(x => x.classList.remove('on')); show(); };
  show();
}

/* ---------- the TV view ---------- */
Z.view('tv', { title: 'ZugzwangTV', group: 'zusehen', icon: '&#128250;', color: '#6d3d4f', desc: 'WM und Turniere live, Top-Partien, Streams und die Bot-Meisterschaft.', render(root) {
  if (Z.tvTab) { tab = Z.tvTab; Z.tvTab = null; }
  const tabs = Z.h(`<div class="view-head"><h1>ZugzwangTV</h1><div class="seg narrow tv-tabs">${[['live', '&#127942; Turniere live'], ['top', '&#9889; Top-Partien'], ['streams', '&#127909; Streams'], ['bots', '&#129302; Bot-Meisterschaft']].map(([k, v]) => `<button type="button" data-tab="${k}" class="${tab === k ? 'on' : ''}">${v}</button>`).join('')}</div></div>`);
  const box = Z.h('<div class="stack"></div>');
  root.append(tabs, box);
  const open = () => {
    clearAll(); if (botTV.leave) botTV.leave(); viewer = null; box.innerHTML = '';
    tabs.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    if (tab === 'live') renderLive(box); else if (tab === 'top') renderTop(box); else if (tab === 'streams') renderStreams(box); else botTV.render(box);
  };
  tabs.onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; open(); } };
  open();
}, leave() { clearAll(); viewer = null; if (botTV.leave) botTV.leave(); } });
Z.view('wm', { title: 'WM & Turniere live', group: 'zusehen', icon: '&#127942;', color: '#806020', desc: 'Weltmeisterschaft und Top-Turniere Zug für Zug.', render() { Z.tvTab = 'live'; location.replace('#tv'); } });
Z.view('streamer', { title: 'Streamer', group: 'zusehen', icon: '&#127909;', color: '#5b3d8a', desc: 'Schach-Streams von Twitch live ansehen.', render() { Z.tvTab = 'streams'; location.replace('#tv'); } });
})(window.Z = window.Z || {});
