"""Tests of server/history/server.py. Standard library only: python3 -m unittest discover tests/server"""
import importlib.util
import json
import os
import tempfile
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer
from unittest import mock

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")


def load_module():
    spec = importlib.util.spec_from_file_location("history", os.path.join(ROOT, "server", "history", "server.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


DIDL = ('&lt;DIDL-Lite&gt;&lt;item&gt;&lt;dc:title&gt;Rock &amp;amp; Roll&lt;/dc:title&gt;'
        '&lt;upnp:artist&gt;Led Zeppelin&lt;/upnp:artist&gt;&lt;upnp:album&gt;IV&lt;/upnp:album&gt;'
        '&lt;upnp:albumArtURI&gt;http://x/c.jpg&lt;/upnp:albumArtURI&gt;&lt;/item&gt;&lt;/DIDL-Lite&gt;')
ANSWER = ('<s:Envelope><s:Body><u:GetInfoExResponse><CurrentTransportState>PLAYING</CurrentTransportState>'
          f'<TrackMetaData>{DIDL}</TrackMetaData><TrackSource>Tidal</TrackSource>'
          '</u:GetInfoExResponse></s:Body></s:Envelope>')


def song(title="A", artist="B", album="C"):
    return {"title": title, "artist": artist, "album": album, "pic": "", "albumId": "", "source": ""}


class Status(unittest.TestCase):
    def test_reads_state_and_title_from_the_players_answer(self):
        h = load_module()
        reply = mock.MagicMock()
        reply.__enter__.return_value.read.return_value = ANSWER.encode()
        with mock.patch.object(h.urllib.request, "urlopen", return_value=reply):
            state, t = h.status()
        self.assertEqual(state, "PLAYING")
        self.assertEqual(t["title"], "Rock & Roll")
        self.assertEqual(t["artist"], "Led Zeppelin")
        self.assertEqual(t["album"], "IV")
        self.assertEqual(t["pic"], "http://x/c.jpg")
        self.assertEqual(t["source"], "Tidal")


class Tracker(unittest.TestCase):
    def setUp(self):
        self.h = load_module()
        self.tr = self.h.Tracker()

    def feed(self, seconds, state="PLAYING", t=None, now=1_000_000):
        out = []
        for i in range(0, seconds + 1, 10):
            n = self.tr.update(state, dict(t or song()), 10 if i else 0, now + i)
            if n:
                out.append(n)
        return out

    def test_notes_a_title_after_30_seconds_of_play(self):
        self.assertEqual(self.feed(20), [])
        noted = self.feed(20, now=1_000_030)
        self.assertEqual(len(noted), 1)
        self.assertEqual(noted[0]["title"], "A")
        self.assertEqual(len(self.h.items), 1)

    def test_a_paused_title_is_not_noted(self):
        self.assertEqual(self.feed(120, state="PAUSED_PLAYBACK"), [])

    def test_notes_each_title_once(self):
        self.assertEqual(len(self.feed(300)), 1)

    def test_a_restart_in_the_middle_of_a_title_does_not_write_it_twice(self):
        self.feed(60)
        again = self.h.Tracker()
        for i in range(5):
            again.update("PLAYING", song(), 10 if i else 0, 1_000_100 + i * 10)
        self.assertEqual(len(self.h.items), 1)

    def test_a_title_without_a_name_is_not_noted(self):
        self.assertEqual(self.feed(120, t=song(title="")), [])


class Load(unittest.TestCase):
    def test_keeps_the_last_ones_and_skips_broken_lines(self):
        h = load_module()
        with tempfile.TemporaryDirectory() as d:
            h.FILE = os.path.join(d, "history.jsonl")
            h.KEEP = 3
            with open(h.FILE, "w", encoding="utf-8") as f:
                for i in range(5):
                    f.write(json.dumps(dict(song(title=str(i)), time=i)) + "\n")
                f.write("not json\n")
            h.load()
            self.assertEqual([i["title"] for i in h.items], ["2", "3", "4"])
            with open(h.FILE, encoding="utf-8") as f:
                self.assertEqual(len(f.readlines()), 3)


class Http(unittest.TestCase):
    def test_serves_the_latest_titles_first_on_get_history_only(self):
        h = load_module()
        h.items.extend([dict(song(title="old"), time=1), dict(song(title="new"), time=2)])
        srv = ThreadingHTTPServer(("127.0.0.1", 0), h.Handler)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            base = f"http://127.0.0.1:{srv.server_address[1]}"
            with urllib.request.urlopen(base + "/history") as r:
                self.assertEqual([i["title"] for i in json.loads(r.read())], ["new", "old"])
                self.assertIsNone(r.headers.get("Access-Control-Allow-Origin"))
            with self.assertRaises(urllib.error.HTTPError) as e:
                urllib.request.urlopen(base + "/other")
            self.assertEqual(e.exception.code, 404)
            e.exception.close()
        finally:
            srv.shutdown()
            srv.server_close()


if __name__ == "__main__":
    unittest.main()
