// WiiM TV update and usage service.
// GET /v1/check   the TV app asks for the latest version; with an id, it is also counted for the day
// GET /v1/bundle  the app package of a version, served from the GitHub release
// GET /stats      usage page, behind a password (Basic auth, secret STATS_PASSWORD)

const CORS = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const VER = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

// latest release: LATEST (JSON in a var, for tests) or the GitHub release, kept one hour at the edge
async function latest(env, ctx) {
  if (env.LATEST) {
    return JSON.parse(env.LATEST);
  }
  const cache = caches.default,
    key = new Request("https://cache.local/latest/" + env.REPO);
  const hit = await cache.match(key);
  if (hit) {
    return hit.json();
  }
  const r = await fetch("https://api.github.com/repos/" + env.REPO + "/releases/latest", {
    headers: { "User-Agent": "wiim-tv-updates", "Accept": "application/vnd.github+json" }
  });
  if (!r.ok) {
    return null;
  }
  const rel = await r.json(),
    assets = {};
  (rel.assets || []).forEach((a) => {
    assets[a.name] = a.browser_download_url;
  });
  const version = String(rel.tag_name || "").replace(/^v/, "");
  if (!VER.test(version) || !assets["app-bundle.json"] || !assets["app-bundle.sha256"]) {
    return null;
  }
  const sum = await fetch(assets["app-bundle.sha256"], { headers: { "User-Agent": "wiim-tv-updates" } });
  const sha256 = sum.ok ? (await sum.text()).trim().split(/\s+/)[0].toLowerCase() : "";
  if (!/^[0-9a-f]{64}$/.test(sha256)) {
    return null;
  }
  const out = { version, sha256, url: assets["app-bundle.json"] };
  ctx.waitUntil(cache.put(key, new Response(JSON.stringify(out), { headers: { "Cache-Control": "max-age=3600" } })));
  return out;
}

async function check(url, env, ctx) {
  const id = (url.searchParams.get("id") || "").toLowerCase();
  const v = url.searchParams.get("v") || "";
  const lang = (url.searchParams.get("lang") || "")
    .toLowerCase()
    .slice(0, 5)
    .replace(/[^a-z-]/g, "");
  if (ID.test(id) && VER.test(v)) {
    ctx.waitUntil(
      env.DB.prepare(
        "INSERT INTO pings (day, id, version, lang) VALUES (date('now'), ?1, ?2, ?3) ON CONFLICT (day, id) DO UPDATE SET version = excluded.version, lang = excluded.lang"
      )
        .bind(id, v, lang)
        .run()
    );
  }
  const l = await latest(env, ctx);
  if (!l) {
    return json({ latest: null });
  }
  return json({ latest: l.version, sha256: l.sha256, bundle: url.origin + "/v1/bundle?v=" + l.version });
}

async function bundle(url, env, ctx) {
  const l = await latest(env, ctx);
  if (!l || url.searchParams.get("v") !== l.version) {
    return json({ error: "unknown version" }, 404);
  }
  const r = await fetch(l.url, { headers: { "User-Agent": "wiim-tv-updates" }, cf: { cacheTtl: 86400, cacheEverything: true } });
  if (!r.ok) {
    return json({ error: "release asset unavailable" }, 502);
  }
  return new Response(r.body, { headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" } });
}

function allowed(req, env) {
  const h = req.headers.get("Authorization") || "";
  if (!env.STATS_PASSWORD || !h.startsWith("Basic ")) {
    return false;
  }
  let pass = "";
  try {
    pass = atob(h.slice(6)).split(":").slice(1).join(":");
  } catch (e) {
    return false;
  }
  // constant-time comparison
  const a = new TextEncoder().encode(pass),
    b = new TextEncoder().encode(env.STATS_PASSWORD);
  if (a.length !== b.length) {
    return false;
  }
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    d |= a[i] ^ b[i];
  }
  return d === 0;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

async function stats(req, env) {
  if (!allowed(req, env)) {
    return new Response("Password required", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="WiiM TV stats"', "Cache-Control": "no-store" }
    });
  }
  const q = (sql, ...b) =>
    env.DB.prepare(sql)
      .bind(...b)
      .all()
      .then((r) => r.results);
  const one = async (sql) => ((await q(sql))[0] || {}).n || 0;
  const [today, week, month, ever, days, versions, langs] = await Promise.all([
    one("SELECT COUNT(*) n FROM pings WHERE day = date('now')"),
    one("SELECT COUNT(DISTINCT id) n FROM pings WHERE day > date('now', '-7 days')"),
    one("SELECT COUNT(DISTINCT id) n FROM pings WHERE day > date('now', '-30 days')"),
    one("SELECT COUNT(DISTINCT id) n FROM pings"),
    q("SELECT day, COUNT(*) n FROM pings WHERE day > date('now', '-60 days') GROUP BY day ORDER BY day"),
    q("SELECT version, COUNT(DISTINCT id) n FROM pings WHERE day > date('now', '-7 days') GROUP BY version ORDER BY n DESC"),
    q("SELECT lang, COUNT(DISTINCT id) n FROM pings WHERE day > date('now', '-7 days') GROUP BY lang ORDER BY n DESC")
  ]);
  const max = Math.max(1, ...days.map((d) => d.n)),
    W = 900,
    H = 220,
    bw = W / 60;
  const start = Date.now() - 59 * 86400000,
    byDay = Object.fromEntries(days.map((d) => [d.day, d.n]));
  let bars = "";
  for (let i = 0; i < 60; i++) {
    const day = new Date(start + i * 86400000).toISOString().slice(0, 10),
      n = byDay[day] || 0,
      h = Math.round((n / max) * (H - 20));
    bars += `<rect x="${(i * bw + 1).toFixed(1)}" y="${H - h}" width="${(bw - 2).toFixed(1)}" height="${h}" rx="2"><title>${day} : ${n}</title></rect>`;
  }
  const table = (rows, k) =>
    rows.length
      ? rows.map((r) => `<tr><td>${esc(r[k] || "?")}</td><td>${r.n}</td></tr>`).join("")
      : `<tr><td colspan="2">Aucune donnée</td></tr>`;
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>WiiM TV : utilisation</title><style>
body{margin:0;padding:40px;background:#0f1113;color:#eee;font:16px/1.5 -apple-system,Segoe UI,Roboto,sans-serif}h1{font-size:28px;margin:0 0 6px}p.sub{color:#999;margin:0 0 30px}
.k{display:flex;gap:16px;flex-wrap:wrap;margin-bottom:34px}.k div{background:#191c20;border-radius:12px;padding:18px 22px;min-width:150px}.k b{display:block;font-size:34px;color:#FFB45D}.k span{color:#aaa;font-size:14px}
h2{font-size:18px;margin:30px 0 12px}svg rect{fill:#FFB45D}svg{background:#191c20;border-radius:12px;padding:14px;max-width:100%;height:auto}
table{border-collapse:collapse;min-width:280px}td{padding:6px 14px 6px 0;border-bottom:1px solid #2a2e33}td:last-child{text-align:right}.cols{display:flex;gap:60px;flex-wrap:wrap}</style></head><body>
<h1>WiiM TV : utilisation</h1><p class="sub">Télés comptées par un identifiant anonyme, une fois par jour d'utilisation. Les télés qui ont coupé les statistiques ne sont pas comptées.</p>
<div class="k"><div><b>${today}</b><span>aujourd'hui</span></div><div><b>${week}</b><span>sur 7 jours</span></div><div><b>${month}</b><span>sur 30 jours</span></div><div><b>${ever}</b><span>depuis le début</span></div></div>
<h2>Télés actives par jour, 60 derniers jours</h2><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${bars}</svg>
<div class="cols"><div><h2>Versions, 7 derniers jours</h2><table>${table(versions, "version")}</table></div><div><h2>Langues, 7 derniers jours</h2><table>${table(langs, "lang")}</table></div></div>
</body></html>`;
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" }
  });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") {
      return new Response(null, { headers: { ...CORS, "Access-Control-Allow-Methods": "GET" } });
    }
    if (req.method !== "GET") {
      return json({ error: "method" }, 405);
    }
    try {
      if (url.pathname === "/v1/check") {
        return await check(url, env, ctx);
      }
      if (url.pathname === "/v1/bundle") {
        return await bundle(url, env, ctx);
      }
      if (url.pathname === "/stats") {
        return await stats(req, env);
      }
    } catch (e) {
      return json({ error: "server" }, 500);
    }
    return json({ error: "not found" }, 404);
  },
  async scheduled(event, env) {
    await env.DB.prepare("DELETE FROM pings WHERE day < date('now', '-400 days')").run();
  }
};
