/* Zugzwang – opening library and settings */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S;

Z.BOARD_THEMES = [
  { id: 'gruen', name: 'Grün', l: '#ebecd0', d: '#739552' },
  { id: 'braun', name: 'Holz', l: '#f0d9b5', d: '#b58863' },
  { id: 'blau', name: 'Blau', l: '#dee3e6', d: '#8ca2ad' },
  { id: 'grau', name: 'Grau', l: '#dcdcdc', d: '#a2a2a2' },
  { id: 'koralle', name: 'Koralle', l: '#f1e4d4', d: '#c9786a' },
  { id: 'nacht', name: 'Nacht', l: '#9fa8b6', d: '#4f5b6e' }
];
Z.applyTheme = () => {
  const t = Z.BOARD_THEMES.find(x => x.id === S.boardTheme) || Z.BOARD_THEMES[0];
  document.documentElement.style.setProperty('--sq-light', t.l);
  document.documentElement.style.setProperty('--sq-dark', t.d);
};
Z.applyTheme();

const GROUP_NAMES = { A: 'Flankeneröffnungen', B: 'Halboffene Spiele', C: 'Offene Spiele und Französisch', D: 'Geschlossene Spiele', E: 'Indische Verteidigungen' };
Z.view('eroeffnungen', { title: 'Eröffnungen', group: 'trainieren', icon: '&#128214;', color: '#6b5432', desc: `${Z.OPENINGS.length} benannte Eröffnungen von A00 bis E99, durchsuchbar.`, render(root) {
  let q = '', grp = 'alle';
  const head = Z.h(`<div class="view-head"><h1>Eröffnungen</h1><input class="search" id="o-q" placeholder="Name, ECO oder Zug suchen" aria-label="Eröffnung suchen" autocomplete="off"></div>`);
  const tabs = Z.h(`<div class="seg narrow">${[['alle', 'Alle']].concat(Object.entries(GROUP_NAMES).map(([k, v]) => [k, k + ' · ' + v])).map(([k, v]) => `<button type="button" data-g="${k}" class="${k === 'alle' ? 'on' : ''}">${esc(v)}</button>`).join('')}</div>`);
  const box = Z.h('<div class="card flush"></div>');
  root.append(head, tabs, box);
  const draw = () => {
    tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.g === grp));
    const ql = q.toLowerCase();
    const list = Z.OPENINGS.map((o, i) => ({ o, i })).filter(({ o }) => (grp === 'alle' || o[0][0] === grp) && (!ql || (o[0] + ' ' + o[1] + ' ' + o[2]).toLowerCase().includes(ql))).sort((a, b) => a.o[0].localeCompare(b.o[0]) || a.o[2].length - b.o[2].length);
    box.innerHTML = list.length ? `<div class="table-wrap"><table class="op-table"><thead><tr><th>ECO</th><th>Eröffnung</th><th>Züge</th><th></th></tr></thead><tbody>${list.map(({ o, i }) => { let mv = ''; o[2].split(' ').forEach((s, k) => { if (k % 2 === 0) mv += `${k / 2 + 1}.`; mv += Z.fig(s) + ' '; }); return `<tr><td class="num"><b>${o[0]}</b></td><td>${esc(o[1])}</td><td class="op-moves">${mv}</td><td><button class="btn tiny" type="button" data-x="${i}">Erkunden</button> <button class="btn tiny primary" type="button" data-p="${i}">Spielen</button></td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty"><b>Nichts gefunden</b>Versuche einen anderen Suchbegriff.</div>';
  };
  $('#o-q', head).oninput = e => { q = e.target.value; draw(); };
  tabs.onclick = e => { const b = e.target.closest('button'); if (b) { grp = b.dataset.g; draw(); } };
  box.onclick = e => {
    const t = e.target.closest('button'); if (!t) return;
    const o = Z.OPENINGS[+(t.dataset.x ?? t.dataset.p)]; const seq = o[2].split(' ');
    if (t.dataset.x != null) { Z.explorerLine = seq; Z.go('explorer'); }
    else { let p = E.parseFEN(E.START); for (const s of seq) p = E.play(p, E.fromSan(p, s)); Z.newGame({ kind: 'bot', opp: 'sina', tc: 'none', color: p.turn, startFen: E.toFEN(p) }); }
  };
  draw();
} });

Z.view('einstellungen', { title: 'Einstellungen', group: 'andere', icon: '&#9881;', color: '#4a4844', desc: 'Brettfarben, Zuggeräusche und Name.', render(root) {
  root.appendChild(Z.h('<div class="view-head"><h1>Einstellungen</h1></div>'));
  const card = Z.h(`<div class="card stack"><h2 style="font-size:20px">Brett</h2><div class="themes">${Z.BOARD_THEMES.map(t => `<button type="button" class="theme ${S.boardTheme === t.id ? 'on' : ''}" data-t="${t.id}"><span class="theme-sw"><i style="background:${t.l}"></i><i style="background:${t.d}"></i><i style="background:${t.d}"></i><i style="background:${t.l}"></i></span>${t.name}</button>`).join('')}</div><div class="mini-wrap" style="max-width:280px"></div></div>`);
  const prev = card.querySelector('.mini-wrap'); prev.appendChild(Z.miniBoard('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'));
  card.onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; const th = Z.BOARD_THEMES.find(x => x.id === b.dataset.t); if (th && th.premium && !(S.eco && S.eco.owned[th.id])) { Z.toast('Dieses Brett gibt es im Shop gegen Edelsteine.'); return; } S.boardTheme = b.dataset.t; Z.save(); Z.applyTheme(); card.querySelectorAll('.theme').forEach(x => x.classList.toggle('on', x === b)); };
  const pcs = Z.h(`<div class="card stack"><h2 style="font-size:20px">Figuren</h2><div class="themes">${Z.PIECE_SETS.map(p => `<button type="button" class="theme pset ${S.pieceSet === p.id ? 'on' : ''}" data-ps="${p.id}"><span class="pset-prev"></span>${p.name}</button>`).join('')}</div></div>`);
  pcs.querySelectorAll('[data-ps]').forEach(b => { const cur = S.pieceSet; S.pieceSet = b.dataset.ps; b.querySelector('.pset-prev').innerHTML = b.dataset.ps === 'symbole' ? Z.pieceHTML('N') + Z.pieceHTML('n') : Z.pieceHTML('N') + Z.pieceHTML('n'); S.pieceSet = cur; });
  pcs.onclick = e => { const b = e.target.closest('[data-ps]'); if (b) Z.setPieceSet(b.dataset.ps); };
  root.append(pcs);
  const misc = Z.h(`<div class="card stack"><h2 style="font-size:20px">Allgemein</h2><label class="eyebrow" for="set-name">Spielername</label><input class="search" id="set-name" maxlength="24" autocomplete="off" value="${esc(S.name)}"><div class="set-group"><b>Gefühl &amp; Bedienung</b>
    <label class="switch"><input type="checkbox" id="set-vib" ${S.feel.vibrate ? 'checked' : ''}> Vibration bei jedem Zug (Smartphone)</label>
    <label class="switch"><input type="checkbox" id="set-talk" ${S.feel.talk ? 'checked' : ''}> Bots kommentieren laut (Stimme)</label>
    <label class="switch"><input type="checkbox" id="set-premove" ${S.feel.premove !== false ? 'checked' : ''}> Premoves (Züge vorausplanen, Rechtsklick löscht)</label>
    <label class="switch"><input type="checkbox" id="set-confirm" ${S.feel.confirm ? 'checked' : ''}> Zug bestätigen (gegen Verklicken, Knopf unten)</label>
    <label class="stack"><span class="eyebrow">Claude-Stimme (in der Claude-Version)</span><div class="seg" id="set-cv">${[['rounded', 'Warm'], ['buttery', 'Weich'], ['airy', 'Hell'], ['glassy', 'Klar']].map(([k, n]) => `<button type="button" data-cv="${k}" class="${(S.feel.claudeVoice || 'rounded') === k ? 'on' : ''}">${n}</button>`).join('')}</div></label>
    <label class="stack"><span class="eyebrow">Sprechtempo: <b id="set-ratev">${(S.feel.rate || 1).toFixed(2)}×</b></span><input type="range" id="set-rate" min="0.8" max="1.4" step="0.05" value="${S.feel.rate || 1}"></label>
    <label class="switch"><input type="checkbox" id="set-readai" ${S.feel.readAi ? 'checked' : ''}> KI-Erklärungen automatisch vorlesen</label>
    ${Z.voices && Z.voices().length ? `<label class="stack"><span class="eyebrow">Stimme</span><select id="set-vname"><option value="">Automatisch (beste deutsche Stimme)</option>${Z.voices().map(v => `<option ${S.feel.voiceName === v.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>` : ''}
    <div class="actions"><button type="button" class="btn" id="set-notify">&#128276; Benachrichtigungen ${S.feel.notify ? 'an' : 'einschalten'}</button><button type="button" class="btn" id="set-test">&#128266; Stimme testen</button></div>
    <div id="set-install"></div></div>
    <label class="switch"><input type="checkbox" id="set-voice" ${S.voice !== false ? 'checked' : ''}> Sprachausgabe von Springi</label><label class="switch"><input type="checkbox" id="set-sf" ${S.useSF !== false ? 'checked' : ''}> Stockfish für Analyse und Review verwenden</label><p class="note">Stockfish ist freie Software (GPLv3) und wird von jsDelivr geladen, mehr unter <a href="https://stockfishchess.org" target="_blank" rel="noopener">stockfishchess.org</a>. Ohne Stockfish rechnet die eigene Zugzwang-Engine.</p><label class="switch"><input type="checkbox" id="set-sound" ${S.sound ? 'checked' : ''}> Zuggeräusche</label><p class="note">Deine Wertungen, Partien und Einstellungen werden in diesem Browser gespeichert. Online-Wertung, Freunde und Forenbeiträge liegen im gemeinsamen Speicher der App.</p></div>`);
  misc.querySelector('#set-name').oninput = e => { S.name = e.target.value.trim() || 'Spieler'; Z.save(); };
  misc.querySelector('#set-vib').onchange = e => { S.feel.vibrate = e.target.checked; Z.save(); if (S.feel.vibrate && navigator.vibrate) navigator.vibrate(30); };
  misc.querySelector('#set-talk').onchange = e => { S.feel.talk = e.target.checked; Z.save(); };
  misc.querySelector('#set-premove').onchange = e => { S.feel.premove = e.target.checked; Z.save(); };
  misc.querySelector('#set-confirm').onchange = e => { S.feel.confirm = e.target.checked; Z.save(); };
  const vn = misc.querySelector('#set-vname'); if (vn) vn.onchange = e => { S.feel.voiceName = e.target.value; Z.save(); Z.say('So klinge ich jetzt.'); };
  misc.querySelector('#set-cv').onclick = e => { const b = e.target.closest('[data-cv]'); if (!b) return; S.feel.claudeVoice = b.dataset.cv; Z.save(); misc.querySelectorAll('#set-cv button').forEach(x => x.classList.toggle('on', x === b)); Z.say('So klinge ich jetzt. Viel Spaß beim Schach!'); };
  misc.querySelector('#set-rate').oninput = e => { S.feel.rate = +e.target.value; misc.querySelector('#set-ratev').textContent = S.feel.rate.toFixed(2) + '×'; };
  misc.querySelector('#set-rate').onchange = () => { Z.save(); Z.say('Ist das Tempo so gut?'); };
  misc.querySelector('#set-readai').onchange = e => { S.feel.readAi = e.target.checked; Z.save(); };
  misc.querySelector('#set-test').onclick = () => Z.say('Es gibt viele gute Verteidigungen gegen 1 e4!');
  misc.querySelector('#set-notify').onclick = async e => { const r = await Z.enableNotifications(); e.target.textContent = r === 'granted' || r === 'desktop' ? '🔔 Benachrichtigungen an' : 'Benachrichtigungen blockiert'; };
  Z.installState && Z.installState().then(s => { const box = misc.querySelector('#set-install'); if (!box) return; box.innerHTML = s.state === 'available' ? '<button type="button" class="btn primary" id="set-inst">⬇ Als App installieren</button>' : s.state === 'installed' ? '<p class="note">Zugzwang ist als App installiert.</p>' : `<p class="note">${s.kind === 'claude' ? 'Als App installieren geht in der Claude-Desktop-App über das Menü des Artifacts.' : 'Installieren: Im Browser-Menü „App installieren“ wählen (Chrome/Edge). Danach läuft Zugzwang auch offline.'}</p>`; const b = box.querySelector('#set-inst'); if (b) b.onclick = () => Z.install(); });
  misc.querySelector('#set-voice').onchange = e => { S.voice = e.target.checked; Z.save(); if (S.voice) Z.say('Hallo! Ich bin Springi.'); };
  misc.querySelector('#set-sf').onchange = e => { S.useSF = e.target.checked; Z.save(); };
  misc.querySelector('#set-sound').onchange = e => { S.sound = e.target.checked; Z.save(); const st = $('#sound-state'); if (st) st.textContent = S.sound ? 'An' : 'Aus'; };
  root.append(card, misc);
} });

})(window.Z = window.Z || {});
