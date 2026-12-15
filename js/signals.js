/* Signal engine: every indicator that is switched ON casts a vote (+1 bullish, −1 bearish, 0 neutral)
   on each closed candle. When enough of them agree, a BUY or SELL signal is produced.
   Signals are tested on the loaded history with ATR-based stop-loss / take-profit, so you can see
   how the current indicator combination would have done. Educational only — not financial advice. */
'use strict';

const SIGNALS = (() => {
  const sgn = v => (v > 0 ? 1 : v < 0 ? -1 : 0);
  const fin = v => typeof v === 'number' && isFinite(v);

  // Build per-indicator vote functions for the indicators that are ON
  function voters(b, c, smc, I) {
    const V = [], close = i => b[i].c;
    const add = (id, name, f, idle) => V.push({ id, name, f, idle });

    if (I.ema1.on && I.ema2.on) add('ema', `EMA ${I.ema1.len}/${I.ema2.len} cross`, i => fin(c.ema1[i]) && fin(c.ema2[i]) ? [sgn(c.ema1[i] - c.ema2[i]), c.ema1[i] > c.ema2[i] ? 'fast above slow' : 'fast below slow'] : null);
    else if (I.ema1.on) add('ema1', `EMA ${I.ema1.len}`, i => fin(c.ema1[i]) ? [sgn(close(i) - c.ema1[i]), close(i) > c.ema1[i] ? 'price above' : 'price below'] : null);
    else if (I.ema2.on) add('ema2', `EMA ${I.ema2.len}`, i => fin(c.ema2[i]) ? [sgn(close(i) - c.ema2[i]), close(i) > c.ema2[i] ? 'price above' : 'price below'] : null);
    for (const k of ['sma1', 'sma2']) if (I[k].on) add(k, `SMA ${I[k].len}`, i => fin(c[k][i]) ? [sgn(close(i) - c[k][i]), close(i) > c[k][i] ? 'price above' : 'price below'] : null);
    if (I.vwap.on) add('vwap', 'VWAP', i => fin(c.vwap.vwap[i]) ? [sgn(close(i) - c.vwap.vwap[i]), close(i) > c.vwap.vwap[i] ? 'price above' : 'price below'] : null);
    if (I.bb.on) add('bb', 'Bollinger Bands', i => {
      const u = c.bb.up[i], l = c.bb.lo[i]; if (!fin(u)) return null;
      return close(i) <= l ? [1, 'at lower band (stretched down)'] : close(i) >= u ? [-1, 'at upper band (stretched up)'] : [0, 'inside bands'];
    });
    if (I.keltner.on) add('keltner', 'Keltner Channels', i => {
      const u = c.keltner.up[i], l = c.keltner.lo[i]; if (!fin(u)) return null;
      return close(i) > u ? [1, 'breakout above'] : close(i) < l ? [-1, 'breakdown below'] : [0, 'inside channel'];
    });
    if (I.donchian.on) add('donchian', 'Donchian Channels', i => {
      if (i < 1 || !fin(c.donchian.up[i - 1])) return null;
      return close(i) >= c.donchian.up[i - 1] ? [1, 'new high breakout'] : close(i) <= c.donchian.lo[i - 1] ? [-1, 'new low breakdown'] : [sgn(close(i) - c.donchian.mid[i]), close(i) > c.donchian.mid[i] ? 'upper half' : 'lower half'];
    });
    if (I.dcf.on && c.dcf) add('dcf', 'Donchian Forecast', i => {
      const m = c.dcf.mid; if (i < 5 || !fin(m[i]) || !fin(m[i - 5])) return null;
      const d = sgn(m[i] - m[i - 5]); return [d, d > 0 ? 'channel rising' : d < 0 ? 'channel falling' : 'channel flat'];
    });
    if (I.ichimoku.on) add('ichimoku', 'Ichimoku Cloud', i => {
      const A = c.ichimoku.spanA[i], B = c.ichimoku.spanB[i]; if (!fin(A) || !fin(B)) return null;
      return close(i) > Math.max(A, B) ? [1, 'above cloud'] : close(i) < Math.min(A, B) ? [-1, 'below cloud'] : [0, 'inside cloud'];
    });
    if (I.supertrend.on) add('supertrend', 'SuperTrend', i => fin(c.supertrend.dir[i]) ? [c.supertrend.dir[i], c.supertrend.dir[i] > 0 ? 'up-trend' : 'down-trend'] : null);
    if (I.ast.on && c.ast) add('ast', 'Adaptive SuperTrend', i => fin(c.ast.dir[i]) ? [c.ast.dir[i], c.ast.dir[i] > 0 ? 'up-trend' : 'down-trend'] : null);
    if (I.psar.on) add('psar', 'Parabolic SAR', i => fin(c.psar.dir[i]) ? [c.psar.dir[i], c.psar.dir[i] > 0 ? 'dots below price' : 'dots above price'] : null);
    if (I.rsi.on) add('rsi', `RSI ${I.rsi.len}`, i => {
      const r = c.rsi[i]; if (!fin(r)) return null;
      return r > 55 ? [1, r.toFixed(1) + ' momentum up'] : r < 45 ? [-1, r.toFixed(1) + ' momentum down'] : [0, r.toFixed(1) + ' neutral'];
    });
    if (I.tdi.on) add('tdi', 'TDI', i => {
      const p = c.tdi.price[i], s = c.tdi.signal[i], m = c.tdi.base[i]; if (!fin(p) || !fin(s) || !fin(m)) return null;
      return p > s && p > m ? [1, 'price line over signal & base'] : p < s && p < m ? [-1, 'price line under signal & base'] : [0, 'mixed'];
    });
    if (I.macd.on) add('macd', 'MACD', i => fin(c.macd.hist[i]) ? [sgn(c.macd.hist[i]), c.macd.hist[i] > 0 ? 'above signal' : 'below signal'] : null);
    if (I.stoch.on) add('stoch', 'Stochastic', i => {
      const k = c.stoch.k[i], d = c.stoch.d[i]; if (!fin(k) || !fin(d)) return null;
      return k > d && k < 80 ? [1, '%K rising over %D'] : k < d && k > 20 ? [-1, '%K falling under %D'] : [0, k >= 80 ? 'overbought' : k <= 20 ? 'oversold' : 'flat'];
    });
    if (I.adx.on) add('adx', 'ADX / DMI', i => {
      const a = c.adx.adx[i], p = c.adx.pdi[i], m = c.adx.mdi[i]; if (!fin(a)) return null;
      return a < 20 ? [0, 'weak trend (' + a.toFixed(0) + ')'] : [sgn(p - m), (p > m ? '+DI leads' : '−DI leads') + ', ADX ' + a.toFixed(0)];
    });
    if (I.cci.on) add('cci', 'CCI', i => fin(c.cci[i]) ? [c.cci[i] > 0 ? 1 : -1, c.cci[i].toFixed(0)] : null);
    if (I.mfi.on) add('mfi', 'MFI', i => fin(c.mfi[i]) ? [c.mfi[i] > 55 ? 1 : c.mfi[i] < 45 ? -1 : 0, c.mfi[i].toFixed(1)] : null);
    if (I.willr.on) add('willr', 'Williams %R', i => fin(c.willr[i]) ? [c.willr[i] > -50 ? 1 : -1, c.willr[i].toFixed(1)] : null);
    if (I.obv.on) {
      const os = TA.sma(c.obv, 20);
      add('obv', 'OBV', i => fin(os[i]) ? [sgn(c.obv[i] - os[i]), c.obv[i] > os[i] ? 'above its average' : 'below its average'] : null);
    }
    if (I.delta.on || I.cvd.on) add('flow', 'Order flow (CVD, 5 bars)', i => {
      if (i < 5) return null; const d = c.cvd[i] - c.cvd[i - 5];
      return [sgn(d), d > 0 ? 'buyers more aggressive' : 'sellers more aggressive'];
    });
    // event-type voters: only vote for a few bars after their arrow / divergence appears
    const recent = (arr, k) => i => { for (let j = i; j >= Math.max(0, i - k); j--) if (arr[j]) return j; return -1; };
    if (I.sniper && I.sniper.on && c.sniper) {
      const at = recent(c.sniper.dir, 3);
      add('sniper', '🎯 Sniper', i => { const j = at(i); return j < 0 ? null : [c.sniper.dir[j], (c.sniper.dir[j] > 0 ? 'buy' : 'sell') + ' entry ' + (i - j ? (i - j) + ' bars ago' : 'now')]; }, 'no entry in the last 3 bars');
    }
    if (I.ddiv && I.ddiv.on && c.ddiv) {
      const at = recent(c.ddiv.dir, 5);
      add('ddiv', 'Δ Divergence', i => { const j = at(i); return j < 0 ? null : [c.ddiv.dir[j], (c.ddiv.dir[j] > 0 ? 'bullish' : 'bearish') + ' delta divergence'] ; }, 'no divergence in the last 5 bars');
    }
    if (I.smcStructure.on && smc) {
      const tr = new Array(b.length).fill(0); let k = 0, t = 0;
      const ev = smc.structure.slice().sort((x, y) => x.i1 - y.i1);
      for (let i = 0; i < b.length; i++) { while (k < ev.length && ev[k].i1 <= i) t = ev[k++].dir; tr[i] = t; }
      add('smc', 'SMC structure', i => tr[i] ? [tr[i], tr[i] > 0 ? 'bullish (last BOS/CHoCH up)' : 'bearish (last BOS/CHoCH down)'] : null);
    }
    return V;
  }

  function compute(b, c, smc, I, cfg) {
    const N = b.length, V = voters(b, c, smc, I);
    const th = Math.max(0.1, Math.min(1, (+cfg.th || 60) / 100)), minV = Math.max(1, +cfg.minVotes || 2);
    const score = new Array(N).fill(NaN), state = new Array(N).fill(0);
    for (let i = 0; i < N; i++) {
      let s = 0, n = 0;
      for (const v of V) { const r = v.f(i); if (r) { s += r[0]; n++; } }
      if (n >= minV) { score[i] = s / n; state[i] = score[i] >= th ? 1 : score[i] <= -th ? -1 : 0; }
    }
    // signal events on CLOSED candles only (the last candle is still forming)
    const events = [], lastClosed = N - 2;
    for (let i = 1; i <= lastClosed; i++) if (state[i] && state[i] !== state[i - 1]) events.push({ i, t: b[i].t, dir: state[i], price: b[i].c });

    // test each signal: ATR stop & target, whichever is hit first (both in one candle = counted as loss)
    const slM = +cfg.sl || 1.5, tpM = +cfg.tp || 3;
    for (const e of events) {
      const a = c.atr[e.i]; if (!fin(a)) { e.result = 'n/a'; continue; }
      e.sl = e.price - e.dir * slM * a; e.tp = e.price + e.dir * tpM * a; e.result = 'open';
      for (let j = e.i + 1; j < N; j++) {
        const hitSL = e.dir > 0 ? b[j].l <= e.sl : b[j].h >= e.sl, hitTP = e.dir > 0 ? b[j].h >= e.tp : b[j].l <= e.tp;
        if (hitSL) { e.result = 'loss'; e.R = -1; e.exitI = j; break; }
        if (hitTP) { e.result = 'win'; e.R = tpM / slM; e.exitI = j; break; }
      }
    }
    const done = events.filter(e => e.result === 'win' || e.result === 'loss');
    const wins = done.filter(e => e.result === 'win').length, netR = done.reduce((s, e) => s + e.R, 0);
    const stats = {
      total: events.length, closed: done.length, wins, losses: done.length - wins,
      winRate: done.length ? wins / done.length * 100 : NaN, netR, avgR: done.length ? netR / done.length : NaN,
      breakEven: 100 * slM / (slM + tpM), open: events.filter(e => e.result === 'open').length,
    };

    // votes on the last closed candle + the forming candle
    const at = i => V.map(v => { const r = v.f(i); return { id: v.id, name: v.name, v: r ? r[0] : null, txt: r ? r[1] : (v.idle || 'not enough data') }; });
    const i = Math.max(0, lastClosed);
    const a = c.atr[i], dir = state[i], entry = b[i] ? b[i].c : NaN;

    /* ---- forecast for the chart ----
       cone: where price is likely to be over the next H bars if it moves like it has recently
       (±1σ ≈ 68%, ±1.645σ ≈ 90% of outcomes; no direction is assumed).
       trade: the active signal's entry / target / stop, with how often such signals hit the target. */
    const H = 20, P = b[N - 1] ? b[N - 1].c : NaN;
    let sr = 0, sr2 = 0, k = 0;
    for (let j = Math.max(1, N - 200); j < N; j++) { const r = Math.log(b[j].c / b[j - 1].c); if (isFinite(r)) { sr += r; sr2 += r * r; k++; } }
    const sd = k > 2 ? Math.sqrt(Math.max(0, (sr2 - sr * sr / k) / (k - 1))) : 0;
    const cone = { up1: [], lo1: [], up2: [], lo2: [] };
    for (let h = 0; h <= H; h++) {
      const s1 = sd * Math.sqrt(h);
      cone.up1.push(P * Math.exp(s1)); cone.lo1.push(P * Math.exp(-s1));
      cone.up2.push(P * Math.exp(1.645 * s1)); cone.lo2.push(P * Math.exp(-1.645 * s1));
    }
    const winsArr = events.filter(e => e.result === 'win');
    const barsToTP = winsArr.length ? Math.max(2, Math.round(winsArr.reduce((s, e) => s + (e.exitI - e.i), 0) / winsArr.length)) : 10;
    const le = events[events.length - 1];
    let trade = null;
    if (dir && le && le.result === 'open' && le.dir === dir) trade = { dir, entry: le.price, sl: le.sl, tp: le.tp, i: le.i };
    else if (dir && fin(a)) trade = { dir, entry, sl: entry - dir * slM * a, tp: entry + dir * tpM * a, i };
    const forecast = { H, from: N - 1, price: P, cone, trade, barsToTP };

    return {
      forecast,
      voters: V.length, votes: at(i), score: score[i], dir, i, t: b[i] && b[i].t,
      formingScore: score[N - 1], formingDir: state[N - 1],
      plan: dir && fin(a) ? { dir, entry, sl: entry - dir * slM * a, tp: entry + dir * tpM * a, atr: a, rr: tpM / slM } : null,
      lastEvent: events[events.length - 1] || null, events, stats, th, scoreArr: score,
    };
  }

  return { compute };
})();
