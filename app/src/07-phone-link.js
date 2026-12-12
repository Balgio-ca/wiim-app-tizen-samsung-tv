// ---- link to the phone ----
function visConnect() {
  // test pages and the website demo have no server: their levels come from __test.visFrame
  if (!visOn || visWs || dryRun) {
    return;
  }
  try {
    visWs = new WebSocket(VIS_WS);
  } catch (e) {
    visWs = null;
    visRetry = setTimeout(visConnect, 3000);
    return;
  }
  visWs.binaryType = "arraybuffer";
  visWs.onmessage = function (e) {
    if (typeof e.data === "string") {
      var j = {};
      try {
        j = JSON.parse(e.data) || {};
      } catch (x) {
        j = {};
      }
      if (j.set) {
        visApply(j.set);
        return;
      }
      if (j.phones !== undefined) {
        if (j.phones > visPhones) {
          visTell();
        }
        visPhones = j.phones || 0;
        visHelp();
      }
      return;
    }
    visTake(new Uint8Array(e.data));
  };
  visWs.onopen = visTell;
  visWs.onclose = function () {
    visWs = null;
    visPhones = 0;
    visHelp();
    if (visOn) {
      visRetry = setTimeout(visConnect, 3000);
    }
  };
}
// the phone chooses what the TV shows; the TV keeps the choice and tells the phone what it shows
function visCur() {
  return { mode: visMode, vu: vuColor, style: anStyle, color: anColor, card: cardMode, ref: vuRef };
}
function visTell() {
  if (visWs && visWs.readyState === 1) {
    try {
      visWs.send(JSON.stringify({ cur: visCur() }));
    } catch (e) {
      /* closed */
    }
  }
}
// a change of display dims the screen to black, switches while it is dark, and brings the new one up;
// its own short timing, whatever the colour fade setting says
var visDipT = null,
  visPending = "";
function visApply(o) {
  var ok = function (v, set, cur) {
    return typeof v === "string" && set[v] ? v : cur;
  };
  if (visOn && typeof o.mode === "string" && VIS_MODES[o.mode] && o.mode !== (visPending || visMode)) {
    visPending = o.mode;
    $("visual").classList.add("dip");
    clearTimeout(visDipT);
    visDipT = setTimeout(function () {
      var m2 = visPending;
      visPending = "";
      ridge = [];
      visMode = m2;
      store("visMode", visMode);
      $("visGhost").style.opacity = "0";
      visKey = "";
      visTell();
      if (visOn) {
        visCard();
      }
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          $("visual").classList.remove("dip");
        });
      });
    }, 340);
    var rest = {};
    Object.keys(o).forEach(function (k) {
      if (k !== "mode") {
        rest[k] = o[k];
      }
    });
    if (Object.keys(rest).length) {
      visApply(rest);
    }
    return;
  }
  var m = ok(o.mode, VIS_MODES, visMode),
    c = ok(o.card, CARD_MODES, cardMode);
  if (m !== visMode) {
    ridge = [];
  }
  vuRef = ok(o.ref, VU_REFS, vuRef);
  store("vuRef", vuRef);
  visMode = m;
  vuColor = ok(o.vu, VU_COLORS, vuColor);
  anStyle = ok(o.style, AN_STYLES, anStyle);
  anColor = ok(o.color, AN_COLORS, anColor);
  store("visMode", visMode);
  store("vuColor", vuColor);
  store("anStyle", anStyle);
  store("anColor", anColor);
  if (c !== cardMode) {
    cardMode = c;
    store("visCard", cardMode);
    if (visOn) {
      visCard();
    }
  }
  visRestyle();
  visTell();
}
var visBeatAt = 0;
function visTake(f) {
  var db = function (x) {
      return (x / 255) * 23 - 20;
    },
    at;
  if (f[0] === 3 && f.length >= 6 + VN) {
    // an interface: a true left and right
    visVuL = db(f[2]);
    visPkL = db(f[3]);
    visVuR = db(f[4]);
    visPkR = db(f[5]);
    visVu = Math.max(visVuL, visVuR);
    visPeak = Math.max(visPkL, visPkR);
    visStereoAt = Date.now();
    at = 6;
    if (visPkL > 1.5) {
      visM[0].led = 1;
    }
    if (visPkR > 1.5) {
      visM[1].led = 1;
    }
  } else if (f[0] === 2 && f.length >= 4 + VN) {
    visVu = db(f[2]);
    visPeak = db(f[3]);
    visStereoAt = 0;
    at = 4;
    if (visPeak > 1.5) {
      visM[0].led = 1;
    }
  } else {
    return;
  }
  for (var i = 0; i < VN; i++) {
    visT[i] = f[at + i] / 255;
  }
  visLast = Date.now();
  if (f[1]) {
    visBeatAt = visLast;
  }
  if (!visPhones) {
    visPhones = 1;
    visHelp();
  }
}
function visHelp() {
  var quiet = !visPhones || Date.now() - visLast > 4000;
  $("visHelp").classList.toggle("show", visOn && quiet && visMode !== "vinyle");
}
