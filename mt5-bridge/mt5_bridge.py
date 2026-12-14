"""
Pulse Terminal <-> MetaTrader 5 bridge
--------------------------------------
Reads live prices from the MT5 terminal running on THIS computer and serves them to the
Pulse Terminal website at http://127.0.0.1:8777 (only this computer can connect).

It is read-only: it never places, changes or closes orders.

Run:   python mt5_bridge.py
       python mt5_bridge.py --terminal "C:\\Program Files\\MetaTrader 5 EXNESS\\terminal64.exe"
Needs: pip install MetaTrader5   (Windows, with MT5 installed and logged in)
"""
import argparse
import json
import sys
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

try:
    import MetaTrader5 as mt5
except ImportError:
    sys.exit("The MetaTrader5 package is missing. Install it with:  python -m pip install MetaTrader5")

VERSION = "1.0"
TF = {
    "1m": mt5.TIMEFRAME_M1, "5m": mt5.TIMEFRAME_M5, "15m": mt5.TIMEFRAME_M15,
    "1h": mt5.TIMEFRAME_H1, "4h": mt5.TIMEFRAME_H4, "1d": mt5.TIMEFRAME_D1,
}
SITE = Path(__file__).resolve().parent.parent   # the website folder (index.html)
MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
        ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json", ".md": "text/plain; charset=utf-8"}
LOCK = threading.Lock()         # the MetaTrader5 package is not thread-safe
STATE = {"offset": 0, "offset_src": "default", "terminal": None}


def server_offset(symbols):
    """Seconds the broker's server clock is ahead of UTC (MT5 stamps prices in server time).
    Found from a fresh tick: (tick time - real UTC time), rounded to the nearest 30 minutes."""
    now = time.time()
    for s in symbols:
        mt5.symbol_select(s, True)
        t = mt5.symbol_info_tick(s)
        if not t or not t.time:
            continue
        diff = t.time - now
        rounded = round(diff / 1800) * 1800
        if abs(diff - rounded) < 120 and abs(rounded) <= 14 * 3600:
            return int(rounded), s
    return None, None


def detect_offset(extra=None):
    cands = ([extra] if extra else []) + ["BTCUSD", "BTCUSDm", "XAUUSD", "XAUUSDm", "EURUSD", "EURUSDm"]
    vis = mt5.symbols_get() or []
    cands += [s.name for s in vis if s.visible][:40]
    off, src = server_offset(cands)
    if off is not None:
        STATE["offset"], STATE["offset_src"] = off, "auto (" + src + ")"


def rates(symbol, tf, count):
    mt5.symbol_select(symbol, True)
    r = mt5.copy_rates_from_pos(symbol, TF[tf], 0, count)
    if r is None:
        raise ValueError(f"No bars for {symbol}: {mt5.last_error()}")
    off = STATE["offset"]
    return [[int(x["time"] - off) * 1000, float(x["open"]), float(x["high"]), float(x["low"]), float(x["close"]),
             int(x["tick_volume"]), float(x["real_volume"])] for x in r]


def ticks(symbol, since_ms, count):
    mt5.symbol_select(symbol, True)
    off = STATE["offset"]
    if since_ms:
        start = datetime.fromtimestamp(since_ms / 1000 + off, tz=timezone.utc)
        t = mt5.copy_ticks_from(symbol, start, count, mt5.COPY_TICKS_ALL)
    else:
        start = datetime.fromtimestamp(time.time() + off - 3 * 3600, tz=timezone.utc)
        t = mt5.copy_ticks_from(symbol, start, 200000, mt5.COPY_TICKS_ALL)
        if t is not None and len(t) > count:
            t = t[-count:]
    if t is None:
        return []
    out = []
    for x in t:
        ms = int(x["time_msc"]) - off * 1000
        if since_ms and ms <= since_ms:
            continue
        out.append([ms, float(x["bid"]), float(x["ask"]), float(x["last"]), float(x["volume_real"] or x["volume"]), int(x["flags"])])
    return out


def info(symbol):
    mt5.symbol_select(symbol, True)
    s = mt5.symbol_info(symbol)
    if not s:
        raise ValueError(f"Symbol '{symbol}' not found at this broker")
    return {"name": s.name, "description": s.description, "digits": s.digits, "point": s.point,
            "tick_size": s.trade_tick_size or s.point, "spread": s.spread}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):  # keep the console quiet
        pass

    def cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.end_headers()

    def send_json(self, obj, code=200):
        body = json.dumps(obj, separators=(",", ":")).encode()
        self.send_response(code); self.cors()
        self.send_header("Content-Type", "application/json"); self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)

    def serve_site(self, path):
        """Serve the website from the folder above mt5-bridge, so http://127.0.0.1:8777 opens it locally."""
        rel = path.lstrip("/") or "index.html"
        f = (SITE / rel).resolve()
        if SITE not in f.parents and f != SITE or not f.is_file():
            return self.send_json({"error": "not found"}, 404)
        body = f.read_bytes()
        self.send_response(200); self.cors()
        self.send_header("Content-Type", MIME.get(f.suffix.lower(), "application/octet-stream"))
        self.send_header("Cache-Control", "no-cache"); self.send_header("Content-Length", str(len(body)))
        self.end_headers(); self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path); q = {k: v[0] for k, v in parse_qs(u.query).items()}
        if u.path not in ("/status", "/symbols", "/info", "/rates", "/ticks"):
            return self.serve_site(u.path)
        try:
            with LOCK:
                if mt5.terminal_info() is None and not connect():
                    return self.send_json({"error": "MT5 terminal not reachable: " + str(mt5.last_error())}, 503)
                if u.path == "/status":
                    a, ti = mt5.account_info(), mt5.terminal_info()
                    return self.send_json({"ok": True, "bridge": VERSION, "server": a.server if a else None,
                                           "company": ti.company if ti else None, "connected": bool(ti and ti.connected),
                                           "offset": STATE["offset"], "offset_src": STATE["offset_src"]})
                if u.path == "/symbols":
                    vis = [s for s in (mt5.symbols_get() or []) if s.visible]
                    return self.send_json([{"name": s.name, "description": s.description} for s in vis])
                sym = q.get("symbol", "")
                if not sym:
                    return self.send_json({"error": "symbol missing"}, 400)
                if u.path == "/info":
                    return self.send_json(info(sym))
                if u.path == "/rates":
                    tf = q.get("tf", "1m")
                    if tf not in TF:
                        return self.send_json({"error": "bad tf"}, 400)
                    if STATE["offset_src"] == "default":  # market was closed at start-up: try again
                        detect_offset(sym)
                    return self.send_json(rates(sym, tf, max(1, min(5000, int(q.get("count", 1000))))))
                if u.path == "/ticks":
                    return self.send_json(ticks(sym, int(q.get("since", 0) or 0), max(1, min(20000, int(q.get("count", 3000))))))
            self.send_json({"error": "not found"}, 404)
        except ValueError as e:
            self.send_json({"error": str(e)}, 404)
        except Exception as e:  # keep serving
            self.send_json({"error": repr(e)}, 500)


def connect():
    ok = mt5.initialize(STATE["terminal"]) if STATE["terminal"] else mt5.initialize()
    if ok:
        detect_offset()
    return ok


def main():
    ap = argparse.ArgumentParser(description="Serve MT5 prices to the Pulse Terminal website (read-only).")
    ap.add_argument("--port", type=int, default=8777)
    ap.add_argument("--terminal", help="path to terminal64.exe if you run more than one MT5")
    ap.add_argument("--offset-hours", type=float, help="broker server time minus UTC, if auto-detect gets it wrong")
    a = ap.parse_args()
    STATE["terminal"] = a.terminal
    if not connect():
        sys.exit(f"Could not connect to MT5 ({mt5.last_error()}). Open MT5, log in to your account and keep it running. "
                 "If you have more than one MT5, pass --terminal with the path of the one to use.")
    if a.offset_hours is not None:
        STATE["offset"], STATE["offset_src"] = int(a.offset_hours * 3600), "manual"
    acc, ti = mt5.account_info(), mt5.terminal_info()
    print(f"Connected to {ti.company} · server {acc.server if acc else '?'} · {ti.path}")
    print(f"Server time = UTC {STATE['offset'] / 3600:+.1f} h ({STATE['offset_src']})")
    print(f"Bridge running. Open  http://127.0.0.1:{a.port}  in your browser and choose 'MT5 · my broker' as the source.")
    print("(The online site can use it too, if your browser allows access to this PC.)")
    print("Read-only: no orders are ever sent. Press Ctrl+C to stop.")
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), Handler)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        mt5.shutdown()


if __name__ == "__main__":
    main()
