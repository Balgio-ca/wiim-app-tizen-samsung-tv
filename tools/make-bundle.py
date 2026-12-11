#!/usr/bin/env python3
"""Builds the package the TV app downloads for an update: app-bundle.json and app-bundle.sha256.

    python3 tools/make-bundle.py <tv app folder> <output folder> --fr "notes" --en "notes"

The page is stored whole in the TV: index.html without its loader, with i18n.js and app.js inside it.
Other files (socket.io.min.js, icon.png, qr.svg) come from the version installed on the TV, so an
update must not need a new file: put new pictures inside the page or the code.
"""
import argparse, hashlib, json, os, re, sys

p = argparse.ArgumentParser()
p.add_argument("src"); p.add_argument("out")
p.add_argument("--fr", default=""); p.add_argument("--en", default="")
a = p.parse_args()

read = lambda n: open(os.path.join(a.src, n), encoding="utf-8").read()
html, app, i18n = read("index.html"), read("app.js"), read("i18n.js")
version = re.search(r'var VERSION = "(\d+\.\d+\.\d+)";', app).group(1)
loader = re.search(r'var B = "(\d+\.\d+\.\d+)";', html)
if not loader or loader.group(1) != version:
    sys.exit("index.html loader version differs from app.js VERSION")

html, n = re.subn(r"<!--wtv-loader-->.*?<!--/wtv-loader-->\n?", "", html, flags=re.S)
if n != 1:
    sys.exit("loader markers not found")
inline = lambda code: "<script>" + code.replace("</script", "<\\/script") + "</script>"
for tag, code in (('<script src="i18n.js"></script>', inline(i18n)),
                  ('<script src="app.js"></script>', '<script>window.WTV_STORED = "' + version + '";</script>\n  ' + inline(app))):
    if html.count(tag) != 1:
        sys.exit("missing " + tag)
    html = html.replace(tag, lambda m: code) if False else html.replace(tag, code)

os.makedirs(a.out, exist_ok=True)
body = json.dumps({"version": version, "html": html, "notes": {"fr": a.fr, "en": a.en}}, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
open(os.path.join(a.out, "app-bundle.json"), "wb").write(body)
digest = hashlib.sha256(body).hexdigest()
open(os.path.join(a.out, "app-bundle.sha256"), "w").write(digest + "  app-bundle.json\n")
print(version, len(body), "bytes", digest)
