/* Zugzwang – Supabase backend for the web version.
   Offers the same small document API the Claude version uses (doc/collection, get/set/update/delete,
   where/orderBy/limit, onSnapshot, acquire) on top of one Supabase table "docs", plus e-mail login.
   Inactive inside Claude or when supa-config.js is empty. */
(function (Z) {
'use strict';
const CFG = window.ZUG_SUPABASE || {};
const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
const inClaude = !!(window.claude && window.claude.use);
Z.supaOn = !inClaude && !!(CFG.url && CFG.anonKey);
if (!Z.supaOn) return;

const esc = Z.esc;
let sb = null, session = null;
const loadLib = () => window.supabase ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB; s.onload = ok; s.onerror = () => no(new Error('Supabase konnte nicht geladen werden')); document.head.appendChild(s); });
const client = async () => {
  if (sb) return sb;
  await loadLib();
  sb = window.supabase.createClient(CFG.url, CFG.anonKey, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'tessera.auth' } });
  return sb;
};

/* ---------- paths: "games/abc" → coll "games", id "abc"; "data/users/u1/private" → coll "data/users/u1", id "private" ---------- */
const split = path => { const i = path.lastIndexOf('/'); return [path.slice(0, i), path.slice(i + 1)]; };
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const fail = (error) => { if (error) { const e = new Error(error.message); e.code = error.code === '42501' ? 'invalid_argument' : error.code; throw e; } };
const snapOf = (id, row) => ({ id, exists: !!row, data: () => (row ? row.data : undefined) });

/* realtime: one channel per collection; listeners refetch on any change (simple and always consistent) */
const chans = {};
function watchColl(coll, fn) {
  let c = chans[coll];
  if (!c) {
    c = chans[coll] = { fns: new Set(), ch: null };
    c.ch = sb.channel('docs:' + coll).on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: 'coll=eq.' + coll }, () => c.fns.forEach(f => f())).subscribe();
  }
  c.fns.add(fn);
  return () => { c.fns.delete(fn); if (!c.fns.size) { sb.removeChannel(c.ch); delete chans[coll]; } };
}
const debounce = (f, ms) => { let t = null; return () => { clearTimeout(t); t = setTimeout(f, ms); }; };

function docRef(path) {
  const [coll, id] = split(path);
  const ref = {
    id,
    async get() { const { data, error } = await sb.from('docs').select('data').eq('coll', coll).eq('id', id).maybeSingle(); fail(error); return snapOf(id, data); },
    async set(body) { const { error } = await sb.from('docs').upsert({ coll, id, data: body, updated_at: new Date().toISOString() }, { onConflict: 'coll,id' }); fail(error); },
    async update(patch) { const { error } = await sb.rpc('doc_merge', { p_coll: coll, p_id: id, p_patch: patch }); fail(error); },
    async delete() { const { error } = await sb.from('docs').delete().eq('coll', coll).eq('id', id); fail(error); },
    onSnapshot(fn, onErr) {
      let alive = true;
      const pull = () => ref.get().then(s => alive && fn(s)).catch(e => onErr && onErr(e));
      pull(); const stop = watchColl(coll, debounce(pull, 120));
      return () => { alive = false; stop(); };
    },
    // best-effort short lock, stored as its own row
    async acquire({ holder, ttlMs }) {
      const lk = docRef('_locks/' + path.replace(/\//g, '~'));
      const s = await lk.get(); const now = Date.now();
      if (s.exists && s.data().until > now && s.data().holder !== holder) return { acquired: false };
      await lk.set({ holder, until: now + (ttlMs || 5000) });
      return { acquired: true };
    }
  };
  return ref;
}

function query(coll, q = { wh: [], ord: null, lim: null }) {
  const next = ch => query(coll, Object.assign({}, q, ch));
  const run = async () => {
    let r = sb.from('docs').select('id,data').eq('coll', coll);
    for (const [f, op, v] of q.wh) {
      const col = 'data->>' + f;
      if (op === '==') r = v === null ? r.is(col, null) : r.eq(col, String(v));
      else if (op === '>=') r = r.gte(col, String(v));
      else if (op === '<=') r = r.lte(col, String(v));
      else if (op === 'array-contains') r = r.filter('data->' + f, 'cs', JSON.stringify([v]));
    }
    if (q.ord) r = r.order('data->' + q.ord[0], { ascending: q.ord[1] !== 'desc' });
    r = r.limit(q.lim || 500);
    const { data, error } = await r; fail(error);
    return { docs: (data || []).map(row => snapOf(row.id, row)), size: (data || []).length };
  };
  return {
    where: (f, op, v) => next({ wh: q.wh.concat([[f, op, v]]) }),
    orderBy: (f, dir) => next({ ord: [f, dir || 'asc'] }),
    limit: n => next({ lim: n }),
    get: run,
    doc: id => docRef(coll + '/' + id),
    async add(body) { const id = rid(); await docRef(coll + '/' + id).set(body); return { id }; },
    onSnapshot(fn, onErr) {
      let alive = true;
      const pull = () => run().then(s => alive && fn(s)).catch(e => onErr && onErr(e));
      pull(); const stop = watchColl(coll, debounce(pull, 150));
      return () => { alive = false; stop(); };
    }
  };
}
const DB = { doc: docRef, collection: c => query(c) };

const USER = {
  id: async () => session && session.user.id,
  email: async () => session && session.user.email,
  me: async () => ({ name: (Z.S.profile && Z.S.profile.username) || '' }),
  can: async () => true,
  async profiles(uids) {
    const { data } = await sb.from('docs').select('id,data').eq('coll', 'players').in('id', uids);
    const out = {}; for (const r of data || []) out[r.id] = { name: (r.data && r.data.username) || 'Spieler' }; return out;
  }
};
Z.backend = async () => { await Z.authGate; if (!session) throw new Error('not signed in'); return { db: DB, user: USER }; };
/* call the "shop" Edge Function (payments, account deletion) */
Z.supaInvoke = async (action, body = {}) => {
  await Z.authGate; await client();
  const { data, error } = await sb.functions.invoke('shop', { body: Object.assign({ action }, body) });
  if (error) { let msg = error.message; try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (e) { } throw new Error(msg); }
  return data;
};
Z.deleteAccount = async () => { await Z.supaInvoke('delete-account'); await Z.signOut(); };
Z.signOut = async () => { await client(); await sb.auth.signOut(); localStorage.removeItem('zugzwang.v2'); location.href = location.pathname; };

/* ---------- mandatory login: e-mail + password, confirmed through Supabase's e-mail ---------- */
function authDialog(done, info) {
  let mode = 'login';
  const m = Z.h(`<div class="modal forced" id="auth" role="dialog" aria-label="Anmelden"><form class="modal-card stack" novalidate>
    <div class="login-head"><span class="logo-mark">&#9822;</span><div><h2 id="au-title">Anmelden</h2><p class="note" id="au-sub">Melde dich mit deiner Tessera ID an, um zu spielen. Sie gilt für alle Tessera-Apps.</p></div></div>
    <div class="seg" role="tablist"><button type="button" class="on" data-mode="login">Anmelden</button><button type="button" data-mode="signup">Registrieren</button></div>
    <label class="stack"><span class="eyebrow">E-Mail-Adresse</span><input class="search" id="au-mail" type="email" autocomplete="email" inputmode="email" required placeholder="name@beispiel.ch"></label>
    <label class="stack" id="au-pwrow"><span class="eyebrow">Passwort</span><input class="search" id="au-pw" type="password" autocomplete="current-password" minlength="8" required placeholder="mindestens 8 Zeichen"></label>
    <p class="fb bad" id="au-err" hidden></p><p class="fb ok" id="au-ok" hidden></p>
    <button type="submit" class="btn primary big wide" id="au-go">Anmelden</button>
    <button type="button" class="linkbtn note" id="au-forgot">Passwort vergessen?</button>
    <p class="note legal-hint">Mit der Anmeldung akzeptierst du die <a href="#agb" data-legal="agb">AGB</a> und die <a href="#datenschutz" data-legal="datenschutz">Datenschutzerklärung</a>. Unter 16 Jahren nur mit Einverständnis deiner Eltern.</p>
  </form></div>`);
  document.body.appendChild(m);
  const $ = s => m.querySelector(s), err = $('#au-err'), ok = $('#au-ok');
  const say = (el, t) => { err.hidden = ok.hidden = true; if (t) { el.hidden = false; el.textContent = t; } };
  if (info) say(ok, info);
  const setMode = md => {
    mode = md; m.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === md));
    $('#au-title').textContent = md === 'signup' ? 'Account erstellen' : md === 'reset' ? 'Passwort zurücksetzen' : md === 'newpw' ? 'Neues Passwort' : 'Anmelden';
    $('#au-go').textContent = md === 'signup' ? 'Registrieren' : md === 'reset' ? 'Link senden' : md === 'newpw' ? 'Passwort speichern' : 'Anmelden';
    $('#au-pwrow').hidden = md === 'reset'; $('#au-forgot').hidden = md !== 'login';
    $('#au-mail').closest('label').hidden = md === 'newpw';
    $('#au-pw').autocomplete = md === 'login' ? 'current-password' : 'new-password';
    say();
  };
  m.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
  $('#au-forgot').onclick = () => setMode('reset');
  m.setMode = setMode;
  $('form').onsubmit = async e => {
    e.preventDefault();
    const mail = $('#au-mail').value.trim(), pw = $('#au-pw').value, go = $('#au-go');
    if (mode !== 'newpw' && !/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(mail)) return say(err, 'Bitte gib eine gültige E-Mail-Adresse ein.');
    if (mode !== 'reset' && pw.length < 8) return say(err, 'Das Passwort braucht mindestens 8 Zeichen.');
    go.disabled = true;
    try {
      const back = location.origin + location.pathname;
      if (mode === 'signup') {
        const { data, error } = await sb.auth.signUp({ email: mail, password: pw, options: { emailRedirectTo: back } });
        if (error) throw error;
        if (data.session) { m.remove(); return done(data.session); }
        say(ok, `Fast geschafft: Wir haben dir eine Bestätigungsmail an ${mail} geschickt. Klicke auf den Link darin, dann bist du angemeldet. Schau auch im Spam-Ordner nach.`);
      } else if (mode === 'reset') {
        const { error } = await sb.auth.resetPasswordForEmail(mail, { redirectTo: back });
        if (error) throw error;
        say(ok, 'Wenn es zu dieser Adresse einen Account gibt, kommt gleich eine E-Mail mit einem Link zum Zurücksetzen.');
      } else if (mode === 'newpw') {
        const { error } = await sb.auth.updateUser({ password: pw }); if (error) throw error;
        m.remove(); Z.toast('Neues Passwort gespeichert.'); return done(session);
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email: mail, password: pw });
        if (error) throw error;
        m.remove(); return done(data.session);
      }
    } catch (ex) {
      const msg = String(ex.message || ex);
      say(err, /invalid login/i.test(msg) ? 'E-Mail oder Passwort stimmt nicht.' : /not confirmed/i.test(msg) ? 'Bitte bestätige zuerst deine E-Mail über den Link in der Bestätigungsmail.' : /already registered/i.test(msg) ? 'Diese E-Mail hat schon einen Account. Melde dich an.' : /rate limit/i.test(msg) ? 'Zu viele Versuche. Bitte warte ein paar Minuten.' : 'Das hat nicht geklappt: ' + msg);
    } finally { go.disabled = false; }
  };
  setTimeout(() => $('#au-mail').focus(), 50);
  return m;
}

const afterLogin = s => {
  session = s;
  const PF = Z.S.profile || (Z.S.profile = {});
  if (s && s.user.email && PF.email !== s.user.email) { PF.email = s.user.email; Z.save(); }
};

Z.authGate = (async () => {
  if (!navigator.onLine) return null; // offline: play locally, log in later
  try { await client(); } catch (e) { console.warn(e); return null; }
  let recovery = false;
  sb.auth.onAuthStateChange((ev, s) => { if (ev === 'PASSWORD_RECOVERY') recovery = true; if (s) afterLogin(s); });
  // PKCE redirect from a confirmation or reset mail arrives as ?code=...; the client exchanges it, then we clean the URL
  const { data } = await sb.auth.getSession();
  if (/[?&]code=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
  if (data.session) {
    afterLogin(data.session);
    if (recovery) await new Promise(r => authDialog(r).setMode('newpw'));
    return session;
  }
  return new Promise(res => authDialog(s => { afterLogin(s); res(s); }));
})();
})(window.Z = window.Z || {});
