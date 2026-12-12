"""Starts everything the WiiM TV server does, in one container. Standard library only.

  8098  the TV app's server (wiimtv.py)
  8099  listening history (history.py)
  8097  fireplace video for the fire mode (fire.py)
  8101  visualizer relay to the TV, 8102 the phone page over HTTPS (relay.py)

On first start it makes the phone page's self-signed certificate and, unless FIRE_VIDEO=off, downloads the
fireplace video in the background. If one service stops, all stop, and Docker starts the container again.
"""
import hashlib
import json
import os
import signal
import subprocess
import sys
import threading
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.environ.get("DATA_DIR", "/data")
FIRE_URL = "https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/releases/latest/download/fire.mp4"
FIRE_SHA256 = "75bb0b20bdda4c57d2fb90227c0e0ad7534a108d6f10b20deb03ef0fb3380cf3"
children = []


def log(*a):
    print(time.strftime("%H:%M:%S"), "[start]", *a, flush=True)


def certificate():
    certs = os.path.join(DATA, "certs")
    if all(os.path.isfile(os.path.join(certs, n)) and os.path.getsize(os.path.join(certs, n)) for n in ("cert.pem", "key.pem")):
        return
    log("making the phone page's certificate")
    subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "3650", "-subj", "/CN=wiim-tv",
                    "-keyout", os.path.join(certs, "key.pem"), "-out", os.path.join(certs, "cert.pem")],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def fire_state(state, done=0):
    """What the status page shows about the fireplace video: off, downloading (with done in %), failed."""
    try:
        path = os.path.join(DATA, "fire", ".download.json")
        with open(path + ".tmp", "w") as f:
            json.dump({"state": state, "done": done}, f)
        os.replace(path + ".tmp", path)
    except OSError:
        pass


def fire_video():
    target = os.path.join(DATA, "fire", "fire.mp4")
    if os.path.exists(target):
        return fire_state("ready", 100)
    if os.environ.get("FIRE_VIDEO", "on").lower() in ("off", "no", "0", "false"):
        return fire_state("off")
    part = target + ".part"
    for attempt in range(3):
        try:
            log("downloading the fireplace video (323 MB), the fire mode works once it is done")
            digest = hashlib.sha256()
            req = urllib.request.Request(FIRE_URL, headers={"User-Agent": "wiim-tv-server"})
            fire_state("downloading", 0)
            with urllib.request.urlopen(req, timeout=60) as r, open(part, "wb") as f:
                size, got, shown = int(r.headers.get("Content-Length") or 0), 0, -1
                while True:
                    block = r.read(1 << 20)
                    if not block:
                        break
                    digest.update(block)
                    f.write(block)
                    got += len(block)
                    pct = got * 100 // size if size else 0
                    if pct != shown:
                        shown = pct
                        fire_state("downloading", pct)
            if digest.hexdigest() != FIRE_SHA256:
                raise ValueError("checksum differs")
            os.replace(part, target)
            fire_state("ready", 100)
            log("fireplace video ready")
            return
        except Exception as e:
            log("fireplace video download failed:", e)
            try:
                os.remove(part)
            except OSError:
                pass
            time.sleep(60 * (attempt + 1))
    fire_state("failed")
    log("fireplace video skipped: restart the container to try again, or put your own fire.mp4 in data/fire")


def start(script, env):
    p = subprocess.Popen([sys.executable, "-I", "-u", os.path.join(HERE, script)], env={**os.environ, **env})
    children.append(p)
    return p


def wiim_host():
    """WIIM_HOST if set, else the address of the WiiM the server picked."""
    if os.environ.get("WIIM_HOST"):
        return os.environ["WIIM_HOST"]
    while True:
        try:
            with urllib.request.urlopen("http://127.0.0.1:8098/health", timeout=5) as r:
                host = json.load(r).get("host")
            if host:
                return host
        except Exception:
            pass
        time.sleep(5)


def stop(*_, code=0):
    for p in children:
        if p.poll() is None:
            p.terminate()
    deadline = time.time() + 5
    for p in children:
        try:
            p.wait(max(0.1, deadline - time.time()))
        except subprocess.TimeoutExpired:
            p.kill()
    sys.exit(code)


def main():
    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    for d in ("history", "certs", "fire", "server"):
        os.makedirs(os.path.join(DATA, d), exist_ok=True)
    certificate()
    start("wiimtv.py", {"PORT": "8098", "DATA_DIR": os.path.join(DATA, "server"), "FIRE_DIR": os.path.join(DATA, "fire")})
    start("fire.py", {"PORT": "8097", "MEDIA_DIR": os.path.join(DATA, "fire")})
    start("relay.py", {"PORT": "8101", "TLS_PORT": "8102", "DATA_DIR": os.path.join(DATA, "certs")})
    threading.Thread(target=fire_video, daemon=True).start()

    def history():
        start("history.py", {"PORT": "8099", "WIIM_HOST": wiim_host(),
                             "HISTORY_FILE": os.path.join(DATA, "history", "history.jsonl")})

    threading.Thread(target=history, daemon=True).start()
    while True:
        for p in list(children):
            if p.poll() is not None:
                log(os.path.basename(p.args[-1]), "stopped with code", p.returncode, "- stopping the rest")
                stop(code=1)
        time.sleep(2)


if __name__ == "__main__":
    main()
