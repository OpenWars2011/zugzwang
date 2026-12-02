/* Zugzwang – vertical puzzle feed (swipe/scroll, one puzzle per screen, likes, auto-advance) */
(function (Z) {
'use strict';
const E = Z.E, $ = Z.$, esc = Z.esc, S = Z.S;
S.feed = Object.assign({ likes: {}, seen: 0, streak: 0, best: 0 }, S.feed || {});
const CAPTIONS = { m1: ['Ein Zug. Ein Matt. Siehst du es?', 'Der König hat keine Felder mehr …', 'Nur 1 % finden das in 3 Sekunden 👀'], m2: ['Zwei Züge bis zum Matt.', 'Opfer zuerst, dann Matt?', 'Kannst du das Matt in 2?'], mat: ['Hier hängt etwas. Was?', 'Gewinne Material!', 'Gabel, Spieß oder Fesselung?'] };
const tags = { m1: '#mattin1', m2: '#mattin2', mat: '#taktik' };
const pick = a => a[Math.random() * a.length | 0];

function batch(n) {
  const r = S.puzzle.rating;
  const pool = Z.PUZZLES.slice().sort(() => Math.random() - .5).sort((a, b) => Math.abs(a.r - r) - Math.abs(b.r - r)).slice(0, 60).sort(() => Math.random() - .5);
  return pool.slice(0, n);
}
let io = null;
Z.view('feed', { title: 'Rätsel-Feed', group: 'taktik', icon: '&#127916;', color: '#111', desc: 'Wische durch Schachrätsel wie bei TikTok.', noHead: true, render(root) {
  const el = Z.h(`<div class="feed-wrap"><div class="feed-head"><a href="#taktik" class="btn tiny">&lsaquo;</a><b>Für dich</b><span class="feed-streak">&#128293; <b class="num" id="fd-streak">${S.feed.streak}</b> in Folge</span></div><div class="feed" id="feed"></div></div>`);
  root.appendChild(el);
  const feed = $('#feed', el);
  const add = n => batch(n).forEach(pz => feed.appendChild(card(pz)));
  function card(pz) {
    const c = Z.h(`<section class="feed-card"><div class="feed-board"></div><div class="feed-info"><div class="feed-user">${Z.avatar(Z.pieceHTML ? '&#9822;' : '', '#7fb04a')}<b>@zugzwang_taktik</b></div><p>${esc(pick(CAPTIONS[pz.theme]))} <span class="tag">${tags[pz.theme]}</span> <span class="tag">#${pz.r}</span></p><div class="feed-status">${E.parseFEN(pz.fen).turn === 'w' ? 'Weiß' : 'Schwarz'} am Zug</div></div><div class="feed-actions"><button type="button" class="fa like ${S.feed.likes[pz.id] ? 'on' : ''}" aria-label="Gefällt mir">&#10084;&#65039;<small class="num">${(pz.r * 7 % 900) + 40 + (S.feed.likes[pz.id] ? 1 : 0)}</small></button><button type="button" class="fa hint" aria-label="Hinweis">&#128161;<small>Tipp</small></button><button type="button" class="fa sol" aria-label="Lösung">&#128065;<small>Lösung</small></button><button type="button" class="fa share" aria-label="Teilen">&#8599;<small>Teilen</small></button></div><div class="feed-burst"></div></section>`);
    c._pz = pz;
    const status = c.querySelector('.feed-status');
    c._mount = () => {
      if (c._pl) return;
      const pl = Z.puzzlePlayer(c.querySelector('.feed-board'), {
        onWrong: () => { status.textContent = 'Nicht ganz. Nochmal!'; status.className = 'feed-status bad'; S.feed.streak = 0; $('#fd-streak', el).textContent = 0; Z.save(); },
        onRight: () => { status.textContent = 'Richtig! Weiter …'; status.className = 'feed-status ok'; },
        onSolved: st => {
          status.textContent = st.mistakes ? 'Gelöst!' : 'Perfekt gelöst!'; status.className = 'feed-status ok';
          if (!st.mistakes) { S.feed.streak++; S.feed.best = Math.max(S.feed.best, S.feed.streak); }
          S.feed.seen++; $('#fd-streak', el).textContent = S.feed.streak; Z.earn('feed'); Z.save();
          burst(c, '&#127881;');
          setTimeout(() => { const nx = c.nextElementSibling; if (nx) nx.scrollIntoView({ behavior: 'smooth' }); }, 1100);
        }
      });
      pl.load(pz); c._pl = pl;
    };
    c.querySelector('.feed-board').addEventListener('dblclick', () => like(true));
    const like = force => { const on = force || !S.feed.likes[pz.id]; if (on) S.feed.likes[pz.id] = 1; else delete S.feed.likes[pz.id]; Z.save(); const b = c.querySelector('.like'); b.classList.toggle('on', on); b.querySelector('small').textContent = (pz.r * 7 % 900) + 40 + (on ? 1 : 0); if (on) burst(c, '&#10084;&#65039;'); };
    c.querySelector('.like').onclick = () => like(false);
    c.querySelector('.hint').onclick = () => { c._mount(); c._pl.hint(); };
    c.querySelector('.sol').onclick = () => { c._mount(); S.feed.streak = 0; $('#fd-streak', el).textContent = 0; c._pl.reveal(() => { status.textContent = 'Lösung: ' + c._pl.solutionText(); status.className = 'feed-status'; }); };
    c.querySelector('.share').onclick = e => Z.copyText(`Schaffst du dieses Rätsel? ${pz.mate ? 'Matt in ' + pz.mate : 'Gewinne Material'} – FEN: ${pz.fen}`, e.currentTarget.querySelector('small'));
    return c;
  }
  function burst(c, sym) { const b = c.querySelector('.feed-burst'); const s = document.createElement('span'); s.innerHTML = sym; b.appendChild(s); setTimeout(() => s.remove(), 900); }
  add(6);
  io = new IntersectionObserver(entries => {
    for (const en of entries) if (en.isIntersecting) { en.target._mount(); if (en.target === feed.lastElementChild || en.target === feed.children[feed.children.length - 2]) add(4); }
  }, { root: feed, threshold: 0.55 });
  const observe = () => feed.querySelectorAll('.feed-card').forEach(c => { if (!c._obs) { c._obs = 1; io.observe(c); } });
  new MutationObserver(observe).observe(feed, { childList: true }); observe();
  feed.children[0]._mount();
}, leave() { if (io) io.disconnect(); io = null; } });
})(window.Z = window.Z || {});
