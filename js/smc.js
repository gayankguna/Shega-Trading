/* Smart Money Concepts — swings, BOS / CHoCH, order blocks, fair value gaps,
   equal highs/lows, liquidity sweeps and premium/discount range.
   This is a way of reading price structure, not a prediction. */
'use strict';

const SMC = (() => {
  function compute(b, L, atrArr) {
    const N = b.length;
    const res = { swings: [], structure: [], obs: [], fvgs: [], eqs: [], sweeps: [], trend: 0, range: null };
    if (N < 2 * L + 3) return res;

    const isPH = i => {
      for (let j = i - L; j <= i + L; j++) {
        if (j === i) continue;
        if (j < i ? b[j].h >= b[i].h : b[j].h > b[i].h) return false;
      }
      return true;
    };
    const isPL = i => {
      for (let j = i - L; j <= i + L; j++) {
        if (j === i) continue;
        if (j < i ? b[j].l <= b[i].l : b[j].l < b[i].l) return false;
      }
      return true;
    };
    const tol = i => {
      const a = atrArr && isFinite(atrArr[i]) ? atrArr[i] : b[i].c * 0.0005;
      return a * 0.1;
    };

    let lastSH = null, lastSL = null, prevH = null, prevL = null, trend = 0;
    const activeOB = [], activeFVG = [];

    for (let j = 0; j < N; j++) {
      const bar = b[j];

      // 1) confirm the pivot that is now L bars old
      const p = j - L;
      if (p >= L) {
        if (isPH(p)) {
          const s = { i: p, price: b[p].h, type: 'H', label: prevH ? (b[p].h > prevH.price ? 'HH' : 'LH') : 'H' };
          res.swings.push(s);
          if (prevH && Math.abs(prevH.price - s.price) <= tol(p)) res.eqs.push({ i0: prevH.i, i1: p, price: (prevH.price + s.price) / 2, type: 'EQH' });
          prevH = s; lastSH = { ...s, broken: false, swept: false };
        }
        if (isPL(p)) {
          const s = { i: p, price: b[p].l, type: 'L', label: prevL ? (b[p].l > prevL.price ? 'HL' : 'LL') : 'L' };
          res.swings.push(s);
          if (prevL && Math.abs(prevL.price - s.price) <= tol(p)) res.eqs.push({ i0: prevL.i, i1: p, price: (prevL.price + s.price) / 2, type: 'EQL' });
          prevL = s; lastSL = { ...s, broken: false, swept: false };
        }
      }

      // 2) mitigation of existing order blocks / fair value gaps
      for (let k = activeOB.length - 1; k >= 0; k--) {
        const ob = activeOB[k];
        if (j <= ob.created) continue;
        if ((ob.dir === 1 && bar.l <= ob.top) || (ob.dir === -1 && bar.h >= ob.bot)) { ob.end = j; ob.mitigated = true; activeOB.splice(k, 1); }
      }
      for (let k = activeFVG.length - 1; k >= 0; k--) {
        const g = activeFVG[k];
        if (j <= g.i + 1) continue;
        if ((g.dir === 1 && bar.l <= g.bot) || (g.dir === -1 && bar.h >= g.top)) { g.end = j; g.filled = true; activeFVG.splice(k, 1); }
      }

      // 3) liquidity sweeps: wick through a swing, close back inside
      if (lastSH && !lastSH.broken && !lastSH.swept && j > lastSH.i + L && bar.h > lastSH.price && bar.c < lastSH.price) {
        res.sweeps.push({ i: j, price: lastSH.price, dir: -1, from: lastSH.i }); lastSH.swept = true;
      }
      if (lastSL && !lastSL.broken && !lastSL.swept && j > lastSL.i + L && bar.l < lastSL.price && bar.c > lastSL.price) {
        res.sweeps.push({ i: j, price: lastSL.price, dir: 1, from: lastSL.i }); lastSL.swept = true;
      }

      // 4) structure breaks (close beyond the last swing)
      if (lastSH && !lastSH.broken && j > lastSH.i && bar.c > lastSH.price) {
        res.structure.push({ i0: lastSH.i, i1: j, price: lastSH.price, type: trend === -1 ? 'CHoCH' : 'BOS', dir: 1 });
        trend = 1; lastSH.broken = true;
        let k = lastSH.i;
        for (let m = lastSH.i; m < j; m++) if (b[m].l < b[k].l) k = m;
        const ob = { i: k, top: b[k].h, bot: b[k].l, dir: 1, created: j, end: null, mitigated: false };
        res.obs.push(ob); activeOB.push(ob);
      }
      if (lastSL && !lastSL.broken && j > lastSL.i && bar.c < lastSL.price) {
        res.structure.push({ i0: lastSL.i, i1: j, price: lastSL.price, type: trend === 1 ? 'CHoCH' : 'BOS', dir: -1 });
        trend = -1; lastSL.broken = true;
        let k = lastSL.i;
        for (let m = lastSL.i; m < j; m++) if (b[m].h > b[k].h) k = m;
        const ob = { i: k, top: b[k].h, bot: b[k].l, dir: -1, created: j, end: null, mitigated: false };
        res.obs.push(ob); activeOB.push(ob);
      }

      // 5) fair value gaps (3-candle imbalance)
      if (j >= 2) {
        const a = atrArr && isFinite(atrArr[j]) ? atrArr[j] : 0;
        const minGap = a * 0.15;
        if (bar.l > b[j - 2].h && bar.l - b[j - 2].h > minGap) {
          const g = { i: j - 1, top: bar.l, bot: b[j - 2].h, dir: 1, end: null, filled: false };
          res.fvgs.push(g); activeFVG.push(g);
        } else if (bar.h < b[j - 2].l && b[j - 2].l - bar.h > minGap) {
          const g = { i: j - 1, top: b[j - 2].l, bot: bar.h, dir: -1, end: null, filled: false };
          res.fvgs.push(g); activeFVG.push(g);
        }
      }
    }

    res.trend = trend;
    res.lastEvent = res.structure[res.structure.length - 1] || null;

    // Premium / discount range from the latest swing high & low (extended if price went beyond)
    if (prevH && prevL) {
      const start = Math.min(prevH.i, prevL.i);
      let hi = -Infinity, lo = Infinity;
      for (let i = start; i < N; i++) { if (b[i].h > hi) hi = b[i].h; if (b[i].l < lo) lo = b[i].l; }
      res.range = { start, hi, lo, eq: (hi + lo) / 2 };
    }
    return res;
  }

  return { compute };
})();
