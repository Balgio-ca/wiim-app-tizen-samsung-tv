#!/usr/bin/env node
// Builds WiiM TV from app/ into build/app/ (the page the TV runs) and dist/ (what a release ships):
//   build/app/          index.html, config.xml, app.js (app/src/*.js joined in order), i18n.js, qrcode.js, socket.io.min.js, icon.png
//   dist/WiiM-TV-<version>.wgt   the TV package, installed with Apps2Samsung or Tizen Studio
//   dist/app-bundle.json + .sha256   the in-app update: the page stored whole in the TV (see makeBundle)
// The version comes from package.json only, the release notes from app/notes.json only.
// Usage: node tools/build.mjs [--no-dist] [--release]   (--release: fails when this version has no notes)
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "app"),
  OUT = join(ROOT, "build", "app"),
  DIST = join(ROOT, "dist");
const STATIC = ["config.xml", "index.html", "i18n.js", "qrcode.js", "socket.io.min.js", "icon.png"];
const WGT_FILES = ["config.xml", "index.html", "app.js", "i18n.js", "qrcode.js", "socket.io.min.js", "icon.png"];

const HEADER = `// WiiM TV, an app for Samsung TVs (Tizen) that shows and controls a WiiM streamer. MIT License.
// WiiM and the WiiM logo are trademarks of Linkplay Technology Inc., the Hi-Res Audio logo of the Japan Audio Society,
// Samsung and Tizen of Samsung Electronics. They belong to their owners: this project is not affiliated with,
// endorsed by or sponsored by these companies.
`;

// app/src/*.js are parts of one closure: they share its variables, so they are joined, not imported
export function joinApp(srcDir = join(SRC, "src")) {
  const parts = readdirSync(srcDir)
    .filter((f) => /^\d\d-[a-z0-9-]+\.js$/.test(f))
    .sort();
  if (!parts.length) {
    throw new Error("no app/src/NN-name.js files");
  }
  // app/lib.js (pure helpers, tested alone) comes first, outside the closure
  const lib = readFileSync(join(srcDir, "..", "lib.js"), "utf8");
  return HEADER + lib + '(function () {\n  "use strict";\n' + parts.map((f) => readFileSync(join(srcDir, f), "utf8")).join("") + "})();\n";
}

// the page stored in the TV for an update: index.html without its loader, i18n.js and app.js inside it;
// the other files come from the installed version, so an update must not need a new file
export function makeBundle(dir, notes) {
  const read = (n) => readFileSync(join(dir, n), "utf8");
  let html = read("index.html");
  const app = read("app.js"),
    i18n = read("i18n.js");
  const version = /var VERSION = "(\d+\.\d+\.\d+)";/.exec(app)[1];
  const loader = /var B = "(\d+\.\d+\.\d+)";/.exec(html);
  if (!loader || loader[1] !== version) {
    throw new Error("index.html loader version differs from app.js VERSION");
  }
  const cut = html.replace(/<!--wtv-loader-->[\s\S]*?<!--\/wtv-loader-->\n?/, "");
  if (cut === html) {
    throw new Error("loader markers not found");
  }
  html = cut;
  const inline = (code) => "<script>" + code.split("</script").join("<\\/script") + "</script>";
  for (const [tag, code] of [
    ['<script src="i18n.js"></script>', inline(i18n)],
    ['<script src="app.js"></script>', '<script>window.WTV_STORED = "' + version + '";</script>\n  ' + inline(app)]
  ]) {
    if (html.split(tag).length !== 2) {
      throw new Error("missing " + tag);
    }
    html = html.split(tag).join(code);
  }
  const body = Buffer.from(JSON.stringify({ version, html, notes: { fr: notes.fr, en: notes.en } }), "utf8");
  return { version, body, sha256: createHash("sha256").update(body).digest("hex") };
}

export function readVersion() {
  const version = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version;
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error("package.json version must be MAJOR.MINOR.PATCH: " + version);
  }
  return version;
}

export function readNotes() {
  return JSON.parse(readFileSync(join(SRC, "notes.json"), "utf8"));
}

function main() {
  const version = readVersion(),
    notes = readNotes();
  const mine = notes[version];
  if (!mine || !mine.fr || !mine.en) {
    if (process.argv.includes("--release")) {
      throw new Error("app/notes.json has no fr and en notes for " + version);
    }
    console.warn("warning: app/notes.json has no notes for " + version + " yet");
  }
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const stamp = (text) => text.split("__VERSION__").join(version).split("/*__NOTES__*/ {}").join(JSON.stringify(notes));
  for (const f of STATIC) {
    if (/\.(html|xml|js)$/.test(f)) {
      writeFileSync(join(OUT, f), stamp(readFileSync(join(SRC, f), "utf8")));
    } else {
      copyFileSync(join(SRC, f), join(OUT, f));
    }
  }
  writeFileSync(join(OUT, "app.js"), stamp(joinApp()));
  for (const f of ["index.html", "config.xml", "app.js"]) {
    if (/__VERSION__|__NOTES__/.test(readFileSync(join(OUT, f), "utf8"))) {
      throw new Error(f + " still has a placeholder");
    }
  }
  console.log("build/app: WiiM TV " + version);
  if (process.argv.includes("--no-dist")) {
    return;
  }

  mkdirSync(DIST, { recursive: true });
  const wgt = join(DIST, "WiiM-TV-" + version + ".wgt");
  if (existsSync(wgt)) {
    rmSync(wgt);
  }
  execFileSync("zip", ["-qX", wgt, ...WGT_FILES], { cwd: OUT });
  const b = makeBundle(OUT, { fr: mine ? mine.fr : "", en: mine ? mine.en : "" });
  writeFileSync(join(DIST, "app-bundle.json"), b.body);
  writeFileSync(join(DIST, "app-bundle.sha256"), b.sha256 + "  app-bundle.json\n");
  console.log("dist: " + wgt.slice(ROOT.length + 1) + ", app-bundle.json " + b.body.length + " bytes " + b.sha256);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
