"""Serves the fireplace video for the TV's fire mode. Standard library only.

GET and HEAD only, with byte ranges (the TV's video player asks for parts of the file). Only files directly in the
media folder are served, never a path below or above it.
"""
import os
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("PORT", "8097"))
MEDIA = os.environ.get("MEDIA_DIR", "/data/fire")
KINDS = {".mp4": "video/mp4", ".m4a": "audio/mp4", ".webm": "video/webm", ".mov": "video/quicktime"}
CHUNK = 256 * 1024


class Handler(BaseHTTPRequestHandler):
    server_version = "wiim-tv-fire"
    protocol_version = "HTTP/1.1"
    timeout = 60

    def log_message(self, *a):
        pass

    def do_HEAD(self):
        self.serve(head=True)

    def do_GET(self):
        self.serve(head=False)

    def simple(self, code, body=b""):
        self.send_response(code)
        self.send_header("Content-Type", "text/plain")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def serve(self, head):
        name = self.path.split("?")[0].lstrip("/")
        if name == "health":
            return self.simple(200, b"ok")
        ext = os.path.splitext(name)[1].lower()
        if not re.fullmatch(r"[\w.-]+", name) or name.startswith(".") or ext not in KINDS:
            return self.simple(404, b"not found")
        path = os.path.join(MEDIA, name)
        if name == "fire-a.mp4" and not os.path.isfile(path):
            # the TV app asks for fire-a.mp4 first (the old setup's name): same video as fire.mp4
            path = os.path.join(MEDIA, "fire.mp4")
        if not os.path.isfile(path):
            return self.simple(404, b"not found")
        size = os.path.getsize(path)
        start, end = 0, size - 1
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        partial = bool(m and (m.group(1) or m.group(2)))
        if partial:
            if m.group(1):
                start = int(m.group(1))
                end = min(int(m.group(2)), size - 1) if m.group(2) else size - 1
            else:
                start = max(0, size - int(m.group(2)))
            if start >= size or start > end:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                return self.end_headers()
        self.send_response(206 if partial else 200)
        self.send_header("Content-Type", KINDS[ext])
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end - start + 1))
        if partial:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "public, max-age=86400")
        self.end_headers()
        if head:
            return
        with open(path, "rb") as f:
            f.seek(start)
            left = end - start + 1
            try:
                while left > 0:
                    part = f.read(min(CHUNK, left))
                    if not part:
                        break
                    self.wfile.write(part)
                    left -= len(part)
            except (BrokenPipeError, ConnectionResetError):
                pass


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    print(f"fire video from {MEDIA}, port {PORT}", flush=True)
    Server(("0.0.0.0", PORT), Handler).serve_forever()
