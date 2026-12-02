/* Zugzwang – playing: games vs bots, coach, friends, variants, drills, tournaments, TV */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S, TC = Z.TC;

let G = null, thinking = false, botReq = 0, ui = null;
Z.game = () => G;
const livePos = () => posAt(G.fens.length - 1);
function posAt(i) { const p = E.parseFEN(G.fens[i], G.variant); p.checks = checksAt(i); return p; }
function checksAt(i) { const c = { w: 0, b: 0 }; if (G.variant !== '3check') return c; const startTurn = E.parseFEN(G.startFen).turn; for (let k = 0; k < i; k++) { const s = G.moves[k].san; if (/[+#]$/.test(s)) { const mover = (k % 2 === 0) === (startTurn === 'w') ? 'w' : 'b'; c[mover]++; } } return c; }

Z.chess960 = () => {
  const r = new Array(8).fill(null), free = () => r.map((x, i) => x ? -1 : i).filter(i => i >= 0);
  const pick = arr => arr[Math.random() * arr.length | 0];
  r[pick([0, 2, 4, 6])] = 'b'; r[pick([1, 3, 5, 7])] = 'b';
  r[pick(free())] = 'q'; r[pick(free())] = 'n'; r[pick(free())] = 'n';
  const f = free(); r[f[0]] = 'r'; r[f[1]] = 'k'; r[f[2]] = 'r';
  const back = r.join('');
  return `${back}/pppppppp/8/8/8/8/PPPPPPPP/${back.toUpperCase()} w - - 0 1`;
};

/* ---------- start a game ---------- */
Z.newGame = (o) => {
  const variant = o.variant || 'standard';
  let startFen = o.startFen || (variant === 'chess960' ? Z.chess960() : variant === 'roulette' && Z.rouletteFen ? Z.rouletteFen() : E.START);
  const startTurn = E.parseFEN(startFen).turn;
  let myColor = o.color === 'random' || !o.color ? (Math.random() < 0.5 ? 'w' : 'b') : o.color;
  if (o.kind === 'local') myColor = startTurn;
  if (o.kind === 'drill') myColor = startTurn;
  G = { id: Date.now(), kind: o.kind || 'bot', opp: o.opp || 'local', tc: o.tc || 'none', variant: Z.engineVariant ? Z.engineVariant(variant) : (variant === 'chess960' ? 'standard' : variant), variantLabel: variant, startFen, myColor,
    fens: [startFen], moves: [], clocks: { w: TC[o.tc || 'none'].base, b: TC[o.tc || 'none'].base }, turnStart: null, over: null, view: null, botScore: 0, msg: '',
    drill: o.drill || null, tourney: o.tourney || null, coach: o.kind === 'coach' ? { msg: 'Viel Spaß! Ich schaue dir über die Schulter und sage dir nach jedem Zug, wie er war.', hist: [] } : null, online: o.online || null, oppName: o.oppName, oppRating: o.oppRating, rated: o.rated !== false };
  G.unrated = o.rated === false;
  thinking = false; botReq++;
  if (ui) ui.flip = myColor === 'b';
  S.active = G.kind === 'online' ? null : G; Z.save();
  Z.go('partie');
  maybeBot();
  return G;
};
Z.resumeGame = g => { G = g; G.view = null; if (G.turnStart != null) G.turnStart = Date.now(); setTimeout(maybeBot, 400); };

function clockLeft(c) { if (!G || !TC[G.tc].base) return Infinity; let ms = G.clocks[c]; if (!G.over && G.turnStart != null && livePos().turn === c) ms -= Date.now() - G.turnStart; return ms; }
Z.clockLeft = clockLeft;

function applyMove(u, fromRemote) {
  const pos = livePos(), m = E.fromUci(pos, u); if (!m) return false;
  const san = E.san(pos, m), tc = TC[G.tc];
  if (!fromRemote && tc.base && G.turnStart != null) { G.clocks[pos.turn] -= Date.now() - G.turnStart; G.clocks[pos.turn] += tc.inc; if (tc.perMove) G.clocks[pos.turn] = tc.base; }
  const np = E.play(pos, m);
  const prevFen = G.fens[G.fens.length - 1];
  G.fens.push(E.toFEN(np)); G.moves.push({ uci: u, san });
  if (!fromRemote) G.turnStart = Date.now();
  G.view = null; G.msg = ''; G.hint = null;
  Z.clack(!!m.cap);
  if (G.kind === 'coach' && pos.turn === G.myColor && !fromRemote) coachJudge(prevFen, u);
  const st = E.status(np);
  if (st === 'checkmate') endGame(pos.turn === 'w' ? '1-0' : '0-1', 'checkmate');
  else if (st === 'variant') endGame(E.variantWinner(np) === 'w' ? '1-0' : '0-1', 'variant');
  else if (st !== 'ongoing') endGame('½-½', st);
  else { const k = Z.shortKey(G.fens[G.fens.length - 1]); if (G.fens.filter(f => Z.shortKey(f) === k).length >= 3) endGame('½-½', 'threefold'); }
  if (G.kind === 'online' && !fromRemote && Z.online) Z.online.pushMove(G);
  if (G.kind !== 'online') { S.active = G.over ? null : G; Z.save(); }
  refresh();
  if (!G.over) maybeBot();
  // our turn again: fire the next queued premove
  if (!G.over && G.premoves && G.premoves.length && livePos().turn === G.myColor) setTimeout(runPremove, 60);
  return true;
}
/* ---------- premoves (several in a row) ---------- */
function rawMove(p, u) {
  const q = E.clone(p), from = E.sqIdx(u.slice(0, 2)), to = E.sqIdx(u.slice(2, 4)), pc = q.b[from];
  if (!pc) return q;
  if (E.typeOf(pc) === 'k' && Math.abs((to & 7) - (from & 7)) === 2) { const kside = (to & 7) > (from & 7); const rf = kside ? from + 3 : from - 4, rt = kside ? from + 1 : from - 1; q.b[rt] = q.b[rf]; q.b[rf] = 0; }
  q.b[to] = u[4] ? (pc < 'a' ? u[4].toUpperCase() : u[4]) : pc; q.b[from] = 0;
  if (E.typeOf(pc) === 'k') q.kings[E.colorOf(pc)] = to;
  return q;
}
const premovePos = () => { let p = livePos(); for (const u of G.premoves || []) p = rawMove(p, u); p.turn = G.myColor; p.ep = -1; return p; };
function premoveTargets(s) {
  const p = premovePos(); const out = new Set(E.legalMoves(p).filter(m => m.from === s).map(m => m.to));
  const pc = p.b[s];
  if (pc && E.typeOf(pc) === 'p') { const dir = G.myColor === 'w' ? -1 : 1, r = (s >> 3) + dir, f = s & 7; if (r >= 0 && r < 8) { if (f > 0) out.add(r * 8 + f - 1); if (f < 7) out.add(r * 8 + f + 1); } }
  // any square a piece could reach once the way is free (captures of own pieces later etc.)
  return [...out];
}
function runPremove() {
  if (!G || G.over || !G.premoves || !G.premoves.length || livePos().turn !== G.myColor) return;
  const u = G.premoves.shift(), p = livePos();
  const m = E.fromUci(p, u) || (u.length === 4 ? E.fromUci(p, u + 'q') : null);
  if (m) applyMove(E.uci(m)); else { G.premoves = []; G.msg = 'Premove war nicht mehr möglich.'; refresh(); }
}
Z.premoveCount = () => (G && G.premoves ? G.premoves.length : 0);
Z.applyRemoteMove = u => applyMove(u, true);

function maybeBot() {
  if (!G || G.over || G.review || ['local', 'online'].includes(G.kind)) return;
  const pos = livePos(); if (pos.turn === G.myColor) return;
  const bot = Z.botById(G.opp), id = ++botReq, gid = G.id, tc = TC[G.tc];
  let time = bot.time; if (tc.base) time = Math.min(time, Math.max(120, clockLeft(pos.turn) / 25 + tc.inc * 0.6));
  const opts = { depth: bot.depth, time, noise: pos.full <= 4 ? Math.max(bot.noise, 30) : bot.noise, blunder: bot.blunder, history: G.fens.map(Z.shortKey), variant: G.variant, checks: pos.checks };
  if (G.kind === 'drill') { opts.noise = 0; opts.blunder = 0; }
  thinking = true; refresh();
  const t0 = Date.now(), minDelay = tc.cat === 'bullet' ? 250 : tc.cat === 'blitz' ? 600 + Math.random() * 700 : 900 + Math.random() * 1400;
  const fenNow = G.fens[G.fens.length - 1];
  const useSF = bot.sf && G.variant === 'standard' && Z.sfAvailable();
  const ask = useSF ? Z.sf(fenNow, { movetime: Math.round(time), skill: bot.skill, lane: 'play' }).then(s => s && s.best ? { move: s.best, score: (s.lines[0].score) * (pos.turn === 'w' ? 1 : -1) } : Z.engine('play', { fn: 'search', fen: fenNow, opts: Object.assign({}, opts, { depth: 64, time: 1500 }) })) : Z.engine('play', { fn: 'search', fen: fenNow, opts });
  ask.then(r => {
    const wait = Math.max(0, minDelay - (Date.now() - t0));
    setTimeout(() => {
      if (id !== botReq || !G || G.id !== gid || G.over) return;
      thinking = false;
      if (r) { G.botScore = G.myColor === 'w' ? -r.score : r.score; applyMove(r.move); } else refresh();
    }, wait);
  });
}

function endGame(result, reason) {
  botReq++; thinking = false;
  const tc = TC[G.tc];
  if (tc.base && G.turnStart != null && reason !== 'timeout') { const t = livePos().turn; G.clocks[t] = clockLeft(t); }
  G.over = { result, reason };
  const score = result === '½-½' ? 0.5 : ((result === '1-0') === (G.myColor === 'w') ? 1 : 0);
  G.over.score = score;
  const op = Z.openingOf(G.moves.map(m => m.uci), G.startFen);
  const rec = { opening: op ? op[1] : null, id: G.id, date: Date.now(), kind: G.kind, opp: G.opp, tc: G.tc, myColor: G.myColor, result, reason, moves: G.moves.map(m => m.uci), startFen: G.startFen, variant: G.variantLabel };
  const ratedBot = !G.unrated && (G.kind === 'bot' || G.kind === 'tourney' || G.kind === 'royale') && G.variantLabel === 'standard' && G.startFen === E.START;
  if (ratedBot) {
    const bot = Z.botById(G.opp), cat = tc.cat, before = S.ratings[cat];
    const delta = Math.round(32 * (score - Z.expected(before, bot.elo)));
    S.ratings[cat] = Math.max(100, before + delta); S.rh[cat].push(S.ratings[cat]);
    G.over.delta = delta; G.over.after = S.ratings[cat]; G.over.cat = cat;
    rec.delta = delta; rec.rating = S.ratings[cat];
  }
  if (G.kind === 'online') { rec.oppName = G.oppName; rec.oppRating = G.oppRating; if (Z.online) { const d = Z.online.finish(G); if (d) { rec.delta = d.delta; rec.rating = d.after; G.over.delta = d.delta; G.over.after = d.after; G.over.cat = 'online'; } } }
  if (G.kind === 'drill') { const ok = G.drill.goal === 'win' ? score === 1 : score >= 0.5; G.over.drillOk = ok; if (ok) S.drills[G.drill.id] = true; }
  if (G.kind === 'tourney' && Z.tourResult) Z.tourResult(G.tourney, score);
  if (G.kind === 'royale' && Z.royaleResult) Z.royaleResult(score);
  if (ratedBot || G.kind === 'online' || G.kind === 'tourney') Z.addLeague(score === 1 ? 3 : score === 0.5 ? 1 : 0);
  S.games.unshift(rec); if (S.games.length > 300) S.games.pop();
  S.active = null; Z.markActive(); Z.save();
  Z.emit('gameEnd', rec);
  // background accuracy analysis
  if (G.moves.length >= 2 && Z.runGameReview) {
    const gref = G;
    G.over.analyzing = true;
    Z.runGameReview(G.startFen, rec.moves, G.variant, (i, n) => { if (G === gref) { G.over.prog = Math.round(i / Math.max(1, n) * 100); const pg = document.getElementById('end-prog'); if (pg) pg.style.width = G.over.prog + '%'; } }, null, 150).then(rv => {
      if (!rv) return; rec.acc = rv.accuracy; rec.review = Z.compactReview(rv); Z.save();
      if (G === gref) { G.over.acc = rv.accuracy; G.over.rev = rv; G.over.analyzing = false; refresh(); }
    });
  }
}
Z.endGame = (r, why) => { if (G && !G.over) { endGame(r, why); refresh(); } };

Z.openReview = g => {
  if (G && !G.over && !G.review) { Z.go('partie'); return; }
  const fens = [g.startFen || E.START], moves = []; let p = E.parseFEN(fens[0], g.variant === 'chess960' ? 'standard' : g.variant);
  for (const u of g.moves) { const m = E.fromUci(p, u); if (!m) break; moves.push({ uci: u, san: E.san(p, m) }); p = E.play(p, m); fens.push(E.toFEN(p)); }
  G = { id: g.id, kind: g.kind || 'bot', opp: g.opp, tc: g.tc, myColor: g.myColor, variant: g.variant === 'chess960' || !g.variant ? 'standard' : g.variant, variantLabel: g.variant || 'standard', startFen: fens[0], fens, moves, clocks: { w: 0, b: 0 }, turnStart: null, over: { result: g.result, reason: g.reason, delta: g.delta, after: g.rating, acc: g.acc, quiet: true }, view: null, review: true, oppName: g.oppName, oppRating: g.oppRating };
  Z.go('partie');
};

/* ---------- coach ---------- */
const CLS_TEXT = { bester: 'Bester Zug!', exzellent: 'Exzellent.', gut: 'Guter Zug.', ungenau: 'Ungenauigkeit.', fehler: 'Fehler.', patzer: 'Patzer!' };
function coachJudge(prevFen, played) {
  const gref = G;
  Z.engine('coach', { fn: 'scores', fen: prevFen, opts: { depth: 3, variant: G.variant } }).then(sc => {
    if (!sc || G !== gref || !G.coach) return;
    const best = sc[0], mine = sc.find(x => x.move === played) || best;
    const loss = Math.max(0, E.winPct(best.score) - E.winPct(mine.score));
    const cls = played === best.move || loss < 1 ? 'bester' : loss < 4 ? 'exzellent' : loss < 9 ? 'gut' : loss < 16 ? 'ungenau' : loss < 28 ? 'fehler' : 'patzer';
    const p = E.parseFEN(prevFen, G.variant); const bestSan = E.san(p, E.fromUci(p, best.move));
    let msg = CLS_TEXT[cls];
    if (['ungenau', 'fehler', 'patzer'].includes(cls)) msg += ` Besser war ${bestSan}.` + (mine.score < -200 && best.score > -100 ? ' Dein Zug lässt etwas hängen.' : '');
    else if (cls === 'bester') msg += ' Genau das hätte ich auch gespielt.';
    G.coach.msg = msg; G.coach.cls = cls; G.coach.hist.push({ ply: G.moves.length, cls, bestSan });
    refresh();
  });
}
async function coachTip() {
  if (!G || G.over) return;
  const sc = await Z.engine('coach', { fn: 'scores', fen: G.fens[G.fens.length - 1], opts: { depth: 2, variant: G.variant } });
  if (!sc || !sc.length) return;
  const m = sc[0].move;
  G.coach.arrow = [E.sqIdx(m.slice(0, 2)), E.sqIdx(m.slice(2, 4))];
  G.coach.msg = 'Schau dir den Pfeil an. Warum ist dieser Zug stark?';
  refresh();
}
async function coachAsk() {
  const out = $('#coach-ai'); if (!out) return;
  const sans = G.moves.map(m => m.san);
  await Z.aiAsk('position', { fen: G.fens[G.fens.length - 1], sans, myColor: G.myColor, startFen: G.startFen, variant: G.variant, lastMove: sans[sans.length - 1] }, out);
}
function takeback() {
  if (!G || G.over || thinking) return;
  let n = G.kind === 'local' ? 1 : (livePos().turn === G.myColor ? 2 : 1);
  n = Math.min(n, G.moves.length); if (!n) return;
  G.moves.splice(-n); G.fens.splice(-n); G.view = null; if (G.coach) { G.coach.msg = 'Zug zurückgenommen. Versuch es noch einmal.'; G.coach.arrow = null; }
  Z.save(); refresh(); maybeBot();
}

/* ---------- rendering ---------- */
function barHTML(color) {
  const pos = G ? posAt(G.view ?? G.fens.length - 1) : E.parseFEN(E.START);
  const cap = Z.captured(pos);
  let name, sub, glyph, tint;
  const isMe = G.kind === 'local' ? null : color === G.myColor;
  if (G.kind === 'local') { name = color === 'w' ? 'Weiß' : 'Schwarz'; sub = 'am selben Brett'; glyph = color === 'w' ? '♔' : '♚'; tint = '#c9d1db'; }
  else if (isMe) { name = esc(Z.online && G.kind === 'online' ? Z.online.myName() : S.name); sub = G.kind === 'online' ? (Z.online ? Z.online.myRating(TC[G.tc].cat) : '') : ['bot', 'tourney', 'royale'].includes(G.kind) && !G.unrated ? Z.ratingTxt(TC[G.tc].cat) : ''; glyph = '♙'; tint = '#c9d1db'; }
  else if (G.kind === 'online') { name = `<span data-uid="${esc(G.online && G.online.opp)}">${esc(G.oppName || 'Gegner')}</span>`; sub = G.oppRating || ''; glyph = '♟︎'; tint = '#c9d1db'; }
  else { const b = Z.botById(G.opp); name = b.name; sub = b.elo; glyph = b.glyph; tint = b.tint; }
  const adv = color === 'w' ? cap.diff : -cap.diff;
  const tcBase = TC[G.tc].base;
  const ms = G.review ? 0 : clockLeft(color);
  const running = !G.over && !G.review && G.turnStart != null && livePos().turn === color;
  const checks = G.variant === '3check' ? `<span class="chk-count">${'&#9679;'.repeat(pos.checks[color])}${'&#9675;'.repeat(Math.max(0, 3 - pos.checks[color]))}</span>` : '';
  return `${Z.avatar(glyph, tint)}<div class="pinfo"><div class="pname">${name} <small class="num">${sub !== '' && sub != null ? (typeof sub === 'number' ? '(' + sub + ')' : sub) : ''}</small>${checks}</div><div class="caps">${cap[color]}${adv > 0 ? `<em>+${adv}</em>` : ''}</div></div><div class="clock num ${running ? 'run' : ''} ${ms < 20000 ? 'low' : ''}" data-c="${color}" ${tcBase && !G.review ? '' : 'hidden'}>${Z.fmtClock(ms)}</div>`;
}
function statusText() {
  const live = livePos(), bot = Z.botById(G.opp);
  if (G.over) return [(G.over.result === '½-½' ? 'Remis' : G.over.result === '1-0' ? 'Weiß gewinnt' : 'Schwarz gewinnt') + ' · ' + Z.REASON[G.over.reason], ''];
  if (G.kind === 'local') return [(live.turn === 'w' ? 'Weiß' : 'Schwarz') + ' ist am Zug', ''];
  if (G.kind === 'online') return live.turn === G.myColor ? ['Du bist am Zug', ''] : ['Gegner ist am Zug …', 'think'];
  if (thinking) return [`${bot.name} denkt nach …`, 'think'];
  return ['Du bist am Zug', ''];
}
function movesHTML(viewIdx) {
  let rows = '';
  const startBlack = E.parseFEN(G.startFen).turn === 'b';
  const list = startBlack ? [null].concat(G.moves) : G.moves;
  const marks = G.over && G.over.analysis ? G.over.analysis : null;
  const startFull = E.parseFEN(G.startFen).full;
  for (let i = 0; i < list.length; i += 2) {
    const cell = (mv, ply) => mv ? `<button type="button" data-ply="${ply}" class="${viewIdx === ply ? 'cur' : ''}">${Z.fig(mv.san)}</button>` : '<span></span>';
    const off = startBlack ? 0 : 1;
    rows += `<div class="row"><span class="n">${startFull + i / 2}.</span>${cell(list[i], i + off - (startBlack ? 0 : 0))}${cell(list[i + 1], i + 1 + off - (startBlack ? 0 : 0))}</div>`;
  }
  return rows || '<div class="note" style="padding:12px">Noch keine Züge.</div>';
}
let lastOpening = null;
function openingHTML(viewIdx) {
  const o = Z.openingOf(G.moves.slice(0, viewIdx).map(m => m.uci), G.startFen);
  if (!o) return G.moves.length && G.startFen === E.START ? '<div class="opening muted"><span class="eco">–</span>Unbekannte Eröffnung</div>' : '';
  const fresh = G.view == null && lastOpening !== o[1] && lastOpening !== null; lastOpening = o[1];
  return `<div class="opening ${fresh ? 'fresh' : ''}"><span class="eco">${o[0]}</span><span>${esc(o[1])}</span></div>`;
}
function titleOf() {
  const vl = Z.VARIANTS.find(v => v.id === G.variantLabel);
  if (G.kind === 'local') return 'Freund am Brett';
  if (G.kind === 'online') return 'Online-Partie';
  if (G.kind === 'drill') return G.drill.title;
  if (G.kind === 'royale') return 'Battle Royale · gegen ' + Z.botById(G.opp).name;
  if (G.kind === 'tourney') return 'Turnierpartie · Runde ' + (G.tourney.round + 1);
  const b = Z.botById(G.opp); return (G.kind === 'coach' ? 'Training mit ' : 'Gegen ') + b.name + (vl && vl.id !== 'standard' ? ' · ' + vl.name : '');
}
const BOT_LINES = {
  kiesel: { start: ['Ich zieh einfach mal irgendwas. Zurücknehmen ist erlaubt!', 'Schach ist lustig! Wo war nochmal der Springer?'], cap: ['Hoppla, die gehörte mir!', 'Oh nein, meine Figur!'], take: ['Hihi, erwischt!', 'Die nehme ich mal mit.'], check: ['Uiii, Schach!', 'Achtung, dein König!'], win: ['Das sieht gut aus für mich!'], lose: ['Das läuft nicht so gut für mich …'] },
  benno: { start: ['Ich versuche ohne Zurücknehmen zu spielen, aber du darfst gerne!', 'Na dann, zeig mal, was du kannst.'], cap: ['Mist, das habe ich übersehen.', 'Hm, das war nicht geplant.'], take: ['Danke für die Figur!', 'Die schnapp ich mir.'], check: ['Schach! Pass auf.'], win: ['Ich glaube, das wird mein Tag.'], lose: ['Puh, du spielst stark heute.'] },
  sina: { start: ['Ich bin bereit. Zeig mir deine beste Eröffnung!', 'Viel Erfolg, ich schenke dir nichts.'], cap: ['Gut gesehen.', 'Okay, das war clever.'], take: ['Eine Figur mehr für mich.', 'Das war ungedeckt.'], check: ['Schach.'], win: ['Meine Stellung gefällt mir.'], lose: ['Respekt, das war gut gespielt.'] },
  leo: { start: ['Ich rechne gern. Mal sehen, ob du mithältst.', 'Vier Züge im Voraus, mindestens.'], cap: ['Interessant.', 'Das habe ich einkalkuliert. Glaube ich.'], take: ['Ein kleiner Gewinn.', 'Das hat sich gelohnt.'], check: ['Schach. Was jetzt?'], win: ['Die Rechnung geht auf.'], lose: ['Du überraschst mich.'] },
  dora: { start: ['Keine Geschenke heute.', 'Ich bin bereit, wenn du es bist.'], cap: ['Hm.', 'Das war präzise.'], take: ['Danke.', 'Gelesen und bestraft.'], check: ['Schach.'], win: ['Das ist entschieden.'], lose: ['Beeindruckend.'] },
  titan: { start: ['Ich bin die volle Engine. Viel Glück.', 'Bereit für eine Herausforderung?'], cap: ['Notiert.'], take: ['Material ist Material.'], check: ['Schach.'], win: ['Die Bewertung spricht für mich.'], lose: ['Ein seltener Moment.'] },
  stockfish: { start: ['…', 'Bereit.'], cap: ['Erwartet.'], take: ['+1'], check: ['Schach.'], win: ['Gewinnstellung.'], lose: ['Unerwartet.'] }
};
BOT_LINES['sf-club'] = BOT_LINES.stockfish;
function botLine() {
  if (Z.botComment && G.moves.length && !G.msg) { const c = Z.botComment(G); if (c) return c; }
  const L = BOT_LINES[G.opp] || BOT_LINES.sina, n = G.moves.length;
  const seed = (G.id + n) % 7, pk = a => a[seed % a.length];
  if (!n) return pk(L.start);
  if (G.msg) return G.msg;
  const last = G.moves[n - 1], botMoved = (n % 2 === 1) === (E.parseFEN(G.startFen).turn !== G.myColor);
  if (/[+#]$/.test(last.san) && botMoved) return pk(L.check);
  if (last.san.includes('x')) return pk(botMoved ? L.take : L.cap);
  if (G.botScore > 300) return pk(L.win);
  if (G.botScore < -300) return pk(L.lose);
  return pk(L.start);
}
async function botHint() {
  if (!G || G.over) return;
  const sc = await Z.engine('coach', { fn: 'scores', fen: G.fens[G.fens.length - 1], opts: { depth: 3, variant: G.variant } });
  if (!sc || !sc.length) return;
  G.hint = [E.sqIdx(sc[0].move.slice(0, 2)), E.sqIdx(sc[0].move.slice(2, 4))];
  if (G.kind !== 'coach' && !G.unrated && G.kind !== 'local') { G.unrated = true; G.msg = 'Tipp benutzt: Diese Partie ist jetzt ungewertet.'; }
  refresh();
}
function botPanelHTML() {
  const viewIdx = G.view ?? G.fens.length - 1, bot = Z.botById(G.opp);
  const op = Z.openingOf(G.moves.slice(0, viewIdx).map(m => m.uci), G.startFen);
  const [status, cls] = statusText();
  return `<div class="card bot-panel">
    <div class="bp-title">&#129302; ${G.kind === 'royale' ? 'Battle Royale' : G.kind === 'tourney' ? 'Turnierpartie' : 'Spiel vs. Bots'}</div>
    <div class="bp-talk">${Z.avatar(bot.glyph, bot.tint, 'big')}<div class="bubble"><p>${esc(botLine())}</p></div></div>
    <div class="bp-status ${cls}"><span class="dotp"></span>${status}</div>
    <div class="bp-opening"><span>${op ? esc(op[1]) : G.moves.length ? 'Unbekannte Eröffnung' : 'Grundstellung'}</span><span class="bp-ico"><button type="button" data-act="explore" title="Im Eröffnungs-Explorer ansehen" aria-label="Eröffnung erkunden">&#128214;</button><button type="button" data-act="analyse" title="Analysieren" aria-label="Analysieren">&#129517;</button></span></div>
    <div class="moves bp-moves">${movesHTML(viewIdx)}</div>
    ${Z.chatHTML ? Z.chatHTML(G) : ''}
    <div class="bp-bar"><button type="button" class="bp-btn" data-act="resign" title="Aufgeben" aria-label="Aufgeben">&#9873;</button><button type="button" class="bp-btn" data-act="takeback" title="Zug zurücknehmen" aria-label="Zug zurücknehmen">&#8630;</button><button type="button" class="bp-btn" data-act="hint" title="Tipp" aria-label="Tipp">&#128161;</button></div>
    <div class="bp-small"><button type="button" data-act="pgn" title="PGN kopieren" aria-label="Teilen">&#128279;</button><button type="button" data-act="dlpgn" title="PGN herunterladen" aria-label="Herunterladen">&#11015;</button><button type="button" data-act="flip" title="Brett drehen" aria-label="Brett drehen">&#8645;</button><button type="button" data-act="draw" title="Remis anbieten" aria-label="Remis anbieten">&#189;</button><button type="button" data-act="settings" title="Einstellungen" aria-label="Einstellungen">&#9881;</button><span class="bp-nav"><button type="button" data-nav="prev" aria-label="Zug zurück">&lsaquo;</button><button type="button" data-nav="next" aria-label="Zug vor">&rsaquo;</button></span></div>
  </div>`;
}
function sideHTML() {
  if (['bot', 'royale', 'tourney'].includes(G.kind) && !G.review && !G.over) return botPanelHTML();
  const viewIdx = G.view ?? G.fens.length - 1;
  const [status, cls] = statusText();
  const canTakeback = !G.over && !G.review && (G.kind === 'coach' || G.kind === 'local' || G.kind === 'drill');
  let actions;
  if (G.over || G.review) actions = `<div class="actions"><button class="btn primary" data-act="rematch" type="button">${G.kind === 'drill' ? 'Noch einmal' : G.kind === 'online' ? 'Zur Lobby' : 'Revanche'}</button><button class="btn" data-act="new" type="button">Neue Partie</button></div><button class="btn" data-act="analyse" type="button">Partie analysieren</button>`;
  else actions = `<div class="actions"><button class="btn" data-act="draw" type="button">Remis anbieten</button><button class="btn danger" data-act="resign" type="button">Aufgeben</button></div>${canTakeback ? '<button class="btn" data-act="takeback" type="button">Zug zurücknehmen</button>' : ''}`;
  const coach = G.coach && !G.review ? `<div class="coach ${G.coach.cls || ''}"><div class="coach-head">${Z.avatar(Z.COACH.glyph, Z.COACH.tint)}<b>Coach Mila</b></div><p>${esc(G.coach.msg)}</p><div class="actions"><button class="btn" data-act="tip" type="button">Tipp zeigen</button><button class="btn" data-act="ask" type="button">Stellung erklären</button></div><p class="note" id="coach-ai"></p><button class="btn tiny" data-act="coachchat" type="button">&#128172; Springi eine Frage stellen</button><div id="coach-chat"></div></div>` : '';
  const drill = G.kind === 'drill' ? `<div class="note">Ziel: <b>${G.drill.goal === 'win' ? 'Gewinne die Partie' : 'Halte das Remis'}</b>. ${esc(G.drill.hint)}</div>` : '';
  const vinfo = G.variantLabel !== 'standard' ? `<div class="note">${esc((Z.VARIANTS.find(v => v.id === G.variantLabel) || {}).desc || '')}</div>` : '';
  const online = G.kind === 'online' && G.online && G.online.drawOffer && G.online.drawOffer !== G.myColor && !G.over ? `<div class="status"><span class="dotp"></span>Dein Gegner bietet Remis an. <button class="btn tiny" data-act="acceptdraw" type="button">Annehmen</button></div>` : '';
  const acc = G.over && G.over.acc ? `<div class="accrow"><div><span class="eyebrow">Genauigkeit Weiß</span><b class="num">${G.over.acc.w ?? '–'}</b></div><div><span class="eyebrow">Genauigkeit Schwarz</span><b class="num">${G.over.acc.b ?? '–'}</b></div></div>` : '';
  return `<div class="card">
    <div><div class="eyebrow">${TC[G.tc].label} · ${{ online: 'Online', bot: 'Gegen Bot', coach: 'Coach', local: 'Lokal', tourney: 'Turnier', drill: 'Übung', royale: 'Battle Royale' }[G.kind]}${G.review ? ' · Rückblick' : ''}</div><h2 style="margin-top:4px">${esc(titleOf())}</h2></div>
    ${openingHTML(viewIdx)}
    <div class="status ${cls}" aria-live="polite"><span class="dotp"></span>${status}</div>
    ${online}${drill}${vinfo}${Z.chatHTML && G.kind === 'online' ? Z.chatHTML(G) : ''}
    ${G.msg ? `<div class="note">${esc(G.msg)}</div>` : ''}
    ${coach}
    ${acc}
    <div class="moves">${movesHTML(viewIdx)}</div>
    <div class="navbtns"><button class="btn" data-nav="first" type="button" aria-label="Zum Anfang">&laquo;</button><button class="btn" data-nav="prev" type="button" aria-label="Zug zurück">&lsaquo;</button><button class="btn" data-nav="next" type="button" aria-label="Zug vor">&rsaquo;</button><button class="btn" data-nav="last" type="button" aria-label="Zum aktuellen Zug">&raquo;</button></div>
    ${actions}
    <div class="actions"><button class="btn" data-act="flip" type="button">Brett drehen</button><button class="btn" data-act="pgn" type="button">PGN kopieren</button></div>
  </div>`;
}
function resultHTML() {
  if (!G || !G.over || G.over.quiet || G.over.dismissed) return '';
  const o = G.over, bot = Z.botById(G.opp);
  const oppName = G.kind === 'online' ? (G.oppName || 'Gegner') : G.kind === 'local' ? null : bot ? bot.name : 'Gegner';
  let title, icon = '&#127942;';
  if (G.kind === 'local') title = o.result === '½-½' ? 'Remis' : (o.result === '1-0' ? 'Weiß gewinnt' : 'Schwarz gewinnt');
  else if (G.kind === 'drill') title = o.drillOk ? 'Übung geschafft' : 'Noch nicht geschafft';
  else if (o.score === 1) title = `Du hast ${esc(oppName)} geschlagen!`;
  else if (o.score === 0) { title = `${esc(oppName)} hat gewonnen`; icon = '&#129309;'; }
  else { title = 'Remis'; icon = '&#189;'; }
  const why = ({ checkmate: 'Durch Schachmatt', resign: 'Durch Aufgabe', timeout: 'Durch Zeitüberschreitung', stalemate: 'Durch Patt', threefold: 'Durch Stellungswiederholung', insufficient: 'Ungenügendes Material', fifty: '50-Züge-Regel', agreement: 'Durch Vereinbarung', variant: 'Variantenziel erreicht' })[o.reason] || '';
  const me = G.kind === 'local' ? null : G.myColor;
  let bubble = 'Ich schaue mir deine Partie an …', chips = '';
  if (o.rev) {
    bubble = Z.reviewSentence(o.rev, me, o.result, o.reason, oppName, { w: 'Weiß', b: 'Schwarz' });
    const c = Z.countCls(o.rev, me || undefined);
    chips = [['grossartig', 'großartig'], ['bester', 'am besten'], ['exzellent', 'exzellent']].map(([k, n]) => `<div class="end-chip"><b><i class="clsb" style="background:${Z.CLS[k].color}">${Z.CLS[k].sym}</i> ${c[k] || 0}</b><small style="color:${Z.CLS[k].color}">${n}</small></div>`).join('');
  } else if (o.analyzing) chips = `<div class="end-prog"><div class="progress"><i id="end-prog" style="width:${o.prog || 0}%"></i></div><small class="note">Analyse läuft …</small></div>`;
  const rate = o.delta != null ? `<div class="end-rate">${o.cat === 'online' ? 'Online-' + (Z.CAT[TC[G.tc].cat] || 'Wertung') : (Z.CAT[o.cat] || 'Wertung') + '-Wertung'}: <b class="num">${o.after}</b> <span class="delta ${o.delta > 0 ? 'pos' : o.delta < 0 ? 'neg' : 'zero'}">${o.delta > 0 ? '+' : ''}${o.delta}</span></div>` : '';
  const again = G.kind === 'drill' ? 'Noch einmal' : G.kind === 'online' ? 'Zur Lobby' : 'Revanche';
  const other = G.kind === 'online' ? 'Neue Partie' : G.kind === 'local' ? 'Neue Partie' : 'Neuer Bot';
  return `<div class="result"><div class="end-card" role="dialog" aria-label="Partieende"><button class="end-x" type="button" data-act="dismiss" aria-label="Schließen">&#10005;</button><h2><span>${icon}</span> ${title}</h2><div class="why">${why}</div><div class="rv-head">${Z.coachFace()}<div class="bubble"><p>${esc(bubble)}</p></div></div><div class="end-chips">${chips}</div>${rate}<button class="btn primary big wide" data-act="analyse" type="button">&#9733; Partieanalyse</button><div class="row2"><button class="btn" data-act="new" type="button">${other}</button><button class="btn" data-act="rematch" type="button">${again}</button></div></div></div>`;
}
function resultHTML_old() {
  if (!G || !G.over || G.over.quiet || G.over.dismissed) return '';
  const o = G.over;
  let title;
  if (G.kind === 'local') title = o.result === '½-½' ? 'Remis' : (o.result === '1-0' ? 'Weiß gewinnt' : 'Schwarz gewinnt');
  else if (G.kind === 'drill') title = o.drillOk ? 'Übung geschafft' : 'Noch nicht geschafft';
  else title = o.score === 1 ? 'Du hast gewonnen' : o.score === 0 ? 'Du hast verloren' : 'Remis';
  const rate = o.delta != null ? `<div><div class="eyebrow">${o.cat === 'online' ? 'Online-Wertung' : Z.CAT[o.cat]}</div><div class="rate num">${o.after}<small class="delta ${o.delta > 0 ? 'pos' : o.delta < 0 ? 'neg' : 'zero'}">${o.delta > 0 ? '+' : ''}${o.delta}</small></div></div>` : '';
  const acc = o.acc ? `<div class="note">Genauigkeit: <b class="num">${G.myColor === 'w' ? o.acc.w : o.acc.b}</b> (Gegner <span class="num">${G.myColor === 'w' ? o.acc.b : o.acc.w}</span>)</div>` : (G.moves.length >= 2 ? '<div class="note">Genauigkeit wird berechnet …</div>' : '');
  return `<div class="result"><div class="result-card" role="dialog" aria-label="Partieende"><h2>${title}</h2><div class="why">${o.result} · ${Z.REASON[o.reason]}</div>${rate}${acc}<div class="row2"><button class="btn primary" data-act="rematch" type="button">${G.kind === 'drill' ? 'Noch einmal' : G.kind === 'online' ? 'Zur Lobby' : 'Revanche'}</button><button class="btn" data-act="analyse" type="button">Analysieren</button></div><button class="btn" data-act="dismiss" type="button">Brett ansehen</button></div></div>`;
}
function refresh() {
  if (!ui || Z.current() !== 'partie' || !G) return;
  const viewIdx = G.view ?? G.fens.length - 1;
  const pos = posAt(viewIdx);
  const last = viewIdx > 0 ? Z.lastOf(G.moves[viewIdx - 1].uci) : null;
  ui.board.fog = G.variantLabel === 'fog' && !G.over && !G.review && G.kind !== 'local' ? G.myColor : null;
  ui.board.arrows = G.coach && G.coach.arrow && G.view == null ? [{ from: G.coach.arrow[0], to: G.coach.arrow[1] }] : G.hint && G.view == null ? [{ from: G.hint[0], to: G.hint[1] }] : [];
  const pms = G.view == null && !G.over && G.premoves && G.premoves.length ? G.premoves : null;
  const shown = pms ? (() => { const p = premovePos(); p.turn = livePos().turn; return p; })() : pos;
  ui.board.marks = {}; if (pms) for (const u of pms) { ui.board.marks[E.sqIdx(u.slice(0, 2))] = 'pm'; ui.board.marks[E.sqIdx(u.slice(2, 4))] = 'pm'; }
  if (ui.board.pos && E.toFEN(ui.board.pos) === E.toFEN(shown) && ui.board.sel >= 0) { ui.board.last = last; ui.board.render(); }
  else ui.board.set(shown, last);
  ui.board.flip = ui.flip; ui.board.render();
  const topC = ui.flip ? 'w' : 'b', botC = ui.flip ? 'b' : 'w';
  ui.top.innerHTML = barHTML(topC); ui.bot.innerHTML = barHTML(botC);
  ui.result.innerHTML = resultHTML();
  ui.side.innerHTML = sideHTML();
  const cur = ui.side.querySelector('.moves .cur'); const mv = ui.side.querySelector('.moves');
  if (cur && mv) mv.scrollTop = cur.offsetTop - mv.clientHeight / 2;
  if (G.kind === 'online' && Z.online) Z.online.fillNames(ui.top);
}
Z.refreshGame = refresh;
function navTo(i) { const n = G.fens.length - 1; i = Math.max(0, Math.min(n, i)); G.view = i === n ? null : i; refresh(); }

Z.view('partie', {
  title: 'Partie', group: 'spielen', noHead: true,
  render(root) {
    if (!G) {
      root.appendChild(Z.h(`<div class="card empty"><b>Keine laufende Partie</b>Wähle einen Gegner, um zu beginnen.<div class="actions" style="max-width:420px;margin:16px auto 0"><a class="btn primary" href="#bots">Gegen Bots</a><a class="btn" href="#online">Online spielen</a></div></div>`));
      return;
    }
    const el = Z.h(`<div class="play"><div class="boardcol"><div class="pbar" id="bar-top"></div><div class="boardbox"><div id="play-board"></div><div id="result-slot"></div></div><div class="pbar" id="bar-bot"></div></div><div class="side" id="play-side"></div></div>`);
    root.appendChild(el);
    const board = Z.makeBoard($('#play-board', el));
    ui = { board, top: $('#bar-top', el), bot: $('#bar-bot', el), side: $('#play-side', el), result: $('#result-slot', el), flip: ui ? ui.flip : G.myColor === 'b' };
    if (ui.flip === undefined) ui.flip = G.myColor === 'b';
    ui.flip = G.kind === 'local' ? (ui.flip || false) : (G._flip ?? G.myColor === 'b');
    board.interactive = () => !!G && !G.over && !G.review && G.view == null && !thinking && (G.kind === 'local' || livePos().turn === G.myColor);
    board.premoveOK = () => !!G && !G.over && !G.review && G.view == null && ['bot', 'online', 'royale', 'tourney', 'coach'].includes(G.kind) && livePos().turn !== G.myColor && S.feel && S.feel.premove !== false && (G.premoves || []).length < 6;
    board.pmColor = G.myColor;
    board.pmTargets = s => premoveTargets(s);
    board.onPremove = (from, to) => {
      G.premoves = G.premoves || [];
      const p = premovePos(); const pc = p.b[from]; let u = E.sqName(from) + E.sqName(to);
      if (pc && E.typeOf(pc) === 'p' && ((to >> 3) === 0 || (to >> 3) === 7)) u += 'q';
      G.premoves.push(u); Z.clack(false); refresh();
      if (livePos().turn === G.myColor) runPremove();
    };
    board.onPremoveCancel = () => { if (G && G.premoves && G.premoves.length) { G.premoves = []; refresh(); } };
    board.onMove = u => { if (board.interactive()) { if (G.coach) G.coach.arrow = null; (Z.confirmGate || ((x, f) => f()))(u, () => applyMove(u)); } };
    const onClick = e => {
      const t = e.target.closest('button'); if (!t || !G) return;
      if (t.dataset.ply) return navTo(+t.dataset.ply);
      if (t.dataset.nav) { const n = G.fens.length - 1, v = G.view ?? n; return navTo({ first: 0, prev: v - 1, next: v + 1, last: n }[t.dataset.nav]); }
      const act = t.dataset.act;
      if (act === 'flip') { ui.flip = !ui.flip; G._flip = ui.flip; refresh(); }
      else if (act === 'pgn') { const pgn = Z.movesToPgn(G.moves.map(m => m.uci), G.startFen, { Result: G.over ? G.over.result : '*' }); copyText(pgn, t); }
      else if (act === 'dismiss') { G.over.dismissed = true; refresh(); }
      else if (act === 'analyse') Z.openAnalysis({ startFen: G.startFen, moves: G.moves.map(m => m.uci), variant: G.variant, gameId: G.id, review: true, title: 'Partieanalyse' });
      else if (act === 'hint') botHint();
      else if (act === 'dlpgn') Z.downloadText('zugzwang-partie.pgn', Z.movesToPgn(G.moves.map(m => m.uci), G.startFen, { Result: G.over ? G.over.result : '*' }));
      else if (act === 'settings') Z.go('einstellungen');
      else if (act === 'explore') { Z.explorerLine = (() => { let p = E.parseFEN(G.startFen); return G.moves.map(m => { const mv = E.fromUci(p, m.uci); const s = E.san(p, mv).replace(/[+#]/g, ''); p = E.play(p, mv); return s; }); })(); Z.go('explorer'); }
      else if (act === 'rematch') {
        if (G.kind === 'online') return Z.go('online');
        if (G.kind === 'drill') return Z.newGame({ kind: 'drill', opp: G.drill.bot, drill: G.drill, startFen: G.drill.fen, tc: 'none' });
        if (G.kind === 'tourney') return Z.go('turniere');
        if (G.kind === 'royale') return Z.go('royale');
        Z.newGame({ kind: G.kind, opp: G.opp, tc: G.tc, color: G.kind === 'local' ? 'w' : (G.myColor === 'w' ? 'b' : 'w'), variant: G.variantLabel });
      }
      else if (act === 'new') Z.go(G.kind === 'online' ? 'online' : G.kind === 'coach' ? 'coach' : G.kind === 'drill' ? 'endspiele' : 'bots');
      else if (act === 'takeback') { if (G.kind !== 'coach' && G.kind !== 'local' && G.kind !== 'drill' && !G.unrated) { G.unrated = true; G.msg = 'Zurückgenommen: Diese Partie ist jetzt ungewertet.'; } takeback(); }
      else if (act === 'tip') coachTip();
      else if (act === 'ask') coachAsk();
      else if (act === 'coachchat') { const box = document.getElementById('coach-chat'); if (box && !box.firstChild) Z.mountCoachChat(box, () => ({ fen: G.fens[G.fens.length - 1], sans: G.moves.map(m => m.san), myColor: G.myColor, startFen: G.startFen, variant: G.variant })); }
      else if (act === 'acceptdraw') { if (Z.online) Z.online.acceptDraw(G); }
      else if (act === 'resign') Z.twoStep(t, 'Wirklich aufgeben?', () => {
        const loser = G.kind === 'local' ? livePos().turn : G.myColor;
        if (G.kind === 'online' && Z.online) Z.online.resign(G, loser);
        else { endGame(loser === 'w' ? '0-1' : '1-0', 'resign'); refresh(); }
      });
      else if (act === 'draw') {
        if (G.kind === 'local') { endGame('½-½', 'agreement'); return refresh(); }
        if (G.kind === 'online') { if (Z.online) Z.online.offerDraw(G); G.msg = 'Remis angeboten.'; return refresh(); }
        const bot = Z.botById(G.opp);
        if (G.moves.length < 10) G.msg = `${bot.name} möchte noch weiterspielen.`;
        else if (G.botScore < -120 || (G.moves.length > 60 && Math.abs(G.botScore) < 40)) { endGame('½-½', 'agreement'); }
        else G.msg = `${bot.name} lehnt das Remis ab.`;
        refresh();
      }
    };
    ui.side.addEventListener('click', onClick); ui.result.addEventListener('click', onClick);
    refresh();
  },
  leave() { }
});
function copyText(txt, btn) {
  const done = ok => { if (btn) { const o = btn.textContent; btn.textContent = ok ? 'Kopiert' : 'Kopieren nicht möglich'; setTimeout(() => btn.textContent = o, 1500); } };
  try { navigator.clipboard.writeText(txt).then(() => done(true), () => fallback()); } catch (e) { fallback(); }
  function fallback() { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } ta.remove(); done(ok); }
}
Z.copyText = copyText;

document.addEventListener('keydown', e => {
  if (Z.current() !== 'partie' || !G || e.target.closest('input,textarea')) return;
  const n = G.fens.length - 1, v = G.view ?? n;
  if (e.key === 'ArrowLeft') navTo(v - 1); else if (e.key === 'ArrowRight') navTo(v + 1); else if (e.key === 'ArrowUp') navTo(0); else if (e.key === 'ArrowDown') navTo(n); else return;
  e.preventDefault();
});
setInterval(() => {
  if (!G || G.over || G.review || !TC[G.tc].base || G.turnStart == null) return;
  const t = livePos().turn, ms = clockLeft(t);
  if (ms <= 0) {
    if (G.kind === 'online') { if (Z.online) Z.online.flag(G, t); return; }
    G.clocks[t] = 0; endGame(t === 'w' ? '0-1' : '1-0', 'timeout'); Z.save(); refresh(); return;
  }
  if (Z.current() !== 'partie') return;
  const el = document.querySelector(`.clock[data-c="${t}"]`); if (el) { el.textContent = Z.fmtClock(ms); el.classList.toggle('low', ms < 20000); }
}, 100);
setInterval(() => { if (G && !G.over && !G.review && G.kind !== 'online') { S.active = G; Z.save(); } }, 3000);

/* ---------- setup screens ---------- */
function setupView(kind) {
  return function (root) {
    const st = { opp: kind === 'coach' ? 'coach' : (Z.lastOpp || 'sina'), tc: kind === 'varianten' ? 'none' : (S.homeTc || '10'), color: 'random', variant: kind === 'varianten' ? 'koth' : 'standard' };
    if (kind === 'coach') st.tc = 'none';
    const el = Z.h('<div class="play"><div class="boardcol"><div id="setup-board"></div></div><div class="side"><div class="card" id="setup"></div></div></div>');
    root.appendChild(el);
    const B = Z.makeBoard($('#setup-board', el));
    if (S.customElo == null) S.customElo = Math.round((S.ratings[TC[S.homeTc || '10'].cat] || 800) / 50) * 50;
    const eloLabel = e => e < 400 ? 'Anfänger' : e < 800 ? 'Einsteiger' : e < 1200 ? 'Vereinsspieler' : e < 1600 ? 'Fortgeschritten' : e < 2000 ? 'Experte' : e < 2400 ? 'Meister' : e < 2800 ? 'Großmeister' : 'Weltspitze';
    const eloSlider = () => { const b = Z.customBot(S.customElo), on = st.opp === b.id; return `<div class="elo-card ${on ? 'on' : ''}"><div class="spread"><b>&#127917; Eigener Bot</b><span class="elo-val"><b class="num" id="elo-num">${S.customElo}</b> Elo</span></div><input type="range" id="elo-range" min="50" max="3000" step="50" value="${S.customElo}" aria-label="Spielstärke des Bots in Elo"><div class="elo-scale"><span>50</span><span>1000</span><span>2000</span><span>3000</span></div><div class="spread"><small class="note" id="elo-desc">${eloLabel(S.customElo)} · ${esc(b.blurb)}</small><button type="button" class="btn ${on ? '' : 'primary'} tiny" data-opp="${b.id}" id="elo-pick">${on ? 'Ausgewählt &#10003;' : 'Diesen Bot wählen'}</button></div></div>`; };
    el.addEventListener('input', e => {
      if (e.target.id !== 'elo-range') return;
      S.customElo = +e.target.value; const b = Z.customBot(S.customElo);
      $('#elo-num', el).textContent = S.customElo; $('#elo-desc', el).textContent = eloLabel(S.customElo) + ' · ' + b.blurb;
      const pick = $('#elo-pick', el); pick.dataset.opp = b.id; st.opp = b.id; pick.textContent = 'Ausgewählt \u2713'; pick.classList.remove('primary');
      el.querySelector('.elo-card').classList.add('on'); el.querySelectorAll('.bots .bot').forEach(x => x.classList.remove('on'));
    });
    el.addEventListener('change', e => { if (e.target.id === 'elo-range') { Z.save(); draw(); } });
    const draw = () => {
      const fen = st.variant === 'chess960' ? (st.fen960 = st.fen960 || Z.chess960()) : E.START;
      B.flip = st.color === 'b'; B.set(E.parseFEN(fen));
      const bots = (kind === 'coach' ? [Z.COACH] : Z.BOTS).map(b => `<button type="button" class="bot ${st.opp === b.id ? 'on' : ''}" data-opp="${b.id}">${Z.avatar(b.glyph, b.tint)}<div><strong>${b.name} <span class="note num">${b.elo}</span></strong><small>${b.blurb}</small></div></button>`).join('')
        + (kind === 'coach' ? '' : `<button type="button" class="bot ${st.opp === 'local' ? 'on' : ''}" data-opp="local">${Z.avatar('&#9812;')}<div><strong>Freund am Brett</strong><small>Zwei Spieler, ein Gerät. Nicht gewertet.</small></div></button>`);
      const vsel = kind === 'varianten' ? `<div class="label-row"><div class="eyebrow">Variante</div><div class="bots">${Z.VARIANTS.filter(v => v.id !== 'standard').map(v => `<button type="button" class="bot ${st.variant === v.id ? 'on' : ''}" data-variant="${v.id}"><span class="avatar">${v.icon || { chess960: '&#9860;', koth: '&#9812;', '3check': '3' }[v.id] || '&#9823;'}</span><div><strong>${v.name}</strong><small>${v.desc}</small></div></button>`).join('')}</div></div>` : '';
      const rated = kind === 'bots' && st.opp !== 'local';
      $('#setup', el).innerHTML = `<h2>${kind === 'coach' ? 'Spiel gegen den Coach' : kind === 'varianten' ? 'Varianten' : 'Spiel gegen Bots'}</h2>
        ${kind === 'coach' ? '<p class="note">Mila spielt in Ruhe mit dir. Nach jedem Zug bekommst du eine Einschätzung, auf Wunsch einen Tipp und mit Claude eine Erklärung der Stellung. Zurücknehmen ist erlaubt.</p>' : ''}
        ${vsel}
        ${kind === 'bots' ? eloSlider() : ''}
        <div class="label-row"><div class="eyebrow">Gegner</div><div class="bots">${bots}</div></div>
        <div class="label-row"><div class="eyebrow">Bedenkzeit</div><div class="seg">${(Z.TC_ORDER || Object.keys(TC)).map(k => [k, TC[k]]).map(([k, v]) => `<button type="button" data-tc="${k}" class="${st.tc === k ? 'on' : ''}">${v.label}</button>`).join('')}</div></div>
        ${st.opp === 'local' ? '' : `<div class="label-row"><div class="eyebrow">Ich spiele</div><div class="seg">${[['w', 'Weiß'], ['random', 'Zufall'], ['b', 'Schwarz']].map(([k, v]) => `<button type="button" data-color="${k}" class="${st.color === k ? 'on' : ''}">${v}</button>`).join('')}</div></div>`}
        ${kind === 'bots' && st.opp !== 'local' ? `<div class="label-row"><div class="eyebrow">Modus</div><div class="seg"><button type="button" data-rated="1" class="${st.rated !== false ? 'on' : ''}">&#127942; Gewertet</button><button type="button" data-rated="0" class="${st.rated === false ? 'on' : ''}">&#127868; Ungewertet</button></div></div>` : ''}
        <button class="btn primary big" type="button" data-act="start">Partie starten</button>
        <div class="note">${rated && st.rated !== false ? `Gewertet im ${Z.CAT[TC[st.tc].cat]}. Deine Wertung: <b class="num">${S.ratings[TC[st.tc].cat]}</b>` : 'Diese Partie wird gespeichert, aber nicht gewertet.'}</div>`;
    };
    el.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.opp) st.opp = t.dataset.opp;
      if (t.dataset.tc) st.tc = t.dataset.tc;
      if (t.dataset.color) st.color = t.dataset.color;
      if (t.dataset.rated) st.rated = t.dataset.rated === '1';
      if (t.dataset.variant) { st.variant = t.dataset.variant; st.fen960 = null; }
      if (t.dataset.act === 'start') {
        if (st.opp !== 'local' && st.opp !== 'coach') Z.lastOpp = st.opp;
        const k = st.opp === 'local' ? 'local' : kind === 'coach' ? 'coach' : 'bot';
        if (st.variant === 'draft') { Z.draftOpp = st.opp === 'local' ? 'sina' : st.opp; Z.draftTc = st.tc; return Z.go('draft'); }
        return Z.newGame({ kind: k, opp: st.opp, tc: st.tc, color: st.color, variant: st.variant, rated: st.rated, startFen: st.variant === 'chess960' ? st.fen960 : undefined });
      }
      draw();
    });
    draw();
  };
}
Z.view('bots', { title: 'Gegen Bots', group: 'spielen', icon: '&#9822;', color: '#3f5d78', desc: 'Fünf Gegner von 400 bis 2000 Elo, gewertet.', render: setupView('bots') });
Z.view('coach', { title: 'Gegen Coach', group: 'spielen', icon: '&#9812;', color: '#7a5b25', desc: 'Lernpartie mit Bewertung jedes Zuges und Tipps.', render: setupView('coach') });
Z.view('varianten', { title: 'Varianten', group: 'spielen', icon: '&#9860;', color: '#4f6f3a', desc: 'Fischer Random, King of the Hill, Dreischach.', render: setupView('varianten') });

/* ---------- endgames & practice ---------- */
Z.view('endspiele', { title: 'Endspiele & Übungen', group: 'trainieren', icon: '&#9817;', color: '#5d4a7a', desc: 'Spiele Lehrstellungen gegen den Computer zu Ende.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Endspiele &amp; Übungen</h1><span class="note">' + Object.keys(S.drills).length + ' von ' + Z.DRILLS.length + ' geschafft</span></div>'));
  for (const grp of ['Endspiele', 'Übung']) {
    root.appendChild(Z.h(`<h2 class="sec">${grp}</h2>`));
    const grid = Z.h('<div class="cards3"></div>');
    for (const d of Z.DRILLS.filter(x => x.group === grp)) {
      const c = Z.h(`<div class="card tile"><div class="mini-wrap"></div><div><div class="eyebrow">${d.goal === 'win' ? 'Gewinnen' : 'Remis halten'} · gegen ${Z.botById(d.bot).name}</div><strong class="tile-title">${esc(d.title)}</strong></div><button class="btn ${S.drills[d.id] ? '' : 'primary'}" type="button">${S.drills[d.id] ? 'Geschafft · nochmal' : 'Starten'}</button></div>`);
      c.querySelector('.mini-wrap').appendChild(Z.miniBoard(d.fen, E.parseFEN(d.fen).turn === 'b'));
      c.querySelector('button').onclick = () => Z.newGame({ kind: 'drill', opp: d.bot, drill: d, startFen: d.fen, tc: 'none' });
      grid.appendChild(c);
    }
    root.appendChild(grid);
  }
} });

/* ---------- tournaments ---------- */
function roundRobin(n) { const ids = [...Array(n).keys()], rounds = []; for (let r = 0; r < n - 1; r++) { const pairs = []; for (let i = 0; i < n / 2; i++) pairs.push(r % 2 ? [ids[n - 1 - i], ids[i]] : [ids[i], ids[n - 1 - i]]); rounds.push(pairs); ids.splice(1, 0, ids.pop()); } return rounds; }
function simulate(a, b) { const e = Z.expected(a.elo, b.elo); const draw = 0.18; const x = Math.random(); if (x < draw) return 0.5; return Math.random() < e ? 1 : 0; }
function tourStanding() { const T = S.tour; return T.players.map((p, i) => ({ i, p, pts: T.pts[i] })).sort((a, b) => b.pts - a.pts || b.p.elo - a.p.elo); }
Z.tourResult = (tinfo, score) => {
  const T = S.tour; if (!T || T.done) return;
  const r = T.rounds[T.round];
  for (const [a, b] of r) {
    const meIn = a === 0 || b === 0;
    let sa;
    if (meIn) sa = a === 0 ? score : 1 - score;
    else sa = simulate(T.players[a], T.players[b]);
    T.pts[a] += sa; T.pts[b] += 1 - sa;
    T.log.push({ round: T.round, a, b, sa });
  }
  T.round++;
  if (T.round >= T.rounds.length) { T.done = true; const place = tourStanding().findIndex(x => x.i === 0) + 1; T.place = place; Z.addLeague(place === 1 ? 10 : place === 2 ? 5 : 2); }
  Z.save();
};
Z.view('turniere', { title: 'Turniere', group: 'spielen', icon: '&#127942;', color: '#806020', desc: 'Rundenturnier gegen fünf Bots mit Tabelle.', render(root) {
  const T = S.tour;
  root.appendChild(Z.h('<div class="view-head"><h1>Turniere</h1></div>'));
  if (!T || T.done) {
    const card = Z.h(`<div class="card" style="display:flex;flex-direction:column;gap:14px;max-width:620px"><h2>Wochenturnier starten</h2><p class="note">Sechs Teilnehmer, jeder gegen jeden, fünf Runden. Deine Partien sind gewertet. Die Partien der Bots untereinander werden nach ihrer Spielstärke ausgelost.</p><div class="label-row"><div class="eyebrow">Bedenkzeit</div><div class="seg" id="t-tc">${['10', '5', '3+2', '1+1'].map(k => `<button type="button" data-tc="${k}" class="${k === '5' ? 'on' : ''}">${TC[k].label}</button>`).join('')}</div></div><button class="btn primary big" id="t-go" type="button">Turnier beginnen</button></div>`);
    let tc = '5';
    card.querySelector('#t-tc').onclick = e => { const b = e.target.closest('button'); if (!b) return; tc = b.dataset.tc; card.querySelectorAll('#t-tc button').forEach(x => x.classList.toggle('on', x === b)); };
    card.querySelector('#t-go').onclick = () => {
      const players = [{ id: 'me', name: S.name, elo: S.ratings[TC[tc].cat] }].concat(Z.BOTS.slice(0, 5).map(b => ({ id: b.id, name: b.name, elo: b.elo })));
      S.tour = { id: Date.now(), tc, players, rounds: roundRobin(6), round: 0, pts: players.map(() => 0), log: [], done: false }; Z.save(); Z.route();
    };
    if (T && T.done) root.appendChild(Z.h(`<div class="card banner"><b>Letztes Turnier: Platz ${T.place} von 6</b> mit ${T.pts[0]} Punkten.</div>`));
    root.appendChild(card);
    if (T && T.done) root.appendChild(tableCard());
    return;
  }
  const pair = T.rounds[T.round].find(p => p.includes(0));
  const oppIdx = pair[0] === 0 ? pair[1] : pair[0];
  const myColor = pair[0] === 0 ? 'w' : 'b';
  const opp = T.players[oppIdx];
  const card = Z.h(`<div class="card" style="display:flex;flex-direction:column;gap:12px"><div class="eyebrow">Runde ${T.round + 1} von 5 · ${TC[T.tc].label}</div><h2>Deine Partie: gegen ${esc(opp.name)} (${opp.elo})</h2><p class="note">Du spielst ${myColor === 'w' ? 'Weiß' : 'Schwarz'}.</p><div class="actions"><button class="btn primary big" type="button" id="t-play">Partie spielen</button><button class="btn danger" type="button" id="t-quit">Turnier abbrechen</button></div></div>`);
  card.querySelector('#t-play').onclick = () => Z.newGame({ kind: 'tourney', opp: opp.id, tc: T.tc, color: myColor, tourney: { id: T.id, round: T.round } });
  card.querySelector('#t-quit').onclick = e => Z.twoStep(e.target, 'Wirklich abbrechen?', () => { S.tour = null; Z.save(); Z.route(); });
  root.appendChild(card);
  root.appendChild(tableCard());
  function tableCard() {
    const T = S.tour;
    const rows = tourStanding().map((x, k) => `<tr class="${x.i === 0 ? 'me' : ''}"><td>${k + 1}</td><td>${esc(x.i === 0 ? S.name : x.p.name)}</td><td class="num">${x.p.elo}</td><td class="num"><b>${x.pts}</b></td></tr>`).join('');
    const log = T.log.slice().reverse().slice(0, 15).map(l => `<li>Runde ${l.round + 1}: ${esc(l.a === 0 ? S.name : T.players[l.a].name)} – ${esc(l.b === 0 ? S.name : T.players[l.b].name)} <b>${l.sa === 1 ? '1–0' : l.sa === 0 ? '0–1' : '½–½'}</b></li>`).join('');
    return Z.h(`<div class="cards2"><div class="card"><h2 style="font-size:18px">Tabelle</h2><div class="table-wrap"><table><thead><tr><th>#</th><th>Spieler</th><th>Elo</th><th>Punkte</th></tr></thead><tbody>${rows}</tbody></table></div></div><div class="card"><h2 style="font-size:18px">Ergebnisse</h2><ul class="plain">${log || '<li class="note">Noch keine Ergebnisse.</li>'}</ul></div></div>`);
  }
} });

/* ---------- game history ---------- */
Z.view('partien', { title: 'Spielverlauf', group: 'spielen', icon: '&#9776;', color: '#3a4b5e', desc: 'Alle deine Partien mit Genauigkeit und Analyse.', render(root) {
  let filter = 'alle';
  root.appendChild(Z.h(`<div class="view-head"><h1>Spielverlauf</h1><span class="note">${S.games.length} Partien gespeichert</span></div>`));
  const chips = Z.h('<div class="seg narrow"></div>');
  const box = Z.h('<div class="card flush"></div>');
  const draw = () => {
    chips.innerHTML = [['alle', 'Alle'], ['bot', 'Bots'], ['online', 'Online'], ['coach', 'Coach'], ['tourney', 'Turnier'], ['local', 'Lokal'], ['drill', 'Übung']].map(([k, v]) => `<button type="button" data-f="${k}" class="${filter === k ? 'on' : ''}">${v}</button>`).join('');
    box.innerHTML = Z.gamesTable(S.games.filter(g => filter === 'alle' || (g.kind || (g.opp === 'local' ? 'local' : 'bot')) === filter));
  };
  chips.onclick = e => { const b = e.target.closest('button'); if (b) { filter = b.dataset.f; draw(); } };
  root.appendChild(chips); root.appendChild(box); draw();
} });

/* ---------- statistics & insights ---------- */
function chartSVG(data) {
  if (data.length < 2) return '<div class="empty"><b>Noch kein Verlauf</b>Nach deiner ersten Partie in dieser Kategorie erscheint hier deine Kurve.</div>';
  const W = 720, H = 220, L = 44, R = 12, T = 14, B = 26;
  let lo = Math.min(...data), hi = Math.max(...data); const pad = Math.max(20, (hi - lo) * 0.15); lo = Math.floor((lo - pad) / 10) * 10; hi = Math.ceil((hi + pad) / 10) * 10;
  const x = i => L + (W - L - R) * i / (data.length - 1), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const ticks = [lo, Math.round((lo + hi) / 2), hi];
  const pts = data.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const lastV = data[data.length - 1];
  return `<div class="table-wrap"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Wertungsverlauf, aktuell ${lastV}">${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(t) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${t}</text>`).join('')}<polygon points="${L},${H - B} ${pts} ${x(data.length - 1)},${H - B}" fill="var(--brass-soft)"/><polyline points="${pts}" fill="none" stroke="var(--brass)" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${x(data.length - 1)}" cy="${y(lastV)}" r="5" fill="var(--brass)" stroke="var(--panel)" stroke-width="2"/><text x="${L}" y="${H - 6}" font-size="11" fill="var(--muted)">Start</text><text x="${W - R}" y="${H - 6}" font-size="11" fill="var(--muted)" text-anchor="end">Heute · ${lastV}</text></svg></div>`;
}
Z.chartSVG = chartSVG;
let statCat = 'rapid';
Z.view('statistik', { title: 'Statistiken', group: 'spielen', icon: '&#128202;', color: '#2f5f5a', desc: 'Wertungen, Verlauf und Bilanz.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Statistiken</h1></div>'));
  const tiles = Z.h('<div class="tiles"></div>'), chart = Z.h('<div class="card stack"></div>'), wdl = Z.h('<div class="card stack"></div>');
  root.append(tiles, chart, wdl);
  const draw = () => {
    const count = c => S.games.filter(g => ['bot', 'tourney'].includes(g.kind || 'bot') && g.opp !== 'local' && (TC[g.tc] || TC.none).cat === c).length;
    const extra = [['puzzle', 'Taktik', S.puzzle.rating, `${S.puzzle.ok} gelöst`], ['rush', 'Puzzle Rush', S.rush['5'] || 0, 'Rekord 5 Min'], ['vision', 'Vision', S.vision.best || 0, 'Rekord 30 Sek']];
    if (Z.online && Z.online.me()) extra.unshift(['online', 'Online ' + Z.CAT[statCat === 'online' ? 'rapid' : (Z.CAT[statCat] ? statCat : 'rapid')], Z.online.myRating(Z.CAT[statCat] ? statCat : 'rapid'), `${Z.online.me().games || 0} Online-Partien`]);
    if (Z.statCatWanted) { statCat = Z.statCatWanted; Z.statCatWanted = null; }
    tiles.innerHTML = Z.RCATS.map(c => { const s = Z.catStats(c.id); return `<button type="button" class="card ${statCat === c.id ? 'on' : ''}" data-cat="${c.id}"><span class="eyebrow">${c.icon} ${c.name}</span><span class="big-rating num">${s.rating}${s.provisional ? '?' : ''}</span><span class="note">${s.games} Partien · Höchst ${s.peak}</span><span class="note">${s.w} S · ${s.d} R · ${s.l} N</span></button>`; }).join('')
      + extra.map(([k, t, v, n]) => `<button type="button" class="card ${statCat === k ? 'on' : ''}" data-cat="${k}"><span class="eyebrow">${t}</span><span class="big-rating num">${v}</span><span class="note">${n}</span></button>`).join('');
    const series = statCat === 'puzzle' ? S.puzzle.rh : S.rh[statCat] || (statCat === 'online' && Z.online ? Z.online.history() : null);
    chart.innerHTML = `<div class="view-head"><h2 style="font-size:20px">Verlauf · ${statCat === 'puzzle' ? 'Taktik' : Z.CAT[statCat] || (statCat === 'online' ? 'Online' : '')}</h2></div>` + (series ? chartSVG(series) : '<div class="empty">Für diese Kategorie gibt es nur den Rekord.</div>');
    const mine = S.games.filter(g => g.opp !== 'local');
    const w = mine.filter(g => Z.resultFor(g) === 'w').length, d = mine.filter(g => g.result === '½-½').length, l = mine.length - w - d, tot = Math.max(1, mine.length);
    wdl.innerHTML = `<h2 style="font-size:20px">Bilanz</h2><div class="wdl">${mine.length ? `<i style="width:${w / tot * 100}%;background:var(--win)"></i><i style="width:${d / tot * 100}%;background:var(--draw)"></i><i style="width:${l / tot * 100}%;background:var(--loss)"></i>` : ''}</div><div class="legend">${mine.length ? `<span><b class="num">${w}</b> Siege (${Math.round(w / tot * 100)} %)</span><span><b class="num">${d}</b> Remis</span><span><b class="num">${l}</b> Niederlagen</span>` : '<span>Noch keine Partien gegen Bots oder online.</span>'}</div>`;
  };
  tiles.onclick = e => { const b = e.target.closest('[data-cat]'); if (b) { statCat = b.dataset.cat; draw(); } };
  draw();
} });
Z.openingOf = (moves, startFen) => {
  if (startFen && startFen !== E.START) return null;
  let p = E.parseFEN(E.START); const sans = [];
  for (const u of moves.slice(0, 24)) { const m = E.fromUci(p, u); if (!m) break; sans.push(E.san(p, m).replace(/[+#]/g, '')); p = E.play(p, m); }
  let best = null;
  for (const o of Z.OPENINGS) { const seq = o[2].split(' '); if (seq.length <= sans.length && seq.every((s, i) => s === sans[i]) && (!best || seq.length > best[2].split(' ').length)) best = o; }
  return best;
};
Z.view('einblicke', { title: 'Einblicke', group: 'trainieren', icon: '&#128269;', color: '#3d5170', desc: 'Stärken und Schwächen aus deinen Partien.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Einblicke</h1></div>'));
  const games = S.games.filter(g => g.opp !== 'local');
  if (games.length < 1) { root.appendChild(Z.h('<div class="card empty"><b>Noch zu wenige Partien</b>Spiele ein paar Partien. Danach siehst du hier, mit welcher Farbe und welchen Eröffnungen du am besten abschneidest.</div>')); return; }
  const pct = arr => arr.length ? Math.round(arr.reduce((s, g) => s + (Z.resultFor(g) === 'w' ? 1 : Z.resultFor(g) === 'd' ? 0.5 : 0), 0) / arr.length * 100) : 0;
  const asW = games.filter(g => g.myColor === 'w'), asB = games.filter(g => g.myColor === 'b');
  const accs = games.filter(g => g.acc).map(g => g.myColor === 'w' ? g.acc.w : g.acc.b).filter(x => x != null);
  const avgAcc = accs.length ? Math.round(accs.reduce((a, b) => a + b, 0) / accs.length * 10) / 10 : null;
  const ops = {}; for (const g of games) { const o = Z.openingOf(g.moves, g.startFen); if (!o) continue; const k = o[1]; (ops[k] = ops[k] || []).push(g); }
  const opRows = Object.entries(ops).sort((a, b) => b[1].length - a[1].length).slice(0, 8).map(([k, arr]) => `<tr><td>${esc(k)}</td><td class="num">${arr.length}</td><td class="num">${pct(arr)} %</td></tr>`).join('');
  const reasons = {}; for (const g of games) if (Z.resultFor(g) === 'l') reasons[g.reason] = (reasons[g.reason] || 0) + 1;
  const avgLen = Math.round(games.reduce((s, g) => s + g.moves.length / 2, 0) / games.length);
  root.appendChild(Z.h(`<div class="tiles"><div class="card"><span class="eyebrow">Punkte mit Weiß</span><span class="big-rating num">${pct(asW)} %</span><span class="note">${asW.length} Partien</span></div><div class="card"><span class="eyebrow">Punkte mit Schwarz</span><span class="big-rating num">${pct(asB)} %</span><span class="note">${asB.length} Partien</span></div><div class="card"><span class="eyebrow">Ø Genauigkeit</span><span class="big-rating num">${avgAcc ?? '–'}</span><span class="note">${accs.length} analysierte Partien</span></div><div class="card"><span class="eyebrow">Ø Partielänge</span><span class="big-rating num">${avgLen}</span><span class="note">Züge</span></div></div>`));
  root.appendChild(Z.h(`<div class="cards2"><div class="card"><h2 style="font-size:18px">Deine Eröffnungen</h2>${opRows ? `<div class="table-wrap"><table><thead><tr><th>Eröffnung</th><th>Partien</th><th>Punkte</th></tr></thead><tbody>${opRows}</tbody></table></div>` : '<p class="note">Noch keine bekannte Eröffnung erkannt.</p>'}</div><div class="card"><h2 style="font-size:18px">Wie du verlierst</h2>${Object.keys(reasons).length ? '<ul class="plain">' + Object.entries(reasons).map(([r, n]) => `<li><b class="num">${n}×</b> ${esc(Z.REASON[r] || r)}</li>`).join('') + '</ul>' : '<p class="note">Noch keine Niederlage. Stark!</p>'}<p class="note">${reasons.timeout ? 'Mehrere Zeitverluste: Probiere Partien mit Inkrement wie 3 | 2.' : reasons.checkmate ? 'Viele Mattniederlagen: Übe Mattmuster in den Taktikaufgaben.' : ''}</p></div></div>`));
} });

/* ---------- computer championship / TV ---------- */
let tv = null;
function tvLoop() {
  if (!tv || !tv.on) return;
  const T = tv;
  if (!T.g || T.g.over) {
    const bots = Z.BOTS.filter(b => !b.sf); const i = Math.random() * bots.length | 0; let j = Math.random() * (bots.length - 1) | 0; if (j >= i) j++;
    T.g = { id: Date.now(), w: bots[i], b: bots[j], fens: [E.START], moves: [], over: null };
  }
  const g = T.g, p = E.parseFEN(g.fens[g.fens.length - 1]), side = p.turn === 'w' ? g.w : g.b;
  Z.engine('tv', { fn: 'search', fen: g.fens[g.fens.length - 1], opts: { depth: Math.min(side.depth, 4), time: 350, noise: p.full <= 4 ? 40 : side.noise, blunder: side.blunder, history: g.fens.map(Z.shortKey) } }).then(r => {
    if (!tv || !tv.on || tv.g !== g) return;
    if (!r) { g.over = '½-½'; return setTimeout(tvLoop, 1500); }
    const m = E.fromUci(p, r.move); const np = E.play(p, m);
    g.moves.push({ uci: r.move, san: E.san(p, m) }); g.fens.push(E.toFEN(np)); if (Z.tvMove) Z.tvMove(g, r.move);
    const st = E.status(np);
    const rep = g.fens.filter(f => Z.shortKey(f) === Z.shortKey(g.fens[g.fens.length - 1])).length >= 3;
    if (st !== 'ongoing' || rep || g.moves.length > 200) {
      g.over = st === 'checkmate' ? (p.turn === 'w' ? '1-0' : '0-1') : '½-½';
      const tb = S.tv.table; const add = (b, pts) => { tb[b.id] = tb[b.id] || { pts: 0, n: 0 }; tb[b.id].pts += pts; tb[b.id].n++; };
      add(g.w, g.over === '1-0' ? 1 : g.over === '½-½' ? 0.5 : 0); add(g.b, g.over === '0-1' ? 1 : g.over === '½-½' ? 0.5 : 0); S.tv.games++; Z.save(); if (Z.tvEnd) Z.tvEnd(g);
    }
    tvDraw();
    setTimeout(tvLoop, g.over ? 4000 : 700);
  });
}
function tvDraw() {
  if (!tv || !tv.ui) return; const g = tv.g; if (!g) return;
  const p = E.parseFEN(g.fens[g.fens.length - 1]);
  tv.ui.board.set(p, g.moves.length ? Z.lastOf(g.moves[g.moves.length - 1].uci) : null);
  tv.ui.top.innerHTML = `${Z.avatar(g.b.glyph, g.b.tint)}<div class="pinfo"><div class="pname">${g.b.name} <small>(${g.b.elo})</small></div><div class="caps">${Z.captured(p).b}</div></div>`;
  tv.ui.bot.innerHTML = `${Z.avatar(g.w.glyph, g.w.tint)}<div class="pinfo"><div class="pname">${g.w.name} <small>(${g.w.elo})</small></div><div class="caps">${Z.captured(p).w}</div></div>`;
  const tb = S.tv.table;
  const rows = Z.BOTS.filter(b => !b.sf).map(b => ({ b, t: tb[b.id] || { pts: 0, n: 0 } })).sort((a, b) => b.t.pts - a.t.pts).map((x, i) => `<tr><td>${i + 1}</td><td>${x.b.name}</td><td class="num">${x.t.n}</td><td class="num"><b>${x.t.pts}</b></td></tr>`).join('');
  let mv = ''; for (let i = 0; i < g.moves.length; i += 2) mv += `${i / 2 + 1}. ${Z.fig(g.moves[i].san)} ${g.moves[i + 1] ? Z.fig(g.moves[i + 1].san) : ''}  `;
  const tvOp = Z.openingOf(g.moves.map(m => m.uci));
  tv.ui.side.innerHTML = `<div class="card"><div class="eyebrow">Live · Computer-Meisterschaft</div><h2>${g.w.name} gegen ${g.b.name}</h2>${tvOp ? `<div class="opening"><span class="eco">${tvOp[0]}</span><span>${esc(tvOp[1])}</span></div>` : ''}<div class="status ${g.over ? '' : 'think'}"><span class="dotp"></span>${g.over ? 'Ergebnis ' + g.over + '. Nächste Partie gleich.' : 'Läuft · Zug ' + p.full}</div><div class="note movetext">${mv || 'Die Partie beginnt.'}</div>${Z.tvExtras ? Z.tvExtras(g) : ''}<h2 style="font-size:17px">Tabelle (${S.tv.games} Partien)</h2><div class="table-wrap"><table><thead><tr><th>#</th><th>Bot</th><th>Partien</th><th>Punkte</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}
Z.view('tv', { title: 'ZugzwangTV', group: 'zusehen', icon: '&#128250;', color: '#6d3d4f', desc: 'Live: Die Bots spielen ihre Meisterschaft.', render(root) {
  const el = Z.h('<div class="play"><div class="boardcol"><div class="pbar" id="tv-top"></div><div id="tv-board"></div><div class="pbar" id="tv-bot"></div></div><div class="side" id="tv-side"></div></div>');
  root.appendChild(el);
  tv = tv || { on: false, g: null };
  tv.ui = { board: Z.makeBoard($('#tv-board', el)), top: $('#tv-top', el), bot: $('#tv-bot', el), side: $('#tv-side', el) };
  if (!tv.on) { tv.on = true; tvLoop(); }
  if (tv.g) tvDraw(); else tv.ui.side.innerHTML = '<div class="card"><div class="status think"><span class="dotp"></span>Die nächste Partie wird aufgebaut …</div></div>';
}, leave() { if (tv) { tv.on = false; tv.ui = null; tv.g = null; Z.resetLane('tv'); } } });

Z.view('events', { title: 'Events', group: 'zusehen', icon: '&#127941;', color: '#4a5d2e', desc: 'Turniere, Meisterschaft und Liga im Überblick.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Events</h1></div>'));
  const T = S.tour;
  const tb = S.tv.table; const leader = Z.BOTS.map(b => ({ b, p: (tb[b.id] || {}).pts || 0 })).sort((a, b) => b.p - a.p)[0];
  root.appendChild(Z.h(`<div class="cards3">
    <a class="card tile link" href="#turniere"><div class="eyebrow">Turnier</div><strong class="tile-title">Wochenturnier</strong><p class="note">${T && !T.done ? `Läuft · Runde ${T.round + 1} von 5 · du hast ${T.pts[0]} Punkte` : T && T.done ? `Beendet · Platz ${T.place}` : 'Noch nicht gestartet'}</p></a>
    <a class="card tile link" href="#tv"><div class="eyebrow">Live</div><strong class="tile-title">Computer-Meisterschaft</strong><p class="note">${S.tv.games} Partien gespielt${leader && leader.p ? ` · Spitze: ${leader.b.name}` : ''}</p></a>
    <a class="card tile link" href="#liga"><div class="eyebrow">Diese Woche</div><strong class="tile-title">${Z.leagueOf(Z.leaguePts()).name}</strong><p class="note">${Z.leaguePts()} Ligapunkte</p></a>
    <a class="card tile link" href="#live"><div class="eyebrow">Online</div><strong class="tile-title">Jetzt am Spielen</strong><p class="note">Laufende Online-Partien ansehen</p></a>
  </div>`));
} });

})(window.Z = window.Z || {});
