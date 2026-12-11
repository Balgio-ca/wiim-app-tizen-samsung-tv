"""Listening history of a WiiM. Standard library only.

Asks the player every 10 s what it plays (read only, nothing is ever sent to control it), notes a title once it
has played for 30 s, and serves the latest ones on GET /history. No cross-site header: a web page cannot read it.
"""
import html
import json
import os
import re
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

WIIM = os.environ.get("WIIM_HOST", "")
PORT = int(os.environ.get("PORT", "8099"))
FILE = os.environ.get("HISTORY_FILE", "/data/history.jsonl")
POLL, MIN_PLAY, KEEP, SERVE = 10, 30, 5000, 400

AVT = "urn:schemas-upnp-org:service:AVTransport:1"
BODY = ('<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" '
        's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body>'
        f'<u:GetInfoEx xmlns:u="{AVT}"><InstanceID>0</InstanceID></u:GetInfoEx></s:Body></s:Envelope>').encode()

lock = threading.Lock()
items = []


def status():
    req = urllib.request.Request(f"http://{WIIM}:49152/upnp/control/rendertransport1", BODY, {
        "Content-Type": 'text/xml; charset="utf-8"', "SOAPACTION": f'"{AVT}#GetInfoEx"'})
    with urllib.request.urlopen(req, timeout=8) as r:
        x = r.read(400_000).decode("utf-8", "replace")

    def tag(name, src):
        m = re.search(rf"<{name}(?:\s[^>]*)?>(.*?)</{name}>", src, re.S)
        return m.group(1).strip() if m else ""

    didl = html.unescape(tag("TrackMetaData", x))

    def field(name):
        return html.unescape(tag(name, didl))[:400]

    return tag("CurrentTransportState", x), {
        "title": field("dc:title"), "artist": field("upnp:artist"), "album": field("upnp:album"),
        "pic": field("upnp:albumArtURI"), "albumId": field("song:albumid"),
        "source": html.unescape(tag("TrackSource", x))[:60],
    }


def load():
    try:
        with open(FILE, encoding="utf-8") as f:
            for line in f:
                try:
                    items.append(json.loads(line))
                except ValueError:
                    pass
    except FileNotFoundError:
        pass
    if len(items) > KEEP:
        del items[:-KEEP]
        tmp = FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            f.writelines(json.dumps(i, ensure_ascii=False) + "\n" for i in items)
        os.replace(tmp, FILE)


def watch():
    key, played, noted, last = None, 0.0, False, time.monotonic()
    failing = False
    while True:
        now = time.monotonic()
        step, last = min(now - last, POLL * 2), now
        try:
            state, t = status()
            if failing:
                print("WiiM answers again", flush=True)
            failing = False
            k = (t["title"], t["artist"], t["album"])
            if k != key:
                key, played, noted = k, 0.0, False
            elif state == "PLAYING":
                played += step
            if not noted and played >= MIN_PLAY and t["title"]:
                noted = True
                t["time"] = int(time.time() - played)
                with lock:
                    # a restart in the middle of a title must not write it twice
                    p = items[-1] if items else None
                    same = p and (p["title"], p["artist"], p["album"]) == k and t["time"] - p["time"] < 600
                    if not same:
                        items.append(t)
                        del items[:-KEEP]
                        with open(FILE, "a", encoding="utf-8") as f:
                            f.write(json.dumps(t, ensure_ascii=False) + "\n")
        except Exception as e:  # player off, network down: try again later
            if not failing:
                print("WiiM not answering:", type(e).__name__, flush=True)
            failing = True
        time.sleep(POLL)


class Handler(BaseHTTPRequestHandler):
    timeout = 15

    def do_GET(self):
        if self.path != "/history":
            self.send_error(404)
            return
        with lock:
            body = json.dumps(items[-SERVE:][::-1], ensure_ascii=False).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    load()
    print(f"history of {WIIM}: {len(items)} titles, port {PORT}", flush=True)
    threading.Thread(target=watch, daemon=True).start()
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
