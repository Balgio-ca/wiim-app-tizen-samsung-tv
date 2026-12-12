// Builds the website in build/site: site/, the screenshots, the compose files and the TV app as a live demo.
// Usage: node tools/build.mjs --no-dist && node tools/build-site.mjs
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const out = join(root, "build", "site");
if (!existsSync(join(root, "build", "app", "app.js"))) {
  console.error("build the app first: node tools/build.mjs --no-dist");
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, "site"), out, { recursive: true });
cpSync(join(root, "docs", "images"), join(out, "img"), { recursive: true });
cpSync(join(root, "app", "icon.png"), join(out, "img", "icon.png"));
cpSync(join(root, "build", "app"), join(out, "demo"), { recursive: true });
rmSync(join(out, "demo", "config.xml"), { force: true });
// the Samsung TV library exists only on the TV
const demoHtml = join(out, "demo", "index.html");
// the demo has no server: the emulator in the page (emu.js) stands in for the socket.io client
const html = readFileSync(demoHtml, "utf8")
  .replace(/\s*<script src="\$WEBAPIS[^"]*"><\/script>/, "")
  .replace('<script src="socket.io.min.js"></script>', '<script src="../emu.js"></script>');
if (!html.includes("../emu.js")) {
  throw new Error("build-site: the socket.io script tag of the app was not found");
}
writeFileSync(demoHtml, html);
rmSync(join(out, "demo", "socket.io.min.js"), { force: true });
const compose = {
  host: readFileSync(join(root, "install", "docker-compose.yml"), "utf8"),
  desktop: readFileSync(join(root, "install", "docker-compose.desktop.yml"), "utf8")
};
writeFileSync(join(out, "compose.js"), "window.COMPOSE = " + JSON.stringify(compose) + ";\n");
console.log("build/site: done");
