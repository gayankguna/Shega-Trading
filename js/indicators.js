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

  function delta(b) { return b.map(x => (x.buy || 0) - (x.sell || 0)); }
  function cvd(b) { let s = 0; return b.map(x => (s += (x.buy || 0) - (x.sell || 0))); }

  return { sma, ema, rma, wma, stdev, highest, lowest, atr, bollinger, keltner, donchian, vwap, rsi, macd, stoch, adx, cci, obv, mfi, willr, ichimoku, psar, supertrend, delta, cvd };
})();
