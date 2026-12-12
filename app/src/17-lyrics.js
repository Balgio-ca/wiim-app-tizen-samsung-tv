// ---- lyrics: the server looks them up on lrclib.net when switched on ----
var lyricsOn = false,
  lyricsOffset = 0,
  lines = [],
  askedAt = 0,
  shownLine = null,
  lyricsTitle = "";

function readLyrics(msg, ahead) {
  var forTitle = msg && msg.signature ? text(msg.signature.trackName) : "";
  if (
    !ahead &&
    aheadFor &&
    aheadFor === trackTitle &&
    lines.length &&
    (forTitle !== trackTitle || !(msg && msg.status === "ok" && msg.payload && msg.payload.syncedLyrics))
  ) {
    return;
  }
  if (!ahead) {
    aheadFor = "";
  }
  var raw = (msg && msg.status === "ok" && msg.payload && msg.payload.syncedLyrics) || "";
  lines = [];
  raw.split(/\r?\n/).forEach(function (row) {
    var re = /\[(\d+):(\d+(?:\.\d+)?)\]/g,
      m,
      words = row.replace(re, "").trim();
    while ((m = re.exec(row))) {
      lines.push({ t: m[1] * 60 + Number(m[2]), words: words });
    }
  });
  lines.sort(function (a, b) {
    return a.t - b.t;
  });
  lyricsTitle = msg && msg.signature ? text(msg.signature.trackName) : "";
  shownLine = null;
  if (
    lyricsOn &&
    !plain &&
    askedAt &&
    Date.now() - askedAt < 20000 &&
    msg &&
    (msg.status === "not-found" || msg.status === "error" || msg.status === "missing-signature")
  ) {
    osd(msg.status === "error" ? "Paroles : service injoignable" : "Pas de paroles pour ce titre");
    askedAt = 0;
  }
  lyricsMissing = !lines.length && !!msg && (msg.status === "not-found" || msg.status === "ok");
  if (lines.length) {
    plainFor(null);
    return;
  }
  if (lyricsMissing && lyricsTitle === trackTitle) {
    findPlain();
  }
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
  if (!on) {
    shownLine = null;
    return;
  }
  var pos = position() + lyricsOffset / 1000,
    i = -1;
  while (i + 1 < lines.length && lines[i + 1].t <= pos) {
    i++;
  }
  if (i === shownLine) {
    return;
  }
  shownLine = i;
  var at = function (n) {
    return n >= 0 && lines[n] ? lines[n].words || "\u266A" : "";
  };
  $("lyPrev").textContent = at(i - 1);
  $("lyNow").textContent = i < 0 ? "\u266A" : at(i);
  nextLines.forEach(function (el, n) {
    el.textContent = at(i + 1 + n);
  });
  fitLyrics();
}

// the sung line takes the largest size that fits in 3 lines and leaves room for the next one;
// the following lines fill what is left
var nextLines = [].slice.call(document.querySelectorAll("#lyrics .n"));
function usedHeight() {
  return [].reduce.call(
    $("lyrics").children,
    function (sum, el) {
      if (!el.offsetHeight) {
        return sum;
      }
      var st = getComputedStyle(el);
      return sum + el.offsetHeight + parseFloat(st.marginTop) + parseFloat(st.marginBottom);
    },
    0
  );
}
function fitLyrics() {
  var box = $("lyrics"),
    now = $("lyNow"),
    room = box.clientHeight;
  nextLines.forEach(function (el, n) {
    el.style.display = n ? "none" : "";
  });
  for (var size = 92; size >= 60; size -= 4) {
    now.style.fontSize = size + "px";
    if (now.scrollWidth <= box.clientWidth && now.offsetHeight <= size * 1.12 * 3 + 12 && usedHeight() <= room) {
      break;
    }
  }
  for (var n = 1; n < nextLines.length && nextLines[n].textContent; n++) {
    nextLines[n].style.display = "";
    if (usedHeight() > room) {
      nextLines[n].style.display = "none";
      break;
    }
  }
}

function toggleLyrics() {
  var want = !lyricsOn;
  sent.push("lyrics-settings:" + want);
  if (!dryRun) {
    if (!socket.connected) {
      osd("Le serveur ne répond pas");
      return;
    }
    socket.emit("lyrics-settings", { features: { lyrics: { enabled: want } } });
  } else {
    lyricsOn = want;
    drawLyrics();
    drawModes();
  }
  askedAt = want ? Date.now() : 0;
  osd(want ? "Paroles activées : recherche sur lrclib.net" : "Paroles désactivées");
}

// diagnostic lines (version, screen size, cover size, fire errors) stay hidden unless turned on in System
var debugOn = store("debug") === "1";
function debugApply() {
  document.body.classList.toggle("debug", debugOn);
}
function showBuild() {
  $("build").textContent =
    VERSION +
    "   écran " +
    window.innerWidth +
    " x " +
    window.innerHeight +
    " @" +
    (window.devicePixelRatio || 1) +
    "   pochette " +
    $("cover").naturalWidth +
    " x " +
    $("cover").naturalHeight;
  $("build").classList.toggle("gone", zone !== "controls");
}

// 0 repeat all, 1 repeat one, 2 shuffle + repeat all, 3 shuffle, 4 nothing, 5 shuffle + repeat one
var seekHold = null;
var loop = 4,
  loopTouchedAt = 0,
  muted = false,
  muteTouchedAt = 0,
  source = "",
  seekTo = null,
  seekTimer = null;
function shuffled() {
  return loop === 2 || loop === 3 || loop === 5;
}
function repeating() {
  return loop === 0 || loop === 2 ? "all" : loop === 1 || loop === 5 ? "one" : "";
}
function drawModes() {
  var b = function (n) {
    return document.querySelector('.btn[data-do="' + n + '"]');
  };
  b("shuffle").classList.toggle("on", shuffled());
  b("repeat").classList.toggle("on", repeating() !== "");
  b("repeat").classList.toggle("single", repeating() === "one");
  b("lyrics").classList.toggle("on", lyricsOn);
}
function setLoop(sh, rp) {
  if (!ready()) {
    return;
  }
  loop = sh ? (rp === "all" ? 2 : rp === "one" ? 5 : 3) : rp === "all" ? 0 : rp === "one" ? 1 : 4;
  loopTouchedAt = Date.now();
  send("device-api", "setPlayerCmd:loopmode:" + loop);
  drawModes();
  osd((sh ? "Lecture aléatoire" : "Dans l'ordre") + (rp === "all" ? " · répète tout" : rp === "one" ? " · répète ce titre" : ""));
  loadedAt = 0;
  setTimeout(loadLibrary, 2500);
}
// left/right on the progress bar: 10 s steps, sent once the key rests
function seekBy(step) {
  if (radio || !duration || !ready()) {
    osd("Pas d'avance possible ici");
    return;
  }
  if (seekTo === null) {
    seekTo = position();
  }
  seekTo = Math.max(0, Math.min(duration - 3, seekTo + step));
  drawProgress();
  clearTimeout(seekTimer);
  seekTimer = setTimeout(function () {
    var to = Math.round(seekTo);
    send("device-api", "setPlayerCmd:seek:" + to);
    base = to;
    baseAt = Date.now();
    // the WiiM keeps reporting the old position for a moment: those reports are set aside until it agrees
    seekHold = { to: to, at: Date.now() };
    seekTo = null;
    drawProgress();
  }, 700);
}

var first = function (v) {
  return Array.isArray(v) ? v[0] || "" : v || "";
};
var text = function (v) {
  v = first(v);
  return typeof v === "string" ? v : "";
};
var deviceName = "";
var radio = false;
var coverUrl = null;

// the cover, really blurred: three box passes on a 480x270 picture come close to a Gaussian blur,
// then a little grain so that dark gradients do not show bands once stretched to the screen
var BW = 480,
  BH = 270,
  BR = 22,
  TARGET = 84,
  KNEE = 84,
  CEIL = 116,
  SAT = 1.6;
function boxPass(src, dst, w, h, r) {
  // blurs the rows of src and writes them as the columns of dst
  var span = 2 * r + 1;
  for (var y = 0; y < h; y++) {
    for (var ch = 0; ch < 3; ch++) {
      var row = y * w,
        sum = 0,
        x;
      for (x = -r; x <= r; x++) {
        sum += src[(row + Math.min(w - 1, Math.max(0, x))) * 3 + ch];
      }
      for (x = 0; x < w; x++) {
        dst[(x * h + y) * 3 + ch] = sum / span;
        sum += src[(row + Math.min(w - 1, x + r + 1)) * 3 + ch] - src[(row + Math.max(0, x - r)) * 3 + ch];
      }
    }
  }
}
