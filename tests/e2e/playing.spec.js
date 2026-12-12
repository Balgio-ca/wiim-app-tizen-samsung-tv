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
