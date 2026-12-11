"""Visualizer relay for WiiM Now Playing. Standard library only.

A phone (or any device with a microphone) opens https://<nas>:8102/ , listens to the room and sends the music's
levels (a few dozen bytes, about 40 times a second) on a WebSocket. The relay passes them on to the TVs connected
on ws://<nas>:8101/tv . Nothing is stored and no sound leaves the phone: only the levels of the frequency bands.
The phone needs HTTPS for its microphone, so port 8102 uses a self-signed certificate (data/cert.pem, data/key.pem).
"""
import base64
import hashlib
import json
import os
import socket
import ssl
import struct
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.environ.get("DATA_DIR", os.path.join(HERE, "data"))
PLAIN, SECURE = int(os.environ.get("PORT", "8101")), int(os.environ.get("TLS_PORT", "8102"))
GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_FRAME = 512

lock = threading.Lock()
tvs, phones = set(), set()


def send_frame(sock, payload, opcode):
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
    data = bytes(c ^ mask[i % 4] for i, c in enumerate(read_exact(sock, n)))
    return opcode, data


def status():
    with lock:
        now = time.time()
        posting = sum(1 for v in Handler.posting.values() if now - v < 5)
        msg = json.dumps({"phones": len(phones) + posting, "tvs": len(tvs)}).encode()
        targets = list(tvs | phones)
    for s in targets:
        try:
            send_frame(s, msg, 0x1)
        except OSError:
            pass


def to_group(group, data, opcode):
    with lock:
        targets = list(group)
    for t in targets:
        try:
            send_frame(t, data, opcode)
        except OSError:
            with lock:
                group.discard(t)


def to_tvs(data, opcode=0x2):
    to_group(tvs, data, opcode)


class Handler(BaseHTTPRequestHandler):
    server_version = "wiim-visual"
    protocol_version = "HTTP/1.1"  # keeps the phone's connection open when it posts its levels
    posting = {}  # phones that post instead of using a WebSocket: address -> last time seen

    def log_message(self, *args):
        pass

    def do_GET(self):
        path = self.path.split("?")[0]
        if self.headers.get("Upgrade", "").lower() == "websocket" and path in ("/tv", "/phone"):
            return self.upgrade(path)
        if path in ("/", "/index.html"):
            return self.file("phone.html", "text/html; charset=utf-8")
        if path == "/favicon.ico":
            return self.reply(204, "text/plain", b"")
        if path == "/health":
            with lock:
                body = json.dumps({"phones": len(phones) + len(Handler.posting), "tvs": len(tvs)}).encode()
            return self.reply(200, "application/json", body)
        self.reply(404, "text/plain", b"not found")

    def do_POST(self):
        # fallback for phones whose browser refuses a WebSocket on a self-signed certificate
        n = int(self.headers.get("Content-Length", "0") or 0)
        if self.path.split("?")[0] != "/frame" or n > MAX_FRAME:
            self.close_connection = True
            return self.reply(400, "text/plain", b"bad")
        data = self.rfile.read(n)
        now = time.time()
        with lock:
            fresh = self.client_address[0] not in Handler.posting
            Handler.posting[self.client_address[0]] = now
            for k in [k for k, v in Handler.posting.items() if now - v > 5]:
                del Handler.posting[k]
            body = json.dumps({"tvs": len(tvs)}).encode()
        if fresh:
            status()
        if data[:1] == b"{":
            to_tvs(data, 0x1)  # the phone's choice of display
        elif data:
            to_tvs(data)
        self.reply(200, "application/json", body)

    def reply(self, code, kind, body):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def file(self, name, kind):
        with open(os.path.join(HERE, name), "rb") as f:
            self.reply(200, kind, f.read())

    def upgrade(self, path):
        key = self.headers.get("Sec-WebSocket-Key", "")
        accept = base64.b64encode(hashlib.sha1((key + GUID).encode()).digest()).decode()
        self.send_response(101)
        self.send_header("Upgrade", "websocket")
        self.send_header("Connection", "Upgrade")
        self.send_header("Sec-WebSocket-Accept", accept)
        self.end_headers()
        self.wfile.flush()
        sock, group = self.connection, (phones if path == "/phone" else tvs)
        sock.settimeout(60)
        with lock:
            group.add(sock)
        status()
        try:
            while True:
                opcode, data = read_frame(sock)
                if opcode == 0x8:
                    break
                if opcode == 0x9:
                    send_frame(sock, data, 0xA)
                elif opcode == 0x2 and group is phones:
                    to_tvs(data)
                elif opcode == 0x1 and len(data) < 1024:
                    # choices: phone to TV ({"set": ...}), what the TV shows: TV to phone ({"cur": ...})
                    to_group(tvs if group is phones else phones, data, 0x1)
        except (OSError, ConnectionError, ValueError):
            pass
        finally:
            with lock:
                group.discard(sock)
            status()
            self.close_connection = True


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    plain = Server(("0.0.0.0", PLAIN), Handler)
    secure = Server(("0.0.0.0", SECURE), Handler)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(os.path.join(DATA, "cert.pem"), os.path.join(DATA, "key.pem"))
    secure.socket = ctx.wrap_socket(secure.socket, server_side=True)
    threading.Thread(target=plain.serve_forever, daemon=True).start()
    print(f"visual relay on :{PLAIN} (TV) and :{SECURE} (phone, https)", flush=True)
    secure.serve_forever()


if __name__ == "__main__":
    main()
