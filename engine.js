(function (root) {
  'use strict';
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const FILES = 'abcdefgh';
  const isW = p => p && p < 'a';
  const colorOf = p => (p ? (p < 'a' ? 'w' : 'b') : null);
  const typeOf = p => p && p.toLowerCase();
  const sqName = s => FILES[s & 7] + (8 - (s >> 3));
  const sqIdx = n => (8 - +n[1]) * 8 + FILES.indexOf(n[0]);

  // precomputed tables
  const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const knightT = [], kingT = [], diagR = [], orthR = [];
  for (let s = 0; s < 64; s++) {
    const r = s >> 3, f = s & 7;
    const jump = d => d.map(([dr, df]) => [r + dr, f + df]).filter(([a, b]) => a >= 0 && a < 8 && b >= 0 && b < 8).map(([a, b]) => a * 8 + b);
    knightT[s] = jump(KN); kingT[s] = jump(KG);
    const rays = dirs => dirs.map(([dr, df]) => { const out = []; let a = r + dr, b = f + df; while (a >= 0 && a < 8 && b >= 0 && b < 8) { out.push(a * 8 + b); a += dr; b += df; } return out; });
    diagR[s] = rays(DIAG); orthR[s] = rays(ORTH);
  }
  const castleMask = new Array(64).fill(15);
  castleMask[60] = 15 & ~3; castleMask[63] = 15 & ~1; castleMask[56] = 15 & ~2;
  castleMask[4] = 15 & ~12; castleMask[7] = 15 & ~4; castleMask[0] = 15 & ~8;

  function parseFEN(fen, variant) {
    const [placement, turn, cas, ep, half, full] = fen.trim().split(/\s+/);
    const b = new Array(64).fill(0); let s = 0;
    for (const ch of placement) {
      if (ch === '/') continue;
      if (/\d/.test(ch)) s += +ch; else b[s++] = ch;
    }
    let castle = 0;
    if (cas && cas !== '-') { if (cas.includes('K')) castle |= 1; if (cas.includes('Q')) castle |= 2; if (cas.includes('k')) castle |= 4; if (cas.includes('q')) castle |= 8; }
    const pos = { b, turn: turn || 'w', castle, ep: ep && ep !== '-' ? sqIdx(ep) : -1, half: +(half || 0), full: +(full || 1), kings: { w: b.indexOf('K'), b: b.indexOf('k') }, variant: variant || 'standard', checks: { w: 0, b: 0 } };
    return pos;
  }
  function toFEN(pos, short) {
    let out = '';
    for (let r = 0; r < 8; r++) {
      let e = 0;
      for (let f = 0; f < 8; f++) { const p = pos.b[r * 8 + f]; if (!p) e++; else { if (e) { out += e; e = 0; } out += p; } }
      if (e) out += e; if (r < 7) out += '/';
    }
    let c = ''; if (pos.castle & 1) c += 'K'; if (pos.castle & 2) c += 'Q'; if (pos.castle & 4) c += 'k'; if (pos.castle & 8) c += 'q';
    // only record ep square if a capture is actually possible (cleaner repetition keys)
    let ep = '-';
    if (pos.ep >= 0) {
      const pawn = pos.turn === 'w' ? 'P' : 'p', row = pos.turn === 'w' ? 1 : -1, f = pos.ep & 7;
      for (const df of [-1, 1]) { const ff = f + df; if (ff >= 0 && ff < 8 && pos.b[pos.ep + row * 8 + df] === pawn) ep = sqName(pos.ep); }
    }
    const k = out + ' ' + pos.turn + ' ' + (c || '-') + ' ' + ep;
    return short ? k : k + ' ' + pos.half + ' ' + pos.full;
  }
  const clone = pos => ({ b: pos.b.slice(), turn: pos.turn, castle: pos.castle, ep: pos.ep, half: pos.half, full: pos.full, kings: { w: pos.kings.w, b: pos.kings.b }, variant: pos.variant || 'standard', checks: { w: (pos.checks || {}).w || 0, b: (pos.checks || {}).b || 0 } });

  function attacked(pos, s, by) {
    const b = pos.b, w = by === 'w';
    const r = s >> 3, f = s & 7;
    // pawns
    const pr = w ? r + 1 : r - 1, pawn = w ? 'P' : 'p';
    if (pr >= 0 && pr < 8) { if (f > 0 && b[pr * 8 + f - 1] === pawn) return true; if (f < 7 && b[pr * 8 + f + 1] === pawn) return true; }
    const N = w ? 'N' : 'n', K = w ? 'K' : 'k', B = w ? 'B' : 'b', R = w ? 'R' : 'r', Q = w ? 'Q' : 'q';
    for (const t of knightT[s]) if (b[t] === N) return true;
    for (const t of kingT[s]) if (b[t] === K) return true;
    for (const ray of diagR[s]) for (const t of ray) { const p = b[t]; if (p) { if (p === B || p === Q) return true; break; } }
    for (const ray of orthR[s]) for (const t of ray) { const p = b[t]; if (p) { if (p === R || p === Q) return true; break; } }
    return false;
  }
  const inCheck = pos => pos.variant !== 'anti' && pos.kings[pos.turn] >= 0 && attacked(pos, pos.kings[pos.turn], pos.turn === 'w' ? 'b' : 'w');

  // flags: 0 normal, 1 double push, 2 en passant, 3 castle K, 4 castle Q
  function genMoves(pos, capsOnly) {
    const b = pos.b, side = pos.turn, w = side === 'w', moves = [];
    const enemy = p => p && (isW(p) !== w);
    const add = (from, to, p, flag = 0, promo = 0) => moves.push({ from, to, p, cap: flag === 2 ? (w ? 'p' : 'P') : b[to], promo, flag });
    const evo = pos.variant === 'evolution', anti = pos.variant === 'anti';
    const fuse = (from, to, p) => { const f = FUSE[typeOf(p)]; if (f) add(from, to, p, 0, w ? f.toUpperCase() : f); };
    for (let s = 0; s < 64; s++) {
      const p = b[s]; if (!p || isW(p) !== w) continue;
      const t = typeOf(p);
      if (t === 'p') {
        const dir = w ? -8 : 8, startRow = w ? 6 : 1, lastRow = w ? 0 : 7, r = s >> 3, f = s & 7;
        const one = s + dir;
        const pushPromo = (to) => { for (const q of 'qrbn') add(s, to, p, 0, w ? q.toUpperCase() : q); };
        if (evo && b[one] === p && !capsOnly) fuse(s, one, p);
        if (!b[one]) {
          if ((one >> 3) === lastRow) pushPromo(one);
          else if (!capsOnly) { add(s, one, p); if (r === startRow && !b[one + dir]) add(s, one + dir, p, 1); }
        }
        for (const df of [-1, 1]) {
          const ff = f + df; if (ff < 0 || ff > 7) continue;
          const to = one + df;
          if (enemy(b[to])) { if ((to >> 3) === lastRow) pushPromo(to); else add(s, to, p); }
          else if (to === pos.ep) add(s, to, p, 2);
        }
      } else if (t === 'n' || t === 'k') {
        for (const to of (t === 'n' ? knightT : kingT)[s]) { const q = b[to]; if (!q) { if (!capsOnly) add(s, to, p); } else if (enemy(q)) add(s, to, p); else if (evo && q === p && t === 'n' && !capsOnly) fuse(s, to, p); }
        if (t === 'k' && !capsOnly && !anti) {
          const opp = w ? 'b' : 'w';
          if (w && s === 60) {
            if ((pos.castle & 1) && !b[61] && !b[62] && b[63] === 'R' && !attacked(pos, 60, opp) && !attacked(pos, 61, opp) && !attacked(pos, 62, opp)) add(60, 62, p, 3);
            if ((pos.castle & 2) && !b[59] && !b[58] && !b[57] && b[56] === 'R' && !attacked(pos, 60, opp) && !attacked(pos, 59, opp) && !attacked(pos, 58, opp)) add(60, 58, p, 4);
          } else if (!w && s === 4) {
            if ((pos.castle & 4) && !b[5] && !b[6] && b[7] === 'r' && !attacked(pos, 4, opp) && !attacked(pos, 5, opp) && !attacked(pos, 6, opp)) add(4, 6, p, 3);
            if ((pos.castle & 8) && !b[3] && !b[2] && !b[1] && b[0] === 'r' && !attacked(pos, 4, opp) && !attacked(pos, 3, opp) && !attacked(pos, 2, opp)) add(4, 2, p, 4);
          }
        }
      } else {
        const rays = t === 'b' ? diagR[s] : t === 'r' ? orthR[s] : diagR[s].concat(orthR[s]);
        for (const ray of rays) for (const to of ray) { const q = b[to]; if (!q) { if (!capsOnly) add(s, to, p); } else { if (enemy(q)) add(s, to, p); else if (evo && q === p && !capsOnly) fuse(s, to, p); break; } }
      }
    }
    return moves;
  }

  function make(pos, m) {
    const b = pos.b, w = pos.turn === 'w';
    const u = { castle: pos.castle, ep: pos.ep, half: pos.half };
    b[m.to] = m.promo || m.p; b[m.from] = 0;
    if (m.flag === 2) b[m.to + (w ? 8 : -8)] = 0;
    else if (m.flag === 3) { if (w) { b[61] = 'R'; b[63] = 0; } else { b[5] = 'r'; b[7] = 0; } }
    else if (m.flag === 4) { if (w) { b[59] = 'R'; b[56] = 0; } else { b[3] = 'r'; b[0] = 0; } }
    if (m.p === 'K' || m.p === 'k') pos.kings[pos.turn] = m.to;
    pos.castle &= castleMask[m.from] & castleMask[m.to];
    pos.ep = m.flag === 1 ? (m.from + m.to) >> 1 : -1;
    pos.half = (m.p === 'P' || m.p === 'p' || m.cap) ? 0 : pos.half + 1;
    if (!w) pos.full++;
    pos.turn = w ? 'b' : 'w';
    if (pos.variant === '3check' && attacked(pos, pos.kings[pos.turn], w ? 'w' : 'b')) { pos.checks[w ? 'w' : 'b']++; u.chk = 1; }
    return u;
  }
  function unmake(pos, m, u) {
    const b = pos.b;
    pos.turn = pos.turn === 'w' ? 'b' : 'w';
    const w = pos.turn === 'w';
    if (!w) pos.full--;
    b[m.from] = m.p;
    if (m.flag === 2) { b[m.to] = 0; b[m.to + (w ? 8 : -8)] = m.cap; }
    else b[m.to] = m.cap || 0;
    if (m.flag === 3) { if (w) { b[63] = 'R'; b[61] = 0; } else { b[7] = 'r'; b[5] = 0; } }
    else if (m.flag === 4) { if (w) { b[56] = 'R'; b[59] = 0; } else { b[0] = 'r'; b[3] = 0; } }
    if (m.p === 'K' || m.p === 'k') pos.kings[pos.turn] = m.from;
    pos.castle = u.castle; pos.ep = u.ep; pos.half = u.half;
    if (u.chk) pos.checks[pos.turn]--;
  }
  const FUSE = { p: 'n', n: 'b', b: 'r', r: 'q' };
  const isFusion = m => m.cap && (m.cap < 'a') === (m.p < 'a');
  function legalMoves(pos) {
    if (pos.variant === 'anti') { const all = genMoves(pos); const caps = all.filter(m => m.cap); return caps.length ? caps : all; }
    const out = [], side = pos.turn, opp = side === 'w' ? 'b' : 'w';
    for (const m of genMoves(pos)) { const u = make(pos, m); if (!attacked(pos, pos.kings[side], opp)) out.push(m); unmake(pos, m, u); }
    return out;
  }
  const uci = m => sqName(m.from) + sqName(m.to) + (m.promo ? m.promo.toLowerCase() : '');
  function fromUci(pos, s) { return legalMoves(pos).find(m => uci(m) === s) || null; }

  function insufficient(pos) {
    const minors = []; let other = 0;
    pos.b.forEach((p, s) => { if (!p) return; const t = typeOf(p); if (t === 'k') return; if (t === 'n' || t === 'b') minors.push({ t, s }); else other++; });
    if (other) return false;
    if (minors.length <= 1) return true;
    if (minors.every(x => x.t === 'b')) { const c = minors.map(x => ((x.s >> 3) + (x.s & 7)) & 1); return c.every(v => v === c[0]); }
    return false;
  }
  const CENTER = [27, 28, 35, 36];
  function variantWinner(pos) {
    if (pos.variant === 'koth') { if (CENTER.includes(pos.kings.w)) return 'w'; if (CENTER.includes(pos.kings.b)) return 'b'; }
    else if (pos.variant === '3check') { if (pos.checks.w >= 3) return 'w'; if (pos.checks.b >= 3) return 'b'; }
    else if (pos.variant === 'anti') { let w = 0, b = 0; for (const p of pos.b) if (p) { if (p < 'a') w++; else b++; } if (!w) return 'w'; if (!b) return 'b'; if (!legalMoves(pos).length) return pos.turn; }
    return null;
  }
  function status(pos) {
    if (variantWinner(pos)) return 'variant';
    const legal = legalMoves(pos);
    if (!legal.length) return inCheck(pos) ? 'checkmate' : 'stalemate';
    if (pos.variant !== 'anti' && insufficient(pos)) return 'insufficient';
    if (pos.half >= 100) return 'fifty';
    return 'ongoing';
  }

  function san(pos, m) {
    let s;
    if (m.flag === 3) s = 'O-O';
    else if (m.flag === 4) s = 'O-O-O';
    else {
      const t = typeOf(m.p);
      if (isFusion(m)) {
        s = t.toUpperCase().replace('P', '') + (t === 'p' ? FILES[m.from & 7] : '') + '\u2295' + sqName(m.to) + '=' + m.promo.toUpperCase();
      } else if (t === 'p') {
        s = m.cap ? FILES[m.from & 7] + 'x' + sqName(m.to) : sqName(m.to);
        if (m.promo) s += '=' + m.promo.toUpperCase();
      } else {
        const others = legalMoves(pos).filter(o => o.p === m.p && o.to === m.to && o.from !== m.from);
        let dis = '';
        if (others.length) {
          const sameFile = others.some(o => (o.from & 7) === (m.from & 7));
          const sameRank = others.some(o => (o.from >> 3) === (m.from >> 3));
          if (!sameFile) dis = FILES[m.from & 7]; else if (!sameRank) dis = String(8 - (m.from >> 3)); else dis = sqName(m.from);
        }
        s = t.toUpperCase() + dis + (m.cap ? 'x' : '') + sqName(m.to);
      }
    }
    const u = make(pos, m);
    if (inCheck(pos)) s += legalMoves(pos).length ? '+' : '#';
    unmake(pos, m, u);
    return s;
  }

  // ---------- evaluation (tapered middlegame/endgame) ----------
  const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  const MG = { p: 82, n: 337, b: 365, r: 477, q: 1025 }, EG = { p: 94, n: 281, b: 297, r: 512, q: 936 };
  const PHASE = { p: 0, n: 1, b: 1, r: 2, q: 4, k: 0 };
  const PST = {
    p: [0,0,0,0,0,0,0,0,50,50,50,50,50,50,50,50,10,10,20,30,30,20,10,10,5,5,10,25,25,10,5,5,0,0,0,20,20,0,0,0,5,-5,-10,0,0,-10,-5,5,5,10,10,-20,-20,10,10,5,0,0,0,0,0,0,0,0],
    n: [-50,-40,-30,-30,-30,-30,-40,-50,-40,-20,0,0,0,0,-20,-40,-30,0,10,15,15,10,0,-30,-30,5,15,20,20,15,5,-30,-30,0,15,20,20,15,0,-30,-30,5,10,15,15,10,5,-30,-40,-20,0,5,5,0,-20,-40,-50,-40,-30,-30,-30,-30,-40,-50],
    b: [-20,-10,-10,-10,-10,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,10,10,5,0,-10,-10,5,5,10,10,5,5,-10,-10,0,10,10,10,10,0,-10,-10,10,10,10,10,10,10,-10,-10,5,0,0,0,0,5,-10,-20,-10,-10,-10,-10,-10,-10,-20],
    r: [0,0,0,0,0,0,0,0,5,10,10,10,10,10,10,5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,0,0,0,5,5,0,0,0],
    q: [-20,-10,-10,-5,-5,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,5,5,5,0,-10,-5,0,5,5,5,5,0,-5,0,0,5,5,5,5,0,-5,-10,5,5,5,5,5,0,-10,-10,0,5,0,0,0,0,-10,-20,-10,-10,-5,-5,-10,-10,-20],
    k: [-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-20,-30,-30,-40,-40,-30,-30,-20,-10,-20,-20,-20,-20,-20,-20,-10,20,20,0,0,0,0,20,20,20,30,10,0,0,10,30,20],
    ke: [-50,-40,-30,-20,-20,-30,-40,-50,-30,-20,-10,0,0,-10,-20,-30,-30,-10,20,30,30,20,-10,-30,-30,-10,30,40,40,30,-10,-30,-30,-10,30,40,40,30,-10,-30,-30,-10,20,30,30,20,-10,-30,-30,-30,0,0,0,0,-30,-30,-50,-30,-30,-30,-30,-30,-30,-50],
    pe: [0,0,0,0,0,0,0,0,90,90,90,90,90,90,90,90,55,55,55,55,55,55,55,55,30,30,30,30,30,30,30,30,15,15,15,15,15,15,15,15,5,5,5,5,5,5,5,5,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]
  };
  const PASS_MG = [0, 5, 10, 15, 25, 40, 60, 0], PASS_EG = [0, 10, 20, 35, 60, 95, 140, 0];
  const MOB = { n: [4, 4], b: [5, 5], r: [2, 4], q: [1, 2] };
  function evaluate(pos) {
    const b = pos.b;
    let mg = 0, eg = 0, phase = 0, wb = 0, bb = 0;
    const pf = { w: new Int8Array(8), b: new Int8Array(8) }, pawns = { w: [], b: [] };
    for (let s = 0; s < 64; s++) { const p = b[s]; if (p === 'P') { pf.w[s & 7]++; pawns.w.push(s); } else if (p === 'p') { pf.b[s & 7]++; pawns.b.push(s); } }
    for (let s = 0; s < 64; s++) {
      const p = b[s]; if (!p) continue;
      const t = p < 'a' ? String.fromCharCode(p.charCodeAt(0) + 32) : p, w = p < 'a', sgn = w ? 1 : -1, ps = w ? s : s ^ 56;
      phase += PHASE[t];
      if (t === 'k') { mg += sgn * PST.k[ps]; eg += sgn * PST.ke[ps]; continue; }
      mg += sgn * (MG[t] + PST[t][ps]);
      eg += sgn * (EG[t] + (t === 'p' ? PST.pe[ps] : t === 'n' || t === 'b' ? PST[t][ps] : PST[t][ps] >> 1));
      if (t === 'b') { if (w) wb++; else bb++; }
      if (t === 'p') continue;
      // mobility
      let mob = 0;
      if (t === 'n') { for (const x of knightT[s]) { const q = b[x]; if (!q || (q < 'a') !== w) mob++; } }
      else {
        const rays = t === 'b' ? diagR[s] : t === 'r' ? orthR[s] : diagR[s].concat(orthR[s]);
        for (const ray of rays) for (const x of ray) { const q = b[x]; if (!q) mob++; else { if ((q < 'a') !== w) mob++; break; } }
      }
      const base = t === 'n' ? 4 : t === 'b' ? 6 : t === 'r' ? 6 : 12;
      mg += sgn * MOB[t][0] * (mob - base); eg += sgn * MOB[t][1] * (mob - base);
      if (t === 'r') { const f = s & 7, own = w ? pf.w[f] : pf.b[f], opp = w ? pf.b[f] : pf.w[f]; if (!own) { const bonus = opp ? 10 : 22; mg += sgn * bonus; eg += sgn * (bonus >> 1); } }
    }
    // pawn structure
    for (const c of ['w', 'b']) {
      const sgn = c === 'w' ? 1 : -1, mine = pf[c], theirs = c === 'w' ? pf.b : pf.w, theirPawns = c === 'w' ? pawns.b : pawns.w;
      for (let f = 0; f < 8; f++) if (mine[f] > 1) { mg -= sgn * 12 * (mine[f] - 1); eg -= sgn * 20 * (mine[f] - 1); }
      for (const s of pawns[c]) {
        const f = s & 7, r = s >> 3;
        if (!(f > 0 && mine[f - 1]) && !(f < 7 && mine[f + 1])) { mg -= sgn * 12; eg -= sgn * 16; }
        let passed = true;
        for (const e of theirPawns) { const ef = e & 7, er = e >> 3; if (Math.abs(ef - f) <= 1 && (c === 'w' ? er < r : er > r)) { passed = false; break; } }
        if (passed) { const adv = c === 'w' ? 7 - r : r; mg += sgn * PASS_MG[adv]; eg += sgn * PASS_EG[adv]; }
      }
      // king pawn shield (middlegame)
      const k = pos.kings[c]; if (k >= 0) { const kf = k & 7, kr = k >> 3, dir = c === 'w' ? -1 : 1, P = c === 'w' ? 'P' : 'p'; if (kf <= 2 || kf >= 5) { let sh = 0; for (let df = -1; df <= 1; df++) { const ff = kf + df; if (ff < 0 || ff > 7) continue; for (let d = 1; d <= 2; d++) { const rr = kr + dir * d; if (rr >= 0 && rr < 8 && b[rr * 8 + ff] === P) { sh += d === 1 ? 12 : 6; break; } } } mg += sgn * (sh - 20); } }
    }
    if (wb >= 2) { mg += 30; eg += 50; } if (bb >= 2) { mg -= 30; eg -= 50; }
    if (phase > 24) phase = 24;
    let score = Math.round((mg * phase + eg * (24 - phase)) / 24);
    // drawish: no pawns and minor-piece-only advantage
    if (!pawns.w.length && !pawns.b.length && Math.abs(score) < 400) score = Math.round(score / 4);
    score += pos.turn === 'w' ? 12 : -12; // tempo
    if (pos.variant === 'koth') { const cd = s => { const r = s >> 3, f = s & 7; return Math.max(Math.abs(r - 3.5), Math.abs(f - 3.5)) - 0.5; }; score += (3 - cd(pos.kings.w)) * 40 - (3 - cd(pos.kings.b)) * 40; }
    else if (pos.variant === '3check') score += (pos.checks.w - pos.checks.b) * 180;
    return score;
  }
  function pieceMaterial(pos) {
    const out = { w: 0, b: 0 };
    for (const p of pos.b) if (p) out[colorOf(p)] += VAL[typeOf(p)];
    return out;
  }

  // ---------- zobrist hashing ----------
  const PI = { P: 0, N: 1, B: 2, R: 3, Q: 4, K: 5, p: 6, n: 7, b: 8, r: 9, q: 10, k: 11 };
  let seed = 0x9e3779b9 | 0;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
  const ZP = new Int32Array(12 * 64 * 2); for (let i = 0; i < ZP.length; i++) ZP[i] = rnd();
  const ZC = new Int32Array(32); for (let i = 0; i < 32; i++) ZC[i] = rnd();
  const ZE = new Int32Array(16); for (let i = 0; i < 16; i++) ZE[i] = rnd();
  const ZS1 = rnd(), ZS2 = rnd();
  function hashOf(pos) {
    let h1 = 0, h2 = 0;
    for (let s = 0; s < 64; s++) { const p = pos.b[s]; if (p) { const k = (PI[p] * 64 + s) * 2; h1 ^= ZP[k]; h2 ^= ZP[k + 1]; } }
    if (pos.turn === 'b') { h1 ^= ZS1; h2 ^= ZS2; }
    h1 ^= ZC[pos.castle * 2]; h2 ^= ZC[pos.castle * 2 + 1];
    if (pos.ep >= 0) { h1 ^= ZE[(pos.ep & 7) * 2]; h2 ^= ZE[(pos.ep & 7) * 2 + 1]; }
    return [h1, h2];
  }
  // hash after move m, computed from the position BEFORE the move
  function hashAfter(pos, m, h) {
    let h1 = h[0], h2 = h[1];
    const x = (p, s) => { const k = (PI[p] * 64 + s) * 2; h1 ^= ZP[k]; h2 ^= ZP[k + 1]; };
    const w = pos.turn === 'w';
    x(m.p, m.from);
    if (m.cap) x(m.cap, m.flag === 2 ? m.to + (w ? 8 : -8) : m.to);
    x(m.promo || m.p, m.to);
    if (m.flag === 3) { if (w) { x('R', 63); x('R', 61); } else { x('r', 7); x('r', 5); } }
    else if (m.flag === 4) { if (w) { x('R', 56); x('R', 59); } else { x('r', 0); x('r', 3); } }
    const nc = pos.castle & castleMask[m.from] & castleMask[m.to];
    if (nc !== pos.castle) { h1 ^= ZC[pos.castle * 2] ^ ZC[nc * 2]; h2 ^= ZC[pos.castle * 2 + 1] ^ ZC[nc * 2 + 1]; }
    if (pos.ep >= 0) { h1 ^= ZE[(pos.ep & 7) * 2]; h2 ^= ZE[(pos.ep & 7) * 2 + 1]; }
    if (m.flag === 1) { const e = ((m.from + m.to) >> 1) & 7; h1 ^= ZE[e * 2]; h2 ^= ZE[e * 2 + 1]; }
    h1 ^= ZS1; h2 ^= ZS2;
    return [h1, h2];
  }
  function hashNull(pos, h) { let h1 = h[0] ^ ZS1, h2 = h[1] ^ ZS2; if (pos.ep >= 0) { h1 ^= ZE[(pos.ep & 7) * 2]; h2 ^= ZE[(pos.ep & 7) * 2 + 1]; } return [h1, h2]; }

  // ---------- transposition table ----------
  const TT_BITS = 20, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;
  const ttKey = new Int32Array(TT_SIZE), ttScore = new Int32Array(TT_SIZE), ttMove = new Int32Array(TT_SIZE), ttDepth = new Int8Array(TT_SIZE), ttFlag = new Uint8Array(TT_SIZE);
  const EXACT = 1, LOWER = 2, UPPER = 3;
  const enc = m => m.from | (m.to << 6) | ((m.promo ? 'qrbn'.indexOf(m.promo.toLowerCase()) + 1 : 0) << 12);
  const same = (m, code) => code && enc(m) === code;

  // ---------- search ----------
  const MATE = 100000, INF = 1e9;
  const mvv = m => (m.cap ? VAL[typeOf(m.cap)] * 10 - VAL[typeOf(m.p)] / 10 + 10000 : 0) + (m.promo ? (m.promo.toLowerCase() === 'q' ? 9000 : 0) : 0);
  const hasPieces = (pos, c) => { for (const p of pos.b) if (p && (p < 'a') === (c === 'w') && 'nbrqNBRQ'.includes(p)) return true; return false; };
  function makeSearcher(pos, deadline, histKeys) {
    const S = { nodes: 0, stop: false, allowStop: false, seldepth: 0 };
    const killers = [], hist = new Int32Array(64 * 64);
    const stackH = [], path = []; // hashes along the current line
    let H = hashOf(pos);
    const sgn = () => (pos.turn === 'w' ? 1 : -1);
    const tick = () => { if ((++S.nodes & 2047) === 0 && S.allowStop && Date.now() > deadline) S.stop = true; };
    const vterm = ply => { const vw = variantWinner(pos); if (!vw) return null; return vw === pos.turn ? MATE - ply : -MATE + ply; };
    const keyStr = h => h[0] + ':' + h[1];
    function isRep(ply) {
      // same position earlier on the search path (only positions with same side to move), or in the game history
      for (let i = path.length - 2; i >= 0 && i >= path.length - pos.half - 1; i -= 2) if (path[i][0] === H[0] && path[i][1] === H[1]) return true;
      return ply > 0 && histKeys && histKeys.has(keyStr(H));
    }
    function doMove(m) { stackH.push(H); path.push(H); H = hashAfter(pos, m, H); return make(pos, m); }
    function undoMove(m, u) { unmake(pos, m, u); H = stackH.pop(); path.pop(); }
    function qs(alpha, beta, ply) {
      tick(); if (S.stop) return 0;
      if (pos.variant !== 'standard') { const v = vterm(ply); if (v !== null) return v; }
      const stand = evaluate(pos) * sgn();
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      const ms = genMoves(pos, true); ms.sort((a, b) => mvv(b) - mvv(a));
      const me = pos.turn, opp = me === 'w' ? 'b' : 'w';
      for (const m of ms) {
        if (!m.promo && stand + VAL[typeOf(m.cap)] + 200 < alpha) continue; // delta pruning
        const u = doMove(m);
        if (attacked(pos, pos.kings[me], opp)) { undoMove(m, u); continue; }
        const s = -qs(-beta, -alpha, ply + 1);
        undoMove(m, u);
        if (S.stop) return 0;
        if (s >= beta) return s;
        if (s > alpha) alpha = s;
      }
      return alpha;
    }
    function nega(depth, alpha, beta, ply, allowNull) {
      if (ply > 0) {
        if (pos.variant !== 'standard') { const v = vterm(ply); if (v !== null) return v; }
        if (pos.half >= 100 || isRep(ply)) return 0;
        // mate distance pruning
        alpha = Math.max(alpha, -MATE + ply); beta = Math.min(beta, MATE - ply - 1); if (alpha >= beta) return alpha;
      }
      const me = pos.turn, opp = me === 'w' ? 'b' : 'w';
      const check = attacked(pos, pos.kings[me], opp);
      if (check && ply < 60) depth++;
      if (depth <= 0) return qs(alpha, beta, ply);
      tick(); if (S.stop) return 0;
      const pv = beta - alpha > 1;
      const idx = H[0] & TT_MASK;
      let ttm = 0;
      if (ttKey[idx] === H[1] && ttFlag[idx]) {
        ttm = ttMove[idx];
        if (ply > 0 && ttDepth[idx] >= depth && !pv) {
          let s = ttScore[idx]; if (s > MATE - 500) s -= ply; else if (s < -MATE + 500) s += ply;
          const f = ttFlag[idx];
          if (f === EXACT || (f === LOWER && s >= beta) || (f === UPPER && s <= alpha)) return s;
        }
      }
      let staticEval = null;
      if (!check && !pv && ply > 0) {
        staticEval = evaluate(pos) * sgn();
        // reverse futility pruning
        if (depth <= 3 && staticEval - 110 * depth >= beta && Math.abs(beta) < MATE - 500) return staticEval;
        // null move pruning
        if (allowNull && depth >= 3 && staticEval >= beta && hasPieces(pos, me)) {
          const R = depth > 6 ? 3 : 2;
          const saveEp = pos.ep; stackH.push(H); path.push(H); H = hashNull(pos, H); pos.ep = -1; pos.turn = opp;
          const s = -nega(depth - 1 - R, -beta, -beta + 1, ply + 1, false);
          pos.turn = me; pos.ep = saveEp; H = stackH.pop(); path.pop();
          if (S.stop) return 0;
          if (s >= beta && Math.abs(s) < MATE - 500) return beta;
        }
      }
      const ms = genMoves(pos);
      const k = killers[ply] || [];
      const score = m => same(m, ttm) ? 2e6 : m.cap || m.promo ? 1e6 + mvv(m) : (k[0] && k[0].from === m.from && k[0].to === m.to ? 9e5 : k[1] && k[1].from === m.from && k[1].to === m.to ? 8e5 : hist[m.from * 64 + m.to]);
      for (const m of ms) m._s = score(m);
      ms.sort((a, b) => b._s - a._s);
      let legal = 0, best = -INF, bestM = null, flag = UPPER;
      const a0 = alpha;
      for (const m of ms) {
        const u = doMove(m);
        if (attacked(pos, pos.kings[me], opp)) { undoMove(m, u); continue; }
        legal++;
        const quiet = !m.cap && !m.promo;
        const givesCheck = attacked(pos, pos.kings[opp], me);
        // futility: skip hopeless quiet moves near the leaves
        if (quiet && !check && !givesCheck && !pv && depth <= 2 && legal > 1 && staticEval !== null && staticEval + 150 * depth <= alpha) { undoMove(m, u); continue; }
        let s;
        if (legal === 1) s = -nega(depth - 1, -beta, -alpha, ply + 1, true);
        else {
          let r = 0;
          if (depth >= 3 && quiet && !check && !givesCheck && legal > 3) { r = 1 + (legal > 8 ? 1 : 0) + (depth > 7 ? 1 : 0); if (pv) r = Math.max(0, r - 1); }
          s = -nega(depth - 1 - r, -alpha - 1, -alpha, ply + 1, true);
          if (s > alpha && r > 0) s = -nega(depth - 1, -alpha - 1, -alpha, ply + 1, true);
          if (s > alpha && s < beta) s = -nega(depth - 1, -beta, -alpha, ply + 1, true);
        }
        undoMove(m, u);
        if (S.stop) return 0;
        if (s > best) { best = s; bestM = m; }
        if (s > alpha) { alpha = s; flag = EXACT; }
        if (alpha >= beta) {
          flag = LOWER;
          if (quiet) { if (!killers[ply]) killers[ply] = []; if (!(killers[ply][0] && killers[ply][0].from === m.from && killers[ply][0].to === m.to)) { killers[ply][1] = killers[ply][0]; killers[ply][0] = m; } hist[m.from * 64 + m.to] += depth * depth; if (hist[m.from * 64 + m.to] > 7e5) for (let i = 0; i < hist.length; i++) hist[i] >>= 1; }
          break;
        }
      }
      if (!legal) return check ? -MATE + ply : 0;
      if (best === -INF) return alpha; // everything pruned
      let st = best; if (st > MATE - 500) st += ply; else if (st < -MATE + 500) st -= ply;
      if (ttDepth[idx] <= depth || ttKey[idx] !== H[1]) { ttKey[idx] = H[1]; ttScore[idx] = st; ttMove[idx] = bestM ? enc(bestM) : 0; ttDepth[idx] = depth; ttFlag[idx] = flag === EXACT && best <= a0 ? UPPER : flag; }
      return best;
    }
    S.qs = qs; S.nega = nega;
    S.root = { doMove, undoMove, hash: () => H };
    return S;
  }
  function histSet(list) {
    if (!list || !list.length) return null;
    const set = new Set();
    for (const k of list) { try { const p = parseFEN(k + ' 0 1'); const h = hashOf(p); set.add(h[0] + ':' + h[1]); } catch (e) { } }
    return set;
  }

  // Best move search. Returns { move, score (white-perspective), depth, nodes, mate }
  function antiSearch(rootPos, opts) {
    const pos = clone(rootPos); pos.variant = 'anti';
    const deadline = Date.now() + (opts.time || 800), side = pos.turn;
    let nodes = 0, stop = false;
    const ev = () => { let w = 0, b = 0; for (const p of pos.b) if (p) { if (p < 'a') w += VAL[typeOf(p)] ? 1 + VAL[typeOf(p)] / 900 : 1; else b += VAL[typeOf(p)] ? 1 + VAL[typeOf(p)] / 900 : 1; } const s = Math.round((b - w) * 100); return pos.turn === 'w' ? s : -s; };
    function nega(d, a, beta, ply) {
      if ((++nodes & 1023) === 0 && Date.now() > deadline) stop = true; if (stop) return 0;
      const ms = legalMoves(pos);
      if (!ms.length) return MATE - ply;
      if (d <= 0) return ev();
      let best = -INF;
      for (const m of ms) { const u = make(pos, m); const sc = -nega(d - 1, -beta, -a, ply + 1); unmake(pos, m, u); if (stop) return 0; if (sc > best) best = sc; if (sc > a) a = sc; if (a >= beta) break; }
      return best;
    }
    const root = legalMoves(pos); if (!root.length) return null;
    if (opts.blunder && Math.random() < opts.blunder) return { move: uci(root[Math.random() * root.length | 0]), score: 0, depth: 0 };
    let best = root[0], bestScore = 0, reached = 0;
    for (let d = 1; d <= Math.min(opts.depth || 6, 8); d++) {
      let it = null, itS = -INF;
      for (const m of root) { const u = make(pos, m); const sc = -nega(d - 1, -INF, INF, 1) + (opts.noise ? Math.random() * opts.noise : 0); unmake(pos, m, u); if (stop) break; if (sc > itS) { itS = sc; it = m; } }
      if (stop) break; best = it; bestScore = itS; reached = d; if (Date.now() > deadline) break;
    }
    return { move: uci(best), score: Math.round(bestScore) * (side === 'w' ? 1 : -1), depth: reached, nodes, mate: 0 };
  }
  function search(rootPos, opts) {
    opts = opts || {};
    if ((opts.variant || rootPos.variant) === 'anti') return antiSearch(rootPos, opts);
    const pos = clone(rootPos);
    if (opts.variant) pos.variant = opts.variant;
    if (opts.checks) pos.checks = { w: opts.checks.w || 0, b: opts.checks.b || 0 };
    const side = pos.turn;
    const deadline = Date.now() + (opts.time || 1000);
    const maxDepth = opts.depth || 3, noise = opts.noise || 0;
    const legalRoot = legalMoves(pos);
    if (!legalRoot.length) return null;
    if (opts.blunder && Math.random() < opts.blunder) {
      const m = legalRoot[Math.random() * legalRoot.length | 0]; return { move: uci(m), score: 0, depth: 0 };
    }
    const hk = histSet(opts.history);
    const S = makeSearcher(pos, deadline, hk);
    const R = S.root;
    let order = legalRoot.slice().sort((a, b) => mvv(b) - mvv(a));
    let best = order[0], bestScore = 0, reached = 0;
    for (let d = 1; d <= maxDepth; d++) {
      S.allowStop = d > 1;
      const scored = [];
      let alpha = -INF, iterBest = null, iterScore = -INF;
      for (let i = 0; i < order.length; i++) {
        const m = order[i];
        const u = R.doMove(m);
        let s;
        const key = R.hash();
        if (hk && hk.has(key[0] + ':' + key[1])) s = 0;
        else if (noise) s = -S.nega(d - 1, -INF, INF, 1, true);
        else if (i === 0) s = -S.nega(d - 1, -INF, INF, 1, true);
        else { s = -S.nega(d - 1, -alpha - 1, -alpha, 1, true); if (s > alpha && !S.stop) s = -S.nega(d - 1, -INF, -alpha, 1, true); }
        R.undoMove(m, u);
        if (S.stop) break;
        const adj = s + (noise ? Math.random() * noise : 0);
        scored.push({ m, s: adj, raw: s });
        if (adj > iterScore) { iterScore = adj; iterBest = m; }
        if (s > alpha) alpha = s;
      }
      if (S.stop) { if (iterBest && scored.length && iterBest === scored.reduce((a, b) => b.s > a.s ? b : a).m && iterScore > bestScore - 30) best = iterBest; break; }
      best = iterBest; bestScore = iterScore; reached = d;
      scored.sort((a, b) => b.s - a.s);
      order = scored.map(x => x.m).concat(order.filter(m => !scored.some(x => x.m === m)));
      if (Math.abs(bestScore) > MATE - 200) break;
      if (Date.now() > deadline) break;
      // don't start an iteration we likely can't finish
      if (d >= 4 && Date.now() > deadline - (opts.time || 1000) * 0.45) break;
    }
    const sc = Math.round(bestScore);
    return { move: uci(best), score: sc * (side === 'w' ? 1 : -1), depth: reached, nodes: S.nodes, mate: Math.abs(sc) > MATE - 200 ? Math.ceil((MATE - Math.abs(sc)) / 2) * Math.sign(sc) * (side === 'w' ? 1 : -1) : 0 };
  }

  // Exact score of every legal move (side-to-move perspective), sorted best first.
  function rootScores(rootPos, depth, opts) {
    opts = opts || {};
    const pos = clone(rootPos);
    if (opts.variant) pos.variant = opts.variant;
    if (opts.checks) pos.checks = { w: opts.checks.w || 0, b: opts.checks.b || 0 };
    const S = makeSearcher(pos, Date.now() + 1e9, null);
    const out = [];
    for (const m of legalMoves(pos)) {
      const u = S.root.doMove(m);
      const s = -S.nega((depth || 2) - 1, -INF, INF, 1, true);
      S.root.undoMove(m, u);
      out.push({ move: uci(m), score: s });
    }
    out.sort((a, b) => b.score - a.score);
    return out;
  }
  // Principal line by repeated searches (cheap, used for analysis display)
  function line(rootPos, n, opts) {
    let p = clone(rootPos); const out = [];
    for (let i = 0; i < n; i++) {
      const r = search(p, Object.assign({}, opts, { variant: p.variant, checks: p.checks }));
      if (!r || !r.move) break;
      const m = fromUci(p, r.move); out.push(san(p, m)); make(p, m);
      if (status(p) !== 'ongoing') break;
    }
    return out;
  }
  const winPct = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);
  function analyzeGame(startFen, moves, opts) {
    opts = opts || {};
    const depth = opts.depth || 2;
    let p = parseFEN(startFen, opts.variant);
    const plies = [], acc = { w: [], b: [] };
    for (const u of moves) {
      const side = p.turn;
      const sc = rootScores(p, depth, {});
      const best = sc[0];
      const played = sc.find(x => x.move === u) || best;
      const wb = winPct(best.score), wp = winPct(played.score);
      const loss = Math.max(0, wb - wp);
      const a = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
      acc[side].push(a);
      const bm = fromUci(p, best.move);
      let cls = 'gut';
      if (u === best.move || loss < 1) cls = 'bester'; else if (loss < 4) cls = 'exzellent'; else if (loss < 9) cls = 'gut'; else if (loss < 16) cls = 'ungenau'; else if (loss < 28) cls = 'fehler'; else cls = 'patzer';
      const m = fromUci(p, u);
      plies.push({ played: u, best: best.move, bestSan: san(p, bm), cls, loss: Math.round(loss), evalAfter: played.score * (side === 'w' ? 1 : -1) });
      make(p, m);
    }
    const avg = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null;
    return { plies, accuracy: { w: avg(acc.w), b: avg(acc.b) } };
  }

  function perft(pos, d) {
    if (d === 0) return 1;
    let n = 0;
    for (const m of legalMoves(pos)) { const u = make(pos, m); n += perft(pos, d - 1); unmake(pos, m, u); }
    return n;
  }

  function fromSan(pos, str) { const c = x => x.replace(/[+#!?]/g, ''); const t = c(str); return legalMoves(pos).find(m => c(san(pos, m)) === t) || null; }
  // convenience: returns a new position after applying move
  function play(pos, m) { const p = clone(pos); make(p, m); return p; }

  root.Engine = { hashOf, hashAfter, fromSan, rootScores, line, analyzeGame, winPct, variantWinner, MATE, START, parseFEN, toFEN, clone, legalMoves, make, unmake, play, uci, fromUci, san, status, inCheck, attacked, evaluate, search, perft, sqName, sqIdx, colorOf, typeOf, pieceMaterial, VAL };
})(typeof self !== 'undefined' ? self : globalThis);
