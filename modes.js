/* Zugzwang – fun modes: new variants, battle royale, chess-in-chat, guilds & city wars, season finale, play-money bets */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S, EC = S.eco;

/* ---------- variants ---------- */
Z.VARIANTS.push(
  { id: 'fog', name: 'Blind-Spot-Schach', icon: '&#127787;', desc: 'Nebel des Krieges: Du siehst nur Felder, die deine Figuren erreichen können. Gegnerische Figuren tauchen erst auf, wenn du sie siehst.' },
  { id: 'evolution', name: 'Schach-Evolution', icon: '&#129516;', desc: 'Ziehe eine Figur auf eine gleiche eigene Figur, und sie verschmelzen: 2 Bauern = Springer, 2 Springer = Läufer, 2 Läufer = Turm, 2 Türme = Dame.' },
  { id: 'anti', name: 'Reverse-Schach', icon: '&#128260;', desc: 'Wer zuerst alle Figuren verliert, gewinnt. Schlagen ist Pflicht, der König ist eine normale Figur, es gibt kein Schach.' },
  { id: 'roulette', name: 'Schach-Roulette', icon: '&#127920;', desc: 'Die Grundreihen beider Seiten werden völlig zufällig und unabhängig voneinander aufgestellt.' },
  { id: 'draft', name: 'Blind-Draft', icon: '&#127183;', desc: 'Nebel-Aufstellung: Du stellst deine Grundreihe selbst auf, ohne die Aufstellung des Gegners zu kennen. Erst beim Start wird aufgedeckt.' }
);
Z.engineVariant = v => ['chess960', 'roulette', 'draft', 'fog'].includes(v) ? 'standard' : v;
const shuffleRank = () => { const a = 'rnbqkbnr'.split(''); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a.join(''); };
Z.rouletteFen = () => `${shuffleRank()}/pppppppp/8/8/8/8/PPPPPPPP/${shuffleRank().toUpperCase()} w - - 0 1`;
Z.fogVisible = (pos, c) => {
  const vis = new Set();
  const p = E.clone(pos); p.turn = c; p.ep = c === pos.turn ? pos.ep : -1;
  for (let s = 0; s < 64; s++) if (p.b[s] && E.colorOf(p.b[s]) === c) vis.add(s);
  for (const m of E.legalMoves(p)) vis.add(m.to);
  // pawns also see their diagonal capture squares
  for (let s = 0; s < 64; s++) { const q = p.b[s]; if (q === (c === 'w' ? 'P' : 'p')) { const r = (s >> 3) + (c === 'w' ? -1 : 1), f = s & 7; if (r >= 0 && r < 8) { if (f > 0) vis.add(r * 8 + f - 1); if (f < 7) vis.add(r * 8 + f + 1); } } }
  return vis;
};

/* ---------- blind draft setup ---------- */
Z.view('draft', { title: 'Blind-Draft', group: 'spielen', render(root) {
  let rank = 'rnbqkbnr'.split(''), sel = -1, color = Math.random() < .5 ? 'w' : 'b';
  const el = Z.h(`<div class="play"><div class="boardcol"><div id="dr-board"></div></div><div class="side"><div class="card stack"><h2>Blind-Draft</h2><p class="note">Stelle deine Grundreihe auf: Tippe zwei Felder in der Leiste an, um Figuren zu tauschen. Die gegnerische Aufstellung bleibt im Nebel, bis die Partie beginnt.</p><div class="draft-row" id="dr-row"></div><div class="seg"><button type="button" data-c="w">Ich spiele Weiß</button><button type="button" data-c="b">Ich spiele Schwarz</button></div><div class="actions"><button class="btn" type="button" id="dr-rand">Zufällig</button><button class="btn" type="button" id="dr-std">Standard</button></div><button class="btn primary big" type="button" id="dr-go">Aufdecken und spielen</button></div></div></div>`);
  root.appendChild(el);
  const B = Z.makeBoard($('#dr-board', el), {});
  const draw = () => {
    const mine = color === 'w' ? rank.join('').toUpperCase() : rank.join('');
    const fen = color === 'w' ? `8/8/8/8/8/8/PPPPPPPP/${mine} w - - 0 1` : `${mine}/pppppppp/8/8/8/8/8/8 w - - 0 1`;
    B.flip = color === 'b'; B.pos = E.parseFEN(fen); B.marks = {}; for (let s = 0; s < 64; s++) if ((color === 'w' && s < 16) || (color === 'b' && s >= 48)) B.marks[s] = 'fogged'; B.render();
    $('#dr-row', el).innerHTML = rank.map((p, i) => `<button type="button" class="draft-sq ${i === sel ? 'on' : ''}" data-i="${i}">${Z.pieceHTML(color === 'w' ? p.toUpperCase() : p)}</button>`).join('');
    el.querySelectorAll('[data-c]').forEach(b => b.classList.toggle('on', b.dataset.c === color));
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.i != null) { const i = +b.dataset.i; if (sel < 0) sel = i; else { [rank[sel], rank[i]] = [rank[i], rank[sel]]; sel = -1; } }
    if (b.dataset.c) color = b.dataset.c;
    if (b.id === 'dr-rand') rank = shuffleRank().split('');
    if (b.id === 'dr-std') rank = 'rnbqkbnr'.split('');
    if (b.id === 'dr-go') { const opp = shuffleRank(); const w = color === 'w' ? rank.join('').toUpperCase() : opp.toUpperCase(), bl = color === 'b' ? rank.join('') : opp; return Z.newGame({ kind: 'bot', opp: Z.draftOpp || 'sina', tc: Z.draftTc || 'none', color, variant: 'draft', startFen: `${bl}/pppppppp/8/8/8/8/PPPPPPPP/${w} w - - 0 1` }); }
    draw();
  });
  draw();
} });

/* ---------- battle royale (you + 99 AI opponents) ---------- */
const ROUND_BOTS = ['kiesel', 'benno', 'sina', 'sina', 'leo', 'dora', 'titan'];
const ALIVE = [100, 50, 25, 13, 7, 4, 2, 1];
S.royale = S.royale || null;
const aiName = () => 'KI-' + ['Turm', 'Läufer', 'Bauer', 'Springer', 'Dame', 'König'][Math.random() * 6 | 0] + (100 + Math.random() * 900 | 0);
Z.royaleResult = score => {
  const R = S.royale; if (!R || R.over) return;
  const adv = score === 1 || (score === 0.5 && Math.random() < 0.5);
  R.log.unshift(adv ? `Runde ${R.round + 1}: ${score === 1 ? 'gewonnen' : 'Remis, Armageddon-Münzwurf gewonnen'} – weiter!` : `Runde ${R.round + 1}: ausgeschieden.`);
  if (adv) { R.round++; if (R.round >= ROUND_BOTS.length) { R.over = true; R.place = 1; } }
  else { R.over = true; R.place = ALIVE[R.round + 1] + 1 + (Math.random() * (ALIVE[R.round] - ALIVE[R.round + 1] - 1) | 0); }
  if (R.over) { const pl = R.place; const gems = pl === 1 ? 100 : pl <= 4 ? 40 : pl <= 13 ? 15 : 5; Z.earn('royale', { xp: Math.round(300 / pl) + 40, coins: Math.round(400 / pl) + 10, gems }); if (pl === 1) Z.achieve('royale1', 'Battle-Royale-Sieg', 150); }
  Z.save();
};
let royaleTimer = null;
Z.view('royale', { title: 'Battle Royale', group: 'spielen', icon: '&#128165;', color: '#a1361f', desc: '100 Spieler, 7 Runden, nur einer gewinnt.', render(root) {
  const R = S.royale;
  if (!R || (R.over && R.seen)) {
    root.appendChild(Z.h(`<div class="royale-hero card"><div class="royale-big num">100</div><div><h1>Battle Royale Schach</h1><p>Du und 99 KI-Gegner. Jede Runde scheidet die Hälfte aus. Gewinne 7 Partien in Folge (3 | 2) gegen immer stärkere Gegner und werde Letzter am Brett.</p><p class="note">Remis entscheidet ein Armageddon-Münzwurf. Platz 1 bringt 100 Edelsteine.</p><button class="btn primary big" type="button" id="ry-go">Lobby betreten</button></div></div>`));
    $('#ry-go', root).onclick = () => { S.royale = { round: 0, log: [], over: false, started: Date.now() }; Z.save(); Z.route(); };
    return;
  }
  const alive = R.over ? (R.place === 1 ? 1 : ALIVE[R.round]) : ALIVE[R.round];
  const el = Z.h(`<div class="stack"><div class="royale-hero card"><div class="royale-big num" id="ry-alive">${alive}</div><div><div class="eyebrow">${R.over ? 'Ergebnis' : `Runde ${R.round + 1} von 7`}</div><h1>${R.over ? (R.place === 1 ? 'Sieger! Letzter am Brett &#127942;' : `Platz ${R.place} von 100`) : 'Spieler noch im Rennen'}</h1>${R.over ? '' : `<p>Nächster Gegner: <b>${Z.botById(ROUND_BOTS[R.round]).name}</b> (${Z.botById(ROUND_BOTS[R.round]).elo})</p>`}<div class="actions">${R.over ? '<button class="btn primary big" type="button" id="ry-new">Neue Runde Battle Royale</button>' : '<button class="btn primary big" type="button" id="ry-play">Partie starten</button><button class="btn danger" type="button" id="ry-quit">Aufgeben</button>'}</div></div></div><div class="cards2"><div class="card stack"><h2 style="font-size:18px">Verlauf</h2><ul class="plain">${R.log.map(l => `<li>${esc(l)}</li>`).join('') || '<li class="note">Noch keine Runde gespielt.</li>'}</ul></div><div class="card stack"><h2 style="font-size:18px">Live-Ticker</h2><ul class="plain ticker" id="ry-tick"></ul></div></div></div>`);
  root.appendChild(el);
  if (R.over) R.seen = true, Z.save();
  const tick = $('#ry-tick', el);
  clearInterval(royaleTimer);
  royaleTimer = setInterval(() => { if (!document.body.contains(tick)) return clearInterval(royaleTimer); const li = document.createElement('li'); li.innerHTML = `<span class="chip l">&#10005;</span> ${esc(aiName())} wurde von ${esc(aiName())} eliminiert`; tick.prepend(li); while (tick.children.length > 8) tick.lastChild.remove(); }, 1400);
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'ry-play') Z.newGame({ kind: 'royale', opp: ROUND_BOTS[R.round], tc: '3+2', color: 'random' });
    if (b.id === 'ry-quit') Z.twoStep(b, 'Wirklich aufgeben?', () => Z.royaleResult(0) || Z.route());
    if (b.id === 'ry-new') { S.royale = { round: 0, log: [], over: false, started: Date.now() }; Z.save(); Z.route(); }
  });
}, leave() { clearInterval(royaleTimer); } });

/* ---------- season finale (virtual) ---------- */
S.finale = S.finale || null;
Z.on('gameEnd', rec => { const F = S.finale; if (!F || F.pending !== rec.id) return; F.results.push(Z.resultFor(rec)); F.pending = null; if (F.results.length >= 3) { const pts = F.results.reduce((a, r) => a + (r === 'w' ? 1 : r === 'd' ? .5 : 0), 0); F.done = pts; Z.earn('royale', { xp: 200, coins: 200, gems: Math.round(pts * 100) }); if (pts >= 2) Z.achieve('zuerich', 'Saisonsieger Zürich', 300); } Z.save(); });
Z.view('finale', { title: 'Saisonfinale Zürich', group: 'andere', render(root) {
  if (!EC.owned['ticket-zuerich']) { root.appendChild(Z.h('<div class="card empty"><b>Kein Ticket</b>Das Ticket bekommst du auf Stufe 50 im Battle Pass. <a href="#pass">Zum Battle Pass</a></div>')); return; }
  const F = S.finale || (S.finale = { results: [], pending: null, done: null });
  const opps = ['titan', 'titan', 'stockfish'];
  root.appendChild(Z.h(`<div class="royale-hero card zuerich"><div class="royale-big">&#127957;</div><div><div class="eyebrow">Virtuelles Saisonfinale</div><h1>Finale in Zürich</h1><p>Drei Partien auf der virtuellen Bühne am See: zweimal gegen Titan, einmal gegen Stockfish. Ab 2 Punkten bist du Saisonsieger.</p><p class="num"><b>${F.results.map(r => r === 'w' ? '1' : r === 'd' ? '½' : '0').join(' · ') || 'Noch keine Partie'}</b></p>${F.done != null ? `<h2>${F.done >= 2 ? 'Saisonsieger! &#127942;' : `${F.done} Punkte – starke Leistung!`}</h2>` : `<button class="btn primary big" type="button" id="fi-go">Partie ${F.results.length + 1} gegen ${Z.botById(opps[F.results.length]).name}</button>`}</div></div>`));
  const go = $('#fi-go', root); if (go) go.onclick = () => { const g = Z.newGame({ kind: 'bot', opp: opps[F.results.length], tc: '10', color: F.results.length % 2 ? 'b' : 'w' }); F.pending = g.id; Z.save(); };
} });

/* ---------- chess in chat (move codes) ---------- */
S.chat = S.chat || null;
const CODE = 'ZUGZWANG:';
const encodeGame = (moves) => CODE + (moves.join('.') || 'start');
function decodeGame(text) {
  const i = text.indexOf(CODE); if (i < 0) return null;
  const raw = text.slice(i + CODE.length).trim().split(/\s/)[0];
  const moves = raw === 'start' ? [] : raw.split('.').filter(Boolean);
  let p = E.parseFEN(E.START); for (const u of moves) { const m = E.fromUci(p, u); if (!m) return null; p = E.play(p, m); }
  return moves;
}
Z.view('chatschach', { title: 'Schach im Chat', group: 'spielen', icon: '&#128172;', color: '#1f8a57', desc: 'Spiele per WhatsApp oder Telegram: Zugcode schicken, einfügen, weiterziehen.', render(root) {
  const el = Z.h(`<div class="play"><div class="boardcol"><div id="cs-board"></div></div><div class="side"><div class="card stack" id="cs-side"></div></div></div>`);
  root.appendChild(el);
  const B = Z.makeBoard($('#cs-board', el));
  const C = () => S.chat;
  const pos = () => { let p = E.parseFEN(E.START); for (const u of C().moves) p = E.play(p, E.fromUci(p, u)); return p; };
  B.interactive = () => C() && pos().turn === C().color && E.status(pos()) === 'ongoing' && !C().sent;
  B.onMove = u => { C().moves.push(u); C().sent = false; Z.clack(false); Z.save(); C().justMoved = true; draw(); };
  function msgText() { const p = pos(); const last = C().moves.length ? (() => { let q = E.parseFEN(E.START); let s = ''; C().moves.forEach(u => { const m = E.fromUci(q, u); s = E.san(q, m); q = E.play(q, m); }); return s; })() : ''; return `♟ Schach-Zug von ${S.name}${last ? ': ' + last : ''}. Füge diese Nachricht in Zugzwang unter "Schach im Chat" ein und zieh: ${encodeGame(C().moves)}`; }
  function draw() {
    const s = $('#cs-side', el);
    if (!C()) {
      B.set(E.parseFEN(E.START));
      s.innerHTML = `<h2>Schach im Chat</h2><p class="note">So geht's: Du ziehst, schickst den Zugcode per WhatsApp, Telegram, iMessage oder SMS. Dein Freund fügt ihn in seiner Zugzwang-App ein, zieht und schickt den neuen Code zurück.</p><button class="btn primary big" type="button" data-cs="b">&#128172; Freund herausfordern</button><button class="btn" type="button" data-cs="w">Ich beginne als Weiß</button><label class="eyebrow" for="cs-in">Nachricht vom Freund einfügen</label><textarea id="cs-in" rows="3" placeholder="ZUGZWANG:e2e4.e7e5 …"></textarea><button class="btn" type="button" data-cs="load">Code laden</button>`;
      return;
    }
    const p = pos(), st = E.status(p), my = p.turn === C().color;
    B.flip = C().color === 'b'; B.set(p, C().moves.length ? Z.lastOf(C().moves[C().moves.length - 1]) : null);
    const enc = encodeURIComponent(msgText());
    s.innerHTML = `<div class="eyebrow">Du spielst ${C().color === 'w' ? 'Weiß' : 'Schwarz'} · Zug ${p.full}</div><h2>${st !== 'ongoing' ? 'Partie beendet' : my ? (C().justMoved ? 'Zug gemacht, jetzt senden' : 'Du bist am Zug') : 'Warte auf deinen Freund'}</h2>
      ${(C().moves.length && !my) || st !== 'ongoing' ? `<p class="note">Schick deinem Freund diesen Link. Ein Klick, und er sieht sofort das Brett:</p>${Z.shareChallenge(C().moves)}<details class="more"><summary>Zugcode statt Link</summary><div class="chat-bubble">${esc(msgText())}</div><button class="btn tiny" type="button" data-cs="copy">Code kopieren</button></details>` : ''}${C().waiting && !C().moves.length ? `<p class="note">Schick diesen Link. Dein Freund spielt Weiß und beginnt:</p>${Z.shareChallenge([])}` : ''}
      ${!my && st === 'ongoing' ? '<label class="eyebrow" for="cs-in">Antwort vom Freund einfügen</label><textarea id="cs-in" rows="3" placeholder="ZUGZWANG:…"></textarea><button class="btn primary" type="button" data-cs="load">Zug übernehmen</button>' : ''}
      <button class="btn danger" type="button" data-cs="reset">Partie beenden</button>`;
  }
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-cs]'); if (!b) return;
    const a = b.dataset.cs;
    if (a === 'w') { S.chat = { color: 'w', moves: [] }; Z.save(); }
    if (a === 'b') { S.chat = { color: 'b', moves: [], waiting: true }; Z.save(); }
    if (a === 'copy') { Z.copyText(msgText(), b); C().justMoved = false; Z.save(); return; }
    if (a === 'reset') return Z.twoStep(b, 'Wirklich beenden?', () => { S.chat = null; Z.save(); draw(); });
    if (a === 'load') {
      const mv = decodeGame($('#cs-in', el).value || ''); if (!mv) return Z.toast('Kein gültiger Zugcode gefunden. Er beginnt mit ZUGZWANG:');
      if (!C()) S.chat = { color: mv.length % 2 === 0 ? 'w' : 'b', moves: mv };
      else { if (mv.length < C().moves.length || C().moves.some((u, i) => mv[i] !== u)) return Z.toast('Dieser Code passt nicht zu eurer Partie.'); C().moves = mv; }
      C().justMoved = false; Z.save(); Z.ding(true);
    }
    draw();
  });
  draw();
} });

/* ---------- guilds & city wars ---------- */
const CITIES = ['Zürich', 'Winterthur', 'Bern', 'Basel', 'Genf', 'Lausanne', 'Luzern', 'St. Gallen', 'Lugano', 'Zug', 'Biel', 'Chur', 'Wien', 'Berlin', 'München', 'Hamburg', 'Budapest'];
Z.view('gilden', { title: 'Gilden & Städte-Krieg', group: 'community', icon: '&#127984;', color: '#8a5a1f', desc: 'Tritt einer Gilde bei und sammle Punkte für deine Stadt.', render(root) {
  root.appendChild(Z.h(`<div class="view-head"><h1>Gilden &amp; Städte-Krieg</h1><span class="note">Woche ${Z.weekKey().split('-W')[1]}</span></div>`));
  const me = Z.h(`<div class="card stack"><h2 style="font-size:18px">Deine Zugehörigkeit</h2><div class="cards2"><label class="stack"><span class="eyebrow">Stadt</span><select id="gd-city">${['', ...CITIES].map(c => `<option ${S.city === c ? 'selected' : ''} value="${esc(c)}">${c || 'Stadt wählen'}</option>`).join('')}</select></label><label class="stack"><span class="eyebrow">Gilde</span><input class="search" id="gd-guild" maxlength="30" placeholder="Name deiner Gilde" value="${esc(S.guild || '')}" autocomplete="off"></label></div><p class="note">Deine Ligapunkte dieser Woche (Siege, Aufgaben, Turniere) zählen für deine Stadt und deine Gilde. Du hast <b class="num">${Z.leaguePts()}</b> Punkte beigetragen.</p></div>`);
  root.appendChild(me);
  me.querySelector('#gd-city').onchange = e => { S.city = e.target.value; Z.save(); Z.emit('league'); Z.route(); };
  me.querySelector('#gd-guild').onchange = e => { S.guild = e.target.value.trim(); Z.save(); Z.emit('league'); };
  const box = Z.h('<div class="cards2"><div class="card flush" id="gd-cities"><div class="note" style="padding:16px">Lade …</div></div><div class="card flush" id="gd-guilds"></div></div>'); root.appendChild(box);
  const render = players => {
    const wk = Z.weekKey(), cities = {}, guilds = {};
    for (const p of players) { if (p.week !== wk) continue; if (p.city) { (cities[p.city] = cities[p.city] || { pts: 0, n: 0 }); cities[p.city].pts += p.weekPts || 0; cities[p.city].n++; } if (p.guild) { const k = p.guild.toLowerCase(); (guilds[k] = guilds[k] || { name: p.guild, pts: 0, n: 0 }); guilds[k].pts += p.weekPts || 0; guilds[k].n++; } }
    const cr = Object.entries(cities).sort((a, b) => b[1].pts - a[1].pts);
    const gr = Object.values(guilds).sort((a, b) => b.pts - a.pts);
    $('#gd-cities', box).innerHTML = `<div class="pad"><h2 style="font-size:18px">&#9876; Städte-Krieg</h2></div>${cr.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>Stadt</th><th>Spieler</th><th>Punkte</th></tr></thead><tbody>${cr.map(([c, v], i) => `<tr class="${c === S.city ? 'me' : ''}"><td>${i === 0 ? '&#128081;' : i + 1}</td><td>${esc(c)}</td><td class="num">${v.n}</td><td class="num"><b>${v.pts}</b></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Noch keine Stadt hat diese Woche Punkte.</div>'}`;
    $('#gd-guilds', box).innerHTML = `<div class="pad"><h2 style="font-size:18px">&#128737; Gilden</h2></div>${gr.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>Gilde</th><th>Mitglieder</th><th>Punkte</th></tr></thead><tbody>${gr.map((g, i) => `<tr class="${S.guild && g.name.toLowerCase() === S.guild.toLowerCase() ? 'me' : ''}"><td>${i + 1}</td><td>${esc(g.name)}</td><td class="num">${g.n}</td><td class="num"><b>${g.pts}</b></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Noch keine Gilde hat diese Woche Punkte.</div>'}`;
  };
  const self = [{ id: 'me', city: S.city, guild: S.guild, week: Z.weekKey(), weekPts: Z.leaguePts() }];
  if (Z.online && Z.online.ready() && Z.online.allPlayers) Z.online.allPlayers().then(list => render(list.length ? list : self)).catch(() => render(self));
  else { render(self); box.appendChild(Z.h('<p class="note">In der lokalen Version siehst du nur deine eigenen Punkte. Mit dem Claude-Link treten alle Spielerinnen und Spieler gegeneinander an.</p>')); }
} });

/* ---------- play-money bets & spectator reactions (ZugzwangTV) ---------- */
EC.bets = EC.bets || [];
const odds = p => Math.max(1.05, Math.round(0.95 / Math.max(0.03, p) * 100) / 100);
const betFor = id => EC.bets.find(b => b.id === id && !b.settled);
function place(id, pick, amount, o, label) {
  if (betFor(id)) return Z.toast('Auf diese Partie hast du schon gewettet.');
  if (!Z.spendCoins(amount)) return Z.toast('Nicht genug Münzen. Münzen verdienst du beim Spielen.');
  EC.bets.push({ id, pick, amount, odds: o, label, at: Date.now() }); if (EC.bets.length > 100) EC.bets.shift(); Z.save(); Z.emit('eco');
  Z.toast(`&#127922; Wette: ${amount} Münzen auf <b>${esc({ w: 'Weiß', d: 'Remis', b: 'Schwarz' }[pick])}</b> (Quote ${o})`);
}
function settle(id, result) {
  const b = betFor(id); if (!b) return;
  const win = (result === '1-0' && b.pick === 'w') || (result === '0-1' && b.pick === 'b') || ((result === '½-½' || result === '1/2-1/2') && b.pick === 'd');
  b.settled = true; b.won = win;
  if (win) { const pay = Math.round(b.amount * b.odds); EC.coins += pay; Z.toast(`&#129689; <b>Wette gewonnen!</b> +${pay} Münzen (${esc(b.label)})`); Z.confetti && Z.confetti(); } else Z.toast(`Wette verloren (${esc(b.label)}).`);
  Z.save(); Z.emit('eco');
}
function betPanel(id, pW, pD, label, closed) {
  const b = betFor(id);
  if (b) return `<div class="bet card-in"><b>&#127922; Deine Wette</b><span>${b.amount} &#129689; auf ${({ w: 'Weiß', d: 'Remis', b: 'Schwarz' })[b.pick]} · Quote ${b.odds}</span></div>`;
  if (closed) return '<div class="bet card-in note">Wetten für diese Partie geschlossen.</div>';
  const pB = Math.max(0.03, 1 - pW - pD);
  return `<div class="bet card-in"><div class="spread"><b>&#127922; Wette mit Spielgeld</b><span class="note">&#129689; ${EC.coins}</span></div><div class="bet-amt">${[10, 50, 100].map(n => `<button type="button" class="chip-btn ${n === (Z._betAmt || 10) ? 'on' : ''}" data-amt="${n}">${n}</button>`).join('')}</div><div class="bet-opts"><button type="button" class="btn" data-bet="w" data-o="${odds(pW)}" data-id="${esc(id)}" data-l="${esc(label)}">Weiß<small>${odds(pW)}</small></button><button type="button" class="btn" data-bet="d" data-o="${odds(pD)}" data-id="${esc(id)}" data-l="${esc(label)}">Remis<small>${odds(pD)}</small></button><button type="button" class="btn" data-bet="b" data-o="${odds(pB)}" data-id="${esc(id)}" data-l="${esc(label)}">Schwarz<small>${odds(pB)}</small></button></div><small class="note">Nur Münzen (Spielgeld). Edelsteine kann man nicht setzen.</small></div>`;
}
const REACTIONS = ['&#128293;', '&#128561;', '&#128079;', '&#129321;', '&#128514;', '&#9822;'];
const reactBar = () => `<div class="react-bar">${REACTIONS.map(r => `<button type="button" class="react" data-react="${r}">${r}</button>`).join('')}</div>`;
function floatReaction(sym, host) { const h = host || document.querySelector('.boardcol'); if (!h) return; const s = document.createElement('span'); s.className = 'react-float'; s.innerHTML = sym; s.style.left = (20 + Math.random() * 60) + '%'; h.appendChild(s); setTimeout(() => s.remove(), 2200); }
document.addEventListener('click', e => {
  const a = e.target.closest('[data-amt]'); if (a) { Z._betAmt = +a.dataset.amt; a.parentElement.querySelectorAll('[data-amt]').forEach(x => x.classList.toggle('on', x === a)); return; }
  const b = e.target.closest('[data-bet]'); if (b) { place(b.dataset.id, b.dataset.bet, Z._betAmt || 10, +b.dataset.o, b.dataset.l); const card = b.closest('.bet'); if (card) card.outerHTML = betPanel(b.dataset.id); return; }
  const r = e.target.closest('[data-react]'); if (r) { floatReaction(r.dataset.react, r.closest('.play') && r.closest('.play').querySelector('.boardcol')); for (let i = 0; i < 2; i++) setTimeout(() => floatReaction(r.dataset.react, r.closest('.play') && r.closest('.play').querySelector('.boardcol')), 200 + i * 250); }
  const t = e.target.closest('[data-tip]'); if (t) { Z._tvTip = t.dataset.tip; t.parentElement.querySelectorAll('[data-tip]').forEach(x => x.classList.toggle('on', x === t)); }
});
// bot championship hooks (play.js calls these)
Z.tvExtras = g => {
  if (!g) return '';
  const p = E.parseFEN(g.fens[g.fens.length - 1]);
  const e = Z.expected(g.w.elo, g.b.elo), pD = 0.18;
  let tip = '';
  if (!g.over) {
    if (!g._cands || g._candsAt !== g.moves.length) { const ms = E.legalMoves(p).sort(() => Math.random() - .5).slice(0, 4); g._cands = ms.map(m => ({ u: E.uci(m), s: E.san(p, m) })); g._candsAt = g.moves.length; Z._tvTip = null; }
    tip = `<div class="bet card-in"><b>&#127919; Nächster Zug?</b><div class="bet-amt">${g._cands.map(c => `<button type="button" class="chip-btn ${Z._tvTip === c.u ? 'on' : ''}" data-tip="${c.u}">${Z.fig(c.s)}</button>`).join('')}</div><small class="note">Richtig getippt: +15 Münzen</small></div>`;
  }
  return betPanel('tv-' + g.id, e * (1 - pD), pD, `${g.w.name} – ${g.b.name}`, g.moves.length > 8 || g.over) + tip + reactBar();
};
Z.tvMove = (g, u) => { if (Z._tvTip && g._candsAt === g.moves.length - 1) { if (Z._tvTip === u) { EC.coins += 15; Z.save(); Z.emit('eco'); Z.toast('&#127919; Richtig getippt! +15 Münzen'); } Z._tvTip = null; } };
Z.tvEnd = g => settle('tv-' + g.id, g.over);
// live tournament games (tv.js calls these)
Z.liveBetPanel = (gg, ev) => {
  const id = 'live-' + gg.gid;
  if (gg.result !== '*') return betFor(id) ? '' : '';
  const cp = ev == null ? 0 : ev, pw = E.winPct(cp) / 100, pD = 0.35;
  return betPanel(id, pw * (1 - pD), pD, `${gg.tags.White} – ${gg.tags.Black}`, false) + reactBar();
};
Z.settleLive = games => { for (const g of games) if (g.result !== '*') settle('live-' + g.gid, g.result); };
Z.view('wetten', { title: 'Meine Wetten', group: 'zusehen', icon: '&#127922;', color: '#7a5a1f', desc: 'Spielgeld-Wetten auf TV- und Live-Partien.', render(root) {
  const list = EC.bets.slice().reverse();
  const won = list.filter(b => b.won).reduce((a, b) => a + Math.round(b.amount * b.odds), 0), staked = list.reduce((a, b) => a + b.amount, 0);
  root.appendChild(Z.h(`<div class="view-head"><h1>Meine Wetten</h1><span class="note">Nur Spielgeld · Einsatz gesamt ${staked} &#129689; · ausgezahlt ${won} &#129689;</span></div>`));
  root.appendChild(Z.h(`<div class="card flush">${list.length ? `<div class="table-wrap"><table><thead><tr><th>Partie</th><th>Tipp</th><th>Einsatz</th><th>Quote</th><th>Status</th></tr></thead><tbody>${list.map(b => `<tr><td>${esc(b.label)}</td><td>${({ w: 'Weiß', d: 'Remis', b: 'Schwarz' })[b.pick]}</td><td class="num">${b.amount}</td><td class="num">${b.odds}</td><td>${!b.settled ? '<span class="chip d">offen</span>' : b.won ? `<span class="chip w">+${Math.round(b.amount * b.odds)}</span>` : '<span class="chip l">verloren</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><b>Noch keine Wetten</b>Wette im ZugzwangTV mit Münzen auf die Bot-Meisterschaft oder Live-Turniere.</div>'}</div>`));
} });
})(window.Z = window.Z || {});
