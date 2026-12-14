/* Drawing tools: trend lines, rays, horizontal / vertical lines, channels, rectangles, Fibonacci
   retracement & extension, long / short positions, price range, arrows, text and brush.
   Points are stored as {t: time, p: price}, so drawings stay in place when you zoom, scroll or
   change timeframe. Drawings are saved per symbol in this browser (localStorage). */
'use strict';

const DRAW_KEY = 'pulse.drawings.v1';
const DRAW_COLORS = ['#3b82f6', '#f5b83d', '#22c55e', '#ef4444', '#a855f7', '#14b8a6', '#ec4899', '#94a3b8'];
const FIB_RET = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618];
const FIB_EXT = [0, 0.382, 0.618, 1, 1.272, 1.618, 2, 2.618];
const FIB_COLS = ['#94a3b8', '#ef4444', '#f59e0b', '#22c55e', '#14b8a6', '#3b82f6', '#94a3b8', '#a855f7', '#ec4899'];

const svgI = d => `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const DRAW_TOOLS = [
  { id: 'cursor', name: 'Cursor — select, move and edit drawings', n: 0, icon: svgI('<path d="M5 3l10 6-4.5 1.2L13 16l-2 1-2.5-5.6L5 14z"/>') },
  { sep: true },
  { id: 'trend', name: 'Trend line', n: 2, icon: svgI('<path d="M4 16L16 4"/><circle cx="4" cy="16" r="1.6"/><circle cx="16" cy="4" r="1.6"/>') },
  { id: 'ray', name: 'Ray', n: 2, icon: svgI('<path d="M4 15L18 5"/><circle cx="4" cy="15" r="1.6"/>') },
  { id: 'extended', name: 'Extended line', n: 2, icon: svgI('<path d="M1 17L19 3"/><circle cx="7" cy="12.3" r="1.5"/><circle cx="13" cy="7.7" r="1.5"/>') },
  { id: 'arrow', name: 'Arrow', n: 2, icon: svgI('<path d="M4 16L16 4M9 4h7v7"/>') },
  { id: 'hline', name: 'Horizontal line', n: 1, icon: svgI('<path d="M1 10h18"/><circle cx="10" cy="10" r="1.6"/>') },
  { id: 'hray', name: 'Horizontal ray', n: 1, icon: svgI('<path d="M5 10h14"/><circle cx="5" cy="10" r="1.6"/>') },
  { id: 'vline', name: 'Vertical line', n: 1, icon: svgI('<path d="M10 1v18"/><circle cx="10" cy="10" r="1.6"/>') },
  { id: 'channel', name: 'Parallel channel', n: 3, icon: svgI('<path d="M2 13L14 5M6 17l12-8"/>') },
  { sep: true },
  { id: 'autofib', name: 'Auto Fib — click a candle: retracement of the last 100-bar swing up to it', n: 1, icon: svgI('<path d="M2 4h16M2 8h16M2 12h16M2 16h16" stroke-width="1.3"/><path d="M13.5 1.5l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1z" fill="currentColor" stroke="none"/>') },
  { id: 'fib', name: 'Fibonacci retracement', n: 2, icon: svgI('<path d="M2 4h16M2 8h16M2 12h16M2 16h16" stroke-width="1.3"/><path d="M4 16L16 4" stroke-dasharray="2 2"/>') },
  { id: 'fibext', name: 'Trend-based Fibonacci extension', n: 3, icon: svgI('<path d="M2 3h16M2 7h16M2 11h16" stroke-width="1.3"/><path d="M3 18l5-6 4 4" stroke-dasharray="2 2"/>') },
  { sep: true },
  { id: 'long', name: 'Long position (risk / reward)', n: 1, icon: svgI('<rect x="3" y="3" width="14" height="7" fill="currentColor" fill-opacity=".25"/><rect x="3" y="10" width="14" height="5"/><path d="M3 10h14"/>') },
  { id: 'short', name: 'Short position (risk / reward)', n: 1, icon: svgI('<rect x="3" y="5" width="14" height="5"/><rect x="3" y="10" width="14" height="7" fill="currentColor" fill-opacity=".25"/><path d="M3 10h14"/>') },
  { id: 'measure', name: 'Price & date range (measure)', n: 2, icon: svgI('<rect x="3" y="4" width="14" height="12" stroke-dasharray="2 2"/><path d="M10 6v8M7 9l3-3 3 3"/>') },
  { id: 'rect', name: 'Rectangle', n: 2, icon: svgI('<rect x="3" y="5" width="14" height="10" rx="1"/>') },
  { sep: true },
  { id: 'text', name: 'Text', n: 1, icon: svgI('<path d="M4 5h12M10 5v11M7 16h6"/>') },
  { id: 'brush', name: 'Brush (freehand)', n: -1, icon: svgI('<path d="M3 15c3-1 3-6 6-6s2 5 5 4 3-6 3-6"/>') },
];
const DRAW_ACTIONS = [
  { id: 'magnet', name: 'Magnet — snap points to candle Open / High / Low / Close', icon: svgI('<path d="M5 3v7a5 5 0 0010 0V3h-3v7a2 2 0 01-4 0V3z"/><path d="M5 6h3M12 6h3"/>') },
  { id: 'keep', name: 'Stay in drawing mode after each drawing', icon: svgI('<rect x="5" y="9" width="10" height="8" rx="1.5"/><path d="M7 9V6a3 3 0 016 0v3"/>') },
  { id: 'hide', name: 'Hide / show all drawings', icon: svgI('<path d="M1.5 10S5 4 10 4s8.5 6 8.5 6-3.5 6-8.5 6-8.5-6-8.5-6z"/><circle cx="10" cy="10" r="2.5"/>') },
  { id: 'clear', name: 'Remove all drawings on this symbol', icon: svgI('<path d="M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11"/>') },
];
const TOOL_BY_ID = Object.fromEntries(DRAW_TOOLS.filter(t => t.id).map(t => [t.id, t]));

class Drawings {
  constructor(app) {
    this.app = app; this.tool = 'cursor'; this.items = []; this.sel = null; this.temp = null; this.drag = null;
    this.magnet = false; this.keep = false; this.hidden = false; this.key = null;
    try { this.store = JSON.parse(localStorage.getItem(DRAW_KEY)) || {}; } catch (e) { this.store = {}; }
    this.buildUI();
    window.addEventListener('keydown', e => this.onKey(e));
  }
  get chart() { return this.app.chart; }
  get series() { return this.app.provider && this.app.provider.series; }
  get bars() { const s = this.series; return s ? s.bars : []; }

  /* ---------- storage ---------- */
  setSymbol(key) {
    this.key = key; this.items = JSON.parse(JSON.stringify(this.store[key] || []));
    this.sel = null; this.temp = null; this.drag = null; this.syncUI(); this.app.dirty = true;
  }
  persist() {
    if (!this.key) return;
    if (this.items.length) this.store[this.key] = this.items; else delete this.store[this.key];
    try { localStorage.setItem(DRAW_KEY, JSON.stringify(this.store)); } catch (e) { /* storage full / private mode */ }
  }

  /* ---------- time / price <-> screen ---------- */
  idxOfTime(t) {
    const b = this.bars, n = b.length, ms = this.series.ms;
    if (!n) return 0;
    if (t >= b[n - 1].t) return n - 1 + (t - b[n - 1].t) / ms;
    if (t <= b[0].t) return (t - b[0].t) / ms;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b[m].t <= t) lo = m; else hi = m; }
    return lo + Math.min(1, (t - b[lo].t) / ms);
  }
  tOfIdx(idx) {
    const b = this.bars, n = b.length, ms = this.series.ms;
    if (idx >= n - 1) return b[n - 1].t + (idx - (n - 1)) * ms;
    if (idx <= 0) return b[0].t + idx * ms;
    const i = Math.floor(idx); return b[i].t + (idx - i) * ms;
  }
  X(pt) { return this.chart.xOf(this.idxOfTime(pt.t)); }
  Y(pt) { return this.chart.py(pt.p); }
  // screen point -> {t, p}; snapped to the nearest candle, optionally to its O/H/L/C (magnet)
  pointAt(p, snap) {
    const ch = this.chart; let idx = ch.idxAt(p.x);
    if (snap !== false) idx = Math.round(idx);
    let price = ch.pAt(p.y);
    if (this.magnet && snap !== false) {
      const b = this.bars[Math.round(idx)];
      if (b) {
        let best = null, bd = 32;
        for (const v of [b.o, b.h, b.l, b.c]) { const d = Math.abs(ch.py(v) - p.y); if (d < bd) { bd = d; best = v; } }
        if (best != null) price = best;
      }
    }
    return { t: this.tOfIdx(idx), p: price };
  }

  /* ---------- geometry ---------- */
  extend(x1, y1, x2, y2, both) {
    const W = this.chart.plotW;
    if (Math.abs(x2 - x1) < 1e-6) return both ? [x1, this.chart.main.y, x1, this.chart.main.y + this.chart.main.h] : [x1, y1, x2, y2];
    const k = (y2 - y1) / (x2 - x1), xe = x2 >= x1 ? W : 0;
    const end = [xe, y1 + k * (xe - x1)];
    if (!both) return [x1, y1, ...end];
    const xs = x2 >= x1 ? 0 : W;
    return [xs, y1 + k * (xs - x1), ...end];
  }
  posBox(it) { // long / short geometry
    const [e, tg, st] = it.pts, xa = this.X(e), xb = this.X(tg);
    return { xa: Math.min(xa, xb), xb: Math.max(xa, xb), ye: this.Y(e), yt: this.Y(tg), ys: this.Y(st) };
  }
  channelShift(it) {
    const [a, b, c] = it.pts, ia = this.idxOfTime(a.t), ib = this.idxOfTime(b.t), ic = this.idxOfTime(c.t);
    const pBase = ib === ia ? a.p : a.p + (b.p - a.p) * (ic - ia) / (ib - ia);
    return c.p - pBase;
  }
  // segments, boxes and handles in screen space (used for hit-testing and handles)
  geom(it) {
    const P = it.pts.map(pt => [this.X(pt), this.Y(pt)]), W = this.chart.plotW, g = { lines: [], boxes: [], handles: P.slice() };
    switch (it.type) {
      case 'trend': case 'arrow': g.lines.push([...P[0], ...P[1]]); break;
      case 'ray': g.lines.push(this.extend(...P[0], ...P[1], false)); break;
      case 'extended': g.lines.push(this.extend(...P[0], ...P[1], true)); break;
      case 'hline': g.lines.push([0, P[0][1], W, P[0][1]]); g.handles = [[Math.min(Math.max(P[0][0], 10), W - 10), P[0][1]]]; break;
      case 'hray': g.lines.push([P[0][0], P[0][1], W, P[0][1]]); break;
      case 'vline': g.lines.push([P[0][0], this.chart.main.y, P[0][0], this.chart.main.y + this.chart.main.h]); g.handles = [[P[0][0], this.chart.main.y + 40]]; break;
      case 'rect': case 'measure': g.boxes.push([Math.min(P[0][0], P[1][0]), Math.min(P[0][1], P[1][1]), Math.abs(P[1][0] - P[0][0]), Math.abs(P[1][1] - P[0][1])]); break;
      case 'channel': {
        const dy = this.chart.py(it.pts[0].p + this.channelShift(it)) - P[0][1];
        g.lines.push([...P[0], ...P[1]], [P[0][0], P[0][1] + dy, P[1][0], P[1][1] + dy]);
        g.handles = [P[0], P[1], [P[2][0], P[2][1]]];
        break;
      }
      case 'fib': {
        const x0 = Math.min(P[0][0], P[1][0]), x1 = Math.max(P[0][0], P[1][0]);
        for (const r of FIB_RET) { const y = this.chart.py(it.pts[1].p + (it.pts[0].p - it.pts[1].p) * r); g.lines.push([x0, y, x1, y]); }
        g.lines.push([...P[0], ...P[1]]); break;
      }
      case 'fibext': {
        const d = it.pts[1].p - it.pts[0].p, x0 = P[2][0], x1 = P[2][0] + Math.max(40, Math.abs(P[1][0] - P[0][0]));
        for (const r of FIB_EXT) { const y = this.chart.py(it.pts[2].p + d * r); g.lines.push([x0, y, x1, y]); }
        g.lines.push([...P[0], ...P[1]], [...P[1], ...P[2]]); break;
      }
      case 'long': case 'short': {
        const b = this.posBox(it);
        g.boxes.push([b.xa, Math.min(b.ye, b.yt), b.xb - b.xa, Math.abs(b.yt - b.ye)], [b.xa, Math.min(b.ye, b.ys), b.xb - b.xa, Math.abs(b.ys - b.ye)]);
        g.handles = [[b.xa, b.ye], [b.xb, b.yt], [b.xb, b.ys]]; break;
      }
      case 'text': {
        const ctx = this.chart.ctx; ctx.font = this.font(it);
        const w = ctx.measureText(it.text || '').width;
        g.boxes.push([P[0][0] - 2, P[0][1] - this.fontSize(it) - 2, w + 4, this.fontSize(it) + 6]); g.handles = []; break;
      }
      case 'brush':
        for (let i = 1; i < P.length; i++) g.lines.push([...P[i - 1], ...P[i]]);
        g.handles = []; break;
    }
    return g;
  }
  fontSize(it) { return [12, 12, 14, 18][it.width || 1] || 12; }
  font(it) { return `600 ${this.fontSize(it)}px Inter, system-ui, sans-serif`; }

  segDist(px, py, [x1, y1, x2, y2]) {
    const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / L)) : 0;
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  hitItem(p) {
    for (let k = this.items.length - 1; k >= 0; k--) {
      const it = this.items[k], g = this.geom(it);
      if (g.lines.some(s => this.segDist(p.x, p.y, s) < 6)) return it;
      if (g.boxes.some(([x, y, w, h]) => p.x >= x - 4 && p.x <= x + w + 4 && p.y >= y - 4 && p.y <= y + h + 4)) return it;
    }
    return null;
  }
  handleAt(it, p) {
    const hs = this.geom(it).handles;
    for (let i = 0; i < hs.length; i++) if (Math.hypot(p.x - hs[i][0], p.y - hs[i][1]) < 9) return i;
    return -1;
  }
  selItem() { return this.items.find(i => i.id === this.sel) || null; }

  /* ---------- pointer handling (called by the chart) ---------- */
  inMain(p) { const ch = this.chart; return p.x >= 0 && p.x <= ch.plotW && p.y >= ch.main.y && p.y <= ch.main.y + ch.main.h; }
  down(p) {
    if (!this.series || !this.bars.length) return false;
    if (this.tool !== 'cursor') { if (!this.inMain(p) && !this.temp) return false; this.placeDown(p); return true; }
    if (this.hidden || !this.inMain(p)) return false;
    const s = this.selItem();
    if (s) { const h = this.handleAt(s, p); if (h >= 0) { this.drag = { mode: 'handle', h, item: s, start: p, orig: JSON.parse(JSON.stringify(s.pts)) }; return true; } }
    const hit = this.hitItem(p);
    if (hit) { this.select(hit.id); this.drag = { mode: 'move', item: hit, start: p, orig: JSON.parse(JSON.stringify(hit.pts)) }; return true; }
    if (this.sel) this.select(null);
    return false;
  }
  move(p) {
    const ch = this.chart;
    if (this.drag) {
      const d = this.drag, it = d.item;
      if (d.mode === 'move') {
        const di = Math.round(ch.idxAt(p.x) - ch.idxAt(d.start.x)), dp = ch.pAt(p.y) - ch.pAt(d.start.y);
        it.pts = d.orig.map(o => ({ t: it.type === 'brush' ? this.tOfIdx(this.idxOfTime(o.t) + (ch.idxAt(p.x) - ch.idxAt(d.start.x))) : this.tOfIdx(this.idxOfTime(o.t) + di), p: o.p + dp }));
      } else {
        const np = this.pointAt(p);
        if (it.type === 'long' || it.type === 'short') {
          if (d.h === 0) { it.pts[0] = np; }
          else { it.pts[d.h].p = np.p; it.pts[1].t = it.pts[2].t = np.t; }
        } else it.pts[d.h] = np;
      }
      this.app.dirty = true; return true;
    }
    if (this.temp) {
      if (this.temp.brush) {
        const last = this.temp.item.pts[this.temp.item.pts.length - 1];
        if (Math.hypot(this.X(last) - p.x, this.Y(last) - p.y) > 2) this.temp.item.pts.push(this.pointAt(p, false));
      } else this.temp.item.pts[this.temp.cur] = this.pointAt(p);
      this.app.dirty = true; return true;
    }
    return false;
  }
  up(p) {
    if (this.drag) { this.drag = null; this.persist(); return true; }
    if (this.temp) {
      if (this.temp.brush) { this.finish(); return true; }
      // press-drag-release also draws a 2nd point
      if (this.temp.downAt && Math.hypot(p.x - this.temp.downAt.x, p.y - this.temp.downAt.y) > 6) this.advance(p);
      if (this.temp) this.temp.downAt = null;
      return true;
    }
    return false;
  }
  dblclick(p) {
    if (this.hidden || this.tool !== 'cursor') return this.tool !== 'cursor';
    const hit = this.hitItem(p); if (!hit) return false;
    if (hit.type === 'text') this.editText(hit);
    return true;
  }
  cursorFor(p) {
    if (this.tool !== 'cursor') return 'crosshair';
    if (this.hidden || !this.inMain(p)) return null;
    const s = this.selItem();
    if (s && this.handleAt(s, p) >= 0) return 'grab';
    return this.hitItem(p) ? 'move' : null;
  }

  newItem(type, pts) {
    const color = type === 'long' || type === 'short' || type === 'measure' ? '#3b82f6' : (this.lastColor || DRAW_COLORS[0]);
    return { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type, pts, color, width: this.lastWidth || 1 };
  }
  placeDown(p) {
    const tool = TOOL_BY_ID[this.tool];
    if (this.temp) { this.temp.downAt = null; this.advance(p); return; }
    const pt = this.pointAt(p, tool.id !== 'brush');
    if (tool.id === 'brush') { this.temp = { item: this.newItem('brush', [pt]), brush: true }; return; }
    if (tool.n === 1) { const it = this.onePoint(tool.id, pt); if (it) this.add(it); this.endTool(); return; }
    this.temp = { item: this.newItem(tool.id, Array.from({ length: tool.n }, () => ({ ...pt }))), cur: 1, n: tool.n, downAt: p };
    this.app.dirty = true;
  }
  advance(p) {
    const T = this.temp; T.item.pts[T.cur] = this.pointAt(p);
    T.cur++;
    if (T.cur >= T.n) this.finish(); else T.item.pts[T.cur] = { ...T.item.pts[T.cur - 1] };
    this.app.dirty = true;
  }
  onePoint(type, pt) {
    if (type === 'text') {
      const text = (prompt('Text for the chart:', '') || '').trim(); if (!text) return null;
      const it = this.newItem('text', [pt]); it.text = text.slice(0, 200); return it;
    }
    if (type === 'autofib') {
      // highest high / lowest low of the 100 bars up to the clicked candle; level 0 sits at the latest extreme
      const bars = this.bars, end = Math.max(0, Math.min(bars.length - 1, Math.round(this.idxOfTime(pt.t))));
      const f = TA.autoFib(bars.slice(0, end + 1), 100);
      if (!f) { this.app.toast('Not enough candles before that point for Auto Fib.'); return null; }
      const H = { t: bars[f.hiIdx].t, p: f.high }, L = { t: bars[f.loIdx].t, p: f.low };
      const it = this.newItem('fib', f.upMove ? [L, H] : [H, L]);
      if (!this.lastColor) it.color = '#f5b83d';
      return it;
    }
    if (type === 'long' || type === 'short') {
      const calc = this.app.calc, a = calc && isFinite(calc.atr[calc.atr.length - 1]) ? calc.atr[calc.atr.length - 1] : pt.p * 0.002;
      const s = type === 'long' ? 1 : -1, tEnd = this.tOfIdx(this.idxOfTime(pt.t) + 25);
      return this.newItem(type, [pt, { t: tEnd, p: pt.p + s * 3 * a }, { t: tEnd, p: pt.p - s * 1.5 * a }]);
    }
    return this.newItem(type, [pt]);
  }
  finish() {
    const it = this.temp.item; this.temp = null;
    const degenerate = it.type !== 'brush' && it.pts.length > 1 && it.pts.every(q => q.t === it.pts[0].t && q.p === it.pts[0].p);
    if (!degenerate && !(it.type === 'brush' && it.pts.length < 2)) this.add(it);
    this.endTool();
  }
  add(it) { this.items.push(it); this.select(it.id); this.persist(); }
  endTool() { if (!this.keep) this.setTool('cursor'); this.app.dirty = true; }
  cancel() { this.temp = null; this.drag = null; this.app.dirty = true; }
  select(id) { this.sel = id; this.syncProps(); this.app.dirty = true; }
  remove(id) { this.items = this.items.filter(i => i.id !== id); if (this.sel === id) this.select(null); this.persist(); this.app.dirty = true; }
  editText(it) {
    const t = prompt('Edit text:', it.text || ''); if (t == null) return;
    if (!t.trim()) this.remove(it.id); else { it.text = t.trim().slice(0, 200); this.persist(); this.app.dirty = true; }
  }
  onKey(e) {
    if (e.target.closest && e.target.closest('input,select,textarea')) return;
    if (e.key === 'Escape') { if (this.temp) this.cancel(); else if (this.tool !== 'cursor') this.setTool('cursor'); else this.select(null); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && this.sel) { e.preventDefault(); this.remove(this.sel); }
  }

  /* ---------- rendering ---------- */
  render(ctx, C) {
    if (!this.series || !this.bars.length) return;
    if (!this.hidden) for (const it of this.items) this.drawItem(ctx, it, C, it.id === this.sel);
    if (this.temp) this.drawItem(ctx, this.temp.item, C, true);
  }
  line(ctx, s, color, w, dash) {
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); ctx.stroke(); ctx.setLineDash([]);
  }
  tag(ctx, text, x, y, bg, fg, align) {
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    const w = ctx.measureText(text).width + 12, h = 20;
    let bx = x - w / 2; if (align === 'left') bx = x; else if (align === 'right') bx = x - w;
    ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, y - h / 2, w, h, 4) : ctx.rect(bx, y - h / 2, w, h); ctx.fill();
    ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, bx + 6, y + 0.5);
  }
  drawItem(ctx, it, C, selected) {
    const g = this.geom(it), col = it.color || DRAW_COLORS[0], w = it.width || 1, dec = this.app.priceDec;
    ctx.save(); ctx.textBaseline = 'alphabetic';
    switch (it.type) {
      case 'trend': case 'ray': case 'extended': case 'hline': case 'hray': case 'vline':
        for (const s of g.lines) this.line(ctx, s, col, w);
        if (it.type === 'hline' || it.type === 'hray') {
          const y = g.lines[0][1], R = this.chart.plotW;
          this.tag(ctx, fmtNum(it.pts[0].p, dec), R - 2, y, col, '#fff', 'right');
        }
        break;
      case 'arrow': {
        const [x1, y1, x2, y2] = g.lines[0], a = Math.atan2(y2 - y1, x2 - x1), L = 9 + w * 2;
        this.line(ctx, g.lines[0], col, w + 0.5);
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - L * Math.cos(a - 0.45), y2 - L * Math.sin(a - 0.45)); ctx.lineTo(x2 - L * Math.cos(a + 0.45), y2 - L * Math.sin(a + 0.45)); ctx.fill();
        break;
      }
      case 'channel': {
        const [s1, s2] = g.lines;
        ctx.fillStyle = hexA(col, 0.1); ctx.beginPath(); ctx.moveTo(s1[0], s1[1]); ctx.lineTo(s1[2], s1[3]); ctx.lineTo(s2[2], s2[3]); ctx.lineTo(s2[0], s2[1]); ctx.closePath(); ctx.fill();
        this.line(ctx, s1, col, w); this.line(ctx, s2, col, w);
        this.line(ctx, [s1[0], (s1[1] + s2[1]) / 2, s1[2], (s1[3] + s2[3]) / 2], hexA(col, 0.7), 1, [4, 4]);
        break;
      }
      case 'rect': {
        const [x, y, bw, bh] = g.boxes[0];
        ctx.fillStyle = hexA(col, 0.14); ctx.fillRect(x, y, bw, bh);
        ctx.strokeStyle = col; ctx.lineWidth = w; ctx.strokeRect(x + 0.5, y + 0.5, bw, bh);
        break;
      }
      case 'fib': case 'fibext': {
        const levels = it.type === 'fib' ? FIB_RET : FIB_EXT, n = levels.length;
        const lv = g.lines.slice(0, n);
        for (let i = 0; i < n - 1; i++) {
          ctx.fillStyle = hexA(FIB_COLS[i % FIB_COLS.length], 0.07);
          ctx.fillRect(lv[i][0], Math.min(lv[i][1], lv[i + 1][1]), lv[i][2] - lv[i][0], Math.abs(lv[i + 1][1] - lv[i][1]));
        }
        for (let i = 0; i < n; i++) {
          const s = lv[i], c = FIB_COLS[i % FIB_COLS.length];
          this.line(ctx, s, c, w);
          const price = it.type === 'fib' ? it.pts[1].p + (it.pts[0].p - it.pts[1].p) * levels[i] : it.pts[2].p + (it.pts[1].p - it.pts[0].p) * levels[i];
          ctx.font = '10px Inter, system-ui, sans-serif'; ctx.fillStyle = c; ctx.textAlign = 'right';
          ctx.fillText(`${levels[i]} (${fmtNum(price, dec)})`, s[0] - 4, s[1] + 3.5);
        }
        for (const s of g.lines.slice(n)) this.line(ctx, s, hexA(col, 0.8), 1, [4, 4]);
        break;
      }
      case 'long': case 'short': {
        const b = this.posBox(it), [e, tg, st] = it.pts, up = this.app.colors.up, dn = this.app.colors.down;
        ctx.fillStyle = hexA(up, 0.2); ctx.fillRect(b.xa, Math.min(b.ye, b.yt), b.xb - b.xa, Math.abs(b.yt - b.ye));
        ctx.fillStyle = hexA(dn, 0.2); ctx.fillRect(b.xa, Math.min(b.ye, b.ys), b.xb - b.xa, Math.abs(b.ys - b.ye));
        this.line(ctx, [b.xa, b.ye, b.xb, b.ye], C.text, 1);
        const reward = Math.abs(tg.p - e.p), risk = Math.abs(e.p - st.p), rr = risk ? reward / risk : 0;
        const pct = v => (v / e.p * 100).toFixed(2) + '%', mx = (b.xa + b.xb) / 2;
        this.tag(ctx, `Target ${fmtNum(tg.p, dec)}  +${fmtNum(reward, dec)} (${pct(reward)})`, mx, b.yt + (b.yt < b.ye ? -12 : 12), hexA(up, 0.95), '#fff');
        this.tag(ctx, `Stop ${fmtNum(st.p, dec)}  −${fmtNum(risk, dec)} (${pct(risk)})`, mx, b.ys + (b.ys > b.ye ? 12 : -12), hexA(dn, 0.95), '#fff');
        this.tag(ctx, `${it.type === 'long' ? 'Long' : 'Short'} ${fmtNum(e.p, dec)} · R:R ${rr.toFixed(2)}`, mx, b.ye, 'rgba(30,41,59,.92)', '#fff');
        break;
      }
      case 'measure': {
        const [a, bpt] = it.pts, [x, y, bw, bh] = g.boxes[0], d = bpt.p - a.p, upMove = d >= 0;
        const c = upMove ? this.app.colors.up : this.app.colors.down;
        ctx.fillStyle = hexA(c, 0.16); ctx.fillRect(x, y, bw, bh);
        const xm = x + bw / 2, ym = y + bh / 2;
        this.line(ctx, [xm, y, xm, y + bh], c, 1); this.line(ctx, [x, ym, x + bw, ym], c, 1);
        const ah = upMove ? y : y + bh; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(xm, ah); ctx.lineTo(xm - 5, ah + (upMove ? 8 : -8)); ctx.lineTo(xm + 5, ah + (upMove ? 8 : -8)); ctx.fill();
        const nb = Math.round(this.idxOfTime(bpt.t) - this.idxOfTime(a.t)), mins = Math.abs(bpt.t - a.t) / 60000;
        const dur = mins >= 1440 ? (mins / 1440).toFixed(1) + 'd' : mins >= 60 ? (mins / 60).toFixed(1) + 'h' : Math.round(mins) + 'm';
        const txt = `${d >= 0 ? '+' : '−'}${fmtNum(Math.abs(d), dec)} (${(d / a.p * 100).toFixed(2)}%) · ${Math.abs(nb)} bars, ${dur}`;
        this.tag(ctx, txt, xm, upMove ? y - 14 : y + bh + 14, hexA(c, 0.95), '#fff');
        break;
      }
      case 'text': {
        ctx.font = this.font(it); ctx.fillStyle = col; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(it.text || '', this.X(it.pts[0]), this.Y(it.pts[0]));
        if (selected) { const [x, y, bw, bh] = g.boxes[0]; ctx.strokeStyle = hexA(col, 0.6); ctx.setLineDash([3, 3]); ctx.strokeRect(x, y, bw, bh); ctx.setLineDash([]); }
        break;
      }
      case 'brush': {
        ctx.strokeStyle = col; ctx.lineWidth = w + 0.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); it.pts.forEach((q, i) => { const x = this.X(q), y = this.Y(q); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke();
        break;
      }
    }
    if (selected) for (const [hx, hy] of g.handles) {
      ctx.fillStyle = C.bg; ctx.strokeStyle = col; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(hx, hy, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- UI ---------- */
  buildUI() {
    const bar = document.getElementById('drawBar');
    bar.innerHTML = DRAW_TOOLS.map(t => t.sep ? '<span class="sep"></span>' :
      `<button data-tool="${t.id}" title="${t.name}" aria-label="${t.name}">${t.icon}</button>`).join('') +
      '<span class="sep"></span>' + DRAW_ACTIONS.map(a => `<button data-act="${a.id}" title="${a.name}" aria-label="${a.name}">${a.icon}</button>`).join('');
    bar.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tool) this.setTool(b.dataset.tool === this.tool && b.dataset.tool !== 'cursor' ? 'cursor' : b.dataset.tool);
      const a = b.dataset.act;
      if (a === 'magnet') this.magnet = !this.magnet;
      if (a === 'keep') this.keep = !this.keep;
      if (a === 'hide') { this.hidden = !this.hidden; if (this.hidden) this.select(null); }
      if (a === 'clear' && this.items.length && confirm(`Remove all ${this.items.length} drawing(s) on this symbol?`)) { this.items = []; this.select(null); this.persist(); }
      this.syncUI(); this.app.dirty = true;
    };
    const props = document.getElementById('drawProps');
    props.innerHTML = DRAW_COLORS.map(c => `<button class="sw" data-color="${c}" style="background:${c}" title="Colour" aria-label="Colour ${c}"></button>`).join('') +
      '<span class="sep"></span>' + [1, 2, 3].map(w => `<button data-width="${w}" title="Line width ${w}"><i style="height:${w + 0.5}px"></i></button>`).join('') +
      '<span class="sep"></span><button data-act="text" title="Edit text">Aa</button><button data-act="dup" title="Duplicate">⧉</button><button data-act="del" title="Delete (Del key)">🗑</button>';
    props.onclick = e => {
      const b = e.target.closest('button'), it = this.selItem(); if (!b || !it) return;
      if (b.dataset.color) { it.color = this.lastColor = b.dataset.color; }
      if (b.dataset.width) { it.width = this.lastWidth = +b.dataset.width; }
      if (b.dataset.act === 'del') { this.remove(it.id); return; }
      if (b.dataset.act === 'text') { this.editText(it); return; }
      if (b.dataset.act === 'dup') {
        const c = JSON.parse(JSON.stringify(it)); c.id = 'd' + Date.now().toString(36);
        const dp = (this.chart.pMax - this.chart.pMin) * 0.03; c.pts.forEach(q => { q.p -= dp; });
        this.add(c); return;
      }
      this.persist(); this.syncProps(); this.app.dirty = true;
    };
    this.syncUI();
  }
  setTool(id) { this.tool = id; if (id !== 'cursor') this.select(null); this.temp = null; this.syncUI(); }
  syncUI() {
    document.querySelectorAll('#drawBar [data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === this.tool));
    const flag = { magnet: this.magnet, keep: this.keep, hide: this.hidden };
    document.querySelectorAll('#drawBar [data-act]').forEach(b => b.classList.toggle('on', !!flag[b.dataset.act]));
    const n = document.querySelector('#drawBar [data-act="clear"]'); if (n) n.title = `Remove all drawings on this symbol (${this.items.length})`;
    this.syncProps();
  }
  syncProps() {
    const el = document.getElementById('drawProps'), it = this.selItem();
    el.classList.toggle('show', !!it);
    if (!it) return;
    el.querySelectorAll('[data-color]').forEach(b => b.classList.toggle('on', b.dataset.color === it.color));
    el.querySelectorAll('[data-width]').forEach(b => b.classList.toggle('on', +b.dataset.width === (it.width || 1)));
    el.querySelector('[data-act="text"]').style.display = it.type === 'text' ? '' : 'none';
  }
}
