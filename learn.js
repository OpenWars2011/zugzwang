/* Zugzwang – learn & train: lessons, articles, glossary, rules, analysis, explorer, database, collections, tools */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S;

/* ---------- lessons ---------- */
let lessonOpen = null;
Z.nextLesson = () => Z.LESSONS.find(l => !S.lessons[l.id]) || Z.LESSONS[0];
Z.view('lektionen', { title: 'Lektionen & Kurse', group: 'lernen', icon: '&#127891;', color: '#2b5c8a', desc: `${Z.COURSES.length} Kurse mit ${Z.LESSONS.length} interaktiven Lektionen.`, render(root) {
  if (lessonOpen) return renderLesson(root, lessonOpen);
  const wrapL = Z.h('<div class="stack"></div>'); root.appendChild(wrapL); root = wrapL;
  root.appendChild(Z.h(`<div class="view-head"><h1>Lektionen</h1><span class="note">${Object.keys(S.lessons).length} von ${Z.LESSONS.length} abgeschlossen</span></div>`));
  for (const c of Z.COURSES) {
    const ls = Z.LESSONS.filter(l => l.course === c.id), done = ls.filter(l => S.lessons[l.id]).length;
    const card = Z.h(`<div class="card stack"><div class="spread"><div><div class="eyebrow">Kurs</div><h2>${esc(c.title)}</h2><p class="note">${esc(c.desc)}</p></div><span class="note num">${done} / ${ls.length}</span></div><div class="progress"><i style="width:${done / ls.length * 100}%"></i></div><div class="lesson-list">${ls.map(l => `<button type="button" class="lesson ${S.lessons[l.id] ? 'done' : ''}" data-l="${l.id}"><span class="lesson-dot">${S.lessons[l.id] ? '&#10003;' : ''}</span>${esc(l.title)}</button>`).join('')}</div></div>`);
    root.appendChild(card);
  }
  root.onclick = e => { const b = e.target.closest('[data-l]'); if (b) { lessonOpen = b.dataset.l; Z.route(); } };
}, leave() { } });
function renderLesson(root, id) {
  const L = Z.LESSONS.find(l => l.id === id); let step = 0, pos = null;
  const el = Z.h(`<div class="play"><div class="boardcol"><div id="l-board"></div></div><div class="side"><div class="card"><button class="btn tiny" id="l-back" type="button">&lsaquo; Alle Lektionen</button><div class="eyebrow">${esc(Z.COURSES.find(c => c.id === L.course).title)}</div><h2>${esc(L.title)}</h2><p>${esc(L.text)}</p><div class="fb" id="l-task"></div><div class="actions"><button class="btn" id="l-hint" type="button">Zeig es mir</button><button class="btn primary" id="l-next" type="button" disabled>Weiter</button></div><div class="progress"><i id="l-prog"></i></div></div></div></div>`);
  root.appendChild(el);
  const B = Z.makeBoard($('#l-board', el));
  let solved = false;
  B.interactive = () => !solved;
  const accept = (st, u, after) => st.mate ? E.status(after) === 'checkmate' : st.sol.includes(u);
  B.onMove = u => {
    const st = L.steps[step], m = E.fromUci(pos, u), after = E.play(pos, m);
    Z.clack(!!m.cap);
    if (!accept(st, u, after)) { B.set(after, Z.lastOf(u)); Z.ding(false); task('Das war es noch nicht. Lies die Aufgabe nochmal.', 'bad'); setTimeout(() => B.set(pos), 650); return; }
    pos = after; B.hint = -1; B.arrows = []; B.set(pos, Z.lastOf(u)); Z.ding(true);
    if (st.reply) { setTimeout(() => { const r = E.fromUci(pos, st.reply); pos = E.play(pos, r); B.set(pos, Z.lastOf(st.reply)); }, 400); }
    solved = true; task('Richtig!', 'ok'); $('#l-next', el).disabled = false;
    if (step === L.steps.length - 1) { S.lessons[L.id] = true; Z.markActive(); Z.save(); Z.emit('lesson'); $('#l-next', el).textContent = 'Lektion abgeschlossen'; }
  };
  const task = (t, c) => { const f = $('#l-task', el); f.className = 'fb ' + (c || ''); f.textContent = t; };
  function load() {
    const st = L.steps[step]; if (st.fen) pos = E.parseFEN(st.fen);
    solved = false; B.flip = pos.turn === 'b'; B.hint = -1; B.arrows = []; B.set(pos);
    task(`Aufgabe ${step + 1} von ${L.steps.length}: ${st.text}`);
    $('#l-next', el).disabled = true; $('#l-next', el).textContent = 'Weiter';
    $('#l-prog', el).style.width = (step / L.steps.length * 100) + '%';
  }
  $('#l-back', el).onclick = () => { lessonOpen = null; Z.route(); };
  $('#l-hint', el).onclick = () => { const st = L.steps[step]; let mv = st.sol && st.sol[0]; if (st.mate) { const m = E.legalMoves(pos).find(m => E.status(E.play(pos, m)) === 'checkmate'); mv = m && E.uci(m); } if (mv) { B.arrows = [{ from: E.sqIdx(mv.slice(0, 2)), to: E.sqIdx(mv.slice(2, 4)) }]; B.render(); } };
  $('#l-next', el).onclick = () => {
    if (step < L.steps.length - 1) { step++; load(); return; }
    const idx = Z.LESSONS.indexOf(L); const nxt = Z.LESSONS[idx + 1];
    lessonOpen = nxt ? nxt.id : null; Z.route();
  };
  load();
}
Z.openLesson = id => { lessonOpen = id; Z.go('lektionen'); };

/* ---------- articles, glossary, rules ---------- */
let articleOpen = null;
Z.view('artikel', { title: 'Artikel', group: 'lernen', icon: '&#128240;', color: '#5a4a3a', desc: 'Kurze Texte zu Eröffnung, Taktik und Endspiel.', render(root) {
  if (articleOpen) {
    const a = Z.ARTICLES.find(x => x.id === articleOpen);
    const el = Z.h(`<article class="card prose"><button class="btn tiny" type="button" id="a-back">&lsaquo; Alle Artikel</button><h1>${esc(a.title)}</h1><p class="lead">${esc(a.lead)}</p>${a.body.map(p => `<p>${esc(p)}</p>`).join('')}</article>`);
    root.appendChild(el); $('#a-back', el).onclick = () => { articleOpen = null; Z.route(); }; return;
  }
  root.appendChild(Z.h('<div class="view-head"><h1>Artikel</h1></div>'));
  const grid = Z.h('<div class="cards2"></div>');
  for (const a of Z.ARTICLES) grid.appendChild(Z.h(`<button type="button" class="card article-card" data-a="${a.id}"><strong class="tile-title">${esc(a.title)}</strong><span class="note">${esc(a.lead)}</span></button>`));
  grid.onclick = e => { const b = e.target.closest('[data-a]'); if (b) { articleOpen = b.dataset.a; Z.route(); } };
  root.appendChild(grid);
} });
Z.view('begriffe', { title: 'Schachbegriffe', group: 'lernen', icon: 'A–Z', color: '#4d5560', desc: 'Die wichtigsten Fachbegriffe kurz erklärt.', render(root) {
  root.appendChild(Z.h(`<div class="view-head"><h1>Schachbegriffe</h1><input class="search" id="g-q" placeholder="Begriff suchen" aria-label="Begriff suchen" autocomplete="off"></div>`));
  const list = Z.h('<div class="card glossary"></div>'); root.appendChild(list);
  const draw = q => { const f = Z.GLOSSARY.filter(([t, d]) => !q || (t + ' ' + d).toLowerCase().includes(q.toLowerCase())); list.innerHTML = f.length ? f.map(([t, d]) => `<div class="gl"><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('') : '<div class="empty">Kein Begriff gefunden.</div>'; };
  $('#g-q', root).oninput = e => draw(e.target.value); draw('');
} });
Z.view('regeln', { title: 'Regeln', group: 'lernen', icon: '&#9878;', color: '#3d6b4f', desc: 'Alle Schachregeln auf einer Seite.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Schachregeln</h1><a class="btn" href="#lektionen">Interaktiv lernen</a></div>'));
  for (const r of Z.RULES) {
    const c = Z.h(`<div class="card rule"><div class="rule-txt"><h2>${esc(r.h)}</h2><p>${esc(r.p)}</p></div></div>`);
    if (r.fen) { const w = Z.h('<div class="rule-board"></div>'); w.appendChild(Z.miniBoard(r.fen)); c.appendChild(w); }
    root.appendChild(c);
  }
} });

/* ---------- analysis board ---------- */
let A = null;
Z.openAnalysis = (o) => { if (o.review && o.moves && o.moves.length && Z.openGameReview) return Z.openGameReview(o); A = { startFen: o.startFen || E.START, moves: (o.moves || []).slice(), idx: (o.review ? 0 : (o.moves || []).length), variant: o.variant || 'standard', title: o.title || 'Analysebrett', gameId: o.gameId, review: null, flip: false, autoReview: !!o.review }; Z.go('analyse'); };
Z.view('analyse', { title: 'Analyse', group: 'trainieren', icon: '&#128300;', color: '#2f4f73', desc: 'Freies Brett mit Engine, Bewertung und Partie-Review.', render(root) {
  if (!A) A = { startFen: E.START, moves: [], idx: 0, variant: 'standard', title: 'Analysebrett', review: null, flip: false };
  const el = Z.h(`<div class="play"><div class="boardcol"><div class="board-eval"><div class="evalbar"><i id="a-evfill"></i><span id="a-evtxt">0.0</span></div><div class="boardbox"><div id="a-board"></div></div></div><div class="graph" id="a-graph"></div></div><div class="side"><div class="card" id="a-side"></div></div></div>`);
  root.appendChild(el);
  const B = Z.makeBoard($('#a-board', el));
  B.flip = A.flip;
  B.interactive = () => true;
  const fens = () => { const out = [A.startFen]; let p = E.parseFEN(A.startFen, A.variant); for (const u of A.moves) { const m = E.fromUci(p, u); if (!m) break; p = E.play(p, m); out.push(E.toFEN(p)); } return out; };
  let F = fens(), evalReq = 0, engineOn = true, info = { score: 0, best: null, line: [] };
  B.onMove = u => {
    if (A.idx < A.moves.length && A.moves[A.idx] === u) { A.idx++; }
    else { A.moves = A.moves.slice(0, A.idx); A.moves.push(u); A.idx++; A.review = null; }
    const p = E.parseFEN(F[A.idx - 1] || A.startFen); const m = E.fromUci(p, u); Z.clack(m && !!m.cap);
    F = fens(); draw();
  };
  function sanList() { const out = []; let p = E.parseFEN(A.startFen, A.variant); for (const u of A.moves) { const m = E.fromUci(p, u); if (!m) break; out.push(E.san(p, m)); p = E.play(p, m); } return out; }
  const CLS = { bester: ['Bester Zug', '#5fbf7f'], exzellent: ['Exzellent', '#7cc490'], gut: ['Gut', '#a2adbb'], ungenau: ['Ungenau', '#e6c24a'], fehler: ['Fehler', '#e8954a'], patzer: ['Patzer', '#e46a58'] };
  function draw() {
    const pos = E.parseFEN(F[A.idx], A.variant);
    const last = A.idx > 0 ? Z.lastOf(A.moves[A.idx - 1]) : null;
    B.arrows = []; B.set(pos, last);
    const sans = sanList();
    let rows = '';
    const startFull = E.parseFEN(A.startFen).full, startBlack = E.parseFEN(A.startFen).turn === 'b';
    const list = startBlack ? [null].concat(sans) : sans;
    for (let i = 0; i < list.length; i += 2) {
      const cell = (s, ply) => { if (!s) return '<span></span>'; const rv = A.review && A.review.plies[ply - 1]; const mark = rv ? `<i class="cls" style="background:${CLS[rv.cls][1]}" title="${CLS[rv.cls][0]}"></i>` : ''; return `<button type="button" data-ply="${ply}" class="${A.idx === ply ? 'cur' : ''}">${mark}${Z.fig(s)}</button>`; };
      const off = startBlack ? 0 : 1;
      rows += `<div class="row"><span class="n">${startFull + i / 2}.</span>${cell(list[i], i + off)}${cell(list[i + 1], i + 1 + off)}</div>`;
    }
    const rv = A.review && A.idx > 0 ? A.review.plies[A.idx - 1] : null;
    const rvBox = rv ? `<div class="fb" style="border-left:4px solid ${CLS[rv.cls][1]}"><b>${CLS[rv.cls][0]}</b>${rv.cls !== 'bester' ? ` · Besser war <b>${Z.fig(rv.bestSan)}</b>` : ''}</div>` : '';
    const acc = A.review ? `<div class="accrow"><div><span class="eyebrow">Weiß</span><b class="num">${A.review.accuracy.w ?? '–'}</b></div><div><span class="eyebrow">Schwarz</span><b class="num">${A.review.accuracy.b ?? '–'}</b></div></div>${summary()}` : '';
    const cols = S.collections.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
    const op = Z.openingOf(A.moves.slice(0, A.idx), A.startFen);
    $('#a-side', el).innerHTML = `<div class="spread"><div><div class="eyebrow">${op ? esc(op[0] + ' · ' + op[1]) : 'Analyse'}</div><h2>${esc(A.title)}</h2></div><label class="switch"><input type="checkbox" id="a-eng" ${engineOn ? 'checked' : ''}> Engine</label></div>
      <div class="engine-line" id="a-line">${engineOn ? 'Rechnet …' : 'Engine aus'}</div>
      ${rvBox}${acc}
      <div class="moves">${rows || '<div class="note" style="padding:12px">Ziehe Figuren für beide Seiten.</div>'}</div>
      <div class="navbtns"><button class="btn" data-nav="first" type="button" aria-label="Anfang">&laquo;</button><button class="btn" data-nav="prev" type="button" aria-label="Zurück">&lsaquo;</button><button class="btn" data-nav="next" type="button" aria-label="Vor">&rsaquo;</button><button class="btn" data-nav="last" type="button" aria-label="Ende">&raquo;</button></div>
      <div class="actions"><button class="btn ${A.review ? '' : 'primary'}" data-act="review" type="button">${A.review ? 'Review fertig' : 'Partie-Review'}</button><button class="btn" data-act="flip" type="button">Brett drehen</button></div>
      <div class="actions"><button class="btn" data-act="play" type="button">Gegen Bot weiterspielen</button><button class="btn" data-act="reset" type="button">Neues Brett</button></div>
      <details class="more"><summary>FEN, PGN und Sammlungen</summary>
        <label class="eyebrow" for="a-fen">FEN</label><input class="search" id="a-fen" value="${esc(F[A.idx])}" autocomplete="off">
        <div class="actions"><button class="btn" data-act="loadfen" type="button">FEN laden</button><button class="btn" data-act="copyfen" type="button">FEN kopieren</button></div>
        <label class="eyebrow" for="a-pgn">PGN einfügen</label><textarea id="a-pgn" rows="3" placeholder="1. e4 e5 2. Nf3 …"></textarea>
        <div class="actions"><button class="btn" data-act="loadpgn" type="button">PGN laden</button><button class="btn" data-act="copypgn" type="button">PGN kopieren</button></div>
        <button class="btn" data-act="dlpgn" type="button" id="a-dl" hidden>PGN herunterladen</button>
        <label class="eyebrow" for="a-col">Speichern in Sammlung</label><div class="actions"><select id="a-col">${cols}</select><button class="btn" data-act="save" type="button">Speichern</button></div>
      </details>`;
    const cur = $('#a-side .moves .cur', el), mv = $('#a-side .moves', el); if (cur && mv) mv.scrollTop = cur.offsetTop - mv.clientHeight / 2;
    if (window.claude && window.claude.use) window.claude.use('downloads').then(d => { const b = $('#a-dl', el); if (b && d) b.hidden = false; }).catch(() => { });
    graph(); evaluate();
  }
  function summary() {
    const cnt = { w: {}, b: {} }; const startBlack = E.parseFEN(A.startFen).turn === 'b';
    A.review.plies.forEach((p, i) => { const c = (i % 2 === 0) !== startBlack ? 'w' : 'b'; cnt[c][p.cls] = (cnt[c][p.cls] || 0) + 1; });
    return `<div class="table-wrap"><table class="cls-table"><thead><tr><th></th><th>Weiß</th><th>Schwarz</th></tr></thead><tbody>${Object.keys(CLS).map(k => `<tr><td><i class="cls" style="background:${CLS[k][1]}"></i>${CLS[k][0]}</td><td class="num">${cnt.w[k] || 0}</td><td class="num">${cnt.b[k] || 0}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function graph() {
    const g = $('#a-graph', el);
    if (!A.review) { g.innerHTML = ''; return; }
    const vals = [0].concat(A.review.plies.map(p => Math.max(-800, Math.min(800, p.evalAfter))));
    const W = 600, H = 70, x = i => i / Math.max(1, vals.length - 1) * W, y = v => H / 2 - v / 800 * (H / 2);
    const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    g.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Bewertungsverlauf"><rect width="${W}" height="${H}" fill="#2a2f37"/><polygon points="0,${H} ${pts} ${W},${H}" fill="#e9edf2"/><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#8f9bab" stroke-dasharray="4 4"/><line x1="${x(A.idx)}" x2="${x(A.idx)}" y1="0" y2="${H}" stroke="#d6a23e" stroke-width="2"/></svg>`;
    g.onclick = e => { const r = g.getBoundingClientRect(); A.idx = Math.round((e.clientX - r.left) / r.width * (vals.length - 1)); draw(); };
  }
  function setBar(cp, mate) {
    const pctW = mate ? (mate > 0 ? 100 : 0) : E.winPct(cp);
    $('#a-evfill', el).style.height = pctW + '%';
    $('#a-evtxt', el).textContent = Z.fmtEval(cp, mate);
  }
  function evaluate() {
    const id = ++evalReq; const fen = F[A.idx]; const pos = E.parseFEN(fen, A.variant);
    if (E.status(pos) !== 'ongoing') { const st = E.status(pos); $('#a-evfill', el).style.height = st === 'checkmate' ? (pos.turn === 'w' ? '0%' : '100%') : '50%'; $('#a-evtxt', el).textContent = st === 'checkmate' ? '#' : '½'; $('#a-line', el).textContent = st === 'checkmate' ? 'Schachmatt' : 'Partie zu Ende'; return; }
    if (!engineOn) { $('#a-line', el).textContent = 'Engine aus'; return; }
    if (A.variant === 'standard' && S.useSF !== false && Z.sfAvailable()) {
      $('#a-line', el).textContent = Z.SF.name + ' rechnet …';
      Z.sfStop('live');
      Z.sf(fen, { movetime: 1500, multipv: 3, lane: 'live' }).then(r => {
        if (id !== evalReq || !r || !r.best) return;
        const sgn = pos.turn === 'w' ? 1 : -1, top = r.lines[0];
        setBar(top.score * sgn, top.mate ? top.mate * sgn : 0);
        B.arrows = r.lines.slice(0, 2).map((l, i) => ({ from: E.sqIdx(l.move.slice(0, 2)), to: E.sqIdx(l.move.slice(2, 4)), color: i ? 'rgba(95,140,220,.45)' : 'rgba(95,140,220,.85)' })); B.render();
        const toSan = pv => { let p = E.parseFEN(fen); const out = []; for (const u of pv.slice(0, 8)) { const m = E.fromUci(p, u); if (!m) break; out.push(E.san(p, m)); p = E.play(p, m); } return out; };
        $('#a-line', el).innerHTML = '<div class="note">' + esc(Z.SF.name) + ' · Tiefe ' + r.depth + '</div>' + r.lines.map(l => '<div class="pvline"><b class="num ev ' + ((l.score * sgn) >= 0 ? 'evw' : 'evb') + '">' + Z.fmtEval(l.score * sgn, l.mate ? l.mate * sgn : 0) + '</b><span>' + toSan(l.pv).map(x => Z.fig(x)).join(' ') + '</span></div>').join('');
      });
      return;
    }
    Z.engine('analysis', { fn: 'search', fen, opts: { depth: 64, time: 1500, variant: A.variant } }).then(r => {
      if (id !== evalReq || !r) return;
      setBar(r.score, r.mate);
      B.arrows = [{ from: E.sqIdx(r.move.slice(0, 2)), to: E.sqIdx(r.move.slice(2, 4)), color: 'rgba(95,140,220,.8)' }]; B.render();
      const m = E.fromUci(pos, r.move);
      $('#a-line', el).innerHTML = `<b class="num">${Z.fmtEval(r.score, r.mate)}</b> · Tiefe ${r.depth} · Bester Zug <b>${Z.fig(E.san(pos, m))}</b>`;
      Z.engine('analysis', { fn: 'line', fen, opts: { n: 5, depth: 4, time: 250, variant: A.variant } }).then(line => {
        if (id !== evalReq || !line) return;
        $('#a-line', el).innerHTML = `<b class="num">${Z.fmtEval(r.score, r.mate)}</b> · Tiefe ${r.depth}<div class="pv">${line.map(s => Z.fig(s)).join(' ')}</div>`;
      });
    });
  }
  async function runReview() {
    const side = $('#a-side', el); const btn = side.querySelector('[data-act="review"]'); if (btn) { btn.disabled = true; btn.textContent = 'Analysiere …'; }
    const r = await Z.engine('analysis', { fn: 'analyze', fen: A.startFen, moves: A.moves, opts: { depth: 3, variant: A.variant } });
    if (!r) return;
    A.review = r;
    if (A.gameId) { const g = S.games.find(x => x.id === A.gameId); if (g) { g.acc = r.accuracy; Z.save(); } }
    draw();
  }
  el.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.ply) { A.idx = +t.dataset.ply; return draw(); }
    if (t.dataset.nav) { const n = A.moves.length; A.idx = Math.max(0, Math.min(n, { first: 0, prev: A.idx - 1, next: A.idx + 1, last: n }[t.dataset.nav])); return draw(); }
    const a = t.dataset.act;
    if (a === 'flip') { A.flip = B.flip = !B.flip; B.render(); }
    else if (a === 'review') { if (!A.moves.length) { $('#a-line', el).textContent = 'Spiele erst ein paar Züge.'; return; } Z.openGameReview({ startFen: A.startFen, moves: A.moves, variant: A.variant, title: A.title, gameId: A.gameId }); }
    else if (a === 'reset') { A = { startFen: E.START, moves: [], idx: 0, variant: 'standard', title: 'Analysebrett', review: null, flip: false }; F = fens(); draw(); }
    else if (a === 'play') Z.newGame({ kind: 'bot', opp: 'sina', tc: 'none', color: E.parseFEN(F[A.idx]).turn, startFen: F[A.idx] });
    else if (a === 'loadfen') { const v = $('#a-fen', el).value.trim(); try { const p = E.parseFEN(v); if (p.kings.w < 0 || p.kings.b < 0) throw 0; A = { startFen: E.toFEN(p), moves: [], idx: 0, variant: 'standard', title: 'Eigene Stellung', review: null, flip: p.turn === 'b' }; B.flip = A.flip; F = fens(); draw(); } catch (_) { $('#a-line', el).textContent = 'Diese FEN ist ungültig. Prüfe die Schreibweise.'; } }
    else if (a === 'copyfen') Z.copyText(F[A.idx], t);
    else if (a === 'loadpgn') { const mv = Z.parsePgnMoves($('#a-pgn', el).value, E.START); if (!mv.length) { $('#a-line', el).textContent = 'Keine Züge erkannt. Erwartet wird Notation wie 1. e4 e5 2. Nf3.'; return; } A = { startFen: E.START, moves: mv, idx: mv.length, variant: 'standard', title: 'Importierte Partie', review: null, flip: false }; F = fens(); draw(); }
    else if (a === 'copypgn') Z.copyText(Z.movesToPgn(A.moves, A.startFen), t);
    else if (a === 'dlpgn') window.claude.use('downloads').then(d => d && d.save({ filename: 'zugzwang-partie.pgn', data: Z.movesToPgn(A.moves, A.startFen) })).catch(() => { });
    else if (a === 'save') { const c = S.collections.find(x => x.id === $('#a-col', el).value); if (c) { c.items.unshift({ id: Date.now(), title: A.title + ' · ' + Z.fmtDate(Date.now()), startFen: A.startFen, moves: A.moves.slice(), variant: A.variant }); Z.save(); t.textContent = 'Gespeichert'; } }
  });
  el.addEventListener('change', e => { if (e.target.id === 'a-eng') { engineOn = e.target.checked; if (!engineOn) { B.arrows = []; B.render(); } evaluate(); } });
  draw();
  if (A.autoReview) { A.autoReview = false; runReview(); }
}, leave() { } });

/* ---------- opening explorer ---------- */
Z.view('explorer', { title: 'Eröffnungs-Explorer', group: 'trainieren', icon: '&#129517;', color: '#6b6b6b', desc: `${Z.OPENINGS.length} benannte Eröffnungen Zug für Zug erkunden.`, render(root) {
  let line = Z.explorerLine || []; Z.explorerLine = null;
  const el = Z.h(`<div class="play"><div class="boardcol"><div id="x-board"></div></div><div class="side"><div class="card" id="x-side"></div></div></div>`);
  root.appendChild(el);
  const B = Z.makeBoard($('#x-board', el)); B.interactive = () => true;
  const tree = Z.OPENINGS.map(([eco, name, s]) => ({ eco, name, seq: s.split(' ') }));
  const posOf = l => { let p = E.parseFEN(E.START); for (const s of l) p = E.play(p, E.fromSan(p, s)); return p; };
  B.onMove = u => { const p = posOf(line); const m = E.fromUci(p, u); line.push(E.san(p, m).replace(/[+#]/g, '')); Z.clack(!!m.cap); draw(); };
  function draw() {
    const p = posOf(line); B.set(p);
    const match = tree.filter(o => line.every((s, i) => o.seq[i] === s));
    const exact = tree.filter(o => o.seq.length === line.length && match.includes(o)).pop() || tree.filter(o => o.seq.length <= line.length && o.seq.every((s, i) => s === line[i])).sort((a, b) => b.seq.length - a.seq.length)[0];
    const nexts = {}; for (const o of match) if (o.seq.length > line.length) { const n = o.seq[line.length]; (nexts[n] = nexts[n] || []).push(o); }
    const rows = Object.entries(nexts).sort((a, b) => b[1].length - a[1].length).map(([s, os]) => `<button type="button" class="xrow" data-s="${esc(s)}"><b>${Z.fig(s)}</b><span>${esc(os.map(o => o.name).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).join(', '))}</span><span class="num note">${os.length}</span></button>`).join('');
    let mv = ''; line.forEach((s, i) => { if (i % 2 === 0) mv += `${i / 2 + 1}. `; mv += Z.fig(s) + ' '; });
    $('#x-side', el).innerHTML = `<div class="eyebrow">${exact ? esc(exact.eco) : 'Explorer'}</div><h2>${exact ? esc(exact.name) : line.length ? 'Unbekannte Fortsetzung' : 'Grundstellung'}</h2><div class="movetext">${mv || '<span class="note">Ziehe oder wähle einen Zug.</span>'}</div><div class="eyebrow">Bekannte Fortsetzungen</div><div class="xlist">${rows || '<div class="note">Keine weiteren Linien in der Datenbank.</div>'}</div><div class="actions"><button class="btn" data-act="back" type="button">Zug zurück</button><button class="btn" data-act="reset" type="button">Von vorn</button></div><div class="actions"><button class="btn" data-act="analyse" type="button">In Analyse öffnen</button><button class="btn" data-act="play" type="button">Von hier spielen</button></div>`;
  }
  const ucis = () => { let p = E.parseFEN(E.START); return line.map(s => { const m = E.fromSan(p, s); p = E.play(p, m); return E.uci(m); }); };
  el.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.s) { line.push(t.dataset.s); draw(); }
    else if (t.dataset.act === 'back') { line.pop(); draw(); }
    else if (t.dataset.act === 'reset') { line = []; draw(); }
    else if (t.dataset.act === 'analyse') Z.openAnalysis({ moves: ucis(), title: 'Eröffnung' });
    else if (t.dataset.act === 'play') { const p = posOf(line); Z.newGame({ kind: 'bot', opp: 'sina', tc: 'none', color: p.turn, startFen: E.toFEN(p) }); }
  });
  draw();
} });

/* ---------- master game database ---------- */
Z.view('datenbank', { title: 'Partiendatenbank', group: 'andere', icon: '&#128218;', color: '#7a5a2a', desc: 'Berühmte Meisterpartien zum Nachspielen.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Partiendatenbank</h1></div>'));
  const grid = Z.h('<div class="cards3"></div>');
  for (const g of Z.MASTER_GAMES) {
    let p = E.parseFEN(E.START); const ucis = []; for (const s of g.moves.split(' ')) { const m = E.fromSan(p, s); ucis.push(E.uci(m)); p = E.play(p, m); }
    const c = Z.h(`<button type="button" class="card tile"><div class="mini-wrap"></div><div><div class="eyebrow">${esc(g.event)}${g.year ? ' · ' + g.year : ''} · ${g.result}</div><strong class="tile-title">${esc(g.name)}</strong><p class="note">${esc(g.white)} gegen ${esc(g.black)} · ${Math.ceil(ucis.length / 2)} Züge</p></div></button>`);
    c.querySelector('.mini-wrap').appendChild(Z.miniBoard(E.toFEN(p), false, Z.lastOf(ucis[ucis.length - 1])));
    c.onclick = () => Z.openAnalysis({ moves: ucis, title: g.name + ' (' + (g.year || 'Lehrbeispiel') + ')', review: false });
    grid.appendChild(c);
  }
  root.appendChild(grid);
} });

/* ---------- collections ---------- */
Z.view('sammlungen', { title: 'Sammlungen', group: 'andere', icon: '&#128193;', color: '#3f6a3a', desc: 'Partien und Stellungen speichern und ordnen.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Sammlungen</h1><form class="inline-form" id="c-form"><input class="search" id="c-name" placeholder="Neue Sammlung" maxlength="40" aria-label="Name der neuen Sammlung" autocomplete="off"><button class="btn primary" type="submit">Anlegen</button></form></div>'));
  const box = Z.h('<div class="stack"></div>'); root.appendChild(box);
  const draw = () => {
    box.innerHTML = S.collections.map(c => `<div class="card stack"><div class="spread"><h2 style="font-size:18px">${esc(c.name)} <span class="note">${c.items.length}</span></h2>${c.id !== 'fav' ? `<button class="btn tiny danger" data-del="${c.id}" type="button">Löschen</button>` : ''}</div>${c.items.length ? '<ul class="plain">' + c.items.map(it => `<li class="spread"><button class="linkbtn" type="button" data-open="${c.id}:${it.id}">${esc(it.title)}</button><span class="note">${Math.ceil(it.moves.length / 2)} Züge <button class="btn tiny" type="button" data-rm="${c.id}:${it.id}">Entfernen</button></span></li>`).join('') + '</ul>' : '<p class="note">Leer. Speichere Partien oder Stellungen über das Analysebrett.</p>'}</div>`).join('');
  };
  $('#c-form', root).onsubmit = e => { e.preventDefault(); const n = $('#c-name', root).value.trim(); if (!n) return; S.collections.push({ id: 'c' + Date.now(), name: n, items: [] }); Z.save(); $('#c-name', root).value = ''; draw(); };
  box.onclick = e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.del) Z.twoStep(t, 'Wirklich löschen?', () => { S.collections = S.collections.filter(c => c.id !== t.dataset.del); Z.S.collections = S.collections; Z.save(); draw(); });
    if (t.dataset.open) { const [cid, iid] = t.dataset.open.split(':'); const it = S.collections.find(c => c.id === cid).items.find(i => String(i.id) === iid); Z.openAnalysis({ startFen: it.startFen, moves: it.moves, variant: it.variant, title: it.title }); }
    if (t.dataset.rm) { const [cid, iid] = t.dataset.rm.split(':'); const c = S.collections.find(c => c.id === cid); c.items = c.items.filter(i => String(i.id) !== iid); Z.save(); draw(); }
  };
  draw();
} });

/* ---------- tools: chess clock & position editor ---------- */
let clockTimer = null;
Z.view('tools', { title: 'Tools', group: 'andere', icon: '&#9201;', color: '#5b5f66', desc: 'Schachuhr fürs echte Brett und Stellungseditor.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Tools</h1></div>'));
  // clock
  const C = { tc: '5', t: null };
  const clock = Z.h(`<div class="card stack"><h2 style="font-size:20px">Schachuhr</h2><div class="seg" id="ck-tc">${['1', '3+2', '5', '10', '15+10'].map(k => `<button type="button" data-tc="${k}" class="${k === '5' ? 'on' : ''}">${Z.TC[k].label}</button>`).join('')}</div><div class="otb"><button type="button" class="otb-side" data-side="a"><span class="num">5:00</span><small>Spieler 1 · tippen nach dem Zug</small></button><button type="button" class="otb-side" data-side="b"><span class="num">5:00</span><small>Spieler 2 · tippen nach dem Zug</small></button></div><div class="actions"><button class="btn" id="ck-pause" type="button">Pause</button><button class="btn" id="ck-reset" type="button">Zurücksetzen</button></div></div>`);
  root.appendChild(clock);
  const reset = () => { const tc = Z.TC[C.tc]; C.t = { a: tc.base, b: tc.base, run: null, at: 0 }; paintClock(); };
  const left = s => C.t[s] - (C.t.run === s ? Date.now() - C.t.at : 0);
  function paintClock() { for (const s of ['a', 'b']) { const b = clock.querySelector(`[data-side="${s}"]`); b.querySelector('span').textContent = Z.fmtClock(left(s)); b.classList.toggle('run', C.t.run === s); b.classList.toggle('flag', left(s) <= 0); } }
  clock.querySelector('#ck-tc').onclick = e => { const b = e.target.closest('button'); if (!b) return; C.tc = b.dataset.tc; clock.querySelectorAll('#ck-tc button').forEach(x => x.classList.toggle('on', x === b)); reset(); };
  clock.querySelector('.otb').onclick = e => {
    const b = e.target.closest('[data-side]'); if (!b) return; const s = b.dataset.side, o = s === 'a' ? 'b' : 'a';
    if (left('a') <= 0 || left('b') <= 0) return;
    if (C.t.run === s || C.t.run === null) { if (C.t.run === s) { C.t[s] = left(s) + Z.TC[C.tc].inc; } C.t.run = o; C.t.at = Date.now(); Z.clack(false); }
    paintClock();
  };
  clock.querySelector('#ck-pause').onclick = () => { if (C.t.run) { C.t[C.t.run] = left(C.t.run); C.t.run = null; } paintClock(); };
  clock.querySelector('#ck-reset').onclick = reset;
  reset(); clearInterval(clockTimer); clockTimer = setInterval(() => { if (C.t.run) paintClock(); }, 100);
  // editor
  const ed = Z.h(`<div class="card stack"><h2 style="font-size:20px">Stellungseditor</h2><div class="editor"><div class="ed-board"></div><div class="stack"><div class="palette">${'KQRBNPkqrbnp'.split('').map(p => `<button type="button" data-p="${p}" aria-label="Figur ${p}">${Z.pieceHTML(p)}</button>`).join('')}<button type="button" data-p="x" aria-label="Radiergummi">&#10005;</button></div><div class="seg" id="ed-turn"><button type="button" data-t="w" class="on">Weiß am Zug</button><button type="button" data-t="b">Schwarz am Zug</button></div><div class="actions"><button class="btn" type="button" data-ed="start">Grundstellung</button><button class="btn" type="button" data-ed="clear">Leeren</button></div><input class="search" id="ed-fen" aria-label="FEN der Stellung" autocomplete="off"><div class="actions"><button class="btn primary" type="button" data-ed="analyse">Analysieren</button><button class="btn" type="button" data-ed="play">Gegen Bot spielen</button></div><p class="note" id="ed-msg"></p></div></div></div>`);
  root.appendChild(ed);
  let board = E.parseFEN(E.START).b.slice(), brush = 'P', turn = 'w';
  const EB = Z.makeBoard(ed.querySelector('.ed-board'));
  const fenNow = () => { const p = { b: board, turn, castle: 0, ep: -1, half: 0, full: 1, kings: { w: board.indexOf('K'), b: board.indexOf('k') }, variant: 'standard', checks: { w: 0, b: 0 } }; let f = E.toFEN(p); const c = (board[60] === 'K' && board[63] === 'R' ? 'K' : '') + (board[60] === 'K' && board[56] === 'R' ? 'Q' : '') + (board[4] === 'k' && board[7] === 'r' ? 'k' : '') + (board[4] === 'k' && board[0] === 'r' ? 'q' : ''); const parts = f.split(' '); parts[2] = c || '-'; return parts.join(' '); };
  const paintEd = () => { const p = E.parseFEN(fenNow()); EB.pos = p; EB.render(); ed.querySelector('#ed-fen').value = fenNow(); ed.querySelectorAll('.palette button').forEach(b => b.classList.toggle('on', b.dataset.p === brush)); };
  EB.onSquare = s => { board[s] = brush === 'x' || board[s] === brush ? 0 : brush; paintEd(); };
  ed.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.p) { brush = t.dataset.p; paintEd(); }
    if (t.dataset.t) { turn = t.dataset.t; ed.querySelectorAll('#ed-turn button').forEach(x => x.classList.toggle('on', x === t)); paintEd(); }
    const a = t.dataset.ed; if (!a) return;
    if (a === 'start') board = E.parseFEN(E.START).b.slice();
    if (a === 'clear') board = new Array(64).fill(0);
    if (a === 'analyse' || a === 'play') {
      const f = fenNow(), p = E.parseFEN(f), msg = ed.querySelector('#ed-msg');
      if (board.filter(x => x === 'K').length !== 1 || board.filter(x => x === 'k').length !== 1) { msg.textContent = 'Jede Seite braucht genau einen König.'; return; }
      if (E.attacked(p, p.kings[p.turn === 'w' ? 'b' : 'w'], p.turn)) { msg.textContent = 'Die Seite, die nicht am Zug ist, darf nicht im Schach stehen.'; return; }
      if (a === 'analyse') Z.openAnalysis({ startFen: f, title: 'Eigene Stellung' }); else Z.newGame({ kind: 'bot', opp: 'sina', tc: 'none', color: p.turn, startFen: f });
      return;
    }
    paintEd();
  });
  ed.querySelector('#ed-fen').onchange = e => { try { const p = E.parseFEN(e.target.value); board = p.b.slice(); turn = p.turn; paintEd(); } catch (_) { } };
  paintEd();
}, leave() { clearInterval(clockTimer); } });

})(window.Z = window.Z || {});
