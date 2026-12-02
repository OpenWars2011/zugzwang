/* Zugzwang – Stockfish (GPLv3, loaded from jsDelivr) via UCI in a Web Worker.
   Falls back to the built-in engine when it cannot be loaded. */
(function (Z) {
'use strict';
const E = Z.E;
const SF_URL = 'https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js';
const SF = { name: 'Stockfish', state: 'idle', workers: {} };
Z.SF = SF;

// one worker per lane so a bot move never waits behind a long review
function boot(lane) {
  if (SF.workers[lane]) return SF.workers[lane].ready;
  const W = { listener: null, queue: Promise.resolve() };
  SF.workers[lane] = W;
  W.ready = new Promise(res => {
    let done = false;
    const finish = v => { if (!done) { done = true; res(v); if (!v) SF.state = 'failed'; } };
    try {
      const w = new Worker(URL.createObjectURL(new Blob([`importScripts('${SF_URL}');`], { type: 'text/javascript' })));
      W.w = w;
      w.onerror = () => finish(null);
      w.onmessage = e => {
        const line = typeof e.data === 'string' ? e.data : '';
        if (line.startsWith('id name ')) SF.name = line.slice(8).replace(' Multi-Variant', '');
        if (line === 'uciok') { w.postMessage('setoption name Hash value 32'); w.postMessage('isready'); }
        else if (line === 'readyok' && !done) { SF.state = 'ready'; finish(W); }
        else if (W.listener) W.listener(line);
      };
      w.postMessage('uci');
      setTimeout(() => finish(null), 20000);
    } catch (e) { finish(null); }
  });
  return W.ready;
}
Z.sfAvailable = () => SF.state !== 'failed';
Z.sfWarm = () => boot('play');

/* Analyse a position. Returns { best, lines:[{move, score, mate, pv}] } with scores from the side to move, or null. */
Z.sf = async (fen, o = {}) => {
  if (SF.state === 'failed') return null;
  const W = await boot(o.lane || 'play'); if (!W) return null;
  const job = W.queue.then(() => new Promise(res => {
    const lines = {}; let finished = false;
    const timer = setTimeout(() => { if (!finished) { finished = true; W.listener = null; res(null); } }, (o.movetime || 1000) + 15000);
    W.listener = line => {
      if (line.startsWith('info') && line.includes(' pv ')) {
        const g = k => { const m = line.match(new RegExp(' ' + k + ' (\\S+)')); return m ? m[1] : null; };
        const mpv = +(g('multipv') || 1);
        const cp = line.match(/ score cp (-?\d+)/), mt = line.match(/ score mate (-?\d+)/);
        if (line.includes('lowerbound') || line.includes('upperbound')) return;
        const pv = line.split(' pv ')[1].trim().split(' ');
        lines[mpv] = { move: pv[0], pv, depth: +(g('depth') || 0), mate: mt ? +mt[1] : 0, score: mt ? (+mt[1] > 0 ? E.MATE - (+mt[1]) * 2 : -E.MATE - (+mt[1]) * 2) : (cp ? +cp[1] : 0) };
      } else if (line.startsWith('bestmove')) {
        if (finished) return; finished = true; clearTimeout(timer); W.listener = null;
        const best = line.split(' ')[1];
        const list = Object.keys(lines).sort((a, b) => a - b).map(k => lines[k]);
        res(best && best !== '(none)' ? { best, lines: list.length ? list : [{ move: best, score: 0, mate: 0, pv: [best] }], depth: list.length ? list[0].depth : 0 } : { best: null, lines: [] });
      }
    };
    W.w.postMessage('setoption name MultiPV value ' + (o.multipv || 1));
    W.w.postMessage('setoption name Skill Level value ' + (o.skill ?? 20));
    W.w.postMessage('position fen ' + fen + (o.moves && o.moves.length ? ' moves ' + o.moves.join(' ') : ''));
    W.w.postMessage(o.depth ? 'go depth ' + o.depth : 'go movetime ' + (o.movetime || 1000));
  }));
  W.queue = job.catch(() => null);
  return job;
};
Z.sfStop = lane => { const W = SF.workers[lane || 'analysis']; if (W && W.w) W.w.postMessage('stop'); };

/* Review helper: evaluate every position of a game (N+1 positions). */
Z.sfScan = async (fens, movetime, onProgress, isCancelled) => {
  const out = [];
  for (let i = 0; i < fens.length; i++) {
    if (isCancelled && isCancelled()) return null;
    onProgress && onProgress(i, fens.length);
    const p = E.parseFEN(fens[i]);
    const st = E.status(p);
    if (st !== 'ongoing') { out.push({ terminal: st, lines: [] }); continue; }
    const r = await Z.sf(fens[i], { movetime, multipv: 3, lane: 'analysis' });
    if (!r) return null;
    out.push(r);
  }
  return out;
};

// start loading in the background so the first use is quick
setTimeout(() => { boot('play'); }, 1500);
})(window.Z = window.Z || {});
