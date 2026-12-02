/* Zugzwang – separate ratings per time category (Bullet, Blitz, Rapid, Daily, Unlimited), local and online */
(function (Z) {
'use strict';
const S = Z.S, esc = Z.esc;
Z.RCATS = [
  { id: 'bullet', name: 'Bullet', icon: '&#9889;', hint: 'unter 3 Minuten', tc: '1' },
  { id: 'blitz', name: 'Blitz', icon: '&#128293;', hint: '3 bis 9 Minuten', tc: '3+2' },
  { id: 'rapid', name: 'Schnellschach', icon: '&#9201;', hint: '10 Minuten und mehr', tc: '10' },
  { id: 'daily', name: 'Täglich', icon: '&#9728;&#65039;', hint: '1 Tag oder 7 Tage pro Zug', tc: 'd1' },
  { id: 'casual', name: 'Unbegrenzt', icon: '&#8734;', hint: 'ohne Uhr', tc: 'none' }
];
for (const c of Z.RCATS) { if (S.ratings[c.id] == null) S.ratings[c.id] = 800; if (!S.rh[c.id]) S.rh[c.id] = [800]; }
const catOf = g => (Z.TC[g.tc] || Z.TC.none).cat;
/* local stats for one category (bot, tournament and battle-royale games that changed the rating) */
Z.catStats = cat => {
  const gs = S.games.filter(g => g.kind !== 'online' && g.delta != null && catOf(g) === cat);
  const w = gs.filter(g => Z.resultFor(g) === 'w').length, d = gs.filter(g => g.result === '½-½').length;
  const rh = S.rh[cat] || [800];
  return { games: gs.length, w, d, l: gs.length - w - d, peak: Math.max(...rh), rating: S.ratings[cat] || 800, last: gs[0] ? gs[0].delta : null, provisional: gs.length < 5 };
};
Z.ratingTxt = cat => { const s = Z.catStats(cat); return s.rating + (s.provisional ? '?' : ''); };
/* online player documents: ratings per category, old single rating as fallback */
Z.onR = (p, cat) => (p && p.ratings && p.ratings[cat]) || (p && p.rating) || 800;
Z.onRLine = p => Z.RCATS.slice(0, 3).map(c => `<span title="${c.name}">${c.icon} ${Z.onR(p, c.id)}</span>`).join(' ');

/* rating cards for home and profile */
Z.ratingCards = (opts = {}) => `<div class="rcards">${Z.RCATS.filter(c => opts.all || c.id !== 'casual').map(c => {
  const s = Z.catStats(c.id);
  const d = s.last != null ? `<small class="delta ${s.last > 0 ? 'pos' : s.last < 0 ? 'neg' : 'zero'}">${s.last > 0 ? '+' : ''}${s.last}</small>` : '';
  return `<a class="rcard" href="#statistik" data-rcat="${c.id}"><span class="rc-ico">${c.icon}</span><span class="rc-name">${c.name}</span><b class="num">${s.rating}${s.provisional ? '<i title="vorläufig, weniger als 5 Partien">?</i>' : ''}</b>${d}<small class="note">${s.games} Partien · Höchst ${s.peak}</small></a>`;
}).join('')}</div>`;
document.addEventListener('click', e => { const a = e.target.closest('[data-rcat]'); if (a) Z.statCatWanted = a.dataset.rcat; });
})(window.Z = window.Z || {});
