/* Zugzwang – tactics: rated puzzles, daily, rush, duel, training, solo chess, vision */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S;
const P_ALL = Z.PUZZLES;
const byId = id => P_ALL.find(p => p.id === id);

/* A reusable puzzle player bound to a board element */
function puzzlePlayer(boardEl, cb) {
  const B = Z.makeBoard(boardEl);
  const st = { pz: null, pos: null, step: 0, lock: false, done: false, last: null, mistakes: 0, hinted: false };
  B.interactive = () => !!st.pz && !st.done && !st.lock;
  B.onMove = u => {
    const pz = st.pz, want = pz.sol[st.step];
    const m = E.fromUci(st.pos, u), after = E.play(st.pos, m);
    const isLast = st.step === pz.sol.length - 1;
    const ok = u === want || (pz.mate && isLast && E.status(after) === 'checkmate') || (st.step === 0 && pz.alt && pz.alt.includes(u));
    Z.clack(!!m.cap); B.hint = -1; B.arrows = [];
    if (!ok) {
      st.mistakes++; B.set(after, Z.lastOf(u)); st.lock = true; Z.ding(false);
      cb.onWrong && cb.onWrong(st);
      setTimeout(() => { st.lock = false; if (!st.done) B.set(st.pos, st.last); }, 650);
      return;
    }
    st.pos = after; st.last = Z.lastOf(u); st.step++;
    if (pz.alt && st.step === 1 && u !== want) st.step = pz.sol.length; // alternative winning move ends a one-move material puzzle
    B.set(st.pos, st.last);
    if (st.step >= pz.sol.length) { st.done = true; Z.ding(true); cb.onSolved && cb.onSolved(st); return; }
    cb.onRight && cb.onRight(st); st.lock = true;
    setTimeout(() => { const r = pz.sol[st.step]; const rm = E.fromUci(st.pos, r); st.pos = E.play(st.pos, rm); st.last = Z.lastOf(r); st.step++; Z.clack(!!rm.cap); st.lock = false; B.set(st.pos, st.last); cb.onReply && cb.onReply(st); }, 420);
  };
  return {
    B, st,
    load(pz) { Object.assign(st, { pz, pos: E.parseFEN(pz.fen), step: 0, lock: false, done: false, last: null, mistakes: 0, hinted: false }); B.flip = st.pos.turn === 'b'; B.hint = -1; B.arrows = []; B.set(st.pos); },
    hint() { if (!st.pz || st.done) return; st.hinted = true; B.hint = E.sqIdx(st.pz.sol[st.step].slice(0, 2)); B.render(); },
    reveal(done) {
      if (!st.pz || st.done) return; st.done = true; B.hint = -1;
      const steps = st.pz.sol.slice(st.step); let i = 0;
      const next = () => { if (i >= steps.length) return done && done(); const u = steps[i++]; const m = E.fromUci(st.pos, u); st.pos = E.play(st.pos, m); Z.clack(!!m.cap); B.set(st.pos, Z.lastOf(u)); setTimeout(next, 600); };
      next();
    },
    solutionText() { let p = E.parseFEN(st.pz.fen); return st.pz.sol.map(u => { const m = E.fromUci(p, u); const s = E.san(p, m); p = E.play(p, m); return s; }).join('  '); }
  };
}
Z.puzzlePlayer = puzzlePlayer;
const goalText = pz => { const side = E.parseFEN(pz.fen).turn; return `<span class="turnsq ${side}"></span>${side === 'w' ? 'Weiß' : 'Schwarz'} am Zug · ${pz.mate ? `Matt in ${pz.mate}` : 'Gewinne Material'}`; };

function pickRated(excludeId) {
  const r = S.puzzle.rating;
  let pool = P_ALL.filter(p => !S.puzzle.solved[p.id] && p.id !== excludeId);
  if (!pool.length) pool = P_ALL.filter(p => p.id !== excludeId);
  pool.sort((a, b) => Math.abs(a.r - r) - Math.abs(b.r - r));
  const top = pool.slice(0, 8);
  return top[Math.random() * top.length | 0];
}
Z.nextPuzzle = () => (S.puzzle.cur && byId(S.puzzle.cur) && !S.puzzle.solved[S.puzzle.cur]) ? byId(S.puzzle.cur) : pickRated();

/* ---------- rated puzzles ---------- */
Z.view('aufgaben', { title: 'Taktikaufgaben', group: 'taktik', icon: '&#129513;', color: '#8a4b2a', desc: `${P_ALL.length} Aufgaben mit eigener Taktikwertung.`, render(root) {
  const el = Z.h(`<div class="play"><div class="boardcol"><div id="pz-board"></div></div><div class="side"><div class="card">
    <div class="spread"><div><div class="eyebrow">Taktikwertung</div><div class="big-rating num" id="pz-rating"></div></div><div style="text-align:right"><div class="eyebrow">Gelöst</div><div class="num strong" id="pz-count"></div></div></div>
    <div><div class="eyebrow" id="pz-num"></div><h2 id="pz-title" style="margin-top:4px"></h2></div>
    <div class="pz-goal" id="pz-goal"></div>
    <div class="fb" id="pz-fb" aria-live="polite"></div>
    <div class="actions"><button class="btn" id="pz-hint" type="button">Hinweis</button><button class="btn" id="pz-show" type="button">Lösung zeigen</button></div>
    <button class="btn primary big" id="pz-next" type="button">Nächste Aufgabe</button>
    <button class="btn" id="pz-analyse" type="button">In der Analyse öffnen</button>
  </div></div></div>`);
  root.appendChild(el);
  const pl = puzzlePlayer($('#pz-board', el), {
    onWrong: () => { rate(false); fb('Nicht ganz. Versuch es noch einmal.', 'bad'); },
    onRight: () => fb('Richtig! Weiter so.', 'ok'),
    onReply: () => fb('Der Gegner hat geantwortet. Wie geht es weiter?', ''),
    onSolved: () => solved()
  });
  let counted = false, delta = 0;
  const fb = (t, c) => { const f = $('#pz-fb', el); f.className = 'fb ' + c; f.textContent = t; };
  function rate(win) {
    if (counted) return; counted = true; S.puzzle.tries++;
    const before = S.puzzle.rating;
    delta = win && pl.st.hinted ? 0 : Math.round(24 * ((win ? 1 : 0) - Z.expected(before, pl.st.pz.r)));
    S.puzzle.rating = Math.max(100, before + delta); S.puzzle.rh.push(S.puzzle.rating); Z.markActive(); Z.save(); paint();
  }
  function solved() {
    rate(true);
    if (!S.puzzle.solved[pl.st.pz.id]) { S.puzzle.solved[pl.st.pz.id] = true; S.puzzle.ok++; Z.addLeague(1); }
    Z.save(); paint();
    fb(`Gelöst! ${delta > 0 ? `Taktikwertung +${delta}.` : delta < 0 ? `Wertung ${delta}, weil der erste Versuch daneben ging.` : 'Mit Hinweis gelöst, Wertung unverändert.'}`, 'ok');
    Z.emit('puzzle');
  }
  function paint() {
    const pz = pl.st.pz;
    $('#pz-rating', el).textContent = S.puzzle.rating;
    $('#pz-count', el).textContent = `${S.puzzle.ok} / ${P_ALL.length}`;
    $('#pz-num', el).textContent = `${Z.THEMES[pz.theme]} · Schwierigkeit ${pz.r}`;
    $('#pz-title', el).textContent = pz.title;
    $('#pz-goal', el).innerHTML = goalText(pz);
    $('#pz-hint', el).disabled = pl.st.done; $('#pz-show', el).disabled = pl.st.done;
  }
  function load(pz) { S.puzzle.cur = pz.id; Z.save(); counted = false; delta = 0; pl.load(pz); paint(); fb('Finde den besten Zug. Ziehe eine Figur oder tippe sie an.', ''); }
  $('#pz-hint', el).onclick = () => { pl.hint(); fb('Diese Figur ist der Schlüssel.', ''); };
  $('#pz-show', el).onclick = () => { rate(false); paint(); fb('Die Lösung wird gezeigt …', ''); pl.reveal(() => { fb('Lösung: ' + pl.solutionText(), ''); paint(); }); };
  $('#pz-next', el).onclick = () => load(pickRated(pl.st.pz.id));
  $('#pz-analyse', el).onclick = () => Z.openAnalysis({ startFen: pl.st.pz.fen, moves: [], title: 'Aufgabe analysieren' });
  load(Z.nextPuzzle());
} });

/* ---------- daily puzzle ---------- */
Z.dailyPuzzle = () => {
  const pool = P_ALL.filter(p => p.r >= 700 && p.r <= 1500);
  const d = new Date(); const n = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  return pool[(n * 7919) % pool.length];
};
Z.view('tagesaufgabe', { title: 'Taktikaufgabe des Tages', group: 'taktik', icon: '&#128197;', color: '#2e6a4f', desc: 'Jeden Tag eine neue Aufgabe für alle.', render(root) {
  const pz = Z.dailyPuzzle(), key = Z.dayKey(), done = S.daily[key];
  const el = Z.h(`<div class="play"><div class="boardcol"><div id="d-board"></div></div><div class="side"><div class="card"><div class="eyebrow">${new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</div><h2>Aufgabe des Tages</h2><div class="pz-goal">${goalText(pz)}</div><div class="fb" id="d-fb"></div><div class="actions"><button class="btn" id="d-hint" type="button">Hinweis</button><button class="btn" id="d-show" type="button">Lösung</button></div><div><div class="eyebrow">Gelöste Tagesaufgaben</div><div class="week" id="d-week"></div></div></div></div></div>`);
  root.appendChild(el);
  const fb = (t, c) => { const f = $('#d-fb', el); f.className = 'fb ' + c; f.textContent = t; };
  const pl = puzzlePlayer($('#d-board', el), { onWrong: () => fb('Nicht ganz, versuch es noch einmal.', 'bad'), onRight: () => fb('Richtig! Weiter.', 'ok'), onSolved: () => { S.daily[key] = true; Z.markActive(); Z.save(); fb('Gelöst! Morgen gibt es eine neue Aufgabe.', 'ok'); week(); } });
  pl.load(pz);
  fb(done ? 'Heute schon gelöst. Du kannst sie trotzdem nochmal spielen.' : 'Finde den besten Zug.', done ? 'ok' : '');
  $('#d-hint', el).onclick = () => pl.hint();
  $('#d-show', el).onclick = () => pl.reveal(() => fb('Lösung: ' + pl.solutionText(), ''));
  function week() {
    const names = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']; let h = '';
    for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const on = S.daily[Z.dayKey(d)]; h += `<div class="day ${on ? 'on' : ''} ${i === 0 ? 'today' : ''}"><span>${on ? '&#10003;' : ''}</span>${names[d.getDay()]}</div>`; }
    $('#d-week', el).innerHTML = h;
  }
  week();
} });

/* ---------- puzzle rush ---------- */
let rushTimer = null;
function ladder(seed) { const sorted = P_ALL.slice().sort((a, b) => a.r - b.r); const out = []; const used = new Set(); for (let i = 0; i < 60; i++) { const target = 400 + i * 40; const c = sorted.filter(p => !used.has(p.id)).sort((a, b) => Math.abs(a.r - target) - Math.abs(b.r - target)).slice(0, 4); const pick = c[(seed + i) % c.length]; if (!pick) break; used.add(pick.id); out.push(pick); } return out; }
Z.view('rush', { title: 'Puzzle Rush', group: 'taktik', icon: '&#9889;', color: '#8f3a2f', desc: 'So viele Aufgaben wie möglich, drei Fehler und Schluss.', render(root) {
  const el = Z.h(`<div class="play"><div class="boardcol"><div id="r-board"></div></div><div class="side"><div class="card" id="r-side"></div></div></div>`);
  root.appendChild(el);
  const pl = puzzlePlayer($('#r-board', el), {
    onWrong: () => { R.strikes++; R.results.push(false); next(); },
    onSolved: () => { R.score++; R.results.push(true); next(); }
  });
  let R = null;
  const side = $('#r-side', el);
  function menu() {
    pl.B.set(E.parseFEN(E.START));
    side.innerHTML = `<h2>Puzzle Rush</h2><p class="note">Die Aufgaben werden schwerer. Drei Fehler beenden den Lauf.</p><div class="bots">${[['3', '3 Minuten', 'Schnell und hektisch.'], ['5', '5 Minuten', 'Der Klassiker.'], ['surv', 'Überleben', 'Ohne Zeitlimit, nur drei Fehler.']].map(([k, t, d]) => `<button class="bot" type="button" data-mode="${k}"><span class="avatar num" style="font-family:var(--font-display);font-size:16px">${S.rush[k] || 0}</span><div><strong>${t}</strong><small>${d} Rekord: ${S.rush[k] || 0}</small></div></button>`).join('')}</div>`;
  }
  function start(mode) {
    R = { mode, score: 0, strikes: 0, results: [], list: ladder(Math.random() * 1000 | 0), i: 0, end: mode === 'surv' ? 0 : Date.now() + (+mode) * 60000 };
    pl.load(R.list[0]); paint();
    clearInterval(rushTimer); rushTimer = setInterval(() => { if (!R) return; if (R.end && Date.now() >= R.end) finish(); else paintClock(); }, 200);
  }
  function next() {
    if (R.strikes >= 3) return finish();
    R.i++; if (R.i >= R.list.length) return finish();
    setTimeout(() => { if (R && !R.over) { pl.load(R.list[R.i]); paint(); } }, 350);
    paint();
  }
  function finish() {
    if (!R || R.over) return; R.over = true; clearInterval(rushTimer); pl.st.done = true;
    const best = S.rush[R.mode] || 0, rec = R.score > best; if (rec) S.rush[R.mode] = R.score;
    Z.markActive(); Z.save(); Z.emit('rush', R.score);
    side.innerHTML = `<h2>${rec ? 'Neuer Rekord!' : 'Lauf beendet'}</h2><div class="big-rating num">${R.score}</div><p class="note">Rekord: ${S.rush[R.mode]}</p><div class="rush-dots">${R.results.map(x => `<i class="${x ? 'ok' : 'bad'}"></i>`).join('')}</div><button class="btn primary big" type="button" data-mode="${R.mode}">Nochmal</button><button class="btn" type="button" data-act="menu">Modus wählen</button>`;
  }
  function paintClock() { const c = $('#r-clock', el); if (c && R.end) c.textContent = Z.fmtClock(R.end - Date.now()); }
  function paint() {
    if (!R || R.over) return;
    side.innerHTML = `<div class="spread"><div><div class="eyebrow">Punkte</div><div class="big-rating num">${R.score}</div></div><div style="text-align:right"><div class="eyebrow">${R.end ? 'Zeit' : 'Modus'}</div><div class="clock run num" id="r-clock">${R.end ? Z.fmtClock(R.end - Date.now()) : 'Überleben'}</div></div></div><div class="strikes">${[0, 1, 2].map(i => `<span class="${i < R.strikes ? 'on' : ''}">&#10005;</span>`).join('')}</div><div class="pz-goal">${goalText(R.list[R.i])}</div><div class="rush-dots">${R.results.map(x => `<i class="${x ? 'ok' : 'bad'}"></i>`).join('')}</div><button class="btn danger" type="button" data-act="stop">Lauf beenden</button>`;
  }
  side.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.mode) start(b.dataset.mode); else if (b.dataset.act === 'stop') finish(); else if (b.dataset.act === 'menu') { R = null; menu(); } };
  menu();
}, leave() { clearInterval(rushTimer); } });

/* ---------- puzzle duel ---------- */
let duelTimer = null;
Z.view('duell', { title: 'Puzzle Duell', group: 'taktik', icon: '&#9876;', color: '#4c3d73', desc: 'Wettrennen gegen einen Bot: Wer löst mehr in zwei Minuten?', render(root) {
  const el = Z.h(`<div class="play"><div class="boardcol"><div id="du-board"></div></div><div class="side"><div class="card" id="du-side"></div></div></div>`);
  root.appendChild(el);
  const side = $('#du-side', el);
  let D = null;
  const pl = puzzlePlayer($('#du-board', el), { onWrong: () => { D.me.push(false); nxt(); }, onSolved: () => { D.me.push(true); nxt(); } });
  function menu() {
    pl.B.set(E.parseFEN(E.START));
    side.innerHTML = `<h2>Puzzle Duell</h2><p class="note">Ihr bekommt dieselben Aufgaben. Nach zwei Minuten gewinnt, wer mehr gelöst hat. Ein Fehler kostet die Aufgabe.</p><p class="note">Bilanz: <b class="num">${S.duel.w}</b> Siege, <b class="num">${S.duel.l}</b> Niederlagen</p><div class="bots">${Z.BOTS.slice(0, 4).map((b, i) => `<button class="bot" type="button" data-bot="${i}">${Z.avatar(b.glyph, b.tint)}<div><strong>${b.name}</strong><small>Löst etwa alle ${[16, 12, 9, 7][i]} Sekunden eine Aufgabe.</small></div></button>`).join('')}</div>`;
  }
  function start(i) {
    const bot = Z.BOTS[i];
    D = { bot, speed: [16, 12, 9, 7][i] * 1000, acc: [0.6, 0.72, 0.82, 0.9][i], me: [], opp: [], list: ladder(Math.random() * 999 | 0), i: 0, end: Date.now() + 120000, oppNext: 0 };
    D.oppNext = Date.now() + D.speed * (0.6 + Math.random() * 0.8);
    pl.load(D.list[0]); paint();
    clearInterval(duelTimer); duelTimer = setInterval(tick, 200);
  }
  function tick() {
    if (!D || D.over) return;
    if (Date.now() >= D.oppNext) { D.opp.push(Math.random() < D.acc); D.oppNext = Date.now() + D.speed * (0.6 + Math.random() * 0.8); paint(); }
    if (Date.now() >= D.end) return finish();
    const c = $('#du-clock', el); if (c) c.textContent = Z.fmtClock(D.end - Date.now());
  }
  function nxt() { D.i++; if (D.i >= D.list.length) return finish(); setTimeout(() => { if (D && !D.over) { pl.load(D.list[D.i]); } }, 300); paint(); }
  function finish() {
    D.over = true; clearInterval(duelTimer); pl.st.done = true;
    const a = D.me.filter(Boolean).length, b = D.opp.filter(Boolean).length;
    if (a > b) S.duel.w++; else if (a < b) S.duel.l++;
    Z.markActive(); Z.save();
    side.innerHTML = `<h2>${a > b ? 'Du hast gewonnen!' : a < b ? `${D.bot.name} war schneller` : 'Unentschieden'}</h2><div class="duel-score"><div><span class="eyebrow">Du</span><b class="num">${a}</b></div><div><span class="eyebrow">${D.bot.name}</span><b class="num">${b}</b></div></div><button class="btn primary big" type="button" data-act="menu">Neues Duell</button>`;
  }
  function paint() {
    if (!D || D.over) return;
    const a = D.me.filter(Boolean).length, b = D.opp.filter(Boolean).length;
    side.innerHTML = `<div class="spread"><div class="eyebrow">Duell gegen ${D.bot.name}</div><div class="clock run num" id="du-clock">${Z.fmtClock(D.end - Date.now())}</div></div><div class="duel-score"><div><span class="eyebrow">Du</span><b class="num">${a}</b><div class="rush-dots">${D.me.map(x => `<i class="${x ? 'ok' : 'bad'}"></i>`).join('')}</div></div><div>${Z.avatar(D.bot.glyph, D.bot.tint)}<span class="eyebrow">${D.bot.name}</span><b class="num">${b}</b><div class="rush-dots">${D.opp.map(x => `<i class="${x ? 'ok' : 'bad'}"></i>`).join('')}</div></div></div><div class="pz-goal">${goalText(D.list[D.i])}</div>`;
  }
  side.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.bot) start(+b.dataset.bot); else if (b.dataset.act === 'menu') { D = null; menu(); } };
  menu();
}, leave() { clearInterval(duelTimer); } });

/* ---------- training mode ---------- */
Z.view('training', { title: 'Trainingsmodus', group: 'taktik', icon: '&#127919;', color: '#2f5873', desc: 'Nach Thema und Schwierigkeit üben, ohne Wertung.', render(root) {
  const st = { theme: 'all', lo: 300, hi: 2000 };
  const el = Z.h(`<div class="play"><div class="boardcol"><div id="t-board"></div></div><div class="side"><div class="card"><h2>Trainingsmodus</h2><div class="label-row"><div class="eyebrow">Thema</div><div class="seg" id="t-theme">${[['all', 'Alle'], ['m1', 'Matt in 1'], ['m2', 'Matt in 2'], ['mat', 'Material']].map(([k, v]) => `<button type="button" data-th="${k}" class="${k === 'all' ? 'on' : ''}">${v}</button>`).join('')}</div></div><div class="label-row"><div class="eyebrow">Schwierigkeit</div><div class="seg" id="t-lvl">${[['300-800', 'Leicht'], ['800-1200', 'Mittel'], ['1200-2000', 'Schwer'], ['300-2000', 'Alle']].map(([k, v]) => `<button type="button" data-lv="${k}" class="${k === '300-2000' ? 'on' : ''}">${v}</button>`).join('')}</div></div><div class="pz-goal" id="t-goal"></div><div class="fb" id="t-fb"></div><div class="actions"><button class="btn" id="t-hint" type="button">Hinweis</button><button class="btn" id="t-show" type="button">Lösung</button></div><button class="btn primary big" id="t-next" type="button">Nächste</button><div class="note" id="t-stat"></div></div></div></div>`);
  root.appendChild(el);
  let ok = 0, n = 0;
  const fb = (t, c) => { const f = $('#t-fb', el); f.className = 'fb ' + c; f.textContent = t; };
  const pl = puzzlePlayer($('#t-board', el), { onWrong: () => fb('Falsch. Probier es nochmal.', 'bad'), onRight: () => fb('Richtig!', 'ok'), onSolved: () => { if (!pl.st.mistakes && !pl.st.hinted) ok++; fb('Gelöst!', 'ok'); stat(); } });
  const stat = () => { $('#t-stat', el).textContent = `${ok} von ${n} im ersten Versuch gelöst`; };
  function next() {
    const pool = P_ALL.filter(p => (st.theme === 'all' || p.theme === st.theme) && p.r >= st.lo && p.r <= st.hi);
    if (!pool.length) { fb('Keine Aufgaben für diese Auswahl.', 'bad'); return; }
    const pz = pool[Math.random() * pool.length | 0]; n++; pl.load(pz); $('#t-goal', el).innerHTML = goalText(pz) + ` <span class="note">· ${pz.r}</span>`; fb('Finde den besten Zug.', ''); stat();
  }
  $('#t-theme', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; st.theme = b.dataset.th; $('#t-theme', el).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); next(); };
  $('#t-lvl', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; [st.lo, st.hi] = b.dataset.lv.split('-').map(Number); $('#t-lvl', el).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); next(); };
  $('#t-hint', el).onclick = () => pl.hint();
  $('#t-show', el).onclick = () => pl.reveal(() => fb('Lösung: ' + pl.solutionText(), ''));
  $('#t-next', el).onclick = next;
  next();
} });

/* ---------- solo chess ---------- */
// every move must capture; goal: one piece left. Generated by random placement + DFS solver.
function soloSolve(b) {
  const pieces = []; for (let s = 0; s < 64; s++) if (b[s]) pieces.push(s);
  if (pieces.length === 1) return [];
  for (const s of pieces) for (const t of soloTargets(b, s)) {
    const nb = b.slice(); nb[t] = nb[s]; nb[s] = 0;
    const r = soloSolve(nb); if (r) return [[s, t]].concat(r);
  }
  return null;
}
function soloTargets(b, s) {
  const p = b[s].toLowerCase(), r = s >> 3, f = s & 7, out = [];
  const on = (rr, ff) => rr >= 0 && rr < 8 && ff >= 0 && ff < 8;
  const jump = d => d.forEach(([dr, df]) => { if (on(r + dr, f + df) && b[(r + dr) * 8 + f + df]) out.push((r + dr) * 8 + f + df); });
  const slide = d => d.forEach(([dr, df]) => { let rr = r + dr, ff = f + df; while (on(rr, ff)) { const t = rr * 8 + ff; if (b[t]) { out.push(t); break; } rr += dr; ff += df; } });
  if (p === 'n') jump([[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]);
  else if (p === 'k') jump([[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]);
  else if (p === 'p') jump([[-1, -1], [-1, 1]]);
  if (p === 'b' || p === 'q') slide([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
  if (p === 'r' || p === 'q') slide([[-1, 0], [1, 0], [0, -1], [0, 1]]);
  return out;
}
function soloGen(n) {
  for (let tries = 0; tries < 4000; tries++) {
    const b = new Array(64).fill(0); const kinds = 'QRRBBNNPPPK';
    for (let i = 0; i < n; i++) { let s; do { s = Math.random() * 64 | 0; } while (b[s] || (kinds[i] === 'P' && (s >> 3) === 0)); b[s] = kinds[Math.random() * kinds.length | 0]; }
    const sol = soloSolve(b); if (sol) return { b, sol };
  }
  return null;
}
Z.view('solo', { title: 'Solo-Schach', group: 'taktik', icon: '&#9813;', color: '#55673a', desc: 'Jeder Zug muss schlagen, bis nur eine Figur übrig ist.', render(root) {
  let level = 5, puzzle = null, cur = null, hist = [];
  const el = Z.h(`<div class="play"><div class="boardcol"><div id="s-board"></div></div><div class="side"><div class="card"><h2>Solo-Schach</h2><p class="note">Alle Figuren gehören dir. Jeder Zug muss eine andere Figur schlagen. Ziel: Am Ende bleibt genau eine Figur übrig. Bauern schlagen schräg nach oben.</p><div class="label-row"><div class="eyebrow">Figuren</div><div class="seg" id="s-lvl">${[4, 5, 6, 7, 8].map(n => `<button type="button" data-n="${n}" class="${n === 5 ? 'on' : ''}">${n}</button>`).join('')}</div></div><div class="fb" id="s-fb"></div><div class="actions"><button class="btn" id="s-undo" type="button">Zurück</button><button class="btn" id="s-reset" type="button">Neu starten</button></div><button class="btn primary big" id="s-new" type="button">Neue Aufgabe</button><div class="note">Gelöst: <b class="num" id="s-count">${S.solo.solved}</b></div></div></div></div>`);
  root.appendChild(el);
  const B = Z.makeBoard($('#s-board', el));
  let sel = -1;
  const fb = (t, c) => { const f = $('#s-fb', el); f.className = 'fb ' + c; f.textContent = t; };
  const show = () => { const pos = { b: cur, turn: 'w', castle: 0, ep: -1, half: 0, full: 1, kings: { w: -1, b: -1 }, variant: 'standard', checks: { w: 0, b: 0 } }; B.pos = pos; B.sel = sel; B.targets = sel >= 0 ? soloTargets(cur, sel) : []; B.render(); };
  B.onSquare = s => {
    if (!cur) return;
    if (sel >= 0 && soloTargets(cur, sel).includes(s)) { hist.push(cur.slice()); cur[s] = cur[sel]; cur[sel] = 0; Z.clack(true); B.last = [sel, s]; sel = -1; const left = cur.filter(Boolean).length; if (left === 1) { S.solo.solved++; Z.save(); $('#s-count', el).textContent = S.solo.solved; Z.ding(true); fb('Gelöst! Nur noch eine Figur übrig.', 'ok'); } else if (!cur.some((p, i) => p && soloTargets(cur, i).length)) fb('Keine Schlagzüge mehr. Nimm einen Zug zurück.', 'bad'); else fb(`${left} Figuren übrig.`, ''); show(); return; }
    sel = cur[s] && soloTargets(cur, s).length ? s : -1; show();
  };
  function newPuzzle() { fb('Erzeuge Aufgabe …', ''); setTimeout(() => { puzzle = soloGen(level); cur = puzzle.b.slice(); hist = []; sel = -1; B.last = null; fb(`${level} Figuren. Schlage, bis eine übrig ist.`, ''); show(); }, 20); }
  $('#s-lvl', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; level = +b.dataset.n; $('#s-lvl', el).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); newPuzzle(); };
  $('#s-undo', el).onclick = () => { if (hist.length) { cur = hist.pop(); sel = -1; B.last = null; fb('Zug zurückgenommen.', ''); show(); } };
  $('#s-reset', el).onclick = () => { if (puzzle) { cur = puzzle.b.slice(); hist = []; sel = -1; B.last = null; fb('Von vorn.', ''); show(); } };
  $('#s-new', el).onclick = newPuzzle;
  newPuzzle();
} });

/* ---------- vision (coordinates) ---------- */
let visTimer = null;
Z.view('vision', { title: 'Vision', group: 'trainieren', icon: '&#127919;', color: '#3d6a7a', desc: 'Felder in 30 Sekunden erkennen. Trainiert den Blick fürs Brett.', render(root) {
  const el = Z.h(`<div class="play"><div class="boardcol"><div class="boardbox"><div id="v-board"></div><div class="vis-target" id="v-target"></div></div></div><div class="side"><div class="card"><h2>Vision</h2><p class="note">Ein Feld wird angezeigt. Tippe es so schnell wie möglich an. Du hast 30 Sekunden.</p><div class="label-row"><div class="eyebrow">Seite</div><div class="seg" id="v-side"><button type="button" data-s="w" class="on">Weiß</button><button type="button" data-s="b">Schwarz</button></div></div><div class="spread"><div><div class="eyebrow">Treffer</div><div class="big-rating num" id="v-score">0</div></div><div style="text-align:right"><div class="eyebrow">Zeit</div><div class="clock num" id="v-clock">0:30</div></div></div><div class="note">Rekord: <b class="num" id="v-best">${S.vision.best}</b></div><button class="btn primary big" id="v-go" type="button">Start</button></div></div></div>`);
  root.appendChild(el);
  const B = Z.makeBoard($('#v-board', el), { coords: false });
  B.set(E.parseFEN('8/8/8/8/8/8/8/8 w - - 0 1'));
  let V = null;
  const newTarget = () => { V.t = Math.random() * 64 | 0; $('#v-target', el).textContent = E.sqName(V.t); };
  B.onSquare = s => { if (!V || V.over) return; if (s === V.t) { V.score++; Z.ding(true); } else { Z.ding(false); B.marks = { [s]: 'bad' }; B.render(); setTimeout(() => { B.marks = {}; B.render(); }, 250); } $('#v-score', el).textContent = V.score; newTarget(); };
  $('#v-side', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; B.flip = b.dataset.s === 'b'; B.render(); $('#v-side', el).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
  $('#v-go', el).onclick = () => {
    V = { score: 0, end: Date.now() + 30000 }; newTarget(); $('#v-score', el).textContent = 0;
    clearInterval(visTimer); visTimer = setInterval(() => {
      const left = V.end - Date.now(); $('#v-clock', el).textContent = Z.fmtClock(left);
      if (left <= 0) { clearInterval(visTimer); V.over = true; $('#v-target', el).textContent = ''; if (V.score > S.vision.best) { S.vision.best = V.score; $('#v-best', el).textContent = V.score; } Z.markActive(); Z.save(); }
    }, 100);
  };
}, leave() { clearInterval(visTimer); } });

})(window.Z = window.Z || {});
