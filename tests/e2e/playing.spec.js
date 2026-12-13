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

// the WiiM's memory of what WiiM Home started (BrowseQueue), as the WiiM sends it: QueueContext escaped in SOAP
function queueReply(lists) {
  const items = lists
    .map(
      (l, i) =>
        `<List${i + 1}><Name>${l.name}_#~2026-12-12 10:00:00</Name><ListInfo><Source>${l.source}</Source><SearchUrl>${l.url.replace(/&/g, "&amp;")}</SearchUrl>${l.station ? `<StationID>${l.station}</StationID><SrcParent>${l.name}</SrcParent>` : ""}</ListInfo></List${i + 1}>`
    )
    .join("");
  const ctx = `<PlayListInfo>${items}</PlayListInfo>`;
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><u:BrowseQueueResponse xmlns:u="urn:schemas-wiimu-com:service:PlayQueue:1"><QueueContext>${esc(ctx)}</QueueContext></u:BrowseQueueResponse></s:Body></s:Envelope>`;
}

test("history starts a song again from the WiiM's memory, or from the TIDAL album link", async ({ page }) => {
  const memory = queueReply([
    { name: "My Music Tracks", source: "Tidal", url: "https://api.tidal.com/v1/users/1/favorites/tracks?countryCode=CA&offset=0&limit=50" },
    { name: "KEXP", source: "newTuneIn", url: "https://api.radiotime.com/profiles/s32537/media?partnerId=x", station: "s32537" }
  ]);
  await page.addInitScript((reply) => {
    const open = XMLHttpRequest.prototype.open,
      send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (m, u) {
      this.pq = /\/pq$/.test(u);
      return open.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function () {
      if (!this.pq) {
        return send.apply(this, arguments);
      }
      Object.defineProperty(this, "status", { value: 200 });
      Object.defineProperty(this, "responseText", { value: reply });
      Object.defineProperty(this, "responseXML", { value: null });
      setTimeout(() => this.onload(), 5);
    };
    // a WiiM that answers: replays need one
    let io;
    Object.defineProperty(window, "io", {
      configurable: true,
      get: () => io,
      set(v) {
        io = v;
        Object.defineProperty(v.Socket.prototype, "connected", { configurable: true, get: () => true, set() {} });
      }
    });
  }, memory);
  const errors = await openApp(page);
  const replay = (song) =>
    page.evaluate(async (s) => {
      const t = window.__test,
        n = t.sent.length;
      t.play(10, 200);
      t.replay(s);
      await new Promise((r) => setTimeout(r, 1800));
      return { sent: t.sent.slice(n).join("\n"), osd: document.getElementById("osdText").textContent };
    }, song);

  const radio = await replay({ source: "TuneIn", title: "KEXP", artist: "KEXP", album: "Where the music matters" });
  expect(radio.sent).toContain("<SourceName>newTuneIn</SourceName>");
  expect(radio.sent).toContain("<StationID>s32537</StationID>");
  expect(radio.sent).not.toContain("startOn:");

  const album = await replay({
    source: "Tidal",
    title: "Closer To The Heart",
    artist: "Rush",
    album: "A Farewell To Kings",
    albumId: "632496"
  });
  expect(album.sent).toContain("https://api.tidal.com/v1/albums/632496/tracks?countryCode=CA&amp;offset=0&amp;limit=50");
  // the chosen song plays first, not the album's first track
  expect(album.sent).toContain("startOn:Closer To The Heart");

  const unknown = await replay({ source: "Deezer", title: "x", artist: "y", album: "z" });
  expect(unknown.sent).toBe("");
  expect(unknown.osd).toContain("WiiM Home");
  expect(errors).toEqual([]);
});

test("searching a service lists albums and plays one with the service's own link", async ({ page }) => {
  await page.route(/\/svc\/Qobuz\/search\?q=/, (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [
          { name: "Discovery", albumId: "d1", artist: "Daft Punk", pic: "http://x/d.jpg", source: "Qobuz" },
          { name: "Homework", albumId: "h1", artist: "Daft Punk", pic: "http://x/h.jpg", source: "Qobuz" }
        ]
      })
    })
  );
  await page.addInitScript(() => {
    let io;
    Object.defineProperty(window, "io", {
      configurable: true,
      get: () => io,
      set(v) {
        io = v;
        Object.defineProperty(v.Socket.prototype, "connected", { configurable: true, get: () => true, set() {} });
      }
    });
  });
  const errors = await openApp(page);
  await page.evaluate(() => window.__test.caps(["Qobuz"]));
  await page.evaluate(() => window.__test.search("daft punk"));
  await expect.poll(() => page.evaluate(() => document.getElementById("rows").textContent)).toContain("Discovery");
  const sent = await page.evaluate(async () => {
    const t = window.__test,
      n = t.sent.length;
    t.play(10, 200); // a WiiM that answers
    t.key(40); // down from the search box to the first album
    t.key(13); // OK: play it
    await new Promise((r) => setTimeout(r, 150));
    return t.sent.slice(n).join("\n");
  });
  expect(sent).toContain("CreateQueue");
  expect(sent).toContain("https://www.qobuz.com/api.json/0.2/album/get?album_id=d1");
  expect(errors).toEqual([]);
});

test("a magnifier appears in the library only for a service the WiiM is signed in to", async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => window.__test.caps(["Qobuz"]));
  await expect(page.locator("#shelves .card.loupe")).toHaveCount(1);
  await expect(page.locator("#shelves")).toContainText("Rechercher");
  await page.evaluate(() => window.__test.caps([]));
  await expect(page.locator("#shelves .card.loupe")).toHaveCount(0);
  expect(errors).toEqual([]);
});
