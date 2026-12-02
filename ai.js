/* Zugzwang – Claude coach: grounded prompts (engine lines, material, phase, level), coach chat, game summary, read-aloud */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S;
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' };

const sampleFn = async () => (window.claude && window.claude.use) ? await window.claude.use('sample').catch(() => null) : null;
const boardAscii = p => { let s = '  a b c d e f g h\n'; for (let r = 0; r < 8; r++) { s += (8 - r) + ' '; for (let f = 0; f < 8; f++) s += (p.b[r * 8 + f] || '.') + ' '; s += (8 - r) + '\n'; } return s + '  a b c d e f g h'; };
const pieceList = (p, c) => { const out = []; for (let s = 0; s < 64; s++) { const q = p.b[s]; if (q && E.colorOf(q) === c) out.push(NAME[E.typeOf(q)] + ' ' + E.sqName(s)); } return out.join(', '); };
const material = p => { let w = 0, b = 0; for (const q of p.b) if (q) { const v = VAL[E.typeOf(q)]; if (q < 'a') w += v; else b += v; } return { w, b }; };
const phaseOf = (p, ply) => { let npm = 0; for (const q of p.b) if (q && !'pPkK'.includes(q)) npm += VAL[E.typeOf(q)]; return ply < 20 ? 'Eröffnung' : npm <= 13 ? 'Endspiel' : 'Mittelspiel'; };
const numbered = (sans, startFull, startBlack) => { let s = '', full = startFull || 1, i = 0; if (startBlack && sans.length) { s += `${full}... ${sans[0]} `; i = 1; full++; } for (; i < sans.length; i += 2) s += `${full++}. ${sans[i]}${sans[i + 1] ? ' ' + sans[i + 1] : ''} `; return s.trim() || '(noch keine Züge)'; };
const evalTxt = (cp, mate) => mate ? (mate > 0 ? `Matt in ${mate}` : `wird in ${-mate} matt gesetzt`) : `${cp > 0 ? '+' : ''}${(cp / 100).toFixed(2)}`;

/* engine facts the model must stay within */
async function engineLines(fen, variant) {
  const p = E.parseFEN(fen, variant); if (E.status(p) !== 'ongoing') return { lines: [], engine: '' };
  const toSan = pv => { let q = E.parseFEN(fen, variant); const out = []; for (const u of pv.slice(0, 6)) { const m = E.fromUci(q, u); if (!m) break; out.push(E.san(q, m)); q = E.play(q, m); } return out; };
  if ((variant || 'standard') === 'standard' && S.useSF !== false && Z.sfAvailable && Z.sfAvailable()) {
    const r = await Z.sf(fen, { movetime: 900, multipv: 3, lane: 'live' }).catch(() => null);
    if (r && r.lines.length) return { engine: Z.SF.name, lines: r.lines.map(l => ({ eval: evalTxt(l.score, l.mate), line: toSan(l.pv) })) };
  }
  const sc = await Z.engine('coach', { fn: 'scores', fen, opts: { depth: 3, variant } });
  return { engine: 'Zugzwang-Engine', lines: (sc || []).slice(0, 3).map(x => ({ eval: evalTxt(x.score, 0), line: toSan([x.move]) })) };
}
Z.aiFacts = async ({ fen, sans, myColor, startFen, variant, lastMove }) => {
  const p = E.parseFEN(fen, variant), st = E.parseFEN(startFen || E.START);
  const mat = material(p), eng = await engineLines(fen, variant);
  const op = Z.openingOf && sans ? null : null;
  const rating = S.ratings[(Z.TC[(Z.game() || {}).tc] || Z.TC.none).cat] || 800;
  return [
    `Spielstärke des Schülers: etwa ${rating} Elo.`,
    myColor ? `Der Schüler spielt ${myColor === 'w' ? 'Weiß' : 'Schwarz'}.` : 'Es ist eine fremde Partie (Zuschauer-Analyse).',
    `Partie bisher: ${numbered(sans || [], st.full, st.turn === 'b')}`,
    lastMove ? `Letzter Zug: ${lastMove}` : '',
    `Am Zug: ${p.turn === 'w' ? 'Weiß' : 'Schwarz'}${E.inCheck(p) ? ' (steht im Schach)' : ''}. Phase: ${phaseOf(p, (sans || []).length)}.`,
    `Material: Weiß ${mat.w}, Schwarz ${mat.b} (Bauer=1, Leichtfigur=3, Turm=5, Dame=9).`,
    `Weiße Figuren: ${pieceList(p, 'w')}.`, `Schwarze Figuren: ${pieceList(p, 'b')}.`,
    `Brett (Großbuchstaben = Weiß):\n${boardAscii(p)}`,
    `FEN: ${fen}`,
    eng.lines.length ? `Engine (${eng.engine}), Bewertung aus Sicht der Seite am Zug, beste Varianten:\n${eng.lines.map((l, i) => `${i + 1}) ${l.line.join(' ')}  [${l.eval}]`).join('\n')}` : 'Die Partie ist beendet.'
  ].filter(Boolean).join('\n');
};

const RULES = n => `Du bist Springi, ein freundlicher und genauer Schachtrainer für Kinder und Jugendliche.
Regeln für deine Antwort:
- Deutsch, du-Form, kurze klare Sätze, höchstens ${n} Sätze, kein Markdown, keine Aufzählungszeichen.
- Nenne NUR Züge, die in den Daten stehen (Partiezüge oder Engine-Varianten). Erfinde keine Züge, Figuren oder Felder. Prüfe Feldnamen anhand der Figurenliste.
- Erkläre das Warum: Drohung, Idee, Plan oder Schwäche. Nicht nur „Zug X ist besser“.
- Passe die Sprache an die Spielstärke an: unter 1000 Elo ganz einfach, ab 1600 dürfen Fachbegriffe vorkommen.
- Die Engine-Bewertung ist die Wahrheit. Ab +1.50 steht eine Seite klar besser, ab +3 auf Gewinn.
- Ende mit genau einem konkreten Tipp, worauf der Schüler als Nächstes achten soll.`;
const TASK = {
  position: 'Erkläre, worum es in dieser Stellung geht und welchen Plan der Schüler verfolgen sollte. Ist der Schüler am Zug, darfst du den besten Engine-Zug mit Begründung nennen; ist der Gegner am Zug, sag, worauf der Schüler aufpassen muss.',
  move: 'Erkläre, warum der letzte Zug so bewertet wurde, und was die Idee des besten Engine-Zuges gewesen wäre.',
  game: 'Fasse die ganze Partie zusammen: der wichtigste Wendepunkt, eine Stärke des Schülers und ein Fehler, aus dem er lernen kann.',
  chat: 'Beantworte die Frage des Schülers zur aktuellen Stellung.'
};

/* stream an answer into `out`; offers read-aloud */
Z.aiAsk = async (kind, ctx, out, opts = {}) => {
  const sample = await sampleFn();
  if (!sample) { out.textContent = 'Die KI-Erklärung gibt es nur in der Claude-Version der App.'; return null; }
  out.classList.add('ai-out'); out.innerHTML = '<span class="ai-think">Springi denkt nach …</span>';
  const facts = await Z.aiFacts(ctx);
  const n = kind === 'game' ? 7 : kind === 'chat' ? 6 : 5;
  const user = `${RULES(n)}\n\nAufgabe: ${TASK[kind]}${ctx.extra ? '\n' + ctx.extra : ''}\n\nDaten:\n${facts}${opts.question ? `\n\nFrage des Schülers: ${opts.question}` : ''}`;
  const input = opts.history && opts.history.length ? [{ role: 'user', content: user }].concat(opts.history.slice(-6)).concat([{ role: 'user', content: opts.question }]) : user;
  try {
    const r = await sample(input, { cache: kind === 'chat' ? false : undefined, onText: ({ text }) => { out.textContent = text; } });
    out.textContent = r.text;
    const sp = document.createElement('button'); sp.type = 'button'; sp.className = 'btn tiny ai-speak'; sp.innerHTML = '&#128266; Vorlesen'; sp.onclick = () => Z.say(r.text, { long: true }); out.appendChild(sp);
    if (S.feel && S.feel.readAi) Z.say(r.text, { long: true });
    return r.text;
  } catch (e) {
    out.textContent = e && e.code === 'not_granted' ? 'Du hast Claude für diese App nicht freigegeben.' : e && e.code === 'rate_limited' ? 'Gerade zu viele Fragen. Versuch es in einer Minute nochmal.' : (e && e.text) || 'Springi ist gerade nicht erreichbar. Versuch es später nochmal.';
    return null;
  }
};

/* coach chat widget: getCtx() returns the current context */
Z.mountCoachChat = (box, getCtx) => {
  const hist = [];
  box.innerHTML = `<div class="coach-chat"><div class="cc-log"></div><form class="inline-form cc-form"><input class="search" name="q" maxlength="300" placeholder="Frag Springi, z. B. „Warum ist Sf3 gut?“" autocomplete="off" aria-label="Frage an den Coach"><button class="btn primary" type="submit">Fragen</button></form><div class="quick cc-quick">${['Was ist mein Plan?', 'Wo ist die Gefahr?', 'Warum war der letzte Zug gut oder schlecht?', 'Welche Figur steht schlecht?'].map(q => `<button type="button" data-ccq="${esc(q)}">${esc(q)}</button>`).join('')}</div></div>`;
  const log = box.querySelector('.cc-log');
  const ask = async q => {
    if (!q) return;
    log.insertAdjacentHTML('beforeend', `<div class="cm me">${esc(q)}</div>`);
    const a = document.createElement('div'); a.className = 'cm'; log.appendChild(a); log.scrollTop = log.scrollHeight;
    const t = await Z.aiAsk('chat', getCtx(), a, { question: q, history: hist });
    if (t) { hist.push({ role: 'user', content: q }, { role: 'assistant', content: t }); }
    log.scrollTop = log.scrollHeight;
  };
  box.querySelector('.cc-form').onsubmit = e => { e.preventDefault(); const q = e.target.q.value.trim(); e.target.q.value = ''; ask(q); };
  box.querySelectorAll('[data-ccq]').forEach(b => b.onclick = () => ask(b.dataset.ccq));
};
})(window.Z = window.Z || {});
