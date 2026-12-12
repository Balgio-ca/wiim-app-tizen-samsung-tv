import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { load, ROOT } from "./helpers.mjs";

const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const notes = JSON.parse(readFileSync(join(ROOT, "app", "notes.json"), "utf8"));
const { window } = load("app/i18n.js");

test("package.json has a MAJOR.MINOR.PATCH version", () => {
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
});

test("every release note has French and English, one change per line", () => {
  for (const [v, n] of Object.entries(notes)) {
    assert.match(v, /^\d+\.\d+\.\d+$/);
    assert.ok(n.fr && n.en, v + " needs fr and en");
    assert.equal(n.fr.split("\n").length, n.en.split("\n").length, v + ": as many lines in fr as in en");
  }
});

test("the release notes run from newest to oldest", () => {
  const versions = Object.keys(notes);
  const sorted = [...versions].sort((a, b) =>
    b
      .split(".")
      .map(Number)
      .reduce((d, x, i) => d || x - a.split(".").map(Number)[i], 0)
  );
  assert.deepEqual(versions, sorted);
});

test("every language listed has a dictionary, and English has every placeholder right", () => {
  const langs = window.WNP_LANGS.map((l) => l.code);
  for (const c of langs.filter((c) => c !== "fr")) {
    assert.ok(window.WNP_I18N[c], "no dictionary for " + c);
  }
  for (const [fr, en] of Object.entries(window.WNP_I18N.en)) {
    const holes = (fr.match(/\{\}/g) || []).length;
    const used = new Set((en.match(/\{\d\}/g) || []).map((x) => Number(x[1])));
    for (const n of used) {
      assert.ok(n >= 1 && n <= holes, `"${fr}": {${n}} but only ${holes} value(s)`);
    }
    assert.ok(en.trim(), `"${fr}" has an empty translation`);
  }
});

test("the French text in the code is translated to English", () => {
  // the strings the app shows go through tr(); a French key without English falls back to French
  const app = readFileSync(join(ROOT, "build", "app", "app.js"), "utf8");
  const en = window.WNP_I18N.en;
  const missing = [];
  for (const m of app.matchAll(/\btr\("((?:[^"\\]|\\.)*)"\)/g)) {
    const key = JSON.parse('"' + m[1] + '"');
    if (!(key in en) && !/\{\}/.test(key)) {
      missing.push(key);
    }
  }
  assert.deepEqual([...new Set(missing)], []);
});
