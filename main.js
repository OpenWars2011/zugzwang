/* Zugzwang – home page and boot */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S, TC = Z.TC;

function suggestedBot(cat) { return Z.customBot(Z.matchElo ? Z.matchElo(cat) : (S.ratings[cat] || 800)); }
Z.view('start', { title: 'Start', group: 'start', noHead: true, render(root) {
  const st = Z.streak(), G = Z.game();
  const flame = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 1.5-5 3-6.5 0 2 1 3.5 2.5 4C11 8 11 5 12 2z" fill="${st ? '#d6a23e' : '#3a4452'}"/><path d="M12 14c.6 1.6 2.5 2.4 2.5 4.4a2.5 2.5 0 0 1-5 0c0-1.4.8-2.3 1.6-3.1.2 1 .5 1.5.9 1.8 0-1.1 0-2.1 0-3.1z" fill="${st ? '#f6dc9c' : '#566273'}"/></svg>`;
  const top = Z.h(`<div class="stack">
    <div class="mobile-top"><a class="logo" href="#start"><span class="logo-mark">&#9822;</span>Zugzwang</a></div>
    <div class="hello"><div class="avatar big" aria-hidden="true">&#9817;</div><input class="name-input" id="name" maxlength="24" aria-label="Dein Spielername" autocomplete="off"><div class="streak">${flame}<span class="num">${st}</span> ${st === 1 ? 'Tag' : 'Tage'} in Folge</div></div>
    ${G && !G.over && !G.review ? `<a class="card banner link" href="#partie"><b>Laufende Partie: ${esc(G.kind === 'online' ? 'Online' : G.kind === 'local' ? 'Freund am Brett' : 'gegen ' + Z.botById(G.opp).name)}</b> · weiterspielen</a>` : ''}
  </div>`);
  root.appendChild(top);
  if (Z.pathHome) root.appendChild(Z.pathHome());
  if (Z.ratingCards) root.appendChild(Z.h(`<div class="card stack"><div class="spread"><div class="eyebrow">Deine Wertungen</div><a class="note" href="#statistik">Alle Statistiken</a></div>${Z.ratingCards()}</div>`));
  const nm = $('#name', top); nm.value = S.name; nm.oninput = e => { S.name = e.target.value.trim() || 'Spieler'; Z.save(); };

  // main grid
  const grid = Z.h('<div class="home-grid"></div>');
  const bot = suggestedBot(TC[S.homeTc].cat);
  const quick = Z.h(`<div class="card quick"><div class="eyebrow">Schnell spielen</div><div class="seg" id="h-tc">${['10', '5', '3+2', '1+1'].map(k => `<button type="button" data-tc="${k}" class="${S.homeTc === k ? 'on' : ''}">${TC[k].label}</button>`).join('')}</div><button class="btn primary big" id="h-start" type="button">Partie starten</button><div class="note" id="h-opp"></div><div class="links"><a class="btn" href="#online">&#127760; Online spielen</a><a class="btn" href="#turniere">&#127942; Turniere</a><a class="btn" href="#bots">&#9822; Spiel gegen Bots</a><a class="btn" href="#coach">&#9812; Spiel gegen Coach</a><a class="btn" href="#bots" data-local="1">&#129309; Spiel gegen Freund</a><button class="btn" type="button" id="h-chal">&#128172; Freund herausfordern (Link)</button><a class="note" href="#bots">Stärke selbst wählen: 50 bis 3000 Elo</a></div><div id="h-share"></div></div>`);
  const paintOpp = () => { const b = suggestedBot(TC[S.homeTc].cat); $('#h-opp', quick).innerHTML = `Gegner: <b>${b.name}</b> (${b.elo}) · deine Wertung: <b class="num">${S.ratings[TC[S.homeTc].cat]}</b>`; };
  quick.querySelector('#h-tc').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.homeTc = b.dataset.tc; Z.save(); quick.querySelectorAll('#h-tc button').forEach(x => x.classList.toggle('on', x === b)); paintOpp(); };
  quick.querySelector('#h-start').onclick = () => Z.newGame({ kind: 'bot', opp: suggestedBot(TC[S.homeTc].cat).id, tc: S.homeTc, color: 'random' });
  quick.querySelector('[data-local]').onclick = e => { e.preventDefault(); Z.newGame({ kind: 'local', opp: 'local', tc: 'none' }); };
  paintOpp();
  quick.querySelector('#h-chal').onclick = () => { quick.querySelector('#h-share').innerHTML = '<p class="note">Schick diesen Link. Wer ihn öffnet, landet direkt am Brett und spielt Weiß:</p>' + Z.shareChallenge([]); };
  Z.installState && Z.installState().then(s => { if (s.state === 'available' || (s.kind === 'claude' && s.state === 'installed')) { const b = Z.h(`<button class="btn install-btn" type="button">${s.state === 'installed' ? '&#128421; App öffnen' : '&#11015; Als App installieren'}</button>`); b.onclick = () => Z.install(); top.querySelector('.hello').appendChild(b); } });
  const pz = Z.nextPuzzle();
  const tTile = Z.h(`<a class="card tile link" href="#aufgaben"><div class="mini-wrap"></div><div class="tile-meta"><div><div class="eyebrow">Taktikaufgabe</div><strong class="tile-title">${esc(pz.title)}</strong></div><span class="big-rating num" style="font-size:22px">${S.puzzle.rating}</span></div><span class="btn wide">Taktikaufgabe lösen</span></a>`);
  tTile.querySelector('.mini-wrap').appendChild(Z.miniBoard(pz.fen, E.parseFEN(pz.fen).turn === 'b'));
  const L = Z.nextLesson(); const step = L.steps.find(s => s.fen);
  const lTile = Z.h(`<a class="card tile link" href="#lektionen"><div class="mini-wrap"></div><div class="tile-meta"><div><div class="eyebrow">Nächste Lektion</div><strong class="tile-title">${esc(L.title)}</strong></div><span class="note num">${Object.keys(S.lessons).length}/${Z.LESSONS.length}</span></div><span class="btn wide">Nächste Lektion</span></a>`);
  lTile.querySelector('.mini-wrap').appendChild(Z.miniBoard(step.fen));
  lTile.onclick = e => { e.preventDefault(); Z.openLesson(L.id); };
  const bTile = Z.h(`<a class="card tile link" href="#bots"><div class="mini-wrap"></div><div class="tile-meta"><div><div class="eyebrow">Spiel gegen Bots</div><strong class="tile-title">${bot.name} (${bot.elo})</strong></div>${Z.avatar(bot.glyph, bot.tint)}</div><span class="btn wide">Spiel gegen Bots</span></a>`);
  bTile.querySelector('.mini-wrap').appendChild(Z.miniBoard(E.START));
  grid.append(quick, tTile, lTile, bTile);
  root.appendChild(grid);
  const EC = S.eco, tier = Z.passTier(), dxp = EC.daily.day === Z.dayKey() ? EC.daily.xp : 0;
  root.appendChild(Z.h(`<div class="fun-strip"><a class="card fun pfad" href="#pfad"><span class="fun-ico">&#129417;</span><b>Lernpfad</b><small>${dxp}/${EC.goal} XP heute · &#10084;&#65039; ${Z.hearts()}</small></a><a class="card fun feed" href="#feed"><span class="fun-ico">&#127916;</span><b>Rätsel-Feed</b><small>Wischen wie bei TikTok</small></a><a class="card fun royale" href="#royale"><span class="fun-ico">&#128165;</span><b>Battle Royale</b><small>100 Spieler, 1 Sieger</small></a><a class="card fun pass" href="#pass"><span class="fun-ico">&#11088;</span><b>Battle Pass · Stufe ${tier}</b><small>${esc(Z.SEASON.name)}</small><div class="progress"><i style="width:${(EC.seasonXp % Z.SEASON.xpPerTier) / Z.SEASON.xpPerTier * 100}%"></i></div></a></div>`));

  // recommended opponent (online player if available)
  const rec = Z.h('<div class="card stack" id="h-rec"></div>');
  const paintRec = () => {
    const on = Z.online && Z.online.ready();
    rec.innerHTML = `<div class="spread"><h2 style="font-size:18px">Empfohlener Gegner</h2><a class="note" href="#mitglieder">Alle Mitglieder</a></div><div class="rec-row">${Z.avatar(bot.glyph, bot.tint)}<div><b>${bot.name}</b> <span class="note">(${bot.elo})</span><div class="note">Bot · ähnliches Niveau</div></div><button class="btn primary" type="button" data-rb="1">Herausfordern</button></div>${on ? '<div class="note">Online: Schreibe eine Partie aus oder fordere jemanden aus der Mitgliederliste heraus.</div><a class="btn" href="#online">Zur Online-Lobby</a>' : ''}`;
    rec.querySelector('[data-rb]').onclick = () => Z.newGame({ kind: 'bot', opp: bot.id, tc: S.homeTc, color: 'random' });
  };
  paintRec(); Z.on('online', () => { if (Z.current() === 'start') paintRec(); });

  // lower area
  const lower = Z.h('<div class="home-lower"></div>');
  const games = Z.h(`<div class="card flush"><div class="spread pad"><h2 style="font-size:20px">Spielverlauf</h2><a href="#partien" class="note">Alle Partien ansehen</a></div>${Z.gamesTable(S.games.slice(0, 8))}</div>`);
  const daily = Z.dailyPuzzle();
  const dl = Z.h(`<a class="card stack link" href="#tagesaufgabe"><div class="eyebrow">Taktikaufgabe des Tages</div><div class="daily"><div class="mini-wrap"></div><div><strong class="tile-title">${S.daily[Z.dayKey()] ? 'Heute gelöst' : 'Noch offen'}</strong><p class="note">${Z.THEMES[daily.theme]} · Schwierigkeit ${daily.r}</p><span class="btn">Tägliche Aufgabe lösen</span></div></div></a>`);
  dl.querySelector('.mini-wrap').appendChild(Z.miniBoard(daily.fen, E.parseFEN(daily.fen).turn === 'b'));
  const names = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], set = new Set(S.days); let wk = '';
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const on = set.has(Z.dayKey(d)); wk += `<div class="day ${on ? 'on' : ''} ${i === 0 ? 'today' : ''}"><span>${on ? '&#10003;' : ''}</span>${names[d.getDay()]}</div>`; }
  const lg = Z.leagueOf(Z.leaguePts());
  const side = Z.h(`<div class="stack"><div class="card"><div class="eyebrow">${st}-Tage-Streak</div><div class="week">${wk}</div><a class="league-line" href="#liga"><span>&#127942;</span><b>${lg.name}</b><span class="note">${Z.leaguePts()} Punkte diese Woche</span></a></div><div class="card"><div class="spread"><div class="eyebrow">Statistiken</div><a class="note" href="#statistik">Mehr</a></div><div class="statlist">${[['Partien', S.games.length], ['Taktikaufgaben', S.puzzle.ok], ['Lektionen', Object.keys(S.lessons).length], ['Schnellschach', S.ratings.rapid], ['Blitz', S.ratings.blitz], ['Bullet', S.ratings.bullet], ['Taktikwertung', S.puzzle.rating], ['Puzzle Rush', S.rush['5'] || 0]].map(([a, b]) => `<div><span>${a}</span><span>${b}</span></div>`).join('')}</div></div><a class="card stack link" href="#tv"><div class="eyebrow">Live auf ZugzwangTV</div><strong class="tile-title">Computer-Meisterschaft</strong><span class="note">Die fünf Bots spielen rund um die Uhr gegeneinander.</span></a></div>`);
  const left = Z.h('<div class="stack"></div>'); left.append(rec, dl, games);
  lower.append(left, side);
  root.appendChild(lower);
} });

/* ---------- boot ---------- */
function boot() {
  Z.initHubs();
  const MOBILE = ['start', 'spielen', 'taktik', 'lernen'];
  $('#nav').innerHTML = Z.GROUPS.map(g => `<a href="#${g.id}" data-v="${g.id}" class="${MOBILE.includes(g.id) ? '' : 'desk-only'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${g.icon}</svg>${g.label}</a>`).join('') + '<a href="#mehr" data-v="mehr" class="mob-only"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>Mehr</a>';
  const renderSound = () => { $('#sound-state').textContent = S.sound ? 'An' : 'Aus'; };
  const ps = $('#piece-toggle'); const paintPs = () => { ps.querySelector('b').textContent = (Z.PIECE_SETS.find(x => x.id === S.pieceSet) || Z.PIECE_SETS[0]).name; }; ps.onclick = () => { Z.nextPieceSet(); paintPs(); }; paintPs();
  $('#sound-toggle').onclick = () => { S.sound = !S.sound; Z.save(); renderSound(); };
  renderSound();
  if (S.active && S.active.fens && !S.active.over && S.active.kind !== 'online') Z.resumeGame(S.active);
  Z.route();
  const G = Z.game();
  if (G && !G.over && Z.current() === 'partie') Z.refreshGame();
}
boot();

})(window.Z = window.Z || {});
