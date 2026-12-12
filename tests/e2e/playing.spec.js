import { expect, test } from "@playwright/test";
import { KEY, SONG, VERSION, openApp, press } from "./app.js";

test("shows the song the WiiM plays", async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate((m) => {
    window.__test.meta(m);
    window.__test.play(30, 200);
  }, SONG);
  await expect(page.locator("#title")).toHaveText(SONG.trackMetaData["dc:title"]);
  await expect(page.locator("#artist")).toContainText("Mariah Carey");
  expect(errors).toEqual([]);
});

test("every settings page opens without an error", async ({ page }) => {
  const errors = await openApp(page);
  for (const name of ["son", "caisson", "pieces", "affichage", "foyer", "telecommande", "systeme"]) {
    await page.evaluate((n) => window.__test.open(n), name);
    await expect(page.locator("#list")).toHaveClass(/on/);
    await expect(page.locator("#rows .row, #rows > div").first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("Settings > System shows the version from package.json", async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => window.__test.open(null));
  await expect(page.locator("#rows")).toContainText("version " + VERSION);
});

test("the app speaks English when asked", async ({ page }) => {
  const errors = await openApp(page, { lang: "en" });
  await page.evaluate(() => window.__test.open(null));
  await expect(page.locator("#listName")).toHaveText("Settings");
  await expect(page.locator("#rows")).toContainText("Sound");
  await expect(page.locator("#rows")).not.toContainText("Réglages");
  expect(errors).toEqual([]);
});

test("Back on the settings page closes it", async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => window.__test.open(null));
  await expect(page.locator("#list")).toHaveClass(/on/);
  await press(page, KEY.BACK);
  await expect(page.locator("#list")).not.toHaveClass(/on/);
});

test("the support card shows its QR code and any key closes it", async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => window.__test.support.show(true));
  await expect(page.locator("#support")).toHaveClass(/show/);
  expect(await page.locator("#support img").getAttribute("src")).toMatch(/^data:image\/svg\+xml/);
  await expect(page.locator("#support em")).toHaveText("ko-fi.com/mathieugiosi");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#support")).not.toHaveClass(/show/);
  expect(errors).toEqual([]);
});

const LIVING = { friendlyName: "Living Room", modelName: "WiiM Ultra", location: "http://192.168.1.20:49152/description.xml" };
const BASEMENT = { friendlyName: "Basement", modelName: "WiiM Mini", location: "http://192.168.1.30:49152/description.xml" };

test("OK shows another WiiM on this TV, OK held makes it the default", async ({ page }) => {
  const errors = await openApp(page, { lang: "fr" });
  await page.evaluate(([a, b]) => window.__test.players([a, b], true), [LIVING, BASEMENT]);
  await page.evaluate(() => window.__test.open("pieces"));
  await expect(page.locator("#rows")).toContainText("WiiM par défaut");
  await press(page, KEY.OK); // the WiiM shown: opens every WiiM on the network
  await expect(page.locator("#listName")).toHaveText("WiiM du réseau");
  await press(page, KEY.DOWN);
  await page.waitForTimeout(750); // the app ignores a second OK within 700 ms
  await press(page, KEY.OK);
  let sent = await page.evaluate(() => window.__test.sent.slice());
  expect(sent).toContain("wtv-follow:" + BASEMENT.location);
  expect(sent.filter((x) => x.startsWith("device-set"))).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem("follow"))).toBeNull(); // shown for now only
  await page.evaluate((k) => window.__test.key(k, true), KEY.OK); // the same OK, held
  expect(await page.evaluate(() => localStorage.getItem("follow"))).toBe(BASEMENT.location);
  await expect(page.locator("#rows .row", { hasText: "Basement" })).toContainText("Par défaut");
  expect(errors).toEqual([]);
});

test("the subwoofer of another WiiM can be set without showing it", async ({ page }) => {
  const errors = await openApp(page, { lang: "fr" });
  await page.evaluate(([a, b]) => window.__test.players([a, b], true), [LIVING, BASEMENT]);
  await page.evaluate(() => window.__test.open("son"));
  await expect(page.locator("#rows .row").first()).toContainText("Appareil");
  await press(page, KEY.OK);
  await press(page, KEY.DOWN);
  await page.waitForTimeout(750);
  await press(page, KEY.OK); // Basement
  await expect(page.locator("#rows .row").first()).toContainText("Basement");
  await expect(page.locator("#rows")).not.toContainText("Volume"); // the volume stays the shown WiiM's
  const sent = await page.evaluate(() => window.__test.sent.slice());
  expect(sent).toContain("wtv-api:" + BASEMENT.location + ":getSubLPF");
  expect(errors).toEqual([]);
});

test("a WiiM never seen before is announced once", async ({ page }) => {
  await openApp(page, { lang: "fr" });
  await page.evaluate((a) => window.__test.newDevices([a]), LIVING); // first start: noted silently
  await expect(page.locator("#osd")).not.toHaveClass(/on/);
  await page.evaluate(([a, b]) => window.__test.newDevices([a, b]), [LIVING, BASEMENT]);
  await expect(page.locator("#osd")).toHaveClass(/on/);
  await expect(page.locator("#osdText")).toContainText("Nouvel appareil trouvé : Basement");
});

test("without the WiiM TV server, the default WiiM is not offered", async ({ page }) => {
  await openApp(page, { lang: "fr" });
  await page.evaluate(() =>
    window.__test.players([{ friendlyName: "A", modelName: "WiiM", location: "http://192.168.1.20:49152/description.xml" }])
  );
  await page.evaluate(() => window.__test.open("pieces"));
  await expect(page.locator("#rows")).toContainText("Chercher d'autres lecteurs");
  await expect(page.locator("#rows")).not.toContainText("WiiM par défaut");
});
