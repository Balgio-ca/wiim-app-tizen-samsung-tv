import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import vm from "node:vm";
import { load, ROOT } from "./helpers.mjs";

const lib = load("app/lib.js").window.WTVLib;

test("clock writes minutes and seconds, and hours when there are some", () => {
  assert.equal(lib.clock(0), "0:00");
  assert.equal(lib.clock(9.9), "0:09");
  assert.equal(lib.clock(61), "1:01");
  assert.equal(lib.clock(3600), "1:00:00");
  assert.equal(lib.clock(3725), "1:02:05");
  assert.equal(lib.clock(-5), "0:00");
});

test("newerThan compares versions part by part, as numbers", () => {
  assert.equal(lib.newerThan("1.59.3", "1.59.2"), true);
  assert.equal(lib.newerThan("1.59.10", "1.59.9"), true);
  assert.equal(lib.newerThan("1.60.0", "1.59.99"), true);
  assert.equal(lib.newerThan("2.0.0", "1.99.99"), true);
  assert.equal(lib.newerThan("1.59.2", "1.59.2"), false);
  assert.equal(lib.newerThan("1.59.2", "1.59.3"), false);
  assert.equal(lib.newerThan("1.59", "1.59.0"), false);
});

test("the index.html loader picks a stored version the same way", () => {
  // the loader runs before app.js, so it has its own copy of the comparison
  const html = readFileSync(join(ROOT, "app", "index.html"), "utf8");
  const src = /(function newer\(a, b\) \{[^\n]*\})/.exec(html)[1];
  const newer = vm.runInNewContext("(" + src + ")");
  for (const [a, b] of [
    ["1.59.3", "1.59.2"],
    ["1.59.10", "1.59.9"],
    ["1.59.2", "1.59.2"],
    ["1.59.2", "1.60.0"],
    ["2.0.0", "1.99.99"]
  ]) {
    assert.equal(newer(a, b), lib.newerThan(a, b), a + " vs " + b);
  }
});

test("sha256 matches Node's, for the update bundle's fingerprint", () => {
  const cases = ["", "abc", "é à ç ü 中文 🎵", "a".repeat(55), "a".repeat(56), "a".repeat(64), "x".repeat(100000)];
  for (const text of cases) {
    assert.equal(lib.sha256(text), createHash("sha256").update(text, "utf8").digest("hex"), "length " + text.length);
  }
});

test("sha256 matches the published bundle's .sha256 file format", () => {
  const body = JSON.stringify({ version: "9.9.9", html: "<p>«</p>", notes: { fr: "é", en: "e" } });
  assert.match(lib.sha256(body), /^[0-9a-f]{64}$/);
});

test("esc escapes what XML and HTML need, double quotes included", () => {
  assert.equal(lib.esc('Rock & "Roll" <live>'), "Rock &amp; &quot;Roll&quot; &lt;live&gt;");
  assert.equal(lib.esc(42), "42");
});

test("db and delayWords write the subwoofer values", () => {
  assert.equal(lib.db(3), "+3 dB");
  assert.equal(lib.db(-2), "−2 dB");
  assert.equal(lib.db(0), "0 dB");
  assert.equal(lib.delayWords(0), "Aucun");
  assert.equal(lib.delayWords(5), "5 ms au caisson");
  assert.equal(lib.delayWords(-5), "5 ms aux enceintes");
});

test("isIPv4 takes a full address only", () => {
  for (const ok of ["192.168.1.50", "10.0.0.1", "0.0.0.0", "255.255.255.255"]) {
    assert.equal(lib.isIPv4(ok), true, ok);
  }
  for (const bad of ["192.168.1.", "192.168.1", "192.168.1.256", "1.2.3.4.5", "a.b.c.d", "", "192.168.01.1000"]) {
    assert.equal(lib.isIPv4(bad), false, bad);
  }
});
