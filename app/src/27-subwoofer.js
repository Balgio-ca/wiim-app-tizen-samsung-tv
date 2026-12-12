// ---- subwoofer (read from the WiiM, every change applied at once) ----
var SUBDEF = { level: [-15, 15, 1], cross: [30, 250, 5], sub_delay: [-200, 200, 1] };
function readSub(r) {
  sub = {
    level: Math.round(Number(r.level) || 0),
    cross: Math.round(Number(r.cross) || 80),
    sub_delay: Math.round(Number(r.sub_delay) || 0),
    phase: Number(r.phase) ? 180 : 0,
    main_filter: Number(r.main_filter) ? 1 : 0,
    sub_filter: Number(r.sub_filter) ? 1 : 0,
    plugged: Number(r.plugged) === 1
  };
  if (!store("sub0")) {
    store("sub0", JSON.stringify(sub));
  }
  drawList();
}
function subSet(key, now) {
  clearTimeout(subTimer[key]);
  var go2 = function () {
    send("device-api", "setSubLPF:" + key + ":" + sub[key]);
    clearTimeout(subTimer.read);
    subTimer.read = setTimeout(function () {
      send("device-api", "getSubLPF");
    }, 1200);
  };
  if (now) {
    go2();
  } else {
    subTimer[key] = setTimeout(go2, 400);
  }
}
function subStep(key, dir, rep) {
  if (!sub) {
    return;
  }
  var d = SUBDEF[key],
    step = d[2] * (rep && key !== "level" ? 5 : 1);
  sub[key] = Math.max(d[0], Math.min(d[1], sub[key] + dir * step));
  subSet(key);
}
function subToggle(key, a, b) {
  if (sub) {
    sub[key] = sub[key] === a ? b : a;
    subSet(key, true);
    drawList();
  }
}
function db(v) {
  return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v) + " dB";
}
function delayWords(v) {
  return v === 0 ? "Aucun" : Math.abs(v) + " ms " + (v > 0 ? "au caisson" : "aux enceintes");
}
function subRestore() {
  var o = null;
  try {
    o = JSON.parse(store("sub0") || "null");
  } catch (e) {
    o = null;
  }
  if (!o || !sub) {
    osd("Aucune valeur d'origine enregistrée");
    return;
  }
  ["level", "cross", "sub_delay", "phase", "main_filter", "sub_filter"].forEach(function (k, n) {
    sub[k] = o[k];
    setTimeout(function () {
      subSet(k, true);
    }, n * 250);
  });
  osd("Caisson : valeurs d'origine");
  drawList();
}
