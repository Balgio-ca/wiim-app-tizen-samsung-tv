// Opens the built TV app as a page. dry=1: the app's test mode, where nothing reaches a WiiM or a server
// and window.__test drives it. Without dry, every network request fails, as on a TV with no server.
import { expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const VERSION = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version;
const PAGE = "file://" + join(ROOT, "build", "app", "index.html");

export async function openApp(page, { dry = true, lang = null, query = "" } = {}) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(/^(https?|wss?):/, (r) => r.abort());
  if (lang) {
    await page.addInitScript((l) => localStorage.setItem("lang", l), lang);
  }
  await page.goto(PAGE + "?" + [dry ? "dry=1" : "", query].filter(Boolean).join("&"));
  await expect.poll(() => page.evaluate(() => !!window.__test)).toBe(true);
  return errors;
}

export const KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 10009 };
export const press = (page, code) => page.evaluate((c) => window.__test.key(c), code);

export const SONG = {
  trackMetaData: {
    "dc:title": "Christmas (Baby Please Come Home)",
    "upnp:artist": "Mariah Carey",
    "upnp:album": "Merry Christmas",
    "upnp:albumArtURI": ""
  }
};
