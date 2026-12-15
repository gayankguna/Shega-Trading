/* Technical indicators — pure functions over arrays of bars {t,o,h,l,c,v,buy,sell}.
   Every function returns arrays the same length as the input (NaN where not yet defined). */
'use strict';

const TA = (() => {
  const nanArr = n => new Array(n).fill(NaN);
  const ok = v => typeof v === 'number' && isFinite(v);

  function sma(src, n) {
    const out = nanArr(src.length); const q = []; let sum = 0;
    for (let i = 0; i < src.length; i++) {
      const v = src[i]; if (!ok(v)) continue;
      q.push(v); sum += v;
      if (q.length > n) sum -= q.shift();
      if (q.length === n) out[i] = sum / n;
    }
    return out;
  }

  function emaK(src, n, k) {
    const out = nanArr(src.length); let prev = NaN, c = 0, sum = 0;
    for (let i = 0; i < src.length; i++) {
      const v = src[i]; if (!ok(v)) continue;
      if (c < n) { sum += v; c++; if (c === n) { prev = sum / n; out[i] = prev; } continue; }
      prev = v * k + prev * (1 - k); out[i] = prev;
    }
    return out;
  }
  const ema = (src, n) => emaK(src, n, 2 / (n + 1));
  const rma = (src, n) => emaK(src, n, 1 / n);

  function wma(src, n) {
    const out = nanArr(src.length); const d = n * (n + 1) / 2;
    for (let i = n - 1; i < src.length; i++) {
      let s = 0, good = true;
      for (let j = 0; j < n; j++) { const v = src[i - j]; if (!ok(v)) { good = false; break; } s += v * (n - j); }
      if (good) out[i] = s / d;
    }
    return out;
  }

  function stdev(src, n) {
    const m = sma(src, n), out = nanArr(src.length);
    for (let i = n - 1; i < src.length; i++) {
      if (!ok(m[i])) continue; let s = 0;
      for (let j = i - n + 1; j <= i; j++) s += (src[j] - m[i]) ** 2;
      out[i] = Math.sqrt(s / n);
    }
    return out;
  }

  function highest(arr, n) {
    const out = nanArr(arr.length);
    for (let i = n - 1; i < arr.length; i++) { let m = -Infinity; for (let j = i - n + 1; j <= i; j++) if (arr[j] > m) m = arr[j]; out[i] = m; }
    return out;
  }
  function lowest(arr, n) {
    const out = nanArr(arr.length);
    for (let i = n - 1; i < arr.length; i++) { let m = Infinity; for (let j = i - n + 1; j <= i; j++) if (arr[j] < m) m = arr[j]; out[i] = m; }
    return out;
  }

  const closes = b => b.map(x => x.c);
  const highs = b => b.map(x => x.h);
  const lows = b => b.map(x => x.l);

  function trueRange(b) {
    return b.map((x, i) => i === 0 ? x.h - x.l : Math.max(x.h - x.l, Math.abs(x.h - b[i - 1].c), Math.abs(x.l - b[i - 1].c)));
  }
  const atr = (b, n) => rma(trueRange(b), n);

  function bollinger(b, n, mult) {
    const c = closes(b), mid = sma(c, n), sd = stdev(c, n);
    return { mid, up: mid.map((m, i) => m + mult * sd[i]), lo: mid.map((m, i) => m - mult * sd[i]) };
  }

  function keltner(b, n, mult) {
    const mid = ema(closes(b), n), a = atr(b, n);
    return { mid, up: mid.map((m, i) => m + mult * a[i]), lo: mid.map((m, i) => m - mult * a[i]) };
  }

  function donchian(b, n) {
    const up = highest(highs(b), n), lo = lowest(lows(b), n);
    return { up, lo, mid: up.map((u, i) => (u + lo[i]) / 2) };
  }

  // Session VWAP (resets each UTC day) with ±1σ bands
  function vwap(b) {
    const out = nanArr(b.length), up = nanArr(b.length), lo = nanArr(b.length);
    let day = null, pv = 0, vv = 0, pv2 = 0;
    for (let i = 0; i < b.length; i++) {
      const d = Math.floor(b[i].t / 864e5);
      if (d !== day) { day = d; pv = 0; vv = 0; pv2 = 0; }
      const tp = (b[i].h + b[i].l + b[i].c) / 3, v = b[i].v || 0;
      pv += tp * v; vv += v; pv2 += tp * tp * v;
      if (vv > 0) {
        const m = pv / vv; out[i] = m;
        const sd = Math.sqrt(Math.max(0, pv2 / vv - m * m)); up[i] = m + sd; lo[i] = m - sd;
      } else out[i] = tp;
    }
    return { vwap: out, up, lo };
  }

  function rsi(b, n) {
    const c = closes(b), out = nanArr(c.length); let ag = 0, al = 0;
    for (let i = 1; i < c.length; i++) {
      const d = c[i] - c[i - 1], g = Math.max(d, 0), l = Math.max(-d, 0);
      if (i <= n) { ag += g; al += l; if (i === n) { ag /= n; al /= n; out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al); } }
      else { ag = (ag * (n - 1) + g) / n; al = (al * (n - 1) + l) / n; out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al); }
    }
    return out;
  }

  function macd(b, fast, slow, sig) {
    const c = closes(b), f = ema(c, fast), s = ema(c, slow);
    const line = f.map((v, i) => v - s[i]);
    const signal = ema(line, sig);
    return { macd: line, signal, hist: line.map((v, i) => v - signal[i]) };
  }

  function stoch(b, kLen, dLen, smooth) {
    const hh = highest(highs(b), kLen), ll = lowest(lows(b), kLen);
    const raw = b.map((x, i) => hh[i] === ll[i] ? 50 : 100 * (x.c - ll[i]) / (hh[i] - ll[i]));
    const k = sma(raw, smooth), d = sma(k, dLen);
    return { k, d };
  }

  function adx(b, n) {
    const N = b.length, pdm = new Array(N).fill(0), mdm = new Array(N).fill(0);
    for (let i = 1; i < N; i++) {
      const up = b[i].h - b[i - 1].h, dn = b[i - 1].l - b[i].l;
      pdm[i] = up > dn && up > 0 ? up : 0; mdm[i] = dn > up && dn > 0 ? dn : 0;
    }
    const a = atr(b, n), sp = rma(pdm, n), sm = rma(mdm, n);
    const pdi = sp.map((v, i) => 100 * v / a[i]), mdi = sm.map((v, i) => 100 * v / a[i]);
    const dx = pdi.map((p, i) => { const s = p + mdi[i]; return s === 0 ? 0 : 100 * Math.abs(p - mdi[i]) / s; });
    return { adx: rma(dx, n), pdi, mdi };
  }

  function cci(b, n) {
    const tp = b.map(x => (x.h + x.l + x.c) / 3), m = sma(tp, n), out = nanArr(b.length);
    for (let i = n - 1; i < b.length; i++) {
      let md = 0; for (let j = i - n + 1; j <= i; j++) md += Math.abs(tp[j] - m[i]); md /= n;
      out[i] = md === 0 ? 0 : (tp[i] - m[i]) / (0.015 * md);
    }
    return out;
  }

  function obv(b) {
    const out = nanArr(b.length); let s = 0;
    for (let i = 0; i < b.length; i++) {
      if (i > 0) s += b[i].c > b[i - 1].c ? b[i].v : b[i].c < b[i - 1].c ? -b[i].v : 0;
      out[i] = s;
    }
    return out;
  }

  function mfi(b, n) {
    const tp = b.map(x => (x.h + x.l + x.c) / 3), out = nanArr(b.length);
    for (let i = n; i < b.length; i++) {
      let pos = 0, neg = 0;
      for (let j = i - n + 1; j <= i; j++) { const f = tp[j] * b[j].v; if (tp[j] > tp[j - 1]) pos += f; else if (tp[j] < tp[j - 1]) neg += f; }
      out[i] = neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
    }
    return out;
  }

  function willr(b, n) {
    const hh = highest(highs(b), n), ll = lowest(lows(b), n);
    return b.map((x, i) => hh[i] === ll[i] ? -50 : -100 * (hh[i] - x.c) / (hh[i] - ll[i]));
  }

  // Ichimoku. Span arrays are displaced forward, so they are longer than the bars (cloud projects into the future).
  function ichimoku(b, tL, kL, sL) {
    const H = highs(b), L = lows(b);
    const mid = n => { const hh = highest(H, n), ll = lowest(L, n); return hh.map((h, i) => (h + ll[i]) / 2); };
    const tenkan = mid(tL), kijun = mid(kL), spanBraw = mid(sL);
    const N = b.length, spanA = nanArr(N + kL), spanB = nanArr(N + kL);
    for (let i = 0; i < N; i++) { spanA[i + kL] = (tenkan[i] + kijun[i]) / 2; spanB[i + kL] = spanBraw[i]; }
    return { tenkan, kijun, spanA, spanB };
  }

  function psar(b, step, max) {
    const n = b.length, sarArr = nanArr(n), dir = nanArr(n);
    if (n < 3) return { sar: sarArr, dir };
    let up = b[1].c >= b[0].c, af = step, ep = up ? b[0].h : b[0].l, sar = up ? b[0].l : b[0].h;
    for (let i = 1; i < n; i++) {
      sar = sar + af * (ep - sar);
      if (up) {
        sar = Math.min(sar, b[i - 1].l, i > 1 ? b[i - 2].l : b[i - 1].l);
        if (b[i].l < sar) { up = false; sar = ep; ep = b[i].l; af = step; }
        else if (b[i].h > ep) { ep = b[i].h; af = Math.min(af + step, max); }
      } else {
        sar = Math.max(sar, b[i - 1].h, i > 1 ? b[i - 2].h : b[i - 1].h);
        if (b[i].h > sar) { up = true; sar = ep; ep = b[i].h; af = step; }
        else if (b[i].l < ep) { ep = b[i].l; af = Math.min(af + step, max); }
      }
      sarArr[i] = sar; dir[i] = up ? 1 : -1;
    }
    return { sar: sarArr, dir };
  }

  function supertrend(b, n, mult) {
    const a = atr(b, n), N = b.length, line = nanArr(N), dir = nanArr(N);
    let fu = NaN, fl = NaN, d = 1;
    for (let i = 0; i < N; i++) {
      if (!ok(a[i])) continue;
      const hl2 = (b[i].h + b[i].l) / 2, bu = hl2 + mult * a[i], bl = hl2 - mult * a[i];
      const pc = i > 0 ? b[i - 1].c : b[i].c;
      fu = (!ok(fu) || bu < fu || pc > fu) ? bu : fu;
      fl = (!ok(fl) || bl > fl || pc < fl) ? bl : fl;
      if (d === 1 && b[i].c < fl) d = -1; else if (d === -1 && b[i].c > fu) d = 1;
      line[i] = d === 1 ? fl : fu; dir[i] = d;
    }
    return { line, dir };
  }

  // SuperTrend from any ATR-like array (used by the adaptive version)
  function supertrendFrom(b, a, mult) {
    const N = b.length, line = nanArr(N), dir = nanArr(N);
    let fu = NaN, fl = NaN, d = 1;
    for (let i = 0; i < N; i++) {
      if (!ok(a[i])) continue;
      const hl2 = (b[i].h + b[i].l) / 2, bu = hl2 + mult * a[i], bl = hl2 - mult * a[i];
      const pc = i > 0 ? b[i - 1].c : b[i].c;
      fu = (!ok(fu) || bu < fu || pc > fu) ? bu : fu;
      fl = (!ok(fl) || bl > fl || pc < fl) ? bl : fl;
      if (d === 1 && b[i].c < fl) d = -1; else if (d === -1 && b[i].c > fu) d = 1;
      line[i] = d === 1 ? fl : fu; dir[i] = d;
    }
    return { line, dir };
  }

  /* Adaptive SuperTrend: ATR volatility is split into high / medium / low clusters with k-means
     over a training window; the SuperTrend uses the centroid of the cluster the current ATR falls in. */
  function adaptiveSupertrend(b, len, mult, train) {
    const a = atr(b, len), N = b.length, adapt = nanArr(N), cluster = nanArr(N);
    for (let i = 0; i < N; i++) {
      if (!ok(a[i]) || i < train) continue;
      const win = [];
      for (let j = i - train + 1; j <= i; j++) if (ok(a[j])) win.push(a[j]);
      if (win.length < 10) continue;
      let lo = Infinity, hi = -Infinity;
      for (const v of win) { if (v < lo) lo = v; if (v > hi) hi = v; }
      let c = [lo + (hi - lo) * 0.75, lo + (hi - lo) * 0.5, lo + (hi - lo) * 0.25]; // high, mid, low
      for (let it = 0; it < 10; it++) {
        const sum = [0, 0, 0], cnt = [0, 0, 0];
        for (const v of win) {
          const k = [0, 1, 2].reduce((best, q) => Math.abs(v - c[q]) < Math.abs(v - c[best]) ? q : best, 0);
          sum[k] += v; cnt[k]++;
        }
        const nc = c.map((x, k) => cnt[k] ? sum[k] / cnt[k] : x);
        if (nc.every((x, k) => Math.abs(x - c[k]) < 1e-12)) break;
        c = nc;
      }
      const k = [0, 1, 2].reduce((best, q) => Math.abs(a[i] - c[q]) < Math.abs(a[i] - c[best]) ? q : best, 0);
      adapt[i] = c[k]; cluster[i] = k; // 0 = high vol, 1 = medium, 2 = low
    }
    const st = supertrendFrom(b, adapt, mult);
    return { line: st.line, dir: st.dir, cluster, atr: adapt };
  }

  /* Traders Dynamic Index: RSI-based price line, signal line, market base line and volatility bands. */
  function tdi(b, rsiLen, priceLen, sigLen, bandLen) {
    const r = rsi(b, rsiLen);
    const base = sma(r, bandLen), sd = stdev(r, bandLen);
    return {
      price: sma(r, priceLen), signal: sma(r, sigLen), base,
      up: base.map((m, i) => m + 1.6185 * sd[i]), lo: base.map((m, i) => m - 1.6185 * sd[i]),
    };
  }

  /* Donchian Channel Forecast: Donchian channel plus a linear-regression projection of the
     upper / middle / lower lines `fc` bars into the future. */
  function linreg(arr, end, n) {
    let sx = 0, sy = 0, sxy = 0, sxx = 0, m = 0;
    for (let j = end - n + 1; j <= end; j++) {
      if (j < 0 || !ok(arr[j])) continue;
      const x = j; sx += x; sy += arr[j]; sxy += x * arr[j]; sxx += x * x; m++;
    }
    if (m < 3) return null;
    const slope = (m * sxy - sx * sy) / (m * sxx - sx * sx || 1);
    return { slope, at: x => (sy - slope * sx) / m + slope * x };
  }
  function donchianForecast(b, len, fc) {
    const dc = donchian(b, len), N = b.length, end = N - 1;
    const proj = { up: nanArr(N + fc), mid: nanArr(N + fc), lo: nanArr(N + fc) };
    for (const k of ['up', 'mid', 'lo']) {
      const lr = linreg(dc[k], end, len); if (!lr) continue;
      proj[k][end] = dc[k][end];
      const shift = dc[k][end] - lr.at(end); // start the projection exactly at the last value
      for (let i = end + 1; i < N + fc; i++) proj[k][i] = lr.at(i) + shift;
    }
    // keep the projected channel ordered
    for (let i = end + 1; i < N + fc; i++) {
      if (proj.up[i] < proj.lo[i]) { const t = proj.up[i]; proj.up[i] = proj.lo[i]; proj.lo[i] = t; }
    }
    return { ...dc, proj, start: end };
  }

  /* Auto Fibonacci retracement between the highest high and lowest low of the last `lookback` bars. */
  const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618];
  function autoFib(b, lookback) {
    const N = b.length; if (N < 5) return null;
    const s = Math.max(0, N - lookback);
    let hi = s, lo = s;
    for (let i = s; i < N; i++) { if (b[i].h > b[hi].h) hi = i; if (b[i].l < b[lo].l) lo = i; }
    const H = b[hi].h, L = b[lo].l, range = H - L; if (!(range > 0)) return null;
    const upMove = lo < hi; // low came first → measure the pullback down from the high
    const levels = FIB_LEVELS.map(r => ({ r, price: upMove ? H - range * r : L + range * r }));
    return { from: Math.min(hi, lo), hiIdx: hi, loIdx: lo, high: H, low: L, upMove, levels };
  }

  function delta(b) { return b.map(x => (x.buy || 0) - (x.sell || 0)); }
  function cvd(b) { let s = 0; return b.map(x => (s += (x.buy || 0) - (x.sell || 0))); }

  /* Sniper entries (this site's own rules): trade only with the trend (price and the fast EMA on the
     right side of the trend EMA), wait for a pullback (price tags the fast EMA or the short RSI dips),
     then enter when a candle breaks the previous candle's high/low with RSI turning — and, when
     order-flow data exists, with the candle's delta agreeing. Stop beyond the last 5-bar swing, target 2R. */
  function sniper(b, trendLen, fastLen, rsiLen, cool) {
    const N = b.length, c = b.map(x => x.c), out = { dir: new Array(N).fill(0), marks: [] };
    if (N < 30) return out;
    const t = ema(c, trendLen), f = ema(c, fastLen), r = rsi(b, rsiLen), a = atr(b, 14);
    const flow = b.some(x => (x.buy || 0) + (x.sell || 0) > 0);
    let last = -1e9;
    for (let i = 6; i < N; i++) {
      if (!isFinite(t[i]) || !isFinite(r[i]) || !isFinite(r[i - 1]) || !isFinite(a[i]) || i - last < cool) continue;
      const x = b[i], p = b[i - 1], d = (x.buy || 0) - (x.sell || 0);
      for (const s of [1, -1]) {
        const trend = s > 0 ? x.c > t[i] && f[i] > t[i] : x.c < t[i] && f[i] < t[i];
        if (!trend) continue;
        let pull = false;
        for (let j = i - 4; j <= i - 1; j++) {
          if (s > 0 && (b[j].l <= f[j] || r[j] < 40)) pull = true;
          if (s < 0 && (b[j].h >= f[j] || r[j] > 60)) pull = true;
        }
        const trig = s > 0 ? x.c > x.o && x.c > p.h && r[i] > r[i - 1] : x.c < x.o && x.c < p.l && r[i] < r[i - 1];
        const flowOk = !flow || (s > 0 ? d >= 0 : d <= 0);
        if (!(pull && trig && flowOk)) continue;
        let ext = s > 0 ? Infinity : -Infinity;
        for (let j = i - 5; j <= i; j++) ext = s > 0 ? Math.min(ext, b[j].l) : Math.max(ext, b[j].h);
        const sl = ext - s * 0.2 * a[i], risk = Math.abs(x.c - sl);
        out.dir[i] = s; out.marks.push({ i, dir: s, price: x.c, sl, tp: x.c + s * 2 * risk });
        last = i; break;
      }
    }
    return out;
  }

  /* Delta divergence:
     - swing divergence: price makes a higher swing high but CVD makes a lower high (bearish), or a
       lower swing low while CVD makes a higher low (bullish). Confirmed `R` bars after the swing.
     - bar divergence (absorption): a candle makes a 10-bar high but closes with negative delta
       (sellers absorbing), or a 10-bar low with positive delta (buyers absorbing). */
  function deltaDivergence(b, cvdArr, L, R) {
    const N = b.length, out = { swings: [], bars: [], dir: new Array(N).fill(0) };
    if (N < L + R + 5 || !b.some(x => (x.buy || 0) + (x.sell || 0) > 0)) return out;
    let lastHi = -1, lastLo = -1;
    for (let p = L; p < N - R; p++) {
      let isH = true, isL = true;
      for (let j = p - L; j <= p + R && (isH || isL); j++) {
        if (j === p) continue;
        if (b[j].h > b[p].h || (j < p && b[j].h === b[p].h)) isH = false;
        if (b[j].l < b[p].l || (j < p && b[j].l === b[p].l)) isL = false;
      }
      if (isH) {
        if (lastHi >= 0 && p - lastHi <= 80 && b[p].h > b[lastHi].h && cvdArr[p] < cvdArr[lastHi])
          out.swings.push({ dir: -1, i1: lastHi, i2: p, conf: p + R, p1: b[lastHi].h, p2: b[p].h, c1: cvdArr[lastHi], c2: cvdArr[p] });
        lastHi = p;
      }
      if (isL) {
        if (lastLo >= 0 && p - lastLo <= 80 && b[p].l < b[lastLo].l && cvdArr[p] > cvdArr[lastLo])
          out.swings.push({ dir: 1, i1: lastLo, i2: p, conf: p + R, p1: b[lastLo].l, p2: b[p].l, c1: cvdArr[lastLo], c2: cvdArr[p] });
        lastLo = p;
      }
    }
    for (let i = 10; i < N; i++) {
      const x = b[i], d = (x.buy || 0) - (x.sell || 0); if (!d) continue;
      let hh = -Infinity, ll = Infinity;
      for (let j = i - 10; j < i; j++) { hh = Math.max(hh, b[j].h); ll = Math.min(ll, b[j].l); }
      if (x.h > hh && x.c >= x.o && d < 0) out.bars.push({ i, dir: -1, price: x.h });
      else if (x.l < ll && x.c <= x.o && d > 0) out.bars.push({ i, dir: 1, price: x.l });
    }
    for (const s of out.swings) if (s.conf < N) out.dir[s.conf] = s.dir;
    for (const s of out.bars) if (!out.dir[s.i]) out.dir[s.i] = s.dir;
    return out;
  }

  return { sma, ema, rma, wma, stdev, highest, lowest, atr, bollinger, keltner, donchian, vwap, rsi, macd, stoch, adx, cci, obv, mfi, willr, ichimoku, psar, supertrend, adaptiveSupertrend, tdi, donchianForecast, autoFib, delta, cvd, sniper, deltaDivergence };
})();
