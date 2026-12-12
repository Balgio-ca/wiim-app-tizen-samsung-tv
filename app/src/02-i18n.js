// ---- languages: French is written in the code and is the key; i18n.js holds the others ----
var I18N = window.WNP_I18N || {},
  LANGS = window.WNP_LANGS || [{ code: "fr", name: "Français" }];
var langPick = store("lang") || "auto",
  tvLang = (navigator.language || "fr").slice(0, 2).toLowerCase(),
  lang = "fr",
  trPat = [];
function known(c) {
  return LANGS.some(function (l) {
    return l.code === c;
  });
}
function setLang() {
  lang = langPick !== "auto" && known(langPick) ? langPick : known(tvLang) ? tvLang : "en";
  trPat = [];
  [I18N[lang] || {}, I18N.en || {}].forEach(function (cat) {
    Object.keys(cat).forEach(function (k) {
      if (k.indexOf("{}") === -1) {
        return;
      }
      var re =
        "^" +
        k
          .split("{}")
          .map(function (x) {
            return x.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
          })
          .join("(.+?)") +
        "$";
      trPat.push({ re: new RegExp(re), out: cat[k], w: k.replace(/\{\}/g, "").length });
    });
  });
  trPat.sort(function (a, b) {
    return b.w - a.w;
  });
  document.documentElement.lang = lang;
  trStatic();
}
function look(t) {
  var c = I18N[lang],
    e = I18N.en;
  return c && typeof c[t] === "string" ? c[t] : e && typeof e[t] === "string" ? e[t] : null;
}
function tr(t) {
  if (lang === "fr" || typeof t !== "string" || !t) {
    return t;
  }
  var hit = look(t);
  if (hit !== null) {
    return hit;
  }
  for (var i = 0; i < trPat.length; i++) {
    var m = trPat[i].re.exec(t);
    if (m) {
      return trPat[i].out.replace(/\{(\d)\}/g, function (all, n) {
        return tr(m[Number(n)] || "");
      });
    }
  }
  return t;
}
function coverage(c) {
  var e = I18N.en || {},
    have = I18N[c] || {},
    keys = Object.keys(e);
  if (c === "fr" || c === "en") {
    return 100;
  }
  return keys.length
    ? Math.round(
        (keys.filter(function (k) {
          return typeof have[k] === "string";
        }).length *
          100) /
          keys.length
      )
    : 0;
}
// texts written in index.html, and the bar's labels
function trStatic() {
  [].forEach.call(document.querySelectorAll("[data-label]"), function (el) {
    if (!el.hasAttribute("data-fr")) {
      el.setAttribute("data-fr", el.getAttribute("data-label"));
    }
    el.setAttribute("data-label", tr(el.getAttribute("data-fr")));
  });
  [].forEach.call(document.querySelectorAll("[data-i18n]"), function (el) {
    if (!el.hasAttribute("data-fr")) {
      el.setAttribute("data-fr", el.textContent);
    }
    el.textContent = tr(el.getAttribute("data-fr"));
  });
}
// the TV's own language, when the system gives it (navigator.language is the first guess)
try {
  tizen.systeminfo.getPropertyValue(
    "LOCALE",
    function (l) {
      var c = String((l && l.language) || "")
        .slice(0, 2)
        .toLowerCase();
      if (c && c !== tvLang) {
        tvLang = c;
        setLang();
        drawList();
      }
    },
    function () {
      /* keep the first guess */
    }
  );
} catch (e) {
  /* not on a TV */
}
