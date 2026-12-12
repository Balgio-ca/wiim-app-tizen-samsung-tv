#!/usr/bin/env node
// Lints the TV app the way it runs: app/src/*.js joined into one closure (as tools/build.mjs does),
// then reports each problem at its line in its own app/src file. Other files are linted as they are.
import { ESLint } from "eslint";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { joinApp } from "./build.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const fix = process.argv.includes("--fix");
const eslint = new ESLint({ cwd: ROOT });

// where each app/src file starts in the joined text
const srcDir = join(ROOT, "app", "src");
const joined = joinApp(srcDir),
  lines = joined.split("\n");
const map = [];
let at = lines.indexOf("(function () {") + 2; // the closure's "use strict" line, after app/lib.js
for (const f of readdirSync(srcDir)
  .filter((n) => /^\d\d-[a-z0-9-]+\.js$/.test(n))
  .sort()) {
  const n = readFileSync(join(srcDir, f), "utf8").split("\n").length - 1;
  map.push({ file: "app/src/" + f, from: at + 1, to: at + n });
  at += n;
}
const place = (line) => {
  const m = map.find((x) => line >= x.from && line <= x.to);
  return m ? { file: m.file, line: line - m.from + 1 } : { file: "app/app.js (joined)", line };
};

let problems = 0;
const [app] = await eslint.lintText(joined, { filePath: join(ROOT, "app", "app.js") });
for (const m of app.messages) {
  const p = place(m.line);
  console.log(`${p.file}:${p.line}:${m.column}  ${m.severity === 2 ? "error" : "warning"}  ${m.message}  ${m.ruleId || ""}`);
  problems++;
}
const exists = (p) => {
  try {
    readFileSync(join(ROOT, p));
    return true;
  } catch (e) {
    return e.code === "EISDIR";
  }
};
const others = await eslint.lintFiles(
  ["app/i18n.js", "tools", "eslint.config.js", "updates/src", "tests", "playwright.config.js"].filter(exists)
);
if (fix) {
  await ESLint.outputFixes(others);
}
const out = (await eslint.loadFormatter("stylish")).format(others);
if (out) {
  console.log(out);
}
problems += others.reduce((n, r) => n + r.errorCount + r.warningCount, 0);
if (problems) {
  console.log(problems + " problem(s)");
  process.exit(1);
}
console.log("lint: no problems");
