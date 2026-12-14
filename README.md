# Pulse Terminal

A browser trading terminal: candlesticks, **footprint**, **volume profile**, **order flow** (delta, CVD, big trades, imbalances), **Smart Money Concepts**, and 20+ classic indicators. It's plain HTML, CSS and JavaScript with no build step and no server, so it runs on **GitHub Pages** as it is.

## What's inside

| Area | Features |
|---|---|
| Chart | Canvas candlesticks, zoom (wheel / pinch), pan (drag), crosshair, price-axis scaling, live countdown to bar close |
| Footprint | Bid × Ask volume per price row, diagonal imbalance (default 3:1), stacked imbalances, per-bar POC, auto row size on zoom |
| Order flow | Volume Profile (POC / VAH / VAL, 70% value area), Delta, CVD, big-trade bubbles (top 1% by size), live trade tape |
| SMC | Swings (HH/HL/LH/LL), BOS & CHoCH, Order Blocks (grey when mitigated), Fair Value Gaps, EQH/EQL, liquidity sweeps, Premium/Discount |
| On-price indicators | EMA ×2, SMA ×2, VWAP ±1σ, Bollinger Bands, Keltner, Donchian, Ichimoku Cloud, SuperTrend, Parabolic SAR |
| Pane indicators | Volume, Delta, CVD, RSI, MACD, Stochastic, ATR, ADX/DMI, CCI, MFI, Williams %R, OBV |
| Insights panel | Signal summary across indicators, market structure, nearest OB/FVG, order-flow stats |
| Personalise | Dark / Dim / Light theme, Green-Red, Blue-Orange (colour-blind safe) or Teal-Pink candles, your own name in the header, settings saved in the browser |

## Data sources

- **MT5 (your broker)**: run the read-only bridge in [`mt5-bridge/`](mt5-bridge/) on the Windows PC where MT5 is open (`start-bridge.bat`, needs Python). It opens `http://127.0.0.1:8777` with your broker's exact candles and ticks; your Market Watch symbols appear in the symbol list. Several MT5s open? Use `--terminal "C:\Program Files\MetaTrader 5 EXNESS\terminal64.exe"` (or `start-bridge-exness.bat`). The bridge never sends orders.

- **Binance (live crypto)**: free public market data straight from the browser (no API key). BTC, ETH, SOL, PAXG (gold-backed) and others, or type any Binance spot symbol. Footprint rows exist only for bars built from recent or live trades, so footprint works best on **1m**.
- **Demo market (offline)**: simulated Gold / Nasdaq / S&P / EURUSD / BTC so the site always shows something. If Binance can't be reached, the site switches to demo automatically.

> MetaTrader 5 and CME futures (shown in the video) need a backend server with your broker or data-vendor login. GitHub Pages can only host static files, so those two are not included.

## Run it on your computer

Open `index.html` by double-clicking it, or, better, serve the folder:

```powershell
python -m http.server 8000
```

Then open http://localhost:8000.

## Put it on GitHub Pages

1. Create a new **public** repository on github.com (for example `trading-terminal`).
2. Upload the **contents** of this folder (`index.html`, `css/`, `js/`, `assets/`, `.nojekyll`, `README.md`) to the root of the repo. You can drag and drop them in **Add file → Upload files**, or use git:

   ```powershell
   git init
   git add .
   git commit -m "Pulse Terminal"
   git branch -M main
   git remote add origin https://github.com/<your-username>/trading-terminal.git
   git push -u origin main
   ```

3. In the repo go to **Settings → Pages**. Set **Source: Deploy from a branch**, **Branch: `main`**, folder **`/ (root)`**, then click Save.
4. After about a minute the site is live at `https://<your-username>.github.io/trading-terminal/`.

## Customise

- **Name**: ⚙ Settings → "Name shown in the header" (saved per browser). To change the default for everyone, edit `brand` in `js/app.js` (`DEFAULTS`) and the `<title>` in `index.html`.
- **Logo**: replace `assets/logo.svg`.
- **Default indicators**: the `DEFAULTS.ind` block in `js/app.js`.
- **Symbols**: `BINANCE_SYMBOLS` and `DEMO_SYMBOLS` in `js/data.js`.

## Files

```
index.html          page layout
css/style.css       themes and layout
js/indicators.js    all technical indicators (pure functions)
js/smc.js           Smart Money Concepts engine
js/data.js          bar/footprint builder, Binance + demo data providers
js/chart.js         canvas chart engine
js/app.js           settings, toolbar, indicator menu, insights / tape panel
```

---
For education only. Nothing here is financial advice. Trading involves risk of loss.
