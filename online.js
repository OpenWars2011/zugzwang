/* Zugzwang – online: real games between viewers, community (db + user capabilities) */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S, TC = Z.TC;
const O = { ready: false, failed: false, db: null, user: null, uid: null, me: null, myName: '', seeks: [], players: [], notified: new Set(), finished: new Set(), gameUnsub: null, writeChain: Promise.resolve(), canWrite: true };
const ONLINE_VIEWS = ['online', 'live', 'mitglieder', 'freunde', 'clubs', 'foren', 'blogs', 'bestenliste', 'liga', 'beratung', 'klassenzimmer', 'watch', 'start', 'statistik'];
const STALE = 15 * 60000;

function offlineCard(what) {
  return Z.h(`<div class="card empty"><b>${O.failed ? 'Online-Funktionen sind hier nicht verfügbar' : 'Verbinde …'}</b>${O.failed ? `${esc(what)} braucht eine Verbindung zu Claude. Öffne die App über ihren claude.ai-Link und sei angemeldet. Teile sie mit Freunden, damit ihr gegeneinander spielen könnt.` : 'Die Online-Daten werden geladen.'}</div>`);
}
const write = fn => { O.writeChain = O.writeChain.then(fn).catch(e => { console.warn('db write', e); if (e && e.code === 'invalid_argument') { O.canWrite = false; Z.toast('Du kannst hier nur lesen. Bitte den Besitzer, dir Bearbeitungsrechte zu geben.'); } if (e && e.code === 'quota_exceeded') Z.toast('Der Online-Speicher ist voll.'); }); return O.writeChain; };
async function names(ids) { const uniq = [...new Set(ids.filter(Boolean))]; if (!uniq.length || !O.user) return {}; try { return await O.user.profiles(uniq); } catch (e) { return {}; } }
O.unames = {};
async function unamesFor(ids) { const miss = [...new Set(ids)].filter(id => id && !(id in O.unames)).slice(0, 40); await Promise.all(miss.map(async id => { try { const s = await O.db.doc('players/' + id).get(); O.unames[id] = s.exists && s.data().username ? s.data().username + (s.data().flag && Z.flagOf ? ' ' + Z.flagOf(s.data().flag) : '') : null; } catch (e) { O.unames[id] = null; } })); }
async function fillNames(root) { const els = Array.from(root.querySelectorAll('[data-uid]')); if (!els.length) return; const ids = els.map(e => e.dataset.uid); await unamesFor(ids); const ps = await names(ids); for (const e of els) { const id = e.dataset.uid, un = O.unames[id], p = ps[id]; e.classList.add('uname'); if (un) e.textContent = un + (id === O.uid ? ' (du)' : ''); else if (p) e.textContent = p.isMe ? (p.name || O.myName || 'Du') + ' (du)' : (p.name || 'Spieler'); } }
const nameSpan = uid => `<span data-uid="${esc(uid)}">Spieler</span>`;
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'gerade eben' : m < 60 ? `vor ${m} Min.` : m < 1440 ? `vor ${Math.round(m / 60)} Std.` : `vor ${Math.round(m / 1440)} Tagen`; };

/* ---------- public API used by other modules ---------- */
Z.online = {
  ready: () => O.ready,
  me: () => O.me,
  myRating: cat => O.me ? Z.onR(O.me, cat || 'rapid') : 800,
  db: () => O.db, uid: () => O.uid, refreshMe: () => syncMe(),
  myName: () => O.myName || S.name,
  history: () => O.me && O.me.rh ? O.me.rh : [800],
  fillNames,
  allPlayers: async () => (await O.db.collection('players').limit(500).get()).docs.map(d => Object.assign({ id: d.id }, d.data())),
  pushMove(G) {
    const gid = G.online.gid;
    const body = { moves: G.moves.map(m => m.uci), clocks: G.clocks, turnStart: G.turnStart, drawOffer: null, updated: Date.now() };
    if (G.over) { body.result = G.over.result; body.reason = G.over.reason; }
    write(() => O.db.doc('games/' + gid).update(body));
  },
  finish(G) {
    const gid = G.online.gid; if (O.finished.has(gid) || !O.me || G.unrated) return null; O.finished.add(gid);
    const cat = TC[G.tc].cat, before = Z.onR(O.me, cat), score = G.over.score;
    const delta = Math.round(32 * (score - Z.expected(before, G.oppRating || 800)));
    const after = Math.max(100, before + delta);
    const rhs = Object.assign({}, O.me.rhs || {}); rhs[cat] = (rhs[cat] || [800]).concat(after).slice(-200);
    O.me = Object.assign({}, O.me, { ratings: Object.assign({}, O.me.ratings || {}, { [cat]: after }), rhs, rating: cat === 'rapid' ? after : (O.me.rating || 800), games: (O.me.games || 0) + 1, w: (O.me.w || 0) + (score === 1 ? 1 : 0), d: (O.me.d || 0) + (score === 0.5 ? 1 : 0), l: (O.me.l || 0) + (score === 0 ? 1 : 0), rh: (O.me.rh || [800]).concat(after).slice(-200) });
    syncMe();
    return { delta, after };
  },
  resign(G, loser) { Z.endGame(loser === 'w' ? '0-1' : '1-0', 'resign'); this.pushMove(G); },
  offerDraw(G) { write(() => O.db.doc('games/' + G.online.gid).update({ drawOffer: G.myColor, updated: Date.now() })); },
  acceptDraw(G) { Z.endGame('½-½', 'agreement'); this.pushMove(G); },
  flag(G, t) { if (G.over) return; G.clocks[t] = 0; Z.endGame(t === 'w' ? '0-1' : '1-0', 'timeout'); this.pushMove(G); }
};

/* ---------- init ---------- */
let syncTimer = null;
function syncMe() {
  if (!O.ready || !O.me) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    const body = Object.assign({}, O.me, Z.profileFields ? Z.profileFields() : {}, { city: S.city || null, guild: S.guild || null, puzzle: S.puzzle.rating, rush: S.rush['5'] || 0, week: Z.weekKey(), weekPts: Z.leaguePts(), lessons: Object.keys(S.lessons).length, seen: Date.now() });
    O.me = body; write(() => O.db.doc('players/' + O.uid).set(body));
  }, 1500);
}
Z.on('gameEnd', syncMe); Z.on('puzzle', syncMe); Z.on('rush', syncMe); Z.on('league', syncMe);

async function init() {
  try {
    let db, user;
    if (window.claude && window.claude.use) [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    else if (Z.backend) ({ db, user } = await Z.backend());
    else throw new Error('no runtime');
    if (!db || !user) throw new Error('no db');
    const uid = await user.id(); if (!uid) throw new Error('no id');
    O.db = db; O.user = user; O.uid = uid;
    const me = await user.me(); O.myName = me.name || '';
    if (O.myName && S.name === 'Spieler') { S.name = O.myName.split(' ')[0]; Z.save(); }
    const can = await user.can('data.write'); if (can === false) O.canWrite = false;
    const snap = await db.doc('players/' + uid).get();
    O.me = snap.exists ? Object.assign({}, snap.data()) : { rating: 800, games: 0, w: 0, d: 0, l: 0, rh: [800], created: Date.now() };
    O.ready = true;
    if (O.canWrite) { O.me.seen = Date.now(); syncMe(); }
    db.collection('seeks').orderBy('created', 'desc').limit(60).onSnapshot(s => { O.seeks = s.docs.map(d => Object.assign({ id: d.id }, d.data())); onSeeks(); }, () => { });
    Z.emit('online');
    if (ONLINE_VIEWS.includes(Z.current())) Z.route();
  } catch (e) {
    O.failed = true; Z.emit('online');
    if (ONLINE_VIEWS.includes(Z.current())) Z.route();
  }
}
setTimeout(init, 50);

function onSeeks() {
  const now = Date.now();
  for (const s of O.seeks) {
    // my seek got taken → join game
    if (s.by === O.uid && s.status === 'taken' && s.game && !O.joined?.[s.game]) { (O.joined = O.joined || {})[s.game] = 1; joinGame(s.game); write(() => O.db.doc('seeks/' + s.id).delete()); }
    // a direct challenge to me
    if (s.to === O.uid && s.status === 'open' && now - s.created < STALE && !O.notified.has(s.id)) {
      O.notified.add(s.id);
      names([s.by]).then(ps => Z.toast(`<b>${esc((ps[s.by] || {}).name || 'Ein Spieler')}</b> fordert dich heraus (${esc(TC[s.tc].label)}). <button class="btn tiny primary" data-toast="ok" type="button">Annehmen</button>`, { ms: 20000, onAction: () => accept(s.id) }));
    }
  }
  if (Z.current() === 'online') drawLobby();
}

async function createSeek(tc, to) {
  if (!O.canWrite) return Z.toast('Du hast nur Leserechte.');
  const mine = O.seeks.filter(s => s.by === O.uid && s.status === 'open');
  for (const s of mine) await write(() => O.db.doc('seeks/' + s.id).delete());
  await write(() => O.db.collection('seeks').add({ by: O.uid, tc, rating: Z.onR(O.me, TC[tc].cat), rated: Z.seekRated !== false, to: to || null, status: 'open', created: Date.now() }));
  Z.toast(to ? 'Herausforderung gesendet.' : 'Partie ausgeschrieben. Warte auf einen Gegner …');
}
async function accept(id) {
  if (!O.canWrite) return Z.toast('Du hast nur Leserechte.');
  const ref = O.db.doc('seeks/' + id);
  try {
    const l = await ref.acquire({ holder: O.uid, ttlMs: 6000 });
    if (!l.acquired) return Z.toast('Jemand anderes war schneller.');
    const s = await ref.get(); const d = s.exists ? s.data() : null;
    if (!d || d.status !== 'open') return Z.toast('Diese Partie ist nicht mehr offen.');
    if (d.by === O.uid) return;
    const gid = 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const creatorWhite = Math.random() < 0.5, base = TC[d.tc].base;
    await O.db.doc('games/' + gid).set({ w: creatorWhite ? d.by : O.uid, b: creatorWhite ? O.uid : d.by, wr: creatorWhite ? d.rating : Z.onR(O.me, TC[d.tc].cat), br: creatorWhite ? Z.onR(O.me, TC[d.tc].cat) : d.rating, tc: d.tc, rated: d.rated !== false, moves: [], clocks: { w: base, b: base }, turnStart: null, result: null, reason: null, drawOffer: null, created: Date.now(), updated: Date.now() });
    await ref.update({ status: 'taken', game: gid, taker: O.uid });
    joinGame(gid);
  } catch (e) { Z.toast('Annehmen hat nicht geklappt. Versuch es noch einmal.'); }
}
function joinGame(gid) {
  if (O.gameUnsub) O.gameUnsub();
  let started = false;
  O.gameUnsub = O.db.doc('games/' + gid).onSnapshot(s => {
    if (!s.exists) return;
    const d = s.data();
    const myColor = d.w === O.uid ? 'w' : d.b === O.uid ? 'b' : null; if (!myColor) return;
    if (!started) {
      started = true;
      const opp = myColor === 'w' ? d.b : d.w;
      const G = Z.newGame({ kind: 'online', tc: d.tc, color: myColor, rated: d.rated !== false, online: { gid, opp }, oppRating: myColor === 'w' ? d.br : d.wr, oppName: 'Gegner' });
      Z.emit('onlineGame', { gid, opp });
      names([opp]).then(ps => { G.oppName = (ps[opp] || {}).name || 'Gegner'; Z.refreshGame(); });
    }
    sync(gid, d);
  }, () => Z.toast('Die Verbindung zur Partie ist abgebrochen.'));
}
function sync(gid, d) {
  const G = Z.game(); if (!G || !G.online || G.online.gid !== gid) return;
  if (d.moves.length > G.moves.length) {
    for (let i = G.moves.length; i < d.moves.length; i++) Z.applyRemoteMove(d.moves[i]);
  }
  if (d.moves.length >= G.moves.length) { G.clocks = Object.assign({}, d.clocks); G.turnStart = d.turnStart; }
  G.online.drawOffer = d.drawOffer;
  if (d.result && !G.over) Z.endGame(d.result, d.reason || 'resign');
  Z.refreshGame();
}

/* ---------- lobby ---------- */
let lobbyEl = null;
function drawLobby() {
  if (!lobbyEl || !O.ready) return;
  const now = Date.now();
  const open = O.seeks.filter(s => s.status === 'open' && now - s.created < STALE && (!s.to || s.to === O.uid || s.by === O.uid));
  const mine = open.filter(s => s.by === O.uid), others = open.filter(s => s.by !== O.uid).sort((a, b) => Math.abs(a.rating - Z.onR(O.me, TC[a.tc].cat)) - Math.abs(b.rating - Z.onR(O.me, TC[b.tc].cat)));
  $('#lb-mine', lobbyEl).innerHTML = mine.length ? mine.map(s => `<div class="status think"><span class="dotp"></span>Warte auf Gegner · ${esc(TC[s.tc].label)}${s.to ? ' · Herausforderung an ' + nameSpan(s.to) : ''} <button class="btn tiny" data-cancel="${s.id}" type="button">Abbrechen</button></div>`).join('') : '';
  $('#lb-list', lobbyEl).innerHTML = others.length ? `<div class="table-wrap"><table><thead><tr><th>Spieler</th><th>Wertung</th><th>Bedenkzeit</th><th></th></tr></thead><tbody>${others.map(s => `<tr><td>${nameSpan(s.by)}${s.to ? ' <span class="chip w">an dich</span>' : ''}${Math.abs(s.rating - Z.onR(O.me, TC[s.tc].cat)) <= 150 ? ' <span class="chip d">passend</span>' : ''}${s.rated === false ? ' <span class="chip d">ungewertet</span>' : ''}</td><td class="num">${s.rating}</td><td>${esc(TC[s.tc].label)}</td><td><button class="btn tiny primary" data-accept="${s.id}" type="button">Spielen</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><b>Gerade wartet niemand</b>Schreibe selbst eine Partie aus. Wer die App geöffnet hat, sieht sie hier.</div>';
  fillNames(lobbyEl);
}
Z.view('online', { title: 'Online spielen', group: 'spielen', icon: '&#127760;', color: '#2f6f6a', desc: 'Echte Partien gegen andere Personen, mit Online-Wertung.', render(root) {
  if (!O.ready) { root.appendChild(offlineCard('Online-Schach')); return; }
  const G = Z.game();
  lobbyEl = Z.h(`<div class="stack"><div class="view-head"><h1>Online spielen</h1><span class="note">Deine Online-Wertungen: <b class="num">${Z.onRLine(O.me)}</b></span></div>
    ${G && G.kind === 'online' && !G.over ? '<a class="card banner link" href="#partie"><b>Du hast eine laufende Online-Partie.</b> Zurück zum Brett</a>' : ''}
    <div class="cards2"><div class="card stack"><h2 style="font-size:20px">Partie ausschreiben</h2><div class="seg" id="lb-rated"><button type="button" data-rmode="1" class="${Z.seekRated !== false ? 'on' : ''}">&#127942; Gewertet</button><button type="button" data-rmode="0" class="${Z.seekRated === false ? 'on' : ''}">&#127868; Ungewertet</button></div><div class="seg">${['1', '1+1', '3', '3+2', '5', '10', '15', 'd1', 'd7'].map(k => `<button type="button" data-seek="${k}">${TC[k].label}</button>`).join('')}</div><div id="lb-mine"></div><p class="note">Sobald jemand annimmt, startet die Partie automatisch. Farben werden ausgelost.</p></div>
    <div class="card stack"><h2 style="font-size:20px">Offene Partien</h2><div id="lb-list"></div></div></div></div>`);
  root.appendChild(lobbyEl);
  lobbyEl.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.rmode) { Z.seekRated = t.dataset.rmode === '1'; lobbyEl.querySelectorAll('[data-rmode]').forEach(x => x.classList.toggle('on', x === t)); }
    if (t.dataset.seek) createSeek(t.dataset.seek);
    if (t.dataset.accept) accept(t.dataset.accept);
    if (t.dataset.cancel) write(() => O.db.doc('seeks/' + t.dataset.cancel).delete());
  });
  drawLobby();
}, leave() { lobbyEl = null; } });

/* ---------- live games & watching ---------- */
let liveUnsub = null, watchUnsub = null, watchId = null;
Z.view('live', { title: 'Jetzt am Spielen', group: 'zusehen', icon: '&#128308;', color: '#7a2f2f', desc: 'Laufende Online-Partien live mitverfolgen.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Jetzt am Spielen</h1><a class="btn" href="#tv">ZugzwangTV</a></div>'));
  if (!O.ready) { root.appendChild(offlineCard('Live-Partien')); return; }
  const box = Z.h('<div class="cards3"><div class="note">Lade …</div></div>'); root.appendChild(box);
  liveUnsub = O.db.collection('games').where('result', '==', null).limit(40).onSnapshot(s => {
    const list = s.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(g => Date.now() - g.updated < 30 * 60000).sort((a, b) => b.updated - a.updated);
    box.innerHTML = '';
    if (!list.length) { box.appendChild(Z.h('<div class="card empty"><b>Gerade läuft keine Online-Partie</b>Schau bei ZugzwangTV vorbei oder starte selbst eine.</div>')); return; }
    for (const g of list) {
      let p = E.parseFEN(E.START); for (const u of g.moves) { const m = E.fromUci(p, u); if (!m) break; p = E.play(p, m); }
      const c = Z.h(`<button type="button" class="card tile"><div class="mini-wrap"></div><div><div class="eyebrow">${esc(TC[g.tc].label)} · Zug ${p.full}</div><strong class="tile-title">${nameSpan(g.w)} – ${nameSpan(g.b)}</strong></div></button>`);
      c.querySelector('.mini-wrap').appendChild(Z.miniBoard(E.toFEN(p), false, g.moves.length ? Z.lastOf(g.moves[g.moves.length - 1]) : null));
      c.onclick = () => { watchId = g.id; Z.go('watch'); };
      box.appendChild(c);
    }
    fillNames(box);
  }, () => { box.innerHTML = '<div class="card empty">Live-Partien konnten nicht geladen werden.</div>'; });
}, leave() { if (liveUnsub) liveUnsub(); liveUnsub = null; } });
Z.view('watch', { title: 'Partie ansehen', group: 'zusehen', render(root) {
  if (!O.ready || !watchId) { root.appendChild(offlineCard('Zuschauen')); return; }
  const el = Z.h('<div class="play"><div class="boardcol"><div class="pbar" id="w-top"></div><div id="w-board"></div><div class="pbar" id="w-bot"></div></div><div class="side"><div class="card" id="w-side"></div></div></div>');
  root.appendChild(el);
  const B = Z.makeBoard($('#w-board', el));
  watchUnsub = O.db.doc('games/' + watchId).onSnapshot(s => {
    if (!s.exists) return; const g = s.data();
    let p = E.parseFEN(E.START); const sans = []; for (const u of g.moves) { const m = E.fromUci(p, u); if (!m) break; sans.push(E.san(p, m)); p = E.play(p, m); }
    B.set(p, g.moves.length ? Z.lastOf(g.moves[g.moves.length - 1]) : null);
    $('#w-top', el).innerHTML = `${Z.avatar('&#9823;')}<div class="pinfo"><div class="pname">${nameSpan(g.b)} <small>(${g.br})</small></div><div class="caps">${Z.captured(p).b}</div></div>`;
    $('#w-bot', el).innerHTML = `${Z.avatar('&#9817;')}<div class="pinfo"><div class="pname">${nameSpan(g.w)} <small>(${g.wr})</small></div><div class="caps">${Z.captured(p).w}</div></div>`;
    let mv = ''; sans.forEach((x, i) => { if (i % 2 === 0) mv += `${i / 2 + 1}. `; mv += Z.fig(x) + ' '; });
    const wOp = Z.openingOf(g.moves);
    $('#w-side', el).innerHTML = `<div class="eyebrow">${esc(TC[g.tc].label)} · Live</div><h2>Zuschauen</h2>${wOp ? `<div class="opening"><span class="eco">${wOp[0]}</span><span>${esc(wOp[1])}</span></div>` : ''}<div class="status ${g.result ? '' : 'think'}"><span class="dotp"></span>${g.result ? 'Beendet: ' + g.result + ' · ' + (Z.REASON[g.reason] || '') : (p.turn === 'w' ? 'Weiß' : 'Schwarz') + ' ist am Zug'}</div><div class="movetext">${mv || '<span class="note">Noch keine Züge.</span>'}</div><a class="btn" href="#live">Andere Partien</a>`;
    fillNames(el);
  });
}, leave() { if (watchUnsub) watchUnsub(); watchUnsub = null; } });

/* ---------- players, friends, leaderboards, league ---------- */
let playersUnsub = null;
function subPlayers(cb) { if (playersUnsub) playersUnsub(); playersUnsub = O.db.collection('players').limit(500).onSnapshot(s => { O.players = s.docs.map(d => Object.assign({ id: d.id }, d.data())); cb(); }, () => cb()); }
async function friends() { try { const s = await O.db.doc('data/users/' + O.uid + '/friends').get(); return s.exists ? (s.data().ids || []) : []; } catch (e) { return []; } }
async function setFriends(ids) { await write(() => O.db.doc('data/users/' + O.uid + '/friends').set({ ids })); }
function challengeBox(uid) { return `<span class="challenge"><select data-chtc="${esc(uid)}" aria-label="Bedenkzeit">${['10', '5', '3+2', '1+1'].map(k => `<option value="${k}">${TC[k].label}</option>`).join('')}</select><button class="btn tiny primary" data-chal="${esc(uid)}" type="button">Herausfordern</button></span>`; }
function playerHandlers(el, redraw) {
  el.addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.chal) { const sel = el.querySelector(`select[data-chtc="${CSS.escape(t.dataset.chal)}"]`); createSeek(sel ? sel.value : '10', t.dataset.chal); Z.go('online'); }
    if (t.dataset.addf) { const f = await friends(); if (!f.includes(t.dataset.addf)) { f.push(t.dataset.addf); await setFriends(f); } Z.toast('Als Freund hinzugefügt.'); redraw && redraw(); }
    if (t.dataset.rmf) { const f = (await friends()).filter(x => x !== t.dataset.rmf); await setFriends(f); redraw && redraw(); }
  });
}
Z.view('mitglieder', { title: 'Mitglieder', group: 'community', icon: '&#128101;', color: '#4a5a7a', desc: 'Alle, die Zugzwang spielen.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Mitglieder</h1></div>'));
  if (!O.ready) { root.appendChild(offlineCard('Die Mitgliederliste')); return; }
  const box = Z.h('<div class="card flush"><div class="note" style="padding:16px">Lade …</div></div>'); root.appendChild(box);
  let fr = [];
  const draw = async () => {
    fr = await friends();
    const list = O.players.slice().sort((a, b) => (b.seen || 0) - (a.seen || 0));
    box.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Name</th><th>&#9889; Bullet</th><th>&#128293; Blitz</th><th>&#9201; Schnell</th><th>Partien</th><th>Taktik</th><th>Zuletzt aktiv</th><th></th></tr></thead><tbody>${list.map(p => `<tr><td>${nameSpan(p.id)}</td><td class="num">${Z.onR(p, 'bullet')}</td><td class="num">${Z.onR(p, 'blitz')}</td><td class="num">${Z.onR(p, 'rapid')}</td><td class="num">${p.games || 0}</td><td class="num">${p.puzzle || '–'}</td><td>${p.seen ? ago(p.seen) : '–'}</td><td>${p.id === O.uid ? '' : (fr.includes(p.id) ? '<span class="chip w">Freund</span> ' : `<button class="btn tiny" data-addf="${esc(p.id)}" type="button">Freund +</button> `) + challengeBox(p.id)}</td></tr>`).join('')}</tbody></table></div>`;
    fillNames(box);
  };
  playerHandlers(box, draw);
  subPlayers(draw);
}, leave() { if (playersUnsub) playersUnsub(); playersUnsub = null; } });
Z.view('freunde', { title: 'Freunde', group: 'community', icon: '&#129309;', color: '#6a4a3a', desc: 'Deine Freunde und direkte Herausforderungen.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Freunde</h1><a class="btn" href="#mitglieder">Freunde finden</a></div>'));
  if (!O.ready) { root.appendChild(offlineCard('Die Freundesliste')); return; }
  const box = Z.h('<div class="stack"></div>'); root.appendChild(box);
  const draw = async () => {
    const fr = await friends();
    if (!fr.length) { box.innerHTML = '<div class="card empty"><b>Noch keine Freunde</b>Füge Spieler aus der Mitgliederliste hinzu. Deine Freundesliste sieht nur du.</div>'; return; }
    const byId = Object.fromEntries(O.players.map(p => [p.id, p]));
    box.innerHTML = `<div class="cards3">${fr.map(id => { const p = byId[id] || {}; return `<div class="card stack"><div class="spread"><strong>${nameSpan(id)}</strong><span class="num note">${Z.onRLine(p)}</span></div><span class="note">${p.seen ? 'Aktiv ' + ago(p.seen) : 'Noch nicht gespielt'}</span>${challengeBox(id)}<button class="btn tiny" data-rmf="${esc(id)}" type="button">Entfernen</button></div>`; }).join('')}</div>`;
    fillNames(box);
  };
  playerHandlers(box, draw);
  subPlayers(draw);
}, leave() { if (playersUnsub) playersUnsub(); playersUnsub = null; } });
let boardTab = 'rapid';
Z.view('bestenliste', { title: 'Bestenlisten', group: 'community', icon: '&#127942;', color: '#806020', desc: 'Top-Spieler nach Wertung, Taktik und Puzzle Rush.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Bestenlisten</h1></div>'));
  const tabs = Z.h(`<div class="seg narrow">${[['bullet', '&#9889; Bullet'], ['blitz', '&#128293; Blitz'], ['rapid', '&#9201; Schnellschach'], ['daily', '&#9728;&#65039; Täglich'], ['puzzle', 'Taktik'], ['rush', 'Puzzle Rush'], ['lessons', 'Lektionen']].map(([k, v]) => `<button type="button" data-t="${k}" class="${boardTab === k ? 'on' : ''}">${v}</button>`).join('')}</div>`);
  const box = Z.h('<div class="card flush"></div>'); root.append(tabs, box);
  const draw = () => {
    tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === boardTab));
    if (!O.ready) { box.innerHTML = `<div class="empty"><b>Nur deine eigenen Werte</b>Bullet ${Z.ratingTxt('bullet')} · Blitz ${Z.ratingTxt('blitz')} · Schnellschach ${Z.ratingTxt('rapid')} · Taktik ${S.puzzle.rating} · Puzzle Rush ${S.rush['5'] || 0} · Lektionen ${Object.keys(S.lessons).length}. Für Ranglisten mit anderen öffne die App über claude.ai.</div>`; return; }
    const val = p => ['bullet', 'blitz', 'rapid', 'daily'].includes(boardTab) ? Z.onR(p, boardTab) : (p[boardTab] || 0);
    const list = O.players.slice().sort((a, b) => val(b) - val(a)).slice(0, 50);
    box.innerHTML = `<div class="table-wrap"><table><thead><tr><th>#</th><th>Spieler</th><th>Wert</th></tr></thead><tbody>${list.map((p, i) => `<tr class="${p.id === O.uid ? 'me' : ''}"><td>${i < 3 ? ['&#129351;', '&#129352;', '&#129353;'][i] : i + 1}</td><td>${nameSpan(p.id)}</td><td class="num"><b>${val(p)}</b></td></tr>`).join('')}</tbody></table></div>`;
    fillNames(box);
  };
  tabs.onclick = e => { const b = e.target.closest('button'); if (b) { boardTab = b.dataset.t; draw(); } };
  if (O.ready) subPlayers(draw); draw();
}, leave() { if (playersUnsub) playersUnsub(); playersUnsub = null; } });
Z.view('liga', { title: 'Liga', group: 'community', icon: '&#127941;', color: '#5a6a8a', desc: 'Wöchentliche Liga: Punkte für Siege und gelöste Aufgaben.', render(root) {
  const pts = Z.leaguePts(), lg = Z.leagueOf(pts);
  root.appendChild(Z.h(`<div class="view-head"><h1>${lg.name}</h1><span class="note">Woche ${Z.weekKey().split('-W')[1]} · deine Punkte: <b class="num">${pts}</b></span></div>`));
  root.appendChild(Z.h(`<div class="card stack"><p class="note">Punkte: Sieg 3, Remis 1, gelöste Taktikaufgabe 1, Turnierplatzierung bis 10. Jeden Montag beginnt eine neue Woche.</p><div class="league-steps">${Z.LEAGUES.map(l => `<div class="${l === lg ? 'on' : ''}"><b>${l.name}</b><small>ab ${l.min}</small></div>`).join('')}</div></div>`));
  if (!O.ready) { root.appendChild(offlineCard('Die Ligatabelle mit anderen')); return; }
  const box = Z.h('<div class="card flush"></div>'); root.appendChild(box);
  subPlayers(() => {
    const wk = Z.weekKey(); const list = O.players.filter(p => p.week === wk).sort((a, b) => (b.weekPts || 0) - (a.weekPts || 0));
    box.innerHTML = list.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>Spieler</th><th>Liga</th><th>Punkte</th></tr></thead><tbody>${list.map((p, i) => `<tr class="${p.id === O.uid ? 'me' : ''}"><td>${i + 1}</td><td>${nameSpan(p.id)}</td><td>${Z.leagueOf(p.weekPts || 0).name}</td><td class="num"><b>${p.weekPts || 0}</b></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><b>Diese Woche hat noch niemand Punkte</b>Gewinne eine Partie oder löse eine Aufgabe.</div>';
    fillNames(box);
  });
}, leave() { if (playersUnsub) playersUnsub(); playersUnsub = null; } });

/* ---------- generic post lists (forum, blogs, clubs) ---------- */
const CATS = ['Allgemein', 'Eröffnungen', 'Taktik', 'Partie-Analyse', 'Feedback zur App'];
let forumThread = null, threadUnsub = null, listUnsub = null;
Z.view('foren', { title: 'Foren', group: 'community', icon: '&#128172;', color: '#3d5a6a', desc: 'Diskutiere über Schach und Partien.', render(root) {
  if (!O.ready) { root.appendChild(Z.h('<div class="view-head"><h1>Foren</h1></div>')); root.appendChild(offlineCard('Das Forum')); return; }
  if (forumThread) return renderThread(root);
  root.appendChild(Z.h('<div class="view-head"><h1>Foren</h1></div>'));
  const form = Z.h(`<form class="card stack" id="f-new"><h2 style="font-size:18px">Neues Thema</h2><input class="search" id="f-title" maxlength="120" placeholder="Titel" aria-label="Titel" required autocomplete="off"><select id="f-cat" aria-label="Kategorie">${CATS.map(c => `<option>${c}</option>`).join('')}</select><textarea id="f-text" rows="3" maxlength="4000" placeholder="Worum geht es?" aria-label="Erster Beitrag" required></textarea><button class="btn primary" type="submit">Thema erstellen</button></form>`);
  const box = Z.h('<div class="card flush"><div class="note" style="padding:16px">Lade …</div></div>');
  root.append(box, form);
  form.onsubmit = async e => {
    e.preventDefault(); const title = $('#f-title', form).value.trim(), text = $('#f-text', form).value.trim(); if (!title || !text) return;
    const now = Date.now();
    await write(async () => { const ref = await O.db.collection('threads').add({ title, cat: $('#f-cat', form).value, by: O.uid, at: now, last: now }); await O.db.collection('posts').add({ thread: ref.id, by: O.uid, text, at: now }); forumThread = ref.id; });
    Z.route();
  };
  listUnsub = O.db.collection('threads').orderBy('last', 'desc').limit(100).onSnapshot(s => {
    const list = s.docs.map(d => Object.assign({ id: d.id }, d.data()));
    box.innerHTML = list.length ? `<div class="table-wrap"><table><thead><tr><th>Thema</th><th>Kategorie</th><th>Von</th><th>Letzte Antwort</th></tr></thead><tbody>${list.map(t => `<tr data-thread="${esc(t.id)}"><td><b>${esc(t.title)}</b></td><td>${esc(t.cat || '')}</td><td>${nameSpan(t.by)}</td><td>${ago(t.last)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><b>Noch keine Themen</b>Starte die erste Diskussion.</div>';
    fillNames(box);
  });
  box.onclick = e => { const tr = e.target.closest('[data-thread]'); if (tr) { forumThread = tr.dataset.thread; Z.route(); } };
}, leave() { if (threadUnsub) threadUnsub(); if (listUnsub) listUnsub(); threadUnsub = listUnsub = null; } });
function renderThread(root) {
  const el = Z.h(`<div class="stack"><button class="btn tiny" id="t-back" type="button">&lsaquo; Alle Themen</button><div class="card stack" id="t-head"></div><div class="stack" id="t-posts"></div><form class="card stack" id="t-form"><textarea id="t-text" rows="3" maxlength="4000" placeholder="Deine Antwort" aria-label="Deine Antwort" required></textarea><button class="btn primary" type="submit">Antworten</button></form></div>`);
  root.appendChild(el);
  $('#t-back', el).onclick = () => { forumThread = null; Z.route(); };
  O.db.doc('threads/' + forumThread).get().then(s => { if (!s.exists) return; const t = s.data(); $('#t-head', el).innerHTML = `<div class="eyebrow">${esc(t.cat || '')}</div><h1 style="font-size:24px">${esc(t.title)}</h1>`; });
  threadUnsub = O.db.collection('posts').where('thread', '==', forumThread).orderBy('at').limit(300).onSnapshot(s => {
    $('#t-posts', el).innerHTML = s.docs.map(d => { const p = d.data(); return `<div class="card post"><div class="spread"><b>${nameSpan(p.by)}</b><span class="note">${Z.fmtTime(p.at)}${p.by === O.uid ? ` <button class="btn tiny" data-delpost="${esc(d.id)}" type="button">Löschen</button>` : ''}</span></div><p class="pre"></p></div>`; }).join('');
    Array.from($('#t-posts', el).querySelectorAll('.pre')).forEach((n, i) => { n.textContent = s.docs[i].data().text; });
    fillNames(el);
  });
  $('#t-posts', el).onclick = e => { const b = e.target.closest('[data-delpost]'); if (b) Z.twoStep(b, 'Sicher?', () => write(() => O.db.doc('posts/' + b.dataset.delpost).delete())); };
  $('#t-form', el).onsubmit = e => { e.preventDefault(); const text = $('#t-text', el).value.trim(); if (!text) return; const now = Date.now(); const id = forumThread; write(async () => { await O.db.collection('posts').add({ thread: id, by: O.uid, text, at: now }); await O.db.doc('threads/' + id).update({ last: now }); }); $('#t-text', el).value = ''; };
}

let blogOpen = null;
Z.view('blogs', { title: 'Blogs', group: 'community', icon: '&#9998;', color: '#6a5a3a', desc: 'Schreibe über deine Partien und lies andere.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Blogs</h1></div>'));
  if (!O.ready) { root.appendChild(offlineCard('Die Blogs')); return; }
  if (blogOpen) {
    const el = Z.h('<article class="card prose"><button class="btn tiny" id="b-back" type="button">&lsaquo; Alle Beiträge</button><h1 id="b-title"></h1><p class="note" id="b-meta"></p><div class="pre" id="b-text"></div></article>'); root.appendChild(el);
    $('#b-back', el).onclick = () => { blogOpen = null; Z.route(); };
    O.db.doc('blogs/' + blogOpen).get().then(s => { if (!s.exists) return; const b = s.data(); $('#b-title', el).textContent = b.title; $('#b-meta', el).innerHTML = nameSpan(b.by) + ' · ' + Z.fmtDate(b.at); $('#b-text', el).textContent = b.text; fillNames(el); });
    return;
  }
  const box = Z.h('<div class="cards2"></div>');
  const form = Z.h('<form class="card stack"><h2 style="font-size:18px">Neuer Beitrag</h2><input class="search" id="bl-title" maxlength="120" placeholder="Titel" aria-label="Titel" required autocomplete="off"><textarea id="bl-text" rows="6" maxlength="20000" placeholder="Dein Text" aria-label="Text" required></textarea><button class="btn primary" type="submit">Veröffentlichen</button></form>');
  root.append(box, form);
  form.onsubmit = e => { e.preventDefault(); const title = $('#bl-title', form).value.trim(), text = $('#bl-text', form).value.trim(); if (!title || !text) return; write(() => O.db.collection('blogs').add({ title, text, by: O.uid, at: Date.now() })); form.reset(); };
  listUnsub = O.db.collection('blogs').orderBy('at', 'desc').limit(60).onSnapshot(s => {
    box.innerHTML = s.docs.length ? '' : '<div class="card empty"><b>Noch keine Beiträge</b>Schreib den ersten.</div>';
    for (const d of s.docs) { const b = d.data(); const c = Z.h(`<button type="button" class="card article-card"><strong class="tile-title"></strong><span class="note">${nameSpan(b.by)} · ${Z.fmtDate(b.at)}</span><span class="note excerpt"></span></button>`); c.querySelector('strong').textContent = b.title; c.querySelector('.excerpt').textContent = b.text.slice(0, 160) + (b.text.length > 160 ? ' …' : ''); c.onclick = () => { blogOpen = d.id; Z.route(); }; box.appendChild(c); }
    fillNames(box);
  });
}, leave() { if (listUnsub) listUnsub(); listUnsub = null; } });

let clubOpen = null, chatUnsub = null;
Z.view('clubs', { title: 'Clubs', group: 'community', icon: '&#127984;', color: '#4a6a4a', desc: 'Gründe einen Club oder tritt einem bei.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Clubs</h1></div>'));
  if (!O.ready) { root.appendChild(offlineCard('Clubs')); return; }
  if (clubOpen) return renderClub(root);
  const box = Z.h('<div class="cards3"></div>');
  const form = Z.h('<form class="card stack"><h2 style="font-size:18px">Club gründen</h2><input class="search" id="cl-name" maxlength="60" placeholder="Name des Clubs" aria-label="Name" required autocomplete="off"><textarea id="cl-desc" rows="2" maxlength="500" placeholder="Worum geht es?" aria-label="Beschreibung"></textarea><button class="btn primary" type="submit">Gründen</button></form>');
  root.append(box, form);
  form.onsubmit = e => { e.preventDefault(); const name = $('#cl-name', form).value.trim(); if (!name) return; write(async () => { const r = await O.db.collection('clubs').add({ name, desc: $('#cl-desc', form).value.trim(), by: O.uid, members: [O.uid], at: Date.now() }); clubOpen = r.id; Z.route(); }); };
  listUnsub = O.db.collection('clubs').orderBy('at', 'desc').limit(100).onSnapshot(s => {
    box.innerHTML = s.docs.length ? '' : '<div class="card empty"><b>Noch keine Clubs</b>Gründe den ersten Club.</div>';
    for (const d of s.docs) { const c = d.data(); const el = Z.h(`<button type="button" class="card article-card"><strong class="tile-title"></strong><span class="note">${(c.members || []).length} Mitglieder${(c.members || []).includes(O.uid) ? ' · du bist dabei' : ''}</span><span class="note excerpt"></span></button>`); el.querySelector('strong').textContent = c.name; el.querySelector('.excerpt').textContent = c.desc || ''; el.onclick = () => { clubOpen = d.id; Z.route(); }; box.appendChild(el); }
  });
}, leave() { if (listUnsub) listUnsub(); if (chatUnsub) chatUnsub(); listUnsub = chatUnsub = null; } });
function renderClub(root) {
  const el = Z.h('<div class="stack"><button class="btn tiny" id="c-back" type="button">&lsaquo; Alle Clubs</button><div class="cards2"><div class="card stack" id="c-info"></div><div class="card stack"><h2 style="font-size:18px">Clubchat</h2><div class="chat" id="c-chat"></div><form class="inline-form" id="c-form"><input class="search" id="c-msg" maxlength="500" placeholder="Nachricht" aria-label="Nachricht" autocomplete="off"><button class="btn primary" type="submit">Senden</button></form></div></div></div>');
  root.appendChild(el);
  $('#c-back', el).onclick = () => { clubOpen = null; Z.route(); };
  const ref = O.db.doc('clubs/' + clubOpen);
  listUnsub = ref.onSnapshot(s => {
    if (!s.exists) return; const c = s.data(); const isIn = (c.members || []).includes(O.uid);
    $('#c-info', el).innerHTML = `<h1 style="font-size:24px"></h1><p class="note excerpt"></p><div class="eyebrow">${(c.members || []).length} Mitglieder</div><ul class="plain">${(c.members || []).map(m => `<li>${nameSpan(m)}${m === c.by ? ' <span class="chip d">Gründer</span>' : ''}</li>`).join('')}</ul><button class="btn ${isIn ? '' : 'primary'}" id="c-join" type="button">${isIn ? 'Club verlassen' : 'Beitreten'}</button>`;
    $('#c-info h1', el).textContent = c.name; $('#c-info .excerpt', el).textContent = c.desc || '';
    $('#c-join', el).onclick = () => { const m = new Set(c.members || []); if (isIn) m.delete(O.uid); else m.add(O.uid); write(() => ref.update({ members: [...m] })); };
    fillNames(el);
  });
  chatUnsub = O.db.collection('clubmsg').where('club', '==', clubOpen).orderBy('at', 'desc').limit(60).onSnapshot(s => {
    const box = $('#c-chat', el); box.innerHTML = '';
    for (const d of s.docs.slice().reverse()) { const m = d.data(); const row = Z.h(`<div class="msg"><b>${nameSpan(m.by)}</b> <span class="note">${Z.fmtTime(m.at)}</span><div class="pre"></div></div>`); row.querySelector('.pre').textContent = m.text; box.appendChild(row); }
    box.scrollTop = box.scrollHeight; fillNames(box);
  });
  $('#c-form', el).onsubmit = e => { e.preventDefault(); const t = $('#c-msg', el).value.trim(); if (!t) return; write(() => O.db.collection('clubmsg').add({ club: clubOpen, by: O.uid, text: t, at: Date.now() })); $('#c-msg', el).value = ''; };
}

/* ---------- consultation chess ---------- */
let councilUnsub = null, votesUnsub = null;
Z.view('beratung', { title: 'Beratungsschach', group: 'andere', icon: '&#128499;', color: '#2f6f5f', desc: 'Alle stimmen gemeinsam über den nächsten Zug gegen Sina ab.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Beratungsschach</h1></div>'));
  if (!O.ready) { root.appendChild(offlineCard('Beratungsschach')); return; }
  const el = Z.h('<div class="play"><div class="boardcol"><div id="co-board"></div></div><div class="side"><div class="card" id="co-side"></div></div></div>');
  root.appendChild(el);
  const B = Z.makeBoard($('#co-board', el));
  let C = { moves: [] }, votes = [];
  const pos = () => { let p = E.parseFEN(E.START); for (const u of C.moves) { const m = E.fromUci(p, u); if (!m) break; p = E.play(p, m); } return p; };
  B.interactive = () => O.canWrite && pos().turn === 'w' && E.status(pos()) === 'ongoing';
  B.onMove = u => { write(() => O.db.doc('votes/' + O.uid).set({ ply: C.moves.length, move: u, at: Date.now() })); Z.toast('Stimme abgegeben.'); };
  function draw() {
    const p = pos(); B.set(p, C.moves.length ? Z.lastOf(C.moves[C.moves.length - 1]) : null);
    const cur = votes.filter(v => v.ply === C.moves.length);
    const tally = {}; cur.forEach(v => { tally[v.move] = (tally[v.move] || 0) + 1; });
    const rows = Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([u, n]) => { const m = E.fromUci(p, u); return m ? `<li class="spread"><b>${Z.fig(E.san(p, m))}</b><span class="num">${n} Stimme${n > 1 ? 'n' : ''}</span></li>` : ''; }).join('');
    const st = E.status(p);
    const mine = cur.find(v => v.id === O.uid);
    $('#co-side', el).innerHTML = `<div class="eyebrow">Team Weiß gegen Sina (1200)</div><h2>Zug ${p.full}</h2>${st !== 'ongoing' ? `<div class="fb ok">Partie beendet: ${st === 'checkmate' ? (p.turn === 'w' ? 'Sina gewinnt' : 'Das Team gewinnt') : 'Remis'}</div><button class="btn primary" data-co="reset" type="button">Neue Beratungspartie</button>` : `<p class="note">Ziehe auf dem Brett, um für einen Zug zu stimmen. Jede Person hat eine Stimme pro Zug. Wenn genug Stimmen da sind, führt jemand den Zug mit den meisten Stimmen aus. Sina antwortet sofort.</p>${mine ? `<div class="note">Deine Stimme: <b>${Z.fig(E.san(p, E.fromUci(p, mine.move)))}</b></div>` : ''}<ul class="plain">${rows || '<li class="note">Noch keine Stimmen für diesen Zug.</li>'}</ul><button class="btn primary" data-co="exec" type="button" ${cur.length ? '' : 'disabled'}>Meistgewählten Zug ausführen</button>`}`;
  }
  el.addEventListener('click', async e => {
    const t = e.target.closest('[data-co]'); if (!t) return;
    const ref = O.db.doc('council/main');
    if (t.dataset.co === 'reset') return write(() => ref.set({ moves: [], at: Date.now() }));
    t.disabled = true;
    const l = await ref.acquire({ holder: O.uid, ttlMs: 15000 }).catch(() => ({ acquired: false }));
    if (!l.acquired) { Z.toast('Jemand führt gerade einen Zug aus.'); return; }
    const s = await ref.get(); const moves = s.exists ? (s.data().moves || []) : [];
    if (moves.length !== C.moves.length) return;
    const tally = {}; votes.filter(v => v.ply === moves.length).forEach(v => { tally[v.move] = (tally[v.move] || 0) + 1; });
    const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]; if (!top) return;
    let p = pos(); const m = E.fromUci(p, top[0]); if (!m) return; p = E.play(p, m);
    const nm = moves.concat(top[0]);
    if (E.status(p) === 'ongoing') { const r = await Z.engine('play', { fn: 'search', fen: E.toFEN(p), opts: { depth: 3, time: 700, noise: 40 } }); if (r) nm.push(r.move); }
    write(() => ref.set({ moves: nm, at: Date.now() }));
  });
  councilUnsub = O.db.doc('council/main').onSnapshot(s => { C = s.exists ? s.data() : { moves: [] }; draw(); });
  votesUnsub = O.db.collection('votes').limit(500).onSnapshot(s => { votes = s.docs.map(d => Object.assign({ id: d.id }, d.data())); draw(); });
}, leave() { if (councilUnsub) councilUnsub(); if (votesUnsub) votesUnsub(); councilUnsub = votesUnsub = null; } });

/* ---------- classroom ---------- */
let classUnsub = null;
Z.view('klassenzimmer', { title: 'Klassenzimmer', group: 'trainieren', icon: '&#127979;', color: '#4f5a2f', desc: 'Gemeinsames Brett: Alle sehen jeden Zug live.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Klassenzimmer</h1></div>'));
  if (!O.ready) { root.appendChild(offlineCard('Das Klassenzimmer')); return; }
  const el = Z.h('<div class="play"><div class="boardcol"><div id="k-board"></div></div><div class="side"><div class="card stack"><p class="note">Ein gemeinsames Brett für alle, die diese App geöffnet haben. Wer zieht, zieht für alle sichtbar. Ideal zum Erklären im Unterricht oder mit Freunden.</p><div class="movetext" id="k-moves"></div><label class="eyebrow" for="k-note">Tafel</label><textarea id="k-note" rows="3" maxlength="1000" placeholder="Notiz für alle"></textarea><div class="actions"><button class="btn" data-k="undo" type="button">Zug zurück</button><button class="btn" data-k="reset" type="button">Grundstellung</button></div><button class="btn" data-k="analyse" type="button">In eigener Analyse öffnen</button></div></div></div>');
  root.appendChild(el);
  const B = Z.makeBoard($('#k-board', el)); let K = { moves: [], note: '' };
  B.interactive = () => O.canWrite;
  const ref = O.db.doc('classroom/main');
  B.onMove = u => { K = Object.assign({}, K, { moves: K.moves.concat(u) }); draw(); write(() => ref.set({ moves: K.moves, note: K.note || '', at: Date.now(), by: O.uid })); };
  function draw() {
    let p = E.parseFEN(E.START); const sans = []; for (const u of K.moves) { const m = E.fromUci(p, u); if (!m) break; sans.push(E.san(p, m)); p = E.play(p, m); }
    B.set(p, K.moves.length ? Z.lastOf(K.moves[K.moves.length - 1]) : null);
    let mv = ''; sans.forEach((x, i) => { if (i % 2 === 0) mv += `${i / 2 + 1}. `; mv += Z.fig(x) + ' '; });
    $('#k-moves', el).innerHTML = mv || '<span class="note">Grundstellung</span>';
    const n = $('#k-note', el); if (document.activeElement !== n) n.value = K.note || '';
  }
  let noteT = null;
  $('#k-note', el).oninput = e => { clearTimeout(noteT); const v = e.target.value; noteT = setTimeout(() => { K.note = v; write(() => ref.set({ moves: K.moves, note: v, at: Date.now(), by: O.uid })); }, 800); };
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-k]'); if (!t) return;
    if (t.dataset.k === 'undo') { K.moves = K.moves.slice(0, -1); write(() => ref.set({ moves: K.moves, note: K.note || '', at: Date.now(), by: O.uid })); draw(); }
    if (t.dataset.k === 'reset') { K.moves = []; write(() => ref.set({ moves: [], note: K.note || '', at: Date.now(), by: O.uid })); draw(); }
    if (t.dataset.k === 'analyse') Z.openAnalysis({ moves: K.moves, title: 'Aus dem Klassenzimmer' });
  });
  classUnsub = ref.onSnapshot(s => { if (s.exists) { K = Object.assign({ moves: [], note: '' }, s.data()); draw(); } else draw(); });
}, leave() { if (classUnsub) classUnsub(); classUnsub = null; } });

})(window.Z = window.Z || {});
