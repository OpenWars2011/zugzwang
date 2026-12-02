/* Zugzwang – learning path (Duolingo-style): units, nodes, hearts, daily goal, mascot with voice */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S;
S.path = Object.assign({ done: {} }, S.path || {});
const EC = S.eco;

const UNITS = [
  { title: 'Einheit 1 · Die Figuren', color: '#58a700', nodes: [['lesson', 'turm'], ['lesson', 'laeufer'], ['lesson', 'dame'], ['lesson', 'springer'], ['lesson', 'bauer'], ['lesson', 'rochade'], ['lesson', 'enpassant'], ['boss', 'kiesel']] },
  { title: 'Einheit 2 · Gut eröffnen', color: '#ce82ff', nodes: [['lesson', 'zentrum'], ['lesson', 'entwicklung'], ['puzzles', 'm1:300-700'], ['puzzles', 'm1:500-900'], ['boss', 'benno']] },
  { title: 'Einheit 3 · Taktik', color: '#1cb0f6', nodes: [['lesson', 'gabel'], ['lesson', 'fesselung'], ['lesson', 'spiess'], ['lesson', 'abzug'], ['lesson', 'grundreihe'], ['puzzles', 'mat:800-1100'], ['puzzles', 'mat:1000-1300'], ['boss', 'sina']] },
  { title: 'Einheit 4 · Endspiel', color: '#ff9600', nodes: [['lesson', 'damenmatt'], ['lesson', 'turmmatt'], ['lesson', 'opposition'], ['drill', 'kqk'], ['drill', 'krk'], ['drill', 'kpk-win'], ['boss', 'leo']] },
  { title: 'Einheit 5 · Meisterklasse', color: '#ff4b4b', nodes: [['puzzles', 'm2:1100-1400'], ['puzzles', 'm2:1300-1600'], ['puzzles', 'mat:1200-1600'], ['boss', 'dora'], ['boss', 'titan']] },
  { title: 'Einheit 6 · Mattbilder', color: '#2b70c9', nodes: [['puzzles', 'm1:600-800'], ['puzzles', 'm1:800-1000'], ['puzzles', 'm1:950-1400'], ['puzzles', 'm2:1100-1300'], ['boss', 'sina']] },
  { title: 'Einheit 7 · Eröffnungen mit 1.e4', color: '#00a39d', nodes: [['opening', 'Giuoco Piano'], ['opening', 'Spanisch, Morphy-Verteidigung'], ['opening', 'Schottisch, Hauptvariante'], ['opening', 'Sizilianisch, Najdorf-Variante'], ['opening', 'Französisch, Vorstoßvariante'], ['opening', 'Caro-Kann, Klassische Variante'], ['boss', 'benno']] },
  { title: 'Einheit 8 · Eröffnungen mit 1.d4 und 1.c4', color: '#8e44ad', nodes: [['opening', 'Abgelehntes Damengambit'], ['opening', 'Slawisch, Hauptvariante'], ['opening', 'Londoner System mit Nf3'], ['opening', 'Königsindische Verteidigung'], ['opening', 'Nimzowitsch-Indische Verteidigung'], ['opening', 'Englisch, Vier Springer'], ['boss', 'leo']] },
  { title: 'Einheit 9 · Brett-Vision', color: '#f49000', nodes: [['vision', 'w'], ['vision', 'b'], ['vision', 'w2'], ['puzzles', 'mat:700-1000'], ['boss', 'benno']] },
  { title: 'Einheit 10 · Meisterpartien', color: '#b5651d', nodes: [['master', 'legal'], ['master', 'opera'], ['master', 'reti'], ['master', 'evergreen'], ['master', 'immortal'], ['master', 'lasker'], ['boss', 'dora']] },
  { title: 'Einheit 11 · Endspiel-Profi', color: '#5d6d7e', nodes: [['drill', 'kpk-draw'], ['drill', 'kbbk'], ['drill', 'mehrfigur'], ['drill', 'verteidigung'], ['puzzles', 'mat:1300-1800'], ['boss', 'titan']] },
  { title: 'Einheit 12 · Varianten-Welt', color: '#e91e63', nodes: [['variant', 'koth:benno'], ['variant', '3check:benno'], ['variant', 'evolution:sina'], ['variant', 'anti:sina'], ['variant', 'fog:benno'], ['boss', 'sf-club']] }
];
const nodeId = (u, i) => u + '-' + i;
const flat = []; UNITS.forEach((u, ui) => u.nodes.forEach((n, i) => flat.push({ id: nodeId(ui, i), unit: ui, kind: n[0], ref: n[1] })));
const unlocked = id => { const i = flat.findIndex(n => n.id === id); return i === 0 || !!S.path.done[flat[i - 1].id]; };
const vName = v => (Z.VARIANTS.find(x => x.id === v) || { name: v }).name;
const masterOf = id => Z.MASTER_GAMES.find(g => g.id === id);
const nodeLabel = n => n.kind === 'opening' ? n.ref : n.kind === 'vision' ? 'Brett-Vision · 5 Felder' : n.kind === 'master' ? masterOf(n.ref).name : n.kind === 'variant' ? vName(n.ref.split(':')[0]) + ' gegen ' + Z.botById(n.ref.split(':')[1]).name : n.kind === 'lesson' ? (Z.LESSONS.find(l => l.id === n.ref) || {}).title : n.kind === 'boss' ? 'Boss: ' + Z.botById(n.ref).name : n.kind === 'drill' ? (Z.DRILLS.find(d => d.id === n.ref) || {}).title : ({ m1: 'Matt in 1', m2: 'Matt in 2', mat: 'Material gewinnen' })[n.ref.split(':')[0]] + ' · 3 Aufgaben';
const nodeIcon = n => n.kind === 'opening' ? '&#128214;' : n.kind === 'vision' ? '&#128065;' : n.kind === 'master' ? '&#127891;' : n.kind === 'variant' ? '&#127922;' : n.kind === 'lesson' ? '&#9733;' : n.kind === 'boss' ? Z.botById(n.ref).glyph : n.kind === 'drill' ? '&#9817;' : '&#129513;';
const PHRASES = { start: ['Los geht\'s!', 'Du schaffst das!', 'Zeig, was du kannst!'], right: ['Richtig!', 'Super!', 'Stark gespielt!', 'Genau so!'], wrong: ['Fast! Versuch es nochmal.', 'Nicht ganz.', 'Hoppla, das war es nicht.'], done: ['Station geschafft!', 'Großartig, weiter so!', 'Du wirst immer besser!'] };
const pick = a => a[Math.random() * a.length | 0];

// boss games and drills finish through the normal game flow
Z.on('gameEnd', rec => {
  const pend = S.path.pending; if (!pend || pend.gameId !== rec.id) return;
  const ok = pend.kind === 'drill' ? (rec.kind === 'drill' && S.drills[pend.ref]) : Z.resultFor(rec) === 'w';
  if (ok) { S.path.done[pend.node] = Date.now(); Z.earn('node', { xp: pend.kind !== 'drill' ? 80 : 40, coins: pend.kind === 'boss' ? 40 : 15 }); setTimeout(() => { Z.say(pick(PHRASES.done)); Z.toast('&#127881; <b>Pfad-Station geschafft!</b> <a href="#pfad">Zum Lernpfad</a>'); }, 900); }
  S.path.pending = null; Z.save();
});

let session = null;
Z.view('pfad', { title: 'Lernpfad', group: 'lernen', icon: '&#129417;', color: '#58a700', desc: 'Schritt für Schritt wie bei Duolingo: Herzen, XP, Tagesziel.', noHead: true, render(root) {
  if (session) return renderSession(root);
  const hearts = Z.hearts(), q = Z.quests(), d = EC.daily.day === Z.dayKey() ? EC.daily.xp : 0, goalPct = Math.min(100, d / EC.goal * 100);
  const lg = Z.leagueOf(Z.leaguePts());
  const wrap = Z.h('<div class="duo"><div class="duo-path" id="duo-path"></div><aside class="duo-side stack"></aside></div>');
  root.appendChild(wrap);
  const side = wrap.querySelector('.duo-side');
  side.innerHTML = `<div class="duo-stats"><span title="Streak">&#128293; <b class="num">${Z.streak()}</b></span><span title="Edelsteine">&#128142; <b class="num">${EC.gems}</b></span><span title="Herzen">&#10084;&#65039; <b class="num">${hearts}</b></span></div>
    <div class="card stack"><div class="spread"><b>Tagesziel</b><select id="duo-goal" aria-label="Tagesziel">${[20, 50, 100, 150].map(n => `<option value="${n}" ${EC.goal === n ? 'selected' : ''}>${n} XP</option>`).join('')}</select></div><div class="goal-ring" style="--p:${goalPct}"><span class="num">${d}<small>/${EC.goal} XP</small></span></div></div>
    <div class="card stack"><b>Tagesquests</b>${q.map(x => `<div class="quest ${x.done ? 'done' : ''}"><span>${esc(x.text)}</span><div class="progress"><i style="width:${x.have / x.n * 100}%"></i></div><small class="note num">${x.have}/${x.n} · +${x.reward.coins} &#129689; +${x.reward.gems} &#128142;</small></div>`).join('')}</div>
    <a class="card stack link" href="#liga"><b>&#127942; ${lg.name}</b><span class="note">${Z.leaguePts()} Punkte diese Woche</span></a>
    ${hearts < 5 ? `<div class="card stack"><b>&#10084;&#65039; Herzen</b><span class="note">Nächstes Herz in ${Math.ceil(Z.nextHeartIn() / 60000)} Min.</span><button class="btn" type="button" id="duo-practice">Üben für ein Herz</button></div>` : ''}`;
  side.querySelector('#duo-goal').onchange = e => { EC.goal = +e.target.value; Z.save(); Z.route(); };
  const pr = side.querySelector('#duo-practice'); if (pr) pr.onclick = () => startSession({ id: 'practice', kind: 'puzzles', ref: 'm1:300-1000', practice: true });
  const path = wrap.querySelector('#duo-path');
  const mascot = Z.h(`<div class="mascot"><div class="mascot-bubble">${Z.streak() ? `Tag ${Z.streak()} in Folge! ` : ''}${d >= EC.goal ? 'Tagesziel geschafft. Stark!' : `Noch ${Math.max(0, EC.goal - d)} XP bis zum Tagesziel.`}</div><div class="mascot-fig">${Z.pieceHTML('N')}</div></div>`);
  path.appendChild(mascot);
  const curIdx = flat.findIndex(n => !S.path.done[n.id]);
  UNITS.forEach((u, ui) => {
    const done = u.nodes.filter((n, i) => S.path.done[nodeId(ui, i)]).length;
    path.appendChild(Z.h(`<div class="unit-banner" style="background:${u.color}"><div><b>${esc(u.title)}</b><small>${done} / ${u.nodes.length} Stationen</small></div></div>`));
    const col = Z.h('<div class="unit-nodes"></div>');
    u.nodes.forEach((n, i) => {
      const id = nodeId(ui, i), node = flat.find(x => x.id === id), isDone = !!S.path.done[id], open = unlocked(id), cur = flat[curIdx] && flat[curIdx].id === id;
      const off = Math.round(Math.sin(i * 0.9) * 70);
      col.appendChild(Z.h(`<div class="node-row" style="transform:translateX(${off}px)">${cur ? '<span class="node-start">START</span>' : ''}<button type="button" class="node ${isDone ? 'done' : open ? 'open' : 'locked'} ${node.kind}" style="--c:${u.color}" data-node="${id}" ${open ? '' : 'aria-disabled="true"'} title="${esc(nodeLabel(node))}">${isDone ? '&#10003;' : open ? nodeIcon(node) : '&#128274;'}</button><span class="node-label">${esc(nodeLabel(node))}</span></div>`));
    });
    path.appendChild(col);
  });
  path.onclick = e => { const b = e.target.closest('[data-node]'); if (b) openNode(flat.find(x => x.id === b.dataset.node)); };
  setTimeout(() => { const c = path.querySelector('.node.open:not(.done)'); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 80);
} });

function openNode(n) {
  if (!n) return;
  if (!unlocked(n.id)) return Z.toast('Schließe zuerst die vorherige Station ab.');
  const game = ['boss', 'drill', 'variant'].includes(n.kind);
  if (!game && Z.hearts() <= 0) return Z.toast('Keine Herzen mehr. Übe für ein Herz oder warte etwas.');
  if (game) {
    let g;
    if (n.kind === 'boss') { Z.say(`Boss-Kampf gegen ${Z.botById(n.ref).name}!`); g = Z.newGame({ kind: 'bot', opp: n.ref, tc: 'none', color: 'w' }); }
    else if (n.kind === 'variant') { const [v, bot] = n.ref.split(':'); Z.say(vName(v) + '!'); g = Z.newGame({ kind: 'bot', opp: bot, tc: 'none', color: 'w', variant: v }); }
    else { Z.say('Endspiel-Training!'); const d = Z.DRILLS.find(x => x.id === n.ref); g = Z.newGame({ kind: 'drill', opp: d.bot, drill: d, startFen: d.fen, tc: 'none' }); }
    S.path.pending = { node: n.id, kind: n.kind, ref: n.ref, gameId: g.id }; Z.save(); return;
  }
  startSession(n);
}
Z.openPathNode = id => { if (location.hash !== '#pfad') { session = null; } openNode(flat.find(x => x.id === id)); };
/* compact path card for the home page */
Z.pathHome = () => {
  const curIdx = Math.max(0, flat.findIndex(n => !S.path.done[n.id])), cur = flat[curIdx] || flat[flat.length - 1];
  const u = UNITS[cur.unit], doneU = u.nodes.filter((x, i) => S.path.done[nodeId(cur.unit, i)]).length;
  const total = flat.length, doneAll = flat.filter(n => S.path.done[n.id]).length;
  const next = flat.slice(Math.max(0, curIdx - 1), curIdx + 5);
  const d = EC.daily.day === Z.dayKey() ? EC.daily.xp : 0;
  const el = Z.h(`<div class="path-home" style="--c:${u.color}"><div class="ph-left"><div class="ph-unit"><small>ABSCHNITT ${cur.unit + 1} VON ${UNITS.length}</small><b>${esc(u.title.replace(/^Einheit \d+ · /, ''))}</b><div class="progress"><i style="width:${doneU / u.nodes.length * 100}%"></i></div><small>${doneU} / ${u.nodes.length} Stationen · insgesamt ${doneAll} / ${total}</small></div><div class="ph-mascot"><div class="mascot-fig">${Z.pieceHTML('N')}</div><div class="mascot-bubble">${d >= EC.goal ? 'Tagesziel geschafft! Noch eine Station?' : `Noch ${Math.max(0, EC.goal - d)} XP bis zum Tagesziel. Los geht's!`}</div></div><div class="ph-stats"><span>&#128293; <b class="num">${Z.streak()}</b></span><span>&#10084;&#65039; <b class="num">${Z.hearts()}</b></span><span>&#9889; <b class="num">${d}</b> XP</span></div></div><div class="ph-right"><div class="ph-nodes">${next.map((n, i) => { const done = !!S.path.done[n.id], open = unlocked(n.id), isCur = n.id === cur.id; return `<button type="button" class="node ${done ? 'done' : open ? 'open' : 'locked'} ${n.kind} ${isCur ? 'cur' : ''}" style="--c:${UNITS[n.unit].color};transform:translateY(${Math.round(Math.sin(i * 1.1) * 18)}px)" data-pn="${n.id}" title="${esc(nodeLabel(n))}">${done ? '&#10003;' : open ? nodeIcon(n) : '&#128274;'}</button>`; }).join('')}</div><div class="ph-next">Nächste Station: <b>${esc(nodeLabel(cur))}</b></div><div class="ph-btns"><button type="button" class="btn primary big" data-pgo="1">Weiter lernen</button><a class="btn big" href="#pfad">Ganzer Pfad</a></div></div></div>`);
  el.addEventListener('click', e => { const b = e.target.closest('[data-pn],[data-pgo]'); if (!b) return; Z.openPathNode(b.dataset.pn || cur.id); });
  return el;
};
function startSession(n) {
  const tasks = [];
  if (n.kind === 'opening') {
    const op = Z.OPENINGS.find(o => o[1] === n.ref);
    tasks.push({ type: 'line', op });
    const others = Z.OPENINGS.filter(o => o[1] !== op[1] && o[0][0] === op[0][0]).sort(() => Math.random() - .5).slice(0, 2).map(o => o[1]);
    let p = E.parseFEN(E.START); for (const s of op[2].split(' ')) p = E.play(p, E.fromSan(p, s));
    tasks.push({ type: 'choice', q: 'Wie heißt diese Eröffnung?', fen: E.toFEN(p), options: [op[1], ...others].sort(() => Math.random() - .5), answer: op[1] });
  } else if (n.kind === 'vision') {
    for (let i = 0; i < 5; i++) tasks.push({ type: 'square', sq: Math.random() * 64 | 0, flip: n.ref === 'b' });
  } else if (n.kind === 'master') {
    const g = masterOf(n.ref); let p = E.parseFEN(E.START); const pos = [], ucis = [];
    for (const s of g.moves.split(' ')) { const m = E.fromSan(p, s); pos.push(E.toFEN(p)); ucis.push(E.uci(m)); p = E.play(p, m); }
    const winnerWhite = g.result === '1-0', idx = ucis.map((u, i) => i).filter(i => (i % 2 === 0) === winnerWhite).slice(-3);
    idx.forEach((i, k) => tasks.push({ type: 'guess', fen: pos[i], move: ucis[i], who: winnerWhite ? g.white : g.black, last: k === idx.length - 1, game: g }));
  } else if (n.kind === 'lesson') {
    const L = Z.LESSONS.find(l => l.id === n.ref); let fen = null;
    L.steps.forEach((st, i) => { fen = st.fen || fen; tasks.push({ type: 'step', lesson: L, step: i, intro: i === 0 ? L.text : null }); });
  } else {
    const [theme, range] = n.ref.split(':'); const [lo, hi] = range.split('-').map(Number);
    const pool = Z.PUZZLES.filter(p => p.theme === theme && p.r >= lo && p.r <= hi).sort(() => Math.random() - .5).slice(0, 3);
    pool.forEach(p => tasks.push({ type: 'puzzle', pz: p }));
  }
  session = { node: n, tasks, i: 0, mistakes: 0, xp: 0, state: 'play' };
  Z.say(pick(PHRASES.start));
  if (location.hash !== '#pfad') Z.go('pfad'); else Z.route();
}

function renderSession(root) {
  const s = session, task = s.tasks[s.i];
  const el = Z.h(`<div class="duo-session"><div class="duo-top"><button class="btn tiny" type="button" id="ds-x" aria-label="Station abbrechen">&#10005;</button><div class="progress big"><i style="width:${s.i / s.tasks.length * 100}%"></i></div><span class="hearts">&#10084;&#65039; <b class="num">${Z.hearts()}</b></span></div><div class="duo-body"><div class="duo-prompt" id="ds-prompt"></div><div class="duo-board" id="ds-board"></div></div><div class="duo-foot" id="ds-foot"></div></div>`);
  root.appendChild(el);
  $('#ds-x', el).onclick = () => { session = null; Z.route(); };
  const foot = $('#ds-foot', el), prompt = $('#ds-prompt', el);
  if (!task) return finish(el);
  const feedback = (ok, msg) => {
    foot.className = 'duo-foot ' + (ok ? 'ok' : 'bad');
    foot.innerHTML = `<div><b>${esc(ok ? pick(PHRASES.right) : pick(PHRASES.wrong))}</b>${msg ? `<span>${msg}</span>` : ''}</div>${ok ? '<button class="btn primary big" type="button" id="ds-next">Weiter</button>' : ''}`;
    Z.say(foot.querySelector('b').textContent);
    if (ok) foot.querySelector('#ds-next').onclick = () => { s.i++; Z.route(); };
  };
  const wrong = () => { s.mistakes++; if (!s.node.practice) Z.loseHeart(); el.querySelector('.hearts b').textContent = Z.hearts(); Z.ding(false); if (Z.hearts() <= 0 && !s.node.practice) { foot.className = 'duo-foot bad'; foot.innerHTML = '<div><b>Keine Herzen mehr</b><span>Übe für ein Herz oder warte etwas.</span></div><button class="btn big" type="button" id="ds-out">Zurück zum Pfad</button>'; foot.querySelector('#ds-out').onclick = () => { session = null; Z.route(); }; return true; } return false; };
  foot.className = 'duo-foot'; foot.innerHTML = '<span class="note">Ziehe eine Figur auf dem Brett.</span>';
  if (task.type === 'line') {
    const seq = task.op[2].split(' ');
    prompt.innerHTML = `<p class="note">${esc(task.op[0])}</p><h2>Spiele die Eröffnung: ${esc(task.op[1])}</h2><p class="note">Du ziehst mit Weiß, Schwarz antwortet automatisch. Züge: ${seq.length}</p>`;
    const B = Z.makeBoard($('#ds-board', el)); let pos = E.parseFEN(E.START), k = 0, done = false; B.set(pos);
    const autoBlack = () => { if (k < seq.length && pos.turn === 'b') { setTimeout(() => { const m = E.fromSan(pos, seq[k]); pos = E.play(pos, m); k++; Z.clack(!!m.cap); B.set(pos, [m.from, m.to]); if (k >= seq.length) { done = true; Z.ding(true); s.xp += 10; feedback(true, 'Die Zugfolge sitzt.'); } }, 450); } };
    B.interactive = () => !done && pos.turn === 'w';
    B.onMove = u => {
      const want = E.fromSan(pos, seq[k]);
      if (u !== E.uci(want)) { B.arrows = [{ from: want.from, to: want.to }]; B.set(pos); if (!wrong()) { foot.className = 'duo-foot bad'; foot.innerHTML = `<div><b>Nicht ganz</b><span>In dieser Eröffnung kommt ${Z.fig(seq[k])}. Der Pfeil zeigt es.</span></div>`; } return; }
      B.arrows = []; pos = E.play(pos, want); k++; Z.clack(!!want.cap); B.set(pos, [want.from, want.to]); foot.className = 'duo-foot'; foot.innerHTML = '<span class="note">Gut! Weiter …</span>';
      if (k >= seq.length) { done = true; Z.ding(true); s.xp += 10; feedback(true, 'Die Zugfolge sitzt.'); } else autoBlack();
    };
    return;
  }
  if (task.type === 'choice') {
    prompt.innerHTML = `<h2>${esc(task.q)}</h2><div class="choices">${task.options.map((o, i) => `<button type="button" class="choice" data-c="${i}">${esc(o)}</button>`).join('')}</div>`;
    $('#ds-board', el).appendChild(Z.miniBoard(task.fen));
    let sel = -1; foot.innerHTML = '<button class="btn big" type="button" id="ds-check" disabled>Überprüfen</button>';
    prompt.querySelectorAll('.choice').forEach(b => b.onclick = () => { sel = +b.dataset.c; prompt.querySelectorAll('.choice').forEach(x => x.classList.toggle('on', x === b)); $('#ds-check', el).disabled = false; });
    $('#ds-check', el).onclick = () => { const ok = task.options[sel] === task.answer; prompt.querySelectorAll('.choice').forEach((x, i) => { x.disabled = true; if (task.options[i] === task.answer) x.classList.add('right'); else if (i === sel) x.classList.add('wrongc'); }); if (ok) { s.xp += 5; Z.ding(true); feedback(true, ''); } else { if (!wrong()) { feedback(false, 'Richtig wäre: ' + esc(task.answer)); foot.innerHTML += '<button class="btn primary big" type="button" id="ds-next2">Weiter</button>'; foot.querySelector('#ds-next2').onclick = () => { s.i++; Z.route(); }; } } };
    return;
  }
  if (task.type === 'square') {
    prompt.innerHTML = `<p class="note">Brett-Vision · ohne Koordinaten</p><h2>Tippe auf <span class="sq-target">${E.sqName(task.sq)}</span></h2>`;
    const B = Z.makeBoard($('#ds-board', el), { coords: false }); B.flip = task.flip; B.set(E.parseFEN('8/8/8/8/8/8/8/8 w - - 0 1')); let done = false;
    foot.innerHTML = '<span class="note">Tippe das Feld an.</span>';
    B.onSquare = q => { if (done) return; if (q === task.sq) { done = true; B.marks = { [q]: 'ok' }; B.render(); Z.ding(true); s.xp += 4; feedback(true, ''); } else { B.marks = { [q]: 'bad' }; B.render(); setTimeout(() => { B.marks = {}; B.render(); }, 400); if (!wrong()) feedback(false, 'Das war ' + E.sqName(q) + '.'); } };
    return;
  }
  if (task.type === 'guess') {
    prompt.innerHTML = `<p class="note">${esc(task.game.name)} · ${esc(task.game.event)}${task.game.year ? ' ' + task.game.year : ''}</p><h2>Was spielte ${esc(task.who)} hier?</h2>`;
    const B = Z.makeBoard($('#ds-board', el)); let pos = E.parseFEN(task.fen), done = false; B.flip = pos.turn === 'b'; B.set(pos);
    B.interactive = () => !done;
    B.onMove = u => {
      const m = E.fromUci(pos, u), after = E.play(pos, m); const ok = u === task.move || (task.last && E.status(after) === 'checkmate');
      B.set(after, [m.from, m.to]); Z.clack(!!m.cap);
      if (ok) { done = true; Z.ding(true); s.xp += 10; feedback(true, task.last ? 'Und damit war die Partie entschieden!' : ''); }
      else { if (!wrong()) { const w = E.fromUci(pos, task.move); feedback(false, 'Probier einen anderen Zug.'); setTimeout(() => { if (!done) { B.set(pos); B.arrows = s.mistakes >= 2 ? [{ from: w.from, to: w.to }] : []; B.render(); foot.className = 'duo-foot'; foot.innerHTML = '<span class="note">Noch ein Versuch.</span>'; } }, 900); } }
    };
    return;
  }
  if (task.type === 'step') {
    const L = task.lesson, st = L.steps[task.step];
    let fen = st.fen; if (!fen) { for (let k = task.step - 1; k >= 0; k--) if (L.steps[k].fen) { let p = E.parseFEN(L.steps[k].fen); for (let j = k; j < task.step; j++) { const sj = L.steps[j]; p = E.play(p, E.fromUci(p, sj.sol[0])); if (sj.reply) p = E.play(p, E.fromUci(p, sj.reply)); } fen = E.toFEN(p); break; } }
    prompt.innerHTML = `${task.intro ? `<p class="note">${esc(task.intro)}</p>` : ''}<h2>${esc(st.text)}</h2>`;
    const B = Z.makeBoard($('#ds-board', el)); let pos = E.parseFEN(fen), solved = false; B.flip = pos.turn === 'b'; B.set(pos);
    B.interactive = () => !solved;
    B.onMove = u => {
      const m = E.fromUci(pos, u), after = E.play(pos, m); Z.clack(!!m.cap);
      const ok = st.mate ? E.status(after) === 'checkmate' : st.sol.includes(u);
      B.set(after, Z.lastOf(u));
      if (!ok) { if (!wrong()) { feedback(false, ''); setTimeout(() => { if (!solved) { B.set(pos); foot.className = 'duo-foot'; foot.innerHTML = '<span class="note">Noch ein Versuch.</span>'; } }, 900); } return; }
      solved = true; Z.ding(true); s.xp += 10; feedback(true, '');
    };
  } else {
    prompt.innerHTML = `<h2>${task.pz.mate ? `Matt in ${task.pz.mate}` : 'Gewinne Material'}</h2><p class="note">${E.parseFEN(task.pz.fen).turn === 'w' ? 'Weiß' : 'Schwarz'} am Zug · Schwierigkeit ${task.pz.r}</p>`;
    const pl = Z.puzzlePlayer($('#ds-board', el), { onWrong: () => { if (!wrong()) feedback(false, 'Probier einen anderen Zug.'); }, onRight: () => { foot.className = 'duo-foot'; foot.innerHTML = '<span class="note">Gut! Weiter …</span>'; }, onSolved: () => { s.xp += 10; Z.emit('puzzle'); feedback(true, ''); } });
    pl.load(task.pz);
  }
}
function finish(el) {
  const s = session; session = null;
  if (s.node.practice) { if (S.eco.hearts < 5) { S.eco.hearts++; Z.save(); } Z.earn('node', { xp: 10, coins: 5 }); }
  else { S.path.done[s.node.id] = Date.now(); if (s.node.kind === 'lesson') { S.lessons[s.node.ref] = true; Z.emit('lesson'); } Z.earn('node', { xp: 20 + s.xp, coins: s.mistakes ? 10 : 20 }); }
  Z.markActive(); Z.save(); Z.confetti && Z.confetti(); Z.say(pick(PHRASES.done));
  el.querySelector('.duo-body').innerHTML = `<div class="duo-done"><div class="mascot-fig big">${Z.pieceHTML('N')}</div><h1>${s.node.practice ? 'Herz verdient!' : 'Station geschafft!'}</h1><div class="duo-cards"><div><span class="eyebrow">XP</span><b class="num">+${20 + s.xp}</b></div><div><span class="eyebrow">Fehler</span><b class="num">${s.mistakes}</b></div><div><span class="eyebrow">Streak</span><b class="num">&#128293; ${Z.streak()}</b></div></div></div>`;
  const foot = el.querySelector('#ds-foot'); foot.className = 'duo-foot ok'; foot.innerHTML = '<div><b>Weiter so!</b></div><button class="btn primary big" type="button" id="ds-back">Weiter</button>';
  foot.querySelector('#ds-back').onclick = () => Z.route();
}
})(window.Z = window.Z || {});
