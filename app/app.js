// WiiM TV, an app for Samsung TVs (Tizen) that shows and controls a WiiM streamer. MIT License.
// WiiM and the WiiM logo are trademarks of Linkplay Technology Inc., the Hi-Res Audio logo of the Japan Audio Society,
// Samsung and Tizen of Samsung Electronics. They belong to their owners: this project is not affiliated with,
// endorsed by or sponsored by these companies.
(function () {
  "use strict";
  // a newer downloaded version is about to replace this page: this copy stays still
  if (window.WTV_SKIP && !window.WTV_STORED) { return; }

  // the WiiM TV server (Docker on a NAS, a Raspberry Pi...): found or typed on the first start, kept on the TV
  var HOST = "";
  try { HOST = localStorage.getItem("server") || ""; } catch (e) { /* no storage */ }
  var SERVER = "http://" + (HOST || "127.0.0.1") + ":8098";
  var VERSION = "1.59.3";
  var VOLUME_STEP = 1;         // one point per press
  var VOLUME_REPEAT_MS = 150;  // slows down a held key
  var ACTION_GAP_MS = 400;     // one press = one skip
  var STALE_MS = 10000;        // no command when the last status is older

  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 10009, EXIT: 10182,
    PLAYPAUSE: 10252, PLAY: 415, PAUSE: 19, STOP: 413, NEXT: 10233, PREV: 10232, FF: 417, RW: 412, VOLUP: 447, VOLDOWN: 448, MUTE: 449 };

  var dryRun = location.search.indexOf("dry=1") !== -1; // tests: nothing reaches the WiiM
  var sent = [];
  var $ = function (id) { return document.getElementById(id); };

  var state = null, stateAt = 0;
  var volume = null, volumeTouchedAt = 0;
  var lastVolumeAt = 0, lastActionAt = 0, backAt = 0;
  var osdTimer = null;
  var saverOff = null;

  function osd(text, percent) {
    $("osdText").textContent = tr(text);
    if (typeof percent === "number") {
      $("fill").style.width = percent + "%";
      $("bar").classList.remove("gone");
    } else {
      $("bar").classList.add("gone");
    }
    $("osd").classList.add("on");
    clearTimeout(osdTimer);
    osdTimer = setTimeout(function () { $("osd").classList.remove("on"); }, 2200);
  }

  function screenSaver(off) {
    if (saverOff === off) { return; }
    try {
      var s = webapis.appcommon.AppCommonScreenSaverState;
      webapis.appcommon.setScreenSaver(off ? s.SCREEN_SAVER_OFF : s.SCREEN_SAVER_ON);
      saverOff = off;
    } catch (e) { /* not on a TV */ }
  }

  // the stage is always 1920x1080; only its scale follows the window
  function fit() {
    var w = window.innerWidth, h = window.innerHeight;
    var scale = h > w * 0.4 ? Math.min(w / 1920, h / 1080) : w / 1920;
    $("stage").style.transform = scale === 1 ? "none" : "scale(" + scale + ")";
    $("diag").textContent = VERSION + "  " + w + " x " + h + "  (" + screen.width + " x " + screen.height + ")";
  }

  function waiting(text) {
    $("waitText").textContent = tr(text);
    $("wait").classList.remove("gone");
  }

  function seconds(t) {
    var p = String(t || "").split(":");
    if (p.length !== 3) { return 0; }
    var n = p[0] * 3600 + p[1] * 60 + parseFloat(p[2]);
    return n > 0 ? n : 0;
  }

  function clock(n) {
    n = Math.max(0, Math.floor(n));
    var h = Math.floor(n / 3600), m = Math.floor(n % 3600 / 60), s = n % 60;
    return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  var base = 0, baseAt = 0, duration = 0;
  function position() { return base + (state === "PLAYING" ? (Date.now() - baseAt) / 1000 : 0); }
  function drawProgress() {
    var pos = seekTo === null ? position() : seekTo;
    if (duration) { pos = Math.min(pos, duration); }
    $("trackFill").style.width = duration ? (pos / duration * 100) + "%" : "0";
    $("played").textContent = stateAt && (duration || pos) ? clock(pos) : "";
    $("left").textContent = stateAt && duration ? "-" + clock(duration - pos) : "";
    $("playIcon").setAttribute("d", state === "PLAYING" || state === "TRANSITIONING" ? ICON.pause : ICON.play);
    $("playIcon").parentNode.parentNode.setAttribute("data-label", tr(state === "PLAYING" || state === "TRANSITIONING" ? "Pause" : "Lecture"));
    $("device").textContent = !stateAt ? "" : state === "PLAYING" ? deviceName : state === "PAUSED_PLAYBACK" ? tr("En pause") : state === "TRANSITIONING" ? tr("Chargement") : "Arrêté";
  }

  var ICON = { play: "M7 4v16l13-8z", pause: "M6 4h4v16H6zM14 4h4v16h-4z" };
  var track = { title: "", artist: "", album: "", pic: "" };
  function load(url, done, ms) {
    var x = new XMLHttpRequest(), over = false;
    function end(v) { if (!over) { over = true; done(v); } }
    x.open("GET", url, true);
    x.timeout = ms || 12000;
    x.onload = function () { var v = null; if (x.status === 200) { try { v = JSON.parse(x.responseText); } catch (e) { v = null; } } end(v); };
    x.onerror = x.ontimeout = function () { end(null); };
    x.send();
  }
  function store(key, value) {
    try { if (value === undefined) { return localStorage.getItem(key); } localStorage.setItem(key, value); } catch (e) { /* no storage */ }
    return value === undefined ? null : value;
  }

  // ---- languages: French is written in the code and is the key; i18n.js holds the others ----
  var I18N = window.WNP_I18N || {}, LANGS = window.WNP_LANGS || [{ code: "fr", name: "Français" }];
  var langPick = store("lang") || "auto", tvLang = (navigator.language || "fr").slice(0, 2).toLowerCase(), lang = "fr", trPat = [];
  function known(c) { return LANGS.some(function (l) { return l.code === c; }); }
  function setLang() {
    lang = langPick !== "auto" && known(langPick) ? langPick : known(tvLang) ? tvLang : "en";
    trPat = [];
    [I18N[lang] || {}, I18N.en || {}].forEach(function (cat) {
      Object.keys(cat).forEach(function (k) {
        if (k.indexOf("{}") === -1) { return; }
        var re = "^" + k.split("{}").map(function (x) { return x.replace(/[.*+?^$()|[\]\\]/g, "\\$&"); }).join("(.+?)") + "$";
        trPat.push({ re: new RegExp(re), out: cat[k], w: k.replace(/\{\}/g, "").length });
      });
    });
    trPat.sort(function (a, b) { return b.w - a.w; });
    document.documentElement.lang = lang;
    trStatic();
  }
  function look(t) {
    var c = I18N[lang], e = I18N.en;
    return c && typeof c[t] === "string" ? c[t] : e && typeof e[t] === "string" ? e[t] : null;
  }
  function tr(t) {
    if (lang === "fr" || typeof t !== "string" || !t) { return t; }
    var hit = look(t);
    if (hit !== null) { return hit; }
    for (var i = 0; i < trPat.length; i++) {
      var m = trPat[i].re.exec(t);
      if (m) { return trPat[i].out.replace(/\{(\d)\}/g, function (all, n) { return tr(m[Number(n)] || ""); }); }
    }
    return t;
  }
  function coverage(c) {
    var e = I18N.en || {}, have = I18N[c] || {}, keys = Object.keys(e);
    if (c === "fr" || c === "en") { return 100; }
    return keys.length ? Math.round(keys.filter(function (k) { return typeof have[k] === "string"; }).length * 100 / keys.length) : 0;
  }
  // texts written in index.html, and the bar's labels
  function trStatic() {
    [].forEach.call(document.querySelectorAll("[data-label]"), function (el) {
      if (!el.hasAttribute("data-fr")) { el.setAttribute("data-fr", el.getAttribute("data-label")); }
      el.setAttribute("data-label", tr(el.getAttribute("data-fr")));
    });
    [].forEach.call(document.querySelectorAll("[data-i18n]"), function (el) {
      if (!el.hasAttribute("data-fr")) { el.setAttribute("data-fr", el.textContent); }
      el.textContent = tr(el.getAttribute("data-fr"));
    });
  }
  // the TV's own language, when the system gives it (navigator.language is the first guess)
  try {
    tizen.systeminfo.getPropertyValue("LOCALE", function (l) {
      var c = String(l && l.language || "").slice(0, 2).toLowerCase();
      if (c && c !== tvLang) { tvLang = c; setLang(); drawList(); }
    }, function () { /* keep the first guess */ });
  } catch (e) { /* not on a TV */ }

  // ---- up next ----
  var nextOn = store("upNext") !== "0";
  function drawNext() {
    var box = $("upnext"), q = lists.queue, t = q[queueIndex - 1];
    box.textContent = "";
    if (!nextOn || radio || repeating() === "one" || opening || !t || t.title !== trackTitle) { return; }
    var coming = q.slice(queueIndex, queueIndex + 3);
    if (!coming.length) { return; }
    box.appendChild(make("h3", "", tr("À suivre")));
    coming.forEach(function (n) {
      var row = make("div", "", n.title);
      if (n.artist && n.artist !== t.artist) { row.appendChild(make("em", "", "  " + n.artist)); }
      box.appendChild(row);
    });
    // long titles first: drop the last rows rather than overflow
    while (box.lastChild && $("info").scrollHeight > $("info").clientHeight) { box.removeChild(box.lastChild); }
    if (box.children.length === 1) { box.textContent = ""; }
  }

  // ---- plain lyrics, when there is no timed version (same service, asked by the TV) ----
  var plain = "", plainKey = "", plainRetryAt = 0, lyricsMissing = false;
  function norm(v) { return String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\(.*?\)|\[.*?\]/g, " ").replace(/[^a-z0-9]+/g, " ").trim(); }
  function plainFor(words) {
    plain = words || "";
    $("plainText").textContent = plain;
    $("plainText").style.transform = "none";
    drawLyrics();
  }
  function findPlain() {
    var key = track.title + "|" + track.artist + "|" + track.album, want = Math.round(duration);
    if (!lyricsOn || radio || !track.title || !track.artist || !want || plainKey === key || Date.now() < plainRetryAt) { return; }
    plainKey = key;
    var q = function (o) { return Object.keys(o).map(function (k) { return k + "=" + encodeURIComponent(o[k]); }).join("&"); };
    load("https://lrclib.net/api/search?" + q({ track_name: track.title, artist_name: track.artist }), function (list) {
      if (plainKey !== key || key !== track.title + "|" + track.artist + "|" + track.album || lines.length) { return; }
      if (!list) { plainKey = ""; plainRetryAt = Date.now() + 60000; return; }
      var best = (Array.isArray(list) ? list : []).filter(function (r) {
        return r && !r.instrumental && r.plainLyrics && norm(r.trackName) === norm(track.title) && norm(r.artistName) === norm(track.artist) && Math.abs(r.duration - want) <= 12;
      }).sort(function (a, b) { return Math.abs(a.duration - want) - Math.abs(b.duration - want); })[0];
      if (best) { plainFor(String(best.plainLyrics).trim()); }
    });
  }
  function scrollPlain() {
    var box = $("plain"), t = $("plainText"), room = box.clientHeight, over = t.offsetHeight - room;
    if (over <= 0 || !duration) { t.style.transform = "none"; return; }
    // the middle of the screen follows the position in the title
    var y = Math.max(0, Math.min(over, position() / duration * t.offsetHeight - room / 2));
    t.style.transform = "translateY(-" + Math.round(y) + "px)";
  }

  function shiftLyrics(step) {
    lyricsOffset = step === 0 ? 0 : Math.max(-10000, Math.min(10000, lyricsOffset + step));
    sent.push("lyrics-offset:" + lyricsOffset);
    if (!dryRun && socket.connected) { socket.emit("lyrics-settings", { features: { lyrics: { offsetMs: lyricsOffset } } }); }
    shownLine = null;
    drawLyrics();
    osd("Paroles : " + offsetWords());
  }
  function offsetWords() {
    return lyricsOffset ? (Math.abs(lyricsOffset) / 1000).toFixed(1).replace(".", ",") + " s plus " + (lyricsOffset > 0 ? "tôt" : "tard") : "sans décalage";
  }

  // ---- ambient view ----
  var ambientMin = Number(store("ambientMin") === null ? 5 : store("ambientMin")), lastKeyAt = Date.now(), ambientOn = false;
  // the ambient mode shows the cover large, or opens the visualizer on its chosen display
  var AMB_KINDS = { pochette: "La pochette en grand", visuel: "Le visualiseur" }, ambKind = store("ambKind") === "visuel" ? "visuel" : "pochette", visFromAmbient = false;
  // at night the whole screen dims, between the chosen hour and 7 h
  var NIGHTS = { off: "Désactivée", "21": "De 21 h à 7 h", "22": "De 22 h à 7 h", "23": "De 23 h à 7 h" }, night = NIGHTS[store("night")] ? store("night") : "off";
  function nightCheck() {
    var h = new Date().getHours(), on = night !== "off" && (h >= Number(night) || h < 7), el = $("night");
    if (el) { el.classList.toggle("on", on); }
  }
  setInterval(nightCheck, 30000);
  setTimeout(nightCheck, 500);
  function drawAmbient() {
    $("ambientPic").classList.toggle("gone", $("cover").classList.contains("gone"));
    if ($("ambientPic").src !== $("cover").src) { swapPic($("ambientPic"), $("cover").src); }
    $("ambientText").textContent = track.title + (track.artist ? "\n" + track.artist : "");
    if (backShown === backCount) { return; }
    backShown = backCount;
    var ctx = $("ambientBack").getContext("2d");
    ctx.clearRect(0, 0, BW, BH);
    ctx.drawImage($("backdrop"), 0, 0);
  }
  function ambient(on) {
    if (on === ambientOn) { return; }
    ambientOn = on;
    if (on) { drawAmbient(); }
    $("ambient").classList.toggle("on", on);
  }
  function checkAmbient() {
    var want = !fireOn && !visOn && ambientMin > 0 && state === "PLAYING" && stateAt > 0 && zone === "none" && !$("stage").classList.contains("lyr") && Date.now() - lastKeyAt > ambientMin * 60000;
    if (want && ambKind === "visuel") { ambient(false); visual(true); visFromAmbient = true; return; }
    ambient(want);
    if (!want) { return; }
    drawAmbient();
  }
  setInterval(checkAmbient, 2000);

  // ---- visualizer: the music measured by a phone in the room, sent through the server (container wiim-visual) ----
  // the phone opens https://<server>:8102 , listens, and sends its levels about 40 times a second:
  // [2, beat, VU, peak, 31 third-octave bands from 20 Hz to 20 kHz], each 0-255
  var VIS_HOST = (location.search.match(/[?&]vis=([^&]+)/) || [])[1] || SERVER.replace(/^https?:\/\//, "").split(":")[0], VIS_WS = "ws://" + VIS_HOST + ":8101/tv", VIS_PAGE = VIS_HOST + ":8102";
  var visOn = false, visWs = null, visPhones = 0, visLast = 0, visRetry = null, visFrameAt = 0, visKey = "";
  var VN = 31, visT = new Float32Array(VN), visS = new Float32Array(VN), visPk = new Float32Array(VN), visPkAt = new Float64Array(VN);
  var visVu = -20, visPeak = -20, visHide = null, visAccent = [233, 180, 95], visAccent2 = [246, 226, 196], visAccentT = [233, 180, 95], visAccent2T = [246, 226, 196], visAccF = [233, 180, 95], visAcc2F = [246, 226, 196], visAccentAt = -1, visTick = 0;
  var VIS_FREQ = { 0: "20", 4: "50", 7: "100", 10: "200", 14: "500", 17: "1k", 20: "2k", 24: "5k", 27: "10k", 30: "20k" };
  // the choices, kept on the TV
  var VIS_MODES = { halo: "Visualiseur", vu: "VU-mètre", analyseur: "Analyseur", cretes: "Crêtes dansantes", vinyle: "Vinyle" };
  var VU_COLORS = { creme: "Crème", ambre: "Ambre", nuit: "Bleu nuit", noir: "Noir" };
  var AN_STYLES = { segments: "Segments", barres: "Barres fines", courbe: "Courbe" };
  var AN_COLORS = { ambre: "Ambre", ivoire: "Ivoire", glacier: "Glacier", pochette: "Couleurs de la pochette" };
  var CARD_MODES = { auto: "Comme le mode foyer", toujours: "Toujours affichée", jamais: "Masquée, plein écran" };
  var pick = function (k, set, d) { var v = store(k); return set[v] ? v : d; };
  var visMode = pick("visMode", VIS_MODES, "vinyle"), vuColor = pick("vuColor", VU_COLORS, "creme"), anStyle = pick("anStyle", AN_STYLES, "segments");
  var anColor = pick("anColor", AN_COLORS, "ambre"), cardMode = pick("visCard", CARD_MODES, "auto");
  // what audiophiles tune: how the needle moves, where 0 VU sits, how long the analyzer keeps its peaks and how fast it falls
  var VU_BALL = { vu: "VU classique (300 ms)", ppm: "Crête (PPM)" };
  var VU_REFS = { auto: "Automatique", "-14": "\u221214 dBFS", "-18": "\u221218 dBFS", "-20": "\u221220 dBFS" };
  var PK_HOLDS = { "0": "Aucun", "1200": "1,2 s", "2500": "2,5 s", "5000": "5 s" };
  var AN_FALLS = { lente: "Lente", normale: "Normale", rapide: "Rapide" }, AN_FALL_K = { lente: 0.035, normale: 0.07, rapide: 0.15 };
  var vuBall = pick("vuBall", VU_BALL, "vu"), vuRef = pick("vuRef", VU_REFS, "auto"), pkHold = pick("pkHold", PK_HOLDS, "1200"), anFall = pick("anFall", AN_FALLS, "normale");
  // one state per needle: left, right (the left one alone in mono)
  var visM = [{ n: -20, v: 0, led: 0 }, { n: -20, v: 0, led: 0 }], visStereoAt = 0, visVuL = -20, visVuR = -20, visPkL = -20, visPkR = -20;
  var VU_THEME = {
    creme: { f: ["#f7ebcf", "#ecdcb6", "#c9b385"], ink: "#231c14", red: "#a8291d", needle: "#16110c", sub: "rgba(40,32,22,.55)", glass: 0.13 },
    ambre: { f: ["#ffdca0", "#f2bb63", "#b5772a"], ink: "#2a1806", red: "#8f1c10", needle: "#1a0f04", sub: "rgba(42,24,6,.55)", glass: 0.12 },
    nuit: { f: ["#4f90de", "#2862b0", "#10336f"], ink: "#eef4ff", red: "#ff8466", needle: "#f6f2ea", sub: "rgba(238,244,255,.6)", glass: 0.08 },
    noir: { f: ["#2c2b29", "#1e1d1c", "#121211"], ink: "#e9dfcc", red: "#d65a3f", needle: "#f0e6d2", sub: "rgba(233,223,204,.5)", glass: 0.06 }
  };
  function anPal() {
    if (anColor === "ivoire") { return ["#efe6d6", "#e2d0b0", "#d2ae7c", "rgba(239,230,214,.07)"]; }
    if (anColor === "glacier") { return ["#c4dcf0", "#93bde0", "#6b98cc", "rgba(196,220,240,.07)"]; }
    if (anColor === "pochette") {
      var a = visAccent, mix = function (k) { return "rgb(" + a.map(function (c) { return Math.round(Math.min(255, c * k)); }).join(",") + ")"; };
      return [mix(1), mix(0.85), mix(0.68), "rgba(" + a.join(",") + ",.08)"];
    }
    return ["#e9b45f", "#e59a4c", "#d9693f", "rgba(233,169,79,.075)"];
  }
  function vuAngle(dbv) {
    var lo = Math.pow(10, -1), hi = Math.pow(10, 3 / 20), v = Math.pow(10, Math.max(-20, Math.min(3, dbv)) / 20);
    return ((v - lo) / (hi - lo) * 92 - 46) * Math.PI / 180;
  }
  function angleToDb(a) {
    var deg = a * 180 / Math.PI, lo = Math.pow(10, -1), hi = Math.pow(10, 3 / 20), v = lo + (deg + 46) / 92 * (hi - lo);
    return 20 * Math.log10(Math.max(0.0001, v));
  }

  // ---- link to the phone ----
  function visConnect() {
    if (!visOn || visWs) { return; }
    try { visWs = new WebSocket(VIS_WS); } catch (e) { visWs = null; visRetry = setTimeout(visConnect, 3000); return; }
    visWs.binaryType = "arraybuffer";
    visWs.onmessage = function (e) {
      if (typeof e.data === "string") {
        var j = {}; try { j = JSON.parse(e.data) || {}; } catch (x) { j = {}; }
        if (j.set) { visApply(j.set); return; }
        if (j.phones !== undefined) { if (j.phones > visPhones) { visTell(); } visPhones = j.phones || 0; visHelp(); }
        return;
      }
      visTake(new Uint8Array(e.data));
    };
    visWs.onopen = visTell;
    visWs.onclose = function () { visWs = null; visPhones = 0; visHelp(); if (visOn) { visRetry = setTimeout(visConnect, 3000); } };
  }
  // the phone chooses what the TV shows; the TV keeps the choice and tells the phone what it shows
  function visCur() { return { mode: visMode, vu: vuColor, style: anStyle, color: anColor, card: cardMode, ref: vuRef }; }
  function visTell() { if (visWs && visWs.readyState === 1) { try { visWs.send(JSON.stringify({ cur: visCur() })); } catch (e) { /* closed */ } } }
  // a change of display dims the screen to black, switches while it is dark, and brings the new one up;
  // its own short timing, whatever the colour fade setting says
  var visDipT = null, visPending = "";
  function visApply(o) {
    var ok = function (v, set, cur) { return typeof v === "string" && set[v] ? v : cur; };
    if (visOn && typeof o.mode === "string" && VIS_MODES[o.mode] && o.mode !== (visPending || visMode)) {
      visPending = o.mode;
      $("visual").classList.add("dip");
      clearTimeout(visDipT);
      visDipT = setTimeout(function () {
        var m2 = visPending; visPending = "";
        ridge = []; visMode = m2; store("visMode", visMode);
        $("visGhost").style.opacity = "0"; visKey = ""; visTell();
        if (visOn) { visCard(); }
        requestAnimationFrame(function () { requestAnimationFrame(function () { $("visual").classList.remove("dip"); }); });
      }, 340);
      var rest = {}; Object.keys(o).forEach(function (k) { if (k !== "mode") { rest[k] = o[k]; } });
      if (Object.keys(rest).length) { visApply(rest); }
      return;
    }
    var m = ok(o.mode, VIS_MODES, visMode), c = ok(o.card, CARD_MODES, cardMode);
    if (m !== visMode) { ridge = []; }
    vuRef = ok(o.ref, VU_REFS, vuRef); store("vuRef", vuRef);
    visMode = m; vuColor = ok(o.vu, VU_COLORS, vuColor); anStyle = ok(o.style, AN_STYLES, anStyle); anColor = ok(o.color, AN_COLORS, anColor);
    store("visMode", visMode); store("vuColor", vuColor); store("anStyle", anStyle); store("anColor", anColor);
    if (c !== cardMode) { cardMode = c; store("visCard", cardMode); if (visOn) { visCard(); } }
    visRestyle(); visTell();
  }
  var visBeatAt = 0;
  function visTake(f) {
    var db = function (x) { return x / 255 * 23 - 20; }, at;
    if (f[0] === 3 && f.length >= 6 + VN) {
      // an interface: a true left and right
      visVuL = db(f[2]); visPkL = db(f[3]); visVuR = db(f[4]); visPkR = db(f[5]);
      visVu = Math.max(visVuL, visVuR); visPeak = Math.max(visPkL, visPkR); visStereoAt = Date.now(); at = 6;
      if (visPkL > 1.5) { visM[0].led = 1; }
      if (visPkR > 1.5) { visM[1].led = 1; }
    } else if (f[0] === 2 && f.length >= 4 + VN) {
      visVu = db(f[2]); visPeak = db(f[3]); visStereoAt = 0; at = 4;
      if (visPeak > 1.5) { visM[0].led = 1; }
    } else { return; }
    for (var i = 0; i < VN; i++) { visT[i] = f[at + i] / 255; }
    visLast = Date.now();
    if (f[1]) { visBeatAt = visLast; }
    if (!visPhones) { visPhones = 1; visHelp(); }
  }
  function visHelp() {
    var quiet = !visPhones || Date.now() - visLast > 4000;
    $("visHelp").classList.toggle("show", visOn && quiet && visMode !== "vinyle");
  }

  // ---- layout: one region for the chosen display, larger when the card is never shown ----
  function visRegion() { return cardMode === "jamais" ? { x: 120, y: 120, w: 1680, h: 820 } : { x: 170, y: 150, w: 1580, h: 470 }; }
  function visStereo() { return Date.now() - visStereoAt < 3000; }
  function visBoxes() {
    var R = visRegion(), vw, vh;
    if (visMode === "vu" && visStereo()) {
      // two meters side by side, left and right
      var gap = 60; vh = Math.min(R.h, (R.w - gap) / 2 / 1.5714); vw = vh * 1.5714;
      var x0 = R.x + (R.w - vw * 2 - gap) / 2, y0 = R.y + (R.h - vh) / 2 + vh * (86 / 420) / 2;
      return { vu: { x: x0, y: y0, w: vw, h: vh, ch: "L" }, vu2: { x: x0 + vw + gap, y: y0, w: vw, h: vh, ch: "R" } };
    }
    if (visMode === "vu") { vh = R.h; vw = vh * 1.5714; return { vu: { x: R.x + (R.w - vw) / 2, y: R.y + vh * (86 / 420) / 2, w: vw, h: vh } }; }
    if (visMode === "halo") { return { halo: true }; }
    if (visMode === "vinyle") { return { vinyl: true }; }
    if (visMode === "cretes") { return { cretes: { x: 0, y: 0, w: 1920, h: 1080 } }; }
    var o = {}; o[visMode === "analyseur" ? "an" : visMode] = { x: R.x, y: R.y, w: R.w, h: R.h }; return o;
  }
  var VIS_FONT = '"SamsungOne", "Samsung Sans", "Helvetica Neue", Arial, sans-serif';
  function spaced(c, text, x, y, gap, align) {
    // the TV's canvas has no letter-spacing: letters are placed one by one
    var w = 0, i;
    for (i = 0; i < text.length; i++) { w += c.measureText(text[i]).width + (i < text.length - 1 ? gap : 0); }
    var cx = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    c.textAlign = "left";
    for (i = 0; i < text.length; i++) { c.fillText(text[i], cx, y); cx += c.measureText(text[i]).width + gap; }
  }
  function rounded(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function bezel(c, b, k) {
    // smoked glass in a thin frame: a colored background still shows through
    var g = c.createLinearGradient(0, b.y, 0, b.y + b.h), m = 12 * k;
    g.addColorStop(0, "rgba(255,246,230,.10)"); g.addColorStop(0.5, "rgba(255,246,230,.04)"); g.addColorStop(1, "rgba(255,246,230,.08)");
    c.fillStyle = g; rounded(c, b.x - m, b.y - m, b.w + 2 * m, b.h + 2 * m, 18 * k); c.fill();
    c.strokeStyle = "rgba(255,246,230,.14)"; c.lineWidth = 1; c.stroke();
  }

  // ---- VU meter (drawn for a 660 x 420 face, scaled to its box) ----
  function vuGeo(b) { var k = b.h / 420; return { k: k, px: b.x + b.w / 2, py: b.y + 436 * k, R: 316 * k, lip: b.y + 334 * k }; }
  function vuStatic(c, b) {
    var g = vuGeo(b), k = g.k, th = VU_THEME[vuColor], P = function (r, a) { return [g.px + Math.cos(a) * r, g.py + Math.sin(a) * r]; };
    var fb = { x: b.x, y: b.y, w: b.w, h: g.lip - b.y };
    bezel(c, fb, k);
    c.save(); rounded(c, fb.x, fb.y, fb.w, fb.h, 7 * k); c.clip();
    var f = c.createRadialGradient(g.px, b.y + 330 * k, 40 * k, g.px, b.y + 200 * k, 520 * k);
    f.addColorStop(0, th.f[0]); f.addColorStop(0.55, th.f[1]); f.addColorStop(1, th.f[2]);
    c.fillStyle = f; c.fillRect(b.x, b.y, b.w, b.h);
    c.strokeStyle = th.sub; c.lineWidth = 1.5 * k;
    c.beginPath(); c.arc(g.px, g.py, g.R - 62 * k, vuAngle(-20) - Math.PI / 2, vuAngle(0) - Math.PI / 2); c.stroke();
    c.fillStyle = th.sub; c.font = "300 " + Math.round(17 * k) + "px " + VIS_FONT; c.textBaseline = "middle"; c.textAlign = "center";
    [20, 40, 60, 80, 100].forEach(function (p) {
      var a = vuAngle(20 * Math.log10(p / 100)) - Math.PI / 2, p1 = P(g.R - 62 * k, a), p2 = P(g.R - 71 * k, a), t = P(g.R - 88 * k, a);
      c.beginPath(); c.moveTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.stroke(); c.fillText(String(p), t[0], t[1]);
    });
    c.strokeStyle = th.ink; c.lineWidth = 2.5 * k;
    c.beginPath(); c.arc(g.px, g.py, g.R, vuAngle(-20) - Math.PI / 2, vuAngle(0) - Math.PI / 2); c.stroke();
    c.strokeStyle = th.red; c.lineWidth = 9 * k;
    c.beginPath(); c.arc(g.px, g.py, g.R + 3.5 * k, vuAngle(0) - Math.PI / 2, vuAngle(3) - Math.PI / 2); c.stroke();
    [-15, -9, -8, -6, -4, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5].forEach(function (d) {
      var a = vuAngle(d) - Math.PI / 2, p1 = P(g.R, a), p2 = P(g.R + 10 * k, a);
      c.strokeStyle = d > 0 ? th.red : th.ink; c.lineWidth = 1.5 * k; c.beginPath(); c.moveTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.stroke();
    });
    c.font = "400 " + Math.round(26 * k) + "px " + VIS_FONT;
    [-20, -10, -7, -5, -3, -2, -1, 0, 1, 2, 3].forEach(function (d) {
      var a = vuAngle(d) - Math.PI / 2, p1 = P(g.R, a), p2 = P(g.R + 20 * k, a), t = P(g.R + 44 * k, a);
      c.strokeStyle = c.fillStyle = d > 0 ? th.red : th.ink; c.lineWidth = 2.5 * k;
      c.beginPath(); c.moveTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.stroke(); c.fillText(String(Math.abs(d)), t[0], t[1]);
    });
    c.font = "300 " + Math.round(30 * k) + "px " + VIS_FONT;
    var e1 = P(g.R + 10 * k, vuAngle(-20) - Math.PI / 2 - 0.09), e2 = P(g.R + 10 * k, vuAngle(3) - Math.PI / 2 + 0.09);
    c.fillStyle = th.ink; c.fillText("−", e1[0], e1[1]); c.fillStyle = th.red; c.fillText("+", e2[0], e2[1]);
    c.fillStyle = th.ink; c.font = "300 " + Math.round(50 * k) + "px " + VIS_FONT; spaced(c, "VU", g.px, b.y + 292 * k, 8 * k, "center");
    c.fillStyle = th.sub; c.font = "400 " + Math.round(14 * k) + "px " + VIS_FONT; spaced(c, "PEAK", b.x + b.w - 66 * k, b.y + 34 * k, 3 * k, "center");
    if (b.ch) { c.fillStyle = th.ink; c.font = "400 " + Math.round(26 * k) + "px " + VIS_FONT; spaced(c, b.ch, b.x + 66 * k, b.y + 40 * k, 0, "center"); }
    c.restore();
  }
  function vuDynamic(c, b, stale, m, vu, pk) {
    var g = vuGeo(b), k = g.k, th = VU_THEME[vuColor], a;
    if (vuBall === "ppm") {
      // a peak meter: it rises almost at once and falls back about 20 dB in 1.7 s
      var tp = stale ? -21 : pk;
      m.n = tp > m.n ? m.n + (tp - m.n) * 0.6 : Math.max(tp, m.n - 0.2);
      a = Math.max(vuAngle(-20) - 0.04, Math.min(vuAngle(3) + 0.05, vuAngle(m.n)));
    } else {
      // a VU: a damped needle that takes about 300 ms to reach the level
      var target = stale ? -21 : vu;
      m.v += (vuAngle(target) - vuAngle(m.n)) * 0.05; m.v *= 0.8;
      a = Math.max(vuAngle(-20) - 0.04, Math.min(vuAngle(3) + 0.05, vuAngle(m.n) + m.v));
      m.n = angleToDb(a);
    }
    c.save(); rounded(c, b.x, b.y, b.w, g.lip - b.y, 7 * k); c.clip();
    var na = a - Math.PI / 2, L = g.R + 16 * k;
    c.strokeStyle = "rgba(0,0,0,.16)"; c.lineWidth = 3 * k;
    c.beginPath(); c.moveTo(g.px + 6 * k, g.py + 4 * k); c.lineTo(g.px + 6 * k + Math.cos(na) * L, g.py + 4 * k + Math.sin(na) * L); c.stroke();
    c.strokeStyle = th.needle; c.lineWidth = 2.2 * k;
    c.beginPath(); c.moveTo(g.px, g.py); c.lineTo(g.px + Math.cos(na) * L, g.py + Math.sin(na) * L); c.stroke();
    // the peak lamp glows softly, it never flashes
    m.led = Math.max(0, m.led - 0.012);
    var lx = b.x + b.w - 66 * k, ly = b.y + 64 * k, glow = Math.min(1, m.led * 1.2), lg = c.createRadialGradient(lx, ly, 0, lx, ly, 16 * k);
    lg.addColorStop(0, "rgba(255," + Math.round(120 + 80 * glow) + ",80," + (0.3 + glow * 0.55) + ")"); lg.addColorStop(0.4, "rgba(170,40,25," + (0.45 + glow * 0.3) + ")"); lg.addColorStop(1, "rgba(170,40,25,0)");
    c.fillStyle = lg; c.beginPath(); c.arc(lx, ly, 16 * k, 0, Math.PI * 2); c.fill();
    // a thin shadow line where the face meets the frame, nothing darker
    c.fillStyle = "rgba(0,0,0,.18)"; c.fillRect(b.x, g.lip - 2, b.w, 2);
    var glass = c.createLinearGradient(b.x, b.y, b.x + b.w * 0.7, b.y + b.h);
    glass.addColorStop(0, "rgba(255,255,255," + th.glass + ")"); glass.addColorStop(0.4, "rgba(255,255,255,.02)"); glass.addColorStop(0.41, "rgba(255,255,255,0)");
    c.fillStyle = glass; c.fillRect(b.x, b.y, b.w, b.h);
    c.restore();
  }

  // ---- analyzer: segments, fine bars or a curve ----
  function anGeo(b) { var k = b.h / 420; return { k: k, x0: b.x + 96 * k, pitch: (b.w - 136 * k) / VN, top: b.y + 46 * k, H: b.h - 108 * k, rows: 26 }; }
  function anStatic(c, b) {
    var g = anGeo(b), k = g.k, pal = anPal(), rowH = g.H / g.rows;
    bezel(c, b, k);
    c.fillStyle = "rgba(0,0,0,.32)"; rounded(c, b.x, b.y, b.w, b.h, 7 * k); c.fill();
    c.font = "300 " + Math.round(17 * k) + "px " + VIS_FONT; c.textBaseline = "middle";
    [0, -12, -24, -36, -48].forEach(function (d) {
      var y = g.top + (-d / 48) * g.H;
      c.fillStyle = "rgba(240,226,200,.45)"; c.textAlign = "right"; c.fillText(d ? "−" + Math.abs(d) : "0", g.x0 - 20 * k, y);
      c.fillStyle = "rgba(240,226,200,.06)"; c.fillRect(g.x0 - 10 * k, Math.round(y), g.pitch * VN + 4 * k, 1);
    });
    for (var i = 0; i < VN; i++) {
      if (anStyle === "segments") { for (var r = 0; r < g.rows; r++) { c.fillStyle = pal[3]; c.fillRect(Math.round(g.x0 + i * g.pitch), g.top + g.H - (r + 1) * rowH + 2, Math.round(g.pitch - 8 * k), rowH - 4); } }
      if (VIS_FREQ[i]) { c.textAlign = "center"; c.fillStyle = "rgba(240,226,200,.5)"; c.fillText(VIS_FREQ[i], g.x0 + i * g.pitch + (g.pitch - 8 * k) / 2, g.top + g.H + 26 * k); }
    }
    c.fillStyle = "rgba(240,226,200,.45)"; c.font = "400 " + Math.round(15 * k) + "px " + VIS_FONT;
    spaced(c, "dB", g.x0 - 20 * k, b.y + 22 * k, 2, "right"); spaced(c, "Hz", g.x0 - 20 * k, g.top + g.H + 26 * k, 2, "right");
  }
  function anDynamic(c, b, now) {
    var g = anGeo(b), k = g.k, pal = anPal(), rowH = g.H / g.rows, base = g.top + g.H, i;
    if (anStyle === "courbe") {
      var pts = [];
      for (i = 0; i < VN; i++) { pts.push([g.x0 + i * g.pitch + (g.pitch - 8 * k) / 2, base - visS[i] * g.H]); }
      var path = function () {
        c.moveTo(pts[0][0], pts[0][1]);
        for (i = 1; i < VN; i++) { var mx = (pts[i - 1][0] + pts[i][0]) / 2, my = (pts[i - 1][1] + pts[i][1]) / 2; c.quadraticCurveTo(pts[i - 1][0], pts[i - 1][1], mx, my); }
        c.lineTo(pts[VN - 1][0], pts[VN - 1][1]);
      };
      var fill = c.createLinearGradient(0, g.top, 0, base);
      fill.addColorStop(0, pal[0]); fill.addColorStop(1, "rgba(0,0,0,0)");
      c.save(); c.globalAlpha = 0.28; c.fillStyle = fill; c.beginPath(); path(); c.lineTo(pts[VN - 1][0], base); c.lineTo(pts[0][0], base); c.closePath(); c.fill(); c.restore();
      c.strokeStyle = pal[0]; c.lineWidth = 2.5 * k; c.lineJoin = "round"; c.beginPath(); path(); c.stroke();
      return;
    }
    for (i = 0; i < VN; i++) {
      var x = Math.round(g.x0 + i * g.pitch), w = Math.round(g.pitch - 8 * k);
      if (anStyle === "barres") {
        var bw = Math.max(3, Math.round(w * 0.5)), bx = x + Math.round((w - bw) / 2), h = visS[i] * g.H, gr = c.createLinearGradient(0, base - g.H, 0, base);
        gr.addColorStop(0, pal[2]); gr.addColorStop(0.35, pal[1]); gr.addColorStop(1, pal[0]);
        c.fillStyle = gr; c.fillRect(bx, base - h, bw, h);
        if (visPk[i] > 0.02) { c.fillStyle = "rgba(255,240,215,.85)"; c.fillRect(bx, Math.round(base - visPk[i] * g.H) - 2, bw, 2); }
        continue;
      }
      var lit = Math.round(visS[i] * g.rows);
      for (var r = 0; r < lit; r++) { c.fillStyle = r >= g.rows - 4 ? pal[2] : r >= g.rows - 9 ? pal[1] : pal[0]; c.fillRect(x, base - (r + 1) * rowH + 2, w, rowH - 4); }
      var pr = Math.min(g.rows - 1, Math.round(visPk[i] * g.rows));
      if (visPk[i] > 0.02 && pr >= lit) { c.fillStyle = "rgba(255,236,205,.9)"; c.fillRect(x, base - (pr + 1) * rowH + 2, w, rowH - 4); }
    }
  }

  // ---- ridges: the spectrum's recent history as stacked lines, calm and monochrome ----
  // the lines glide up continuously between two snapshots, and each line is a smooth curve
  var ridgeCard = 0, ridge = [], ridgeAt = 0, RN = 9, RIDGE_MS = 260, ridgeB = new Float32Array(VN), ridgeS = new Float32Array(VN);
  // ---- dancing peaks: nothing scrolls; the front line bounces with the music and each line behind echoes it ----
  var ridgeV = [], embers = [], ridgeBeat = 0;
  function rgbOf(cs) {
    if (cs.indexOf("rgb") === 0) { return cs.replace(/rgba?\(|\)/g, "").split(",").slice(0, 3).map(Number); }
    return [parseInt(cs.substr(1, 2), 16), parseInt(cs.substr(3, 2), 16), parseInt(cs.substr(5, 2), 16)];
  }
  // a mountain range drawn from the spectrum: the bass on the left, the treble on the right, one sharp crest per band.
  // the front range follows the music quickly; each range behind is the same range a moment earlier, so the crests ripple back
  var peakF = new Float32Array(VN), PR = 9;
  function ridgeDynamic(c, b, now) {
    var i, j, m;
    var beat = visBeatAt > ridgeBeat;
    if (beat) { ridgeBeat = visBeatAt; }
    // quick up, a little slower down: crests jump with the music and do not flicker
    var energy = 0;
    for (i = 0; i < VN; i++) { var t = visT[i]; peakF[i] += (t - peakF[i]) * (t > peakF[i] ? 0.55 : 0.16); energy += peakF[i] / VN; }
    if (ridge.length !== PR) { ridge = []; for (i = 0; i < PR; i++) { ridge.push(Float32Array.from(peakF)); } }
    var F = PR - 1;
    for (i = 0; i < VN; i++) { ridge[F][i] = peakF[i]; }
    for (m = F - 1; m >= 0; m--) { for (i = 0; i < VN; i++) { ridge[m][i] += (ridge[m + 1][i] * 0.92 - ridge[m][i]) * 0.3; } }
    var pal = anPal(), cFront = anColor === "pochette" ? visAccent : rgbOf(pal[0]), cFar = anColor === "pochette" ? visAccent2 : rgbOf(pal[2]);
    var top = 250, bottom = 1010, gap = (bottom - top) / PR, amp = 230, padX = 40;
    c.save();
    c.translate(960, top + (bottom - top) * 0.55); c.scale(1, 0.32);
    var glow = c.createRadialGradient(0, 0, 0, 0, 0, 1000);
    glow.addColorStop(0, "rgba(" + cFront.join(",") + "," + (0.07 + energy * 0.14).toFixed(3) + ")"); glow.addColorStop(1, "rgba(" + cFront.join(",") + ",0)");
    c.fillStyle = glow; c.fillRect(-1000, -1000, 2000, 2000);
    c.restore();
    ridgeCard += (($("visual").classList.contains("show") || $("visual").classList.contains("barup") ? 1 : 0) - ridgeCard) * 0.04;
    c.lineJoin = "round"; c.lineCap = "round";
    var front = null;
    for (var n = 0; n < PR; n++) {
      var row = ridge[n], d = (n + 1) / PR, y0 = top + (n + 1) * gap, pts = [];
      var a2 = amp * (0.45 + 0.55 * d);
      // the spectrum, smoothed between bands, raised to a power so the loud bands stand up as crests and the rest lies low
      var P = 150;
      for (j = 0; j <= P; j++) {
        var u = j / P, pos = u * (VN - 1), ii = Math.floor(pos), f = pos - ii;
        var q0 = row[Math.max(0, ii - 1)], q1 = row[ii], q2 = row[Math.min(VN - 1, ii + 1)], q3 = row[Math.min(VN - 1, ii + 2)];
        var v = 0.5 * ((2 * q1) + (-q0 + q2) * f + (2 * q0 - 5 * q1 + 4 * q2 - q3) * f * f + (-q0 + 3 * q1 - 3 * q2 + q3) * f * f * f);
        var e1 = Math.min(1, Math.min(u, 1 - u) / 0.06), edge = e1 * e1 * (3 - 2 * e1);
        pts.push([u * 1920, y0 - Math.pow(Math.max(0, v), 1.8) * a2 * 1.4 * edge]);
      }
      if (n === F) { front = pts; }
      var curve = function () {
        c.moveTo(pts[0][0], pts[0][1]);
        for (j = 1; j < pts.length - 1; j++) { c.quadraticCurveTo(pts[j][0], pts[j][1], (pts[j][0] + pts[j + 1][0]) / 2, (pts[j][1] + pts[j + 1][1]) / 2); }
        c.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
      };
      var col = [0, 1, 2].map(function (k) { return Math.round(cFar[k] + (cFront[k] - cFar[k]) * d); });
      var deep = [0, 1, 2].map(function (k) { return Math.round(col[k] * (0.07 + 0.12 * (1 - d))); });
      c.beginPath(); curve(); c.lineTo(1920, 1080); c.lineTo(0, 1080); c.closePath();
      c.fillStyle = "rgba(" + deep.join(",") + ",0.94)"; c.fill();
      c.beginPath(); curve();
      c.save(); c.shadowColor = "rgba(" + col.join(",") + ",.6)"; c.shadowBlur = 6 + 14 * d;
      c.strokeStyle = "rgba(" + col.join(",") + "," + (0.3 + 0.65 * d).toFixed(3) + ")";
      c.lineWidth = 1.5 + 1.5 * d;
      c.stroke(); c.restore();
    }
    var top2 = top, RN2 = PR, gap2 = gap;
    // on a beat, a few sparks lift from the highest peaks and drift up, fading out
    if (beat && front && embers.length < 36) {
      for (var t = 0; t < 3; t++) {
        var best = 4 + Math.floor(Math.random() * (front.length - 8)), k2;
        for (k2 = 0; k2 < 6; k2++) { var o = 4 + Math.floor(Math.random() * (front.length - 8)); if (front[o][1] < front[best][1]) { best = o; } }
        if (front[best][1] < top2 + RN2 * gap2 - 40) { embers.push({ x: front[best][0], y: front[best][1] - 4, vx: (Math.random() - 0.5) * 0.3, vy: -0.4 - Math.random() * 0.5, at: now, life: 2200 + Math.random() * 1600, r: 1.4 + Math.random() * 1.6 }); }
      }
    }
    embers = embers.filter(function (e) { return now - e.at < e.life; });
    embers.forEach(function (e) {
      var age = (now - e.at) / e.life, al = Math.sin(age * Math.PI) * 0.55;
      e.x += e.vx; e.y += e.vy; e.vy *= 0.995;
      c.beginPath(); c.arc(e.x, e.y, e.r, 0, 6.283);
      c.fillStyle = "rgba(" + cFront.join(",") + "," + al.toFixed(3) + ")"; c.fill();
    });
    if (ridgeCard > 0.01) {
      var fade = c.createLinearGradient(0, 560, 0, 860);
      fade.addColorStop(0, "rgba(0,0,0,0)"); fade.addColorStop(1, "rgba(0,0,0," + (0.97 * ridgeCard).toFixed(3) + ")");
      c.save(); c.globalCompositeOperation = "destination-out"; c.fillStyle = fade; c.fillRect(0, 560, 1920, 520); c.restore();
    }
  }

  // ---- the visualizer: the cover in a slow halo of light drawn from its own colors ----
  var HN = 180, haloS = new Float32Array(VN);
  var haloMix = 0, haloTurn = 0, haloSrc = "", haloOld = null, haloAt = 0;
  function haloDynamic(c, now) {
    var full = cardMode === "jamais", cx = 960, cy = full ? 540 : 470, side = full ? 440 : 380, R0 = side * 0.5 * 1.32 + 6, i;
    var low = 0, high = 0;
    for (i = 0; i < VN; i++) { haloS[i] += (visS[i] - haloS[i]) * 0.14; if (i < 10) { low += haloS[i]; } else if (i > 18) { high += haloS[i]; } }
    low /= 10; high /= 12;
    // the colors slide between the cover's two colors: bass leans to the first, cymbals and voices to the second
    haloMix += ((high / (low + high + 0.001)) - haloMix) * 0.02;
    haloTurn += 0.0006 + low * 0.002; // the ring turns slowly, a little faster when the bass is strong
    var mixC = function (t) { t = Math.max(0, Math.min(1, t)); return [0, 1, 2].map(function (k) { return Math.round(visAccent[k] + (visAccent2[k] - visAccent[k]) * t); }); };
    var rgba = function (c3, al) { return "rgba(" + c3[0] + "," + c3[1] + "," + c3[2] + "," + al.toFixed(3) + ")"; };
    var gc = mixC(haloMix), energy = (low + high) / 2;
    var glow = c.createRadialGradient(cx, cy, R0 * 0.7, cx, cy, R0 + 380);
    glow.addColorStop(0, rgba(gc, 0.1 + energy * 0.16)); glow.addColorStop(1, rgba(gc, 0));
    c.fillStyle = glow; c.fillRect(0, 0, 1920, 1080);
    c.lineCap = "round"; c.lineWidth = 2.4;
    for (var r = 0; r < HN; r++) {
      var half = r < HN / 2 ? r : HN - 1 - r, pos = half / (HN / 2 - 1) * (VN - 1), j = Math.floor(pos), fr = pos - j;
      var v = haloS[j] * (1 - fr) + haloS[Math.min(VN - 1, j + 1)] * fr, a = r / HN * Math.PI * 2 - Math.PI / 2 + haloTurn, len = 4 + v * 124;
      // each ray takes its color from where it sits around the ring and from the music's balance
      var t = 0.5 + 0.5 * Math.sin(r / HN * Math.PI * 2 + haloTurn * 3) * 0.6 + (haloMix - 0.5) * 0.8;
      c.strokeStyle = rgba(mixC(t), 0.3 + v * 0.66);
      c.beginPath(); c.moveTo(cx + Math.cos(a) * R0, cy + Math.sin(a) * R0); c.lineTo(cx + Math.cos(a) * (R0 + len), cy + Math.sin(a) * (R0 + len)); c.stroke();
    }
    c.strokeStyle = rgba(gc, 0.18); c.lineWidth = 1; c.beginPath(); c.arc(cx, cy, R0 - 10, 0, Math.PI * 2); c.stroke();
    var img = $("cover"), has = img && img.src && !img.classList.contains("gone") && img.naturalWidth > 0, x = cx - side / 2, y = cy - side / 2;
    if (has && img.src !== haloSrc) {
      if (haloSrc && fadeNow()) { haloOld = new Image(); haloOld.src = haloSrc; haloAt = now; }
      haloSrc = img.src;
    }
    var mixT = haloOld && fadeMs ? Math.min(1, (now - haloAt) / fadeMs) : 1;
    if (mixT >= 1) { haloOld = null; }
    c.save(); c.shadowColor = "rgba(0,0,0,.6)"; c.shadowBlur = 70; c.shadowOffsetY = 26;
    rounded(c, x, y, side, side, 12); c.fillStyle = "#151413"; c.fill(); c.restore();
    c.save(); rounded(c, x, y, side, side, 12); c.clip();
    try {
      if (haloOld && haloOld.naturalWidth) { c.drawImage(haloOld, x, y, side, side); }
      if (has) { c.globalAlpha = haloOld ? ease(mixT) : 1; c.drawImage(img, x, y, side, side); c.globalAlpha = 1; }
    } catch (e) { /* not ready */ }
    c.restore();
    if (full) { return; }
    c.textAlign = "center"; c.textBaseline = "alphabetic";
    c.fillStyle = "#f6f1ea"; c.font = "600 46px " + VIS_FONT; c.fillText(String(track.title || "").slice(0, 60), cx, 868);
    c.fillStyle = "rgba(246,241,234,.62)"; c.font = "400 30px " + VIS_FONT; c.fillText(String(track.artist || "").slice(0, 70), cx, 916);
  }


  // ---- the turntable, seen from above: a plinth, a platter, the record with the cover, the arm, the power knob and the speed buttons.
  // it plays at 33 1/3 when the WiiM plays, no phone needed; the arm follows the song from the outer groove to the label ----
  var VINYL_DISCS = { etiquette: "Pochette en étiquette", image: "Disque imprimé" };
  var vinylDisc = VINYL_DISCS[store("vinylDisc")] ? store("vinylDisc") : "etiquette";
  var VINYL_SPEEDS = { auto: "Automatique", "33": "33 tours", "45": "45 tours" };
  var vinylRpmMode = VINYL_SPEEDS[store("vinylRpm")] ? store("vinylRpm") : "auto";
  // a single plays at 45, an album at 33; the services mark singles in the album name ("- Single", "(Single)")
  function vinylIs45() {
    if (vinylRpmMode !== "auto") { return vinylRpmMode === "45"; }
    return /\bsingle\b/i.test(String(track.album || ""));
  }
  // the cover, cropped to its centre square so it is never stretched
  function coverSquare(c, img, x, y, size) {
    var w = img.naturalWidth, h = img.naturalHeight, m = Math.min(w, h);
    c.drawImage(img, (w - m) / 2, (h - m) / 2, m, m, x, y, size, size);
  }
  // where the song sits in its album, from the queue: the album is the run of titles around it with the same album
  function vinylAlbum() {
    var q = lists.queue || [], k = queueIndex - 1, t = q[k];
    if (!t || t.title !== trackTitle || !t.album || shuffled()) { return null; }
    var same = function (x) { return x && x.album === t.album && (!t.albumId || !x.albumId || x.albumId === t.albumId); };
    var a = k, b = k;
    while (same(q[a - 1])) { a--; }
    while (same(q[b + 1])) { b++; }
    if (b <= a) { return null; }
    // where each song starts on the record: by its real length when the queue gives every length, otherwise all equal
    var lens = q.slice(a, b + 1).map(function (x) { return x.dur || 0; }), all = lens.every(function (x) { return x > 0; }), tot = 0, at = [0];
    lens.forEach(function (x) { tot += all ? x : 1; at.push(tot); });
    return { i: k - a, n: b - a + 1, at: at.map(function (x) { return x / tot; }) };
  }
  var vinylBase = null, vinylBaseShown = null, vinylMat = null, vinylDiscs = {}, vinylDiscKeys = [], vinylFans = null, vinylFansKey = "";
  // the still layer holds text: draw it again once the fonts have loaded
  if (document.fonts && document.fonts.ready) { document.fonts.ready.then(function () { vinylBase = null; }); }
  var vinylTitle = "", vinylFlipAt = 0, vinylSrc = "", vinylPrev = null;
  var vinylR = 334, vinylSel = 0, vinylAngle = 0, vinylSpeed = 0, vinylArm = 1.75, vinylLift = 1, vinylAt = 0, vinylKnob = 0;
  function vinylDynamic(c, now) {
    var real = vinylAt ? Math.min(2000, now - vinylAt) / 1000 : 0.016, dt = Math.min(0.1, real), fresh = !vinylAt || now - vinylAt > 1000;
    vinylAt = now;
    // a new song turns the record over; the old cover stays on the label until the record is edge-on
    var cs = $("cover").src || "";
    if (cs !== vinylSrc) { if (vinylSrc) { vinylPrev = new Image(); vinylPrev.src = vinylSrc; } vinylSrc = cs; }
    var tt = String(track.title || "");
    if (tt !== vinylTitle) { if (vinylTitle && !fresh) { vinylFlipAt = now; } vinylTitle = tt; }
    var flipK = vinylFlipAt ? Math.min(1, (now - vinylFlipAt) / 1500) : 1, flipping = flipK < 1;
    var playing = state === "PLAYING", acc = visAccent;
    // the power knob turns first, then the platter comes up to speed; it coasts down when the music stops
    vinylKnob += ((playing ? 1 : 0) - vinylKnob) * Math.min(1, dt * 6);
    vinylSpeed += ((playing && vinylKnob > 0.8 ? 1 : 0) - vinylSpeed) * Math.min(1, dt * (playing ? 1.2 : 0.8));
    var is45 = vinylIs45();
    vinylSel += ((is45 ? 1 : 0) - vinylSel) * Math.min(1, dt * 5);
    vinylR += ((is45 ? 196 : 334) - vinylR) * Math.min(1, dt * 3);
    vinylAngle = (vinylAngle + vinylSpeed * real * 6.2832 * (is45 ? 45 : 100 / 3) / 60) % 6.2832;
    // the record's centre is the centre of the screen; the plinth is laid around it
    // the plinth is centred on the screen, at 90 %
    var PW = 1130, PH = 830, PX = 960 - PW / 2, PY = 540 - PH / 2, cx = PX + 485, cy = PY + 390, PR = 352, R = vinylR, L = 455, pvx = cx + 480, pvy = cy - 240;
    var alb = vinylAlbum(), gOut = R * 0.95, gIn = R * (0.42 + 0.14 * vinylSel);
    // what never moves (plinth, platter rim, arm base) is drawn once into its own canvas, with its soft shadows
    if (!vinylBase) {
      vinylBase = document.createElement("canvas"); vinylBase.width = 1920; vinylBase.height = 1080;
      var bc = vinylBase.getContext("2d");
      bc.translate(960, 540); bc.scale(0.9, 0.9); bc.translate(-960, -540);
      bc.save(); bc.shadowColor = "rgba(0,0,0,.7)"; bc.shadowBlur = 90; bc.shadowOffsetY = 40;
      rounded(bc, PX, PY, PW, PH, 26); bc.fillStyle = "#141416"; bc.fill(); bc.restore();
      var top = bc.createLinearGradient(0, PY, 0, PY + PH);
      top.addColorStop(0, "#2c2c30"); top.addColorStop(0.5, "#1d1d20"); top.addColorStop(1, "#161618");
      rounded(bc, PX, PY, PW, PH, 26); bc.fillStyle = top; bc.fill();
      var sheen = bc.createLinearGradient(PX, PY, PX + PW, PY + PH);
      sheen.addColorStop(0, "rgba(255,255,255,.06)"); sheen.addColorStop(0.35, "rgba(255,255,255,0)"); sheen.addColorStop(0.7, "rgba(255,255,255,.025)"); sheen.addColorStop(1, "rgba(255,255,255,0)");
      rounded(bc, PX, PY, PW, PH, 26); bc.fillStyle = sheen; bc.fill();
      rounded(bc, PX + 1, PY + 1, PW - 2, PH - 2, 25); bc.strokeStyle = "rgba(255,255,255,.09)"; bc.lineWidth = 2; bc.stroke();
      bc.save(); bc.shadowColor = "rgba(0,0,0,.6)"; bc.shadowBlur = 30; bc.shadowOffsetY = 10;
      bc.beginPath(); bc.arc(cx, cy, PR, 0, 6.2832); bc.fillStyle = "#3a3a3e"; bc.fill(); bc.restore();
      var rim = bc.createLinearGradient(cx - PR, cy - PR, cx + PR, cy + PR);
      rim.addColorStop(0, "#9a9ba0"); rim.addColorStop(0.45, "#4b4c50"); rim.addColorStop(0.55, "#5a5b60"); rim.addColorStop(1, "#a7a8ad");
      bc.beginPath(); bc.arc(cx, cy, PR, 0, 6.2832); bc.fillStyle = rim; bc.fill();
      bc.beginPath(); bc.arc(pvx, pvy, 58, 0, 6.2832); bc.fillStyle = "#101012"; bc.fill();
      bc.beginPath(); bc.arc(pvx, pvy, 58, 0, 6.2832); bc.strokeStyle = "rgba(255,255,255,.08)"; bc.lineWidth = 2; bc.stroke();
      var kr0 = 46, ky0 = PY + PH - 105;
      [[PX + 110, "OFF", "ON", "POWER"], [PX + PW - 130, "33", "45", "RPM"]].forEach(function (kb) {
        var x = kb[0], y = ky0;
        bc.font = "600 16px " + VIS_FONT; bc.fillStyle = "rgba(246,241,234,.45)";
        spaced(bc, kb[1], x - 64, y - kr0 - 8, 2, "center"); spaced(bc, kb[2], x + 64, y - kr0 - 8, 2, "center");
        bc.font = "600 14px " + VIS_FONT; bc.fillStyle = "rgba(246,241,234,.4)"; spaced(bc, kb[3], x, y + kr0 + 30, 3, "center");
        bc.save(); bc.shadowColor = "rgba(0,0,0,.7)"; bc.shadowBlur = 18; bc.shadowOffsetY = 8;
        bc.beginPath(); bc.arc(x, y, kr0, 0, 6.2832); bc.fillStyle = "#1a1a1c"; bc.fill(); bc.restore();
        var kn = bc.createLinearGradient(x - kr0, y - kr0, x + kr0, y + kr0);
        kn.addColorStop(0, "#b9babe"); kn.addColorStop(0.5, "#5c5d61"); kn.addColorStop(1, "#9fa0a5");
        bc.beginPath(); bc.arc(x, y, kr0, 0, 6.2832); bc.fillStyle = kn; bc.fill();
        bc.save(); bc.translate(x, y);
        for (var q = 0; q < 36; q++) { bc.rotate(6.2832 / 36); bc.fillStyle = "rgba(0,0,0,.25)"; bc.fillRect(kr0 - 5, -1.5, 5, 3); }
        bc.restore();
        var cap = bc.createRadialGradient(x - 10, y - 12, 2, x, y, kr0 * 0.8);
        cap.addColorStop(0, "#d6d7da"); cap.addColorStop(1, "#6e6f74");
        bc.beginPath(); bc.arc(x, y, kr0 * 0.78, 0, 6.2832); bc.fillStyle = cap; bc.fill();
      });
      // the turning mat: strobe marks on the rim, the rubber, the words printed on it
      vinylMat = document.createElement("canvas"); vinylMat.width = vinylMat.height = PR * 2;
      var mc = vinylMat.getContext("2d");
      mc.translate(PR, PR); mc.fillStyle = "rgba(20,20,22,.55)";
      for (var k = 0; k < 60; k++) { mc.rotate(6.2832 / 60); mc.fillRect(PR - 11, -2.2, 7, 4.4); }
      mc.setTransform(1, 0, 0, 1, PR, PR);
      var mat = mc.createRadialGradient(0, 0, PR * 0.2, 0, 0, PR - 16);
      mat.addColorStop(0, "#1e1e21"); mat.addColorStop(1, "#141416");
      mc.beginPath(); mc.arc(0, 0, PR - 16, 0, 6.2832); mc.fillStyle = mat; mc.fill();
      [0.62, 0.9].forEach(function (g) { mc.beginPath(); mc.arc(0, 0, (PR - 16) * g, 0, 6.2832); mc.strokeStyle = "rgba(255,255,255,.035)"; mc.lineWidth = 6; mc.stroke(); });
      mc.font = "600 15px " + VIS_FONT; mc.fillStyle = "rgba(246,241,234,.22)"; mc.textAlign = "center"; mc.textBaseline = "middle";
      var mt = "MADE WITH LOVE BY MATHIEU GIOSI \u00b7 SAINTE-SOPHIE, QU\u00c9BEC, CANADA", mr = (PR - 16) * 0.76, gap = 3.2, tot = 0, mi;
      for (mi = 0; mi < mt.length; mi++) { tot += mc.measureText(mt[mi]).width + gap; }
      mc.rotate(-tot / mr / 2);
      for (mi = 0; mi < mt.length; mi++) { var cw2 = mc.measureText(mt[mi]).width + gap; mc.rotate(cw2 / mr / 2); mc.fillText(mt[mi], 0, -mr); mc.rotate(cw2 / mr / 2); }
    }
    if (vinylBaseShown !== vinylBase) { vinylBaseShown = vinylBase; var stc = $("visStatic").getContext("2d"); stc.clearRect(0, 0, 1920, 1080); stc.drawImage(vinylBase, 0, 0); }
    c.save(); c.translate(960, 540); c.scale(0.9, 0.9); c.translate(-960, -540);
    c.save(); c.translate(cx, cy); c.rotate(vinylAngle); c.drawImage(vinylMat, -PR, -PR); c.restore();
    // the record, squeezed along one axis while it turns over, its shadow larger as it lifts
    var fk = flipping ? Math.cos(flipK * Math.PI) : 1, lift = flipping ? Math.sin(flipK * Math.PI) : 0;
    c.save(); c.translate(cx, cy); c.scale(1, Math.max(0.015, Math.abs(fk))); c.translate(-cx, -cy);
    var so = 3 + lift * 30, sr = R + 6 + lift * 34, sg = c.createRadialGradient(cx, cy + so, R * 0.85, cx, cy + so, sr);
    sg.addColorStop(0, "rgba(0,0,0,.55)"); sg.addColorStop(1, "rgba(0,0,0,0)");
    c.beginPath(); c.arc(cx, cy + so, sr, 0, 6.2832); c.fillStyle = sg; c.fill();
    var img = $("cover");
    if (flipping && flipK < 0.5 && vinylPrev && vinylPrev.complete && vinylPrev.naturalWidth) { img = vinylPrev; }
    var has = img && img.src && !(img.classList && img.classList.contains("gone")) && img.naturalWidth > 0;
    var picture = vinylDisc === "image" && has, LR = picture ? R * 0.985 : R * (0.36 + 0.14 * vinylSel);
    var bands = [];
    if (alb && alb.n <= 30) { for (var j = 1; j < alb.n; j++) { bands.push(gOut - (gOut - gIn) * alb.at[j]); } } else { bands = [0.62, 0.72, 0.83].map(function (g) { return R * g; }); }
    bands.push(gOut); bands.push(gIn);
    // the record with its cover, its grooves and its edge: redrawn only when one of them changes, then just turned
    var dk = [has ? img.src : acc.join(), picture, Math.round(R), Math.round(LR), bands.map(Math.round).join()].join("|"), disc = vinylDiscs[dk];
    if (!disc) {
      var DR = Math.ceil(R) + 2;
      disc = document.createElement("canvas"); disc.width = disc.height = DR * 2;
      var dc = disc.getContext("2d"); dc.translate(DR, DR);
      dc.beginPath(); dc.arc(0, 0, R, 0, 6.2832); dc.fillStyle = "#0c0c0e"; dc.fill();
      if (!picture) {
        var body = dc.createRadialGradient(0, 0, R * 0.3, 0, 0, R);
        body.addColorStop(0, "#151517"); body.addColorStop(0.7, "#0d0d0f"); body.addColorStop(1, "#161619");
        dc.beginPath(); dc.arc(0, 0, R, 0, 6.2832); dc.fillStyle = body; dc.fill();
      }
      dc.save(); dc.beginPath(); dc.arc(0, 0, LR, 0, 6.2832); dc.clip();
      if (has) { try { coverSquare(dc, img, -LR, -LR, LR * 2); } catch (e) { /* not ready */ } } else { dc.fillStyle = "rgb(" + acc.join(",") + ")"; dc.fillRect(-LR, -LR, LR * 2, LR * 2); }
      var shade = dc.createRadialGradient(0, 0, LR * 0.25, 0, 0, LR);
      shade.addColorStop(0, "rgba(0,0,0,0)"); shade.addColorStop(1, "rgba(0,0,0," + (picture ? 0.35 : 0.25) + ")");
      dc.fillStyle = shade; dc.fillRect(-LR, -LR, LR * 2, LR * 2);
      dc.restore();
      bands.forEach(function (rr) { dc.beginPath(); dc.arc(0, 0, rr, 0, 6.2832); dc.strokeStyle = picture ? "rgba(0,0,0,.3)" : "rgba(255,255,255,.07)"; dc.lineWidth = picture ? 2 : 1.5; dc.stroke(); });
      if (!picture) { dc.beginPath(); dc.arc(0, 0, LR, 0, 6.2832); dc.strokeStyle = "rgba(0,0,0,.55)"; dc.lineWidth = 3; dc.stroke(); }
      dc.beginPath(); dc.arc(0, 0, R - 1, 0, 6.2832); dc.strokeStyle = "rgba(255,255,255,.13)"; dc.lineWidth = 2; dc.stroke();
      // keep the last few: the old and the new cover during a flip, a 33 and a 45
      vinylDiscKeys.push(dk); vinylDiscs[dk] = disc;
      while (vinylDiscKeys.length > 4) { delete vinylDiscs[vinylDiscKeys.shift()]; }
    }
    c.save(); c.translate(cx, cy); c.rotate(vinylAngle); c.drawImage(disc, -disc.width / 2, -disc.height / 2); c.restore();
    // light on the vinyl: two soft fans that stay put while the record turns under them
    var fkey = Math.round(R) + "|" + picture;
    if (vinylFansKey !== fkey) {
      vinylFansKey = fkey; var FR = Math.ceil(R);
      vinylFans = document.createElement("canvas"); vinylFans.width = vinylFans.height = FR * 2;
      var fc = vinylFans.getContext("2d"); fc.translate(FR, FR);
      [[-0.95, -0.55], [2.19, 2.59]].forEach(function (w) {
        var g = fc.createRadialGradient(0, 0, R * 0.2, 0, 0, R);
        g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.55, "rgba(255,255,255," + (picture ? 0.12 : 0.075) + ")"); g.addColorStop(1, "rgba(255,255,255,.02)");
        fc.beginPath(); fc.moveTo(0, 0); fc.arc(0, 0, R - 2, w[0], w[1]); fc.closePath(); fc.fillStyle = g; fc.fill();
      });
    }
    c.drawImage(vinylFans, cx - vinylFans.width / 2, cy - vinylFans.height / 2);
    if (vinylSel > 0.02) {
      var hr = R * 0.217 * vinylSel;
      c.beginPath(); c.arc(cx, cy, hr, 0, 6.2832); c.fillStyle = "#18181b"; c.fill();
      // the 45 adapter: a metal insert with three spokes, it settles in when the record is a 45
      var ad = Math.max(0, (vinylSel - 0.5) * 2), as = hr * (1 + (1 - ad) * 0.5);
      c.save(); c.globalAlpha = ad; c.translate(cx, cy); c.rotate(vinylAngle);
      var asg = c.createRadialGradient(0, 3 + (1 - ad) * 14, as * 0.8, 0, 3 + (1 - ad) * 14, as * 1.25);
      asg.addColorStop(0, "rgba(0,0,0,.5)"); asg.addColorStop(1, "rgba(0,0,0,0)");
      c.beginPath(); c.arc(0, 3 + (1 - ad) * 14, as * 1.25, 0, 6.2832); c.fillStyle = asg; c.fill();
      var ag = c.createLinearGradient(-as, -as, as, as);
      ag.addColorStop(0, "#d8d9dc"); ag.addColorStop(0.5, "#8d8e93"); ag.addColorStop(1, "#c4c5c9");
      c.beginPath(); c.arc(0, 0, as * 0.97, 0, 6.2832); c.fillStyle = ag; c.fill();
      for (var sk = 0; sk < 3; sk++) {
        c.save(); c.rotate(sk * 2.0944);
        c.beginPath(); c.moveTo(as * 0.3, -as * 0.17); c.lineTo(as * 0.78, -as * 0.33); c.arc(0, 0, as * 0.78, -0.4, 0.4); c.lineTo(as * 0.3, as * 0.17); c.closePath();
        c.fillStyle = "#1a1a1d"; c.fill(); c.restore();
      }
      c.beginPath(); c.arc(0, 0, as * 0.97, 0, 6.2832); c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 1.5; c.stroke();
      c.beginPath(); c.arc(0, 0, as * 0.26, 0, 6.2832); c.strokeStyle = "rgba(0,0,0,.35)"; c.lineWidth = 2; c.stroke();
      c.restore();
    }
    var sp = c.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, 10);
    sp.addColorStop(0, "#f4f4f4"); sp.addColorStop(1, "#7a7a7e");
    c.beginPath(); c.arc(cx, cy, 9 - vinylSel * 2, 0, 6.2832); c.fillStyle = sp; c.fill();
    if (flipping) { c.fillStyle = "rgba(0,0,0," + (0.5 * (1 - Math.abs(fk))) + ")"; c.beginPath(); c.arc(cx, cy, R, 0, 6.2832); c.fill(); }
    c.restore();
    // the arm: parked on its rest when nothing plays, on the groove matching the song's progress otherwise
    var prog = duration ? Math.max(0, Math.min(1, position() / duration)) : 0;
    if (alb) { prog = alb.at[alb.i] + prog * (alb.at[alb.i + 1] - alb.at[alb.i]); }
    var rest = Math.atan2(pvy + 400 - pvy, pvx + 35 - pvx), want = rest, down = playing && stateAt > 0 && vinylSpeed > 0.6 && !flipping;
    if (down) {
      // the stylus sits under the cartridge, 34 px past the tube's end and turned 0.38 rad: that point goes on the groove
      var SO = 34, LS = Math.sqrt(L * L + SO * SO + 2 * L * SO * Math.cos(0.38)), dA = Math.atan2(SO * Math.sin(0.38), L + SO * Math.cos(0.38));
      var r = gOut - (gOut - gIn) * prog, dx = cx - pvx, dy = cy - pvy, d = Math.sqrt(dx * dx + dy * dy);
      var aa = (LS * LS - r * r + d * d) / (2 * d), h = Math.sqrt(Math.max(0, LS * LS - aa * aa));
      var bx0 = pvx + aa * dx / d, by0 = pvy + aa * dy / d, s1 = [bx0 + h * dy / d, by0 - h * dx / d], s2 = [bx0 - h * dy / d, by0 + h * dx / d];
      var st = s1[1] > s2[1] ? s1 : s2;
      want = Math.atan2(st[1] - pvy, st[0] - pvx) - dA;
    }
    // it swings over lifted, then lowers; it lifts first, then swings back to its rest
    if (down && Math.abs(want - vinylArm) < 0.01) { vinylLift += (0 - vinylLift) * Math.min(1, dt * 2.5); }
    if (!down) { vinylLift += (1 - vinylLift) * Math.min(1, dt * 3); if (vinylLift < 0.9) { want = vinylArm; } }
    vinylArm += (want - vinylArm) * Math.min(1, dt * (down && vinylLift > 0.5 ? 1.5 : 4));
    var ex = pvx + Math.cos(vinylArm) * L, ey = pvy + Math.sin(vinylArm) * L, bx1 = pvx - Math.cos(vinylArm) * 95, by1 = pvy - Math.sin(vinylArm) * 95;
    var off = 8 + vinylLift * 20;
    c.save(); c.globalAlpha = 0.5 - vinylLift * 0.2; c.strokeStyle = "#000"; c.lineCap = "round"; c.lineWidth = 12;
    c.beginPath(); c.moveTo(bx1 + off, by1 + off * 1.3); c.lineTo(ex + off, ey + off * 1.3); c.stroke(); c.restore();
    var metal = c.createLinearGradient(pvx - 30, pvy - 30, ex + 30, ey + 30);
    metal.addColorStop(0, "#e2e2e5"); metal.addColorStop(0.5, "#8e8f94"); metal.addColorStop(1, "#cfcfd3");
    c.lineCap = "round"; c.strokeStyle = metal; c.lineWidth = 9;
    c.beginPath(); c.moveTo(bx1, by1); c.lineTo(ex, ey); c.stroke();
    c.save(); c.translate(bx1, by1); c.rotate(vinylArm);
    var cw = c.createLinearGradient(0, -24, 0, 24); cw.addColorStop(0, "#6a6b70"); cw.addColorStop(0.5, "#2a2b2e"); cw.addColorStop(1, "#55565b");
    rounded(c, -38, -24, 54, 48, 6); c.fillStyle = cw; c.fill(); c.restore();
    c.save(); c.translate(ex, ey); c.rotate(vinylArm + 0.38);
    rounded(c, -6, -17, 50, 34, 4); c.fillStyle = "#1d1d20"; c.fill();
    c.fillStyle = "rgb(" + acc.join(",") + ")"; c.fillRect(32, -17, 3, 34);
    c.restore();
    var pv = c.createRadialGradient(pvx - 8, pvy - 8, 2, pvx, pvy, 32);
    pv.addColorStop(0, "#ececee"); pv.addColorStop(1, "#4a4b4f");
    c.beginPath(); c.arc(pvx, pvy, 26, 0, 6.2832); c.fillStyle = pv; c.fill();
    // the knobs' metal is in the still layer; only their white marks turn, and the lamp glows when on
    var kx = PX + 110, ky = PY + PH - 105, kr = 46, sx = PX + PW - 130, sy = ky;
    c.strokeStyle = "#f4f1ea"; c.lineWidth = 4; c.lineCap = "round";
    [[kx, ky, -2.36 + vinylKnob * 1.57], [sx, sy, -2.36 + vinylSel * 1.57]].forEach(function (m) {
      c.beginPath(); c.moveTo(m[0] + Math.cos(m[2]) * kr * 0.25, m[1] + Math.sin(m[2]) * kr * 0.25); c.lineTo(m[0] + Math.cos(m[2]) * kr * 0.7, m[1] + Math.sin(m[2]) * kr * 0.7); c.stroke();
    });
    var lampOn = vinylKnob > 0.5, lx = kx + 92, ly = ky + 30;
    if (lampOn) { var lg = c.createRadialGradient(lx, ly, 3, lx, ly, 22); lg.addColorStop(0, "rgba(255,170,70,.75)"); lg.addColorStop(1, "rgba(255,170,70,0)"); c.beginPath(); c.arc(lx, ly, 22, 0, 6.2832); c.fillStyle = lg; c.fill(); }
    c.beginPath(); c.arc(lx, ly, 6, 0, 6.2832); c.fillStyle = lampOn ? "#ffb54a" : "#3a2a1a"; c.fill();
    c.restore();
    // what is playing, in the margin left of the turntable
    c.textAlign = "left"; c.textBaseline = "alphabetic";
    var tx = 70, ty = 470, title = String(track.title || "").replace(/\b(Nos?|Op|K|BWV)\. ?(?=\d)/g, "$1.\u00a0");
    c.fillStyle = "#f6f1ea"; c.font = "600 34px " + VIS_FONT;
    var words = title.split(" "), line = "", lines = [];
    words.forEach(function (w) { var t = line ? line + " " + w : w; if (c.measureText(t).width > 360 && line) { lines.push(line); line = w; } else { line = t; } });
    if (line) { lines.push(line); }
    lines.slice(0, 4).forEach(function (l, i) { c.fillText(l, tx, ty + i * 44); });
    var ay = ty + Math.min(4, lines.length) * 44 + 6;
    c.fillStyle = "rgba(246,241,234,.66)"; c.font = "400 26px " + VIS_FONT; c.fillText(String(track.artist || "").slice(0, 26), tx, ay);
    c.fillStyle = "rgba(246,241,234,.42)"; c.font = "400 22px " + VIS_FONT; c.fillText(String(track.album || "").slice(0, 30), tx, ay + 34);
  }
  // the display's name, a moment, when it changes from the remote
  // the displays in a row, the current one lit, with the arrows that change it; it shows when the visualizer opens and on left / right
  var visToastT = null;
  function visToast(ms, cur) {
    var el = $("visToast");
    el.textContent = "";
    var add = function (tagName, cls, text) { var x = document.createElement(tagName); if (cls) { x.className = cls; } if (text) { x.textContent = text; } el.appendChild(x); };
    add("i", "l");
    Object.keys(VIS_MODES).forEach(function (k) { add("span", k === (cur || visMode) ? "on" : "", tr(VIS_MODES[k])); });
    add("i", "r");
    el.classList.add("on");
    clearTimeout(visToastT);
    visToastT = setTimeout(function () { el.classList.remove("on"); }, ms || 2200);
  }


  // ---- drawing ----
  function visStatic() {
    var c = $("visStatic").getContext("2d"), bx = visBoxes();
    c.clearRect(0, 0, 1920, 1080);
    if (bx.vu) { vuStatic(c, bx.vu); }
    if (bx.vu2) { vuStatic(c, bx.vu2); }
    if (bx.an) { anStatic(c, bx.an); }
    // the turntable's still parts live on this layer; the moving parts are drawn over it
    vinylBaseShown = null;
    $("visual").classList.toggle("full", cardMode === "jamais");
    $("visual").classList.toggle("halo", visMode === "halo" || visMode === "vinyle");
    $("visual").classList.toggle("wide", visMode === "cretes");
  }
  function visRestyle() { visGhost(); visKey = ""; }
  // a picture of what was on screen, laid on top and faded out: any change of display or color is a crossfade
  function visGhost() {
    var g = $("visGhost");
    if (!fadeMs || !visOn || !g) { return; }
    var c = g.getContext("2d");
    c.clearRect(0, 0, 1920, 1080); c.drawImage($("visStatic"), 0, 0); c.drawImage($("vis"), 0, 0);
    g.style.transition = "none"; g.style.transform = getComputedStyle($("vis")).transform; g.style.opacity = "1";
    void g.offsetWidth;
    g.style.transition = "opacity " + fadeMs + "ms ease-in-out"; g.style.opacity = "0";
  }
  var visWhole = true;
  function visDraw() {
    if (!visOn) { return; }
    requestAnimationFrame(visDraw);
    // a page (the sheet, a list, the library) covers the visualizer: it waits, so the page alone uses the TV's power
    if (zone === "fiche" || zone === "list" || zone === "library") { visTick = 0; vinylAt = 0; return; }
    var now = Date.now(), stale = now - visLast > 700, c = $("vis").getContext("2d"), bx = visBoxes();
    // the colors move toward their target at the chosen fade speed
    var dt = visTick ? Math.min(100, now - visTick) : 16, rate = fadeNow() ? Math.min(1, dt / (fadeNow() / 3)) : 1;
    visTick = now;
    for (var q2 = 0; q2 < 3; q2++) { visAccF[q2] += (visAccentT[q2] - visAccF[q2]) * rate; visAcc2F[q2] += (visAccent2T[q2] - visAcc2F[q2]) * rate; }
    visAccent = visAccF.map(Math.round); visAccent2 = visAcc2F.map(Math.round);
    var key = [lang, visMode, vuColor, anStyle, anColor, cardMode, anColor === "pochette" ? visAccent.join() : "", visMode === "vu" && visStereo() ? "st" : ""].join("|");
    if (key !== visKey) {
      var settle = anColor === "pochette" && visKey && visKey.split("|").slice(0, 6).join("|") === key.split("|").slice(0, 6).join("|");
      if (visKey && !settle) { visGhost(); }
      visKey = key; visStatic(); visWhole = true;
    }
    // calm movement: quick enough to follow the music, never jumpy
    for (var i = 0; i < VN; i++) {
      var t = stale ? 0 : visT[i];
      visS[i] += (t - visS[i]) * (t > visS[i] ? 0.3 : AN_FALL_K[anFall]);
      var hold = Number(pkHold);
      if (!hold) { visPk[i] = 0; } else if (visS[i] >= visPk[i]) { visPk[i] = visS[i]; visPkAt[i] = now; } else if (now - visPkAt[i] > hold) { visPk[i] = Math.max(0, visPk[i] - 0.006); }
    }
    // the turntable only redraws its own area: the record and arm, and the title column on the left
    if (bx.vinyl && !visWhole) { c.clearRect(440, 140, 1050, 800); c.clearRect(0, 380, 445, 460); } else { c.clearRect(0, 0, 1920, 1080); visWhole = false; }
    if (bx.vu) { vuDynamic(c, bx.vu, stale, visM[0], bx.vu2 ? visVuL : visVu, bx.vu2 ? visPkL : visPeak); }
    if (bx.vu2) { vuDynamic(c, bx.vu2, stale, visM[1], visVuR, visPkR); }
    if (bx.an) { anDynamic(c, bx.an, now); }
    if (bx.cretes) { ridgeDynamic(c, bx.cretes, now); }
    if (bx.halo) { haloDynamic(c, now); }
    if (bx.vinyl) { vinylDynamic(c, now); }
    if (now - visFrameAt > 1000) {
      visFrameAt = now; visHelp();
      if (cardMode !== "jamais" && visMode !== "halo" && visMode !== "vinyle") { drawCard("vis"); }
      if (visAccentAt !== backCount) { visAccentAt = backCount; visTint(); }
    }
  }
  // the blurred cover behind, and its liveliest color for the "cover" palette
  function visTint() {
    var bc = $("visBack").getContext("2d"), d = null, best = -1, pickC = [233, 180, 95];
    bc.clearRect(0, 0, BW, BH); bc.drawImage($("backdrop"), 0, 0);
    try { d = $("backdrop").getContext("2d").getImageData(0, 0, BW, BH).data; } catch (e) { d = null; }
    if (!d) { return; }
    for (var q = 0; q < d.length; q += 4 * 37) {
      var r = d[q], gg = d[q + 1], bb = d[q + 2], mx = Math.max(r, gg, bb), mn = Math.min(r, gg, bb), score = (mx - mn) * 1.4 + mx * 0.3;
      if (score > best) { best = score; pickC = [r, gg, bb]; }
    }
    var hue = function (c) { var r = c[0], g = c[1], b = c[2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn || 1, h = mx === r ? (g - b) / d : mx === g ? 2 + (b - r) / d : 4 + (r - g) / d; return (h * 60 + 360) % 360; };
    var lift = function (c) { var t = Math.max(c[0], c[1], c[2], 1); return c.map(function (v) { return Math.round(Math.min(255, v * 230 / t * 0.85 + 38)); }); };
    var h1 = hue(pickC), second = null, best2 = -1;
    for (q = 0; q < d.length; q += 4 * 37) {
      var c2 = [d[q], d[q + 1], d[q + 2]], m2 = Math.max(c2[0], c2[1], c2[2]), n2 = Math.min(c2[0], c2[1], c2[2]), dh = Math.abs(hue(c2) - h1);
      dh = Math.min(dh, 360 - dh);
      var sc = (m2 - n2) * 1.4 + m2 * 0.3;
      if (dh > 40 && m2 - n2 > 30 && sc > best2) { best2 = sc; second = c2; }
    }
    visAccentT = lift(pickC);
    // no second color on the cover: a warm white that sits with any palette
    visAccent2T = second ? lift(second) : [246, 226, 196];
  }
  function visCard() {
    clearTimeout(visHide);
    if (cardMode === "jamais") { $("visual").classList.remove("show"); return; }
    $("visual").classList.add("show");
    if (cardMode === "auto") { visHide = setTimeout(function () { $("visual").classList.remove("show"); }, FIRE_SHOW_MS); }
  }
  function visual(on) {
    if (on === visOn) { return; }
    visOn = on;
    visFromAmbient = false;
    $("visual").classList.toggle("on", on);
    clearTimeout(visRetry);
    if (on) {
      ambient(false); if (fireOn) { fire(false); }
      visFrameAt = 0; visLast = 0; visKey = ""; visAccentAt = -1; ridge = []; cardSong.vis = null;
      $("visAddr").textContent = VIS_PAGE;
      visQr();
      visConnect(); visHelp(); visCard();
      requestAnimationFrame(visDraw);
      visToast(4000);
      screenSaver(true);
    } else {
      if (visWs) { try { visWs.close(); } catch (e) { /* already closed */ } visWs = null; }
      clearTimeout(visHide); $("visual").classList.remove("show");
      screenSaver(state === "PLAYING");
    }
  }
  function cycle(set, cur, x) { var ks = Object.keys(set); return ks[(ks.indexOf(cur) + (x || 1) + ks.length) % ks.length]; }
  function pageVisual() {
    openPage({ id: "visualiseur", read: function () {
      return { name: "Visualiseur", info: visOn ? "Allumé" : "Éteint", art: "visual", rows: [
        { title: visOn ? "Éteindre le visualiseur" : "Allumer le visualiseur", help: "Le visualiseur en plein écran. Le bouton du visualiseur dans la barre du bas fait la même chose, Retour ouvre ce qui joue par-dessus, et le bouton l'éteint.", run: function () { closeList(); if (visOn) { visual(false); } else { go("none"); visual(true); } } },
        { title: "Affichage", val: VIS_MODES[visMode], help: "Gauche et droite changent l'affichage directement dans le visualiseur. Vinyle : un disque qui tourne quand la musique joue, sans téléphone, le bras suit la chanson. Visualiseur : la pochette dans un halo de lumière qui change de couleur avec la musique. VU-mètre : une aiguille qui suit le niveau, comme sur un amplificateur. Analyseur : les fréquences de 20 Hz à 20 kHz. Crêtes dansantes : une chaîne de montagnes tirée du spectre, les basses à gauche et les aigus à droite, une crête par bande. Les chaînes derrière reprennent la première avec un léger retard. Le choix se fait ici ou sur la page du téléphone.", adjust: function (x) { visApply({ mode: cycle(VIS_MODES, visMode, x) }); } },
        { title: "Couleur du VU-mètre", val: VU_COLORS[vuColor], help: "Le cadran du VU-mètre : crème comme les appareils classiques, ambre rétroéclairé, bleu nuit, ou noir.", adjust: function (x) { visApply({ vu: cycle(VU_COLORS, vuColor, x) }); } },
        { title: "Aiguille du VU-mètre", val: VU_BALL[vuBall], help: "VU classique : l'aiguille amortie des appareils d'époque, qui montre le niveau moyen comme l'oreille le perçoit. Crête (PPM) : elle monte tout de suite à chaque crête et redescend lentement, comme les crêtemètres de studio.", adjust: function (x) { vuBall = cycle(VU_BALL, vuBall, x); store("vuBall", vuBall); } },
        { title: "Référence 0 VU", val: VU_REFS[vuRef], help: "Automatique convient au micro du téléphone : le 0 suit les passages forts de la musique. Avec une interface branchée à la sortie du WiiM, choisis un niveau fixe : 0 VU correspond alors à ce niveau numérique. −18 dBFS est la norme européenne de studio, −20 dBFS la norme SMPTE, −14 dBFS convient à la musique moderne très compressée. Le double VU-mètre gauche et droite apparaît tout seul quand le téléphone ou l'ordinateur reçoit un signal stéréo.", adjust: function (x) { visApply({ ref: cycle(VU_REFS, vuRef, x) }); } },
        { title: "Style de l'analyseur", val: AN_STYLES[anStyle], help: "Segments lumineux, barres fines avec un repère de crête, ou une courbe continue.", adjust: function (x) { visApply({ style: cycle(AN_STYLES, anStyle, x) }); } },
        { title: "Maintien des crêtes", val: PK_HOLDS[pkHold], help: "Combien de temps le repère de crête reste en haut de chaque bande de l'analyseur avant de redescendre. Aucun retire les repères.", adjust: function (x) { pkHold = cycle(PK_HOLDS, pkHold, x); store("pkHold", pkHold); } },
        { title: "Retombée de l'analyseur", val: AN_FALLS[anFall], help: "La vitesse à laquelle les bandes redescendent après un son. Lente donne un affichage posé, rapide suit chaque note.", adjust: function (x) { anFall = cycle(AN_FALLS, anFall, x); store("anFall", anFall); } },
        { title: "Couleur du spectre", val: AN_COLORS[anColor], help: "La couleur de l'analyseur et des crêtes. Couleurs de la pochette suit chaque album.", adjust: function (x) { visApply({ color: cycle(AN_COLORS, anColor, x) }); } },
        { title: "Disque du vinyle", val: VINYL_DISCS[vinylDisc], help: "Pochette en étiquette : la pochette au centre du disque noir, comme un vrai 33 tours. Disque imprimé : la pochette sur tout le disque, comme un picture disc.", adjust: function (x) { vinylDisc = cycle(VINYL_DISCS, vinylDisc, x); store("vinylDisc", vinylDisc); } },
        { title: "Vitesse du vinyle", val: VINYL_SPEEDS[vinylRpmMode], help: "Automatique : 45 tours pour un single, 33 tours pour un album. Le 45 tours est un disque plus petit.", adjust: function (x) { vinylRpmMode = cycle(VINYL_SPEEDS, vinylRpmMode, x); store("vinylRpm", vinylRpmMode); } },
        { title: "Fiche du titre", val: CARD_MODES[cardMode], help: "Comme le mode foyer : la fiche apparaît à chaque chanson puis s'efface. Toujours affichée : elle reste. Masquée, plein écran : l'affichage occupe tout l'écran.", adjust: function (x) { visApply({ card: cycle(CARD_MODES, cardMode, x) }); } },
        { title: "Le téléphone", val: VIS_PAGE, help: "La musique ne passe pas par la télé : un téléphone posé près des enceintes l'écoute pour elle. Ouvre cette adresse sur le téléphone, ou vise le code QR du visualiseur. Le navigateur demandera d'accepter la connexion une fois. Garde la page à l'écran pendant l'écoute, car un téléphone coupe le micro des pages web quand on change d'app." }
      ] };
    } }, 0);
  }

  // ---- fireplace view: a 4K fire loop behind what is playing; any arrow, OK or Back leaves it ----
  // the fire video and crackle are streamed from the NAS (container wiim-fire, port 8097)
  var FIRE_BASE = "http://" + (HOST || "127.0.0.1") + ":8097";
  var FIRE_VOL = { "0": 0, "1": 0.25, "2": 0.5, "3": 1 }, FIRE_VOL_NAME = { "0": "Désactivé", "1": "Doux", "2": "Moyen", "3": "Fort" };
  var fireVol = FIRE_VOL[store("fireVol")] !== undefined ? store("fireVol") : "0";
  // the crackle is the fire video's own audio track: the TV plays one media element at a time,
  // so a second <audio> stopped the video
  function fireSound() {
    var v = $("fireVid");
    v.volume = FIRE_VOL[fireVol] || 0;
    v.muted = fireVol === "0";
  }

  var fireOn = false, fireSong = null, fireHide = null, FIRE_SHOW_MS = 10000;
  // the card floats in for 10 seconds when the view opens and at each new song, then fades away
  function fireCard() {
    $("fire").classList.add("show");
    clearTimeout(fireHide);
    fireHide = setTimeout(function () { $("fire").classList.remove("show"); }, FIRE_SHOW_MS);
  }
  var cardSong = { fire: null, vis: null };
  function drawCard(p) {
    var pic = $("cover").src, hasPic = !$("cover").classList.contains("gone") && !!pic;
    $(p + "Pic").classList.toggle("gone", !hasPic);
    if (hasPic && $(p + "Pic").src !== pic) { swapPic($(p + "Pic"), pic); }
    glide(p + "Title", track.title || (state === "PLAYING" ? "" : tr("Rien en lecture")));
    glide(p + "Artist", track.artist || "");
    glide(p + "Album", track.album || "");
    var song = (track.title || "") + "|" + (track.artist || "");
    if (song !== cardSong[p]) { cardSong[p] = song; if (track.title) { if (p === "fire") { fireCard(); } else { visCard(); } } }
    var kick = [$("source").textContent, $("quality").textContent.split("  ·  ").slice(0, 2).join(" · ")].filter(function (x) { return x; }).join(" · ");
    $(p + "Kicker").textContent = kick;
    $(p + "Kicker").setAttribute("data-hires", $("quality").getAttribute("data-hires") || "0");
    var pos = position();
    if (duration) { pos = Math.min(pos, duration); }
    $(p + "Fill").style.width = duration ? (pos / duration * 100) + "%" : "0";
    $(p + "Played").textContent = stateAt && duration ? clock(pos) : "";
    $(p + "Left").textContent = stateAt && duration ? "-" + clock(duration - pos) : "";
    $(p + "Time").style.visibility = duration ? "visible" : "hidden";
    var d = new Date(), m = d.getMinutes();
    var hh = d.getHours(), mm = (m < 10 ? "0" : "") + m;
    $(p + "Clock").textContent = lang === "fr" ? hh + " h " + mm : lang === "en" ? (hh % 12 || 12) + ":" + mm + (hh < 12 ? " AM" : " PM") : hh + ":" + mm;
  }
  function drawFire() { drawCard("fire"); }
  var FIRE_FILES = ["fire-a.mp4", "fire.mp4"], fireWatch = null;
  function fireDiag(t) { $("fireDiag").textContent = t || ""; log("fire " + t); }
  function fireSrc(name) {
    var v = $("fireVid");
    v.setAttribute("src", FIRE_BASE + "/" + name);
    try { v.load(); var p = v.play(); if (p && p.catch) { p.catch(function (e) { fireDiag("Lecture refusée : " + (e && e.name)); }); } } catch (e) { /* plays when ready */ }
  }
  function fireFallback(why) {
    var v = $("fireVid"), cur = (v.getAttribute("src") || "").split("/").pop(), next = FIRE_FILES[FIRE_FILES.indexOf(cur) + 1];
    fireDiag(why + (next ? " · essai de " + next : " · " + FIRE_BASE + " injoignable ?"));
    if (next && fireOn) { fireSrc(next); clearTimeout(fireWatch); fireWatch = setTimeout(fireCheck, 12000); }
  }
  function fireCheck() {
    var v = $("fireVid");
    if (!fireOn) { return; }
    if (v.readyState < 3 || v.paused) { fireFallback("Vidéo du feu bloquée (état " + v.readyState + "/" + v.networkState + ")"); }
    else { fireDiag(""); }
  }
  $("fireVid").addEventListener("error", function () {
    var e = $("fireVid").error;
    fireFallback("Erreur vidéo " + (e ? e.code : "?"));
  });
  // a line too long for the card slides slowly to its end, pauses, then comes back
  function glide(id, text) {
    var el = $(id);
    if (el.getAttribute("data-t") === text) { return; }
    el.setAttribute("data-t", text);
    el.classList.remove("glide");
    el.textContent = "";
    var span = document.createElement("span");
    span.textContent = text;
    el.appendChild(span);
    setTimeout(function () {
      if (el.getAttribute("data-t") !== text) { return; }
      var over = span.offsetWidth - el.clientWidth;
      if (over <= 2 || !span.animate) { return; }
      el.classList.add("glide");
      var move = over + 40, ms = Math.max(1500, move / 55 * 1000), hold = 2500, back = 2000, total = hold + ms + back + ms;
      span.animate([
        { transform: "translateX(0)", offset: 0 },
        { transform: "translateX(0)", offset: hold / total },
        { transform: "translateX(-" + move + "px)", offset: (hold + ms) / total },
        { transform: "translateX(-" + move + "px)", offset: (hold + ms + back) / total },
        { transform: "translateX(0)", offset: 1 }
      ], { duration: total, iterations: Infinity, easing: "ease-in-out" });
    }, 80);
  }
  function fire(on) {
    if (on === fireOn) { return; }
    fireOn = on;
    store("fire", on ? "1" : "0");
    var v = $("fireVid");
    if (on) {
      ambient(false);
      if (!v.getAttribute("src")) { fireSrc(FIRE_FILES[0]); }
      clearTimeout(fireWatch);
      fireWatch = setTimeout(fireCheck, 12000);
      try { v.play(); } catch (e) { /* plays when ready */ }
      cardSong.fire = null;
      drawFire();
      fireCard();
      fireSound();
      screenSaver(true);
    } else {
      v.pause();
      fireOn = false;
      fireSound();
      clearTimeout(fireHide);
      $("fire").classList.remove("show");
      screenSaver(state === "PLAYING");
    }
    $("fire").classList.toggle("on", on);
    $("stage").classList.toggle("fireon", on);
    var fb = document.querySelector('.btn[data-do="fire"]');
    if (fb) { fb.classList.toggle("on", on); }
    drawFocus();
  }
  setInterval(function () { if (fireOn) { drawFire(); } }, 1000);
  // the answer can come before the title it belongs to
  setInterval(function () { if (lyricsMissing && !plain && lyricsTitle === trackTitle) { findPlain(); } }, 3000);

  // ---- artist and album page: Wikidata and Wikipedia, only when asked ----
  var fiche = null, ficheY = 0, ficheMax = 0, ficheCache = {};
  function openFiche() {
    if (!track.artist || radio) { osd("Pas de fiche pour cette source"); return; }
    var key = track.artist + "|" + track.album;
    fiche = ficheCache[key] || (ficheCache[key] = { key: key, artist: track.artist, album: track.album, pic: track.pic, about: "", facts: "", albumFacts: "", page: "", busy: true });
    ficheY = 0;
    go("fiche");
    if (!fiche.asked) { fiche.asked = true; askFiche(fiche); }
    if (!fiche.creditsAsked) { fiche.creditsAsked = true; askCredits(fiche); }
  }
  var LANG0 = "fr"; // the fiche prefers the app's language, then French, then English
  function drawFiche() {
    if (!fiche) { return; }
    var box = $("ficheBody");
    if (/^https?:/.test(fiche.pic) && $("fichePic").getAttribute("src") !== fiche.pic) { $("fichePic").src = fiche.pic; }
    box.textContent = "";
    box.appendChild(make("h2", "", fiche.artist));
    if (fiche.facts) { box.appendChild(make("p", "facts", fiche.facts)); }
    box.appendChild(make("p", "", fiche.about || (fiche.busy ? "Recherche..." : (fiche.failed ? "Wikidata ne répond pas. Réessaie dans une minute." : "Aucun texte trouvé pour cet artiste."))));
    if (fiche.album) {
      box.appendChild(make("h2", "", fiche.album));
      box.appendChild(make("p", "facts", fiche.albumFacts || (fiche.albumAbout ? "" : fiche.busy ? "Recherche..." : "Rien de plus trouvé sur cet album.")));
    }
    if (fiche.albumAbout) { box.appendChild(make("p", "", fiche.albumAbout)); }
    if (fiche.credits && fiche.credits.length) {
      box.appendChild(make("h2", "", tr("Crédits")));
      fiche.credits.forEach(function (l) { box.appendChild(make("p", "facts", l)); });
    }
    if (fiche.page) { box.appendChild(make("p", "facts", tr("Sources : " + fiche.page + (fiche.about ? ", CC BY-SA" : "")))); }
    ficheMax = Math.max(0, box.offsetHeight - $("ficheText").clientHeight);
    ficheScroll();
  }
  // scrolling only slides the text, already laid out, on its own layer: nothing is rebuilt or measured again
  function ficheScroll() {
    ficheY = Math.max(0, Math.min(ficheY, ficheMax));
    $("ficheBody").style.transform = "translate3d(0," + (-ficheY) + "px,0)";
  }
  // the album's credits from MusicBrainz: label, year, production, recording, mixing, mastering, musicians
  function askCredits(f) {
    if (!f.album || !f.artist) { return; }
    var MB = "https://musicbrainz.org/ws/2/";
    var album = f.album.replace(/"/g, "").replace(/\s*[-(\[]\s*(single|ep|remaster(ed)?[^)\]]*|deluxe[^)\]]*)[)\]]?\s*$/i, "");
    var q = 'release:"' + album + '" AND artist:"' + f.artist.replace(/"/g, "") + '"';
    load(MB + "release/?fmt=json&limit=5&query=" + encodeURIComponent(q), function (r) {
      var rel = (r && r.releases || []).filter(function (x) { return x.score >= 90; })[0];
      if (!rel) { return; }
      // MusicBrainz asks for one request a second
      setTimeout(function () {
        load(MB + "release/" + rel.id + "?fmt=json&inc=labels+artist-rels+recordings+recording-level-rels", function (d) {
          if (!d) { return; }
          var roles = {};
          var add = function (x) {
            var key = x.type, who = x.artist && x.artist.name;
            if (!who) { return; }
            if (key === "instrument" || key === "vocal") {
              var what = (x.attributes || []).join(", ") || (key === "vocal" ? tr("voix") : "");
              key = "musicians"; who += what ? " (" + what + ")" : "";
            }
            roles[key] = roles[key] || [];
            if (roles[key].indexOf(who) < 0) { roles[key].push(who); }
          };
          (d.relations || []).forEach(add);
          (d.media || []).forEach(function (m) { (m.tracks || []).forEach(function (t) { ((t.recording || {}).relations || []).forEach(add); }); });
          var lines = [], labels = (d["label-info"] || []).map(function (li) { return li.label && li.label.name; }).filter(Boolean);
          var head = [labels.filter(function (v, i) { return labels.indexOf(v) === i; }).join(", "), String(d.date || "").slice(0, 4), d.country].filter(Boolean).join(" · ");
          if (head) { lines.push(head); }
          [["producer", "Production"], ["recording", "Prise de son"], ["engineer", "Ingénieur du son"], ["mix", "Mixage"], ["mastering", "Mastering"], ["musicians", "Musiciens"]].forEach(function (n) {
            if (roles[n[0]]) { lines.push(tr(n[1]) + " : " + roles[n[0]].slice(0, 12).join(", ")); }
          });
          if (lines.length) { lines.push(tr("Source : MusicBrainz")); }
          f.credits = lines;
          if (zone === "fiche" && fiche === f) { drawFiche(); }
        }, 15000);
      }, 1100);
    }, 15000);
  }
  function askFiche(f) {
    var WD = "https://www.wikidata.org/w/api.php?format=json&origin=*&";
    f.failed = false;
    f.busy = true;
    var show = function () { if (zone === "fiche" && fiche === f) { drawFiche(); } };
    var end = function () { f.busy = false; show(); };
    var fail = function () { f.asked = false; f.failed = true; end(); };
    var ids = function (e, p) {
      return (e.claims && e.claims[p] || []).map(function (c) { var v = c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value; return v && v.id; }).filter(Boolean);
    };
    var year = function (e, p) {
      var y = (e.claims && e.claims[p] || []).map(function (c) { var v = c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value; return v && v.time ? Number(v.time.slice(1, 5)) : 0; }).filter(Boolean);
      return y.length ? Math.min.apply(null, y) : "";
    };
    var label = function (e) { var l = e && e.labels || {}; return l[LANG0] ? l[LANG0].value : l.en ? l.en.value : l.fr ? l.fr.value : l.mul ? l.mul.value : ""; };
    var called = function (e, name) {
      var all = [];
      Object.keys(e.labels || {}).forEach(function (k) { all.push(e.labels[k].value); });
      Object.keys(e.aliases || {}).forEach(function (k) { e.aliases[k].forEach(function (a) { all.push(a.value); }); });
      return all.some(function (v) { return norm(v) === norm(name); });
    };
    // known by a music catalogue (MusicBrainz, Spotify, Discogs, Deezer): an artist, not a namesake
    var isArtist = function (e) { return ["P434", "P1902", "P1953", "P2722"].some(function (p) { return e.claims && e.claims[p]; }); };
    function entities(list, props, done) {
      if (!list.length) { done([]); return; }
      load(WD + "action=wbgetentities&languages=" + LANG0 + "%7Cfr%7Cen%7Cmul&sitefilter=" + LANG0 + "wiki%7Cfrwiki%7Cenwiki&props=" + props + "&ids=" + list.slice(0, 50).join("%7C"), function (r) {
        done(r && r.entities ? list.map(function (id) { return r.entities[id]; }).filter(Boolean) : null);
      });
    }
    function find(name, done) {
      load(WD + "action=wbsearchentities&type=item&limit=20&language=fr&uselang=fr&search=" + encodeURIComponent(name), function (a) {
        load(WD + "action=wbsearchentities&type=item&limit=20&language=en&uselang=en&search=" + encodeURIComponent(name), function (b) {
          if (!a && !b) { done(null); return; }
          var got = [];
          [a, b].forEach(function (r) { (r && r.search || []).forEach(function (x) { if (got.indexOf(x.id) < 0) { got.push(x.id); } }); });
          entities(got, "labels%7Caliases%7Cclaims%7Csitelinks", done);
        });
      });
    }
    function wiki(e, done) {
      var l = e.sitelinks || {}, lang = l[LANG0 + "wiki"] ? LANG0 : l.frwiki ? "fr" : l.enwiki ? "en" : "";
      if (!lang) { done("", ""); return; }
      load("https://" + lang + ".wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&format=json&origin=*&titles=" + encodeURIComponent(l[lang + "wiki"].title), function (p) {
        var pages = p && p.query && p.query.pages || {}, first = Object.keys(pages)[0];
        done(first && pages[first].extract ? pages[first].extract.trim().replace(/\n+/g, "\n\n").slice(0, 4000) : "", lang);
      });
    }
    find(f.artist, function (found) {
      if (!found) { fail(); return; }
      var artists = found.filter(function (e) { return isArtist(e) && called(e, f.artist); });
      if (!artists.length) { end(); return; }
      if (!f.album) { choose(null); return; }
      var title = f.album.replace(/\s*[\(\[].*$/, "").trim() || f.album;
      find(title, function (list) {
        var known = artists.map(function (a) { return a.id; });
        choose((list || []).filter(function (e) {
          return called(e, title) && (e.claims.P436 || e.claims.P2205 || e.claims.P1954) && ids(e, "P175").some(function (id) { return known.indexOf(id) >= 0; });
        })[0] || null);
      });
      function choose(album) {
        var by = album ? ids(album, "P175") : [];
        var mine = artists.filter(function (a) { return by.indexOf(a.id) >= 0; });
        // several artists with this name and no album to tell them apart: nothing rather than the wrong one
        var a = mine[0] || (artists.length === 1 ? artists[0] : null);
        if (!a) { end(); return; }
        var g1 = ids(a, "P136").slice(0, 4), place = ids(a, "P495").concat(ids(a, "P27")).slice(0, 1), g2 = album ? ids(album, "P136").slice(0, 4) : [];
        var want = g1.concat(place, g2).filter(function (v, n, all) { return all.indexOf(v) === n; });
        entities(want, "labels", function (names) {
          var word = function (id) { return label((names || []).filter(function (e) { return e.id === id; })[0]); };
          var born = year(a, "P569"), formed = year(a, "P571") || year(a, "P2031"), dead = year(a, "P570"), over = year(a, "P576");
          f.facts = [place.map(word)[0], born ? tr("Naissance : " + born) : formed ? tr("Débuts : " + formed) : "", dead ? tr("Décès : " + dead) : over ? tr("Fin : " + over) : "", g1.map(word).filter(Boolean).join(", ")].filter(Boolean).join(" · ");
          if (album) { f.albumFacts = [year(album, "P577") ? "Parution : " + year(album, "P577") : "", g2.map(word).filter(Boolean).join(", ")].filter(Boolean).join(" · "); }
          f.page = "Wikidata";
          show();
          wiki(a, function (words, lang) {
            f.about = words;
            if (words) { f.page = "Wikidata, Wikipédia (" + lang + ")"; }
            show();
            if (!album) { end(); return; }
            wiki(album, function (w) { f.albumAbout = w; end(); });
          });
        });
      }
    });
  }

  // ---- listening history kept by the NAS ----
  var HISTORY = SERVER.replace(/:\d+$/, ":8099") + "/history", past = [], pastState = "";
  function loadHistory() {
    load(dryRun ? "/history" : HISTORY, function (v) {
      pastState = Array.isArray(v) ? "" : "L'historique du serveur ne répond pas";
      if (Array.isArray(v)) { past = v.filter(function (p) { return p && p.title; }); }
      buildShelves();
      drawList();
    }, 6000);
  }
  function when(ts) {
    var d = new Date(ts * 1000), now = new Date(), two = function (n) { return (n < 10 ? "0" : "") + n; };
    var day = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
    var ago = Math.round((day(now) - day(d)) / 86400000);
    return (ago === 0 ? tr("Aujourd'hui") : ago === 1 ? tr("Hier") : d.getDate() + " " + tr(["janv.", "févr.", "mars", "avr.", "mai", "juin", "juill.", "août", "sept.", "oct.", "nov.", "déc."][d.getMonth()])) + " " + (lang === "fr" ? d.getHours() + " h " + two(d.getMinutes()) : lang === "en" ? (d.getHours() % 12 || 12) + ":" + two(d.getMinutes()) + (d.getHours() < 12 ? " AM" : " PM") : d.getHours() + ":" + two(d.getMinutes()));
  }
  function openHistory() {
    loadHistory();
    openPage({ id: "history", read: function () {
      return { name: "Historique", pic: past[0] && past[0].pic, info: pastState || (past.length ? past.length + " derniers titres" : "Rien encore"), help: "OK : jouer l'album (Qobuz)", rows: past.map(function (p) {
        return { title: p.title, sub: when(p.time) + " · " + [p.artist, p.album].filter(Boolean).join(" · "), run: function () {
          if (canOpenAlbum(p)) { openAlbum(p); } else { osd("Seuls les albums Qobuz peuvent être relancés ici"); }
        } };
      }) };
    } }, 0);
  }

  // ---- lyrics: the server looks them up on lrclib.net when switched on ----
  var lyricsOn = false, lyricsOffset = 0, lines = [], askedAt = 0, shownLine = null, lyricsTitle = "";

  function readLyrics(msg, ahead) {
    var forTitle = msg && msg.signature ? text(msg.signature.trackName) : "";
    if (!ahead && aheadFor && aheadFor === trackTitle && lines.length && (forTitle !== trackTitle || !(msg && msg.status === "ok" && msg.payload && msg.payload.syncedLyrics))) { return; }
    if (!ahead) { aheadFor = ""; }
    var raw = msg && msg.status === "ok" && msg.payload && msg.payload.syncedLyrics || "";
    lines = [];
    raw.split(/\r?\n/).forEach(function (row) {
      var re = /\[(\d+):(\d+(?:\.\d+)?)\]/g, m, words = row.replace(re, "").trim();
      while ((m = re.exec(row))) { lines.push({ t: m[1] * 60 + Number(m[2]), words: words }); }
    });
    lines.sort(function (a, b) { return a.t - b.t; });
    lyricsTitle = msg && msg.signature ? text(msg.signature.trackName) : "";
    shownLine = null;
    if (lyricsOn && !plain && askedAt && Date.now() - askedAt < 20000 && msg && (msg.status === "not-found" || msg.status === "error" || msg.status === "missing-signature")) {
      osd(msg.status === "error" ? "Paroles : service injoignable" : "Pas de paroles pour ce titre");
      askedAt = 0;
    }
    lyricsMissing = !lines.length && !!msg && (msg.status === "not-found" || msg.status === "ok");
    if (lines.length) { plainFor(null); return; }
    if (lyricsMissing && lyricsTitle === trackTitle) { findPlain(); }
    drawLyrics();
  }

  var trackTitle = "";
  function drawLyrics() {
    var on = lyricsOn && lines.length > 0 && stateAt > 0 && lyricsTitle === trackTitle;
    var asText = !on && lyricsOn && stateAt > 0 && plain !== "";
    $("stage").classList.toggle("plain", asText);
    if (asText) {
      $("stage").classList.add("lyr");
      shownLine = null;
      scrollPlain();
      return;
    }
    $("stage").classList.toggle("lyr", on);
    if (!on) { shownLine = null; return; }
    var pos = position() + lyricsOffset / 1000, i = -1;
    while (i + 1 < lines.length && lines[i + 1].t <= pos) { i++; }
    if (i === shownLine) { return; }
    shownLine = i;
    var at = function (n) { return n >= 0 && lines[n] ? lines[n].words || "\u266A" : ""; };
    $("lyPrev").textContent = at(i - 1);
    $("lyNow").textContent = i < 0 ? "\u266A" : at(i);
    nextLines.forEach(function (el, n) { el.textContent = at(i + 1 + n); });
    fitLyrics();
  }

  // the sung line takes the largest size that fits in 3 lines and leaves room for the next one;
  // the following lines fill what is left
  var nextLines = [].slice.call(document.querySelectorAll("#lyrics .n"));
  function usedHeight() {
    return [].reduce.call($("lyrics").children, function (sum, el) {
      if (!el.offsetHeight) { return sum; }
      var st = getComputedStyle(el);
      return sum + el.offsetHeight + parseFloat(st.marginTop) + parseFloat(st.marginBottom);
    }, 0);
  }
  function fitLyrics() {
    var box = $("lyrics"), now = $("lyNow"), room = box.clientHeight;
    nextLines.forEach(function (el, n) { el.style.display = n ? "none" : ""; });
    for (var size = 92; size >= 60; size -= 4) {
      now.style.fontSize = size + "px";
      if (now.scrollWidth <= box.clientWidth && now.offsetHeight <= size * 1.12 * 3 + 12 && usedHeight() <= room) { break; }
    }
    for (var n = 1; n < nextLines.length && nextLines[n].textContent; n++) {
      nextLines[n].style.display = "";
      if (usedHeight() > room) { nextLines[n].style.display = "none"; break; }
    }
  }

  function toggleLyrics() {
    var want = !lyricsOn;
    sent.push("lyrics-settings:" + want);
    if (!dryRun) {
      if (!socket.connected) { osd("Le serveur ne répond pas"); return; }
      socket.emit("lyrics-settings", { features: { lyrics: { enabled: want } } });
    } else { lyricsOn = want; drawLyrics(); drawModes(); }
    askedAt = want ? Date.now() : 0;
    osd(want ? "Paroles activées : recherche sur lrclib.net" : "Paroles désactivées");
  }

  // diagnostic lines (version, screen size, cover size, fire errors) stay hidden unless turned on in System
  var debugOn = store("debug") === "1";
  function debugApply() { document.body.classList.toggle("debug", debugOn); }
  function showBuild() {
    $("build").textContent = VERSION + "   écran " + window.innerWidth + " x " + window.innerHeight + " @" + (window.devicePixelRatio || 1) + "   pochette " + $("cover").naturalWidth + " x " + $("cover").naturalHeight;
    $("build").classList.toggle("gone", zone !== "controls");
  }

  // 0 repeat all, 1 repeat one, 2 shuffle + repeat all, 3 shuffle, 4 nothing, 5 shuffle + repeat one
  var seekHold = null;
  var loop = 4, loopTouchedAt = 0, muted = false, muteTouchedAt = 0, source = "", seekTo = null, seekTimer = null;
  function shuffled() { return loop === 2 || loop === 3 || loop === 5; }
  function repeating() { return loop === 0 || loop === 2 ? "all" : loop === 1 || loop === 5 ? "one" : ""; }
  function drawModes() {
    var b = function (n) { return document.querySelector('.btn[data-do="' + n + '"]'); };
    b("shuffle").classList.toggle("on", shuffled());
    b("repeat").classList.toggle("on", repeating() !== "");
    b("repeat").classList.toggle("single", repeating() === "one");
    b("lyrics").classList.toggle("on", lyricsOn);
  }
  function setLoop(sh, rp) {
    if (!ready()) { return; }
    loop = sh ? (rp === "all" ? 2 : rp === "one" ? 5 : 3) : (rp === "all" ? 0 : rp === "one" ? 1 : 4);
    loopTouchedAt = Date.now();
    send("device-api", "setPlayerCmd:loopmode:" + loop);
    drawModes();
    osd((sh ? "Lecture aléatoire" : "Dans l'ordre") + (rp === "all" ? " · répète tout" : rp === "one" ? " · répète ce titre" : ""));
    loadedAt = 0;
    setTimeout(loadLibrary, 2500);
  }
  // left/right on the progress bar: 10 s steps, sent once the key rests
  function seekBy(step) {
    if (radio || !duration || !ready()) { osd("Pas d'avance possible ici"); return; }
    if (seekTo === null) { seekTo = position(); }
    seekTo = Math.max(0, Math.min(duration - 3, seekTo + step));
    drawProgress();
    clearTimeout(seekTimer);
    seekTimer = setTimeout(function () {
      var to = Math.round(seekTo);
      send("device-api", "setPlayerCmd:seek:" + to);
      base = to; baseAt = Date.now();
      // the WiiM keeps reporting the old position for a moment: those reports are set aside until it agrees
      seekHold = { to: to, at: Date.now() };
      seekTo = null;
      drawProgress();
    }, 700);
  }

  var first = function (v) { return Array.isArray(v) ? v[0] || "" : v || ""; };
  var text = function (v) { v = first(v); return typeof v === "string" ? v : ""; };
  var deviceName = "";
  var radio = false;
  var coverUrl = null;

  // the cover, really blurred: three box passes on a 480x270 picture come close to a Gaussian blur,
  // then a little grain so that dark gradients do not show bands once stretched to the screen
  var BW = 480, BH = 270, BR = 22, TARGET = 84, KNEE = 84, CEIL = 116, SAT = 1.6;
  function boxPass(src, dst, w, h, r) {
    // blurs the rows of src and writes them as the columns of dst
    var span = 2 * r + 1;
    for (var y = 0; y < h; y++) {
      for (var ch = 0; ch < 3; ch++) {
        var row = y * w, sum = 0, x;
        for (x = -r; x <= r; x++) { sum += src[(row + Math.min(w - 1, Math.max(0, x))) * 3 + ch]; }
        for (x = 0; x < w; x++) {
          dst[(x * h + y) * 3 + ch] = sum / span;
          sum += src[(row + Math.min(w - 1, x + r + 1)) * 3 + ch] - src[(row + Math.max(0, x - r)) * 3 + ch];
        }
      }
    }
  }
  // ---- fades: covers, backgrounds and colors change smoothly; the length is a setting ----
  var FADES = { 0: "Aucun", 1000: "Court, 1 s", 2500: "Moyen, 2,5 s", 5000: "Long, 5 s", 10000: "Très long, 10 s" };
  var fadeMs = FADES[store("fadeMs")] ? Number(store("fadeMs")) : 2500;
  // a song picked or skipped changes at once, unless "fade on a picked song" is on; cutUntil covers that change
  var fadePick = store("fadePick") === "1", cutUntil = 0;
  function fadeNow() { return Date.now() < cutUntil ? 0 : fadeMs; }
  var ease = function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };
  // a picture crossfades: the old one stays on top as a copy and fades away once the new one is ready
  function swapPic(el, src) {
    var old = el.getAttribute("src");
    // the copy goes right after the picture, in the same box, so it stays in the same layer as the picture
    var fadeMs = fadeNow();
    if (!fadeMs || !old || el.classList.contains("gone") || !el.offsetParent || el.offsetParent !== el.parentNode || !el.offsetWidth) { el.src = src; return; }
    var host = el.parentNode, cs = getComputedStyle(el), g = document.createElement("img");
    g.src = old;
    g.setAttribute("style", "position:absolute;pointer-events:none;margin:0;left:" + el.offsetLeft + "px;top:" + el.offsetTop + "px;width:" + el.offsetWidth + "px;height:" + el.offsetHeight + "px;object-fit:" + cs.objectFit + ";border-radius:" + cs.borderRadius + ";transform:" + cs.transform + ";transition:opacity " + fadeMs + "ms ease-in-out;opacity:1");
    host.insertBefore(g, el.nextSibling);
    var go = function () { setTimeout(function () { g.style.opacity = "0"; }, 30); setTimeout(function () { if (g.parentNode) { g.parentNode.removeChild(g); } }, fadeMs + 200); };
    el.onload = function () { el.onload = null; go(); };
    el.src = src;
    setTimeout(function () { if (el.onload) { el.onload = null; go(); } }, 2500);
  }
  // the blurred background: the new one is drawn aside, then blended over the old one
  var backFadeId = 0;
  function backFade(next) {
    var fadeMs = fadeNow(), id = ++backFadeId, cv = $("backdrop"), ctx = cv.getContext("2d"), prev = document.createElement("canvas"), t0 = Date.now();
    prev.width = BW; prev.height = BH; prev.getContext("2d").drawImage(cv, 0, 0);
    var follow = function () {
      if (ambientOn) { var a = $("ambientBack").getContext("2d"); a.clearRect(0, 0, BW, BH); a.drawImage(cv, 0, 0); }
      if (visOn) { var v = $("visBack").getContext("2d"); v.clearRect(0, 0, BW, BH); v.drawImage(cv, 0, 0); }
    };
    var step = function () {
      if (id !== backFadeId) { return; }
      var t = fadeMs ? Math.min(1, (Date.now() - t0) / fadeMs) : 1;
      ctx.globalAlpha = 1; ctx.clearRect(0, 0, BW, BH); ctx.drawImage(prev, 0, 0);
      ctx.globalAlpha = ease(t); ctx.drawImage(next, 0, 0); ctx.globalAlpha = 1;
      follow();
      if (t < 1) { requestAnimationFrame(step); } else { backCount++; }
    };
    step();
  }
  function backdrop(img) {
    var outC = document.createElement("canvas");
    outC.width = BW; outC.height = BH;
    backRender(img, outC.getContext("2d"));
    backFade(outC);
  }
  function backRender(img, ctx) {
    if (!img || !img.naturalWidth) { return; }
    var ih = img.naturalHeight, iw = img.naturalWidth, ph = Math.min(ih, iw * BH / BW);
    // a new working canvas each time: one unreadable cover must not spoil the next ones
    var work = document.createElement("canvas"), w = work.getContext("2d"), d = null;
    work.width = BW;
    work.height = BH;
    w.imageSmoothingQuality = "high";
    w.drawImage(img, 0, (ih - ph) / 2, iw, ph, 0, 0, BW, BH);
    try { d = w.getImageData(0, 0, BW, BH); } catch (e) { d = null; }
    if (!d) {
      // cover from another site: the browser blurs it, drawn a little larger to hide the edges
      ctx.filter = "blur(" + BR * 1.2 + "px)";
      if (String(ctx.filter).indexOf("blur") === 0) { ctx.drawImage(work, -60, -34, BW + 120, BH + 68); }
      ctx.filter = "none";
      ctx.fillStyle = "rgba(8, 9, 11, .55)";
      ctx.fillRect(0, 0, BW, BH);
      return;
    }
    var n = BW * BH, a = new Float32Array(n * 3), b = new Float32Array(n * 3), k;
    for (k = 0; k < n; k++) { a[k * 3] = d.data[k * 4]; a[k * 3 + 1] = d.data[k * 4 + 1]; a[k * 3 + 2] = d.data[k * 4 + 2]; }
    for (k = 0; k < 3; k++) { boxPass(a, b, BW, BH, BR); boxPass(b, a, BH, BW, BR); }
    // same overall light for every cover: dark ones are lifted, bright ones held back for the white text
    var mean = 0, luma = function (p) { return 0.2126 * a[p] + 0.7152 * a[p + 1] + 0.0722 * a[p + 2]; };
    for (k = 0; k < n; k += 7) { mean += luma(k * 3); }
    mean /= Math.ceil(n / 7);
    var gain = Math.max(0.4, Math.min(2.6, TARGET / Math.max(1, mean)));
    for (k = 0; k < n; k++) {
      var p = k * 3, q = k * 4, l = luma(p), out = l * gain;
      // soft ceiling, so that light areas keep their shape
      if (out > KNEE) { out = KNEE + (CEIL - KNEE) * (1 - Math.exp(-(out - KNEE) / (CEIL - KNEE))); }
      var f = l > 0.5 ? out / l : 0, grain = (Math.random() + Math.random() - 1) * 1.6;
      for (var ch = 0; ch < 3; ch++) { d.data[q + ch] = out + (a[p + ch] * f - out) * SAT + grain; }
      d.data[q + 3] = 255;
    }
    ctx.putImageData(d, 0, 0);
  }
  var backCount = 0, backShown = -1;

  function large(url) {
    if (/^https:\/\/static\.qobuz\.com\/.*_600\.jpg$/.test(url)) { return url.replace(/_600\.jpg$/, "_max.jpg"); }
    if (/^https:\/\/resources\.tidal\.com\/.*\/(640x640|320x320)\.jpg$/.test(url)) { return url.replace(/(640x640|320x320)\.jpg$/, "1280x1280.jpg"); }
    return "";
  }

  // ---- covers prepared ahead: the picture and its blurred background are ready before anything changes ----
  var coverCache = {}, coverKeys = [];
  function prepCover(raw, done) {
    var c = coverCache[raw];
    if (c && c.ready) { if (done) { done(c); } return; }
    if (c) { if (done) { c.wait.push(done); } return; }
    c = coverCache[raw] = { ready: false, img: null, back: null, big: "", wait: done ? [done] : [] };
    coverKeys.push(raw);
    if (coverKeys.length > 8) { delete coverCache[coverKeys.shift()]; }
    var finish = function (img) {
      c.ready = true;
      c.img = img;
      c.back = document.createElement("canvas");
      c.back.width = BW; c.back.height = BH;
      backRender(img, c.back.getContext("2d"));
      var big = img && large(raw);
      if (big) { var hd = new Image(); hd.onload = function () { c.big = big; if (coverUrl === raw) { $("cover").src = big; } }; hd.src = big; }
      c.wait.splice(0).forEach(function (f) { f(c); });
    };
    if (!/^https?:/.test(raw)) { finish(null); return; }
    var img = new Image(), isProxy = raw.indexOf("https:") === 0;
    if (isProxy) { img.crossOrigin = "anonymous"; }
    img.onload = function () { finish(img); };
    img.onerror = function () { finish(null); };
    img.src = isProxy ? SERVER + "/proxy-art?url=" + encodeURIComponent(raw) : raw;
  }
  function showCover(raw) {
    var c = coverCache[raw];
    if (raw === coverUrl || !c || !c.ready) { return; }
    coverUrl = raw;
    if (!c.img) { $("cover").classList.add("gone"); backFade(c.back); return; }
    var src = c.big || c.img.src;
    if ($("cover").classList.contains("gone")) { $("cover").src = src; } else { swapPic($("cover"), src); }
    $("cover").classList.remove("gone");
    backFade(c.back);
  }
  function setCover(raw) { prepCover(raw, function () { if (track.pic === raw) { showCover(raw); } }); }

  // the title fades out and back in while the cover crossfades: both change in the same moment
  var infoFade = 0;
  function infoSwap(apply) {
    var fadeMs = fadeNow(), box = $("info"), id = ++infoFade;
    if (!fadeMs) { box.style.transition = "none"; box.style.opacity = ""; apply(); return; }
    var half = Math.min(1200, fadeMs / 2);
    box.style.transition = "opacity " + half + "ms ease-in";
    box.style.opacity = "0";
    setTimeout(function () {
      if (id !== infoFade) { return; }
      apply();
      box.style.transition = "opacity " + half + "ms ease-out";
      box.style.opacity = "1";
    }, half);
  }

  // ---- the end of a song: the next title, its cover and its lyrics are ready, and change on the beat ----
  var lastMeta = null, pending = null, guessed = null, nextPrep = "", lyricsAhead = {}, aheadFor = "";
  function nextUp() {
    var q = lists.queue, t = q[queueIndex - 1];
    if (radio || shuffled() || repeating() === "one" || !t || t.title !== trackTitle) { return null; }
    var n = q[queueIndex] || (repeating() === "all" ? q[0] : null);
    return n && n.title ? n : null;
  }
  function prefetchLyrics(n) {
    var key = n.title + "|" + n.artist;
    if (!lyricsOn || !n.artist || lyricsAhead[key] !== undefined) { return; }
    lyricsAhead[key] = "";
    load("https://lrclib.net/api/search?track_name=" + encodeURIComponent(n.title) + "&artist_name=" + encodeURIComponent(n.artist), function (list) {
      var same = function (r) { return norm(r.albumName) === norm(n.album) ? 1 : 0; };
      var best = (Array.isArray(list) ? list : []).filter(function (r) {
        return r && r.syncedLyrics && norm(r.trackName) === norm(n.title) && norm(r.artistName) === norm(n.artist);
      }).sort(function (a, b) { return same(b) - same(a); })[0];
      if (best) { lyricsAhead[key] = String(best.syncedLyrics); }
    });
  }
  function watchEnd() {
    if (state !== "PLAYING" || !duration || !lastMeta || guessed || pending) { return; }
    var n = nextUp(), left = duration - position();
    if (!n) { return; }
    if (left < 40 && nextPrep !== n.title + "|" + n.pic) { nextPrep = n.title + "|" + n.pic; prepCover(n.pic); prefetchLyrics(n); }
    var c = coverCache[n.pic];
    if (left > 0.2 || !c || !c.ready) { return; }
    var old = lastMeta.trackMetaData || {}, m = {}, k;
    for (k in lastMeta) { if (Object.prototype.hasOwnProperty.call(lastMeta, k)) { m[k] = lastMeta[k]; } }
    m.trackMetaData = { "dc:title": n.title, "upnp:artist": n.artist, "upnp:album": n.album, "upnp:albumArtURI": n.pic,
      "song:rate_hz": old["song:rate_hz"], "song:format_s": old["song:format_s"], "song:bitrate": old["song:bitrate"] };
    guessed = { from: trackTitle, to: n.title, at: Date.now(), dur: duration };
    queueIndex = n.index;
    base = 0; baseAt = Date.now(); duration = 0;
    drawTrack(m, true);
    var words = lyricsAhead[n.title + "|" + n.artist];
    if (words) { aheadFor = n.title; readLyrics({ status: "ok", payload: { syncedLyrics: words }, signature: { trackName: n.title } }, true); }
  }
  setInterval(watchEnd, 200);

  function drawTrack(msg, guess) {
    var tm = msg.trackMetaData || {}, title = text(tm["dc:title"]), pic = text(tm["upnp:albumArtURI"]);
    if (!guess && guessed) {
      // the WiiM confirms the song the app already moved to; the old title a few seconds more is the WiiM catching up
      if (title === guessed.to) { guessed = null; refreshIndex(); }
      else if (title === guessed.from && Date.now() - guessed.at < 12000) { return; }
      else { guessed = null; }
    }
    if (!guess) { lastMeta = msg; }
    // a new song: the text waits for its cover (2.5 s at most), so that both change together
    var ready = coverCache[pic] && coverCache[pic].ready;
    if (title !== trackTitle && !ready && /^https?:/.test(pic)) {
      if (!pending) { pending = { since: Date.now() }; }
      pending.msg = msg;
      var go = function () { if (pending && pending.msg === msg) { pending = null; applyTrack(msg, false); } };
      prepCover(pic, go);
      setTimeout(go, Math.max(0, 2500 - (Date.now() - pending.since)));
      return;
    }
    pending = null;
    applyTrack(msg, guess);
  }
  function applyTrack(msg, guess) {
    var t = msg.trackMetaData || {};
    if (!guess && !fadePick && trackTitle && text(t["dc:title"]) !== trackTitle) {
      // the old song was not at its end: someone picked or skipped
      var lastPos = position();
      if (!duration || duration - lastPos > 5 || Date.now() - pickedAt < 8000) { cutUntil = Date.now() + 4000; }
    }
    var rate = Number(t["song:rate_hz"]) || 0, bits = Number(t["song:format_s"]) || 0, kbps = Number(t["song:bitrate"]) || 0;
    sigFmt = { rate: rate, bits: bits, kbps: kbps };
    var q = [];
    if (bits) { q.push(Math.min(bits, 24) + "-bit"); }
    if (rate) { q.push((rate / 1000).toFixed(rate % 1000 ? 1 : 0) + " kHz"); }
    if (kbps) { q.push(kbps + " kbps"); }
    var changed = trackTitle !== text(t["dc:title"]);
    trackTitle = text(t["dc:title"]);
    track = { title: trackTitle, artist: text(t["upnp:artist"]), album: text(t["upnp:album"]), pic: text(t["upnp:albumArtURI"]) };
    if (changed) { if (!guess && !guessedJust(trackTitle)) { refreshIndex(); } plainFor(null); }
    if (Date.now() - loopTouchedAt > 4000 && /^\d$/.test(String(msg.LoopMode))) { loop = Number(msg.LoopMode); }
    if (Date.now() - muteTouchedAt > 4000) { muted = String(msg.CurrentMute) === "1"; }
    source = text(msg.TrackSource);
    drawModes();
    radio = msg.PlayMedium === "RADIO-NETWORK";
    var words = function () {
      $("source").textContent = text(msg.TrackSource) || text(msg.PlayMedium);
      $("title").textContent = text(t["dc:title"]).replace(/\b(Nos?|Op|K|BWV)\. ?(?=\d)/g, "$1.\u00a0") || tr("Rien en lecture");
      $("artist").textContent = text(t["upnp:artist"]);
      $("album").textContent = text(t["upnp:album"]) || text(t["dc:subtitle"]);
      $("quality").textContent = q.join("  ·  ");
      // Hi-Res: 24-bit, or above CD's 48 kHz
      $("quality").setAttribute("data-hires", bits >= 24 || rate > 48000 ? "1" : "0");
      drawNext();
    };
    var pic = text(t["upnp:albumArtURI"]), c = coverCache[pic];
    if (changed && $("title").textContent) { infoSwap(words); } else if (!infoFadeBusy()) { words(); }
    if (c && c.ready) { showCover(pic); } else { setCover(pic); }
  }
  function guessedJust(title) { return guessed && guessed.to === title; }
  function infoFadeBusy() { return $("info").style.opacity === "0"; }

  var socket = io(SERVER, { autoConnect: false, transports: ["websocket", "polling"], reconnectionDelayMax: 5000 });

  var log = [], noWiimTimer = null;
  socket.on("connect", function () {
    log.push([Date.now(), "connect", socket.io.engine.transport.name, document.hidden]);
    socket.emit("server-settings");
    socket.emit("device-api", "EQGetList"); // read only
    socket.emit("lyrics-get");
    socket.emit("device-api", "getPresetInfo"); // read only
    socket.emit("devices-get"); // read only: the other WiiM players, for the rooms page
    waiting("Connecté au serveur. En attente du WiiM...");
    clearTimeout(noWiimTimer);
    noWiimTimer = setTimeout(function () { if (!$("wait").classList.contains("gone")) { waiting("Le serveur répond, mais aucun WiiM n'est choisi.\nOuvre http://" + HOST + ":8098 sur un ordinateur pour choisir le tien."); } }, 15000);
  });
  socket.on("connect_error", function () { waiting("Le serveur " + HOST + " ne répond pas. Nouvel essai...\nOK : changer d'adresse"); });
  socket.on("disconnect", function (why) {
    log.push([Date.now(), "disconnect", why, document.hidden]);
    stateAt = 0;
    volume = null;
    screenSaver(false);
    waiting("Connexion au serveur...");
  });
  socket.on("lyrics-get", readLyrics);
  socket.on("device-api", onApi);
  // ---- the signal path: what the WiiM does to the music between the source and its output ----
  var sig = { eq: null, eqName: "", out: 0 }, sigFmt = { rate: 0, bits: 0, kbps: 0 };
  var SIG_OUTS = { 1: "Optique", 2: "Sortie ligne", 3: "Coaxiale" };
  function askSignal() { send("device-api", "EQGetBand"); send("device-api", "getNewAudioOutputHardwareMode"); send("device-api", "getSubLPF"); }
  function sigFormat() {
    var q = [];
    if (sigFmt.bits) { q.push(Math.min(sigFmt.bits, 24) + "-bit"); }
    if (sigFmt.rate) { q.push((sigFmt.rate / 1000).toFixed(sigFmt.rate % 1000 ? 1 : 0) + " kHz"); }
    if (sigFmt.kbps) { q.push(sigFmt.kbps + " kbps"); }
    return q.length ? q.join(" · ") : tr("Inconnu");
  }
  function sigPerfect() {
    if (sig.eq === null || volume === null) { return tr("Lecture..."); }
    var why = [];
    if (sig.eq) { why.push(tr("égaliseur")); }
    if (volume < 100) { why.push(tr("volume") + " " + volume + " %"); }
    if (sub && sub.plugged && sub.main_filter) { why.push(tr("filtre du caisson")); }
    return why.length ? tr("Non") + " : " + why.join(", ") : tr("Oui");
  }
  function pageSignal() {
    askSignal();
    openPage({ id: "signal", read: function () {
      return { name: "Chemin du signal", info: deviceName, art: "son", rows: [
        { title: "Bit-perfect", val: sigPerfect(), help: "Oui quand le WiiM ne touche pas au signal : égaliseur désactivé, volume à 100 % et aucun filtre de caisson sur les enceintes. Le WiiM peut aussi rééchantillonner selon son réglage de sortie, que l'app ne peut pas lire." },
        { title: "Source", val: source || tr("Inconnue"), help: "Le service ou l'entrée qui joue." },
        { title: "Format", val: sigFormat(), help: "La résolution que la source envoie au WiiM pour ce titre." },
        { title: "Égaliseur", val: sig.eq === null ? tr("Lecture...") : sig.eq ? tr("Activé") + " : " + sig.eqName : tr("Désactivé"), help: "L'égaliseur du WiiM modifie le signal. On le change dans Son, Égaliseur." },
        { title: "Volume", val: volume === null ? "?" : volume + " %", help: "Sous 100 %, le WiiM réduit le volume dans le numérique, ce qui modifie les échantillons." },
        { title: "Caisson de basse", val: !sub ? tr("Lecture...") : !sub.plugged ? tr("Aucun") : tr("Coupure") + " " + sub.cross + " Hz" + (sub.main_filter ? ", " + tr("filtre sur les enceintes") : ""), help: "Avec le filtre sur les enceintes, le WiiM retire les basses des enceintes principales pour les donner au caisson." },
        { title: "Sortie", val: sig.out ? tr(SIG_OUTS[sig.out] || "Autre") : tr("Lecture..."), help: "La sortie active du WiiM, selon ce qu'il déclare." },
        { title: "Relire", help: "Demande de nouveau l'état du WiiM.", run: askSignal }
      ] };
    } }, 0);
  }
  function onApi(cmd, res) {
    if (cmd === "EQGetBand" && res && typeof res === "object") { sig.eq = res.EQStat === "On"; sig.eqName = String(res.Name || ""); drawList(); }
    if (cmd === "getNewAudioOutputHardwareMode" && res && typeof res === "object") { sig.out = Number(res.hardware) || 0; drawList(); }
    if (waitingReply && cmd === waitingReply.cmd) {
      osd(res && res.status === "Failed" ? "Le WiiM a refusé : " + waitingReply.label : waitingReply.label);
      waitingReply = null;
    }
    if (cmd === "EQGetList" && Array.isArray(res)) { eqList = res.map(String); }
    if (cmd === "getPresetInfo") { drawPresets(res && res.preset_list || []); }
    if (cmd === "getSubLPF" && res && typeof res === "object" && res.cross !== undefined) { readSub(res); }
    if (cmd === "multiroom:getSlaveList" && res && typeof res === "object") { readGroup(res); }
    if (/^(setSubLPF:|multiroom:Slave|multiroom:Ungroup)/.test(cmd) && !/OK/i.test(typeof res === "string" ? res : JSON.stringify(res || ""))) { osd("Le WiiM n'a pas confirmé ce réglage"); }
  }
  socket.on("devices-get", function (all) {
    players = (Array.isArray(all) ? all : []).filter(function (d) { return /linkplay|wiim/i.test((d.manufacturer || "") + " " + (d.modelName || "")); });
    drawList();
  });
  socket.on("server-settings", function (msg) {
    var d = msg && msg.selectedDevice || {};
    var m = /^(http:\/\/[^\/]+)\//.exec(d.location || "");
    var ly = msg && msg.features && msg.features.lyrics || {};
    if (!dryRun) {
      lyricsOn = ly.enabled === true;
      if (lyricsOn && !lines.length && !plain) { plainKey = ""; }
    }
    lyricsOffset = Number(ly.offsetMs) || 0;
    drawModes();
    drawLyrics();
    deviceName = d.friendlyName || "";
    masterLoc = d.location || "";
    wiim = m ? m[1] : "";
    loadLibrary();
    if (!pastAsked) { pastAsked = true; loadHistory(); }
  });
  socket.on("state", function (msg) {
    if (!msg || switching) { return; }
    state = msg.CurrentTransportState || null;
    stateAt = Date.now();
    if (guessed && Date.now() - guessed.at < 12000 && seconds(msg.TrackDuration) === guessed.dur && seconds(msg.RelTime) > 2) { screenSaver(state === "PLAYING" || fireOn); drawProgress(); return; }
    duration = seconds(msg.TrackDuration);
    var lag = (msg.stateTimeStamp - msg.metadataTimeStamp) / 1000;
    var said = seconds(msg.RelTime) + (state === "PLAYING" && lag > 0 && lag < 30 ? lag : 0);
    if (seekHold) {
      var want = seekHold.to + (state === "PLAYING" ? (Date.now() - seekHold.at) / 1000 : 0);
      if (Date.now() - seekHold.at < 10000 && Math.abs(said - want) > 3) { screenSaver(state === "PLAYING" || fireOn); drawProgress(); return; }
      seekHold = null;
    }
    base = said;
    baseAt = stateAt;
    screenSaver(state === "PLAYING" || fireOn);
    drawProgress();
  });
  socket.on("metadata", function (msg) {
    if (!msg || switching) { return; }
    drawTrack(msg);
    $("wait").classList.add("gone");
    if (msg.CurrentVolume === undefined || msg.CurrentVolume === null || msg.CurrentVolume === "") { return; }
    var v = Number(msg.CurrentVolume);
    // the polled value lags behind the key presses
    if (v >= 0 && v <= 100 && Date.now() - volumeTouchedAt > 5000) { volume = v; }
  });

  function ready() {
    if (socket.connected && state && Date.now() - stateAt < STALE_MS) { return true; }
    osd("Le WiiM ne répond pas encore");
    return false;
  }

  var eqList = [];
  var pastAsked = false;
  var waitingReply = null;
  function command(cmd, label) {
    if (!ready()) { return; }
    waitingReply = { cmd: cmd, label: label };
    send("device-api", cmd);
    osd(label);
  }

  function send(event, message) {
    sent.push(event + ":" + message);
    if (!dryRun) { socket.emit(event, message); }
  }

  function action(name, label) {
    var now = Date.now();
    if (now - lastActionAt < ACTION_GAP_MS || !ready()) { return; }
    lastActionAt = now;
    send("device-action", name);
    osd(label);
  }

  function toggleMute() {
    if (!ready()) { return; }
    muted = !muted; muteTouchedAt = Date.now();
    command("setPlayerCmd:mute:" + (muted ? 1 : 0), muted ? "Son coupé" : "Son remis");
  }
  function setVolume(direction) {
    var now = Date.now();
    if (now - lastVolumeAt < VOLUME_REPEAT_MS || !ready()) { return; }
    if (volume === null) { osd("Volume encore inconnu"); return; }
    lastVolumeAt = now;
    volumeTouchedAt = now;
    volume = Math.max(0, Math.min(100, volume + direction * VOLUME_STEP));
    send("device-api", "setPlayerCmd:vol:" + volume);
    osd("Volume " + volume, volume);
  }

  function playing() { return state === "PLAYING" || state === "TRANSITIONING"; }

  // a radio stream is stopped, not paused, and has nothing to skip to
  function pause() { if (radio) { action("Stop", "Arrêt"); } else { action("Pause", "Pause"); } }
  function playPause() { if (playing()) { pause(); } else { action("Play", "Lecture"); } }
  var pickedAt = 0;
  function skip(name) { pickedAt = Date.now(); skip2(name); }
  function skip2(name) { if (radio) { osd("Radio : rien à sauter"); } else { action(name, name === "Next" ? "Suivante" : "Précédente"); } }

  // ---- library kept by the WiiM (UPnP PlayQueue service) ----
  // Browse* only reads. CreateQueue and PlayQueueWithIndex start music and are sent only on OK.
  // No account, password or token is read or kept: the WiiM opens the albums with its own sign-ins.
  var wiim = "";
  var PQ = "urn:schemas-wiimu-com:service:PlayQueue:1";
  var lists = { recent: [], stored: [], queue: [], presets: [] };
  var queueIndex = 0, queueName = "", queueTotal = 0, loadedAt = 0, loading = false, opening = "", openingAt = 0;

  function esc(v) {
    return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function soap(name, args, done) {
    var x = new XMLHttpRequest(), body = "", finished = false;
    function end(ok) { if (!finished) { finished = true; done(ok ? x.responseXML || new DOMParser().parseFromString(x.responseText, "text/xml") : null); } }
    Object.keys(args).forEach(function (k) { body += "<" + k + ">" + esc(args[k]) + "</" + k + ">"; });
    x.open("POST", (dryRun ? "/pq" : wiim + "/upnp/control/PlayQueue1"), true);
    x.timeout = 10000;
    x.setRequestHeader("Content-Type", 'text/xml; charset="utf-8"');
    x.setRequestHeader("SOAPACTION", '"' + PQ + "#" + name + '"');
    x.onload = function () { end(x.status === 200); };
    x.onerror = x.ontimeout = function () { end(false); };
    x.send('<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:' + name + ' xmlns:u="' + PQ + '">' + body + "</u:" + name + "></s:Body></s:Envelope>");
  }

  function tag(node, name) {
    var e = node ? node.getElementsByTagName(name)[0] : null;
    return e ? e.textContent : "";
  }

  function parse(xml) {
    var d = new DOMParser().parseFromString(xml, "text/xml");
    return d.getElementsByTagName("parsererror").length ? null : d;
  }

  function browse(name, done) {
    soap("BrowseQueue", { QueueName: name }, function (doc) {
      var ctx = doc ? tag(doc, "QueueContext") : "";
      done(ctx ? parse(ctx) : null);
    });
  }

  function kids(node, re) {
    return node ? [].slice.call(node.children).filter(function (c) { return re.test(c.tagName); }) : [];
  }

  function small(url) { return String(url || "").replace(/_600\.jpg$/, "_230.jpg"); }

  // an album or a playlist the WiiM can open again by itself
  function readLists(doc) {
    return kids(doc && doc.getElementsByTagName("PlayListInfo")[0], /^List\d+$/).map(function (n) {
      var url = tag(n, "SearchUrl");
      return { name: tag(n, "Name").replace(/_#~.*$/, ""), source: tag(n, "Source"), url: url, pic: tag(n, "PicUrl"),
        quality: tag(n, "Quality"), time: Number(tag(n, "TimeStamp")) || 0,
        kind: /\/album\/get|\/albums\//.test(url) ? "Album" : /\/favorite\/getUserFavorites|\/favorites\//.test(url) ? "Titres favoris" : "Playlist" };
    }).filter(function (l) {
      return l.name && (l.source === "Qobuz" || l.source === "Tidal") && /^https:\/\//.test(l.url) && !/\/artist\/page/.test(l.url);
    });
  }

  function readQueue(doc) {
    return kids(doc && doc.getElementsByTagName("Tracks")[0], /^Track\d+$/).map(function (n, i) {
      var m = tag(n, "Metadata"), g = function (k) {
        var r = new RegExp("<" + k + "[^>]*>([\\s\\S]*?)</" + k + ">").exec(m), t = document.createElement("textarea");
        t.innerHTML = r ? r[1].replace(/</g, "&lt;") : "";
        return t.value.trim();
      };
      var dm = /duration="(\d+):(\d+):(\d+)/.exec(m) || [], dur = dm[1] ? Number(dm[1]) * 3600 + Number(dm[2]) * 60 + Number(dm[3]) : 0;
      return { index: i + 1, title: g("dc:title"), artist: g("upnp:artist"), album: g("upnp:album"), pic: g("upnp:albumArtURI"), albumId: g("song:albumid"), source: tag(n, "Source"), dur: dur };
    });
  }

  // the list being played, 100 titles at a time (500 at most)
  function loadQueue(done) {
    var all = [];
    (function part(from) {
      soap("BrowseQueueEx", { QueueName: "CurrentQueue", TrackIndex: from, TrackNums: 100 }, function (doc) {
        var ctx = doc ? tag(doc, "QueueContext") : "", d = ctx ? parse(ctx) : null;
        if (!d) { done(from > 1 ? all : null); return; }
        if (from === 1) {
          queueName = tag(d, "ListName").replace(/_#~.*$/, "");
          queueTotal = Number(tag(d, "TotalNumber")) || Number(tag(d, "TrackNumber")) || 0;
          queuePic = tag(d, "PicUrl");
          queueSource = tag(d, "SourceName");
        }
        var got = readQueue(d).map(function (t, i) { t.index = from + i; return t; });
        all = all.concat(got);
        if (got.length === 100 && all.length < 500) { part(from + 100); } else { done(all); }
      });
    })(1);
  }
  var queuePic = "", queueSource = "";

  function refreshIndex() {
    if (!wiim || loading) { return; }
    soap("GetQueueIndex", { QueueName: "CurrentQueue" }, function (d) {
      if (!d) { return; }
      queueIndex = Number(tag(d, "CurrentIndex")) || 0;
      var t = lists.queue[queueIndex - 1];
      // other list or other order since the last reading
      if (!t || t.title !== trackTitle) { loadedAt = 0; loadLibrary(); } else { buildShelves(); drawList(); }
    });
  }

  function loadLibrary() {
    if (!wiim || loading || Date.now() - loadedAt < 3000) { return; }
    loading = true;
    var todo = 4, step = function () {
      if (--todo) { return; }
      loading = false;
      loadedAt = Date.now();
      if (opening && (queueName === opening || Date.now() - openingAt > 25000)) { opening = ""; listAt = -1; }
      if (opening) { setTimeout(function () { loadedAt = 0; loadLibrary(); }, 2000); }
      buildShelves();
      drawList();
    };
    browse("RecentlyQueue", function (d) { if (d) { lists.recent = readLists(d); } step(); });
    browse("TotalQueue", function (d) { if (d) { lists.stored = readLists(d); } step(); });
    loadQueue(function (all) { if (all) { lists.queue = all; } step(); });
    soap("GetQueueIndex", { QueueName: "CurrentQueue" }, function (d) { if (d) { queueIndex = Number(tag(d, "CurrentIndex")) || 0; } step(); });
  }

  // same description as the queues the WiiM writes itself, without tracks: it fetches them
  function openList(l) {
    var ctx = '<?xml version="1.0"?><PlayList><ListName>' + esc(l.name) + "</ListName><ListInfo><QueueVersion>2.0</QueueVersion><SourceName>" + esc(l.source) + "</SourceName>" +
      (l.pic ? "<PicUrl>" + esc(l.pic) + "</PicUrl>" : "") + (l.quality && l.quality !== "0" ? "<requestQuality>" + esc(l.quality) + "</requestQuality>" : "") +
      "<SearchUrl>" + esc(l.url) + "</SearchUrl><LastPlayIndex>1</LastPlayIndex></ListInfo></PlayList>";
    if (start("CreateQueue", { QueueContext: ctx }, l.name)) {
      opening = l.name;
      openingAt = Date.now();
      lists.queue = [];
      openTracks();
    }
  }

  function start(name, args, label) {
    if (!ready()) { return false; }
    sent.push(name + ":" + (args.Index || "") + label);
    osd("Chargement : " + label);
    if (dryRun) { sent.push(args.QueueContext || ""); return true; }
    soap(name, args, function (doc) {
      if (!doc) { opening = ""; osd("Le WiiM a refusé : " + label); }
      loadedAt = 0;
      setTimeout(loadLibrary, 1500);
    });
    return true;
  }

  // ---- shelves ----
  var shelves = [], shelf = 0, places = {}, shelfEls = [];

  function buildShelves() {
    var keep = shelves[shelf] ? shelves[shelf].id : "", seen = {}, out = [];
    var all = lists.recent.slice().sort(function (a, b) { return b.time - a.time; }).concat(lists.stored).filter(function (l) {
      var key = l.source + l.url.replace(/[?&](offset|limit)=\d+/g, "");
      if (seen[key]) { return false; }
      seen[key] = true;
      return true;
    });
    [["Album", "albums"], ["Playlist", "playlists"], ["Titres favoris", "favoris"]].forEach(function (k) {
      var items = all.filter(function (l) { return l.kind === k[0]; }).map(function (l) {
        return { title: l.name, sub: l.source, pic: l.pic, run: function () { openList(l); } };
      });
      if (items.length) { out.push({ id: k[1], title: { albums: "Albums récents", playlists: "Playlists récentes", favoris: "Titres favoris" }[k[1]], items: items }); }
    });
    var heard = {}, played = past.filter(function (p) {
      if (!canOpenAlbum(p) || heard[p.albumId]) { return false; }
      heard[p.albumId] = true;
      return true;
    }).slice(0, 40);
    if (played.length) {
      out.push({ id: "heard", title: "Écoutés sur ce WiiM", items: played.map(function (p) {
        return { title: p.album, sub: when(p.time).replace(/ \d+ h \d+$/, ""), pic: p.pic, run: function () { openAlbum(p); } };
      }) });
    }
    var albums = {}, mine = lists.queue.filter(function (t) {
      if (!canOpenAlbum(t) || albums[t.albumId]) { return false; }
      albums[t.albumId] = true;
      return true;
    });
    if (mine.length > 1) {
      out.push({ id: "here", title: "Albums de « " + queueName + " »", items: mine.map(function (t) {
        return { title: t.album, sub: t.artist, pic: t.pic, run: function () { openAlbum(t); } };
      }) });
    }
    if (lists.presets.length) {
      out.push({ id: "presets", title: "Préréglages et radios", items: lists.presets.map(function (p) {
        return { title: p.name || "Préréglage " + p.number, sub: "", pic: p.picurl, mark: p.number, run: function () {
          if (!ready()) { return; }
          send("device-api", "MCUKeyShortClick:" + Number(p.number));
          osd(p.name || "Préréglage " + p.number);
          go("none");
          loadedAt = 0;
          setTimeout(loadLibrary, 6000);
        } };
      }) });
    }
    var print = JSON.stringify(out.map(function (x) { return [x.title, x.items.map(function (i) { return i.title + i.pic; })]; }));
    drawNext();
    var same = print === shelvesPrint;
    shelvesPrint = print;
    shelves = out;
    if (same) { return; }
    shelf = Math.max(0, shelves.map(function (x) { return x.id; }).indexOf(keep));
    drawShelves();
    if (zone === "library") { go(shelves.length ? "library" : "controls"); } else { drawFocus(); }
  }
  var shelvesPrint = "";

  function canOpenAlbum(t) { return t && t.source === "Qobuz" && /^\w+$/.test(t.albumId); }
  function openAlbum(t) {
    openList({ name: t.album, source: "Qobuz", pic: t.pic, quality: "27", url: "https://www.qobuz.com/api.json/0.2/album/get?album_id=" + t.albumId + "&offset=0&limit=50" });
  }

  function drawPresets(list) {
    lists.presets = list.filter(function (p) { return Number(p.number) > 0; });
    buildShelves();
  }

  function make(name, cls, words) {
    var el = document.createElement(name);
    if (cls) { el.className = cls; }
    if (words !== undefined) { el.textContent = words; }
    return el;
  }

  function drawShelves() {
    $("shelves").textContent = "";
    shelfEls = shelves.map(function (sh) {
      var box = make("div", "shelf"), strip = make("div", "strip");
      box.appendChild(make("h2", "", tr(sh.title)));
      var cards = sh.items.map(function (it, i) {
        var el = make("div", "card"), label = make("span", "", it.title + (it.sub ? "\n" + it.sub : ""));
        label.style.whiteSpace = "pre-line";
        el.appendChild(make("b", "", it.mark || i + 1));
        el.appendChild(label);
        strip.appendChild(el);
        return el;
      });
      box.appendChild(strip);
      $("shelves").appendChild(box);
      return { box: box, strip: strip, cards: cards, lit: -1, x: 0, sel: false };
    });
    shelvesY = 0;
    $("shelves").style.transform = "";
  }
  var shelvesY = 0;

  function place() {
    var sh = shelves[shelf];
    if (!sh) { return 0; }
    return Math.max(0, Math.min(sh.items.length - 1, places[sh.id] || 0));
  }

  // covers only near what is on screen
  function drawCovers() {
    for (var n = Math.max(0, shelf - 1); n < Math.min(shelves.length, shelf + 3); n++) {
      var at = Math.min(shelves[n].items.length - 1, places[shelves[n].id] || 0);
      for (var i = Math.max(0, at - 8); i < Math.min(shelves[n].items.length, at + 10); i++) {
        var el = shelfEls[n].cards[i], pic = shelves[n].items[i].pic;
        if (el.hasImage || !/^https?:/.test(pic || "")) { continue; }
        el.hasImage = true;
        var img = make("img");
        img.alt = "";
        img.decoding = "async";
        img.onerror = function () { if (this.parentNode) { this.parentNode.removeChild(this); } };
        img.src = small(pic);
        el.insertBefore(img, el.lastChild);
      }
    }
  }

  // ---- list page: titles being played, settings, small menus ----
  var list = null, listAt = -1, rowsShown = 10;

  function drawList() {
    if (zone !== "list" || !list) { return; }
    var v = list.read();
    list.rows = v.rows;
    if (listAt < 0) { listAt = Math.max(0, v.at || 0); }
    listAt = Math.max(0, Math.min(v.rows.length - 1, listAt));
    var cur = v.rows[listAt] || {}, artNow = cur.art || v.art || "";
    $("list").classList.toggle("set", !!v.art);
    $("listPic").classList.toggle("gone", !!artNow || !/^https?:/.test(v.pic || ""));
    if (!artNow && /^https?:/.test(v.pic || "") && $("listPic").getAttribute("src") !== v.pic) { $("listPic").src = v.pic; }
    var artHtml = artNow ? art(artNow) : "";
    if ($("listArt").getAttribute("data-k") !== artHtml) { $("listArt").setAttribute("data-k", artHtml); $("listArt").innerHTML = artHtml; }
    $("listArt").classList.toggle("gone", !artHtml);
    $("listArt").classList.toggle("tall", artNow.indexOf("remote") === 0);
    var data = list.id === "tracks" || list.id === "history", rt = function (x) { return data ? x : tr(x); };
    $("listName").textContent = rt(v.name);
    $("listInfo").textContent = tr(v.info || "");
    $("listHelp").textContent = tr(cur.help || v.help || "");
    var from = Math.max(0, Math.min(listAt - 4, v.rows.length - rowsShown)), box = $("rows");
    box.textContent = "";
    v.rows.slice(from, from + rowsShown).forEach(function (r, n) {
      var el = make("div", "row" + (r.now ? " now" : "") + (r.sub ? "" : " solo") + (from + n === listAt ? " focus" : ""));
      el.appendChild(make("i", "", r.now ? "\u25B6" : r.mark === undefined ? "" : r.mark));
      el.appendChild(make("b", "", rt(r.title)));
      if (r.sub) { el.appendChild(make("span", "", rt(r.sub))); }
      if (r.val !== undefined) { el.classList.add("hasval"); el.appendChild(make("em", r.adjust ? "adj" : "", tr(String(r.val)))); }
      box.appendChild(el);
    });
    // a long title opens the chosen row onto several lines: drop rows that no longer fit
    while (box.lastChild && box.scrollHeight > box.clientHeight && !box.lastChild.classList.contains("focus")) { box.removeChild(box.lastChild); }
  }

  function openPage(def, at) {
    if (list && zone === "list") { def.parent = def.parent || list; def.parentAt = listAt; }
    list = def;
    listAt = at === undefined ? -1 : at;
    go("list");
  }

  function openTracks() {
    list = null;
    openPage({ id: "tracks", read: function () {
      var wait = opening !== "", q = wait ? [] : lists.queue, now = queueIndex - 1;
      return { name: wait ? opening : queueName || tr("Titres"), pic: wait ? "" : queuePic || (q[0] && q[0].pic),
        info: wait ? "Chargement..." : q.length ? queueSource + " · " + (queueTotal || q.length) + " titres" + (shuffled() ? " · aléatoire" : "") : "Aucune liste en lecture",
        help: q.length ? "OK : jouer ce titre\nDroite : autres choix" : "", at: now,
        rows: q.map(function (t) {
          return { title: t.title, sub: t.artist + (t.album && t.album !== queueName ? " · " + t.album : ""), mark: t.index, now: t.index === queueIndex && t.title === trackTitle, run: function () { playTrack(t); }, more: function () { trackMenu(t); } };
        }) };
    } });
    refreshIndex();
  }

  function playTrack(t) {
    if (start("PlayQueueWithIndex", { QueueName: "CurrentQueue", Index: t.index }, t.title)) { queueIndex = t.index; pickedAt = Date.now(); }
  }

  function trackMenu(t) {
    openPage({ id: "menu", read: function () {
      var rows = [{ title: "Jouer ce titre", run: function () { playTrack(t); closeList(); } }];
      if (canOpenAlbum(t)) { rows.push({ title: "Jouer l'album au complet", sub: t.album, run: function () { openAlbum(t); } }); }
      rows.push({ title: "Retour à la liste", run: closeList });
      return { name: t.title, info: t.artist, pic: t.pic, help: t.album, rows: rows };
    } }, 0);
  }

  function choices(name, info, rows) {
    return function () { openPage({ id: name, read: function () { return { name: name, info: info, rows: rows() }; } }, 0); };
  }
  function api(title, cmd, label) { return { title: title, run: function () { command(cmd, label || title); closeList(); } }; }

  // ---- settings: a page per category; the left column shows a picture and explains the chosen row ----
  var players = [], masterLoc = "", switching = false, group = null, sub = null, subTimer = {}, slaveTimer = {};

  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function art(kind) {
    if (kind.indexOf("remote") === 0) { return remoteArt(kind.split(":")[1]); }
    if (kind === "visual") { return visualArt(); }
    var own = {
      son: '<svg viewBox="0 0 24 24"><path d="M3 9.5h3.6L12 5v14l-5.4-4.5H3z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.3 5.7a9 9 0 0 1 0 12.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
      caisson: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm7 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/></svg>',
      pieces: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M3 4h7a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm3.5 7a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2zm0-4.4a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zM14 4h7a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm3.5 7a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2zm0-4.4a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z"/></svg>',
      affichage: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M3 4h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v9h16V6zM8 19h8v1.6H8z"/></svg>',
      reset: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 2.5l10.5 18.5H1.5zM11 9v6.2h2V9zm0 7.6v2.1h2v-2.1z"/></svg>'
    };
    if (own[kind]) { return own[kind]; }
    var b = document.querySelector('.btn[data-do="' + kind + '"] svg');
    return b ? b.outerHTML : "";
  }

  // the remote, drawn with what each key does here (one drawing per kind of remote)
  function visualArt() {
    var t = "";
    [-20, -10, -5, -3, -1, 0, 1, 2, 3].forEach(function (d) {
      var a = vuAngle(d) - Math.PI / 2, r = 150, x = 210, y = 285;
      t += '<line x1="' + (x + Math.cos(a) * r).toFixed(1) + '" y1="' + (y + Math.sin(a) * r).toFixed(1) + '" x2="' + (x + Math.cos(a) * (r + 14)).toFixed(1) + '" y2="' + (y + Math.sin(a) * (r + 14)).toFixed(1) + '" stroke="' + (d > 0 ? "#a8291d" : "#231c14") + '" stroke-width="3"/>';
    });
    return '<svg viewBox="0 0 420 320"><rect x="20" y="40" width="380" height="240" rx="14" fill="#232221"/><rect x="34" y="54" width="352" height="160" rx="6" fill="#ecdcb6"/>' +
      '<path d="M101 179A150 150 0 0 1 247 136" fill="none" stroke="#231c14" stroke-width="3"/><path d="M247 136A150 150 0 0 1 319 179" fill="none" stroke="#a8291d" stroke-width="8"/>' + t +
      '<line x1="210" y1="285" x2="262" y2="120" stroke="#16110c" stroke-width="3"/><rect x="34" y="200" width="352" height="66" fill="#1b1a19"/><text x="210" y="192" text-anchor="middle" font-size="30" fill="#231c14">VU</text></svg>';
  }
  function remoteArt(m) {
    var model = m || remoteModel || "solar";
    var line = "rgba(246,241,234,.4)", out = [], ch = function (n) { return ACTIONS[keyMap[codeOf(n)] || "none"]; };
    var lab = function (path, ty, text) { out.push('<path d="' + path + '" fill="none" stroke="' + line + '" stroke-width="2"/><text x="236" y="' + (ty + 7) + '">' + esc(text) + "</text>"); };
    if (model === "other") {
      var grid = "";
      for (var gy = 0; gy < 9; gy++) { for (var gx = 0; gx < 3; gx++) { grid += '<rect x="' + (63 + gx * 32) + '" y="' + (60 + gy * 44) + '" width="22" height="16" rx="5" fill="' + (gy === 4 && gx === 2 ? "#ffb45d" : "#33383f") + '"/>'; } }
      lab("M149 244H226", 244, tr("Une touche au choix"));
      out.push('<text x="236" y="276" class="dim">' + esc(tr("Appuie, puis choisis")) + '</text><text x="236" y="304" class="dim">' + esc(tr("ce qu'elle fait.")) + "</text>");
      lab("M63 470V500H226", 500, tr("Touches fixes"));
      out.push('<text x="236" y="532" class="dim">' + esc(tr("Flèches, OK, volume")) + "</text>");
      return '<svg class="remote" viewBox="0 0 490 540"><rect x="45" y="20" width="120" height="500" rx="18" fill="#25292e" stroke="rgba(255,255,255,.16)" stroke-width="2"/>' + grid +
        '<circle cx="105" cy="38" r="6" fill="#33383f"/>' + out.join("") + "</svg>";
    }
    if (model === "classic") {
      var keys = "", n = 0;
      for (var r = 0; r < 4; r++) { for (var c = 0; c < 3; c++) { keys += '<circle cx="' + (75 + c * 30) + '" cy="' + (52 + r * 30) + '" r="10" fill="#33383f"/>'; n++; } }
      var colors = ["#c9453c", "#4f9a55", "#d6b33f", "#4a78c2"], codes = ["ColorF0Red", "ColorF1Green", "ColorF2Yellow", "ColorF3Blue"];
      colors.forEach(function (col, i) {
        keys += '<rect x="' + (56 + i * 26) + '" y="186" width="20" height="11" rx="3" fill="' + col + '"/>';
        out.push('<rect x="236" y="' + (178 + i * 34) + '" width="16" height="16" rx="3" fill="' + col + '"/><text x="262" y="' + (192 + i * 34) + '">' + esc(tr(ACTIONS[keyMap[codeOf(codes[i])] || "none"])) + "</text>");
      });
      lab("M150 97H226", 97, tr("1 à 9 : préréglages"));
      lab("M149 330H226", 336, tr("Naviguer, choisir"));
      lab("M164 395H226", 395, tr("Lecture, piste, avance"));
      lab("M158 445H226", 445, tr("CH+ : " + ch("ChannelUp")));
      lab("M68 495V510H226", 500, tr("Volume du WiiM"));
      return '<svg class="remote" viewBox="0 0 490 540"><rect x="40" y="10" width="130" height="515" rx="30" fill="#25292e" stroke="rgba(255,255,255,.16)" stroke-width="2"/>' + keys +
        '<circle cx="105" cy="290" r="44" fill="#33383f"/><circle cx="105" cy="290" r="19" fill="#f6f1ea"/>' +
        '<circle cx="54" cy="395" r="11" fill="#33383f"/><circle cx="84" cy="395" r="11" fill="#33383f"/><circle cx="114" cy="395" r="11" fill="#33383f"/><circle cx="144" cy="395" r="11" fill="#33383f"/>' +
        '<path d="M140 389v12l8-6zM150 389h2v12h-2z" fill="#f6f1ea"/>' +
        '<rect x="52" y="425" width="32" height="90" rx="16" fill="#33383f"/><rect x="126" y="425" width="32" height="90" rx="16" fill="#33383f"/>' +
        out.join("") + "</svg>";
    }
    lab("M161 165H226", 165, tr("Naviguer, choisir"));
    lab("M64 246V226H226", 226, tr("Retour : fermer"));
    lab("M162 262H226", 276, tr("Lecture / pause"));
    lab("M158 392H226", 392, tr("CH+ : " + ch("ChannelUp")));
    lab("M158 440H226", 446, tr("CH− : " + ch("ChannelDown")));
    lab("M68 470V500H226", 500, tr("Volume du WiiM"));
    var smart = model === "smart";
    return '<svg class="remote" viewBox="0 0 490 540"><rect x="40" y="10" width="130" height="515" rx="' + (smart ? 34 : 65) + '" fill="' + (smart ? "#151618" : "#25292e") + '" stroke="rgba(255,255,255,.16)" stroke-width="2"/>' +
      '<circle cx="' + (smart ? 70 : 105) + '" cy="58" r="11" fill="none" stroke="' + (smart ? "#c9453c" : "rgba(246,241,234,.5)") + '" stroke-width="3"/>' +
      (smart ? '<circle cx="140" cy="58" r="11" fill="#33383f"/><rect x="137" y="51" width="6" height="10" rx="3" fill="#f6f1ea"/>' : '<rect x="85" y="84" width="40" height="5" rx="2.5" fill="rgba(255,190,90,.55)"/>') +
      '<circle cx="105" cy="165" r="56" fill="#33383f"/><circle cx="105" cy="165" r="24" fill="#f6f1ea"/>' +
      '<path d="M105 117l-7 9h14zM105 213l-7-9h14zM57 165l9-7v14zM153 165l-9-7v14z" fill="rgba(246,241,234,.7)"/>' +
      '<circle cx="64" cy="262" r="17" fill="#33383f"/><circle cx="105" cy="262" r="17" fill="#33383f"/><circle cx="146" cy="262" r="17" fill="#33383f"/>' +
      '<path d="M58 262l6-6v4h6v4h-6v4z" fill="#f6f1ea"/><path d="M141 255v14l10-7zM151 255h2v14h-2z" fill="#f6f1ea"/>' +
      '<rect x="52" y="360" width="32" height="110" rx="16" fill="#33383f"/><rect x="126" y="360" width="32" height="110" rx="16" fill="#33383f"/>' +
      '<text class="k" x="68" y="390">+</text><text class="k" x="68" y="455">−</text><text class="k" x="142" y="390">∧</text><text class="k" x="142" y="455">∨</text>' +
      out.join("") + "</svg>";
  }

  // ---- the remote: its kind, and keys that can be given a job ----
  var ACTIONS = { none: "Rien", next: "Titre suivant", prev: "Titre précédent", play: "Lecture / pause", fire: "Mode foyer", lyrics: "Paroles", tracks: "File d'attente",
    library: "Bibliothèque", settings: "Réglages", fiche: "Infos du titre", mute: "Couper le son", ambient: "Mode ambiance", visual: "Visualiseur", shuffle: "Aléatoire", repeat: "Répéter" };
  // Samsung key names, with the usual code (the TV gives the real code at start)
  var KEYINFO = { ChannelUp: ["Chaîne +", 427], ChannelDown: ["Chaîne −", 428], ColorF0Red: ["Touche rouge", 403], ColorF1Green: ["Touche verte", 404],
    ColorF2Yellow: ["Touche jaune", 405], ColorF3Blue: ["Touche bleue", 406], MediaFastForward: ["Avance rapide", 417], MediaRewind: ["Retour rapide", 412],
    MediaTrackNext: ["Piste suivante", 10233], MediaTrackPrevious: ["Piste précédente", 10232], MediaRecord: ["Enregistrer", 416], Info: ["Info", 457], Guide: ["Guide", 458],
    Tools: ["Outils", 10135], ChannelList: ["Liste des chaînes", 10073], PreviousChannel: ["Chaîne précédente", 10190], Caption: ["Sous-titres", 10221], Extra: ["Extra", 10253], Teletext: ["Télétexte", 10200] };
  // arrows, OK, Back, Exit, volume and mute keep their job
  var RESERVED = [37, 38, 39, 40, 13, 10009, 10182, 447, 448, 449];
  var MODELS = {
    solar: { name: "SolarCell / One Remote", sub: "Frame et télés Samsung depuis 2021", help: "Petite télécommande à recharge solaire ou USB-C. Elle a Lecture / pause, VOL et CH, mais pas de touches Suivant ni Précédent : CH les remplace. Les chiffres et les couleurs sont dans le pavé 123, à l'écran." },
    smart: { name: "Smart Remote", sub: "Télés Samsung de 2016 à 2020", help: "Télécommande à piles avec micro. Comme la SolarCell, elle a Lecture / pause, VOL et CH, et le bouton 123 ouvre les chiffres et les couleurs à l'écran." },
    classic: { name: "Télécommande classique", sub: "Avec chiffres, couleurs et touches de lecture", help: "Grande télécommande avec un pavé de chiffres, quatre touches de couleur et des touches de lecture, d'avance et de piste. Toutes ces touches marchent directement." },
    other: { name: "Autre télécommande", sub: "L'app apprend tes touches", help: "Une télécommande universelle ou un autre modèle. Après ce choix, appuie sur chaque touche à utiliser pour lui donner un rôle." }
  };
  var remoteModel = store("remote"), learning = false;
  function codeOf(name) { return KEYINFO[name] ? KEYINFO[name][1] : -1; }
  function keyName(code) {
    var hit = "";
    Object.keys(KEYINFO).forEach(function (k) { if (KEYINFO[k][1] === Number(code)) { hit = KEYINFO[k][0]; } });
    return hit || "Touche " + code;
  }
  function defaultMap() {
    var m = {};
    m[codeOf("ChannelUp")] = "next"; m[codeOf("ChannelDown")] = "prev"; m[codeOf("ColorF0Red")] = "fire";
    m[codeOf("ColorF1Green")] = "lyrics"; m[codeOf("ColorF2Yellow")] = "tracks"; m[codeOf("ColorF3Blue")] = "library";
    return m;
  }
  var keyMap = readKeyMap();
  function readKeyMap() {
    var saved = null, out = {};
    try { saved = JSON.parse(store("keyMap") || "null"); } catch (e) { saved = null; }
    if (!saved) { return defaultMap(); }
    Object.keys(saved).forEach(function (k) {
      var code = /^\d+$/.test(k) ? k : String(codeOf(k)); // 1.25 saved names, newer versions save codes
      if (ACTIONS[saved[k]] && code !== "-1") { out[code] = saved[k]; }
    });
    return out;
  }
  function saveKeys() { store("keyMap", JSON.stringify(keyMap)); }
  function mappedKey(code) { return keyMap[String(code)] ? String(code) : ""; }
  function setKey(code, a) {
    if (a === "none") { delete keyMap[code]; } else { keyMap[code] = a; }
    saveKeys();
    osd(tr(keyName(code)) + (lang === "fr" ? " : " : ": ") + tr(ACTIONS[a]));
  }
  function actionPage(code) {
    choices(keyName(code), "Ce que fait cette touche", function () {
      return Object.keys(ACTIONS).map(function (a) { return { title: ACTIONS[a], now: (keyMap[code] || "none") === a, run: function () { setKey(String(code), a); closeList(); } }; });
    })();
  }
  // learning: the next key pressed is the one to set
  function learnKey(code) {
    learning = false;
    if (RESERVED.indexOf(code) !== -1 || (code >= 48 && code <= 57)) { osd("Cette touche sert déjà dans l'app. Essaie une autre touche."); drawList(); return; }
    actionPage(code);
  }
  function setModel(m) {
    var first = list && list.id === "setup";
    remoteModel = m; store("remote", m);
    list = null; pageRemote();
    if (m === "other") { learning = true; drawList(); osd("Appuie sur la touche à configurer"); }
    // first start: the tutorial comes right after the remote is chosen
    else if (first && !store("tutoDone")) { tutoOpen(); }
  }
  // first start: ask which remote is used, once
  function remoteSetup() {
    list = null;
    openPage({ id: "setup", read: function () {
      var rows = Object.keys(MODELS).map(function (m) { return { title: MODELS[m].name, sub: MODELS[m].sub, help: MODELS[m].help, art: "remote:" + m, now: remoteModel === m, run: function () { setModel(m); } }; });
      return { name: "Ta télécommande", info: "Première configuration", art: "remote", help: "Choisis le modèle qui ressemble le plus au tien. L'app s'adapte à ses touches. Tu pourras changer ce choix dans Réglages, Télécommande.", rows: rows };
    } }, 0);
  }

  // ---- subwoofer (read from the WiiM, every change applied at once) ----
  var SUBDEF = { level: [-15, 15, 1], cross: [30, 250, 5], sub_delay: [-200, 200, 1] };
  function readSub(r) {
    sub = { level: Math.round(Number(r.level) || 0), cross: Math.round(Number(r.cross) || 80), sub_delay: Math.round(Number(r.sub_delay) || 0),
      phase: Number(r.phase) ? 180 : 0, main_filter: Number(r.main_filter) ? 1 : 0, sub_filter: Number(r.sub_filter) ? 1 : 0, plugged: Number(r.plugged) === 1 };
    if (!store("sub0")) { store("sub0", JSON.stringify(sub)); }
    drawList();
  }
  function subSet(key, now) {
    clearTimeout(subTimer[key]);
    var go2 = function () { send("device-api", "setSubLPF:" + key + ":" + sub[key]); clearTimeout(subTimer.read); subTimer.read = setTimeout(function () { send("device-api", "getSubLPF"); }, 1200); };
    if (now) { go2(); } else { subTimer[key] = setTimeout(go2, 400); }
  }
  function subStep(key, dir, rep) {
    if (!sub) { return; }
    var d = SUBDEF[key], step = d[2] * (rep && key !== "level" ? 5 : 1);
    sub[key] = Math.max(d[0], Math.min(d[1], sub[key] + dir * step));
    subSet(key);
  }
  function subToggle(key, a, b) { if (sub) { sub[key] = sub[key] === a ? b : a; subSet(key, true); drawList(); } }
  function db(v) { return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v) + " dB"; }
  function delayWords(v) { return v === 0 ? "Aucun" : Math.abs(v) + " ms " + (v > 0 ? "au caisson" : "aux enceintes"); }
  function subRestore() {
    var o = null;
    try { o = JSON.parse(store("sub0") || "null"); } catch (e) { o = null; }
    if (!o || !sub) { osd("Aucune valeur d'origine enregistrée"); return; }
    ["level", "cross", "sub_delay", "phase", "main_filter", "sub_filter"].forEach(function (k, n) {
      sub[k] = o[k];
      setTimeout(function () { subSet(k, true); }, n * 250);
    });
    osd("Caisson : valeurs d'origine");
    drawList();
  }

  // ---- rooms (multiroom groups of WiiM players) ----
  function masterIp() { var m = /\/\/([0-9.]+)/.exec(masterLoc || wiim || ""); return m ? m[1] : ""; }
  function askGroup() { send("device-api", "multiroom:getSlaveList"); }
  function readGroup(r) {
    group = (r.slave_list || []).map(function (x) { return { name: x.name || x.ip, ip: x.ip, volume: Number(x.volume) || 0, mute: Number(x.mute) === 1 }; });
    drawList();
  }
  function slaveVolume(x, dir) {
    x.volume = Math.max(0, Math.min(100, x.volume + dir * 2));
    clearTimeout(slaveTimer[x.ip]);
    slaveTimer[x.ip] = setTimeout(function () { send("device-api", "multiroom:SlaveVolume:" + x.ip + ":" + x.volume); }, 350);
  }
  function emitRaw(ev, arg) { sent.push(ev + ":" + (arg || "")); if (!dryRun) { if (arg === undefined) { socket.emit(ev); } else { socket.emit(ev, arg); } } }
  // a player joins only when it is told to: the NAS points at it for a moment, sends the order, then comes back
  function joinRoom(p) {
    var ip = masterIp(), back = masterLoc;
    if (!ip || !back || !p.location) { osd("Adresse du WiiM principal inconnue"); return; }
    switching = true;
    osd("Ajout de " + p.friendlyName + " au groupe");
    emitRaw("device-set", p.location);
    setTimeout(function () { emitRaw("device-api", "ConnectMasterAp:JoinGroupMaster:eth" + ip + ":wifi0.0.0.0"); }, 1500);
    setTimeout(function () { emitRaw("device-set", back); }, 4000);
    setTimeout(function () { switching = false; emitRaw("server-settings"); askGroup(); }, 6500);
  }
  function controlPlayer(p) {
    if (p.location === masterLoc) { closeList(); return; }
    emitRaw("device-set", p.location);
    setTimeout(function () { emitRaw("server-settings"); askGroup(); }, 1500);
    osd("Contrôle : " + p.friendlyName);
    closeList();
  }

  function pickLang(c) {
    langPick = c; store("lang", c); setLang(); LANG0 = lang;
    closeList(); drawList(); drawNext(); drawModes();
    osd(tr("Langue") + (lang === "fr" ? " : " : ": ") + ((LANGS.filter(function (l) { return l.code === lang; })[0] || {}).name || lang));
  }
  function resetApp() {
    try { localStorage.clear(); } catch (e) { /* no storage */ }
    sent.push("reset");
    if (!dryRun) { location.reload(); }
  }

  function settingsRows() {
    return [
      { title: "Son", art: "son", sub: "Source, égaliseur, volume, caisson de basse", help: "Ce que le WiiM joue et comment il le rend : la source, l'égaliseur, le volume et les réglages du caisson de basse.", run: pageSound },
      { title: "Pièces", art: "pieces", sub: group && group.length ? group.length + " autre" + (group.length > 1 ? "s" : "") + " pièce" + (group.length > 1 ? "s" : "") + " dans le groupe" : "Jouer dans plusieurs pièces", help: "Regroupe d'autres lecteurs WiiM pour jouer la même musique dans plusieurs pièces, avec un volume pour chacune.", run: pageRooms },
      { title: "Affichage", art: "affichage", sub: "À suivre, mode ambiance, paroles", help: "Ce que l'écran montre pendant l'écoute : les prochains titres, le mode ambiance et le décalage des paroles.", run: pageDisplay },
      { title: "Mode foyer", art: "fire", sub: "Feu " + (fireOn ? "allumé" : "éteint") + " · son " + FIRE_VOL_NAME[fireVol].toLowerCase(), help: "Le feu de foyer avec son crépitement, qui joue sur la télé sous la musique du WiiM.", run: pageFire },
      { title: "Visualiseur", art: "visual", sub: VIS_MODES[visMode], help: "Le visualiseur, un VU-mètre, un analyseur ou des crêtes, qui suivent la musique grâce au micro d'un téléphone posé près des enceintes.", run: pageVisual },
      { title: "Télécommande", art: "remote", sub: (MODELS[remoteModel] || MODELS.solar).name + " · touches à changer", help: "Le dessin montre ce que fait chaque touche dans l'app. Certaines touches peuvent faire autre chose, à ton choix.", run: pageRemote },
      { title: "Aide", art: "remote", sub: "Tutoriel, test de connexion, dépannage", help: "Revoir le tutoriel, vérifier que chaque service du serveur répond, et les solutions aux problèmes courants.", run: pageHelp },
      { title: "Système", art: "settings", sub: "Minuterie, historique, version " + VERSION, help: "La minuterie de sommeil, l'historique d'écoute, la version de l'app et sa réinitialisation.", run: pageSystem },
      { title: "Crédits", art: "settings", sub: "Conception, sources et questions", help: "Qui a fait l'app, d'où viennent les textes, les paroles et le feu, et où écrire pour une question.", run: pageCredits }
    ];
  }
  function pageCredits() {
    openPage({ id: "credits", read: function () {
      return { name: "Crédits", info: "WiiM TV " + VERSION, art: "settings", help: "Une question, un problème ou une idée ? Écris à wiimapp@balgio.ca.", rows: [
        { title: "Conception", val: "Mathieu Giosi", help: "WiiM TV est conçue et entretenue par Mathieu Giosi, à Sainte-Sophie, au Québec." },
        { title: "Questions et idées", val: "wiimapp@balgio.ca", help: "Écris à wiimapp@balgio.ca pour une question, un problème ou une idée. Chaque message est lu." },
        { title: "Serveur", val: "WiiM Now Playing", help: "Le serveur qui parle au WiiM est WiiM Now Playing de cvdlinden, sous licence GPL-3.0." },
        { title: "Textes sur les artistes", val: "Wikipédia, Wikidata", help: "Les biographies et les fiches viennent de Wikipédia et de Wikidata, sous licence CC BY-SA." },
        { title: "Crédits des albums", val: "MusicBrainz", help: "Les notes et les crédits des albums viennent de MusicBrainz, dont les données sont sous licence CC0." },
        { title: "Paroles", val: "LRCLIB", help: "Les paroles synchronisées viennent de LRCLIB, une base libre et ouverte." },
        { title: "Feu et crépitement", val: "Pexels", help: "La vidéo du feu et le son du crépitement viennent de Pexels, sous la licence Pexels." },
        { title: "Code", val: "socket.io, qrcode-generator", help: "Le client socket.io et qrcode-generator de Kazuhiko Arase, tous deux sous licence MIT." }
      ] };
    } }, 0);
  }
  function openSettings() {
    list = null;
    send("device-api", "getSubLPF");
    askGroup();
    openPage({ id: "settings", read: function () {
      return { name: "Réglages", info: deviceName, art: "settings", rows: settingsRows() };
    } }, 0);
  }

  function pageSound() {
    openPage({ id: "son", read: function () {
      return { name: "Son", info: deviceName, art: "son", help: "Chaque choix s'applique tout de suite au WiiM.", rows: [
        { title: "Volume", val: volume === null ? "?" : volume + " %", adjust: function (x) { setVolume(x); }, help: "Gauche et Droite changent le volume du WiiM. Les touches de volume de la télécommande font la même chose partout dans l'app." },
        { title: muted ? "Remettre le son" : "Couper le son", val: muted ? "Coupé" : "Actif", help: "Coupe la sortie du WiiM sans changer le volume. La touche sourdine de la télécommande fait la même chose.", run: function () { if (ready()) { toggleMute(); drawList(); } } },
        { title: "Source", val: "Choisir", help: "Change l'entrée que le WiiM joue : le réseau (Qobuz, Spotify, AirPlay et les autres), le HDMI de la télé, l'optique, l'entrée ligne, le phono ou le Bluetooth.", run: choices("Source", "Change ce que le WiiM joue", function () {
          return [api("Réseau (Wi-Fi / Ethernet)", "setPlayerCmd:switchmode:wifi"), api("HDMI ARC (télé)", "setPlayerCmd:switchmode:HDMI"), api("Optique", "setPlayerCmd:switchmode:optical"),
            api("Entrée ligne", "setPlayerCmd:switchmode:line-in"), api("Phono", "setPlayerCmd:switchmode:phono"), api("Bluetooth", "setPlayerCmd:switchmode:bluetooth")];
        }) },
        { title: "Égaliseur", val: eqList.length ? eqList.length + " réglages" : "Liste non reçue", help: "Les courbes d'égalisation enregistrées dans le WiiM. « Désactivé » rend le son sans aucune correction, ce que préfèrent la plupart des audiophiles.", run: function () {
          if (!eqList.length) { osd("Liste non reçue"); return; }
          choices("Égaliseur", "", function () {
            return [api("Désactivé", "EQOff", "Égaliseur désactivé")].concat(eqList.map(function (n) { return api(n, "EQLoad:" + n, "Égaliseur : " + n); }));
          })();
        } },
        { title: "Chemin du signal", val: "Voir", help: "Ce que le WiiM fait au son entre la source et la sortie : format, égaliseur, volume, caisson, et si le signal reste bit-perfect.", run: pageSignal },
        { title: "Caisson de basse", art: "caisson", val: sub ? sub.cross + " Hz · " + db(sub.level) : "Lecture...", help: "Fréquence de coupure, niveau, délai et phase du caisson branché au WiiM.", run: pageSub }
      ] };
    } }, 0);
  }

  function pageSub() {
    send("device-api", "getSubLPF");
    openPage({ id: "caisson", read: function () {
      if (!sub) { return { name: "Caisson de basse", info: "Lecture des réglages du WiiM...", art: "caisson", rows: [{ title: "Relire les réglages", run: function () { send("device-api", "getSubLPF"); } }] }; }
      return { name: "Caisson de basse", info: sub.plugged ? "Caisson détecté" : "Aucun caisson détecté", art: "caisson", rows: [
        { title: "Niveau", val: db(sub.level), adjust: function (x, r) { subStep("level", x, r); }, help: "Le volume du caisson par rapport aux enceintes. Monte-le si les basses manquent, baisse-le si elles couvrent les voix. De −15 à +15 dB." },
        { title: "Fréquence de coupure", val: sub.cross + " Hz", adjust: function (x, r) { subStep("cross", x, r); }, help: "Sous cette fréquence, le son va au caisson. Choisis une valeur un peu au-dessus de la limite basse de tes enceintes : 80 Hz convient à la plupart des enceintes de bibliothèque. Garde la touche pour aller plus vite." },
        { title: "Délai", val: delayWords(sub.sub_delay), adjust: function (x, r) { subStep("sub_delay", x, r); }, help: "Aligne le caisson sur les enceintes quand ils ne sont pas à la même distance. Vers la droite, le caisson joue plus tard. Vers la gauche, ce sont les enceintes qui attendent." },
        { title: "Phase", val: sub.phase + "°", adjust: function () { subToggle("phase", 0, 180); }, run: function () { subToggle("phase", 0, 180); }, help: "Inverse le caisson. Garde la position qui donne les basses les plus pleines à ta place d'écoute, souvent 0° quand le caisson est près des enceintes." },
        { title: "Basses aux enceintes", val: sub.main_filter ? "Retirées" : "Gardées", adjust: function () { subToggle("main_filter", 1, 0); }, run: function () { subToggle("main_filter", 1, 0); }, help: "« Retirées » laisse toutes les basses sous la coupure au caisson, ce qui soulage les enceintes. « Gardées » les fait jouer aussi par les enceintes, pour plus de corps avec de petits haut-parleurs." },
        { title: "Filtre du caisson", val: sub.sub_filter ? "Par le WiiM" : "Contourné", adjust: function () { subToggle("sub_filter", 1, 0); }, run: function () { subToggle("sub_filter", 1, 0); }, help: "Le WiiM coupe le haut du signal envoyé au caisson. Contourne ce filtre seulement si le caisson a son propre filtre, réglé à la main." },
        { title: "Revenir aux valeurs d'origine", help: "Remet les réglages lus la première fois que cette page a été ouverte sur cette télé.", run: subRestore },
        { title: "Relire les réglages", help: "Relit les valeurs dans le WiiM, par exemple après un changement fait dans l'app WiiM Home.", run: function () { send("device-api", "getSubLPF"); osd("Lecture du caisson"); } }
      ] };
    } }, 0);
  }

  function pageRooms() {
    askGroup();
    openPage({ id: "pieces", read: function () {
      var rows = [], inGroup = {};
      (group || []).forEach(function (x) { inGroup[x.ip] = true; });
      rows.push({ title: deviceName || "WiiM principal", val: players.length > 1 ? "Changer" : "Principal", help: "Le lecteur que cette télé contrôle. Les autres pièces suivent sa musique." + (players.length > 1 ? " OK pour contrôler un autre lecteur." : ""), run: function () {
        if (players.length < 2) { return; }
        choices("Lecteur contrôlé", "Le lecteur que cette télé contrôle", function () {
          return players.map(function (p) { return { title: p.friendlyName, sub: p.modelName, now: p.location === masterLoc, run: function () { controlPlayer(p); } }; });
        })();
      } });
      (group || []).forEach(function (x) {
        rows.push({ title: x.name, val: x.mute ? "Muet" : x.volume + " %", adjust: function (d) { slaveVolume(x, d); }, help: "Gauche et Droite règlent le volume de cette pièce seulement. OK pour couper son son ou la retirer du groupe.", run: function () {
          openPage({ id: "piece", read: function () {
            return { name: x.name, info: "Pièce du groupe", art: "pieces", rows: [
              { title: x.mute ? "Remettre le son de la pièce" : "Couper le son de la pièce", run: function () { x.mute = !x.mute; send("device-api", "multiroom:SlaveMute:" + x.ip + ":" + (x.mute ? 1 : 0)); closeList(); } },
              { title: "Retirer du groupe", help: "La pièce arrête de jouer la musique du groupe. Tu peux l'ajouter de nouveau ensuite.", run: function () { send("device-api", "multiroom:SlaveKickout:" + x.ip); group = group.filter(function (g) { return g !== x; }); closeList(); setTimeout(askGroup, 2000); } }
            ] };
          } }, 0);
        } });
      });
      players.forEach(function (p) {
        var m = /\/\/([0-9.]+)/.exec(p.location || ""), ip = m ? m[1] : "";
        if (p.location === masterLoc || inGroup[ip]) { return; }
        rows.push({ title: "Ajouter " + p.friendlyName, val: p.modelName.replace(/^WiiM /, ""), help: "Ce lecteur rejoint le groupe et joue la même musique, en synchro. L'opération prend quelques secondes.", run: function () { joinRoom(p); } });
      });
      if (group && group.length) { rows.push({ title: "Dissoudre le groupe", help: "Chaque pièce redevient indépendante. La musique continue seulement sur le lecteur principal.", run: function () { send("device-api", "multiroom:Ungroup"); group = []; drawList(); setTimeout(askGroup, 2000); } }); }
      rows.push({ title: "Chercher d'autres lecteurs", help: (players.length < 2 ? "Aucun autre lecteur WiiM n'a été trouvé sur le réseau pour l'instant. Le caisson WiiM Sub Pro ne compte pas comme une pièce : il se règle dans Son, Caisson de basse. " : "") + "La recherche prend environ cinq secondes.", run: function () {
        emitRaw("devices-refresh"); osd("Recherche des lecteurs");
        setTimeout(function () { emitRaw("devices-get"); askGroup(); }, 5000);
      } });
      return { name: "Pièces", info: group === null ? "Lecture du groupe..." : group.length ? (group.length + 1) + " pièces jouent ensemble" : "Aucun groupe en ce moment", art: "pieces", rows: rows };
    } }, 0);
  }

  function pageDisplay() {
    openPage({ id: "affichage", read: function () {
      return { name: "Affichage", info: "Ce que l'écran montre", art: "affichage", rows: [
        { title: "À suivre", val: nextOn ? "Affiché" : "Masqué", help: "Les trois prochains titres de la file, sous le titre en cours.", adjust: function () { nextOn = !nextOn; store("upNext", nextOn ? "1" : "0"); drawNext(); }, run: function () { nextOn = !nextOn; store("upNext", nextOn ? "1" : "0"); drawNext(); drawList(); } },
        { title: "Mode ambiance", val: ambientMin ? "Après " + ambientMin + " min" : "Désactivé", help: "Après un moment sans toucher à la télécommande, la pochette s'affiche en grand avec un fond flou. N'importe quelle touche ramène l'écran normal.", adjust: function (x) {
          var steps = [0, 2, 5, 10, 20], n = Math.max(0, Math.min(steps.length - 1, steps.indexOf(ambientMin) + x));
          ambientMin = steps[n]; store("ambientMin", String(ambientMin));
        } },
        { title: "Le mode ambiance montre", val: AMB_KINDS[ambKind], help: "La pochette en grand avec un fond flou, ou le visualiseur sur l'affichage choisi, le vinyle par exemple. N'importe quelle touche ramène l'écran normal.", adjust: function (x) { ambKind = cycle(AMB_KINDS, ambKind, x); store("ambKind", ambKind); } },
        { title: "Gradation la nuit", val: NIGHTS[night], help: "Le soir, tout l'écran baisse doucement de moitié, jusqu'à 7 h le matin. Pratique quand la télé reste allumée dans une pièce sombre.", adjust: function (x) { night = cycle(NIGHTS, night, x); store("night", night); nightCheck(); } },
        { title: "Fondu des couleurs", val: FADES[fadeMs], help: "Le temps que prennent les changements : une pochette qui laisse place à la suivante, le fond flou, et les couleurs du visualiseur. Aucun change tout d'un coup.", adjust: function (x) {
          var ks = Object.keys(FADES).map(Number).sort(function (a, b) { return a - b; }), n = Math.max(0, Math.min(ks.length - 1, ks.indexOf(fadeMs) + x));
          fadeMs = ks[n]; store("fadeMs", String(fadeMs));
        } },
        { title: "Fondu sur un titre choisi", val: fadePick ? "Activé" : "Désactivé", help: "Quand tu choisis ou sautes une chanson, la pochette et les couleurs changent d'un coup. Active ce réglage pour qu'elles passent aussi en fondu. À la fin naturelle d'une chanson, le fondu se fait toujours.", adjust: function () { fadePick = !fadePick; store("fadePick", fadePick ? "1" : "0"); }, run: function () { fadePick = !fadePick; store("fadePick", fadePick ? "1" : "0"); } },
        { title: "Décalage des paroles", val: offsetWords(), help: "Si les paroles arrivent trop tôt ou trop tard, décale-les par pas d'une demi-seconde. Droite : plus tôt. Gauche : plus tard. OK remet à zéro. Le choix est gardé sur le serveur.", adjust: function (x) { shiftLyrics(x * 500); }, run: function () { shiftLyrics(0); drawList(); } }
      ] };
    } }, 0);
  }

  function pageFire() {
    openPage({ id: "foyer", read: function () {
      return { name: "Mode foyer", info: fireOn ? "Le feu est allumé" : "Le feu est éteint", art: "fire", rows: [
        { title: fireOn ? "Éteindre le feu" : "Allumer le feu", help: "Le bouton du feu dans la barre du bas fait la même chose. En mode foyer, Haut et Bas règlent le crépitement, OK ramène la barre, Retour éteint le feu.", run: function () { closeList(); if (fireOn) { fire(false); } else { go("none"); fire(true); } } },
        { title: "Son du feu", val: FIRE_VOL_NAME[fireVol], help: "Le crépitement joue sur la télé, sous la musique du WiiM. Gauche et Droite changent son niveau.", adjust: function (x) {
          var lv = Math.max(0, Math.min(3, Number(fireVol) + x)); fireVol = String(lv); store("fireVol", fireVol); fireSound();
        } }
      ] };
    } }, 0);
  }

  function pageRemote() {
    openPage({ id: "telecommande", read: function () {
      var m = MODELS[remoteModel] || MODELS.solar, pad = remoteModel === "classic" ? "" : "Les chiffres et les couleurs sont dans le pavé 123 de la télécommande. ";
      var rows = [{ title: "Modèle", val: m.name, help: m.help + " OK pour changer de modèle.", run: function () {
        choices("Modèle", "Le modèle de télécommande", function () {
          return Object.keys(MODELS).map(function (k) { return { title: MODELS[k].name, sub: MODELS[k].sub, help: MODELS[k].help, art: "remote:" + k, now: remoteModel === k, run: function () { setModel(k); } }; });
        })();
      } }];
      Object.keys(keyMap).sort(function (a, b) { var o = [codeOf("ChannelUp"), codeOf("ChannelDown"), 403, 404, 405, 406], x = o.indexOf(Number(a)), y = o.indexOf(Number(b)); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y) || a - b; }).forEach(function (code) {
        rows.push({ title: keyName(code), val: ACTIONS[keyMap[code]], help: (/^40[3-6]$/.test(code) ? pad : "") + "OK pour choisir ce que fait cette touche dans l'app.", run: function () { actionPage(code); } });
      });
      rows.push({ title: "Apprendre une touche", val: learning ? "Appuie sur une touche..." : "", help: "OK, puis appuie sur la touche de ta télécommande à configurer, puis choisis son rôle. Les flèches, OK, Retour et le volume gardent leur rôle. Retour annule.", run: function () {
        learning = true; drawList(); osd("Appuie sur la touche à configurer");
      } });
      rows.push({ title: "Chiffres 1 à 9", val: "Préréglages", help: "Chaque chiffre lance le préréglage du WiiM qui porte ce numéro, comme dans l'app WiiM Home. " + pad });
      rows.push({ title: "Rétablir les touches d'origine", help: "Remet chaque touche à son rôle de départ : Chaîne + et − pour changer de titre, rouge pour le feu, vert pour les paroles, jaune pour la file, bleu pour la bibliothèque. Les touches apprises sont oubliées.", run: function () {
        keyMap = defaultMap(); saveKeys(); osd("Touches d'origine rétablies"); drawList();
      } });
      return { name: "Télécommande", info: m.name, art: "remote", rows: rows };
    } }, 0);
  }

  function pageSystem() {
    openPage({ id: "systeme", read: function () {
      return { name: "Système", info: "WiiM TV " + VERSION, art: "settings", rows: [
        { title: "Minuterie de sommeil", val: "Choisir", help: "Le WiiM s'éteint tout seul après le délai choisi.", run: choices("Minuterie", "Le WiiM s'éteint après le délai", function () {
          return [api("Annuler la minuterie", "setShutdown:-1", "Minuterie annulée")].concat([15, 30, 45, 60, 90].map(function (m) { return api(m + " minutes", "setShutdown:" + m * 60, "Arrêt dans " + m + " minutes"); }));
        }) },
        { title: "Historique d'écoute", sub: pastState || (past.length ? "Dernier : " + past[0].title : "Rien encore"), help: "Les derniers titres écoutés sur le WiiM, notés par le serveur. OK sur un titre pour le rejouer.", run: openHistory },
        { title: "Rafraîchir la bibliothèque", help: "Relit les albums, listes et préréglages, par exemple après un ajout dans l'app WiiM Home.", run: function () { loadedAt = 0; loadLibrary(); send("device-api", "getPresetInfo"); osd("Rafraîchissement"); } },
        { title: "Mises à jour", val: upd.latest && newerThan(upd.latest, VERSION) && (store("upd.active") || "") !== upd.latest ? "Version " + upd.latest + " disponible" : VERSION, help: "Chercher et installer une nouvelle version de l'app, choisir le mode, ou revenir à une version précédente.", run: pageUpdates },
        { title: "Statistiques anonymes", val: statsOn() ? "Actives" : "Coupées", help: "Une fois par jour, l'app envoie un identifiant tiré au hasard, sa version et sa langue, pour compter combien de télés utilisent WiiM TV. Aucune adresse, aucun nom, rien de ce que tu écoutes. Couper ce réglage arrête l'envoi.", adjust: function () { store("stats", statsOn() ? "0" : "1"); }, run: function () { store("stats", statsOn() ? "0" : "1"); drawList(); } },
        { title: "Adresse du serveur", val: HOST || "Aucune", help: "L'adresse IP de l'ordinateur où tourne le serveur WiiM TV avec Docker. OK pour la changer ou chercher le serveur de nouveau. L'app redémarre après le changement.", run: function () { setupOpen("manual"); } },
        { title: "Infos de diagnostic", val: debugOn ? "Affichées" : "Masquées", help: "Montre la version, la taille de l'écran et de la pochette en haut à droite quand la barre est ouverte, et les messages d'erreur du mode foyer. Utile pour un dépannage, masqué sinon.", adjust: function () { debugOn = !debugOn; store("debug", debugOn ? "1" : "0"); debugApply(); }, run: function () { debugOn = !debugOn; store("debug", debugOn ? "1" : "0"); debugApply(); drawList(); } },
        { title: "À propos", val: VERSION, help: "WiiM TV " + VERSION + ", pour les télés Samsung. Lecteur : " + (deviceName || "inconnu") + (masterIp() ? " (" + masterIp() + ")" : "") + ". Serveur : " + (HOST || "aucun") + ", port 8098." },
        { title: "Langue", val: (LANGS.filter(function (l) { return l.code === lang; })[0] || {}).name || lang, help: "Langue de l'app. « Automatique » suit la langue de la télé.", run: function () {
          openPage({ id: "langue", read: function () {
            var tvName = (LANGS.filter(function (l) { return l.code === tvLang; })[0] || { name: tvLang }).name;
            return { name: "Langue", info: "Langue de l'app. « Automatique » suit la langue de la télé.", art: "affichage",
              rows: [{ title: "Automatique (" + tvName + ")", now: langPick === "auto", run: function () { pickLang("auto"); } }].concat(LANGS.map(function (l) {
                var c = coverage(l.code);
                return { title: l.name, now: langPick === l.code, sub: c === 0 ? "Traduction à venir, l'anglais la remplace pour l'instant" : c < 100 ? "Traduction partielle : " + c + " %" : "", run: function () { pickLang(l.code); } };
              })) };
          } }, 0);
        } },
        { title: "Réinitialiser l'application", art: "reset", help: "Efface tous les réglages de l'app sur cette télé. Une confirmation sera demandée.", run: function () {
          openPage({ id: "reset", read: function () {
            return { name: "Réinitialiser l'application", info: "Cette action ne peut pas être annulée", art: "reset",
              help: "Tous les réglages de l'app sur cette télé seront effacés : les touches de la télécommande, le son du feu, le mode ambiance, l'affichage des titres à suivre et les valeurs d'origine du caisson. Les réglages du WiiM lui-même ne changent pas. L'app redémarre ensuite.",
              rows: [{ title: "Annuler", run: closeList }, { title: "Oui, tout effacer et redémarrer", run: resetApp }] };
          } }, 0);
        } }
      ] };
    } }, 0);
  }

  function closeList() {
    var p = list && list.parent, at = list ? list.parentAt : 0;
    if (p) { list = p; listAt = at; go("list"); } else { go("controls"); }
  }

  // ---- navigation: arrows move, OK chooses ----
  var HIDE_MS = 20000;
  var buttons = [].slice.call(document.querySelectorAll("#controls .btn"));
  var zone = "none", button = 2, hideTimer = null; // none, seek, controls, library, list

  function drawFocus() {
    var bar = zone === "controls" || zone === "seek";
    $("controls").classList.toggle("on", bar);
    $("fire").classList.toggle("barup", fireOn && bar);
    $("visual").classList.toggle("barup", visOn && bar);
    $("library").classList.toggle("on", zone === "library");
    $("list").classList.toggle("on", zone === "list");
    $("fiche").classList.toggle("on", zone === "fiche");
    if (zone === "fiche") { drawFiche(); }
    $("track").classList.toggle("focus", zone === "seek");
    if ($("stage").classList.contains("idle") !== (zone === "none")) {
      $("stage").classList.toggle("idle", zone === "none");
      if ($("stage").classList.contains("lyr")) { fitLyrics(); }
    }
    showBuild();
    buttons.forEach(function (b, i) { b.classList.toggle("focus", zone === "controls" && i === button); });
    if (zone === "library") {
      // only what changed is touched, and rows and strips slide with transforms: no layout while they move
      shelfEls.forEach(function (s, n) {
        var at = Math.min(shelves[n].items.length - 1, places[shelves[n].id] || 0), lit = n === shelf ? at : -1;
        if (s.sel !== (n === shelf)) { s.sel = n === shelf; s.box.classList.toggle("sel", s.sel); }
        if (s.lit !== lit) {
          if (s.lit >= 0 && s.cards[s.lit]) { s.cards[s.lit].classList.remove("focus"); }
          if (lit >= 0 && s.cards[lit]) { s.cards[lit].classList.add("focus"); }
          s.lit = lit;
        }
        // 6 cards of 284 px fit
        var x = -Math.max(0, Math.min(at - 2, s.cards.length - 6)) * 284;
        if (s.x !== x) { s.x = x; s.strip.style.transform = "translate3d(" + x + "px,0,0)"; }
      });
      var y = -Math.max(0, Math.min(shelf, shelves.length - 2)) * 410;
      if (shelvesY !== y) { shelvesY = y; $("shelves").style.transform = "translate3d(0," + y + "px,0)"; }
      drawCovers();
    }
    if (zone === "list") { drawList(); }
  }

  function go(to) {
    zone = to;
    if (to === "none" || to === "controls" || to === "seek") { backPage = null; }
    if (to === "library" && !shelves.length) { zone = "controls"; osd("Rien reçu du WiiM pour l'instant"); loadLibrary(); }
    if (to !== "list") { list = null; }
    drawFocus();
    // over a page, only the blurred colours of the cover stay behind it
    $("stage").classList.toggle("paged", zone === "list" || zone === "library" || zone === "fiche");
    $("fire").classList.toggle("paged", zone === "list" || zone === "library" || zone === "fiche");
    // the TV ignored the class rules here: hide the whole fire layer directly while a page is open
    var underPage = zone === "list" || zone === "library" || zone === "fiche";
    $("fire").style.visibility = underPage ? "hidden" : "";
    $("fireVid").style.visibility = underPage ? "hidden" : "";
    clearTimeout(hideTimer);
    // pages stay open, only the bar hides by itself
    if (zone === "controls" || zone === "seek") { hideTimer = setTimeout(function () { zone = "none"; drawFocus(); }, HIDE_MS); }
  }

  function library() {
    loadHistory();
    if (Date.now() - loadedAt > 30000) { loadLibrary(); }
    shelf = 0;
    go("library");
  }

  function arrow(x, y, rep) {
    if (zone === "none") { if (!rep) { go("controls"); } return; }
    if (zone === "controls") {
      if (y < 0) { go("seek"); return; }
      if (y > 0) { openTracks(); return; }
      button = Math.max(0, Math.min(buttons.length - 1, button + x));
      go("controls");
      return;
    }
    if (zone === "seek") {
      if (y > 0) { go("controls"); return; }
      if (y < 0) { go("none"); return; }
      seekBy(x * 10);
      go("seek");
      return;
    }
    if (zone === "library") {
      if (y) {
        if (y < 0 && shelf === 0) { if (!rep) { go("controls"); } return; }
        shelf = Math.max(0, Math.min(shelves.length - 1, shelf + y));
      } else { places[shelves[shelf].id] = place() + x; places[shelves[shelf].id] = place(); }
      go("library");
      return;
    }
    if (zone === "fiche") {
      if (y) { ficheY += y * 160; ficheScroll(); } else if (x < 0 && !rep) { go("controls"); }
      return;
    }
    if (zone === "list") {
      if (y) {
        if (y < 0 && listAt <= 0) { if (!rep && list && !list.parent) { closeList(); } return; }
        listAt = Math.max(0, Math.min(list.rows.length - 1, listAt + y));
        drawList();
      } else if (list.rows[listAt] && list.rows[listAt].adjust) {
        list.rows[listAt].adjust(x, rep);
        drawList();
      } else if (x > 0 && !rep) {
        var r = list.rows[listAt];
        if (r && r.more) { r.more(); }
      } else if (x < 0 && !rep) { closeList(); }
    }
  }

  function choose(repeat) {
    if (zone === "none") { if (!repeat) { button = 2; go("controls"); } return; }
    if (zone === "seek") { if (!repeat) { playPause(); go("seek"); } return; }
    if (zone === "fiche") { return; }
    if (zone === "library" || zone === "list") {
      if (repeat || Date.now() - lastActionAt < 700) { return; }
      var item = zone === "library" ? shelves[shelf] && shelves[shelf].items[place()] : list && list.rows && list.rows[listAt];
      if (!item) { return; }
      lastActionAt = Date.now();
      item.run();
      return;
    }
    go("controls");
    var what = buttons[button].getAttribute("data-do");
    if (what === "volUp") { setVolume(1); return; }
    if (what === "volDown") { setVolume(-1); return; }
    if (repeat) { return; }
    doAction(what);
  }

  // one place for every action: the bar's buttons and the remote's remapped keys
  function doAction(what) {
    if (what === "prev") { skip("Previous"); }
    if (what === "next") { skip("Next"); }
    if (what === "play") { playPause(); }
    if (what === "shuffle") { setLoop(!shuffled(), repeating()); }
    if (what === "repeat") { setLoop(shuffled(), { "": "all", all: "one", one: "" }[repeating()]); }
    if (what === "lyrics") { toggleLyrics(); }
    if (what === "tracks") { openTracks(); }
    if (what === "fiche") { go("controls"); openFiche(); }
    if (what === "fire") { if (fireOn) { fire(false); } else { go("none"); fire(true); } }
    if (what === "library") { library(); }
    if (what === "settings") { openSettings(); }
    if (what === "mute") { toggleMute(); }
    if (what === "ambient") { go("none"); ambient(true); }
    if (what === "visual") { if (visOn) { visual(false); } else { go("none"); visual(true); } }
  }

  // Back on the playing screen opens what is playing (its album or playlist, the library for a radio);
  // Back on that page closes it; three Back in a row leave the app (Home also leaves)
  var backPage = null, backStreak = 0, backLast = 0;
  function quit() { try { tizen.application.getCurrentApplication().exit(); } catch (e) { sent.push("exit"); } }
  function back() {
    var t = Date.now();
    backStreak = t - backLast < 1500 ? backStreak + 1 : 1;
    backLast = t;
    if (backStreak >= 3) { quit(); return; }
    if (backPage && ((zone === "list" && list === backPage) || (zone === "library" && backPage === "library"))) {
      go("none");
      if (backStreak === 2) { osd("Appuie encore sur Retour pour quitter"); }
      return;
    }
    if (zone === "list") { closeList(); return; }
    if (zone === "library" || zone === "seek" || zone === "fiche") { go("controls"); return; }
    if (zone === "controls") { go("none"); return; }
    if (zone === "none" && (lists.queue.length || shelves.length)) {
      if (lists.queue.length) { openTracks(); backPage = zone === "list" ? list : null; } else { library(); backPage = zone === "library" ? "library" : null; }
      return;
    }
    var now = Date.now();
    if (now - backAt < 2500) {
      quit();
      return;
    }
    backAt = now;
    osd("Appuie encore sur Retour pour quitter");
  }


  // ---- first start: find the WiiM TV server on the network, or type its address with the remote ----
  var setupOn = false, setupStep = "", setupAt = 0, setupFound = [], setupScanning = false, setupScanId = 0, setupAddr = "", setupNote = "", setupPrefixes = [];
  var PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"];
  function hit(url, method, ms, done) {
    var x = new XMLHttpRequest(), over = false;
    function end(status, text) { if (over) { return; } over = true; try { x.abort(); } catch (e) { /* done */ } done(status, text || ""); }
    try {
      x.open(method, url);
      x.timeout = ms;
      x.onload = function () { end(x.status || 0, x.responseText); };
      x.onerror = x.ontimeout = function () { end(0); };
      x.send();
    } catch (e) { end(0); }
    setTimeout(function () { end(0); }, ms + 400);
  }
  // any HTTP answer counts, even one the browser may not read (no CORS header): only a dead port fails
  function reach(url, ms, done) {
    var over = false, ctl = window.AbortController ? new AbortController() : null;
    function end(ok) { if (!over) { over = true; done(ok); } }
    setTimeout(function () { if (ctl) { ctl.abort(); } end(false); }, ms);
    try { fetch(url, { mode: "no-cors", cache: "no-store", signal: ctl ? ctl.signal : undefined }).then(function () { end(true); }, function () { end(false); }); } catch (e) { end(false); }
  }
  // a WiiM TV server answers the socket.io handshake on 8098
  function probe(host, ms, done) {
    hit("http://" + host + ":8098/socket.io/?EIO=4&transport=polling&t=" + Date.now(), "GET", ms, function (st, text) { done(st === 200 && text.indexOf('"sid"') !== -1); });
  }
  // the TV's own network, when the browser tells it; the usual home networks after it
  function localPrefix(done) {
    var said = false, pc;
    function give(p) { if (said) { return; } said = true; try { pc.close(); } catch (e) { /* closed */ } done(p); }
    try {
      pc = new RTCPeerConnection({ iceServers: [] });
      pc.createDataChannel("x");
      pc.onicecandidate = function (ev) {
        var m = ev && ev.candidate && /(\d+\.\d+\.\d+)\.\d+ \d+ typ host/.exec(ev.candidate.candidate);
        if (m && /^(10|172|192)\./.test(m[1])) { give(m[1]); }
      };
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).catch(function () { give(""); });
    } catch (e) { give(""); return; }
    setTimeout(function () { give(""); }, 1500);
  }
  function setupScan() {
    var id = ++setupScanId;
    setupFound = []; setupScanning = true; setupNote = "Recherche du serveur..."; setupAt = 0; drawSetup();
    localPrefix(function (mine) {
      setupPrefixes = [mine, "192.168.0", "192.168.1", "192.168.2", "192.168.68", "192.168.86", "192.168.50", "192.168.100", "10.0.0", "10.0.1", "10.1.1", "172.16.0"].filter(function (p, i, a) { return p && a.indexOf(p) === i; });
      var n = 0;
      (function net() {
        if (id !== setupScanId || !setupOn) { return; }
        if (setupFound.length || n >= setupPrefixes.length) {
          setupScanning = false;
          setupNote = setupFound.length ? (setupFound.length > 1 ? "Plusieurs serveurs trouvés. Choisis le tien." : "Serveur trouvé.") : "Aucun serveur trouvé sur les réseaux habituels. Entre son adresse à la main.";
          drawSetup(); return;
        }
        var pre = setupPrefixes[n++], next = 1, live = 0;
        setupNote = "Recherche sur " + pre + ".x (" + n + " sur " + setupPrefixes.length + ")";
        drawSetup();
        (function more() {
          if (id !== setupScanId) { return; }
          while (live < 48 && next <= 254) {
            live++;
            (function (h) { probe(h, 1500, function (ok) { live--; if (id !== setupScanId) { return; } if (ok && setupFound.indexOf(h) === -1) { setupFound.push(h); drawSetup(); } if (next > 254 && !live) { net(); } else { more(); } }); })(pre + "." + next++);
          }
        })();
      })();
    });
  }
  function setupOpen(step) {
    setupOn = true;
    $("setup").classList.add("on");
    setupGo(step);
  }
  function setupClose() {
    setupOn = false; setupScanId++;
    $("setup").classList.remove("on");
  }
  function setupGo(step) {
    setupStep = step; setupAt = 0; setupNote = "";
    if (step === "search") { setupScan(); return; }
    if (step === "manual") { setupScanId++; setupAddr = setupAddr || HOST || ((setupPrefixes[0] || "192.168.1") + "."); }
    drawSetup();
  }
  function setupTry(host) {
    setupScanId++;
    setupStep = "test"; setupAddr = host; setupNote = "Connexion à " + host + "..."; setupAt = 0; drawSetup();
    probe(host, 4000, function (ok) {
      if (!setupOn || setupStep !== "test") { return; }
      if (ok) {
        store("server", host);
        setupNote = "Connecté. L'app redémarre...";
        drawSetup();
        setTimeout(function () { location.reload(); }, 900);
        return;
      }
      setupNote = "Aucun serveur WiiM TV ne répond à " + host + ". Vérifie qu'il tourne et que la télé est sur le même réseau.";
      drawSetup();
    });
  }
  // what each step shows, and the choices OK can take
  function setupView() {
    var back = HOST ? [{ t: "Annuler", run: setupClose }] : [];
    if (setupStep === "welcome") {
      return { title: "Bienvenue dans WiiM TV", text: "L'app a besoin du serveur WiiM TV, installé avec Docker sur un appareil de ton réseau qui reste allumé, comme un NAS ou un Raspberry Pi.\n\nUne fois par jour, l'app envoie un compte anonyme pour savoir combien de télés l'utilisent. Réglages > Système permet de le couper.",
        opts: [{ t: "Chercher le serveur", run: function () { setupGo("search"); } }, { t: "Entrer l'adresse", run: function () { setupGo("manual"); } }].concat(back) };
    }
    if (setupStep === "search") {
      return { title: "Recherche du serveur", text: setupNote, busy: setupScanning, qr: !setupScanning && !setupFound.length,
        opts: setupFound.map(function (h) { return { t: "Serveur à " + h, run: function () { setupTry(h); } }; })
          .concat(setupScanning ? [] : [{ t: "Chercher de nouveau", run: setupScan }])
          .concat([{ t: "Entrer l'adresse", run: function () { setupGo("manual"); } }]).concat(back) };
    }
    if (setupStep === "test") {
      var failed = setupNote.indexOf("Aucun") === 0;
      return { title: "Connexion", text: setupNote, busy: !failed,
        opts: failed ? [{ t: "Réessayer", run: function () { setupTry(setupAddr); } }, { t: "Modifier l'adresse", run: function () { setupGo("manual"); } }, { t: "Chercher le serveur", run: function () { setupGo("search"); } }] : [] };
    }
    return { title: "Adresse du serveur", text: "Entre l'adresse IP de l'appareil où tourne le serveur, par exemple 192.168.1.50. Elle se trouve dans la liste des appareils de ton routeur.\n\nLes touches chiffrées de la télécommande fonctionnent aussi.", pad: true,
      opts: [{ t: "Se connecter", run: function () { if (/^\d{1,3}(\.\d{1,3}){3}$/.test(setupAddr)) { setupTry(setupAddr); } else { setupNote = "Cette adresse n'est pas complète."; drawSetup(); } } }].concat(back) };
  }
  function drawSetup() {
    if (!setupOn) { return; }
    var v = setupView(), box = $("suRight"), n = 0;
    $("suTitle").textContent = tr(v.title);
    $("suText").textContent = tr(v.pad ? v.text : v.text || "");
    $("suText").classList.toggle("busy", !!v.busy);
    setupQr(!!v.qr);
    box.textContent = "";
    var count = (v.pad ? PAD.length : 0) + v.opts.length;
    setupAt = Math.max(0, Math.min(count - 1, setupAt));
    if (v.pad) {
      var field = make("div", "", setupAddr);
      field.id = "suField";
      box.appendChild(field);
      if (setupNote) { var w = make("div", "", tr(setupNote)); w.id = "suWarn"; box.appendChild(w); }
      var grid = make("div");
      grid.id = "suPad";
      PAD.forEach(function (k) { grid.appendChild(make("div", "suKey" + (n++ === setupAt ? " focus" : ""), k)); });
      box.appendChild(grid);
    }
    v.opts.forEach(function (o) { box.appendChild(make("div", "suOpt" + (n++ === setupAt ? " focus" : ""), tr(o.t))); });
    setupCur = v;
  }
  var setupCur = null, setupQrFor = "";
  // no server found: a QR code opens the server install guide on a phone, in French or in English
  var GUIDE_URL = "https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/blob/main/docs/";
  function setupQr(on) {
    $("suQr").classList.toggle("on", on);
    if (!on || typeof qrcode !== "function") { return; }
    var url = GUIDE_URL + (lang === "fr" ? "fr/" : "") + "docker.md";
    if (setupQrFor !== url) {
      try { document.querySelector("#suQr img").src = qrSvg(url); setupQrFor = url; } catch (e) { $("suQr").classList.remove("on"); return; }
    }
    $("suQrText").textContent = tr("Pas encore de serveur ? Vise ce code avec ton téléphone pour ouvrir le guide qui l'installe en quelques minutes.");
  }
  function setupKey(code) {
    var v = setupCur || setupView(), pad = v.pad ? PAD.length : 0, count = pad + v.opts.length;
    if (code === KEY.BACK) {
      if (setupStep === "welcome") { if (HOST) { setupClose(); } return; }
      if (setupStep === "manual" && HOST) { setupClose(); return; }
      setupGo("welcome"); return;
    }
    if (v.pad && code >= 48 && code <= 57) { setupType(String(code - 48)); return; }
    if (v.pad && (code === 8 || code === 46)) { setupType("⌫"); return; }
    if (code === KEY.UP || code === KEY.DOWN || code === KEY.LEFT || code === KEY.RIGHT) {
      if (setupAt < pad) {
        var r = Math.floor(setupAt / 3), c = setupAt % 3;
        if (code === KEY.LEFT) { c = Math.max(0, c - 1); } else if (code === KEY.RIGHT) { c = Math.min(2, c + 1); } else if (code === KEY.UP) { r = Math.max(0, r - 1); } else { r++; }
        setupAt = r > 3 ? pad : r * 3 + c;
      } else if (code === KEY.UP) { setupAt = setupAt === pad && pad ? pad - 2 : setupAt - 1; } else if (code === KEY.DOWN) { setupAt = Math.min(count - 1, setupAt + 1); }
      drawSetup(); return;
    }
    if (code === KEY.OK) {
      if (setupAt < pad) { setupType(PAD[setupAt]); return; }
      var o = v.opts[setupAt - pad];
      if (o) { o.run(); }
    }
  }
  function setupType(k) {
    setupNote = "";
    if (k === "⌫") { setupAddr = setupAddr.slice(0, -1); } else if (setupAddr.length < 15) { setupAddr += k; }
    drawSetup();
  }

  // ---- the tutorial: shown once after the first connection, and from Settings > Help ----
  var tutoOn = false, tutoAt = 0;
  var TUTO = [
    ["Bienvenue dans WiiM TV", "L'app montre ce que joue ton WiiM : la pochette, le titre, l'artiste et la qualité du signal. Tout se fait avec la télécommande de la télé."],
    ["La barre de commandes", "OK ou une flèche ouvre la barre du bas. Gauche et Droite choisissent un bouton, OK l'active, et Retour referme la barre."],
    ["Dans le titre et la file", "Depuis la barre, Haut choisit la ligne du temps : Gauche et Droite reculent ou avancent de 10 secondes, et Bas ouvre la file d'attente. Sur l'écran principal, Retour ouvre l'album ou la playlist en cours, et un autre Retour referme cette page. Pour quitter, appuie trois fois de suite sur Retour ou sur le bouton Home."],
    ["Bibliothèque et volume", "Le bouton Bibliothèque montre tes albums et playlists récents, tes favoris et tes préréglages. Les touches de volume de la télécommande règlent le WiiM, pas la télé."],
    ["Visualiseur et mode foyer", "Le visualiseur suit la musique grâce au micro d'un téléphone posé près des enceintes. Le mode foyer allume un feu de foyer derrière ce qui joue."],
    ["Besoin d'aide ?", "Réglages > Aide rassemble ce tutoriel, un test de connexion et les solutions aux problèmes courants."]
  ];
  function tutoOpen() { tutoOn = true; tutoAt = 0; $("tuto").classList.add("on"); drawTuto(); }
  function tutoClose() { tutoOn = false; store("tutoDone", "1"); $("tuto").classList.remove("on"); }
  function drawTuto() {
    var t = TUTO[tutoAt], last = tutoAt === TUTO.length - 1;
    $("tutoStep").textContent = (tutoAt + 1) + " / " + TUTO.length;
    $("tutoTitle").textContent = tr(t[0]);
    $("tutoText").textContent = tr(t[1]);
    $("tutoHint").textContent = tr(last ? "OK : commencer · Gauche : précédent" : tutoAt ? "Droite : suivant · Gauche : précédent · Retour : passer" : "Droite ou OK : suivant · Retour : passer");
    $("tutoDots").textContent = "";
    TUTO.forEach(function (x, i) { $("tutoDots").appendChild(make("i", i === tutoAt ? "on" : "")); });
  }
  function tutoKey(code) {
    if (newsOn) { if (code === KEY.OK || code === KEY.BACK) { newsOn = false; tutoOn = false; $("tuto").classList.remove("on"); } return; }
    if (code === KEY.BACK) { tutoClose(); return; }
    if (code === KEY.LEFT) { tutoAt = Math.max(0, tutoAt - 1); drawTuto(); return; }
    if (code === KEY.RIGHT || code === KEY.OK) { if (tutoAt === TUTO.length - 1) { tutoClose(); } else { tutoAt++; drawTuto(); } }
  }

  // ---- Settings > Help ----
  function pageHelp() {
    openPage({ id: "aide", read: function () {
      return { name: "Aide", info: "WiiM TV " + VERSION, art: "remote", help: "Une question, un problème ou une idée ? Écris à wiimapp@balgio.ca.", rows: [
        { title: "Revoir le tutoriel", help: "Les six écrans du premier démarrage : la barre, la ligne du temps, la bibliothèque, le visualiseur et le mode foyer.", run: tutoOpen },
        { title: "Tester la connexion", help: "Vérifie que chaque service du serveur répond à la télé.", run: pageCheck },
        { title: "Dépannage", help: "Les problèmes les plus courants et leur solution.", run: pageTrouble },
        { title: "Touches de la télécommande", help: "Ce que fait chaque touche dans l'app, et comment les changer.", run: pageRemote },
        { title: "Adresse du serveur", val: HOST || "Aucune", help: "L'adresse IP de l'appareil où tourne le serveur WiiM TV. OK pour la changer. L'app redémarre après le changement.", run: function () { setupOpen("manual"); } }
      ] };
    } }, 0);
  }
  var checks = {};
  function runChecks() {
    var base = "http://" + HOST;
    checks = { server: "...", history: "...", fire: "...", visual: "..." };
    var put = function (k, v) { checks[k] = v; drawList(); };
    probe(HOST, 4000, function (ok) { put("server", ok ? "Répond" : "Ne répond pas"); });
    reach(base + ":8099/history", 4000, function (ok) { put("history", ok ? "Répond" : "Ne répond pas"); });
    reach(base + ":8101/", 4000, function (ok) { put("visual", ok ? "Répond" : "Ne répond pas"); });
    (function file(i) {
      if (i >= FIRE_FILES.length) { put("fire", checks.fireUp ? "Vidéo manquante" : "Ne répond pas"); return; }
      hit(FIRE_BASE + "/" + FIRE_FILES[i], "HEAD", 4000, function (st) { if (st === 200 || st === 206) { put("fire", "Vidéo présente"); } else { checks.fireUp = checks.fireUp || st > 0; file(i + 1); } });
    })(0);
    drawList();
  }
  function pageCheck() {
    runChecks();
    openPage({ id: "test", read: function () {
      return { name: "Test de connexion", info: HOST, art: "settings", help: "OK relance le test.", rows: [
        { title: "Serveur WiiM TV", sub: "Port 8098", val: checks.server, help: "Le service principal : il trouve le WiiM et transmet ses commandes. S'il ne répond pas, vérifie qu'il tourne avec « docker compose ps » sur le serveur.", run: runChecks },
        { title: "WiiM", sub: "Choisi sur le serveur", val: deviceName || "Aucun", help: "Le WiiM que le serveur suit. Pour en choisir un autre, ouvre l'adresse du serveur au port 8098 sur un ordinateur, ou passe par Réglages > Pièces.", run: runChecks },
        { title: "Historique", sub: "Port 8099", val: checks.history, help: "Garde la liste des titres écoutés. Vérifie WIIM_HOST dans le fichier .env du serveur s'il ne répond pas.", run: runChecks },
        { title: "Mode foyer", sub: "Port 8097", val: checks.fire, help: "Diffuse la vidéo du feu. Si la vidéo manque, place fire.mp4 dans le dossier fire/media du serveur, ou relance setup.sh pour la télécharger.", run: runChecks },
        { title: "Visualiseur", sub: "Ports 8101 et 8102", val: checks.visual, help: "Reçoit les niveaux de la musique envoyés par le téléphone. Sur le téléphone, ouvre l'adresse du serveur en https au port 8102.", run: runChecks }
      ] };
    } }, 0);
  }
  function pageTrouble() {
    openPage({ id: "depannage", read: function () {
      return { name: "Dépannage", info: "", art: "settings", help: "Choisis un problème pour voir sa solution.", rows: [
        { title: "L'app reste sur « Connexion au serveur »", help: "Le serveur ne répond pas. Vérifie qu'il tourne avec « docker compose ps », et que la télé et le serveur sont sur le même réseau. OK sur cet écran permet de changer l'adresse." },
        { title: "Aucun WiiM n'apparaît", help: "Ouvre l'adresse du serveur au port 8098 sur un ordinateur pour choisir ton WiiM. Un réseau Wi-Fi invité ou des VLAN séparés bloquent la recherche du WiiM." },
        { title: "La bibliothèque est vide", help: "Elle se remplit avec ce que le WiiM a joué récemment. Lance un album depuis l'app WiiM Home, puis rouvre la bibliothèque." },
        { title: "Le visualiseur ne bouge pas", help: "Sur un téléphone posé près des enceintes, ouvre l'adresse du serveur en https au port 8102, accepte l'avertissement du certificat, puis autorise le micro." },
        { title: "Le feu ne s'affiche pas", help: "La vidéo fire.mp4 manque dans le dossier fire/media du serveur. Relance setup.sh pour la télécharger, ou suis la section 9 du guide Docker." },
        { title: "L'historique reste vide", help: "Un titre y entre après 30 secondes d'écoute. Vérifie aussi que WIIM_HOST, dans le fichier .env du serveur, est bien l'adresse de ton WiiM." },
        { title: "Une touche ne fait pas ce qui est prévu", help: "Réglages > Télécommande montre ce que fait chaque touche et permet de les changer une à une." },
        { title: "Le serveur a changé d'adresse", help: "Réglages > Système > Adresse du serveur permet d'en entrer une nouvelle. Une réservation DHCP dans le routeur évite que l'adresse change." }
      ] };
    } }, 0);
  }

  // the phone page's QR code, drawn for this network's server address
  var visQrFor = "";
  // a QR code as an SVG data URL, light on dark like the rest of the app
  function qrSvg(text) {
    var q = qrcode(0, "M"); q.addData(text); q.make();
    var n = q.getModuleCount(), d = "";
    for (var y = 0; y < n; y++) { for (var x = 0; x < n; x++) { if (q.isDark(y, x)) { d += "M" + x + " " + y + "h1v1h-1z"; } } }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ' + (n + 4) + " " + (n + 4) + '" shape-rendering="crispEdges"><rect x="-2" y="-2" width="' + (n + 4) + '" height="' + (n + 4) + '" fill="#f6f1ea"/><path fill="#14110e" d="' + d + '"/></svg>';
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  function visQr() {
    if (visQrFor === VIS_PAGE || typeof qrcode !== "function") { return; }
    try {
      document.querySelector("#visHelp img").src = qrSvg("http://" + VIS_PAGE);
      visQrFor = VIS_PAGE;
    } catch (e) { /* the address stays written under the code */ }
  }
  // ---- updates: the app checks once a day, downloads a newer version into the TV and can go back ----
  // the same daily check counts the TV anonymously (random id, version, language) unless turned off
  var UPDATE_URL = store("updUrl") || "https://wiim-tv-updates.mgexpertisemarketing.workers.dev";
  var BUNDLED = window.WTV_BUNDLED || VERSION, RUNNING_STORED = !!window.WTV_STORED;
  var NOTES = { "1.59.3": { fr: "Au premier démarrage, si l'app ne trouve aucun serveur, un code QR ouvre le guide d'installation sur ton téléphone.\nLa bulle de la file d'attente est maintenant traduite.", en: "On first start, when the app finds no server, a QR code opens the install guide on your phone.\nThe queue button's tooltip is now translated." }, "1.59.2": { fr: "Nouvelle page Crédits dans les réglages, avec l'adresse wiimapp@balgio.ca pour tes questions et tes idées.\nLe premier démarrage et l'aide sont plus simples à lire.", en: "A new Credits page in Settings, with wiimapp@balgio.ca for your questions and ideas.\nThe first start and the help are simpler to read." }, "1.59.1": { fr: "Mises à jour depuis l'app, avec retour à la version précédente.\nStatistiques anonymes, que tu peux couper dans Réglages > Système.\nRetour sur l'écran principal ouvre l'album ou la playlist en cours. Trois Retour de suite quittent l'app.", en: "Updates from the app, with a way back to the previous version.\nAnonymous statistics, which you can turn off in Settings > System.\nBack on the playing screen opens the album or playlist being played. Three Back presses in a row leave the app." } };
  var upd = { state: "", latest: "", sha: "", bundle: "", busy: false };
  function installId() {
    var id = store("wtv.id");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id || "")) {
      var b = [];
      for (var i = 0; i < 16; i++) { b.push(Math.floor(Math.random() * 256)); }
      try { var c = new Uint8Array(16); window.crypto.getRandomValues(c); b = [].slice.call(c); } catch (e) { /* Math.random kept */ }
      b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
      var h = b.map(function (x) { return (x < 16 ? "0" : "") + x.toString(16); }).join("");
      id = h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
      store("wtv.id", id);
    }
    return id;
  }
  function statsOn() { return store("stats") !== "0"; }
  function newerThan(a, b) { a = String(a).split("."); b = String(b).split("."); for (var i = 0; i < 3; i++) { var d = (Number(a[i]) || 0) - (Number(b[i]) || 0); if (d) { return d > 0; } } return false; }
  function updMode() { return store("updMode") || "ask"; }
  var UPD_MODES = { ask: "Me demander", auto: "Automatique", off: "Jamais" };
  // SHA-256 of the UTF-8 bytes of a text (no WebCrypto on every TV)
  function sha256(text) {
    var bytes = unescape(encodeURIComponent(text)), K = [], H = [1779033703, -1150833019, 1013904242, -1521486534, 1359893119, -1694144372, 528734635, 1541459225], n = 2, c = 0;
    while (c < 64) { var prime = true; for (var d = 2; d * d <= n; d++) { if (n % d === 0) { prime = false; break; } } if (prime) { K[c++] = (Math.pow(n, 1 / 3) * 4294967296) | 0; } n++; }
    var len = bytes.length, words = [], i;
    for (i = 0; i < len; i++) { words[i >> 2] |= bytes.charCodeAt(i) << (24 - (i % 4) * 8); }
    words[len >> 2] |= 0x80 << (24 - (len % 4) * 8);
    var total = (((len + 8) >> 6) + 1) * 16;
    for (i = (len >> 2) + 1; i < total; i++) { words[i] = words[i] | 0; }
    words[total - 1] = len * 8; words[total - 2] = Math.floor(len / 536870912);
    var w = [];
    for (var j = 0; j < total; j += 16) {
      var a = H.slice(0);
      for (i = 0; i < 64; i++) {
        if (i < 16) { w[i] = words[j + i] | 0; } else {
          var x = w[i - 15], y = w[i - 2];
          w[i] = (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10)) + w[i - 7] + w[i - 16] | 0;
        }
        var e = a[4], t1 = a[7] + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & a[5]) ^ (~e & a[6])) + K[i] + w[i] | 0;
        var f = a[0], t2 = (((f >>> 2) | (f << 30)) ^ ((f >>> 13) | (f << 19)) ^ ((f >>> 22) | (f << 10))) + ((f & a[1]) ^ (f & a[2]) ^ (a[1] & a[2])) | 0;
        a = [t1 + t2 | 0].concat(a.slice(0, 7)); a[4] = a[4] + t1 | 0;
      }
      for (i = 0; i < 8; i++) { H[i] = H[i] + a[i] | 0; }
    }
    return H.map(function (v) { return ("00000000" + (v >>> 0).toString(16)).slice(-8); }).join("");
  }
  function updCheck(manual) {
    if (upd.busy) { return; }
    if (!manual && Date.now() - (Number(store("upd.checked")) || 0) < 20 * 3600000) { return; }
    store("upd.checked", String(Date.now()));
    var q = "?v=" + encodeURIComponent(VERSION) + (statsOn() ? "&id=" + installId() + "&lang=" + encodeURIComponent(lang) : "");
    if (manual) { upd.state = "Recherche..."; drawList(); }
    hit(UPDATE_URL + "/v1/check" + q, "GET", 8000, function (st, text) {
      var r = null;
      try { r = st === 200 ? JSON.parse(text) : null; } catch (e) { r = null; }
      if (!r) { upd.state = manual ? "Service injoignable" : ""; drawList(); return; }
      upd.latest = r.latest || ""; upd.sha = r.sha256 || ""; upd.bundle = r.bundle || "";
      var have = store("upd.active") || BUNDLED;
      if (!upd.latest || !newerThan(upd.latest, VERSION)) { upd.state = "À jour"; drawList(); return; }
      if (newerThan(have, upd.latest) || have === upd.latest) { upd.state = "Prête au prochain démarrage"; drawList(); return; }
      upd.state = "Version " + upd.latest + " disponible";
      drawList();
      if (manual) { return; }
      if (updMode() === "auto") { updInstall(false); }
      else if (updMode() === "ask" && store("upd.told") !== upd.latest) { store("upd.told", upd.latest); osd("Version " + upd.latest + " disponible : Réglages > Système > Mises à jour"); }
    });
  }
  // download, check the fingerprint, keep it next to the current version, and start it now or at the next start
  function updInstall(now) {
    if (upd.busy || !upd.bundle) { return; }
    upd.busy = true; upd.state = "Téléchargement..."; drawList();
    hit(upd.bundle, "GET", 60000, function (st, text) {
      upd.busy = false;
      var pkg = null;
      if (st === 200 && sha256(text) === upd.sha) { try { pkg = JSON.parse(text); } catch (e) { pkg = null; } }
      if (!pkg || pkg.version !== upd.latest || typeof pkg.html !== "string" || pkg.html.indexOf("WTV_STORED") === -1) {
        upd.state = st === 200 ? "Téléchargement abîmé, rien n'a changé" : "Téléchargement impossible"; drawList(); return;
      }
      var before = store("upd.active") || "";
      // keep only the version being replaced, for the way back
      Object.keys(localStorage).forEach(function (k) { var m = k.match(/^upd\.(?:pkg|notes)\.(.+)$/); if (m && m[1] !== before) { try { localStorage.removeItem(k); } catch (e) { /* gone */ } } });
      try {
        localStorage.setItem("upd.pkg." + pkg.version, pkg.html);
        localStorage.setItem("upd.notes." + pkg.version, JSON.stringify(pkg.notes || {}));
      } catch (e) { upd.state = "Mémoire de la télé pleine, rien n'a changé"; drawList(); return; }
      store("upd.prev", before);
      store("upd.active", pkg.version);
      upd.state = "Prête au prochain démarrage";
      drawList();
      if (now) { osd("Version " + pkg.version + " installée. Redémarrage..."); setTimeout(function () { location.reload(); }, 1200); }
      else { osd("La version " + pkg.version + " est prête : elle démarre au prochain lancement de l'app"); }
    });
  }
  function updUse(v) {
    var cur = store("upd.active") || "";
    store("upd.prev", cur);
    store("upd.active", v || "");
    if (!v) { try { localStorage.removeItem("upd.active"); } catch (e) { /* none */ } }
    store("upd.fails", "0");
    osd("Redémarrage...");
    setTimeout(function () { location.reload(); }, 900);
  }
  function notesFor(v) {
    var n = NOTES[v];
    if (!n) { try { n = JSON.parse(store("upd.notes." + v) || "null"); } catch (e) { n = null; } }
    return n ? (lang === "fr" ? n.fr : n.en || n.fr) || "" : "";
  }
  function pageUpdates() {
    openPage({ id: "maj", read: function () {
      var prev = store("upd.prev"), rows = [
        { title: "Version en cours", val: RUNNING_STORED ? VERSION : VERSION + " (d'origine)", help: RUNNING_STORED ? "Cette version a été téléchargée par l'app. La version installée sur la télé, dite d'origine, est la " + BUNDLED + "." : "La version installée sur la télé avec apps2samsung." },
        { title: "Rechercher une mise à jour", val: upd.state || "Vérifier", help: "Demande au service de mises à jour s'il existe une version plus récente.", run: function () { updCheck(true); } }
      ];
      if (upd.latest && newerThan(upd.latest, VERSION) && (store("upd.active") || "") !== upd.latest) {
        rows.push({ title: "Installer la version " + upd.latest, val: "Installer", help: "Télécharge la nouvelle version, vérifie qu'elle est intacte, puis redémarre l'app avec elle. La version actuelle reste gardée pour revenir en arrière.", run: function () { updInstall(true); } });
      }
      rows.push({ title: "Mode", val: UPD_MODES[updMode()], help: "Me demander : l'app prévient quand une version sort. Automatique : elle la télécharge et l'utilise au lancement suivant. Jamais : seulement quand tu la cherches ici.", adjust: function (x) { store("updMode", cycle(UPD_MODES, updMode(), x)); }, run: function () { store("updMode", cycle(UPD_MODES, updMode(), 1)); drawList(); } });
      if (prev && store("upd.pkg." + prev) && prev !== VERSION) {
        rows.push({ title: "Revenir à la version " + prev, val: "Revenir", help: "Redémarre l'app avec la version utilisée avant la dernière mise à jour.", run: function () { updUse(prev); } });
      }
      if (RUNNING_STORED) {
        rows.push({ title: "Revenir à la version d'origine", val: BUNDLED, help: "Redémarre l'app avec la version installée sur la télé. Les versions téléchargées restent gardées.", run: function () { updUse(""); } });
      }
      if (notesFor(VERSION)) { rows.push({ title: "Nouveautés de cette version", val: "Voir", help: notesFor(VERSION), run: function () { newsOpen(VERSION); } }); }
      return { name: "Mises à jour", info: "WiiM TV " + VERSION, art: "settings", rows: rows };
    } }, 0);
    if (!upd.state) { updCheck(true); }
  }
  // what changed, once after a new version starts
  var newsOn = false;
  function newsOpen(v) {
    var text = notesFor(v);
    if (!text) { return; }
    newsOn = true; tutoOn = true;
    $("tuto").classList.add("on");
    $("tutoStep").textContent = tr("Nouveautés");
    $("tutoTitle").textContent = tr("Version " + v);
    $("tutoText").textContent = text.split("\n").map(function (l) { return "— " + l; }).join("\n");
    $("tutoHint").textContent = tr("OK : fermer");
    $("tutoDots").textContent = "";
  }
  function updStart() {
    store("upd.ok", VERSION);
    store("upd.fails", "0");
    var rolled = store("upd.rolled");
    if (rolled) { try { localStorage.removeItem("upd.rolled"); } catch (e) { /* gone */ } osd("La version " + rolled + " ne démarrait pas : l'app est revenue à la " + VERSION); }
    var seen = store("upd.seen");
    store("upd.seen", VERSION);
    if (seen && newerThan(VERSION, seen) && !tutoOn && notesFor(VERSION)) { newsOpen(VERSION); }
    setTimeout(function () { updCheck(false); }, 20000);
    setInterval(function () { updCheck(false); }, 3 * 3600000);
  }

  document.addEventListener("keydown", function (e) {
    var rep = e.repeat, used = true;
    lastKeyAt = Date.now();
    // the first-start screens and the tutorial take every key while they are open
    if (setupOn) { e.preventDefault(); if (!rep || (e.keyCode >= 37 && e.keyCode <= 40)) { setupKey(e.keyCode); } return; }
    if (tutoOn) { e.preventDefault(); if (!rep) { tutoKey(e.keyCode); } return; }
    if (e.keyCode === KEY.OK && !socket.connected && !$("wait").classList.contains("gone") && !dryRun) { e.preventDefault(); if (!rep) { setupOpen("manual"); } return; }
    // learning a key: the next key pressed is the one to set (Back cancels)
    if (learning) {
      e.preventDefault();
      if (rep) { return; }
      if (e.keyCode === KEY.BACK) { learning = false; osd("Apprentissage annulé"); drawList(); return; }
      learnKey(e.keyCode); return;
    }
    // the first key only leaves the ambient view (media keys still act)
    // the remote's volume keys drive the WiiM (the music), in every view
    if (e.keyCode === KEY.VOLUP || e.keyCode === KEY.VOLDOWN) { setVolume(e.keyCode === KEY.VOLUP ? 1 : -1); e.preventDefault(); return; }
    if (e.keyCode === KEY.MUTE) { if (!rep) { toggleMute(); } e.preventDefault(); return; }
    var mapped = mappedKey(e.keyCode);
    if (mapped) {
      if (!rep) { if (ambientOn) { ambient(false); } doAction(keyMap[mapped]); }
      e.preventDefault(); return;
    }
    if (e.keyCode >= 49 && e.keyCode <= 57 && zone !== "list") {
      if (!rep) { command("MCUKeyShortClick:" + (e.keyCode - 48), "Préréglage " + (e.keyCode - 48)); }
      e.preventDefault(); return;
    }
    // in fire mode, Up and Down set the crackle's level
    if (fireOn && zone === "none" && (e.keyCode === KEY.UP || e.keyCode === KEY.DOWN)) {
      if (!rep) {
        var lv = Math.max(0, Math.min(3, Number(fireVol) + (e.keyCode === KEY.UP ? 1 : -1)));
        fireVol = String(lv); store("fireVol", fireVol); fireSound();
        osd("Son du feu : " + FIRE_VOL_NAME[fireVol], lv * 33.4);
      }
      e.preventDefault(); return;
    }
    // fire mode stays on: Back turns it off, arrows and OK only bring the song card back
    // over the fire: OK, Left and Right open the usual bar (track controls, Feu to leave); Back closes it, then leaves the fire
    if (fireOn && zone === "none" && e.keyCode === KEY.BACK) { fire(false); e.preventDefault(); return; }
    // the visualizer: Back turns it off, OK and the arrows bring the bar over it
    // the visualizer: Back opens what is playing over it, like on the playing screen (the bar's button turns it off)
    // opened by the ambient mode: any key but left / right brings the normal screen back, as the ambient mode does
    if (visOn && visFromAmbient && zone === "none" && e.keyCode !== KEY.LEFT && e.keyCode !== KEY.RIGHT) {
      if (!rep) { visual(false); }
      e.preventDefault(); return;
    }
    if (visOn && zone === "none" && (e.keyCode === KEY.LEFT || e.keyCode === KEY.RIGHT)) {
      if (!rep) { var nm = cycle(VIS_MODES, visPending || visMode, e.keyCode === KEY.RIGHT ? 1 : -1); visApply({ mode: nm }); visToast(0, nm); }
      e.preventDefault(); return;
    }
    if (visOn && zone === "none" && [KEY.OK, KEY.UP, KEY.DOWN].indexOf(e.keyCode) !== -1) {
      if (!rep) { visCard(); button = buttons.indexOf(document.querySelector('.btn[data-do="play"]')); if (button < 0) { button = 0; } go("controls"); }
      e.preventDefault(); return;
    }
    if (fireOn && zone === "none" && [KEY.LEFT, KEY.RIGHT, KEY.OK].indexOf(e.keyCode) !== -1) {
      if (!rep) { fireCard(); button = buttons.indexOf(document.querySelector('.btn[data-do="play"]')); if (button < 0) { button = 0; } go("controls"); }
      e.preventDefault(); return;
    }
    if (ambientOn) {
      ambient(false);
      if ([KEY.UP, KEY.DOWN, KEY.LEFT, KEY.RIGHT, KEY.OK, KEY.BACK].indexOf(e.keyCode) !== -1) { e.preventDefault(); return; }
    }
    switch (e.keyCode) {
      case KEY.UP: arrow(0, -1, rep); break;
      case KEY.DOWN: arrow(0, 1, rep); break;
      case KEY.LEFT: arrow(-1, 0, rep); break;
      case KEY.RIGHT: arrow(1, 0, rep); break;
      case KEY.OK: choose(rep); break;
      case KEY.PREV: case KEY.RW: if (!rep) { skip("Previous"); } break;
      case KEY.NEXT: case KEY.FF: if (!rep) { skip("Next"); } break;
      case KEY.PLAYPAUSE: if (!rep) { playPause(); } break;
      case KEY.PLAY: if (!rep) { action("Play", "Lecture"); } break;
      case KEY.PAUSE: case KEY.STOP: if (!rep) { pause(); } break;
      case KEY.BACK: if (!rep) { back(); } break;
      default: used = false;
    }
    if (used) { e.preventDefault(); }
  });

  // every key this TV's remotes can send comes to the app, so any of them can be learned
  var codesBefore = JSON.stringify(defaultMap());
  try {
    tizen.tvinputdevice.getSupportedKeys().forEach(function (k) {
      if (/^(Volume|Exit|Power|Source|Home|Menu|0$|E-Manual|3D|Picture|Sound|Soccer|Teletext)/.test(k.name)) { return; }
      try { tizen.tvinputdevice.registerKey(k.name); } catch (e) { /* refused by the TV */ }
      if (KEYINFO[k.name]) { KEYINFO[k.name][1] = k.code; }
    });
  } catch (e) { /* not on a TV */ }
  if (!store("keyMap") && JSON.stringify(defaultMap()) !== codesBefore) { keyMap = defaultMap(); }
  ["VolumeUp", "VolumeDown", "VolumeMute", "MediaPlayPause", "MediaPlay", "MediaPause", "MediaStop", "MediaTrackNext", "MediaTrackPrevious", "MediaFastForward", "MediaRewind"].forEach(function (name) {
    try { tizen.tvinputdevice.registerKey(name); } catch (e) { /* not on this remote */ }
  });

  // in the background: no polling, no page
  document.addEventListener("visibilitychange", function () {
    log.push([Date.now(), "visibility", document.hidden]);
    if (document.hidden) {
      screenSaver(false);
      socket.disconnect();
    } else {
      if (HOST) { socket.connect(); }
    }
  });

  setLang(); LANG0 = lang;
  drawFocus();
  if (!remoteModel && !dryRun && HOST) { setTimeout(remoteSetup, 1200); }
  setInterval(drawProgress, 500);
  setInterval(drawLyrics, 250);
  window.addEventListener("resize", fit);
  fit();
  debugApply();
  window.focus();
  document.body.focus();
  // fire mode left on comes back when the app opens again
  if (store("fire") === "1" && !dryRun) { fire(true); }


  window.__test = { fire: function (on) { if (dryRun) { fire(on); } }, visual: function (on) { if (dryRun) { visual(on); } }, visFrame: function (f) { if (dryRun) { visTake(new Uint8Array(f)); } }, get fireOn() { return fireOn; }, fireVol: function (k) { if (dryRun) { fireVol = k; fireSound(); } }, get fireSnd() { var v = $("fireVid"); return [v.paused, v.muted, v.volume]; }, back: function (img) { if (dryRun) { var t = performance.now(); backdrop(img); return Math.round(performance.now() - t); } }, get track() { return track; }, get ambient() { return ambientOn; }, idleFor: function (ms) { if (dryRun) { lastKeyAt = Date.now() - ms; checkAmbient(); } }, plain: function (t) { if (dryRun) { lines = []; plainFor(t); } }, findPlain: function () { if (dryRun) { lines = []; plainKey = ""; findPlain(); } }, get plainLength() { return plain.length; }, get fiche() { return fiche; }, get past() { return past.length; }, get offset() { return lyricsOffset; }, setTrack: function (t) { if (dryRun) { track = t; } }, meta: function (m) { if (dryRun) { drawTrack(m); } }, play: function (pos, dur) { if (dryRun) { state = "PLAYING"; stateAt = baseAt = Date.now(); base = pos; duration = dur; } }, queue: function (q, i) { if (dryRun) { lists.queue = q; queueIndex = i; } }, get guessed() { return guessed; }, get vinyl() { return [vinylAngle, vinylSpeed]; }, get stylus() { var a = vinylArm, L = 455, PX = 960 - 565, PY = 540 - 415, cx = PX + 485, cy = PY + 390, pvx = cx + 480, pvy = cy - 240, sx = pvx + Math.cos(a) * L + Math.cos(a + 0.38) * 34, sy = pvy + Math.sin(a) * L + Math.sin(a + 0.38) * 34; return Math.sqrt((sx - cx) * (sx - cx) + (sy - cy) * (sy - cy)); }, api: function (c, r) { if (dryRun) { onApi(c, r); } }, signal: function () { if (dryRun) { pageSignal(); } }, openFicheT: function () { if (dryRun) { openFiche(); } }, libT: function (a) { if (dryRun) { shelves = a; drawShelves(); shelf = 0; go("library"); } }, listT: function (n) { if (dryRun) { openPage({ id: "menu", read: function () { var r = []; for (var i = 0; i < n; i++) { r.push({ title: "Titre numéro " + i, sub: "Artiste " + i + " · Album" }); } return { name: "Liste", rows: r }; } }, 0); } }, cover: function (u) { if (dryRun) { setCover(u); } }, sent: sent, log: log, get zone() { return zone + ":" + (zone === "library" ? shelf + "/" + place() : zone === "list" ? (list && list.id) + "/" + listAt : button); },
    get shelves() { return shelves.map(function (x) { return x.title + " = " + x.items.length; }); }, get rows() { return (list && list.rows || []).map(function (r) { return (r.now ? "> " : "") + r.title + " / " + (r.sub || ""); }); },
    open: function (n) { if (dryRun) { openSettings(); var f = { son: pageSound, caisson: pageSub, pieces: pageRooms, affichage: pageDisplay, foyer: pageFire, telecommande: pageRemote, systeme: pageSystem }[n]; if (f) { f(); } } }, down: function (k) { if (dryRun) { listAt = k; drawList(); } },
    setup: function () { if (dryRun) { remoteSetup(); } }, model: function (m) { if (dryRun) { remoteModel = m; } }, get learning() { return learning; },
    lang: function (c) { if (dryRun) { langPick = c; setLang(); LANG0 = lang; drawList(); } }, tr: function (t) { return tr(t); },
    api: function (c, r) { if (dryRun) { onApi(c, r); } }, players: function (a) { if (dryRun) { players = a; masterLoc = "http://192.168.1.20:49152/description.xml"; } }, get keyMap() { return keyMap; }, key: function (code) { var ev = new Event("keydown", { cancelable: true }); Object.defineProperty(ev, "keyCode", { value: code }); document.dispatchEvent(ev); },
    fakeLyrics: function (m) { if (dryRun) { readLyrics(m); } }, get pos() { return position(); }, get title() { return trackTitle; }, get loop() { return loop; }, get eq() { return eqList.length; },
    get volume() { return volume; }, get state() { return state; }, get dry() { return dryRun; }, get connected() { return socket.connected; } };
  if (dryRun) { window.__test.upd = { check: updCheck, install: updInstall, use: updUse, start: updStart, state: function () { return upd; }, pageUpdates: pageUpdates }; }
  if (HOST) { socket.connect(); } else if (!dryRun) { setupOpen("welcome"); }
  if ((HOST && remoteModel && !store("tutoDone") && !dryRun) || /[?&]tuto=1/.test(location.search)) { tutoOpen(); }
  if (/[?&]setup=1/.test(location.search)) { setupOpen("welcome"); }
  if (!dryRun || /[?&]upd=1/.test(location.search)) { setTimeout(updStart, 3000); }
})();
