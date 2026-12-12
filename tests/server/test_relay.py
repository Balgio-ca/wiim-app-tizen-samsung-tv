"""Tests of server/visual/relay.py. Standard library only: python3 -m unittest discover tests/server"""
import importlib.util
import json
import os
import socket
import struct
import threading
import unittest
import urllib.request

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
spec = importlib.util.spec_from_file_location("relay", os.path.join(ROOT, "server", "visual", "relay.py"))
relay = importlib.util.module_from_spec(spec)
spec.loader.exec_module(relay)


def masked(payload, opcode=0x2, mask=b"\x01\x02\x03\x04"):
    n = len(payload)
    head = bytes([0x80 | opcode])
    head += bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack(">H", n)
    return head + mask + bytes(c ^ mask[i % 4] for i, c in enumerate(payload))


class Frames(unittest.TestCase):
    def setUp(self):
        self.a, self.b = socket.socketpair()

    def tearDown(self):
        self.a.close()
        self.b.close()

    def test_a_frame_sent_is_read_back(self):
        for size in (0, 5, 125, 126, relay.MAX_FRAME):
            payload = bytes(i % 256 for i in range(size))
            relay.send_frame(self.a, payload, 0x2)
            self.assertEqual(relay.read_frame(self.b), (0x2, payload))

    def test_reads_a_masked_frame_from_a_phone(self):
        self.a.sendall(masked(b"levels"))
        self.assertEqual(relay.read_frame(self.b), (0x2, b"levels"))

    def test_refuses_a_frame_larger_than_the_limit(self):
        self.a.sendall(masked(bytes(relay.MAX_FRAME + 1)))
        with self.assertRaises(ConnectionError):
            relay.read_frame(self.b)


class Http(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = relay.Server(("127.0.0.1", 0), relay.Handler)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.srv.server_address[1]}"

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()

    def test_health_counts_phones_and_tvs(self):
        with urllib.request.urlopen(self.base + "/health") as r:
            self.assertEqual(json.loads(r.read()), {"phones": 0, "tvs": 0})

    def test_serves_the_phone_page(self):
        with urllib.request.urlopen(self.base + "/") as r:
            self.assertIn(b"<html", r.read().lower())

    def test_refuses_an_oversized_post(self):
        req = urllib.request.Request(self.base + "/frame", data=bytes(relay.MAX_FRAME + 1), method="POST")
        with self.assertRaises(urllib.error.HTTPError) as e:
            urllib.request.urlopen(req)
        self.assertEqual(e.exception.code, 400)
        e.exception.close()


if __name__ == "__main__":
    unittest.main()
