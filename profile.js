/* Zugzwang – account (username, flag, avatar, status), profile page, friends by name / code / QR */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S;
const APP_LINK = 'https://claude.ai/artifact/S4DvkYWXevxPiEQo3hiJfV';
const QR_GEN = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
const QR_READ = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
S.profile = Object.assign({ username: '', flag: '', status: '', avatar: { p: 'P', c: '#7fb04a' }, joined: 0, code: '' }, S.profile || {});
const PF = S.profile;

/* ---------- small helpers ---------- */
const COUNTRIES = [['CH', 'Schweiz'], ['DE', 'Deutschland'], ['AT', 'Österreich'], ['HU', 'Ungarn'], ['IT', 'Italien'], ['FR', 'Frankreich'], ['LI', 'Liechtenstein'], ['NL', 'Niederlande'], ['BE', 'Belgien'], ['PL', 'Polen'], ['CZ', 'Tschechien'], ['SK', 'Slowakei'], ['SI', 'Slowenien'], ['HR', 'Kroatien'], ['RS', 'Serbien'], ['RO', 'Rumänien'], ['UA', 'Ukraine'], ['TR', 'Türkei'], ['ES', 'Spanien'], ['PT', 'Portugal'], ['GB', 'Großbritannien'], ['IE', 'Irland'], ['SE', 'Schweden'], ['NO', 'Norwegen'], ['DK', 'Dänemark'], ['FI', 'Finnland'], ['GR', 'Griechenland'], ['AL', 'Albanien'], ['XK', 'Kosovo'], ['BA', 'Bosnien'], ['US', 'USA'], ['CA', 'Kanada'], ['BR', 'Brasilien'], ['AR', 'Argentinien'], ['IN', 'Indien'], ['CN', 'China'], ['JP', 'Japan'], ['UZ', 'Usbekistan'], ['NG', 'Nigeria'], ['EG', 'Ägypten']];
const flagOf = cc => cc ? String.fromCodePoint(...cc.toUpperCase().split('').map(c => 127397 + c.charCodeAt(0))) : '';
Z.flagOf = flagOf;
const AV_PIECES = ['P', 'N', 'B', 'R', 'Q', 'K'], AV_COLORS = ['#7fb04a', '#5b8fd6', '#e0b34a', '#dc4a3d', '#8e44ad', '#1fb5a3', '#e8833a', '#6b6762'];
const avatarHTML = (av, size, frame) => { av = av || { p: 'P', c: '#7fb04a' }; return `<span class="pavatar ${frame ? 'frame-' + esc(frame) : ''}" style="--s:${size || 48}px;background:${esc(av.c)}">${Z.pieceHTML(av.p || 'P')}</span>`; };
Z.avatarHTML = avatarHTML;
const myFrame = () => S.eco && S.eco.equip && S.eco.equip.frame;
const myTitle = () => { const t = S.eco && S.eco.equip && S.eco.equip.title; const c = t && Z.COSMETICS && Z.COSMETICS.find(x => x.id === t); return c ? c.name.replace('Titel: ', '') : ''; };
const loadScript = src => new Promise((ok, no) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Bibliothek konnte nicht geladen werden')); document.head.appendChild(s); });
const randCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 6; i++) s += A[Math.random() * A.length | 0]; return s; };
const online = () => Z.online && Z.online.ready() && Z.online.db && Z.online.db();
const db = () => Z.online.db(), me = () => Z.online.uid();
const ago = t => { if (!t) return 'unbekannt'; const m = Math.round((Date.now() - t) / 60000); return m < 10 ? 'Jetzt online' : m < 60 ? `vor ${m} Min. online` : m < 1440 ? `vor ${Math.round(m / 60)} Std. online` : `vor ${Math.round(m / 1440)} Tagen online`; };

/* ---------- claiming unique usernames and friend codes ---------- */
async function claim(coll, key) {
  const ref = db().doc(coll + '/' + key);
  const l = await ref.acquire({ holder: me(), ttlMs: 5000 }).catch(() => ({ acquired: false }));
  if (!l.acquired) return false;
  const s = await ref.get();
  if (s.exists && s.data().uid && s.data().uid !== me()) return false;
  try { await ref.set({ uid: me(), at: Date.now() }); } catch (e) { return false; }
  return true;
}
async function ensureOnlineIdentity() {
  if (!online() || !PF.username) return;
  const lower = PF.username.toLowerCase();
  const u = await db().doc('usernames/' + lower).get().catch(() => null);
  if (u && u.exists && u.data().uid !== me()) { Z.toast(`Der Name <b>${esc(PF.username)}</b> ist online schon vergeben. Bitte wähle im Profil einen anderen.`); return; }
  if (!u || !u.exists) await claim('usernames', lower);
  if (!PF.code) { for (let i = 0; i < 5 && !PF.code; i++) { const c = randCode(); if (await claim('codes', c)) PF.code = c; } Z.save(); }
  Z.online.refreshMe && Z.online.refreshMe();
}
Z.profileFields = () => ({ username: PF.username || null, unameLower: PF.username ? PF.username.toLowerCase() : null, flag: PF.flag || null, status: PF.status || null, avatar: PF.avatar || null, code: PF.code || null, joined: PF.joined || null, badges: Object.keys((S.eco && S.eco.achievements) || {}), frame: myFrame() || null });
Z.on('online', () => { ensureOnlineIdentity(); startRequestWatch(); if (Z.current() === 'profil' || Z.current() === 'freunde') Z.route(); });

/* ---------- account dialog (create / edit) ---------- */
function accountDialog(isNew) {
  const old = document.getElementById('acct'); if (old) old.remove();
  const draft = { username: PF.username || (S.name !== 'Spieler' ? S.name.replace(/[^A-Za-z0-9_-]/g, '') : ''), flag: PF.flag || 'CH', status: PF.status || '', avatar: Object.assign({}, PF.avatar) };
  // login is mandatory: no closing until username and e-mail are valid
  const forced = isNew || !PF.email;
  const m = Z.h(`<div class="modal ${forced ? 'forced' : ''}" id="acct" role="dialog" aria-label="${isNew ? 'Anmelden' : 'Profil bearbeiten'}"><div class="modal-card stack"><div class="login-head">${isNew ? `<span class="logo-mark">&#9822;</span><div><h2>Willkommen bei Zugzwang</h2><p class="note">Erstelle deinen Account, um zu spielen.</p></div>` : `<h2>${PF.email ? 'Profil bearbeiten' : 'E-Mail ergänzen'}</h2>`}${forced ? '' : '<button type="button" class="end-x" data-x="1" aria-label="Schließen">&#10005;</button>'}</div>
    ${!isNew && !PF.email ? '<p class="fb">Für deinen Account ist jetzt eine E-Mail-Adresse Pflicht. Bitte trag sie ein.</p>' : ''}
    <div class="acct-preview" id="ac-prev"></div>
    <label class="stack"><span class="eyebrow">E-Mail-Adresse *</span><input class="search" id="ac-mail" type="email" maxlength="120" autocomplete="email" inputmode="email" value="${esc(PF.email || '')}" placeholder="name@beispiel.ch" required ${Z.supaOn && PF.email ? 'readonly' : ''}><small class="note">Pflicht. Nur du siehst sie, sie wird nirgends angezeigt.</small></label>
    <label class="stack"><span class="eyebrow">Benutzername *</span><input class="search" id="ac-name" maxlength="20" autocomplete="off" value="${esc(draft.username)}" placeholder="z. B. springer_profi"><small class="note">3 bis 20 Zeichen: Buchstaben, Zahlen, _ und -</small></label>
    <label class="stack"><span class="eyebrow">Land</span><select id="ac-flag">${COUNTRIES.map(([c, n]) => `<option value="${c}" ${draft.flag === c ? 'selected' : ''}>${flagOf(c)} ${n}</option>`).join('')}</select></label>
    <div class="stack"><span class="eyebrow">Avatar</span><div class="av-pick" id="ac-p">${AV_PIECES.map(p => `<button type="button" data-p="${p}" class="${draft.avatar.p === p ? 'on' : ''}">${Z.pieceHTML(p)}</button>`).join('')}</div><div class="av-pick colors" id="ac-c">${AV_COLORS.map(c => `<button type="button" data-c="${c}" class="${draft.avatar.c === c ? 'on' : ''}" style="background:${c}" aria-label="Farbe ${c}"></button>`).join('')}</div></div>
    <label class="stack"><span class="eyebrow">Status</span><input class="search" id="ac-status" maxlength="80" autocomplete="off" value="${esc(draft.status)}" placeholder="Einen Status hier eingeben"></label>
    <p class="fb bad" id="ac-err" hidden></p>
    ${forced ? `<button type="button" class="btn primary big wide" id="ac-save">${isNew ? 'Account erstellen und loslegen' : 'Speichern'}</button>` : '<div class="row2"><button type="button" class="btn" data-x="1">Abbrechen</button><button type="button" class="btn primary" id="ac-save">Speichern</button></div>'}${Z.signOut && !isNew ? '<div class="spread"><button type="button" class="linkbtn note" id="ac-out">Abmelden</button><button type="button" class="linkbtn note bad-link" id="ac-del">Konto löschen</button></div>' : ''}</div></div>`);
  document.body.appendChild(m);
  const del = m.querySelector('#ac-del'); if (del) del.onclick = async () => {
    const ok = prompt('Dein Konto, dein Profil und deine Online-Daten werden endgültig gelöscht. Das kann nicht rückgängig gemacht werden. Kaufbelege bleiben aus gesetzlichen Gründen anonym erhalten.\n\nTippe LÖSCHEN, um zu bestätigen:');
    if (ok !== 'LÖSCHEN') return;
    del.disabled = true; try { await Z.deleteAccount(); } catch (e) { Z.toast('Löschen fehlgeschlagen: ' + esc(e.message)); del.disabled = false; }
  };
  const out = m.querySelector('#ac-out'); if (out) out.onclick = () => { if (confirm('Wirklich abmelden? Deine lokalen Daten auf diesem Gerät werden entfernt.')) Z.signOut(); };
  // prefill the e-mail from the Claude account when the platform shares it
  if (!PF.email && window.claude && window.claude.use) window.claude.use('user').then(u => u && u.email ? u.email() : null).then(em => { const f = $('#ac-mail', m); if (em && f && !f.value) f.value = em; }).catch(() => { });
  const prev = () => { $('#ac-prev', m).innerHTML = `${avatarHTML(draft.avatar, 64, myFrame())}<div><b>${esc($('#ac-name', m).value || 'Benutzername')}</b> ${flagOf($('#ac-flag', m).value)}<div class="note">${esc($('#ac-status', m).value || '')}</div></div>`; };
  m.addEventListener('input', prev); m.addEventListener('change', prev);
  m.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.x) { m.remove(); if (isNew) S.profile.skipped = Date.now(), Z.save(); return; }
    if (b.dataset.p) { draft.avatar.p = b.dataset.p; m.querySelectorAll('#ac-p button').forEach(x => x.classList.toggle('on', x === b)); prev(); }
    if (b.dataset.c) { draft.avatar.c = b.dataset.c; m.querySelectorAll('#ac-c button').forEach(x => x.classList.toggle('on', x === b)); prev(); }
    if (b.id === 'ac-save') {
      const name = $('#ac-name', m).value.trim(), err = $('#ac-err', m), mail = $('#ac-mail', m).value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(mail)) { err.hidden = false; err.textContent = 'Bitte gib eine gültige E-Mail-Adresse ein, zum Beispiel name@beispiel.ch.'; $('#ac-mail', m).focus(); return; }
      if (!/^[A-Za-z0-9_-]{3,20}$/.test(name)) { err.hidden = false; err.textContent = 'Der Name muss 3 bis 20 Zeichen lang sein und darf nur Buchstaben, Zahlen, _ und - enthalten.'; return; }
      b.disabled = true; b.textContent = 'Speichere …';
      if (online() && name.toLowerCase() !== (PF.username || '').toLowerCase()) {
        const ok = await claim('usernames', name.toLowerCase()).catch(() => false);
        if (!ok) { err.hidden = false; err.textContent = 'Dieser Name ist schon vergeben. Probier einen anderen.'; b.disabled = false; b.textContent = isNew ? 'Account erstellen' : 'Speichern'; return; }
        if (PF.username) db().doc('usernames/' + PF.username.toLowerCase()).delete().catch(() => { });
      }
      Object.assign(PF, { username: name, email: mail, flag: $('#ac-flag', m).value, status: $('#ac-status', m).value.trim(), avatar: draft.avatar });
      if (!PF.joined) PF.joined = Date.now();
      // e-mail is stored privately: only in this browser and in the viewer's own private db area
      if (online()) db().doc('data/users/' + me() + '/private').set({ email: mail, updated: Date.now() }).catch(() => { });
      S.name = name; Z.save(); m.remove();
      await ensureOnlineIdentity();
      paintRail();
      if (isNew) { Z.toast(`&#127881; Willkommen, <b>${esc(name)}</b>! Dein Account ist bereit.`); Z.say && Z.say('Willkommen bei Zugzwang, ' + name + '!'); Z.go('profil'); } else Z.route();
    }
  });
  prev();
}
Z.accountDialog = accountDialog;

/* ---------- rail: me ---------- */
function paintRail() {
  let a = document.getElementById('rail-me');
  if (!a) { const rail = document.querySelector('.rail'); if (!rail) return; a = document.createElement('a'); a.id = 'rail-me'; a.href = '#profil'; rail.insertBefore(a, rail.querySelector('.wallet') || rail.children[1]); }
  a.innerHTML = PF.username ? `${avatarHTML(PF.avatar, 30, myFrame())}<span><b>${esc(PF.username)}</b> ${flagOf(PF.flag)}</span>` : '<span class="pavatar" style="--s:30px;background:#45413d">+</span><span><b>Account erstellen</b></span>';
}

/* ---------- friends & requests (online) ---------- */
const friendsRef = () => db().doc('data/users/' + me() + '/friends');
async function friendIds() { try { const s = await friendsRef().get(); return s.exists ? (s.data().ids || []) : []; } catch (e) { return []; } }
async function addFriend(uid) { const f = await friendIds(); if (!f.includes(uid)) { f.push(uid); await friendsRef().set({ ids: f }); } }
async function removeFriend(uid) { const f = (await friendIds()).filter(x => x !== uid); await friendsRef().set({ ids: f }); }
async function player(uid) { try { const s = await db().doc('players/' + uid).get(); return s.exists ? Object.assign({ id: uid }, s.data()) : { id: uid }; } catch (e) { return { id: uid }; } }
async function sendRequest(uid) {
  if (!online()) return Z.toast('Freunde gibt es nur in der Claude-Version.');
  if (uid === me()) return Z.toast('Das bist du selbst.');
  if ((await friendIds()).includes(uid)) return Z.toast('Ihr seid schon befreundet.');
  const reverse = REQ.inc.find(r => r.from === uid && r.status === 'offen');
  if (reverse) return acceptRequest(reverse);
  if (REQ.out.find(r => r.to === uid && r.status === 'offen')) return Z.toast('Anfrage ist schon unterwegs.');
  await db().collection('friendreq').add({ from: me(), to: uid, status: 'offen', at: Date.now() });
  Z.toast('&#128140; Freundschaftsanfrage gesendet.');
}
async function acceptRequest(r) { await db().doc('friendreq/' + r.id).update({ status: 'angenommen', done: Date.now() }); await addFriend(r.from); Z.toast('&#129309; Ihr seid jetzt befreundet!'); Z.confetti && Z.confetti(); if (['freunde', 'profil'].includes(Z.current())) Z.route(); }
async function declineRequest(r) { await db().doc('friendreq/' + r.id).update({ status: 'abgelehnt', done: Date.now() }); if (Z.current() === 'freunde') Z.route(); }
const REQ = { inc: [], out: [], started: false, toasted: new Set() };
function startRequestWatch() {
  if (REQ.started || !online()) return; REQ.started = true;
  db().collection('friendreq').where('to', '==', me()).limit(100).onSnapshot(s => {
    REQ.inc = s.docs.map(d => Object.assign({ id: d.id }, d.data()));
    for (const r of REQ.inc) if (r.status === 'offen' && !REQ.toasted.has(r.id)) { REQ.toasted.add(r.id); player(r.from).then(p => Z.toast(`&#128140; <b>${esc(p.username || 'Ein Spieler')}</b> möchte dein Freund sein. <button class="btn tiny primary" data-toast="ok" type="button">Annehmen</button>`, { ms: 20000, onAction: () => acceptRequest(r) })); }
    if (Z.current() === 'freunde') drawFriendsLists();
  }, () => { });
  db().collection('friendreq').where('from', '==', me()).limit(100).onSnapshot(async s => {
    REQ.out = s.docs.map(d => Object.assign({ id: d.id }, d.data()));
    const f = await friendIds();
    for (const r of REQ.out) if (r.status === 'angenommen' && !f.includes(r.to)) { await addFriend(r.to); const p = await player(r.to); Z.toast(`&#129309; <b>${esc(p.username || 'Dein Freund')}</b> hat deine Anfrage angenommen!`); }
    if (Z.current() === 'freunde') drawFriendsLists();
  }, () => { });
}
async function findByCode(code) { const s = await db().doc('codes/' + code.toUpperCase()).get().catch(() => null); return s && s.exists ? s.data().uid : null; }

/* ---------- QR ---------- */
async function qrSvg(text) { await loadScript(QR_GEN); const q = window.qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }
const codeFromText = t => { const m = String(t).match(/freund-([A-Z0-9]{6})/i) || String(t).trim().match(/^(?:ZZ-?)?([A-Z0-9]{6})$/i); return m ? m[1].toUpperCase() : null; };
async function decodeImage(canvas) { await loadScript(QR_READ); const ctx = canvas.getContext('2d'); const d = ctx.getImageData(0, 0, canvas.width, canvas.height); const r = window.jsQR(d.data, canvas.width, canvas.height); return r ? r.data : null; }

/* ---------- incoming QR link (#freund-CODE) ---------- */
function catchFriendHash() { const m = location.hash.match(/^#freund-([A-Z0-9]{6})$/i); if (m) { Z.pendingFriendCode = m[1].toUpperCase(); location.replace('#freunde'); } }
catchFriendHash(); window.addEventListener('hashchange', catchFriendHash);

/* ---------- profile page ---------- */
let viewUid = null, ptab = 'overview';
Z.openProfile = uid => { viewUid = uid && online() && uid !== me() ? uid : null; ptab = 'overview'; Z.go('profil'); };
document.addEventListener('click', e => { const u = e.target.closest('[data-uid]'); if (u && !e.target.closest('button,select,input') && u.dataset.uid) { e.preventDefault(); Z.openProfile(u.dataset.uid); } });
Z.view('profil', { title: 'Profil', group: 'community', icon: '&#128100;', color: '#5b5f66', desc: 'Dein Account, Statistiken und Auszeichnungen.', render(root) {
  const other = viewUid;
  if (!other && !PF.username) { root.appendChild(Z.h('<div class="card empty"><b>Noch kein Account</b>Erstelle deinen Account mit Benutzername, Land und Avatar.<div style="margin-top:14px"><button class="btn primary big" type="button" id="pf-new">Account erstellen</button></div></div>')); $('#pf-new', root).onclick = () => accountDialog(true); return; }
  const box = Z.h('<div class="stack"></div>'); root.appendChild(box);
  const render = async () => {
    const p = other ? await player(other) : Object.assign({ id: online() ? me() : 'local' }, Z.profileFields(), { seen: Date.now(), rating: Z.online && Z.online.me() ? Z.online.myRating() : null, games: S.games.length });
    const fr = online() ? await friendIds() : [];
    const isFriend = other && fr.includes(other);
    const pending = other && REQ.out.find(r => r.to === other && r.status === 'offen');
    const joined = p.joined ? new Date(p.joined).toLocaleDateString('de-CH') : '–';
    const title = other ? '' : myTitle();
    box.innerHTML = `<div class="card prof-head">${avatarHTML(p.avatar, 150, other ? p.frame : myFrame())}<div class="prof-main"><div class="prof-name"><h1>${esc(p.username || 'Spieler')}</h1><span class="prof-flag">${flagOf(p.flag)}</span>${!other && Z.streak() ? `<span title="${Z.streak()} Tage in Folge">&#128293;</span>` : ''}${title ? `<span class="title-chip">${esc(title)}</span>` : ''}</div>
      ${other ? `<p class="prof-status">${esc(p.status || '')}</p>` : `<button type="button" class="prof-status edit" id="pf-status">${esc(PF.status || 'Einen Status hier eingeben')} <span>&#9998;</span></button>`}
      <div class="prof-meta"><span>Beigetreten am <b>${joined}</b></span>${!other && online() ? `<span><b>${fr.length}</b> Freunde</span>` : ''}<span><b>${other ? ago(p.seen) : 'Jetzt online'}</b></span>${p.code && !other ? `<span>Freundescode <b class="num">${esc(p.code)}</b></span>` : ''}</div></div>
      <div class="prof-actions">${other ? `${isFriend ? '<span class="chip w">&#10003; Befreundet</span>' : pending ? '<span class="chip d">Anfrage gesendet</span>' : '<button type="button" class="btn primary" id="pf-add">Freund hinzufügen</button>'}<button type="button" class="btn" id="pf-chal">Herausfordern</button>${isFriend ? '<button type="button" class="btn tiny danger" id="pf-rm">Freund entfernen</button>' : ''}` : '<button type="button" class="btn" id="pf-edit">Profil bearbeiten</button><a class="btn" href="#freunde">&#128247; Mein QR-Code</a>'}</div></div>
      <div class="prof-tabs">${[['overview', 'Übersicht'], ['games', 'Partien'], ['stats', 'Statistiken'], ['friends', 'Freunde'], ['awards', 'Auszeichnungen'], ['clubs', 'Clubs']].map(([k, n]) => `<button type="button" data-t="${k}" class="${ptab === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div id="pf-body"></div>`;
    const body = $('#pf-body', box);
    const tiles = (list) => `<div class="tiles">${list.map(([n, v, s]) => `<div class="card"><span class="eyebrow">${n}</span><span class="big-rating num">${v ?? '–'}</span>${s ? `<span class="note">${s}</span>` : ''}</div>`).join('')}</div>`;
    if (ptab === 'overview' || ptab === 'stats') {
      const t = other ? [['&#9889; Bullet', Z.onR(p, 'bullet')], ['&#128293; Blitz', Z.onR(p, 'blitz')], ['&#9201; Schnellschach', Z.onR(p, 'rapid')], ['&#9728;&#65039; Täglich', Z.onR(p, 'daily'), `${p.games || 0} Online-Partien`], ['Taktik', p.puzzle], ['Puzzle Rush', p.rush], ['Lektionen', p.lessons], ['Liga-Punkte', p.week === Z.weekKey() ? p.weekPts : 0, p.city || '']]
        : [...Z.RCATS.slice(0, 4).map(c => { const s = Z.catStats(c.id); return [c.icon + ' ' + c.name, s.rating + (s.provisional ? '?' : ''), `${s.games} Partien · Höchst ${s.peak}`]; }), ['Taktik', S.puzzle.rating, `${S.puzzle.ok} gelöst`], ['Puzzle Rush', S.rush['5'] || 0], ['Online', Z.online && Z.online.me() ? Z.onRLine(Z.online.me()) : null], ['Battle Pass', Z.passTier ? Z.passTier() : 0, 'Stufe'], ['Lernpfad', Object.keys((S.path || {}).done || {}).length, 'Stationen']];
      body.innerHTML = tiles(ptab === 'stats' ? t : t.slice(0, 4)) + (ptab === 'overview' && !other ? `<div class="card flush" style="margin-top:16px"><div class="pad"><h2 style="font-size:18px">Letzte Partien</h2></div>${Z.gamesTable(S.games.slice(0, 5))}</div>` : '') + (ptab === 'stats' && !other ? '<p style="margin-top:12px"><a class="btn" href="#statistik">Alle Statistiken</a></p>' : '');
    } else if (ptab === 'games') {
      if (!other) body.innerHTML = `<div class="card flush">${Z.gamesTable(S.games)}</div>`;
      else { body.innerHTML = '<div class="card note">Lade Online-Partien …</div>'; try { const [a, b] = await Promise.all([db().collection('games').where('w', '==', other).limit(30).get(), db().collection('games').where('b', '==', other).limit(30).get()]); const gs = a.docs.concat(b.docs).map(d => d.data()).sort((x, y) => y.created - x.created).slice(0, 30); body.innerHTML = gs.length ? `<div class="card flush"><div class="table-wrap"><table><thead><tr><th>Weiß</th><th>Schwarz</th><th>Ergebnis</th><th>Züge</th><th>Datum</th></tr></thead><tbody>${gs.map(g => `<tr><td><span data-uid="${esc(g.w)}">…</span></td><td><span data-uid="${esc(g.b)}">…</span></td><td>${esc(g.result || 'läuft')}</td><td class="num">${Math.ceil(g.moves.length / 2)}</td><td>${Z.fmtDate(g.created)}</td></tr>`).join('')}</tbody></table></div></div>` : '<div class="card empty">Noch keine Online-Partien.</div>'; Z.online.fillNames(body); } catch (e) { body.innerHTML = '<div class="card empty">Partien konnten nicht geladen werden.</div>'; } }
    } else if (ptab === 'friends') {
      if (other) body.innerHTML = '<div class="card empty"><b>Freundesliste ist privat</b>Nur der Spieler selbst sieht seine Freunde.</div>';
      else { body.innerHTML = '<div class="cards3" id="pf-fr"></div>'; const list = await Promise.all(fr.map(player)); $('#pf-fr', body).innerHTML = list.length ? list.map(friendCard).join('') : '<div class="card empty"><b>Noch keine Freunde</b><a href="#freunde">Freunde hinzufügen</a></div>'; }
    } else if (ptab === 'awards') {
      const badges = other ? (p.badges || []) : Object.keys((S.eco && S.eco.achievements) || {});
      const NAMES = { ersterSieg: ['&#127942;', 'Erster Sieg'], stockfish: ['&#129302;', 'Stockfish besiegt'], taktik25: ['&#129513;', '25 Aufgaben gelöst'], royale1: ['&#128165;', 'Battle-Royale-Sieg'], zuerich: ['&#127957;', 'Saisonsieger Zürich'] };
      const owned = other ? [] : Object.keys((S.eco && S.eco.owned) || {}).filter(id => Z.COSMETICS && Z.COSMETICS.find(c => c.id === id));
      body.innerHTML = `<div class="awards">${Object.entries(NAMES).map(([k, [i, n]]) => `<div class="award ${badges.includes(k) ? 'got' : ''}"><span>${i}</span><b>${n}</b><small>${badges.includes(k) ? 'Erreicht' : 'Noch offen'}</small></div>`).join('')}</div>${owned.length ? `<h2 class="sec">Sammlung</h2><div class="awards">${owned.map(id => `<div class="award got"><span>&#127873;</span><b>${esc(Z.COSMETICS.find(c => c.id === id).name)}</b></div>`).join('')}</div>` : ''}`;
    } else if (ptab === 'clubs') {
      if (!online()) { body.innerHTML = '<div class="card empty">Clubs gibt es in der Claude-Version.</div>'; return; }
      try { const s = await db().collection('clubs').where('members', 'array-contains', other || me()).limit(30).get(); body.innerHTML = s.docs.length ? `<div class="cards3">${s.docs.map(d => `<a class="card article-card" href="#clubs"><b>${esc(d.data().name)}</b><span class="note">${(d.data().members || []).length} Mitglieder</span></a>`).join('')}</div>` : '<div class="card empty">In keinem Club.</div>'; } catch (e) { body.innerHTML = '<div class="card empty">Clubs konnten nicht geladen werden.</div>'; }
    }
    box.querySelectorAll('.prof-tabs button').forEach(b => b.onclick = () => { ptab = b.dataset.t; render(); });
    const on = (id, fn) => { const el = $('#' + id, box); if (el) el.onclick = fn; };
    on('pf-edit', () => accountDialog(false));
    on('pf-status', () => accountDialog(false));
    on('pf-add', async () => { await sendRequest(other); render(); });
    on('pf-rm', e => Z.twoStep(e.currentTarget, 'Wirklich entfernen?', async () => { await removeFriend(other); render(); }));
    on('pf-chal', () => Z.go('mitglieder'));
    if (online()) Z.online.fillNames(box);
  };
  render();
} });
const friendCard = p => `<div class="card fr-card">${avatarHTML(p.avatar, 54, p.frame)}<div class="fr-info"><b>${esc(p.username || 'Spieler')} ${flagOf(p.flag)}</b><small class="note">${Z.onRLine(p)} · ${ago(p.seen)}</small></div><div class="fr-btns"><button type="button" class="btn tiny" data-prof="${esc(p.id)}">Profil</button><button type="button" class="btn tiny primary" data-chal="${esc(p.id)}">Herausfordern</button></div></div>`;

/* ---------- friends page ---------- */
let ftab = 'name', camStream = null, camTimer = null;
const stopCam = () => { clearInterval(camTimer); camTimer = null; if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; } };
let friendsBox = null;
async function drawFriendsLists() {
  if (!friendsBox || !online()) return;
  const inc = REQ.inc.filter(r => r.status === 'offen');
  const incBox = $('#fr-inc', friendsBox), listBox = $('#fr-list', friendsBox);
  if (incBox) { const ps = await Promise.all(inc.map(r => player(r.from))); incBox.innerHTML = inc.length ? `<div class="card stack"><h2 style="font-size:18px">&#128140; Anfragen (${inc.length})</h2>${inc.map((r, i) => `<div class="fr-req">${avatarHTML(ps[i].avatar, 40, ps[i].frame)}<b>${esc(ps[i].username || 'Spieler')} ${flagOf(ps[i].flag)}</b><span class="note">${ps[i].rating || 800}</span><button class="btn tiny primary" type="button" data-acc="${esc(r.id)}">Annehmen</button><button class="btn tiny" type="button" data-dec="${esc(r.id)}">Ablehnen</button></div>`).join('')}</div>` : ''; }
  if (listBox) { const ids = await friendIds(); const ps = await Promise.all(ids.map(player)); const fc = document.getElementById('fr-count'); if (fc) fc.textContent = ids.length; listBox.innerHTML = ps.length ? ps.map(friendCard).join('') : '<div class="card empty"><b>Noch keine Freunde</b>Füge jemanden über Name, Code oder QR-Code hinzu.</div>'; }
}
Z.view('freunde', { title: 'Freunde', group: 'community', icon: '&#129309;', color: '#6a4a3a', desc: 'Freunde über Name, Code oder QR-Code hinzufügen.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Freunde <span class="note num" id="fr-count"></span></h1><a class="btn" href="#mitglieder">Alle Mitglieder</a></div>'));
  if (!PF.username) { const c = Z.h('<div class="card empty"><b>Erstelle zuerst deinen Account</b>Mit Benutzername können dich Freunde finden.<div style="margin-top:14px"><button class="btn primary big" type="button">Account erstellen</button></div></div>'); c.querySelector('button').onclick = () => accountDialog(true); root.appendChild(c); return; }
  if (!online()) { root.appendChild(Z.h(`<div class="card empty"><b>Freunde gibt es in der Claude-Version</b>In der lokalen Version gibt es keinen gemeinsamen Speicher. Öffne Zugzwang über den Claude-Link, dann kannst du Freunde per Name, Code oder QR-Code hinzufügen.<div style="margin-top:12px"><a class="btn" href="${APP_LINK}" target="_blank" rel="noopener">Claude-Version öffnen</a></div></div>`)); return; }
  const el = Z.h(`<div class="stack"><div id="fr-pending"></div><div class="card stack"><h2 style="font-size:18px">Freund hinzufügen</h2><div class="seg narrow" id="fr-tabs">${[['name', '&#128269; Name suchen'], ['code', '&#128273; Code eingeben'], ['scan', '&#128247; QR scannen'], ['qr', '&#9638; Mein QR-Code']].map(([k, v]) => `<button type="button" data-ft="${k}" class="${ftab === k ? 'on' : ''}">${v}</button>`).join('')}</div><div id="fr-pane"></div></div><div id="fr-inc"></div><div class="cards3" id="fr-list"></div></div>`);
  root.appendChild(el); friendsBox = el;
  const pane = $('#fr-pane', el);
  const result = async uid => { const p = await player(uid); return `<div class="fr-req">${avatarHTML(p.avatar, 40, p.frame)}<b>${esc(p.username || 'Spieler')} ${flagOf(p.flag)}</b><span class="note">${Z.onRLine(p)}</span>${uid === me() ? '<span class="chip d">Das bist du</span>' : `<button class="btn tiny primary" type="button" data-req="${esc(uid)}">Anfrage senden</button>`}</div>`; };
  async function drawPane() {
    stopCam();
    el.querySelectorAll('#fr-tabs button').forEach(b => b.classList.toggle('on', b.dataset.ft === ftab));
    if (ftab === 'name') {
      pane.innerHTML = '<input class="search" id="fr-q" placeholder="Benutzername eingeben" autocomplete="off" aria-label="Benutzername suchen"><div id="fr-res" class="stack"></div>';
      let t = null; $('#fr-q', pane).oninput = e => { clearTimeout(t); const q = e.target.value.trim().toLowerCase(); t = setTimeout(async () => { const res = $('#fr-res', pane); if (q.length < 2) { res.innerHTML = '<span class="note">Mindestens 2 Buchstaben.</span>'; return; } try { const s = await db().collection('players').where('unameLower', '>=', q).where('unameLower', '<=', q + '').limit(10).get(); res.innerHTML = s.docs.length ? (await Promise.all(s.docs.map(d => result(d.id)))).join('') : '<span class="note">Niemand gefunden.</span>'; } catch (err) { res.innerHTML = '<span class="note">Suche fehlgeschlagen.</span>'; } }, 300); };
      $('#fr-q', pane).focus();
    } else if (ftab === 'code') {
      pane.innerHTML = '<form class="inline-form" id="fr-cf"><input class="search" id="fr-code" maxlength="20" placeholder="Freundescode, z. B. K7Q2MX" autocomplete="off" aria-label="Freundescode" style="text-transform:uppercase"><button class="btn primary" type="submit">Suchen</button></form><div id="fr-cres"></div>';
      $('#fr-cf', pane).onsubmit = async e => { e.preventDefault(); const c = codeFromText($('#fr-code', pane).value); const out = $('#fr-cres', pane); if (!c) { out.innerHTML = '<span class="note">Ein Code hat 6 Zeichen.</span>'; return; } const uid = await findByCode(c); out.innerHTML = uid ? await result(uid) : '<span class="note">Kein Spieler mit diesem Code.</span>'; };
    } else if (ftab === 'qr') {
      const link = `${APP_LINK}#freund-${PF.code}`;
      pane.innerHTML = `<div class="qr-wrap"><div class="qr-box" id="fr-qr"><span class="note">QR-Code wird erzeugt …</span></div><div class="stack"><b>Lass deinen Freund diesen Code scannen</b><p class="note">Mit der Handykamera öffnet sich Zugzwang und schlägt dich als Freund vor. Oder er gibt deinen Code ein:</p><div class="big-code num">${esc(PF.code || '······')}</div><div class="actions"><button class="btn" type="button" id="fr-copy">Link kopieren</button><a class="btn" href="https://wa.me/?text=${encodeURIComponent('Lass uns Schach spielen! Füge mich in Zugzwang hinzu: ' + link)}" target="_blank" rel="noopener">Per WhatsApp</a></div><p class="note">Der Link funktioniert, wenn die App mit deinem Freund geteilt ist.</p></div></div>`;
      $('#fr-copy', pane).onclick = e => Z.copyText(link, e.currentTarget);
      if (!PF.code) { $('#fr-qr', pane).innerHTML = '<span class="note">Dein Code wird gerade erstellt. Versuch es gleich nochmal.</span>'; ensureOnlineIdentity(); return; }
      qrSvg(link).then(svg => { const q = $('#fr-qr', pane); if (q) q.innerHTML = svg; }).catch(() => { const q = $('#fr-qr', pane); if (q) q.innerHTML = '<span class="note">QR-Code konnte nicht erzeugt werden. Nutze den Code daneben.</span>'; });
    } else if (ftab === 'scan') {
      pane.innerHTML = `<div class="scan-wrap"><div class="scan-view"><video id="fr-vid" playsinline muted></video><canvas id="fr-can" hidden></canvas><div class="scan-frame"></div></div><div class="stack"><button class="btn primary" type="button" id="fr-cam">Kamera starten</button><label class="btn" for="fr-img">Foto vom QR-Code hochladen</label><input type="file" id="fr-img" accept="image/*" hidden><p class="note" id="fr-scanmsg">Halte den QR-Code deines Freundes vor die Kamera.</p><div id="fr-sres"></div></div></div>`;
      const msg = t => { $('#fr-scanmsg', pane).textContent = t; };
      const found = async txt => { const c = codeFromText(txt); if (!c) return msg('Das ist kein Zugzwang-Freundescode.'); stopCam(); msg('Code gefunden: ' + c); const uid = await findByCode(c); $('#fr-sres', pane).innerHTML = uid ? await result(uid) : '<span class="note">Kein Spieler mit diesem Code.</span>'; };
      $('#fr-cam', pane).onclick = async () => {
        try {
          camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          const v = $('#fr-vid', pane), cv = $('#fr-can', pane); v.srcObject = camStream; await v.play(); msg('Suche QR-Code …');
          camTimer = setInterval(async () => { if (!v.videoWidth) return; cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext('2d').drawImage(v, 0, 0); const t = await decodeImage(cv).catch(() => null); if (t) found(t); }, 350);
        } catch (e) { msg('Die Kamera ist hier nicht verfügbar. Lade ein Foto vom QR-Code hoch, oder scanne ihn mit der Kamera-App deines Handys.'); }
      };
      $('#fr-img', pane).onchange = e => { const f = e.target.files[0]; if (!f) return; const img = new Image(); img.onload = async () => { const cv = $('#fr-can', pane); const sc = Math.min(1, 1200 / Math.max(img.width, img.height)); cv.width = img.width * sc; cv.height = img.height * sc; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); const t = await decodeImage(cv).catch(() => null); if (t) found(t); else msg('Kein QR-Code im Bild gefunden.'); URL.revokeObjectURL(img.src); }; img.src = URL.createObjectURL(f); };
    }
  }
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ft) { ftab = b.dataset.ft; drawPane(); }
    if (b.dataset.req) { b.disabled = true; await sendRequest(b.dataset.req); b.textContent = 'Gesendet'; }
    if (b.dataset.acc) { const r = REQ.inc.find(x => x.id === b.dataset.acc); if (r) acceptRequest(r); }
    if (b.dataset.dec) { const r = REQ.inc.find(x => x.id === b.dataset.dec); if (r) declineRequest(r); }
    if (b.dataset.prof) Z.openProfile(b.dataset.prof);
    if (b.dataset.chal) { Z.go('mitglieder'); }
  });
  if (Z.pendingFriendCode) {
    const c = Z.pendingFriendCode; Z.pendingFriendCode = null;
    findByCode(c).then(async uid => { $('#fr-pending', el).innerHTML = uid ? `<div class="card stack banner"><b>&#128247; Über QR-Code gefunden</b>${await result(uid)}</div>` : '<div class="card banner">Dieser Freundescode ist unbekannt.</div>'; });
  }
  drawPane(); drawFriendsLists();
}, leave() { stopCam(); friendsBox = null; } });

/* ---------- boot hooks ---------- */
// login is mandatory: ask right after start until a username and e-mail exist
setTimeout(() => Promise.resolve(Z.authGate).then(() => { paintRail(); if (!PF.username) accountDialog(true); else if (!PF.email) accountDialog(false); }), 900);
Z.on('eco', paintRail);
})(window.Z = window.Z || {});
