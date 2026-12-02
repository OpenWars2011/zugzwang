/* Zugzwang – game review: move classification, accuracy, estimated rating, phases, key moments, retry */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S;

const CLS = {
  brillant: { name: 'Brillant', sym: '!!', color: '#26c2a3', is: 'ist brillant', say: ['Ein echtes Opfer, und es funktioniert!', 'Wow. Das findet kaum jemand.'] },
  grossartig: { name: 'Großartig', sym: '!', color: '#749bbf', is: 'ist großartig', say: ['Der einzige Zug, der hier wirklich funktioniert.', 'Stark gefunden, alles andere war schlechter.'] },
  buch: { name: 'Theorie', sym: '\u{1F4D6}', color: '#d5a47d', is: 'ist ein Theoriezug', say: ['Das steht so in den Eröffnungsbüchern.', 'Bekannte Theorie, sauber gespielt.'] },
  bester: { name: 'Am besten', sym: '\u2605', color: '#81b64c', is: 'ist der beste Zug', say: ['Genau das hätte ich auch gespielt.', 'Perfekt, besser geht es nicht.'] },
  exzellent: { name: 'Exzellent', sym: '\u{1F44D}', color: '#81b64c', is: 'ist exzellent', say: ['Sehr stark, fast perfekt.', 'Ein ausgezeichneter Zug.'] },
  gut: { name: 'Gut', sym: '\u2713', color: '#95b776', is: 'ist gut', say: ['Dieser Zug ist ok – aber nicht das, was ich gespielt hätte.', 'Solide, aber es gab Stärkeres.'] },
  ungenau: { name: 'Ungenau', sym: '?!', color: '#f7c631', is: 'ist ungenau', say: ['Hier gab es etwas Besseres.', 'Nicht schlimm, aber ein bisschen ungenau.'] },
  fehler: { name: 'Fehler', sym: '?', color: '#ffa459', is: 'ist ein Fehler', say: ['Damit gibst du einen Teil deines Vorteils ab.', 'Das kostet dich etwas.'] },
  verpasst: { name: 'Verpasst', sym: '\u2716', color: '#ff7769', is: 'ist ein verpasster Sieg', say: ['Hier lag der Gewinn auf dem Brett!', 'Schade, du hättest gewinnen können.'] },
  patzer: { name: 'Patzer', sym: '??', color: '#fa412d', is: 'ist ein Patzer', say: ['Autsch, das tut weh.', 'Das war ein großer Fehler.'] }
};
Z.CLS = CLS;
const ORDER = ['brillant', 'grossartig', 'buch', 'bester', 'exzellent', 'gut', 'ungenau', 'fehler', 'verpasst', 'patzer'];
Z.CLS_ORDER = ORDER;
Z.coachFace = (cls) => `<span class="coach-face ${cls || ''}">${Z.pieceHTML('N')}</span>`;
const pickOf = (arr, seed) => arr[Math.abs(seed | 0) % arr.length];
const KEY = new Set(['brillant', 'grossartig', 'fehler', 'verpasst', 'patzer']);
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function bookLength(sans, startFen) {
  if (startFen && startFen !== E.START) return 0;
  let best = 0;
  const clean = sans.map(s => s.replace(/[+#]/g, ''));
  for (const o of Z.OPENINGS) { const seq = o[2].split(' '); let k = 0; while (k < seq.length && k < clean.length && seq[k] === clean[k]) k++; if (k === seq.length || k === clean.length) best = Math.max(best, k); else if (k > best && k >= 2) best = Math.max(best, k); }
  return best;
}
function isSacrifice(pos, m) {
  const t = m.p.toLowerCase(); if (VAL[t] < 3) return false;
  if (m.cap && VAL[m.cap.toLowerCase()] >= VAL[t]) return false;
  const after = E.play(pos, m), me = pos.turn, opp = me === 'w' ? 'b' : 'w';
  if (!E.attacked(after, m.to, opp)) return false;
  // attacked by a cheaper piece, or not defended at all
  const defended = (() => { const p2 = E.clone(after); p2.b[m.to] = 0; return E.attacked(p2, m.to, me); })();
  const cheaper = E.legalMoves(after).some(x => x.to === m.to && VAL[x.p.toLowerCase()] < VAL[t]);
  return cheaper || !defended;
}
function estRating(acc) {
  const pts = [[0, 100], [40, 300], [60, 650], [70, 1000], [80, 1400], [88, 1800], [93, 2150], [97, 2500], [100, 2800]];
  for (let i = 1; i < pts.length; i++) if (acc <= pts[i][0]) { const [a0, r0] = pts[i - 1], [a1, r1] = pts[i]; return Math.round((r0 + (r1 - r0) * (acc - a0) / (a1 - a0)) / 50) * 50; }
  return 2800;
}
const avg = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null;
function npm(pos) { let s = 0; for (const p of pos.b) if (p && !'pPkK'.includes(p)) s += { n: 320, b: 330, r: 500, q: 900 }[p.toLowerCase()]; return s; }

/* Run the review. onProgress(i, n). Resolves review object. */
async function runReview(startFen, moves, variant, onProgress, isCancelled, movetime) {
  // Stockfish pass: one evaluation (MultiPV 3) per position
  let scan = null;
  if (variant === 'standard' && S.useSF !== false && Z.sfAvailable()) {
    const fl = [startFen]; { let q = E.parseFEN(startFen); for (const u of moves) { const m = E.fromUci(q, u); if (!m) break; q = E.play(q, m); fl.push(E.toFEN(q)); } }
    scan = await Z.sfScan(fl, movetime || 350, (i, n) => onProgress && onProgress(Math.min(i, n - 1), n - 1), isCancelled);
    if (isCancelled && isCancelled()) return null;
  }
  const sfScores = (i, u) => {
    const r = scan[i], nx = scan[i + 1];
    const list = r.lines.map(l => ({ move: l.move, score: l.score }));
    if (!list.some(x => x.move === u)) { let s = 0; if (nx && nx.terminal === 'checkmate') s = E.MATE - 1; else if (nx && nx.terminal) s = 0; else if (nx && nx.lines[0]) s = -nx.lines[0].score; list.push({ move: u, score: s }); }
    return list.sort((a, b) => b.score - a.score);
  };
  let p = E.parseFEN(startFen, variant);
  const sans = []; { let q = E.parseFEN(startFen, variant); for (const u of moves) { const m = E.fromUci(q, u); if (!m) break; sans.push(E.san(q, m)); q = E.play(q, m); } }
  const book = bookLength(sans, startFen);
  const plies = [], acc = { w: [], b: [] }, phase = { w: { e: [], m: [], n: [] }, b: { e: [], m: [], n: [] } };
  for (let i = 0; i < sans.length; i++) {
    if (isCancelled && isCancelled()) return null;
    onProgress && onProgress(i, sans.length);
    const u = moves[i], side = p.turn;
    const sc = scan ? sfScores(i, u) : await Z.engine('analysis', { fn: 'scores', fen: E.toFEN(p), opts: { depth: 3, variant } });
    if (!sc || !sc.length) break;
    const best = sc[0], second = sc[1], played = sc.find(x => x.move === u) || best;
    const wb = E.winPct(best.score), wp = E.winPct(played.score), loss = Math.max(0, wb - wp);
    const m = E.fromUci(p, u), bm = E.fromUci(p, best.move);
    let cls;
    if (i < book) cls = 'buch';
    else if (u === best.move || loss < 1) {
      if (wp >= 45 && isSacrifice(p, m)) cls = 'brillant';
      else if (second && wb - E.winPct(second.score) >= 15 && wp > 25 && wp < 97) cls = 'grossartig';
      else cls = 'bester';
    }
    else if (loss < 4) cls = 'exzellent';
    else if (loss < 9) cls = 'gut';
    else if (loss < 16) cls = 'ungenau';
    else if (loss < 28) cls = 'fehler';
    else cls = 'patzer';
    if (['ungenau', 'fehler', 'patzer'].includes(cls) && wb >= 85 && wp < 65) cls = 'verpasst';
    const a = cls === 'buch' ? 100 : Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
    acc[side].push(a);
    const ph = i < Math.max(book, 16) ? 'e' : npm(p) <= 2600 ? 'n' : 'm';
    phase[side][ph].push(a);
    plies.push({ san: sans[i], uci: u, cls, loss: Math.round(loss), best: best.move, bestSan: E.san(p, bm), evalAfter: played.score * (side === 'w' ? 1 : -1), side, good: sc.filter(x => E.winPct(best.score) - E.winPct(x.score) < 4).map(x => x.move) });
    p = E.play(p, m);
  }
  onProgress && onProgress(sans.length, sans.length);
  const accuracy = { w: avg(acc.w), b: avg(acc.b) };
  const phases = {}; for (const c of ['w', 'b']) phases[c] = { e: avg(phase[c].e), m: avg(phase[c].m), n: avg(phase[c].n) };
  return { engine: scan ? Z.SF.name : 'Zugzwang-Engine', plies, accuracy, phases, est: { w: accuracy.w != null ? estRating(accuracy.w) : null, b: accuracy.b != null ? estRating(accuracy.b) : null }, book };
}

Z.runGameReview = runReview;
Z.compactReview = rv => ({ v: 2, engine: rv.engine, book: rv.book, plies: rv.plies.map(p => ({ san: p.san, uci: p.uci, cls: p.cls, best: p.best, bestSan: p.bestSan, evalAfter: p.evalAfter, side: p.side, good: p.good.slice(0, 6) })), accuracy: rv.accuracy, phases: rv.phases, est: rv.est });
Z.countCls = (rv, side) => { const c = {}; rv.plies.forEach(p => { if (!side || p.side === side) c[p.cls] = (c[p.cls] || 0) + 1; }); return c; };
/* one coach sentence that sums up the game, like a human trainer would */
Z.reviewSentence = (rv, me, result, reason, oppName, names) => {
  const ev = [20].concat(rv.plies.map(p => Math.max(-1500, Math.min(1500, p.evalAfter))));
  const phase = i => i <= 20 ? 'in der Eröffnung' : i <= 60 ? 'im Mittelspiel' : 'im Endspiel';
  if (!me) {
    const best = (rv.accuracy.w || 0) >= (rv.accuracy.b || 0) ? 'w' : 'b';
    let mx = 1, md = 0; for (let i = 1; i < ev.length; i++) { const d = Math.abs(ev[i] - ev[i - 1]); if (d > md) { md = d; mx = i; } }
    return `${names[best]} hat genauer gespielt (${rv.accuracy[best]} %). Die wichtigste Wende kam ${phase(mx)}.`;
  }
  const sg = me === 'w' ? 1 : -1, my = ev.map(e => e * sg);
  const won = (result === '1-0') === (me === 'w') && result !== '½-½', draw = result === '½-½';
  let k = 1, best = -1e9;
  for (let i = 1; i < my.length; i++) { const d = won ? my[i] - my[i - 1] : my[i - 1] - my[i]; if (d > best) { best = d; k = i; } }
  const before = my[k - 1], state = before > 150 ? 'deinen Vorteil' : before < -150 ? 'eine schwierige Stellung' : 'ein ausgeglichenes Spiel';
  const cnt = Z.countCls(rv, me);
  if (draw) return `Ein hart umkämpftes Remis. Die spannendste Phase war ${phase(k)}${cnt.patzer ? ', und ein Patzer hat dich einen Sieg gekostet' : ''}.`;
  if (won) return reason === 'checkmate' ? `Du hast mit einer schönen Mattkombination ${phase(k)} ${state} in einen Sieg verwandelt!` : `Du hast ${phase(k)} entscheidend zugeschlagen und ${state} in einen Sieg verwandelt!`;
  return `${oppName || 'Dein Gegner'} hat ${phase(k)} die Wende geschafft. ${cnt.patzer ? 'Ein Patzer hat dich die Partie gekostet.' : cnt.verpasst ? 'Du hattest den Sieg schon auf dem Brett.' : 'Schau dir die wichtigen Momente an.'}`;
};

/* ---------- view ---------- */
let R = null; // { startFen, moves, variant, title, gameId, names, myColor, rev, idx, mode }
Z.openGameReview = o => {
  const g = o.gameId ? S.games.find(x => x.id === o.gameId) : null;
  const bot = g ? Z.botById(g.opp) : null;
  const oppName = g ? (g.kind === 'online' ? (g.oppName || 'Gegner') : bot ? `${bot.name} (${bot.elo})` : 'Freund') : null;
  const names = g ? (g.myColor === 'w' ? { w: S.name, b: oppName } : { w: oppName, b: S.name }) : (o.names || { w: 'Weiß', b: 'Schwarz' });
  R = { startFen: o.startFen || E.START, moves: o.moves.slice(), variant: o.variant || 'standard', title: o.title || 'Partie-Review', gameId: o.gameId, names, myColor: g && g.opp !== 'local' ? g.myColor : null, rev: g && g.review && g.review.v === 2 ? g.review : null, idx: 0, mode: 'summary', result: g ? g.result : null, reason: g ? g.reason : null, oppName: oppName, delta: g ? g.delta : null };
  Z.go('review');
};
let reviewToken = 0;
Z.view('review', { title: 'Partie-Review', group: 'trainieren', noHead: false, render(root) {
  if (!R) { root.appendChild(Z.h('<div class="card empty"><b>Keine Partie ausgewählt</b>Öffne eine Partie aus dem Spielverlauf und klicke auf „Analysieren“.<div style="margin-top:14px"><a class="btn primary" href="#partien">Zum Spielverlauf</a></div></div>')); return; }
  const el = Z.h(`<div class="play review"><div class="boardcol"><div class="pbar" id="rv-top"></div><div class="board-eval"><div class="evalbar"><i id="rv-evfill"></i><span id="rv-evtxt">0.0</span></div><div class="boardbox"><div id="rv-board"></div></div></div><div class="pbar" id="rv-bot"></div></div><div class="side"><div class="card rv-card" id="rv-side"></div></div></div>`);
  root.appendChild(el);
  const B = Z.makeBoard($('#rv-board', el)); B.flip = R.myColor === 'b';
  const fens = [R.startFen]; { let p = E.parseFEN(R.startFen, R.variant); for (const u of R.moves) { const m = E.fromUci(p, u); if (!m) break; p = E.play(p, m); fens.push(E.toFEN(p)); } }
  let retry = null;
  B.interactive = () => !!retry && !retry.solved;
  B.onMove = u => {
    const pl = R.rev.plies[retry.list[retry.i]];
    const pos = E.parseFEN(fens[retry.list[retry.i]], R.variant), m = E.fromUci(pos, u); Z.clack(!!m.cap);
    if (pl.good.includes(u)) { retry.solved = true; retry.ok++; B.set(E.play(pos, m), Z.lastOf(u)); Z.ding(true); retry.msg = ['ok', `Richtig! ${E.san(pos, m)} ist stark.`]; }
    else { B.set(E.play(pos, m), Z.lastOf(u)); Z.ding(false); retry.msg = ['bad', 'Das ist es nicht. Versuch es nochmal.']; setTimeout(() => { if (retry && !retry.solved) B.set(pos, null); }, 700); }
    side();
  };
  const bar = (c) => { const pos = E.parseFEN(fens[R.idx], R.variant); const cap = Z.captured(pos); const adv = c === 'w' ? cap.diff : -cap.diff; const acc = R.rev ? R.rev.accuracy[c] : null; return `${Z.avatar(c === 'w' ? '&#9817;' : '&#9823;')}<div class="pinfo"><div class="pname">${esc(R.names[c] || '')}</div><div class="caps">${cap[c]}${adv > 0 ? `<em>+${adv}</em>` : ''}</div></div>${acc != null ? `<div class="acc-pill num">${acc}</div>` : ''}`; };
  function setBar(cp) { $('#rv-evfill', el).style.height = E.winPct(cp) + '%'; $('#rv-evtxt', el).textContent = Z.fmtEval(cp); }
  function drawBoard() {
    if (retry) return;
    const pos = E.parseFEN(fens[R.idx], R.variant);
    const pl = R.rev && R.idx > 0 ? R.rev.plies[R.idx - 1] : null;
    B.badge = pl ? { sq: E.sqIdx(pl.uci.slice(2, 4)), c: CLS[pl.cls] } : null;
    B.arrows = [];
    if (pl && !['bester', 'brillant', 'grossartig', 'buch'].includes(pl.cls) && pl.best !== pl.uci) B.arrows.push({ from: E.sqIdx(pl.best.slice(0, 2)), to: E.sqIdx(pl.best.slice(2, 4)), color: 'rgba(121,179,75,.85)' });
    B.set(pos, R.idx > 0 ? Z.lastOf(R.moves[R.idx - 1]) : null);
    const topC = B.flip ? 'w' : 'b';
    $('#rv-top', el).innerHTML = bar(topC); $('#rv-bot', el).innerHTML = bar(topC === 'w' ? 'b' : 'w');
    if (R.rev) setBar(R.idx === 0 ? 20 : R.rev.plies[R.idx - 1].evalAfter);
  }
  function graph() {
    if (!R.rev) return '';
    const vals = [20].concat(R.rev.plies.map(p => Math.max(-1000, Math.min(1000, p.evalAfter))));
    const W = 600, H = 80, x = i => i / Math.max(1, vals.length - 1) * W, y = v => H / 2 - v / 1000 * (H / 2);
    const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const dots = R.rev.plies.map((p, i) => KEY.has(p.cls) ? `<circle cx="${x(i + 1)}" cy="${y(Math.max(-1000, Math.min(1000, p.evalAfter)))}" r="4" fill="${CLS[p.cls].color}" stroke="#1c1b19" stroke-width="1.5"/>` : '').join('');
    return `<div class="graph rv-graph"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Bewertungsverlauf"><rect width="${W}" height="${H}" fill="#403d39"/><polygon points="0,${H} ${pts} ${W},${H}" fill="#f2f1ee"/><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#8f8b85" stroke-dasharray="4 4"/>${dots}<line x1="${x(R.idx)}" x2="${x(R.idx)}" y1="0" y2="${H}" stroke="#79b34b" stroke-width="2"/></svg></div>`;
  }
  const phaseIcon = v => v == null ? '<span class="note">–</span>' : v >= 90 ? '<span class="ph ph-a" title="Hervorragend">★</span>' : v >= 75 ? '<span class="ph ph-b" title="Gut">✓</span>' : v >= 60 ? '<span class="ph ph-c" title="Ungenau">?!</span>' : '<span class="ph ph-d" title="Schwach">?</span>';
  function moveCard(pl) {
    const c = CLS[pl.cls], seed = pl.san.length * 7 + R.idx;
    let sub = pickOf(c.say, seed);
    if (['gut', 'ungenau', 'fehler', 'verpasst', 'patzer'].includes(pl.cls) && pl.bestSan && pl.best !== pl.uci) sub += ` Besser war <b>${Z.fig(pl.bestSan)}</b>.`;
    const evp = pl.evalAfter >= 0;
    return `<div class="mc"><div class="mc-head"><i class="clsb big" style="background:${c.color}">${c.sym}</i><b>${Z.fig(pl.san)} ${c.is}</b><span class="ev-chip ${evp ? 'w' : 'b'} num">${Z.fmtEval(pl.evalAfter)}</span></div><p>${sub}</p></div>`;
  }
  function coachLine(pl) {
    const s = `<b>${Z.fig(pl.san)}</b>`, b = `<b>${Z.fig(pl.bestSan)}</b>`;
    return ({ buch: `${s} ist ein Buchzug.`, brillant: `${s} ist brillant! Ein starkes Opfer, das funktioniert.`, grossartig: `${s} ist großartig. Das war der einzige wirklich gute Zug.`, bester: `${s} ist der beste Zug.`, exzellent: `${s} ist exzellent.`, gut: `${s} ist gut. Noch etwas besser war ${b}.`, ungenau: `${s} ist ungenau. Besser war ${b}.`, fehler: `${s} ist ein Fehler. Der beste Zug war ${b}.`, verpasst: `${s} verpasst einen Gewinn. Mit ${b} hättest du klar besser gestanden.`, patzer: `${s} ist ein Patzer. ${b} war nötig.` })[pl.cls];
  }
  function movesHTML() {
    const startBlack = E.parseFEN(R.startFen).turn === 'b', startFull = E.parseFEN(R.startFen).full;
    const plies = R.rev ? R.rev.plies : R.moves.map((u, i) => ({ san: (() => { let p = E.parseFEN(fens[i], R.variant); return E.san(p, E.fromUci(p, u)); })() }));
    const list = startBlack ? [null].concat(plies) : plies; let rows = '';
    for (let i = 0; i < list.length; i += 2) {
      const cell = (pl, ply) => { if (!pl) return '<span></span>'; const c = pl.cls ? CLS[pl.cls] : null; return `<button type="button" data-ply="${ply}" class="${R.idx === ply ? 'cur' : ''}">${c && pl.cls !== 'gut' && pl.cls !== 'exzellent' ? `<i class="clsb" style="background:${c.color}">${c.sym}</i>` : ''}${Z.fig(pl.san)}</button>`; };
      const off = startBlack ? 0 : 1;
      rows += `<div class="row"><span class="n">${startFull + i / 2}.</span>${cell(list[i], i + off)}${cell(list[i + 1], i + 1 + off)}</div>`;
    }
    return rows;
  }
  function summaryHTML() {
    const rv = R.rev, cnt = { w: {}, b: {} };
    rv.plies.forEach(p => { cnt[p.side][p.cls] = (cnt[p.side][p.cls] || 0) + 1; });
    const sentence = Z.reviewSentence(rv, R.myColor, R.result, R.reason, R.oppName, R.names);
    const av = c => R.myColor === c ? `<span class="sum-av me">${Z.pieceHTML(c === 'w' ? 'P' : 'p')}</span>` : `<span class="sum-av">${Z.pieceHTML(c === 'w' ? 'N' : 'n')}</span>`;
    return `<div class="rv-head">${Z.coachFace()}<div class="bubble"><p>${esc(sentence)}</p></div></div>
      ${graph()}
      <div class="sum-grid"><span></span><b class="sum-name">${esc(R.names.w)}</b><b class="sum-name">${esc(R.names.b)}</b>
        <span class="sum-label">Spieler</span>${av('w')}${av('b')}
        <span class="sum-label">Genauigkeit</span><span class="acc-box w num">${rv.accuracy.w ?? '–'}</span><span class="acc-box b num">${rv.accuracy.b ?? '–'}</span></div>
      <div class="sum-sep"></div>
      <div class="sum-rows">${R.delta != null ? `<div class="sum-row"><span class="sum-label">Wertung</span><b class="num" style="color:${R.delta >= 0 ? '#5b8fd6' : '#fa412d'}">${R.myColor === 'w' ? (R.delta > 0 ? '+' : '') + R.delta : ''}</b><i class="clsb big" style="background:#2f7bd6">&#9733;</i><b class="num" style="color:${R.delta >= 0 ? '#5b8fd6' : '#fa412d'}">${R.myColor === 'b' ? (R.delta > 0 ? '+' : '') + R.delta : ''}</b></div><div class="sum-sep"></div>` : ''}
      ${ORDER.map(k => `<div class="sum-row"><span class="sum-label">${CLS[k].name}</span><b class="num" style="color:${CLS[k].color}">${cnt.w[k] || 0}</b><i class="clsb big" style="background:${CLS[k].color}">${CLS[k].sym}</i><b class="num" style="color:${CLS[k].color}">${cnt.b[k] || 0}</b></div>`).join('')}
      <div class="sum-sep"></div>
      <div class="sum-row"><span class="sum-label">Spielstärke</span><b class="num">${rv.est.w ?? '–'}</b><span></span><b class="num">${rv.est.b ?? '–'}</b></div>
      ${[['e', 'Eröffnung'], ['m', 'Mittelspiel'], ['n', 'Endspiel']].map(([k, n]) => `<div class="sum-row"><span class="sum-label">${n}</span><span>${phaseIcon(rv.phases.w[k])}</span><span></span><span>${phaseIcon(rv.phases.b[k])}</span></div>`).join('')}</div>
      <button class="btn wide ai-btn" data-rv="sum" type="button">&#10024; Partie von Springi zusammenfassen lassen</button><div id="rv-sum" class="note"></div>
      <button class="btn primary big wide" data-rv="start" type="button">Partieanalyse starten</button>
      <div class="actions"><button class="btn" data-rv="key" type="button">Wichtige Momente</button><button class="btn" data-rv="retry" type="button">Fehler üben</button></div>
      <div class="note">Analysiert mit ${esc(rv.engine || 'Zugzwang-Engine')}</div>`;
  }
  function summaryHTML_old() {
    const rv = R.rev, cnt = { w: {}, b: {} };
    rv.plies.forEach(p => { cnt[p.side][p.cls] = (cnt[p.side][p.cls] || 0) + 1; });
    return `<div class="rv-players"><div><span class="pname">${esc(R.names.w)}</span><span class="acc-big num">${rv.accuracy.w ?? '–'}</span></div><div class="eyebrow">Genauigkeit</div><div><span class="pname">${esc(R.names.b)}</span><span class="acc-big num">${rv.accuracy.b ?? '–'}</span></div></div>
      ${graph()}
      <div class="rv-table">${ORDER.map(k => `<div class="rv-row"><span class="num">${cnt.w[k] || 0}</span><span class="rv-mid"><i class="clsb" style="background:${CLS[k].color}">${CLS[k].sym}</i>${CLS[k].name}</span><span class="num">${cnt.b[k] || 0}</span></div>`).join('')}</div>
      <div class="rv-row strong-row"><span class="num">${rv.est.w ?? '–'}</span><span class="rv-mid">Spielstärke in dieser Partie</span><span class="num">${rv.est.b ?? '–'}</span></div>
      ${[['e', 'Eröffnung'], ['m', 'Mittelspiel'], ['n', 'Endspiel']].map(([k, n]) => `<div class="rv-row"><span>${phaseIcon(rv.phases.w[k])}</span><span class="rv-mid">${n}</span><span>${phaseIcon(rv.phases.b[k])}</span></div>`).join('')}
      <div class="note">Analysiert mit ${esc(rv.engine || 'Zugzwang-Engine')}</div><button class="btn primary big" data-rv="start" type="button">Review starten</button>
      <div class="actions"><button class="btn" data-rv="key" type="button">Wichtige Momente</button><button class="btn" data-rv="retry" type="button">Fehler üben</button></div>`;
  }
  function side() {
    const s = $('#rv-side', el);
    if (!R.rev) {
      s.innerHTML = `<div class="rv-head">${Z.avatar(Z.COACH.glyph, Z.COACH.tint)}<div><div class="eyebrow">Partie-Review</div><h2>${esc(R.title)}</h2></div></div><div class="fb">${S.useSF !== false && Z.sfAvailable() ? Z.SF.name : 'Die Engine'} prüft jeden Zug …</div><div class="progress"><i id="rv-prog" style="width:0%"></i></div><div class="note" id="rv-progtxt"></div><div class="moves">${movesHTML()}</div>`;
      return;
    }
    if (retry) {
      const done = retry.i >= retry.list.length;
      const pl = done ? null : R.rev.plies[retry.list[retry.i]];
      s.innerHTML = `<div class="rv-head">${Z.avatar(Z.COACH.glyph, Z.COACH.tint)}<div><div class="eyebrow">Fehler üben</div><h2>${done ? 'Geschafft' : `Stellung ${retry.i + 1} von ${retry.list.length}`}</h2></div></div>${done ? `<div class="fb ok">${retry.ok} von ${retry.list.length} beim Üben richtig gefunden.</div>` : `<div class="fb ${retry.msg ? retry.msg[0] : ''}">${retry.msg ? retry.msg[1] : `In der Partie wurde <b>${Z.fig(pl.san)}</b> gespielt (${CLS[pl.cls].name}). Finde einen besseren Zug für ${pl.side === 'w' ? 'Weiß' : 'Schwarz'}.`}</div>`}<div class="actions">${done ? '' : `<button class="btn" data-rv="rshow" type="button">Lösung zeigen</button><button class="btn primary" data-rv="rnext" type="button">${retry.solved ? 'Weiter' : 'Überspringen'}</button>`}</div><button class="btn" data-rv="rend" type="button">Zurück zum Review</button>`;
      return;
    }
    if (R.mode === 'summary') { s.innerHTML = `<div class="rv-title"><span>&#128269;</span> Partieanalyse</div>${(() => { const o = Z.openingOf(R.moves, R.startFen); return o ? `<div class="opening"><span class="eco">${o[0]}</span><span>${esc(o[1])}</span></div>` : ''; })()}${summaryHTML()}`; return; }
    const pl = R.idx > 0 ? R.rev.plies[R.idx - 1] : null;
    const c = pl ? CLS[pl.cls] : null;
    s.innerHTML = `<div class="rv-title"><span>&#128269;</span> Partieanalyse</div><div class="rv-head">${Z.coachFace()}<div class="bubble">${pl ? moveCard(pl) : '<p>Los geht\'s! Gehe die Partie Zug für Zug durch. Die Pfeiltasten funktionieren auch.</p>'}</div></div>
      ${pl ? `<div class="actions"><button class="btn tiny ai-btn" data-rv="ask" type="button">&#10024; Diesen Zug erklären</button><button class="btn tiny" data-rv="chat" type="button">&#128172; Frage stellen</button></div><p class="note" id="rv-ai"></p><div id="rv-chat"></div>` : ''}
      ${graph()}
      <div class="moves">${movesHTML()}</div>
      <div class="navbtns"><button class="btn" data-nav="first" type="button" aria-label="Anfang">&laquo;</button><button class="btn" data-nav="prev" type="button" aria-label="Zurück">&lsaquo;</button><button class="btn primary" data-nav="next" type="button" aria-label="Weiter">&rsaquo;</button><button class="btn" data-nav="last" type="button" aria-label="Ende">&raquo;</button></div>
      <div class="actions"><button class="btn" data-rv="key" type="button">Nächster wichtiger Moment</button><button class="btn" data-rv="summary" type="button">Übersicht</button></div>
      <div class="actions"><button class="btn" data-rv="retry" type="button">Fehler üben</button><button class="btn" data-rv="analyse" type="button">Im Analysebrett</button></div>`;
    const cur = s.querySelector('.moves .cur'), mv = s.querySelector('.moves'); if (cur && mv) mv.scrollTop = cur.offsetTop - mv.clientHeight / 2;
    s.querySelectorAll('.rv-graph svg').forEach(g => g.onclick = e => { const r = g.getBoundingClientRect(); go(Math.round((e.clientX - r.left) / r.width * R.rev.plies.length)); });
  }
  function go(i) { R.idx = Math.max(0, Math.min(R.moves.length, i)); if (R.mode === 'summary') R.mode = 'moves'; drawBoard(); side(); }
  function startRetry() {
    const list = R.rev.plies.map((p, i) => i).filter(i => ['fehler', 'patzer', 'verpasst'].includes(R.rev.plies[i].cls) && (!R.myColor || R.rev.plies[i].side === R.myColor));
    if (!list.length) { Z.toast('In dieser Partie gibt es keine Fehler zum Üben. Sehr gut!'); return; }
    retry = { list, i: 0, ok: 0, solved: false, msg: null }; loadRetry();
  }
  function loadRetry() { B.badge = null; B.arrows = []; if (retry.i < retry.list.length) { const ply = retry.list[retry.i]; const pos = E.parseFEN(fens[ply], R.variant); B.flip = pos.turn === 'b'; B.set(pos, ply > 0 ? Z.lastOf(R.moves[ply - 1]) : null); } side(); }
  const reviewCtx = (upto) => ({ fen: fens[upto], sans: R.rev.plies.slice(0, upto).map(p => p.san), myColor: R.myColor, startFen: R.startFen, variant: R.variant, lastMove: upto > 0 ? R.rev.plies[upto - 1].san : null });
  async function ask() {
    const out = $('#rv-ai', el); if (!out) return;
    const pl = R.rev.plies[R.idx - 1];
    const ctx = reviewCtx(R.idx - 1); ctx.extra = `Bewerteter Zug: ${pl.san} (${pl.side === 'w' ? 'Weiß' : 'Schwarz'}), Einstufung „${CLS[pl.cls].name}“. Bester Zug laut Engine: ${pl.bestSan}. Bewertung nach dem Zug aus Sicht von Weiß: ${(pl.evalAfter / 100).toFixed(2)}.`;
    await Z.aiAsk('move', ctx, out);
  }
  async function summarize() {
    const out = $('#rv-sum', el); if (!out) return;
    const key = R.rev.plies.map((p, i) => ({ p, i })).filter(x => ['brillant', 'grossartig', 'fehler', 'verpasst', 'patzer'].includes(x.p.cls)).slice(0, 10).map(x => `Zug ${Math.floor(x.i / 2) + 1}${x.i % 2 ? '...' : '.'} ${x.p.san}: ${CLS[x.p.cls].name}${x.p.cls !== 'brillant' && x.p.cls !== 'grossartig' ? ' (besser ' + x.p.bestSan + ')' : ''}`).join('; ');
    const ctx = reviewCtx(R.moves.length); ctx.extra = `Ergebnis: ${R.result || 'unbekannt'} (${R.reason || ''}). Genauigkeit Weiß ${R.rev.accuracy.w}, Schwarz ${R.rev.accuracy.b}. Wichtige Momente: ${key || 'keine großen Fehler'}.`;
    await Z.aiAsk('game', ctx, out);
  }
  el.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.ply) return go(+t.dataset.ply);
    if (t.dataset.nav) return go({ first: 0, prev: R.idx - 1, next: R.idx + 1, last: R.moves.length }[t.dataset.nav]);
    const a = t.dataset.rv;
    if (a === 'start') { R.mode = 'moves'; go(0); }
    else if (a === 'summary') { R.mode = 'summary'; side(); }
    else if (a === 'key') { const n = R.rev.plies.findIndex((p, i) => i + 1 > R.idx && KEY.has(p.cls)); if (n < 0) Z.toast('Keine weiteren wichtigen Momente.'); else { R.mode = 'moves'; go(n + 1); } }
    else if (a === 'retry') startRetry();
    else if (a === 'rnext') { retry.i++; retry.solved = false; retry.msg = null; loadRetry(); }
    else if (a === 'rshow') { const pl = R.rev.plies[retry.list[retry.i]]; B.arrows = [{ from: E.sqIdx(pl.best.slice(0, 2)), to: E.sqIdx(pl.best.slice(2, 4)), color: 'rgba(121,179,75,.85)' }]; B.render(); retry.msg = ['', `Der beste Zug war ${Z.fig(pl.bestSan)}.`]; retry.solved = true; side(); }
    else if (a === 'rend') { retry = null; B.flip = R.myColor === 'b'; drawBoard(); side(); }
    else if (a === 'ask') ask();
    else if (a === 'sum') summarize();
    else if (a === 'chat') { const box = $('#rv-chat', el); if (box && !box.firstChild) Z.mountCoachChat(box, () => reviewCtx(R.idx)); }
    else if (a === 'analyse') Z.openAnalysis({ startFen: R.startFen, moves: R.moves.slice(0, R.idx), variant: R.variant, title: R.title });
  });
  el._keys = e => { if (e.target.closest('input,textarea') || retry || !R.rev) return; if (e.key === 'ArrowRight') go(R.idx + 1); else if (e.key === 'ArrowLeft') go(R.idx - 1); else return; e.preventDefault(); };
  document.addEventListener('keydown', el._keys); Z._rvKeys = el._keys;
  drawBoard(); side();
  if (!R.rev) {
    const tok = ++reviewToken;
    runReview(R.startFen, R.moves, R.variant, (i, n) => { const pg = $('#rv-prog', el), tx = $('#rv-progtxt', el); if (pg) pg.style.width = (i / Math.max(1, n) * 100) + '%'; if (tx) tx.textContent = `Zug ${i} von ${n}`; }, () => tok !== reviewToken).then(rv => {
      if (!rv || tok !== reviewToken) return;
      rv.v = 2; R.rev = rv;
      if (R.gameId) { const g = S.games.find(x => x.id === R.gameId); if (g) { g.acc = rv.accuracy; g.review = { v: 2, engine: rv.engine, book: rv.book, plies: rv.plies.map(p => ({ san: p.san, uci: p.uci, cls: p.cls, best: p.best, bestSan: p.bestSan, evalAfter: p.evalAfter, side: p.side, good: p.good.slice(0, 6) })), accuracy: rv.accuracy, phases: rv.phases, est: rv.est }; Z.save(); } }
      drawBoard(); side();
    });
  }
}, leave() { reviewToken++; if (Z._rvKeys) document.removeEventListener('keydown', Z._rvKeys); } });

})(window.Z = window.Z || {});
