/* Zugzwang – economy: coins (play money, earned only), gems (earned only, cosmetics only), XP, season pass, shop, quests, voice mascot.
   Rules: coins are earned by playing and spent on helpers (no betting anywhere); gems can ONLY be exchanged for fixed cosmetic items; the two never convert into each other.
   Gems can also be bought (Stripe Checkout); they stay cosmetic-only. */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S;

const ECO0 = () => ({ coins: 250, gems: 50, xp: 0, seasonXp: 0, owned: { klassisch: 1, flach: 1, turnier: 1, symbole: 1 }, equip: { knight: null, frame: null, title: null }, pass: { premium: false, claimed: {} }, quests: {}, hearts: 5, heartsAt: Date.now(), freezes: 0, achievements: {}, daily: { day: '', xp: 0 }, goal: 50, log: [] });
S.eco = Object.assign(ECO0(), S.eco || {});
const EC = S.eco;

/* ---------- season ---------- */
Z.SEASON = { id: 's1', name: 'Saison 1: Drachenzeit', ends: new Date(2027, 1, 28, 23, 59).getTime(), tiers: 50, xpPerTier: 400 };
const tierOf = xp => Math.min(Z.SEASON.tiers, Math.floor(xp / Z.SEASON.xpPerTier));
Z.passTier = () => tierOf(EC.seasonXp);
Z.level = () => 1 + Math.floor(Math.sqrt(EC.xp / 60));

/* ---------- cosmetics catalogue (gem prices are fixed) ---------- */
Z.COSMETICS = [
  { id: 'drache', kind: 'knight', name: 'Drachen-Springer', price: 200, desc: 'Dein Springer wird zum Drachen. Auf jedem Brett, in jedem Figurenstil.' },
  { id: 'gold', kind: 'pieces', name: 'Figuren: Gold', price: 300, desc: 'Weiß in Gold, Schwarz in Bronze.' },
  { id: 'neon', kind: 'pieces', name: 'Figuren: Neon', price: 300, desc: 'Leuchtende Konturen in Türkis und Magenta.' },
  { id: 'kristall', kind: 'pieces', name: 'Figuren: Kristall', price: 350, desc: 'Durchscheinende Figuren aus Eis und Rauchglas.' },
  { id: 'marmor', kind: 'board', name: 'Brett: Marmor', price: 150, desc: 'Heller und dunkler Marmor.' },
  { id: 'lava', kind: 'board', name: 'Brett: Lava', price: 150, desc: 'Glühende Felder für hitzige Partien.' },
  { id: 'eis', kind: 'board', name: 'Brett: Gletscher', price: 150, desc: 'Kühles Blau aus den Alpen.' },
  { id: 'rahmen-gold', kind: 'frame', name: 'Rahmen: Gold', price: 100, desc: 'Goldener Rahmen um deinen Avatar.' },
  { id: 'rahmen-feuer', kind: 'frame', name: 'Rahmen: Feuer', price: 120, desc: 'Flackernder Rahmen um deinen Avatar.' },
  { id: 'titel-taktiker', kind: 'title', name: 'Titel: Taktik-Ass', price: 80, desc: 'Erscheint unter deinem Namen.' },
  { id: 'titel-drache', kind: 'title', name: 'Titel: Drachenbändiger', price: 120, desc: 'Erscheint unter deinem Namen.' }
];
const BOARD_PREMIUM = { marmor: { l: '#ece8e1', d: '#9c958c' }, lava: { l: '#f2c9a0', d: '#a9402a' }, eis: { l: '#e3f1f8', d: '#6f9fbd' } };
for (const [id, c] of Object.entries(BOARD_PREMIUM)) if (!Z.BOARD_THEMES.find(t => t.id === id)) Z.BOARD_THEMES.push({ id, name: Z.COSMETICS.find(x => x.id === id).name.replace('Brett: ', ''), l: c.l, d: c.d, premium: true });
Z.ownsCosmetic = id => !!EC.owned[id];

/* ---------- pass rewards (free and premium track) ---------- */
Z.PASS = [];
for (let t = 1; t <= Z.SEASON.tiers; t++) {
  const free = t % 5 === 0 ? { gems: 30 } : t % 2 ? { coins: 60 + t * 4 } : { xpBoost: 0, coins: 40 };
  let prem = t % 3 === 0 ? { gems: 60 } : { coins: 120 };
  if (t === 10) prem = { cosmetic: 'neon' }; if (t === 20) prem = { cosmetic: 'rahmen-feuer' }; if (t === 25) free.cosmetic = 'marmor';
  if (t === 30) prem = { cosmetic: 'drache' }; if (t === 40) prem = { cosmetic: 'kristall' }; if (t === 45) free.cosmetic = 'titel-taktiker';
  if (t === 50) { free.ticket = 'zuerich'; prem = { cosmetic: 'gold', gems: 200 }; }
  Z.PASS.push({ tier: t, free, prem });
}
const PREMIUM_PRICE = 950;
const rewardText = r => [r.coins ? `${r.coins} Münzen` : '', r.gems ? `${r.gems} Edelsteine` : '', r.cosmetic ? (Z.COSMETICS.find(c => c.id === r.cosmetic) || {}).name : '', r.ticket ? 'Ticket: Saisonfinale Zürich' : ''].filter(Boolean).join(' + ') || '–';

/* ---------- earning ---------- */
const save = () => { Z.save(); Z.emit('eco'); };
Z.earn = (what, opts = {}) => {
  const T = { puzzle: [15, 3, 0], puzzleWrong: [3, 0, 0], win: [60, 20, 0], draw: [35, 10, 0], loss: [20, 5, 0], lesson: [40, 15, 0], node: [30, 10, 0], royale: [0, 0, 0], feed: [8, 2, 0], solo: [20, 5, 0], quest: [50, 0, 0], goal: [80, 40, 0], rush: [5, 0, 0] }[what] || [0, 0, 0];
  const xp = (opts.xp ?? T[0]), coins = (opts.coins ?? T[1]), gems = (opts.gems ?? T[2]);
  const tierBefore = tierOf(EC.seasonXp);
  EC.xp += xp; EC.seasonXp += xp; EC.coins += coins; EC.gems += gems;
  const d = Z.dayKey(); if (EC.daily.day !== d) EC.daily = { day: d, xp: 0, goalDone: false }; EC.daily.xp += xp;
  questProgress(what);
  if (!EC.daily.goalDone && EC.daily.xp >= EC.goal) { EC.daily.goalDone = true; EC.coins += 40; EC.gems += 5; Z.markActive(); Z.say(`Tagesziel geschafft! ${EC.daily.xp} XP heute.`); Z.toast('&#127881; <b>Tagesziel geschafft!</b> +40 Münzen, +5 Edelsteine'); }
  const tierAfter = tierOf(EC.seasonXp);
  if (tierAfter > tierBefore) { Z.toast(`&#11088; <b>Battle Pass Stufe ${tierAfter}</b> erreicht. Belohnung abholen!`); confetti(); }
  if (xp || coins || gems) floatGain(xp, coins, gems);
  save();
};
Z.on('gameEnd', rec => { if (rec.kind === 'local') return Z.earn('draw', { xp: 20, coins: 0 }); const r = Z.resultFor(rec); Z.earn(r === 'w' ? 'win' : r === 'd' ? 'draw' : 'loss'); if (r === 'w') { achieve('ersterSieg', 'Erster Sieg', 20); if (rec.opp === 'stockfish') achieve('stockfish', 'Stockfish besiegt', 500); } });
Z.on('puzzle', () => { Z.earn('puzzle'); if (S.puzzle.ok >= 25) achieve('taktik25', '25 Aufgaben gelöst', 50); });
Z.on('lesson', () => Z.earn('lesson'));
Z.on('rush', n => Z.earn('rush', { xp: n * 5, coins: n }));
function achieve(id, name, gems) { if (EC.achievements[id]) return; EC.achievements[id] = Date.now(); EC.gems += gems; Z.toast(`&#127942; <b>Erfolg: ${esc(name)}</b> +${gems} Edelsteine`); save(); }
Z.achieve = achieve;

/* ---------- daily quests ---------- */
const QUESTS = [
  { id: 'puzzle3', text: 'Löse 3 Taktikaufgaben', on: ['puzzle', 'feed'], n: 3, reward: { coins: 40, gems: 5 } },
  { id: 'win1', text: 'Gewinne 1 Partie', on: ['win'], n: 1, reward: { coins: 60, gems: 8 } },
  { id: 'lesson1', text: 'Schließe 1 Lektion oder Pfad-Station ab', on: ['lesson', 'node'], n: 1, reward: { coins: 40, gems: 5 } },
  { id: 'play3', text: 'Spiele 3 Partien', on: ['win', 'draw', 'loss'], n: 3, reward: { coins: 50, gems: 5 } }
];
Z.quests = () => { const d = Z.dayKey(); if (EC.quests.day !== d) EC.quests = { day: d, p: {}, done: {} }; return QUESTS.map(q => ({ ...q, have: Math.min(q.n, EC.quests.p[q.id] || 0), done: !!EC.quests.done[q.id] })); };
function questProgress(what) {
  Z.quests();
  for (const q of QUESTS) if (q.on.includes(what) && !EC.quests.done[q.id]) {
    EC.quests.p[q.id] = (EC.quests.p[q.id] || 0) + 1;
    if (EC.quests.p[q.id] >= q.n) { EC.quests.done[q.id] = true; EC.coins += q.reward.coins; EC.gems += q.reward.gems; EC.xp += 50; EC.seasonXp += 50; setTimeout(() => Z.toast(`&#9989; <b>Quest erledigt:</b> ${esc(q.text)} · +${q.reward.coins} Münzen, +${q.reward.gems} Edelsteine`), 400); }
  }
}

/* ---------- hearts (Duolingo-style) ---------- */
const HEART_MS = 30 * 60000;
Z.hearts = () => { if (EC.hearts < 5) { const n = Math.floor((Date.now() - EC.heartsAt) / HEART_MS); if (n > 0) { EC.hearts = Math.min(5, EC.hearts + n); EC.heartsAt += n * HEART_MS; if (EC.hearts === 5) EC.heartsAt = Date.now(); Z.save(); } } else EC.heartsAt = Date.now(); return EC.hearts; };
Z.loseHeart = () => { Z.hearts(); if (EC.hearts > 0) { if (EC.hearts === 5) EC.heartsAt = Date.now(); EC.hearts--; save(); } return EC.hearts; };
Z.nextHeartIn = () => EC.hearts >= 5 ? 0 : Math.max(0, HEART_MS - (Date.now() - EC.heartsAt));

/* ---------- spending ---------- */
Z.spendCoins = n => { if (EC.coins < n) return false; EC.coins -= n; save(); return true; };
Z.buyCosmetic = id => {
  const c = Z.COSMETICS.find(x => x.id === id); if (!c || EC.owned[id]) return false;
  if (EC.gems < c.price) { Z.toast(`Dir fehlen ${c.price - EC.gems} Edelsteine. Verdiene welche im Battle Pass oder mit Quests.`); return false; }
  EC.gems -= c.price; EC.owned[id] = Date.now(); Z.toast(`&#128142; <b>${esc(c.name)}</b> gehört jetzt dir.`); confetti(); save(); return true;
};
Z.equip = id => {
  const c = Z.COSMETICS.find(x => x.id === id); if (!c || !EC.owned[id]) return;
  if (c.kind === 'knight') { EC.equip.knight = EC.equip.knight === id ? null : id; save(); Z.rebuildSprite && Z.rebuildSprite(); Z.route(); }
  else if (c.kind === 'pieces') Z.setPieceSet(id);
  else if (c.kind === 'board') { S.boardTheme = id; Z.applyTheme(); save(); }
  else if (c.kind === 'frame') { EC.equip.frame = EC.equip.frame === id ? null : id; save(); Z.route(); }
  else if (c.kind === 'title') { EC.equip.title = EC.equip.title === id ? null : id; save(); Z.route(); }
};
function grant(r) { if (r.coins) EC.coins += r.coins; if (r.gems) EC.gems += r.gems; if (r.cosmetic) EC.owned[r.cosmetic] = Date.now(); if (r.ticket) EC.owned['ticket-' + r.ticket] = Date.now(); }

/* ---------- voice mascot ---------- */
Z.say = (text) => {
  if (S.voice === false) return;
  try {
    const synth = window.speechSynthesis; if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/<[^>]+>/g, ''));
    u.lang = 'de-DE'; u.rate = 1.05; u.pitch = 1.15;
    const v = synth.getVoices().find(v => /^de/i.test(v.lang)); if (v) u.voice = v;
    synth.speak(u);
  } catch (e) { /* no speech */ }
};

/* ---------- fx ---------- */
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'confetti'; const cols = ['#7fb04a', '#e0b34a', '#5b8fd6', '#dc4a3d', '#1fb5a3'];
  for (let i = 0; i < 60; i++) { const s = document.createElement('i'); s.style.left = Math.random() * 100 + 'vw'; s.style.background = cols[i % cols.length]; s.style.animationDelay = Math.random() * 0.4 + 's'; s.style.transform = `rotate(${Math.random() * 360}deg)`; box.appendChild(s); }
  document.body.appendChild(box); setTimeout(() => box.remove(), 2200);
}
Z.confetti = confetti;
function floatGain(xp, coins, gems) {
  const el = document.createElement('div'); el.className = 'gain';
  el.innerHTML = [xp ? `<span>+${xp} XP</span>` : '', coins ? `<span>+${coins} &#129689;</span>` : '', gems ? `<span>+${gems} &#128142;</span>` : ''].join('');
  document.body.appendChild(el); setTimeout(() => el.remove(), 1600);
}

/* ---------- wallet in the rail ---------- */
function paintWallet() {
  const w = $('#wallet'); if (!w) return;
  const t = Z.passTier();
  w.innerHTML = `<a href="#shop" title="Münzen (Spielgeld)"><span>&#129689;</span><b class="num">${EC.coins}</b></a><a href="#shop" title="Edelsteine (nur für Kosmetik)"><span>&#128142;</span><b class="num">${EC.gems}</b></a><a href="#pass" title="Battle Pass"><span>&#11088;</span><b class="num">${t}</b></a><a href="#pfad" title="Herzen"><span>&#10084;&#65039;</span><b class="num">${Z.hearts()}</b></a>`;
}
Z.on('eco', paintWallet); Z.on('league', paintWallet);
setTimeout(paintWallet, 0); setInterval(paintWallet, 60000);

/* ---------- views ---------- */
Z.view('pass', { title: 'Battle Pass', group: 'andere', icon: '&#11088;', color: '#7a4fb0', desc: 'Saison mit 50 Stufen, Belohnungen und Saisonfinale.', render(root) {
  const tier = Z.passTier(), into = EC.seasonXp % Z.SEASON.xpPerTier, left = Math.max(0, Z.SEASON.ends - Date.now());
  root.appendChild(Z.h(`<div class="pass-hero card"><div><div class="eyebrow">Battle Pass · noch ${Math.ceil(left / 86400000)} Tage</div><h1>${esc(Z.SEASON.name)}</h1><p class="note">XP bekommst du für Partien, Aufgaben, Lektionen, Pfad-Stationen, Quests und den TikTok-Feed.</p></div><div class="pass-tier"><span class="eyebrow">Stufe</span><b class="num">${tier}</b><div class="progress"><i style="width:${tier >= 50 ? 100 : into / Z.SEASON.xpPerTier * 100}%"></i></div><small class="note num">${tier >= 50 ? 'Maximum' : `${into} / ${Z.SEASON.xpPerTier} XP`}</small></div><div class="pass-prem">${EC.pass.premium ? '<span class="chip w">Premium aktiv</span>' : `<button class="btn primary" type="button" id="p-prem">Premium-Pass für ${PREMIUM_PRICE} &#128142;</button><small class="note">Nur mit verdienten Edelsteinen.</small>`}</div></div>`));
  const track = Z.h('<div class="pass-track"></div>');
  for (const p of Z.PASS) {
    const reached = tier >= p.tier;
    const cell = (r, kind) => { const key = p.tier + kind; const claimed = EC.pass.claimed[key]; const locked = kind === 'p' && !EC.pass.premium; return `<div class="pass-cell ${kind === 'p' ? 'prem' : ''} ${reached ? 'reached' : ''} ${claimed ? 'claimed' : ''}"><span class="pass-rw">${r.ticket ? '&#127915;' : r.cosmetic ? '&#127873;' : r.gems ? '&#128142;' : '&#129689;'}</span><small>${esc(rewardText(r))}</small>${claimed ? '<span class="note">&#10003; abgeholt</span>' : reached && !locked ? `<button class="btn tiny primary" type="button" data-claim="${key}">Abholen</button>` : locked ? '<span class="note">&#128274; Premium</span>' : ''}</div>`; };
    track.appendChild(Z.h(`<div class="pass-col ${reached ? 'reached' : ''} ${p.tier === tier + 1 ? 'next' : ''}"><div class="pass-num num">${p.tier}</div>${cell(p.free, 'f')}${cell(p.prem, 'p')}</div>`));
  }
  root.appendChild(track);
  root.appendChild(Z.h(`<div class="card stack"><h2 style="font-size:18px">&#127915; Saisonfinale Zürich</h2><p class="note">Wer Stufe 50 erreicht, bekommt ein Ticket für das Saisonfinale in Zürich: ein In-App-Turnier mit drei Partien gegen Titan und Stockfish. Das Finale ist virtuell, eine echte Reise ist damit nicht verbunden.</p>${EC.owned['ticket-zuerich'] ? '<button class="btn primary" type="button" id="p-final">Zum Saisonfinale</button>' : `<span class="note">Noch ${Math.max(0, 50 - tier)} Stufen bis zum Ticket.</span>`}</div>`));
  const pt = root.querySelector('.pass-col.next'); if (pt) setTimeout(() => pt.scrollIntoView({ inline: 'center', block: 'nearest' }), 50);
  root.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'p-prem') { if (EC.gems < PREMIUM_PRICE) return Z.toast(`Dir fehlen ${PREMIUM_PRICE - EC.gems} Edelsteine.`); EC.gems -= PREMIUM_PRICE; EC.pass.premium = true; confetti(); save(); Z.route(); }
    if (b.dataset.claim) { const k = b.dataset.claim, t = parseInt(k), p = Z.PASS[t - 1]; if (EC.pass.claimed[k]) return; grant(k.endsWith('f') ? p.free : p.prem); EC.pass.claimed[k] = Date.now(); Z.say('Belohnung abgeholt!'); confetti(); save(); Z.route(); }
    if (b.id === 'p-final') Z.go('finale');
  };
} });
Z.view('shop', { title: 'Shop', group: 'andere', icon: '&#128142;', color: '#2f6f9a', desc: 'Skins, Bretter und Rahmen gegen Edelsteine.', render(root) {
  root.appendChild(Z.h(`<div class="view-head"><h1>Shop</h1><div class="wallet-big"><span>&#128142; <b class="num">${EC.gems}</b> Edelsteine</span><span>&#129689; <b class="num">${EC.coins}</b> Münzen</span></div></div>`));
  root.appendChild(Z.h(`<div class="card note-card"><b>So funktionieren die Währungen</b><ul class="plain"><li>&#128142; <b>Edelsteine</b> verdienst du im Battle Pass, mit Quests, Erfolgen und deinem Tagesziel. Du kannst sie nur gegen die festen kosmetischen Gegenstände hier eintauschen.</li><li>&#129689; <b>Münzen</b> sind Spielgeld. Du verdienst sie beim Spielen und kannst damit Helfer wie Herzen und Streak-Schutz kaufen. Münzen lassen sich nicht in Edelsteine tauschen.</li><li>Edelsteine kannst du auch kaufen. Sie bleiben trotzdem nur für Kosmetik und bringen keinen Spielvorteil. In der Claude-Version gibt es keine Käufe.</li></ul></div>`));
  const buy = Z.h('<div id="buy-gems"></div>'); root.appendChild(buy); renderBuy(buy);
  const grid = Z.h('<div class="shop-grid"></div>');
  const preview = c => c.kind === 'knight' ? `<div class="shop-prev board-bg">${dragonPreview()}</div>` : c.kind === 'pieces' ? `<div class="shop-prev board-bg">${Z.pieceSetPreview ? Z.pieceSetPreview(c.id) : ''}</div>` : c.kind === 'board' ? `<div class="shop-prev"><span class="theme-sw big"><i style="background:${BOARD_PREMIUM[c.id].l}"></i><i style="background:${BOARD_PREMIUM[c.id].d}"></i><i style="background:${BOARD_PREMIUM[c.id].d}"></i><i style="background:${BOARD_PREMIUM[c.id].l}"></i></span></div>` : c.kind === 'frame' ? `<div class="shop-prev"><span class="avatar big frame-${c.id}">&#9817;</span></div>` : `<div class="shop-prev"><span class="title-chip">${esc(c.name.replace('Titel: ', ''))}</span></div>`;
  for (const c of Z.COSMETICS) {
    const owned = EC.owned[c.id], active = (c.kind === 'knight' && EC.equip.knight === c.id) || (c.kind === 'pieces' && S.pieceSet === c.id) || (c.kind === 'board' && S.boardTheme === c.id) || (c.kind === 'frame' && EC.equip.frame === c.id) || (c.kind === 'title' && EC.equip.title === c.id);
    grid.appendChild(Z.h(`<div class="card shop-item ${owned ? 'owned' : ''}">${preview(c)}<b>${esc(c.name)}</b><span class="note">${esc(c.desc)}</span>${owned ? `<button class="btn ${active ? '' : 'primary'}" type="button" data-equip="${c.id}">${active ? 'Ausgerüstet &#10003;' : 'Ausrüsten'}</button>` : `<button class="btn primary" type="button" data-buy="${c.id}">Kaufe für ${c.price} &#128142;</button>`}</div>`));
  }
  root.appendChild(grid);
  root.appendChild(Z.h(`<div class="card stack"><h2 style="font-size:18px">Mit Münzen</h2><div class="shop-coins"><button class="btn" type="button" data-coin="heart">&#10084;&#65039; Herzen auffüllen · 100 &#129689;</button><button class="btn" type="button" data-coin="freeze">&#129482; Streak-Schutz · 200 &#129689;</button></div><p class="note">Streak-Schutz rettet deinen Streak, wenn du einen Tag verpasst. Du hast ${EC.freezes}.</p></div>`));
  root.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.buy) { if (Z.buyCosmetic(b.dataset.buy)) Z.route(); }
    if (b.dataset.equip) { Z.equip(b.dataset.equip); Z.route(); }
    if (b.dataset.coin === 'heart') { if (EC.hearts >= 5) return Z.toast('Deine Herzen sind schon voll.'); if (Z.spendCoins(100)) { EC.hearts = 5; save(); Z.toast('Herzen aufgefüllt.'); } else Z.toast('Nicht genug Münzen.'); }
    if (b.dataset.coin === 'freeze') { if (Z.spendCoins(200)) { EC.freezes++; save(); Z.route(); } else Z.toast('Nicht genug Münzen.'); }
  };
} });
/* ---------- buying gems: Stripe Checkout through Supabase (web) or the local test server ---------- */
EC.purchases = EC.purchases || {};
const viaSupa = () => !!Z.supaOn;
const API = {
  async config() {
    if (window.claude && window.claude.use) return null; // inside Claude: no purchases at all
    if (viaSupa()) { try { return await Z.supaInvoke('config'); } catch (e) { return { mode: 'off', note: 'Der Shop ist gerade nicht erreichbar.' }; } }
    try { const r = await fetch('/api/shop/config', { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; }
  },
  async checkout(pack) {
    if (viaSupa()) return Z.supaInvoke('checkout', { pack, consent: true, waiver: true });
    const r = await fetch('/api/shop/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pack }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Unbekannter Fehler'); return j;
  }
};
const money = (cents, cur) => (cents / 100).toLocaleString('de-CH', { style: 'currency', currency: (cur || 'chf').toUpperCase() });
async function renderBuy(box) {
  const cfg = await API.config(); if (!cfg) return;
  const live = cfg.mode === 'live';
  if (cfg.mode === 'off' || (live && !(Z.legalReady && Z.legalReady()))) {
    box.innerHTML = `<div class="card stack buy-off"><b>&#128179; Edelsteine kaufen</b><p class="note">${esc(live ? 'Käufe sind bald möglich.' : cfg.note || 'Der Shop ist noch nicht eingerichtet.')}${viaSupa() ? '' : ' Anleitung: LIESMICH.txt im Ordner Zugzwang/dist.'}</p></div>`;
    return;
  }
  const lim = cfg.limit ? money(cfg.limit, cfg.currency) : 'CHF 30.00';
  box.innerHTML = `<div class="card stack buy-card">${live ? '<div class="live-banner">Echte Zahlung · sicher über Stripe</div>' : '<div class="test-banner">TESTMODUS · Es fließt kein echtes Geld</div>'}
    <b>&#128179; Edelsteine kaufen</b>
    <p class="note">${live ? 'Bezahlt wird auf der sicheren Stripe-Seite mit Karte, TWINT oder Apple Pay und Google Pay, je nachdem was freigeschaltet ist.' : 'Im Testmodus funktionieren nur Stripe-Testkarten, zum Beispiel 4242 4242 4242 4242 mit beliebigem Ablaufdatum in der Zukunft und beliebiger Prüfziffer.'} Edelsteine kannst du nur gegen Kosmetik tauschen. Höchstens ${lim} in 30 Tagen.</p>
    <label class="consent"><input type="checkbox" id="buy-c1"><span>Ich akzeptiere die <a href="#agb" data-legal="agb">AGB</a> und die <a href="#datenschutz" data-legal="datenschutz">Datenschutzerklärung</a>. Ich bin volljährig oder meine Eltern sind mit diesem Kauf einverstanden.</span></label>
    <label class="consent"><input type="checkbox" id="buy-c2"><span>Ich möchte die Edelsteine sofort erhalten und weiß, dass mein <a href="#widerruf" data-legal="widerruf">Widerrufsrecht</a> damit erlischt.</span></label>
    <div class="gem-packs">${cfg.packs.map(p => `<button type="button" class="gem-pack" data-pack="${esc(p.id)}" disabled><span class="gp-gem">&#128142;</span><b class="num">${p.gems}</b><small>Edelsteine</small><span class="gp-price">${money(p.amount, cfg.currency)}</span></button>`).join('')}</div>
    <p class="note" style="font-size:12px">Preise inkl. allfälliger MWST. Verkauf durch den Betreiber laut <a href="#impressum" data-legal="impressum">Impressum</a>.</p></div>`;
  const c1 = box.querySelector('#buy-c1'), c2 = box.querySelector('#buy-c2'), packs = box.querySelectorAll('[data-pack]');
  const upd = () => packs.forEach(b => { b.disabled = !(c1.checked && c2.checked); });
  c1.onchange = c2.onchange = upd;
  packs.forEach(b => b.onclick = async () => {
    if (!(c1.checked && c2.checked)) return;
    packs.forEach(x => x.disabled = true); b.classList.add('busy');
    try { const j = await API.checkout(b.dataset.pack); if (!j || !j.url) throw new Error((j && j.error) || 'Unbekannter Fehler'); location.href = j.url; }
    catch (e) { Z.toast('Kauf konnte nicht gestartet werden: ' + esc(e.message)); b.classList.remove('busy'); upd(); }
  });
}
// credit paid purchases that this device has not seen yet (also restores purchases on a new device)
async function syncPurchases(quiet) {
  if (!viaSupa()) return 0;
  let got = 0, live = false;
  try {
    const j = await Z.supaInvoke('sync');
    for (const p of (j && j.purchases) || []) if (!EC.purchases[p.session_id]) { EC.purchases[p.session_id] = { gems: p.gems, at: Date.now() }; EC.gems += p.gems; got += p.gems; live = live || p.livemode; }
  } catch (e) { if (!quiet) Z.toast('Käufe konnten nicht abgeglichen werden: ' + esc(e.message)); return 0; }
  if (got) { save(); setTimeout(() => { Z.toast(`&#128142; <b>+${got} Edelsteine</b> gutgeschrieben${live ? '' : ' (Testmodus)'}.`); confetti(); }, 500); }
  return got;
}
// coming back from Stripe Checkout
// runs after all scripts are loaded (supa.js comes later than this file)
document.addEventListener('DOMContentLoaded', async function handleReturn() {
  const q = new URLSearchParams(location.search);
  const id = q.get('kauf'), cancelled = q.get('abbruch');
  if (id || cancelled) history.replaceState(null, '', location.pathname + location.hash);
  if (cancelled) { setTimeout(() => Z.toast('Kauf abgebrochen. Es wurde nichts belastet.'), 500); return; }
  if (viaSupa()) { if (window.claude && window.claude.use) return; await Z.authGate; const got = await syncPurchases(!id); if (id && !got && !EC.purchases[id]) setTimeout(() => Z.toast('Die Zahlung wird noch bestätigt. Die Edelsteine erscheinen, sobald sie eingegangen ist.'), 600); return; }
  if (!id || EC.purchases[id]) return;
  try {
    const r = await fetch('/api/shop/verify?session_id=' + encodeURIComponent(id), { cache: 'no-store' });
    const j = await r.json();
    if (j.ok && j.gems > 0) {
      EC.purchases[id] = { gems: j.gems, at: Date.now() }; EC.gems += j.gems; save();
      setTimeout(() => { Z.toast(`&#128142; <b>+${j.gems} Edelsteine</b> gutgeschrieben (Testmodus).`); confetti(); }, 500);
    } else setTimeout(() => Z.toast(esc(j.error || 'Der Kauf konnte nicht bestätigt werden.')), 500);
  } catch (e) { setTimeout(() => Z.toast('Der Kauf konnte nicht geprüft werden. Läuft der lokale Server?'), 500); }
});
function dragonPreview() { return `<svg class="pcs" viewBox="0 0 45 45"><use href="#zz-dragon-w"/></svg><svg class="pcs" viewBox="0 0 45 45"><use href="#zz-dragon-b"/></svg>`; }

/* streak freeze: protect yesterday automatically when the streak would break */
(function useFreeze() {
  const today = Z.dayKey(), y = new Date(); y.setDate(y.getDate() - 1); const yk = Z.dayKey(y), b = new Date(); b.setDate(b.getDate() - 2);
  if (EC.freezes > 0 && !S.days.includes(yk) && S.days.includes(Z.dayKey(b)) && !S.days.includes(today)) { S.days.push(yk); EC.freezes--; Z.save(); setTimeout(() => Z.toast('&#129482; Streak-Schutz eingesetzt. Dein Streak lebt!'), 1500); }
})();
})(window.Z = window.Z || {});
