/* Zugzwang – feel & comfort: wood sound + haptics + mate quake, talking bots, time controls up to 7 days,
   rated/unrated, beginner matchmaking, one-click friend links, quick-reaction chat, smart notifications,
   one-hand controls, install as app (Claude desktop app or local web app) and offline mode. */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S;
const APP_LINK = 'https://claude.ai/artifact/S4DvkYWXevxPiEQo3hiJfV';
const inClaude = () => !!(window.claude && window.claude.use);
S.feel = Object.assign({ vibrate: true, talk: true, confirm: false, notify: false, voiceName: '' }, S.feel || {});
const F = S.feel;

/* ---------- time controls (ordered), incl. correspondence ---------- */
const TCS = [['1', 60000, 0, 'bullet', '1 Min'], ['1+1', 60000, 1000, 'bullet', '1 | 1'], ['3', 180000, 0, 'blitz', '3 Min'], ['3+2', 180000, 2000, 'blitz', '3 | 2'], ['5', 300000, 0, 'blitz', '5 Min'], ['10', 600000, 0, 'rapid', '10 Min'], ['15', 900000, 0, 'rapid', '15 Min'], ['15+10', 900000, 10000, 'rapid', '15 | 10'], ['none', 0, 0, 'casual', 'Unbegrenzt'], ['d1', 86400000, 0, 'daily', '1 Tag'], ['d7', 604800000, 0, 'daily', '7 Tage']];
for (const k of Object.keys(Z.TC)) delete Z.TC[k];
for (const [k, base, inc, cat, label] of TCS) Z.TC[k] = { base, inc, cat, label, perMove: cat === 'daily' };
Z.TC_ORDER = TCS.map(t => t[0]);
Z.CAT.daily = 'Täglich'; Z.CAT.casual = 'Unbegrenzt';
if (S.ratings.daily == null) { S.ratings.daily = 800; S.rh.daily = [800]; }
Z.fmtClock = ms => {
  ms = Math.max(0, ms);
  if (ms >= 86400000) { const d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000); return `${d} T ${h} Std`; }
  if (ms >= 3600000) { const h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000); return `${h} Std ${m} Min`; }
  if (ms < 20000) { const s = ms / 1000; return '0:' + (s < 10 ? '0' : '') + s.toFixed(1); }
  const t = Math.ceil(ms / 1000); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
};

/* ---------- wood click + haptics + mate quake ---------- */
let ac = null;
const audio = () => { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; };
function wood(t0, gain, pitch) {
  const a = audio(), t = a.currentTime + (t0 || 0);
  // the "tock": a short resonant body
  const o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(pitch * 2.2, t); o.frequency.exponentialRampToValueAtTime(pitch, t + 0.05);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.1);
  // the "click": filtered noise for the hard wooden edge
  const n = a.createBuffer(1, Math.floor(a.sampleRate * 0.03), a.sampleRate), d = n.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6);
  const src = a.createBufferSource(); src.buffer = n; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 2.5; const g2 = a.createGain(); g2.gain.value = gain * 1.4;
  src.connect(f).connect(g2).connect(a.destination); src.start(t);
}
const buzz = p => { if (F.vibrate && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) try { navigator.vibrate(p); } catch (e) { } };
Z.clack = capture => {
  if (!S.sound) { buzz(capture ? 25 : 12); return; }
  try { if (capture) { wood(0, 0.55, 150); wood(0.045, 0.35, 210); } else wood(0, 0.45, 190); } catch (e) { }
  buzz(capture ? [18, 30, 18] : 12);
};
Z.quake = () => { const el = document.querySelector('.boardcol') || document.getElementById('view'); if (!el) return; el.classList.remove('quake'); void el.offsetWidth; el.classList.add('quake'); buzz([60, 40, 140]); if (S.sound) try { wood(0, 0.7, 90); wood(0.08, 0.5, 70); } catch (e) { } };
Z.on('gameEnd', rec => { if (rec.reason === 'checkmate') setTimeout(Z.quake, 60); });

/* ---------- voice: Claude voice in the artifact, best German voice locally ---------- */
let ttsP = null;
const pickVoice = () => { const vs = (window.speechSynthesis && speechSynthesis.getVoices()) || []; const de = vs.filter(v => /^de/i.test(v.lang)); if (F.voiceName) { const v = vs.find(x => x.name === F.voiceName); if (v) return v; } return de.find(v => /natural|neural|online/i.test(v.name)) || de.find(v => /google/i.test(v.name)) || de[0] || null; };
Z.voices = () => ((window.speechSynthesis && speechSynthesis.getVoices()) || []).filter(v => /^de/i.test(v.lang));
Z.say = async (text, o = {}) => {
  if (S.voice === false) return;
  // speakable German: no piece glyphs, spell out piece letters in moves (Sf3 -> Springer f3)
  const clean = String(text).replace(/<[^>]+>/g, '').replace(/[♔-♟]/g, '')
    .replace(/\b([KDTLS])x?([a-h][1-8])/g, (m, p, sq) => ({ K: 'König', D: 'Dame', T: 'Turm', L: 'Läufer', S: 'Springer' })[p] + ' ' + sq)
    .replace(/\b([KQRBN])x?([a-h][1-8])/g, (m, p, sq) => ({ K: 'König', Q: 'Dame', R: 'Turm', B: 'Läufer', N: 'Springer' })[p] + ' ' + sq)
    .slice(0, o.long ? 1900 : 300);
  if (inClaude()) {
    try { ttsP = ttsP || window.claude.use('tts'); const t = await ttsP; if (t) { t.speak(clean, { voice: F.claudeVoice || 'rounded', language: 'de', rate: F.rate || 1 }).catch(() => { }); return; } } catch (e) { }
  }
  try { const s = window.speechSynthesis; if (!s) return; s.cancel(); const u = new SpeechSynthesisUtterance(clean); u.lang = 'de-DE'; u.rate = F.rate || 1.02; u.pitch = 1.02; const v = pickVoice(); if (v) u.voice = v; s.speak(u); } catch (e) { }
};

/* ---------- talking bots (a comment after every move) ---------- */
const PIECE = { p: 'Bauern', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' };
const pk = (a, seed) => a[Math.abs(seed) % a.length];
const POSITIONAL = ['Hier habe ich eine Menge positioneller Optionen.', 'Das Zentrum ist der Schlüssel in dieser Stellung.', 'Ich muss meine Figuren besser koordinieren.', 'Ein ruhiger Moment. Ich baue meine Stellung auf.', 'Meine Läufer suchen offene Diagonalen.', 'Mal sehen, ob du meinen Plan durchschaust.', 'Ich bereite etwas vor …', 'Jeder Zug zählt jetzt.', 'Hmm, wohin mit meinem Springer?', 'Ich verstärke erst einmal meine Bauernstruktur.'];
const FIRST = { e4: 'Es gibt viele gute Verteidigungen gegen 1.e4!', d4: '1.d4, das Damenbauernspiel. Solide gewählt!', c4: 'Die Englische Eröffnung. Sehr flexibel!', Nf3: 'Ein ruhiger, kluger Start.', g3: 'Fianchetto? Du magst es positionell.', b3: 'Larsen-Eröffnung, mutig!', f4: 'Die Bird-Eröffnung, eher selten!' };
Z.botComment = G => {
  const n = G.moves.length; if (!n) return null;
  const meFirst = E.parseFEN(G.startFen).turn === G.myColor;
  const last = G.moves[n - 1], botMoved = (n % 2 === 0) === meFirst;
  const seed = G.id % 97 + n;
  if (G._cmtFor === n && G._cmt) return G._cmt;
  let c = null;
  const pos = E.parseFEN(G.fens[n - 1]), mv = E.fromUci(pos, last.uci);
  const op = Z.openingOf(G.moves.map(m => m.uci), G.startFen), prevOp = n > 1 ? Z.openingOf(G.moves.slice(0, n - 1).map(m => m.uci), G.startFen) : null;
  const swing = (G.botScore || 0) - (G._lastScore || 0);
  if (/#$/.test(last.san)) c = botMoved ? 'Schachmatt! Gut gespielt bis hierhin.' : 'Schachmatt … Respekt!';
  else if (n <= 2 && !botMoved && FIRST[last.san.replace(/[+#]/g, '')]) c = FIRST[last.san.replace(/[+#]/g, '')];
  else if (op && (!prevOp || prevOp[1] !== op[1]) && n <= 16) c = pk([`Ah, die ${op[1]}! Die kenne ich gut.`, `Wir sind jetzt in der ${op[1]}.`, `${op[1]}, ein Klassiker.`], seed);
  else if (/\+$/.test(last.san)) c = botMoved ? pk(['Schach! Pass auf deinen König auf.', 'Schach. Was machst du jetzt?'], seed) : pk(['Schach? Ich finde schon ein Feld.', 'Uff, Schach!'], seed);
  else if (mv && mv.flag >= 3 && mv.flag <= 4) c = botMoved ? 'Ich bringe meinen König in Sicherheit.' : 'Gute Idee, rochieren ist wichtig.';
  else if (mv && mv.cap && E.typeOf(mv.cap) !== 'p') c = botMoved ? pk([`Danke für den ${PIECE[E.typeOf(mv.cap)]}!`, `Den ${PIECE[E.typeOf(mv.cap)]} nehme ich gern.`], seed) : pk([`Autsch, mein ${PIECE[E.typeOf(mv.cap)]}!`, `Hm, meinen ${PIECE[E.typeOf(mv.cap)]} habe ich übersehen.`], seed);
  else if (!botMoved && swing > 250) c = pk(['Danke, das hilft mir sehr!', 'Bist du sicher? Das sieht gut für mich aus.'], seed);
  else if (!botMoved && swing < -200) c = pk(['Starker Zug! Damit habe ich nicht gerechnet.', 'Oh, gut gesehen.'], seed);
  else if (G.botScore > 500) c = pk(['Ich glaube, ich stehe auf Gewinn.', 'Das läuft gut für mich.'], seed);
  else if (G.botScore > 150) c = pk(['Ich stehe etwas besser, glaube ich.', 'Langsam bekomme ich die Oberhand.'], seed);
  else if (G.botScore < -500) c = pk(['Oh nein, das sieht schlecht für mich aus.', 'Du spielst richtig stark heute.'], seed);
  else if (G.botScore < -150) c = pk(['Du setzt mich unter Druck!', 'Ich muss mich verteidigen.'], seed);
  else c = pk(POSITIONAL, seed);
  G._cmtFor = n; G._cmt = c; G._lastScore = G.botScore || 0;
  if (botMoved && F.talk && n !== G._spoken && Z.current() === 'partie') { G._spoken = n; Z.say(c); }
  return c;
};

/* ---------- beginner-friendly matchmaking (invisible) ---------- */
Z.matchElo = cat => {
  const r = S.ratings[cat] || 800;
  const rated = S.games.filter(g => (g.kind === 'bot' || g.kind === 'royale' || g.kind === 'tourney') && g.opp !== 'local');
  let elo = r;
  if (rated.length < 10) elo -= (10 - rated.length) * 45;               // the first games are easier
  const last = rated.slice(0, 3).map(g => Z.resultFor(g));
  if (last.length === 3 && last.every(x => x === 'l')) elo -= 150;        // losing streak: take some pressure off
  if (last.length === 3 && last.every(x => x === 'w')) elo += 100;        // winning streak: a bit more challenge
  return Math.max(50, Math.min(3000, Math.round(elo / 50) * 50));
};

/* ---------- one-click friend link (#zug-…) ---------- */
const linkFor = moves => `${APP_LINK}#zug-${moves.length ? moves.join('-') : 'neu'}`;
Z.challengeLink = () => linkFor([]);
Z.chatLink = moves => linkFor(moves);
Z.shareChallenge = (moves, el) => {
  const link = linkFor(moves || []);
  const text = moves && moves.length ? `Ich habe gezogen! Du bist dran: ${link}` : `Lust auf eine Partie Schach? Ein Klick und das Brett ist offen: ${link}`;
  return `<div class="share-row"><a class="btn primary" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">&#128172; WhatsApp</a><a class="btn" href="https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text.replace(link, '').trim())}" target="_blank" rel="noopener">Telegram</a><button class="btn" type="button" data-copylink="${esc(link)}">Link kopieren</button></div>`;
};
function catchGameHash() {
  const m = location.hash.match(/^#zug-(neu|[a-h1-8qrbn]{4,5}(?:-[a-h1-8qrbn]{4,5})*)$/i); if (!m) return;
  const moves = m[1].toLowerCase() === 'neu' ? [] : m[1].toLowerCase().split('-');
  let p = E.parseFEN(E.START); for (const u of moves) { const mv = E.fromUci(p, u); if (!mv) { location.replace('#chatschach'); return; } p = E.play(p, mv); }
  S.chat = { color: p.turn, moves, justMoved: false, viaLink: true }; Z.save();
  location.replace('#chatschach');
  setTimeout(() => Z.toast(moves.length ? `Dein Freund hat gezogen. Du spielst ${p.turn === 'w' ? 'Weiß' : 'Schwarz'}!` : 'Herausforderung angenommen! Du spielst Weiß und beginnst.'), 400);
}
catchGameHash(); window.addEventListener('hashchange', catchGameHash);
document.addEventListener('click', e => { const b = e.target.closest('[data-copylink]'); if (b) Z.copyText(b.dataset.copylink, b); const c = e.target.closest('[data-challenge]'); if (c) { S.chat = { color: 'b', moves: [], waiting: true }; Z.save(); Z.go('chatschach'); } });

/* ---------- chat: quick reactions for everyone, free text only with friends ---------- */
const QUICK = ['Viel Glück!', 'Starker Zug!', 'Ups, verklickt!', 'Gutes Spiel!', 'Danke!', 'Hmm …', 'Revanche?'];
const BOT_REPLY = { 'Viel Glück!': 'Danke, dir auch!', 'Starker Zug!': 'Danke! Du spielst aber auch gut.', 'Ups, verklickt!': 'Das passiert den Besten.', 'Gutes Spiel!': 'Fand ich auch!', 'Danke!': 'Gern geschehen.', 'Hmm …': 'Nachdenken lohnt sich!', 'Revanche?': 'Immer gern!' };
let chatUnsub = null; const CHAT = { gid: null, msgs: [], friend: false };
Z.on('onlineGame', async ({ gid, opp }) => {
  if (chatUnsub) chatUnsub(); CHAT.gid = gid; CHAT.msgs = []; CHAT.friend = false;
  const db = Z.online && Z.online.db && Z.online.db(); if (!db) return;
  try { const s = await db.doc('data/users/' + Z.online.uid() + '/friends').get(); CHAT.friend = s.exists && (s.data().ids || []).includes(opp); } catch (e) { }
  chatUnsub = db.collection('gamechat').where('gid', '==', gid).limit(200).onSnapshot(s => { const before = CHAT.msgs.length; CHAT.msgs = s.docs.map(d => d.data()).sort((a, b) => a.at - b.at); if (CHAT.msgs.length > before) { const m = CHAT.msgs[CHAT.msgs.length - 1]; if (m.by !== Z.online.uid()) { Z.notify && Z.notify((Z.game() && Z.game().oppName || 'Dein Gegner') + ': ' + m.text); } } Z.refreshGame && Z.refreshGame(); }, () => { });
});
Z.chatHTML = G => {
  if (!G || G.review) return '';
  if (G.kind === 'online') {
    const mine = Z.online && Z.online.uid();
    const list = CHAT.msgs.slice(-6).map(m => `<div class="cm ${m.by === mine ? 'me' : ''}">${esc(m.text)}</div>`).join('');
    return `<div class="chatbox"><div class="cm-list">${list || '<span class="note">Sag Hallo mit einer Schnell-Reaktion.</span>'}</div><div class="quick">${QUICK.map(q => `<button type="button" data-quick="${esc(q)}">${esc(q)}</button>`).join('')}</div>${CHAT.friend ? '<form class="inline-form" data-chatform="1"><input class="search" name="t" maxlength="200" placeholder="Nachricht an deinen Freund" autocomplete="off" aria-label="Nachricht"><button class="btn" type="submit">Senden</button></form>' : '<small class="note">Freier Chat ist nur mit Freunden möglich.</small>'}</div>`;
  }
  if (['bot', 'royale', 'tourney'].includes(G.kind)) return `<div class="quick bot-quick">${QUICK.slice(0, 5).map(q => `<button type="button" data-quick="${esc(q)}">${esc(q)}</button>`).join('')}</div>`;
  return '';
};
async function sendChat(text, quick) {
  const G = Z.game(); if (!G) return;
  if (G.kind !== 'online') { G.msg = BOT_REPLY[text] || 'Danke!'; Z.say(G.msg); Z.refreshGame(); setTimeout(() => { if (G.msg === (BOT_REPLY[text] || 'Danke!')) { G.msg = ''; } }, 6000); return; }
  if (!quick && !CHAT.friend) return;
  const db = Z.online.db(); await db.collection('gamechat').add({ gid: G.online.gid, by: Z.online.uid(), text: String(text).slice(0, 200), quick: !!quick, at: Date.now() }).catch(() => Z.toast('Nachricht konnte nicht gesendet werden.'));
}
document.addEventListener('click', e => { const q = e.target.closest('[data-quick]'); if (q) sendChat(q.dataset.quick, true); });
document.addEventListener('submit', e => { const f = e.target.closest('[data-chatform]'); if (!f) return; e.preventDefault(); const t = f.t.value.trim(); if (t) { sendChat(t, false); f.t.value = ''; } });

/* ---------- smart notifications ---------- */
let desktopP = null;
const desktop = () => (desktopP = desktopP || (inClaude() ? window.claude.use('desktop').catch(() => null) : Promise.resolve(null)));
Z.notify = async text => {
  if (!F.notify || !document.hidden) return;
  const d = await desktop();
  if (d && d.notification) { d.notification.show({ body: String(text).slice(0, 300) }).catch(() => { }); return; }
  try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Zugzwang', { body: String(text), icon: 'icon.svg', tag: 'zugzwang' }); } catch (e) { }
};
Z.enableNotifications = async () => {
  F.notify = true; Z.save();
  const d = await desktop(); if (d && d.notification) return 'desktop';
  if (!('Notification' in window)) return 'none';
  if (Notification.permission === 'granted') return 'granted';
  try { return await Notification.requestPermission(); } catch (e) { return 'denied'; }
};
// emotional triggers instead of boring reminders
const _remote = Z.applyRemoteMove;
Z.applyRemoteMove = u => {
  const G = Z.game(); let txt = null;
  if (G && G.kind === 'online' && document.hidden) {
    const p = E.parseFEN(G.fens[G.fens.length - 1]); const m = E.fromUci(p, u); const who = G.oppName || 'Dein Gegner';
    if (m) txt = m.cap ? `${who} hat gerade deinen ${PIECE[E.typeOf(m.cap)]} geschlagen – schlägst du zurück?` : /\+|#/.test(E.san(p, m)) ? `${who} gibt dir Schach! Rette deinen König.` : `${who} hat ${E.san(p, m)} gespielt. Du bist dran!`;
  }
  const r = _remote(u); if (txt) Z.notify(txt); return r;
};
const _toast = Z.toast; Z.toast = (html, o) => { if (document.hidden) Z.notify(String(html).replace(/<[^>]+>/g, '').replace(/Annehmen$/, '').trim()); return _toast(html, o); };
// streak in danger: evening reminder while the app is open in the background
setInterval(() => { const h = new Date().getHours(); if (h >= 19 && h <= 21 && !S.days.includes(Z.dayKey()) && Z.streak() > 0 && S.feel.lastNag !== Z.dayKey()) { S.feel.lastNag = Z.dayKey(); Z.save(); Z.notify(`Dein ${Z.streak()}-Tage-Streak brennt noch – ein Rätsel genügt, um ihn zu retten! 🔥`); } }, 10 * 60000);

/* ---------- confirm move (thumb-friendly, optional) ---------- */
Z.confirmGate = (u, apply) => {
  if (!F.confirm) return apply();
  const old = document.getElementById('confirm-bar'); if (old) old.remove();
  const bar = Z.h(`<div class="confirm-bar" id="confirm-bar"><button type="button" class="btn big" id="cf-no">&#10005; Zurück</button><button type="button" class="btn primary big" id="cf-ok">&#10003; Zug bestätigen</button></div>`);
  document.body.appendChild(bar);
  bar.querySelector('#cf-ok').onclick = () => { bar.remove(); apply(); };
  bar.querySelector('#cf-no').onclick = () => { bar.remove(); Z.refreshGame && Z.refreshGame(); };
};

/* ---------- install: Claude desktop app or local web app; offline mode ---------- */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; Z.emit('installable'); });
Z.installState = async () => {
  const d = await desktop();
  if (d && d.install) { const s = await d.install.state().catch(() => 'unavailable'); if (s !== 'unavailable') return { kind: 'claude', state: s }; }
  if (deferredPrompt) return { kind: 'web', state: 'available' };
  if (window.matchMedia && matchMedia('(display-mode: standalone)').matches) return { kind: 'web', state: 'installed' };
  return { kind: inClaude() ? 'claude' : 'web', state: 'unavailable' };
};
Z.install = async () => {
  const d = await desktop();
  if (d && d.install) { const s = await d.install.state().catch(() => 'unavailable'); if (s === 'installed' && d.install.open) return d.install.open(); if (s === 'available') return d.install.request(); }
  if (deferredPrompt) { deferredPrompt.prompt(); const r = await deferredPrompt.userChoice.catch(() => null); deferredPrompt = null; return r && r.outcome; }
  return 'unavailable';
};
// app icon inside the Claude desktop app window
desktop().then(d => { if (!d || !d.app || !d.app.dock) return; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#7fb04a'; x.beginPath(); x.roundRect ? x.roundRect(8, 8, 240, 240, 56) : x.rect(8, 8, 240, 240); x.fill(); x.fillStyle = '#fff'; x.font = '190px "Noto Sans Symbols 2", "Segoe UI Symbol", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('♞', 128, 140); d.app.dock.setIcon(c.toDataURL('image/png')).catch(() => { }); });
// offline: service worker only in the local version (Claude artifacts don't allow service workers)
if (!inClaude() && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => { });
window.addEventListener('offline', () => _toast('&#9992;&#65039; Offline: Bots, Rätsel, Lernpfad und Analyse funktionieren weiter.'));
window.addEventListener('online', () => _toast('Wieder online.'));
})(window.Z = window.Z || {});
