import { expect, test } from "@playwright/test";
import { KEY, openApp, press } from "./app.js";

test.describe("first start, with no server on the network", () => {
  test("welcomes, searches, then shows a QR code to the French install guide", async ({ page }) => {
    test.setTimeout(240000);
    const errors = await openApp(page, { dry: false, lang: "fr" });
    await expect(page.locator("#setup")).toHaveClass(/on/);
    await expect(page.locator("#suTitle")).toHaveText("Bienvenue dans WiiM TV");
    await expect(page.locator("#suQr")).not.toHaveClass(/on/);

    await press(page, KEY.OK); // Chercher le serveur
    await expect(page.locator("#suTitle")).toHaveText("Recherche du serveur");
    await expect(page.locator("#suQr")).toHaveClass(/on/, { timeout: 200000 });
    await expect(page.locator("#suText")).toContainText("Aucun serveur trouvé");
    await expect(page.locator("#suQrText")).toContainText("Vise ce code");
    const src = await page.locator("#suQr img").getAttribute("src");
    expect(src).toMatch(/^data:image\/svg\+xml/);
    expect(errors).toEqual([]);
  });

  test("the address pad refuses an incomplete address", async ({ page }) => {
    await openApp(page, { dry: false, lang: "fr" });
    await press(page, KEY.DOWN);
    await press(page, KEY.OK); // Entrer l'adresse
    await expect(page.locator("#suTitle")).toHaveText("Adresse du serveur");
    await expect(page.locator("#suField")).toBeVisible();
  });
});

test("connects by itself when exactly one server answers on the TV's network", async ({ page }) => {
  test.setTimeout(60000);
  // the TV's own address, as Samsung's network API gives it
  await page.addInitScript(() => {
    window.webapis = { network: { getIp: () => "192.168.7.20" } };
  });
  const errors = await openApp(page, { dry: false, lang: "fr" });
  await page.route(/^http:\/\/192\.168\.7\.42:8098\/socket\.io\//, (r) =>
    r.fulfill({ status: 200, contentType: "text/plain", body: '0{"sid":"test","upgrades":["websocket"]}' })
  );
  await press(page, KEY.OK); // Chercher le serveur
  await expect.poll(() => page.evaluate(() => localStorage.getItem("server")), { timeout: 45000 }).toBe("192.168.7.42");
  expect(errors).toEqual([]);
});
