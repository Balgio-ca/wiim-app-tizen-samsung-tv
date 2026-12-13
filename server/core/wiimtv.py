"""WiiM TV server: talks to the WiiM for the TV app. Standard library only.

Finds the WiiM (SSDP, or a fixed address in WIIM_HOST), reads what it plays over UPnP, passes the TV's commands on,
relays the WiiM's HTTP API (HTTPS with a self-signed certificate, which the TV cannot open itself), looks up synced
lyrics on lrclib.net when they are switched on, and serves cover art from players with self-signed certificates.

The TV app talks to it with Socket.IO: this server speaks the small part of that protocol the app uses (Engine.IO 4
over a WebSocket, one namespace), so the app works with it and with WiiM Now Playing alike.
Local network only: never forward its port to the Internet.
"""
import base64
import hashlib
import html
import json
import os
import re
import socket
import ssl
import struct
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import services  # noqa: E402  (sibling module; works when run normally and when loaded by the tests)

VERSION = "1.0.0"
PORT = int(os.environ.get("PORT", "8098"))
WIIM_HOST = os.environ.get("WIIM_HOST", "").strip()
DATA = os.environ.get("DATA_DIR", "/data")
STATE_EVERY, META_EVERY, SCAN_EVERY = 1.0, 4.0, 10.0
GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_FRAME = 65536
AVT = "urn:schemas-upnp-org:service:AVTransport:1"
INSECURE = ssl.create_default_context()
INSECURE.check_hostname = False
INSECURE.verify_mode = ssl.CERT_NONE  # WiiM players and some cover servers use self-signed certificates

lock = threading.RLock()
clients = set()
devices = []  # {"friendlyName", "manufacturer", "modelName", "location", "UDN", "services": {type: controlURL}}
settings = {"location": "", "lyrics": False, "offsetMs": 0}


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def now_ms():
    return int(time.time() * 1000)


# ---- settings kept between restarts ----

def load_settings():
    try:
        with open(os.path.join(DATA, "settings.json"), encoding="utf-8") as f:
            settings.update({k: v for k, v in json.load(f).items() if k in settings})
    except (OSError, ValueError):
        pass


def save_settings():
    try:
        os.makedirs(DATA, exist_ok=True)
        tmp = os.path.join(DATA, "settings.json.tmp")
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(settings, f)
        os.replace(tmp, os.path.join(DATA, "settings.json"))
    except OSError as e:
        log("settings not saved:", e)


# ---- XML ----

def tag(name, src):
    m = re.search(rf"<(?:\w+:)?{name}(?:\s[^>]*)?>(.*?)</(?:\w+:)?{name}>", src, re.S)
    return m.group(1).strip() if m else ""


def children(xml):
    """The child elements of an XML fragment, as {name: text}; a repeated name gives a list. Attributes are dropped."""
    out = {}
    for m in re.finditer(r"<([\w:.-]+)(?:\s[^>]*)?(?:/>|>(.*?)</\1>)", xml, re.S):
        name, value = m.group(1), html.unescape(m.group(2) or "").strip()
        if name in out:
            out[name] = out[name] if isinstance(out[name], list) else [out[name]]
            out[name].append(value)
        else:
            out[name] = value
    return out


def didl_item(didl):
    item = tag("item", didl)
    return children(item) if item else None


# ---- devices ----

def http_get(url, timeout=6, limit=400_000):
    req = urllib.request.Request(url, headers={"User-Agent": "wiim-tv-server/" + VERSION})
    with urllib.request.urlopen(req, timeout=timeout, context=INSECURE) as r:
        return r.read(limit).decode("utf-8", "replace")


def describe(location):
    x = http_get(location)
    base = re.match(r"https?://[^/]+", location).group(0)
    services = {}
    for s in re.findall(r"<service>(.*?)</service>", x, re.S):
        kind, ctrl = tag("serviceType", s), tag("controlURL", s)
        if kind and ctrl:
            services[kind] = urllib.parse.urljoin(base + "/", ctrl)
    return {
        "friendlyName": html.unescape(tag("friendlyName", x)), "manufacturer": html.unescape(tag("manufacturer", x)),
        "modelName": html.unescape(tag("modelName", x)), "location": location, "UDN": tag("UDN", x), "services": services,
    }


def is_wiim(d):
    return re.search(r"linkplay|wiim", d["manufacturer"] + " " + d["modelName"], re.I) is not None


def ssdp_search(wait=3):
    msg = ("M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\n"
           "ST: urn:schemas-upnp-org:device:MediaRenderer:1\r\n\r\n").encode()
    found = set()
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
    try:
        s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 2)
        s.settimeout(0.5)
        s.sendto(msg, ("239.255.255.250", 1900))
        end = time.time() + wait
        while time.time() < end:
            try:
                data, _ = s.recvfrom(4096)
            except socket.timeout:
                continue
            m = re.search(rb"(?im)^location:\s*(\S+)", data)
            if m:
                found.add(m.group(1).decode("ascii", "replace"))
    except OSError as e:
        log("SSDP search failed:", e)
    finally:
        s.close()
    return found


def scan():
    locations = ssdp_search()
    if WIIM_HOST:
        locations.add(f"http://{WIIM_HOST if ':' in WIIM_HOST else WIIM_HOST + ':49152'}/description.xml")
    found = []
    for loc in sorted(locations):
        try:
            d = describe(loc)
        except Exception:
            continue
        if is_wiim(d) and AVT in d["services"]:
            found.append(d)
    with lock:
        devices[:] = found
    return found


def device(loc):
    with lock:
        return next((d for d in devices if d["location"] == loc), None)


def selected():
    """The default WiiM: the one every TV shows unless it chose its own (per-TV choice, beta)."""
    return device(settings["location"])


class Watch:
    """What the server reads from one WiiM, for the TVs that show it."""

    def __init__(self, loc):
        self.loc, self.state, self.metadata, self.lyrics, self.actions = loc, None, None, None, []
        self.last_ok, self.wake, self.thread = 0.0, threading.Event(), None


watches = {}


def info(loc=None):
    loc = loc or settings["location"]
    with lock:
        if loc not in watches:
            watches[loc] = Watch(loc)
        return watches[loc]


def load_actions(loc):
    w, d = info(loc), device(loc)
    if not d or w.actions:
        return
    try:
        scpd = http_get(re.match(r"https?://[^/]+", d["location"]).group(0) + "/upnp/rendertransportSCPD.xml")
        w.actions = sorted(set(re.findall(r"<action>\s*<name>(\w+)</name>", scpd)))
    except Exception:
        w.actions = ["GetInfoEx", "GetTransportInfo"]


def choose(location):
    """Sets the default WiiM, kept between restarts."""
    with lock:
        settings["location"] = location
    save_settings()
    load_actions(location)
    d = device(location)
    if d:
        log("WiiM:", d["friendlyName"], d["location"])
    info(location).wake.set()


def public_device(d):
    return {k: d[k] for k in ("friendlyName", "manufacturer", "modelName", "location", "UDN")} if d else None


def server_settings(loc=None):
    loc = loc or settings["location"]
    sel = public_device(device(loc)) or {"friendlyName": None, "manufacturer": None, "modelName": None, "location": None}
    sel["actions"] = info(loc).actions
    return {
        "selectedDevice": sel,
        "timeouts": {"state": int(STATE_EVERY * 1000), "metadata": int(META_EVERY * 1000), "rescan": int(SCAN_EVERY * 1000)},
        "features": {"lyrics": {"enabled": settings["lyrics"], "offsetMs": settings["offsetMs"]}, "perTv": True},
        "defaultDevice": settings["location"] or None,  # the house's WiiM: a TV without its own default shows it
        "version": {"server": "wiim-tv-server " + VERSION},
    }


# ---- UPnP ----

def soap(d, service, action, args=None, timeout=8):
    url = next((u for k, u in d["services"].items() if k.split(":")[-2] == service), None)
    if not url:
        raise LookupError(service)
    kind = next(k for k in d["services"] if k.split(":")[-2] == service)
    body = "".join(f"<{k}>{html.escape(str(v))}</{k}>" for k, v in (args or {}).items())
    env = ('<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" '
           's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body>'
           f'<u:{action} xmlns:u="{kind}">{body}</u:{action}></s:Body></s:Envelope>').encode()
    req = urllib.request.Request(url, env, {"Content-Type": 'text/xml; charset="utf-8"', "SOAPACTION": f'"{kind}#{action}"'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        x = r.read(1_000_000).decode("utf-8", "replace")
    return children(tag(action + "Response", x))


def read_state(d, w):
    t = soap(d, "AVTransport", "GetTransportInfo", {"InstanceID": 0})
    m = w.metadata or {}
    state = dict(t)
    for k in ("RelTime", "TimeStamp", "TrackDuration", "PlayMedium", "metadataTimeStamp"):
        state[k] = m.get(k)
    state["stateTimeStamp"] = now_ms()
    return state


def read_metadata(d, w):
    r = soap(d, "AVTransport", "GetInfoEx" if "GetInfoEx" in w.actions or not w.actions else "GetPositionInfo",
             {"InstanceID": 0})
    meta = dict(r)
    item = didl_item(r.get("TrackMetaData", ""))
    if item:
        meta["trackMetaData"] = item
    meta["metadataTimeStamp"] = now_ms()
    return meta


def wanted():
    """The WiiM players someone looks at: the default one, and each one a TV chose for itself."""
    with lock:
        locs = {c.follow for c in clients if c.joined and c.follow}
    locs = {loc for loc in locs if device(loc)}
    if settings["location"]:
        locs.add(settings["location"])
    return locs


def watch_loop(w):
    """Reads one WiiM every second (the track every 4 s) while a TV, or the default choice, wants it."""
    last_meta, failing = 0.0, False
    while w.loc in wanted():
        w.wake.wait(STATE_EVERY)
        w.wake.clear()
        d = device(w.loc)
        if not d:
            break
        now = time.time()
        try:
            before = (w.state or {}).get("CurrentTransportState")
            if now - last_meta >= META_EVERY or before == "TRANSITIONING":
                last_meta = now
                meta = read_metadata(d, w)
                old = w.metadata or {}
                w.metadata = meta
                emit_to(w.loc, "metadata", meta)
                if title_of(meta) != title_of(old):
                    lyrics_for(meta, w.loc)
            w.state = read_state(d, w)
            emit_to(w.loc, "state", w.state)
            w.last_ok = time.time()
            if failing:
                log(d["friendlyName"], "answers again")
            failing = False
        except Exception as e:
            if not failing:
                log(d["friendlyName"], "not answering:", type(e).__name__)
            failing = True
    with lock:
        w.thread = None


def poller():
    last_scan = 0.0
    while True:
        if not selected() and time.time() - last_scan > SCAN_EVERY:
            last_scan = time.time()
            found = scan()
            emit_all("devices-get", [public_device(x) for x in found])
            if found and not selected():
                pick = next((x for x in found if WIIM_HOST and WIIM_HOST in x["location"]), found[0])
                choose(pick["location"])
                for c in followers(pick["location"]):
                    push_device(c)
        for loc in wanted():
            w = info(loc)
            with lock:
                if w.thread is None and device(loc):
                    w.thread = threading.Thread(target=watch_loop, args=(w,), daemon=True)
                    w.thread.start()
        time.sleep(1)


def title_of(meta):
    item = (meta or {}).get("trackMetaData") or {}
    return (item.get("dc:title"), item.get("upnp:artist"))


def device_action(name, loc=None):
    loc = loc or settings["location"]
    d = device(loc)
    if not d or name not in ("Play", "Pause", "Stop", "Next", "Previous"):
        return None
    args = {"InstanceID": 0, "Speed": 1} if name == "Play" else {"InstanceID": 0}
    try:
        result = soap(d, "AVTransport", name, args)
    except Exception as e:
        result = {"error": type(e).__name__}
    threading.Timer(0.25, info(loc).wake.set).start()
    return result


def device_api(cmd, loc=None):
    d = device(loc or settings["location"])
    if not d or not isinstance(cmd, str) or len(cmd) > 500:
        return None
    host = urllib.parse.urlparse(d["location"]).hostname
    try:
        text = http_get(f"https://{host}/httpapi.asp?command=" + urllib.parse.quote(cmd, safe=":"), timeout=8)
    except Exception:
        return None
    try:
        return json.loads(text)
    except ValueError:
        return text


# ---- a service's own library and search (keys stay on this machine; see services.py) ----

def wiim_account(d, source):
    """The account keys the WiiM holds for a service. Read fresh each time; never stored or logged."""
    args = {"AccountSource": source, "Version": "2"} if source == "Tidal" else {"AccountSource": source, "RefreshToken": ""}
    try:
        res = soap(d, "PlayQueue", "GetUserInfo", args)
    except Exception:
        return {}
    result = services.parse_result_text(res.get("Result", "")) if isinstance(res, dict) else None
    return services.creds_from_result(source, result)


def service_fetch(source, kind, query=""):
    spec = services.SERVICES.get(source)
    d = selected()
    if not spec or not d:
        return {"items": [], "error": "unavailable"}
    if kind != "search" or "search_url" not in spec:
        return {"items": [], "error": "unsupported"}
    if not query.strip():
        return {"items": []}
    creds = wiim_account(d, source)
    if not creds:
        return {"items": [], "error": "signin"}
    try:
        data = json.loads(http_get(spec["search_url"](creds, query), timeout=8))
    except Exception:
        return {"items": [], "error": "fetch"}
    return {"items": spec["parse"](data)}


_caps_cache = {"at": 0.0, "value": None}


def service_caps():
    """Which services this WiiM is signed in to and we can search. Cached briefly (one SOAP call each)."""
    if _caps_cache["value"] is not None and time.time() - _caps_cache["at"] < 30:
        return _caps_cache["value"]
    d = selected()
    out = {"search": []}
    if d:
        for source, spec in services.SERVICES.items():
            if "search_url" in spec and wiim_account(d, source):
                out["search"].append(source)
    _caps_cache.update(at=time.time(), value=out)
    return out


# ---- lyrics (lrclib.net, only when switched on) ----

lyrics_cache = {}


def lyrics_for(meta, loc=None):
    loc = loc or settings["location"]
    item = (meta or {}).get("trackMetaData") or {}
    title, artist = item.get("dc:title") or "", item.get("upnp:artist") or ""
    if not settings["lyrics"] or not title:
        return
    key = (title.lower(), artist.lower())
    signature = {"trackName": title, "artistName": artist, "albumName": item.get("upnp:album") or ""}

    def work():
        if key in lyrics_cache:
            state = dict(lyrics_cache[key], signature=signature)
        else:
            q = urllib.parse.urlencode({"track_name": title, "artist_name": artist, "album_name": signature["albumName"]})
            try:
                found = json.loads(http_get("https://lrclib.net/api/get?" + q, timeout=10))
                state = {"status": "ok" if found.get("syncedLyrics") else "not_synced", "payload": found}
            except urllib.error.HTTPError as e:
                state = {"status": "not_found" if e.code == 404 else "error", "payload": None}
                if e.code == 404:  # no exact match: a wider search, keeping the first result with synced lyrics
                    try:
                        q2 = urllib.parse.urlencode({"track_name": title, "artist_name": artist})
                        hit = next((r for r in json.loads(http_get("https://lrclib.net/api/search?" + q2, timeout=10))
                                    if r.get("syncedLyrics")), None)
                        if hit:
                            state = {"status": "ok", "payload": hit}
                    except Exception:
                        pass
            except Exception:
                state = {"status": "error", "payload": None}
            if state["status"] != "error":
                lyrics_cache[key] = state
                if len(lyrics_cache) > 500:
                    lyrics_cache.pop(next(iter(lyrics_cache)))
            state = dict(state, signature=signature)
        state["trackKey"] = "|".join(key)
        w = info(loc)
        if title_of(w.metadata) == (title, item.get("upnp:artist")):
            w.lyrics = state
            emit_to(loc, "lyrics-get", state)

    threading.Thread(target=work, daemon=True).start()


# ---- Socket.IO (Engine.IO 4 over a WebSocket) ----

def send_frame(sock, payload, opcode=0x1):
    head = bytes([0x80 | opcode])
    n = len(payload)
    if n < 126:
        head += bytes([n])
    elif n < 65536:
        head += bytes([126]) + struct.pack(">H", n)
    else:
        head += bytes([127]) + struct.pack(">Q", n)
    sock.sendall(head + payload)


def read_exact(sock, n):
    buf = b""
    while len(buf) < n:
        part = sock.recv(n - len(buf))
        if not part:
            raise ConnectionError("closed")
        buf += part
    return buf


def read_frame(sock):
    b0, b1 = read_exact(sock, 2)
    opcode, masked, n = b0 & 0x0F, b1 & 0x80, b1 & 0x7F
    if n == 126:
        n = struct.unpack(">H", read_exact(sock, 2))[0]
    elif n == 127:
        n = struct.unpack(">Q", read_exact(sock, 8))[0]
    if n > MAX_FRAME:
        raise ConnectionError("frame too large")
    mask = read_exact(sock, 4) if masked else b"\0\0\0\0"
    return opcode, bytes(c ^ mask[i % 4] for i, c in enumerate(read_exact(sock, n)))


class Client:
    def __init__(self, sock):
        self.sock, self.send_lock, self.joined = sock, threading.Lock(), False
        self.follow = None  # the WiiM this TV chose for itself (beta); None: the default one

    def raw(self, text):
        with self.send_lock:
            send_frame(self.sock, text.encode())

    def emit(self, event, *args):
        self.raw("42" + json.dumps([event, *args], ensure_ascii=False, separators=(",", ":")))


def device_of(c):
    return c.follow if c.follow and device(c.follow) else settings["location"]


def followers(loc):
    with lock:
        return [c for c in clients if c.joined and device_of(c) == loc]


def send_to(targets, event, *args):
    for c in targets:
        try:
            c.emit(event, *args)
        except OSError:
            pass


def emit_to(loc, event, *args):
    send_to(followers(loc), event, *args)


def emit_all(event, *args):
    with lock:
        targets = [c for c in clients if c.joined]
    send_to(targets, event, *args)


def push_device(c):
    """Everything a TV needs after it switches WiiM: the settings, then what that WiiM plays."""
    loc = device_of(c)
    w = info(loc)
    try:
        c.emit("server-settings", server_settings(loc))
        if w.state:
            c.emit("state", w.state)
        if w.metadata:
            c.emit("metadata", w.metadata)
        if settings["lyrics"] and w.lyrics:
            c.emit("lyrics-get", w.lyrics)
    except OSError:
        pass
    w.wake.set()


def on_event(c, event, args):
    arg = args[0] if args else None
    loc = device_of(c)
    if event == "server-settings":
        c.emit("server-settings", server_settings(loc))
    elif event == "device-api":
        if isinstance(arg, str):
            threading.Thread(target=lambda: emit_to(loc, "device-api", arg, device_api(arg, loc)), daemon=True).start()
    elif event == "device-action":
        if isinstance(arg, str):
            threading.Thread(target=lambda: emit_to(loc, "device-action", arg, device_action(arg, loc)), daemon=True).start()
    elif event == "lyrics-get":
        if settings["lyrics"] and info(loc).lyrics:
            c.emit("lyrics-get", info(loc).lyrics)
    elif event == "lyrics-settings":
        ly = ((arg or {}).get("features") or {}).get("lyrics") or {} if isinstance(arg, dict) else {}
        if isinstance(ly.get("enabled"), bool):
            settings["lyrics"] = ly["enabled"]
        if isinstance(ly.get("offsetMs"), (int, float)):
            settings["offsetMs"] = max(-10000, min(10000, int(ly["offsetMs"])))
        save_settings()
        with lock:
            targets = [x for x in clients if x.joined]
        for x in targets:
            send_to([x], "server-settings", server_settings(device_of(x)))
        if settings["lyrics"]:
            for one in wanted():
                lyrics_for(info(one).metadata, one)
    elif event == "devices-get":
        c.emit("devices-get", [public_device(d) for d in devices])
    elif event == "devices-refresh":
        emit_all("devices-refresh", "Scanning for devices...")
        threading.Thread(target=lambda: emit_all("devices-get", [public_device(d) for d in scan()]), daemon=True).start()
    elif event == "device-set":
        # the old way: changes the default WiiM, for every TV that did not choose its own
        if isinstance(arg, str) and device(arg):
            choose(arg)
            for x in followers(arg):
                send_to([x], "device-set", server_settings(arg)["selectedDevice"])
                push_device(x)
    elif event == "wtv-api":
        # a sound or subwoofer setting for one WiiM the TV names, without showing it; the reply goes to that TV only
        if isinstance(arg, dict) and isinstance(arg.get("cmd"), str) and device(arg.get("location") or ""):
            target, cmd = arg["location"], arg["cmd"]

            def work():
                result = device_api(cmd, target)
                try:
                    c.emit("device-api", cmd, result)
                except OSError:
                    pass

            threading.Thread(target=work, daemon=True).start()
    elif event == "wtv-follow":
        # beta: this TV shows its own WiiM (None or "" goes back to the default one); other TVs do not move
        if arg in (None, ""):
            c.follow = None
        elif isinstance(arg, str) and device(arg):
            c.follow = arg
            load_actions(arg)
        else:
            return
        push_device(c)


def session(sock):
    c = Client(sock)
    sid = uuid.uuid4().hex[:20]
    c.raw("0" + json.dumps({"sid": sid, "upgrades": [], "pingInterval": 25000, "pingTimeout": 20000, "maxPayload": MAX_FRAME}))
    with lock:
        clients.add(c)
    stop = threading.Event()

    def ping():
        while not stop.wait(25):
            try:
                c.raw("2")
            except OSError:
                return

    threading.Thread(target=ping, daemon=True).start()
    sock.settimeout(60)
    try:
        while True:
            opcode, data = read_frame(sock)
            if opcode == 0x8:
                break
            if opcode == 0x9:
                with c.send_lock:
                    send_frame(sock, data, 0xA)
                continue
            if opcode != 0x1:
                continue
            text = data.decode("utf-8", "replace")
            if text == "2":
                c.raw("3")
            elif text.startswith("40"):
                c.joined = True
                c.raw("40" + json.dumps({"sid": uuid.uuid4().hex[:20]}))
                w = info(device_of(c))
                if w.state:
                    c.emit("state", w.state)
                if w.metadata:
                    c.emit("metadata", w.metadata)
            elif text.startswith("41"):
                break
            elif text.startswith("42"):
                try:
                    msg = json.loads(text[2:])
                except ValueError:
                    continue
                if isinstance(msg, list) and msg and isinstance(msg[0], str):
                    on_event(c, msg[0], msg[1:])
    except (OSError, ConnectionError, ValueError):
        pass
    finally:
        stop.set()
        with lock:
            clients.discard(c)


# ---- HTTP ----

# ---- the status page: plain words first, the details for those who want them ----

FIRE_DIR = os.environ.get("FIRE_DIR", "")
T = {
    "fr": {
        "title": "Serveur WiiM TV", "ok": "Tout fonctionne.", "warn": "Presque prêt : regarde les points en orange.",
        "wiim": "WiiM", "wiim_ok": "Trouvé : {name} ({model}). Il répond.", "wiim_slow": "Trouvé : {name}, mais il ne répond pas en ce moment. Vérifie qu'il est allumé et branché au réseau.",
        "wiim_none": "Aucun WiiM trouvé pour l'instant. Vérifie qu'il est allumé et sur le même réseau. Sur Mac ou Windows, ajoute son adresse IP dans WIIM_HOST.",
        "playing": "En cours : {title}", "choose": "Plusieurs WiiM sont sur ton réseau. Choisis celui que la télé montre :", "search": "Chercher encore",
        "tv": "Télé", "tv_ok": "{n} télé connectée.", "tv_many": "{n} télés connectées.",
        "tv_none": "Aucune télé connectée. Ouvre WiiM TV sur la télé : elle trouve ce serveur toute seule. Sinon, entre cette adresse : {ip}",
        "tv_none_hidden": "Aucune télé connectée. Ouvre WiiM TV sur la télé et entre l'adresse IP de cet ordinateur sur ton réseau (Docker la cache ici).",
        "fire": "Vidéo du foyer", "fire_ready": "Prête.", "fire_dl": "Téléchargement : {done} %. Le mode foyer marchera à la fin.",
        "fire_off": "Désactivée (FIRE_VIDEO=off).", "fire_failed": "Le téléchargement a échoué. Redémarre le serveur pour réessayer.",
        "fire_wait": "En préparation.", "history": "Historique", "history_ok": "En marche, {n} titres notés.", "history_one": "En marche, 1 titre noté.", "history_wait": "Démarre dès que le WiiM est trouvé.",
        "visual": "Visualiseur", "visual_ok": "Prêt. Téléphones connectés : {n}.", "visual_none": "Pas encore prêt.",
        "lyrics": "Paroles", "lyrics_on": "Activées (lrclib.net).", "lyrics_off": "Désactivées. La télé les active dans Réglages.",
        "advanced": "Avancé", "never": "Ce serveur est fait pour ton réseau local. N'ouvre jamais ses ports sur Internet.",
    },
    "en": {
        "title": "WiiM TV server", "ok": "Everything works.", "warn": "Almost ready: look at the orange dots.",
        "wiim": "WiiM", "wiim_ok": "Found: {name} ({model}). It answers.", "wiim_slow": "Found: {name}, but it does not answer right now. Check that it is on and connected to the network.",
        "wiim_none": "No WiiM found yet. Check that it is on and on the same network. On Mac or Windows, put its IP address in WIIM_HOST.",
        "playing": "Now playing: {title}", "choose": "There are several WiiM players on your network. Choose the one the TV shows:", "search": "Search again",
        "tv": "TV", "tv_ok": "{n} TV connected.", "tv_many": "{n} TVs connected.",
        "tv_none": "No TV connected. Open WiiM TV on the TV: it finds this server by itself. If not, enter this address: {ip}",
        "tv_none_hidden": "No TV connected. Open WiiM TV on the TV and enter this computer's IP address on your network (Docker hides it here).",
        "fire": "Fireplace video", "fire_ready": "Ready.", "fire_dl": "Downloading: {done} %. The fireplace mode works once it is done.",
        "fire_off": "Turned off (FIRE_VIDEO=off).", "fire_failed": "The download failed. Restart the server to try again.",
        "fire_wait": "Getting ready.", "history": "History", "history_ok": "Running, {n} titles noted.", "history_one": "Running, 1 title noted.", "history_wait": "Starts once the WiiM is found.",
        "visual": "Visualizer", "visual_ok": "Ready. Phones connected: {n}.", "visual_none": "Not ready yet.",
        "lyrics": "Lyrics", "lyrics_on": "On (lrclib.net).", "lyrics_off": "Off. The TV turns them on in Settings.",
        "advanced": "Advanced", "never": "This server is made for your home network. Never open its ports to the Internet.",
    },
}


def lan_ip():
    """This machine's address on the home network, the one the TV uses; None when Docker hides it."""
    if os.environ.get("SERVER_IP"):
        return os.environ["SERVER_IP"]
    d = selected()
    target = urllib.parse.urlparse(d["location"]).hostname if d else "192.168.1.1"
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect((target, 9))  # sends nothing: only picks the route
        ip = s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()
    # Docker's own bridge network (not host networking, as on Mac and Windows): not an address the TV can use
    return None if re.match(r"172\.(1[7-9]|2\d|3[01])\.", ip) and os.path.exists("/.dockerenv") else ip


def local_json(port, path):
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=1.5) as r:
            return json.loads(r.read(2_000_000))
    except Exception:
        return None


def status():
    d = selected()
    w = info()
    item = ((w.metadata or {}).get("trackMetaData") or {}) if d else {}
    fire = {"state": "wait", "done": 0}
    if FIRE_DIR:
        if os.path.isfile(os.path.join(FIRE_DIR, "fire.mp4")):
            fire = {"state": "ready", "done": 100}
        else:
            try:
                with open(os.path.join(FIRE_DIR, ".download.json"), encoding="utf-8") as f:
                    fire = json.load(f)
            except (OSError, ValueError):
                pass
    hist = local_json(8099, "/history")
    vis = local_json(8101, "/health")
    with lock:
        tvs = sum(1 for c in clients if c.joined)
    return {
        "version": VERSION, "ip": lan_ip(), "port": PORT, "wiim_host_setting": WIIM_HOST or None,
        "wiim": public_device(d), "answering": bool(d) and time.time() - w.last_ok < 15,
        "devices": [public_device(x) for x in devices],
        "playing": " - ".join(x for x in (item.get("dc:title"), item.get("upnp:artist")) if x) or None,
        "tvs": tvs, "fire": fire, "history": len(hist) if isinstance(hist, list) else None,
        "visual": vis, "lyrics": settings["lyrics"],
    }


def page(lang):
    t, s = T[lang], status()
    e = html.escape

    def row(ok, name, text):
        color = {True: "#2f9e57", False: "#e08a1e", None: "#9a958f"}[ok]
        return f'<div class="row"><span class="dot" style="background:{color}"></span><div><b>{e(name)}</b><p>{text}</p></div></div>'

    rows, problems = [], 0
    if s["wiim"] and s["answering"]:
        wtext = e(t["wiim_ok"].format(name=s["wiim"]["friendlyName"], model=s["wiim"]["modelName"]))
        if s["playing"]:
            wtext += "<br>" + e(t["playing"].format(title=s["playing"]))
        rows.append(row(True, t["wiim"], wtext))
    else:
        problems += 1
        msg = t["wiim_slow"].format(name=s["wiim"]["friendlyName"]) if s["wiim"] else t["wiim_none"]
        rows.append(row(False, t["wiim"], e(msg)))
    if len(s["devices"]) > 1:
        buttons = "".join(
            f'<form method="post" action="/select"><input type="hidden" name="location" value="{e(x["location"])}">'
            f'<button class="{"on" if s["wiim"] and x["location"] == s["wiim"]["location"] else ""}">'
            f'{e(x["friendlyName"] or "?")} <small>{e(x["modelName"])}</small></button></form>' for x in s["devices"])
        rows.append(f'<div class="pick"><p>{e(t["choose"])}</p>{buttons}</div>')
    if s["tvs"]:
        rows.append(row(True, t["tv"], e((t["tv_ok"] if s["tvs"] == 1 else t["tv_many"]).format(n=s["tvs"]))))
    else:
        problems += 1
        rows.append(row(False, t["tv"], e(t["tv_none"]).replace("{ip}", f"<code>{e(s['ip'])}</code>") if s["ip"]
                        else e(t["tv_none_hidden"])))
    f = s["fire"]
    fire_text = {"ready": t["fire_ready"], "downloading": t["fire_dl"].format(done=f.get("done", 0)),
                 "off": t["fire_off"], "failed": t["fire_failed"]}.get(f.get("state"), t["fire_wait"])
    rows.append(row({"ready": True, "off": None, "failed": False}.get(f.get("state"), None), t["fire"], e(fire_text)))
    rows.append(row(True if s["history"] is not None else None, t["history"],
                    e((t["history_one"] if s["history"] == 1 else t["history_ok"].format(n=s["history"]))
                      if s["history"] is not None else t["history_wait"])))
    vis = s["visual"]
    rows.append(row(True if vis else None, t["visual"],
                    e(t["visual_ok"].format(n=vis.get("phones", 0)) if vis else t["visual_none"])))
    rows.append(row(True if s["lyrics"] else None, t["lyrics"], e(t["lyrics_on"] if s["lyrics"] else t["lyrics_off"])))
    advanced = (f'<details><summary>{e(t["advanced"])}</summary><table>'
                f'<tr><td>Version</td><td>{e(VERSION)}</td></tr>'
                f'<tr><td>Server address</td><td><code>{e(s["ip"] or "hidden by Docker: set SERVER_IP")}</code></td></tr>'
                f'<tr><td>Ports</td><td>8098 app · 8099 history · 8097 fire · 8101 visualizer · 8102 phone (HTTPS)</td></tr>'
                f'<tr><td>WiiM</td><td>{e(s["wiim"]["location"]) if s["wiim"] else "-"}</td></tr>'
                f'<tr><td>WIIM_HOST</td><td>{e(s["wiim_host_setting"] or "(automatic)")}</td></tr>'
                f'<tr><td>Data</td><td><code>/data</code> (settings, history, certificate, fireplace video)</td></tr>'
                f'<tr><td>Machine-readable</td><td><a href="/status.json">/status.json</a> · <a href="/health">/health</a></td></tr>'
                f'</table><form method="post" action="/scan"><button>{e(t["search"])}</button></form>'
                f'<p class="note">{e(t["never"])}</p></details>')
    head = t["ok"] if not problems else t["warn"]
    return f"""<!DOCTYPE html><html lang="{lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>{e(t["title"])}</title><style>
body{{font:17px/1.45 system-ui,-apple-system,sans-serif;background:#f6f1ea;color:#1d1a17;margin:0}}
main{{max-width:640px;margin:0 auto;padding:40px 20px}}h1{{font-size:28px;margin:0 0 4px}}
.lead{{color:#5b554e;margin:0 0 24px}}.row{{display:flex;gap:14px;background:#fff;border-radius:12px;padding:14px 16px;margin:0 0 10px;box-shadow:0 1px 2px rgba(0,0,0,.06)}}
.dot{{flex:none;width:12px;height:12px;border-radius:50%;margin-top:6px}}.row b{{display:block}}.row p{{margin:2px 0 0;color:#4a443e}}
.pick{{background:#fff;border-radius:12px;padding:14px 16px;margin:0 0 10px}}.pick p{{margin:0 0 8px}}.pick form{{display:inline}}
button{{font:inherit;padding:8px 14px;margin:4px 6px 4px 0;border:1px solid #d6cfc6;border-radius:8px;background:#fff;cursor:pointer}}
button.on{{background:#1d1a17;color:#fff;border-color:#1d1a17}}code{{background:#efe8de;padding:1px 6px;border-radius:5px}}
details{{margin-top:24px}}summary{{cursor:pointer;color:#5b554e}}table{{border-collapse:collapse;margin:10px 0;font-size:15px}}
td{{padding:5px 12px 5px 0;vertical-align:top}}td:first-child{{color:#7a736b;white-space:nowrap}}.note{{font-size:14px;color:#7a736b}}
</style></head><body><main><h1>{e(t["title"])}</h1><p class="lead">{e(head)}</p>{"".join(rows)}{advanced}</main>
<script>setInterval(function(){{if(!document.querySelector("details[open]"))location.reload()}},10000)</script></body></html>"""


class Handler(BaseHTTPRequestHandler):
    server_version = "wiim-tv-server"
    protocol_version = "HTTP/1.1"
    timeout = 70

    def log_message(self, *a):
        pass

    def reply(self, code, kind, body, extra=None):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(url.query)
        if url.path.rstrip("/") == "/socket.io":
            if self.headers.get("Upgrade", "").lower() == "websocket":
                return self.upgrade()
            # the TV's first-start probe asks with polling; this server only takes WebSockets after that
            body = ("0" + json.dumps({"sid": uuid.uuid4().hex[:20], "upgrades": ["websocket"], "pingInterval": 25000,
                                      "pingTimeout": 20000, "maxPayload": MAX_FRAME})).encode()
            return self.reply(200, "text/plain; charset=UTF-8", body, {"Access-Control-Allow-Origin": "*"})
        if url.path == "/health":
            d = selected()
            body = json.dumps({"ok": True, "version": VERSION, "wiim": d["friendlyName"] if d else None,
                               "host": urllib.parse.urlparse(d["location"]).hostname if d else None,
                               "answering": info().state is not None, "tvs": len(clients)}).encode()
            return self.reply(200, "application/json", body)
        if url.path == "/proxy-art":
            return self.art((q.get("url") or [""])[0])
        if url.path == "/status.json":
            return self.reply(200, "application/json", json.dumps(status()).encode())
        if url.path == "/services.json":
            return self.reply(200, "application/json", json.dumps(service_caps()).encode(),
                              {"Access-Control-Allow-Origin": "*"})
        if url.path.startswith("/service/"):
            parts = url.path.strip("/").split("/")
            source = {"qobuz": "Qobuz", "tidal": "Tidal"}.get(parts[1].lower()) if len(parts) == 3 else None
            kind = parts[2] if len(parts) == 3 else ""
            if source and kind == "search":
                query = (q.get("q") or [""])[0][:200]
                body = json.dumps(service_fetch(source, kind, query)).encode()
                return self.reply(200, "application/json", body, {"Access-Control-Allow-Origin": "*"})
            return self.reply(404, "text/plain", b"not found")
        if url.path == "/":
            lang = "fr" if self.headers.get("Accept-Language", "").lower().startswith("fr") else "en"
            lang = (q.get("lang") or [lang])[0] if (q.get("lang") or [""])[0] in T else lang
            return self.reply(200, "text/html; charset=utf-8", page(lang).encode())
        self.reply(404, "text/plain", b"not found")

    def do_POST(self):
        n = min(int(self.headers.get("Content-Length", "0") or 0), 4096)
        form = urllib.parse.parse_qs(self.rfile.read(n).decode("utf-8", "replace"))
        origin = self.headers.get("Origin")
        if origin and urllib.parse.urlparse(origin).netloc != self.headers.get("Host"):
            return self.reply(403, "text/plain", b"forbidden")  # only this page may change the choice
        if self.path == "/select":
            loc = (form.get("location") or [""])[0]
            if any(d["location"] == loc for d in devices):
                choose(loc)
                for c in followers(loc):
                    push_device(c)
        elif self.path == "/scan":
            scan()
        self.reply(303, "text/plain", b"", {"Location": "/"})

    def art(self, target):
        u = urllib.parse.urlparse(target)
        if u.scheme not in ("http", "https") or not u.hostname:
            return self.reply(400, "text/plain", b"bad url")
        try:
            req = urllib.request.Request(target, headers={"User-Agent": "wiim-tv-server/" + VERSION})
            with urllib.request.urlopen(req, timeout=10, context=INSECURE) as r:
                kind = r.headers.get("Content-Type", "")
                body = r.read(8_000_001)
        except Exception:
            return self.reply(502, "text/plain", b"no image")
        if not kind.startswith("image/") and body[:3] != b"\xff\xd8\xff" and body[:8] != b"\x89PNG\r\n\x1a\n":
            return self.reply(415, "text/plain", b"not an image")
        if len(body) > 8_000_000:
            return self.reply(413, "text/plain", b"too large")
        if not kind.startswith("image/"):
            kind = "image/png" if body[:4] == b"\x89PNG" else "image/jpeg"
        self.reply(200, kind, body, {"Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=86400"})

    def upgrade(self):
        key = self.headers.get("Sec-WebSocket-Key", "")
        accept = base64.b64encode(hashlib.sha1((key + GUID).encode()).digest()).decode()
        self.send_response(101)
        self.send_header("Upgrade", "websocket")
        self.send_header("Connection", "Upgrade")
        self.send_header("Sec-WebSocket-Accept", accept)
        self.end_headers()
        self.wfile.flush()
        session(self.connection)
        self.close_connection = True


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    load_settings()
    log(f"WiiM TV server {VERSION} on port {PORT}" + (f", WiiM at {WIIM_HOST}" if WIIM_HOST else ", looking for the WiiM"))
    found = scan()
    log("found:", ", ".join(d["friendlyName"] for d in found) or "no WiiM yet")
    if found:
        loc = settings["location"] if any(d["location"] == settings["location"] for d in found) else None
        loc = loc or next((d["location"] for d in found if WIIM_HOST and WIIM_HOST in d["location"]), found[0]["location"])
        choose(loc)
    threading.Thread(target=poller, daemon=True).start()
    Server(("0.0.0.0", PORT), Handler).serve_forever()


if __name__ == "__main__":
    main()
