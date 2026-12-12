// the pure helpers, from app/lib.js
var clock = window.WTVLib.clock,
  newerThan = window.WTVLib.newerThan,
  sha256 = window.WTVLib.sha256,
  esc = window.WTVLib.esc,
  db = window.WTVLib.db,
  delayWords = window.WTVLib.delayWords,
  isIPv4 = window.WTVLib.isIPv4;

// a newer downloaded version is about to replace this page: this copy stays still
if (window.WTV_SKIP && !window.WTV_STORED) {
  return;
}

// the WiiM TV server (Docker on a NAS, a Raspberry Pi...): found or typed on the first start, kept on the TV
var HOST = "";
try {
  HOST = localStorage.getItem("server") || "";
} catch (e) {
  /* no storage */
}
var SERVER = "http://" + (HOST || "127.0.0.1") + ":8098";
var VERSION = "__VERSION__"; // from package.json, set by tools/build.mjs
var VOLUME_STEP = 1; // one point per press
var VOLUME_REPEAT_MS = 150; // slows down a held key
var ACTION_GAP_MS = 400; // one press = one skip
var STALE_MS = 10000; // no command when the last status is older

var KEY = {
  LEFT: 37,
  UP: 38,
  RIGHT: 39,
  DOWN: 40,
  OK: 13,
  BACK: 10009,
  EXIT: 10182,
  PLAYPAUSE: 10252,
  PLAY: 415,
  PAUSE: 19,
  STOP: 413,
  NEXT: 10233,
  PREV: 10232,
  FF: 417,
  RW: 412,
  VOLUP: 447,
  VOLDOWN: 448,
  MUTE: 449
};

var dryRun = location.search.indexOf("dry=1") !== -1; // tests: nothing reaches the WiiM
// the website demo: a server and WiiM players emulated inside the page (emu.js); never set on a TV
var emulated = !!window.WTV_EMU,
  testHooks = dryRun || emulated;
var sent = [];
var $ = function (id) {
  return document.getElementById(id);
};

var state = null,
  stateAt = 0;
var volume = null,
  volumeTouchedAt = 0;
var lastVolumeAt = 0,
  lastActionAt = 0,
  backAt = 0;
var osdTimer = null;
var saverOff = null;

function osd(text, percent, ms) {
  $("osdText").textContent = tr(text);
  if (typeof percent === "number") {
    $("fill").style.width = percent + "%";
    $("bar").classList.remove("gone");
  } else {
    $("bar").classList.add("gone");
  }
  $("osd").classList.add("on");
  clearTimeout(osdTimer);
  osdTimer = setTimeout(function () {
    $("osd").classList.remove("on");
  }, ms || 2200);
}

function screenSaver(off) {
  if (saverOff === off) {
    return;
  }
  try {
    var s = webapis.appcommon.AppCommonScreenSaverState;
    webapis.appcommon.setScreenSaver(off ? s.SCREEN_SAVER_OFF : s.SCREEN_SAVER_ON);
    saverOff = off;
  } catch (e) {
    /* not on a TV */
  }
}

// the stage is always 1920x1080; only its scale follows the window
function fit() {
  var w = window.innerWidth,
    h = window.innerHeight;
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
  if (p.length !== 3) {
    return 0;
  }
  var n = p[0] * 3600 + p[1] * 60 + parseFloat(p[2]);
  return n > 0 ? n : 0;
}

var base = 0,
  baseAt = 0,
  duration = 0;
function position() {
  return base + (state === "PLAYING" ? (Date.now() - baseAt) / 1000 : 0);
}
function drawProgress() {
  var pos = seekTo === null ? position() : seekTo;
  if (duration) {
    pos = Math.min(pos, duration);
  }
  $("trackFill").style.width = duration ? (pos / duration) * 100 + "%" : "0";
  $("played").textContent = stateAt && (duration || pos) ? clock(pos) : "";
  $("left").textContent = stateAt && duration ? "-" + clock(duration - pos) : "";
  $("playIcon").setAttribute("d", state === "PLAYING" || state === "TRANSITIONING" ? ICON.pause : ICON.play);
  $("playIcon").parentNode.parentNode.setAttribute(
    "data-label",
    tr(state === "PLAYING" || state === "TRANSITIONING" ? "Pause" : "Lecture")
  );
  $("device").textContent = !stateAt
    ? ""
    : state === "PLAYING"
      ? deviceName
      : state === "PAUSED_PLAYBACK"
        ? tr("En pause")
        : state === "TRANSITIONING"
          ? tr("Chargement")
          : "Arrêté";
}

var ICON = { play: "M7 4v16l13-8z", pause: "M6 4h4v16H6zM14 4h4v16h-4z" };
var track = { title: "", artist: "", album: "", pic: "" };
function load(url, done, ms) {
  var x = new XMLHttpRequest(),
    over = false;
  function end(v) {
    if (!over) {
      over = true;
      done(v);
    }
  }
  x.open("GET", url, true);
  x.timeout = ms || 12000;
  x.onload = function () {
    var v = null;
    if (x.status === 200) {
      try {
        v = JSON.parse(x.responseText);
      } catch (e) {
        v = null;
      }
    }
    end(v);
  };
  x.onerror = x.ontimeout = function () {
    end(null);
  };
  x.send();
}
function store(key, value) {
  try {
    if (value === undefined) {
      return localStorage.getItem(key);
    }
    localStorage.setItem(key, value);
  } catch (e) {
    /* no storage */
  }
  return value === undefined ? null : value;
}
