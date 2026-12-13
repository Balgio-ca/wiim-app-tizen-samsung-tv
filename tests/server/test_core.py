"""Tests of server/core (wiimtv.py, fire.py) against a fake WiiM. Standard library only:
python3 -m unittest discover tests/server"""
import base64
import importlib.util
import json
import os
import socket
import struct
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")


def load(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(ROOT, "server", "core", name + ".py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


wiimtv = load("wiimtv")
fire = load("fire")
services = load("services")

AVT = "urn:schemas-upnp-org:service:AVTransport:1"
DIDL = ('<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/">'
        '<item id="0"><dc:title>Say &quot;Hi&quot; &amp; Go</dc:title><upnp:artist>The Band</upnp:artist>'
        '<upnp:album>First</upnp:album><upnp:albumArtURI>http://x/cover.jpg</upnp:albumArtURI>'
        '<song:bitrate>1411</song:bitrate></item></DIDL-Lite>')


def escape(x):
    return x.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


class FakeWiim(BaseHTTPRequestHandler):
    calls = []
    name, didl = "Test Room", DIDL

    def log_message(self, *a):
        pass

    def send(self, body, kind="text/xml"):
        body = body.encode()
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/description.xml":
            return self.send(
                f"<root><device><friendlyName>{self.name}</friendlyName><manufacturer>Linkplay Technology Inc.</manufacturer>"
                "<modelName>WiiM Pro</modelName><UDN>uuid:test</UDN><serviceList><service>"
                f"<serviceType>{AVT}</serviceType><controlURL>/upnp/control/rendertransport1</controlURL>"
                "</service></serviceList></device></root>")
        if self.path == "/upnp/rendertransportSCPD.xml":
            names = "".join(f"<action><name>{n}</name></action>" for n in ("GetInfoEx", "GetTransportInfo", "Play", "Pause"))
            return self.send(f"<scpd><actionList>{names}</actionList></scpd>")
        self.send_error(404)

    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length", "0")))
        action = self.headers.get("SOAPACTION", "").strip('"').split("#")[-1]
        type(self).calls.append(action)
        if action == "GetInfoEx":
            inner = (f"<CurrentTransportState>PLAYING</CurrentTransportState><RelTime>00:01:02</RelTime>"
                     f"<TrackDuration>00:03:30</TrackDuration><PlayMedium>SONGLIST-NETWORK</PlayMedium>"
                     f"<TrackMetaData>{escape(self.didl)}</TrackMetaData>")
        elif action == "GetTransportInfo":
            inner = "<CurrentTransportState>PLAYING</CurrentTransportState><CurrentTransportStatus>OK</CurrentTransportStatus>"
        else:
            inner = ""
        self.send(f'<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>'
                  f'<u:{action}Response xmlns:u="{AVT}">{inner}</u:{action}Response></s:Body></s:Envelope>')


class OtherWiim(FakeWiim):
    calls = []
    name, didl = "Basement", DIDL.replace("Say &quot;Hi&quot; &amp; Go", "Downstairs Song")


def ws_client(port):
    """A minimal Socket.IO client over a raw WebSocket: returns (send, recv, sock)."""
    sock = socket.create_connection(("127.0.0.1", port), timeout=5)
    key = base64.b64encode(os.urandom(16)).decode()
    sock.sendall((f"GET /socket.io/?EIO=4&transport=websocket HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\n"
                  f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
    head = b""
    while b"\r\n\r\n" not in head:
        head += sock.recv(1)
    assert b"101" in head.split(b"\r\n")[0]

    def recv():
        return wiimtv.read_frame(sock)[1].decode()

    def send(text):
        payload, mask = text.encode(), b"\x01\x02\x03\x04"
        n = len(payload)
        hdr = bytes([0x81]) + (bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack(">H", n))
        sock.sendall(hdr + mask + bytes(c ^ mask[i % 4] for i, c in enumerate(payload)))

    assert recv().startswith("0{")
    send("40")
    while not recv().startswith("40{"):
        pass
    return send, recv, sock


def until(recv, event):
    while True:
        msg = recv()
        if msg.startswith('42["%s"' % event):
            return json.loads(msg[2:])[1]


def serve(handler):
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


class Parsing(unittest.TestCase):
    def test_reads_the_track_with_escaped_characters(self):
        item = wiimtv.didl_item(DIDL)
        self.assertEqual(item["dc:title"], 'Say "Hi" & Go')
        self.assertEqual(item["upnp:artist"], "The Band")
        self.assertEqual(item["upnp:albumArtURI"], "http://x/cover.jpg")

    def test_no_item_gives_none(self):
        self.assertIsNone(wiimtv.didl_item("<DIDL-Lite></DIDL-Lite>"))


class Services(unittest.TestCase):
    def test_qobuz_creds_from_the_wiim_result(self):
        c = services.creds_from_result("Qobuz", {"clientId": 579939560, "accessToken": "tok", "appSecret": "s"})
        self.assertEqual(c, {"app_id": "579939560", "token": "tok"})

    def test_tidal_creds_need_the_user_id(self):
        c = services.creds_from_result("Tidal", {"access_token": "t", "user": {"userId": 42, "countryCode": "CA"}})
        self.assertEqual(c, {"token": "t", "user_id": "42", "country": "CA"})
        self.assertEqual(services.creds_from_result("Tidal", {"access_token": "t", "user": {}}), {})

    def test_missing_keys_give_nothing(self):
        self.assertEqual(services.creds_from_result("Qobuz", {"clientId": "x"}), {})
        self.assertEqual(services.creds_from_result("Qobuz", None), {})

    def test_search_url_needs_only_the_app_id(self):
        url = services.qobuz_search_url({"app_id": "123", "token": "secret"}, "miles davis")
        self.assertIn("catalog/search", url)
        self.assertIn("query=miles+davis", url)
        self.assertIn("app_id=123", url)
        self.assertNotIn("secret", url)  # the user token is never sent for a search
        self.assertNotIn("user_auth_token", url)

    def test_normalizes_qobuz_albums(self):
        data = {"albums": {"items": [
            {"id": "aaa", "title": "Kind of Blue", "artist": {"name": "Miles Davis"},
             "image": {"large": "http://x/l.jpg", "small": "http://x/s.jpg"}},
            {"title": "no id, dropped"},
            {"id": "bbb", "title": "Blue Train", "performer": {"name": "Coltrane"}, "image": {"small": "http://x/s2.jpg"}},
        ]}}
        out = services.qobuz_albums(data)
        self.assertEqual(len(out), 2)
        self.assertEqual(out[0], {"name": "Kind of Blue", "albumId": "aaa", "artist": "Miles Davis",
                                  "pic": "http://x/l.jpg", "source": "Qobuz"})
        self.assertEqual(out[1]["artist"], "Coltrane")
        self.assertEqual(out[1]["pic"], "http://x/s2.jpg")

    def test_bad_payload_gives_empty(self):
        self.assertEqual(services.qobuz_albums({}), [])
        self.assertEqual(services.qobuz_albums("nope"), [])


class WithFakeWiim(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.wiim = serve(FakeWiim)
        cls.data = tempfile.TemporaryDirectory()
        wiimtv.WIIM_HOST = "127.0.0.1:%d" % cls.wiim.server_port
        wiimtv.DATA = cls.data.name
        wiimtv.ssdp_search = lambda wait=3: set()  # no multicast in tests
        found = wiimtv.scan()
        wiimtv.choose(found[0]["location"])
        cls.app = wiimtv.Server(("127.0.0.1", 0), wiimtv.Handler)
        threading.Thread(target=cls.app.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        for srv in (cls.app, cls.wiim):
            srv.shutdown()
            srv.server_close()
        cls.data.cleanup()

    def test_finds_the_wiim_and_its_actions(self):
        sel = wiimtv.server_settings()["selectedDevice"]
        self.assertEqual(sel["friendlyName"], "Test Room")
        self.assertIn("GetInfoEx", sel["actions"])

    def test_reads_metadata_and_state_like_wiim_now_playing(self):
        d, w = wiimtv.selected(), wiimtv.info()
        w.metadata = wiimtv.read_metadata(d, w)
        meta = w.metadata
        self.assertEqual(meta["trackMetaData"]["dc:title"], 'Say "Hi" & Go')
        self.assertEqual(meta["RelTime"], "00:01:02")
        state = wiimtv.read_state(d, w)
        self.assertEqual(state["CurrentTransportState"], "PLAYING")
        self.assertEqual(state["TrackDuration"], "00:03:30")
        self.assertIsInstance(state["stateTimeStamp"], int)

    def test_only_known_transport_actions_are_sent(self):
        FakeWiim.calls.clear()
        self.assertIsNotNone(wiimtv.device_action("Pause"))
        self.assertIsNone(wiimtv.device_action("SetAVTransportURI"))
        self.assertEqual(FakeWiim.calls, ["Pause"])

    def test_settings_are_kept_between_restarts(self):
        wiimtv.save_settings()
        with open(os.path.join(self.data.name, "settings.json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f)["location"], wiimtv.selected()["location"])

    def test_health(self):
        with urllib.request.urlopen("http://127.0.0.1:%d/health" % self.app.server_port, timeout=5) as r:
            h = json.load(r)
        self.assertEqual((h["wiim"], h["host"]), ("Test Room", "127.0.0.1"))

    def test_socket_io_session(self):
        sock = socket.create_connection(("127.0.0.1", self.app.server_port), timeout=5)
        try:
            key = base64.b64encode(os.urandom(16)).decode()
            sock.sendall((f"GET /socket.io/?EIO=4&transport=websocket HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\n"
                          f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
            head = b""
            while b"\r\n\r\n" not in head:
                head += sock.recv(1)
            self.assertIn(b"101", head.split(b"\r\n")[0])

            def recv():
                return wiimtv.read_frame(sock)[1].decode()

            def send(text):
                payload, mask = text.encode(), b"\x01\x02\x03\x04"
                n = len(payload)
                hdr = bytes([0x81]) + (bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack(">H", n))
                sock.sendall(hdr + mask + bytes(c ^ mask[i % 4] for i, c in enumerate(payload)))

            self.assertTrue(recv().startswith("0{"))
            send("40")
            self.assertTrue(recv().startswith("40{"))
            send('42["server-settings"]')
            while True:
                msg = recv()
                if msg.startswith('42["server-settings"'):
                    break
            event, settings = json.loads(msg[2:])
            self.assertEqual(settings["selectedDevice"]["modelName"], "WiiM Pro")
            send("2")
            while recv() != "3":
                pass
        finally:
            sock.close()

    def test_each_tv_can_show_its_own_wiim(self):
        other = serve(OtherWiim)
        try:
            loc = "http://127.0.0.1:%d/description.xml" % other.server_port
            with wiimtv.lock:
                wiimtv.devices.append(wiimtv.describe(loc))
            w = wiimtv.info(loc)
            w.metadata = wiimtv.read_metadata(wiimtv.device(loc), w)
            send_a, recv_a, sock_a = ws_client(self.app.server_port)
            send_b, recv_b, sock_b = ws_client(self.app.server_port)
            try:
                send_a('42["wtv-follow",%s]' % json.dumps(loc))
                self.assertEqual(until(recv_a, "server-settings")["selectedDevice"]["friendlyName"], "Basement")
                self.assertEqual(until(recv_a, "metadata")["trackMetaData"]["dc:title"], "Downstairs Song")
                # the other TV did not move: it still shows the default WiiM
                send_b('42["server-settings"]')
                settings_b = until(recv_b, "server-settings")
                self.assertEqual(settings_b["selectedDevice"]["friendlyName"], "Test Room")
                self.assertTrue(settings_b["features"]["perTv"])
                # a command from the TV in the basement goes to the basement WiiM only
                FakeWiim.calls.clear()
                OtherWiim.calls.clear()
                send_a('42["device-action","Pause"]')
                until(recv_a, "device-action")
                self.assertEqual((OtherWiim.calls, FakeWiim.calls), (["Pause"], []))
                # the TV at the default WiiM can read the basement's subwoofer without showing it
                OtherWiim.calls.clear()
                send_b('42["wtv-api",%s]' % json.dumps({"location": loc, "cmd": "getSubLPF"}))
                until(recv_b, "device-api")
                self.assertEqual(settings_b["defaultDevice"], wiimtv.settings["location"])
                # going back to the default WiiM
                send_a('42["wtv-follow",null]')
                self.assertEqual(until(recv_a, "server-settings")["selectedDevice"]["friendlyName"], "Test Room")
                # an unknown address is ignored
                send_a('42["wtv-follow","http://10.9.9.9/description.xml"]')
                send_a('42["server-settings"]')
                self.assertEqual(until(recv_a, "server-settings")["selectedDevice"]["friendlyName"], "Test Room")
            finally:
                sock_a.close()
                sock_b.close()
        finally:
            with wiimtv.lock:
                wiimtv.devices[:] = [d for d in wiimtv.devices if d["location"] != loc]
            other.shutdown()
            other.server_close()

    def test_status_page_in_both_languages(self):
        base = "http://127.0.0.1:%d/" % self.app.server_port
        for lang, words in (("fr-CA,fr;q=0.9", "Trouvé : Test Room"), ("en-US", "Found: Test Room")):
            req = urllib.request.Request(base, headers={"Accept-Language": lang})
            with urllib.request.urlopen(req, timeout=5) as r:
                self.assertIn(words, r.read().decode())
        with urllib.request.urlopen(base + "status.json", timeout=5) as r:
            st = json.load(r)
        self.assertEqual(st["wiim"]["friendlyName"], "Test Room")
        self.assertIn("fire", st)

    def test_another_site_cannot_change_the_wiim(self):
        url = "http://127.0.0.1:%d/select" % self.app.server_port
        req = urllib.request.Request(url, b"location=x", {"Origin": "http://evil.example"})
        with self.assertRaises(urllib.error.HTTPError) as e:
            urllib.request.urlopen(req, timeout=5)
        self.assertEqual(e.exception.code, 403)
        e.exception.close()

    def test_cover_proxy_refuses_what_is_not_an_image(self):
        url = "http://127.0.0.1:%d/proxy-art?url=" % self.app.server_port
        for target, code in (("file:///etc/passwd", 400),
                             ("http://127.0.0.1:%d/description.xml" % self.wiim.server_port, 415)):
            with self.assertRaises(urllib.error.HTTPError) as e:
                urllib.request.urlopen(url + urllib.request.quote(target, safe=""), timeout=5)
            self.assertEqual(e.exception.code, code)
            e.exception.close()


class Fire(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.media = tempfile.TemporaryDirectory()
        cls.body = bytes(i % 251 for i in range(5000))
        with open(os.path.join(cls.media.name, "fire.mp4"), "wb") as f:
            f.write(cls.body)
        fire.MEDIA = cls.media.name
        cls.srv = fire.Server(("127.0.0.1", 0), fire.Handler)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.base = "http://127.0.0.1:%d/" % cls.srv.server_port

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        cls.media.cleanup()

    def get(self, path, **headers):
        return urllib.request.urlopen(urllib.request.Request(self.base + path, headers=headers), timeout=5)

    def test_whole_file(self):
        with self.get("fire.mp4") as r:
            self.assertEqual((r.status, r.headers["Content-Type"], r.read()), (200, "video/mp4", self.body))

    def test_byte_ranges(self):
        for rng, part in (("bytes=10-19", self.body[10:20]), ("bytes=4990-", self.body[4990:]),
                          ("bytes=-5", self.body[-5:])):
            with self.get("fire.mp4", Range=rng) as r:
                self.assertEqual((r.status, r.read()), (206, part))

    def test_old_name_gives_the_same_video(self):
        # the TV app asks for fire-a.mp4 first; a failed first try left the TV's player stuck
        with self.get("fire-a.mp4") as r:
            self.assertEqual((r.status, r.read()), (200, self.body))

    def test_range_past_the_end(self):
        with self.assertRaises(urllib.error.HTTPError) as e:
            self.get("fire.mp4", Range="bytes=9000-")
        self.assertEqual(e.exception.code, 416)
        e.exception.close()

    def test_nothing_outside_the_media_folder(self):
        for path in ("..%2Ffire.py", ".hidden.mp4", "notes.txt", "sub/fire.mp4"):
            with self.assertRaises(urllib.error.HTTPError) as e:
                self.get(path)
            self.assertEqual(e.exception.code, 404)
            e.exception.close()


if __name__ == "__main__":
    unittest.main()
