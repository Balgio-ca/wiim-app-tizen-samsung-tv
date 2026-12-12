// ---- updates: the app checks once a day, downloads a newer version into the TV and can go back ----
// the same daily check counts the TV anonymously (random id, version, language) unless turned off
var UPDATE_URL = store("updUrl") || "https://wiim-tv-updates.mgexpertisemarketing.workers.dev";
var BUNDLED = window.WTV_BUNDLED || VERSION,
  RUNNING_STORED = !!window.WTV_STORED;
var NOTES = /*__NOTES__*/ {}; // filled by tools/build.mjs from app/notes.json
var upd = { state: "", latest: "", sha: "", bundle: "", busy: false };
function installId() {
  var id = store("wtv.id");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id || "")) {
    var b = [];
    for (var i = 0; i < 16; i++) {
      b.push(Math.floor(Math.random() * 256));
    }
    try {
      var c = new Uint8Array(16);
      window.crypto.getRandomValues(c);
      b = [].slice.call(c);
    } catch (e) {
      /* Math.random kept */
    }
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    var h = b
      .map(function (x) {
        return (x < 16 ? "0" : "") + x.toString(16);
      })
      .join("");
    id = h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
    store("wtv.id", id);
  }
  return id;
}
function statsOn() {
  return store("stats") !== "0";
}
function newerThan(a, b) {
  a = String(a).split(".");
  b = String(b).split(".");
  for (var i = 0; i < 3; i++) {
    var d = (Number(a[i]) || 0) - (Number(b[i]) || 0);
    if (d) {
      return d > 0;
    }
  }
  return false;
}
function updMode() {
  return store("updMode") || "ask";
}
var UPD_MODES = { ask: "Me demander", auto: "Automatique", off: "Jamais" };
// SHA-256 of the UTF-8 bytes of a text (no WebCrypto on every TV)
function sha256(text) {
  var bytes = unescape(encodeURIComponent(text)),
    K = [],
    H = [1779033703, -1150833019, 1013904242, -1521486534, 1359893119, -1694144372, 528734635, 1541459225],
    n = 2,
    c = 0;
  while (c < 64) {
    var prime = true;
    for (var d = 2; d * d <= n; d++) {
      if (n % d === 0) {
        prime = false;
        break;
      }
    }
    if (prime) {
      K[c++] = (Math.pow(n, 1 / 3) * 4294967296) | 0;
    }
    n++;
  }
  var len = bytes.length,
    words = [],
    i;
  for (i = 0; i < len; i++) {
    words[i >> 2] |= bytes.charCodeAt(i) << (24 - (i % 4) * 8);
  }
  words[len >> 2] |= 0x80 << (24 - (len % 4) * 8);
  var total = (((len + 8) >> 6) + 1) * 16;
  for (i = (len >> 2) + 1; i < total; i++) {
    words[i] = words[i] | 0;
  }
  words[total - 1] = len * 8;
  words[total - 2] = Math.floor(len / 536870912);
  var w = [];
  for (var j = 0; j < total; j += 16) {
    var a = H.slice(0);
    for (i = 0; i < 64; i++) {
      if (i < 16) {
        w[i] = words[j + i] | 0;
      } else {
        var x = w[i - 15],
          y = w[i - 2];
        w[i] =
          ((((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) +
            (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10)) +
            w[i - 7] +
            w[i - 16]) |
          0;
      }
      var e = a[4],
        t1 =
          (a[7] +
            (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) +
            ((e & a[5]) ^ (~e & a[6])) +
            K[i] +
            w[i]) |
          0;
      var f = a[0],
        t2 =
          ((((f >>> 2) | (f << 30)) ^ ((f >>> 13) | (f << 19)) ^ ((f >>> 22) | (f << 10))) + ((f & a[1]) ^ (f & a[2]) ^ (a[1] & a[2]))) | 0;
      a = [(t1 + t2) | 0].concat(a.slice(0, 7));
      a[4] = (a[4] + t1) | 0;
    }
    for (i = 0; i < 8; i++) {
      H[i] = (H[i] + a[i]) | 0;
    }
  }
  return H.map(function (v) {
    return ("00000000" + (v >>> 0).toString(16)).slice(-8);
  }).join("");
}
function updCheck(manual) {
  if (upd.busy) {
    return;
  }
  if (!manual && Date.now() - (Number(store("upd.checked")) || 0) < 20 * 3600000) {
    return;
  }
  store("upd.checked", String(Date.now()));
  var q = "?v=" + encodeURIComponent(VERSION) + (statsOn() ? "&id=" + installId() + "&lang=" + encodeURIComponent(lang) : "");
  if (manual) {
    upd.state = "Recherche...";
    drawList();
  }
  hit(UPDATE_URL + "/v1/check" + q, "GET", 8000, function (st, text) {
    var r = null;
    try {
      r = st === 200 ? JSON.parse(text) : null;
    } catch (e) {
      r = null;
    }
    if (!r) {
      upd.state = manual ? "Service injoignable" : "";
      drawList();
      return;
    }
    upd.latest = r.latest || "";
    upd.sha = r.sha256 || "";
    upd.bundle = r.bundle || "";
    var have = store("upd.active") || BUNDLED;
    if (!upd.latest || !newerThan(upd.latest, VERSION)) {
      upd.state = "À jour";
      drawList();
      return;
    }
    if (newerThan(have, upd.latest) || have === upd.latest) {
      upd.state = "Prête au prochain démarrage";
      drawList();
      return;
    }
    upd.state = "Version " + upd.latest + " disponible";
    drawList();
    if (manual) {
      return;
    }
    if (updMode() === "auto") {
      updInstall(false);
    } else if (updMode() === "ask" && store("upd.told") !== upd.latest) {
      store("upd.told", upd.latest);
      osd("Version " + upd.latest + " disponible : Réglages > Système > Mises à jour");
    }
  });
}
// download, check the fingerprint, keep it next to the current version, and start it now or at the next start
function updInstall(now) {
  if (upd.busy || !upd.bundle) {
    return;
  }
  upd.busy = true;
  upd.state = "Téléchargement...";
  drawList();
  hit(upd.bundle, "GET", 60000, function (st, text) {
    upd.busy = false;
    var pkg = null;
    if (st === 200 && sha256(text) === upd.sha) {
      try {
        pkg = JSON.parse(text);
      } catch (e) {
        pkg = null;
      }
    }
    if (!pkg || pkg.version !== upd.latest || typeof pkg.html !== "string" || pkg.html.indexOf("WTV_STORED") === -1) {
      upd.state = st === 200 ? "Téléchargement abîmé, rien n'a changé" : "Téléchargement impossible";
      drawList();
      return;
    }
    var before = store("upd.active") || "";
    // keep only the version being replaced, for the way back
    Object.keys(localStorage).forEach(function (k) {
      var m = k.match(/^upd\.(?:pkg|notes)\.(.+)$/);
      if (m && m[1] !== before) {
        try {
          localStorage.removeItem(k);
        } catch (e) {
          /* gone */
        }
      }
    });
    try {
      localStorage.setItem("upd.pkg." + pkg.version, pkg.html);
      localStorage.setItem("upd.notes." + pkg.version, JSON.stringify(pkg.notes || {}));
    } catch (e) {
      upd.state = "Mémoire de la télé pleine, rien n'a changé";
      drawList();
      return;
    }
    store("upd.prev", before);
    store("upd.active", pkg.version);
    upd.state = "Prête au prochain démarrage";
    drawList();
    if (now) {
      osd("Version " + pkg.version + " installée. Redémarrage...");
      setTimeout(function () {
        location.reload();
      }, 1200);
    } else {
      osd("La version " + pkg.version + " est prête : elle démarre au prochain lancement de l'app");
    }
  });
}
function updUse(v) {
  var cur = store("upd.active") || "";
  store("upd.prev", cur);
  store("upd.active", v || "");
  if (!v) {
    try {
      localStorage.removeItem("upd.active");
    } catch (e) {
      /* none */
    }
  }
  store("upd.fails", "0");
  osd("Redémarrage...");
  setTimeout(function () {
    location.reload();
  }, 900);
}
function notesFor(v) {
  var n = NOTES[v];
  if (!n) {
    try {
      n = JSON.parse(store("upd.notes." + v) || "null");
    } catch (e) {
      n = null;
    }
  }
  return n ? (lang === "fr" ? n.fr : n.en || n.fr) || "" : "";
}
function pageUpdates() {
  openPage(
    {
      id: "maj",
      read: function () {
        var prev = store("upd.prev"),
          rows = [
            {
              title: "Version en cours",
              val: RUNNING_STORED ? VERSION : VERSION + " (d'origine)",
              help: RUNNING_STORED
                ? "Cette version a été téléchargée par l'app. La version installée sur la télé, dite d'origine, est la " + BUNDLED + "."
                : "La version installée sur la télé avec apps2samsung."
            },
            {
              title: "Rechercher une mise à jour",
              val: upd.state || "Vérifier",
              help: "Demande au service de mises à jour s'il existe une version plus récente.",
              run: function () {
                updCheck(true);
              }
            }
          ];
        if (upd.latest && newerThan(upd.latest, VERSION) && (store("upd.active") || "") !== upd.latest) {
          rows.push({
            title: "Installer la version " + upd.latest,
            val: "Installer",
            help: "Télécharge la nouvelle version, vérifie qu'elle est intacte, puis redémarre l'app avec elle. La version actuelle reste gardée pour revenir en arrière.",
            run: function () {
              updInstall(true);
            }
          });
        }
        rows.push({
          title: "Mode",
          val: UPD_MODES[updMode()],
          help: "Me demander : l'app prévient quand une version sort. Automatique : elle la télécharge et l'utilise au lancement suivant. Jamais : seulement quand tu la cherches ici.",
          adjust: function (x) {
            store("updMode", cycle(UPD_MODES, updMode(), x));
          },
          run: function () {
            store("updMode", cycle(UPD_MODES, updMode(), 1));
            drawList();
          }
        });
        if (prev && store("upd.pkg." + prev) && prev !== VERSION) {
          rows.push({
            title: "Revenir à la version " + prev,
            val: "Revenir",
            help: "Redémarre l'app avec la version utilisée avant la dernière mise à jour.",
            run: function () {
              updUse(prev);
            }
          });
        }
        if (RUNNING_STORED) {
          rows.push({
            title: "Revenir à la version d'origine",
            val: BUNDLED,
            help: "Redémarre l'app avec la version installée sur la télé. Les versions téléchargées restent gardées.",
            run: function () {
              updUse("");
            }
          });
        }
        if (notesFor(VERSION)) {
          rows.push({
            title: "Nouveautés de cette version",
            val: "Voir",
            help: notesFor(VERSION),
            run: function () {
              newsOpen(VERSION);
            }
          });
        }
        return { name: "Mises à jour", info: "WiiM TV " + VERSION, art: "settings", rows: rows };
      }
    },
    0
  );
  if (!upd.state) {
    updCheck(true);
  }
}
// what changed, once after a new version starts
var newsOn = false;
function newsOpen(v) {
  var text = notesFor(v);
  if (!text) {
    return;
  }
  newsOn = true;
  tutoOn = true;
  $("tuto").classList.add("on");
  $("tutoStep").textContent = tr("Nouveautés");
  $("tutoTitle").textContent = tr("Version " + v);
  $("tutoText").textContent = text
    .split("\n")
    .map(function (l) {
      return "— " + l;
    })
    .join("\n");
  $("tutoHint").textContent = tr("OK : fermer");
  $("tutoDots").textContent = "";
}
function updStart() {
  store("upd.ok", VERSION);
  store("upd.fails", "0");
  var rolled = store("upd.rolled");
  if (rolled) {
    try {
      localStorage.removeItem("upd.rolled");
    } catch (e) {
      /* gone */
    }
    osd("La version " + rolled + " ne démarrait pas : l'app est revenue à la " + VERSION);
  }
  var seen = store("upd.seen");
  store("upd.seen", VERSION);
  if (seen && newerThan(VERSION, seen) && !tutoOn && notesFor(VERSION)) {
    newsOpen(VERSION);
  }
  setTimeout(function () {
    updCheck(false);
  }, 20000);
  setInterval(function () {
    updCheck(false);
  }, 3 * 3600000);
}
