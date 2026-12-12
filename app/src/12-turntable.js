// ---- the turntable, seen from above: a plinth, a platter, the record with the cover, the arm, the power knob and the speed buttons.
// it plays at 33 1/3 when the WiiM plays, no phone needed; the arm follows the song from the outer groove to the label ----
var VINYL_DISCS = { etiquette: "Pochette en étiquette", image: "Disque imprimé" };
var vinylDisc = VINYL_DISCS[store("vinylDisc")] ? store("vinylDisc") : "etiquette";
var VINYL_SPEEDS = { auto: "Automatique", "33": "33 tours", "45": "45 tours" };
var vinylRpmMode = VINYL_SPEEDS[store("vinylRpm")] ? store("vinylRpm") : "auto";
// a single plays at 45, an album at 33; the services mark singles in the album name ("- Single", "(Single)")
function vinylIs45() {
  if (vinylRpmMode !== "auto") {
    return vinylRpmMode === "45";
  }
  return /\bsingle\b/i.test(String(track.album || ""));
}
// the cover, cropped to its centre square so it is never stretched
function coverSquare(c, img, x, y, size) {
  var w = img.naturalWidth,
    h = img.naturalHeight,
    m = Math.min(w, h);
  c.drawImage(img, (w - m) / 2, (h - m) / 2, m, m, x, y, size, size);
}
// where the song sits in its album, from the queue: the album is the run of titles around it with the same album
function vinylAlbum() {
  var q = lists.queue || [],
    k = queueIndex - 1,
    t = q[k];
  if (!t || t.title !== trackTitle || !t.album || shuffled()) {
    return null;
  }
  var same = function (x) {
    return x && x.album === t.album && (!t.albumId || !x.albumId || x.albumId === t.albumId);
  };
  var a = k,
    b = k;
  while (same(q[a - 1])) {
    a--;
  }
  while (same(q[b + 1])) {
    b++;
  }
  if (b <= a) {
    return null;
  }
  // where each song starts on the record: by its real length when the queue gives every length, otherwise all equal
  var lens = q.slice(a, b + 1).map(function (x) {
      return x.dur || 0;
    }),
    all = lens.every(function (x) {
      return x > 0;
    }),
    tot = 0,
    at = [0];
  lens.forEach(function (x) {
    tot += all ? x : 1;
    at.push(tot);
  });
  return {
    i: k - a,
    n: b - a + 1,
    at: at.map(function (x) {
      return x / tot;
    })
  };
}
var vinylBase = null,
  vinylBaseShown = null,
  vinylMat = null,
  vinylDiscs = {},
  vinylDiscKeys = [],
  vinylFans = null,
  vinylFansKey = "";
// the still layer holds text: draw it again once the fonts have loaded
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(function () {
    vinylBase = null;
  });
}
var vinylTitle = "",
  vinylFlipAt = 0,
  vinylSrc = "",
  vinylPrev = null;
var vinylR = 334,
  vinylSel = 0,
  vinylAngle = 0,
  vinylSpeed = 0,
  vinylArm = 1.75,
  vinylLift = 1,
  vinylAt = 0,
  vinylKnob = 0;
function vinylDynamic(c, now) {
  var real = vinylAt ? Math.min(2000, now - vinylAt) / 1000 : 0.016,
    dt = Math.min(0.1, real),
    fresh = !vinylAt || now - vinylAt > 1000;
  vinylAt = now;
  // a new song turns the record over; the old cover stays on the label until the record is edge-on
  var cs = $("cover").src || "";
  if (cs !== vinylSrc) {
    if (vinylSrc) {
      vinylPrev = new Image();
      vinylPrev.src = vinylSrc;
    }
    vinylSrc = cs;
  }
  var tt = String(track.title || "");
  if (tt !== vinylTitle) {
    if (vinylTitle && !fresh) {
      vinylFlipAt = now;
    }
    vinylTitle = tt;
  }
  var flipK = vinylFlipAt ? Math.min(1, (now - vinylFlipAt) / 1500) : 1,
    flipping = flipK < 1;
  var playing = state === "PLAYING",
    acc = visAccent;
  // the power knob turns first, then the platter comes up to speed; it coasts down when the music stops
  vinylKnob += ((playing ? 1 : 0) - vinylKnob) * Math.min(1, dt * 6);
  vinylSpeed += ((playing && vinylKnob > 0.8 ? 1 : 0) - vinylSpeed) * Math.min(1, dt * (playing ? 1.2 : 0.8));
  var is45 = vinylIs45();
  vinylSel += ((is45 ? 1 : 0) - vinylSel) * Math.min(1, dt * 5);
  vinylR += ((is45 ? 196 : 334) - vinylR) * Math.min(1, dt * 3);
  vinylAngle = (vinylAngle + (vinylSpeed * real * 6.2832 * (is45 ? 45 : 100 / 3)) / 60) % 6.2832;
  // the record's centre is the centre of the screen; the plinth is laid around it
  // the plinth is centred on the screen, at 90 %
  var PW = 1130,
    PH = 830,
    PX = 960 - PW / 2,
    PY = 540 - PH / 2,
    cx = PX + 485,
    cy = PY + 390,
    PR = 352,
    R = vinylR,
    L = 455,
    pvx = cx + 480,
    pvy = cy - 240;
  var alb = vinylAlbum(),
    gOut = R * 0.95,
    gIn = R * (0.42 + 0.14 * vinylSel);
  // what never moves (plinth, platter rim, arm base) is drawn once into its own canvas, with its soft shadows
  if (!vinylBase) {
    vinylBase = document.createElement("canvas");
    vinylBase.width = 1920;
    vinylBase.height = 1080;
    var bc = vinylBase.getContext("2d");
    bc.translate(960, 540);
    bc.scale(0.9, 0.9);
    bc.translate(-960, -540);
    bc.save();
    bc.shadowColor = "rgba(0,0,0,.7)";
    bc.shadowBlur = 90;
    bc.shadowOffsetY = 40;
    rounded(bc, PX, PY, PW, PH, 26);
    bc.fillStyle = "#141416";
    bc.fill();
    bc.restore();
    var top = bc.createLinearGradient(0, PY, 0, PY + PH);
    top.addColorStop(0, "#2c2c30");
    top.addColorStop(0.5, "#1d1d20");
    top.addColorStop(1, "#161618");
    rounded(bc, PX, PY, PW, PH, 26);
    bc.fillStyle = top;
    bc.fill();
    var sheen = bc.createLinearGradient(PX, PY, PX + PW, PY + PH);
    sheen.addColorStop(0, "rgba(255,255,255,.06)");
    sheen.addColorStop(0.35, "rgba(255,255,255,0)");
    sheen.addColorStop(0.7, "rgba(255,255,255,.025)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    rounded(bc, PX, PY, PW, PH, 26);
    bc.fillStyle = sheen;
    bc.fill();
    rounded(bc, PX + 1, PY + 1, PW - 2, PH - 2, 25);
    bc.strokeStyle = "rgba(255,255,255,.09)";
    bc.lineWidth = 2;
    bc.stroke();
    bc.save();
    bc.shadowColor = "rgba(0,0,0,.6)";
    bc.shadowBlur = 30;
    bc.shadowOffsetY = 10;
    bc.beginPath();
    bc.arc(cx, cy, PR, 0, 6.2832);
    bc.fillStyle = "#3a3a3e";
    bc.fill();
    bc.restore();
    var rim = bc.createLinearGradient(cx - PR, cy - PR, cx + PR, cy + PR);
    rim.addColorStop(0, "#9a9ba0");
    rim.addColorStop(0.45, "#4b4c50");
    rim.addColorStop(0.55, "#5a5b60");
    rim.addColorStop(1, "#a7a8ad");
    bc.beginPath();
    bc.arc(cx, cy, PR, 0, 6.2832);
    bc.fillStyle = rim;
    bc.fill();
    bc.beginPath();
    bc.arc(pvx, pvy, 58, 0, 6.2832);
    bc.fillStyle = "#101012";
    bc.fill();
    bc.beginPath();
    bc.arc(pvx, pvy, 58, 0, 6.2832);
    bc.strokeStyle = "rgba(255,255,255,.08)";
    bc.lineWidth = 2;
    bc.stroke();
    var kr0 = 46,
      ky0 = PY + PH - 105;
    [
      [PX + 110, "OFF", "ON", "POWER"],
      [PX + PW - 130, "33", "45", "RPM"]
    ].forEach(function (kb) {
      var x = kb[0],
        y = ky0;
      bc.font = "600 16px " + VIS_FONT;
      bc.fillStyle = "rgba(246,241,234,.45)";
      spaced(bc, kb[1], x - 64, y - kr0 - 8, 2, "center");
      spaced(bc, kb[2], x + 64, y - kr0 - 8, 2, "center");
      bc.font = "600 14px " + VIS_FONT;
      bc.fillStyle = "rgba(246,241,234,.4)";
      spaced(bc, kb[3], x, y + kr0 + 30, 3, "center");
      bc.save();
      bc.shadowColor = "rgba(0,0,0,.7)";
      bc.shadowBlur = 18;
      bc.shadowOffsetY = 8;
      bc.beginPath();
      bc.arc(x, y, kr0, 0, 6.2832);
      bc.fillStyle = "#1a1a1c";
      bc.fill();
      bc.restore();
      var kn = bc.createLinearGradient(x - kr0, y - kr0, x + kr0, y + kr0);
      kn.addColorStop(0, "#b9babe");
      kn.addColorStop(0.5, "#5c5d61");
      kn.addColorStop(1, "#9fa0a5");
      bc.beginPath();
      bc.arc(x, y, kr0, 0, 6.2832);
      bc.fillStyle = kn;
      bc.fill();
      bc.save();
      bc.translate(x, y);
      for (var q = 0; q < 36; q++) {
        bc.rotate(6.2832 / 36);
        bc.fillStyle = "rgba(0,0,0,.25)";
        bc.fillRect(kr0 - 5, -1.5, 5, 3);
      }
      bc.restore();
      var cap = bc.createRadialGradient(x - 10, y - 12, 2, x, y, kr0 * 0.8);
      cap.addColorStop(0, "#d6d7da");
      cap.addColorStop(1, "#6e6f74");
      bc.beginPath();
      bc.arc(x, y, kr0 * 0.78, 0, 6.2832);
      bc.fillStyle = cap;
      bc.fill();
    });
    // the turning mat: strobe marks on the rim, the rubber, the words printed on it
    vinylMat = document.createElement("canvas");
    vinylMat.width = vinylMat.height = PR * 2;
    var mc = vinylMat.getContext("2d");
    mc.translate(PR, PR);
    mc.fillStyle = "rgba(20,20,22,.55)";
    for (var k = 0; k < 60; k++) {
      mc.rotate(6.2832 / 60);
      mc.fillRect(PR - 11, -2.2, 7, 4.4);
    }
    mc.setTransform(1, 0, 0, 1, PR, PR);
    var mat = mc.createRadialGradient(0, 0, PR * 0.2, 0, 0, PR - 16);
    mat.addColorStop(0, "#1e1e21");
    mat.addColorStop(1, "#141416");
    mc.beginPath();
    mc.arc(0, 0, PR - 16, 0, 6.2832);
    mc.fillStyle = mat;
    mc.fill();
    [0.62, 0.9].forEach(function (g) {
      mc.beginPath();
      mc.arc(0, 0, (PR - 16) * g, 0, 6.2832);
      mc.strokeStyle = "rgba(255,255,255,.035)";
      mc.lineWidth = 6;
      mc.stroke();
    });
    mc.font = "600 15px " + VIS_FONT;
    mc.fillStyle = "rgba(246,241,234,.22)";
    mc.textAlign = "center";
    mc.textBaseline = "middle";
    var mt = "MADE WITH LOVE BY MATHIEU GIOSI \u00b7 SAINTE-SOPHIE, QU\u00c9BEC, CANADA",
      mr = (PR - 16) * 0.76,
      gap = 3.2,
      tot = 0,
      mi;
    for (mi = 0; mi < mt.length; mi++) {
      tot += mc.measureText(mt[mi]).width + gap;
    }
    mc.rotate(-tot / mr / 2);
    for (mi = 0; mi < mt.length; mi++) {
      var cw2 = mc.measureText(mt[mi]).width + gap;
      mc.rotate(cw2 / mr / 2);
      mc.fillText(mt[mi], 0, -mr);
      mc.rotate(cw2 / mr / 2);
    }
  }
  if (vinylBaseShown !== vinylBase) {
    vinylBaseShown = vinylBase;
    var stc = $("visStatic").getContext("2d");
    stc.clearRect(0, 0, 1920, 1080);
    stc.drawImage(vinylBase, 0, 0);
  }
  c.save();
  c.translate(960, 540);
  c.scale(0.9, 0.9);
  c.translate(-960, -540);
  c.save();
  c.translate(cx, cy);
  c.rotate(vinylAngle);
  c.drawImage(vinylMat, -PR, -PR);
  c.restore();
  // the record, squeezed along one axis while it turns over, its shadow larger as it lifts
  var fk = flipping ? Math.cos(flipK * Math.PI) : 1,
    lift = flipping ? Math.sin(flipK * Math.PI) : 0;
  c.save();
  c.translate(cx, cy);
  c.scale(1, Math.max(0.015, Math.abs(fk)));
  c.translate(-cx, -cy);
  var so = 3 + lift * 30,
    sr = R + 6 + lift * 34,
    sg = c.createRadialGradient(cx, cy + so, R * 0.85, cx, cy + so, sr);
  sg.addColorStop(0, "rgba(0,0,0,.55)");
  sg.addColorStop(1, "rgba(0,0,0,0)");
  c.beginPath();
  c.arc(cx, cy + so, sr, 0, 6.2832);
  c.fillStyle = sg;
  c.fill();
  var img = $("cover");
  if (flipping && flipK < 0.5 && vinylPrev && vinylPrev.complete && vinylPrev.naturalWidth) {
    img = vinylPrev;
  }
  var has = img && img.src && !(img.classList && img.classList.contains("gone")) && img.naturalWidth > 0;
  var picture = vinylDisc === "image" && has,
    LR = picture ? R * 0.985 : R * (0.36 + 0.14 * vinylSel);
  var bands = [];
  if (alb && alb.n <= 30) {
    for (var j = 1; j < alb.n; j++) {
      bands.push(gOut - (gOut - gIn) * alb.at[j]);
    }
  } else {
    bands = [0.62, 0.72, 0.83].map(function (g) {
      return R * g;
    });
  }
  bands.push(gOut);
  bands.push(gIn);
  // the record with its cover, its grooves and its edge: redrawn only when one of them changes, then just turned
  var dk = [has ? img.src : acc.join(), picture, Math.round(R), Math.round(LR), bands.map(Math.round).join()].join("|"),
    disc = vinylDiscs[dk];
  if (!disc) {
    var DR = Math.ceil(R) + 2;
    disc = document.createElement("canvas");
    disc.width = disc.height = DR * 2;
    var dc = disc.getContext("2d");
    dc.translate(DR, DR);
    dc.beginPath();
    dc.arc(0, 0, R, 0, 6.2832);
    dc.fillStyle = "#0c0c0e";
    dc.fill();
    if (!picture) {
      var body = dc.createRadialGradient(0, 0, R * 0.3, 0, 0, R);
      body.addColorStop(0, "#151517");
      body.addColorStop(0.7, "#0d0d0f");
      body.addColorStop(1, "#161619");
      dc.beginPath();
      dc.arc(0, 0, R, 0, 6.2832);
      dc.fillStyle = body;
      dc.fill();
    }
    dc.save();
    dc.beginPath();
    dc.arc(0, 0, LR, 0, 6.2832);
    dc.clip();
    if (has) {
      try {
        coverSquare(dc, img, -LR, -LR, LR * 2);
      } catch (e) {
        /* not ready */
      }
    } else {
      dc.fillStyle = "rgb(" + acc.join(",") + ")";
      dc.fillRect(-LR, -LR, LR * 2, LR * 2);
    }
    var shade = dc.createRadialGradient(0, 0, LR * 0.25, 0, 0, LR);
    shade.addColorStop(0, "rgba(0,0,0,0)");
    shade.addColorStop(1, "rgba(0,0,0," + (picture ? 0.35 : 0.25) + ")");
    dc.fillStyle = shade;
    dc.fillRect(-LR, -LR, LR * 2, LR * 2);
    dc.restore();
    bands.forEach(function (rr) {
      dc.beginPath();
      dc.arc(0, 0, rr, 0, 6.2832);
      dc.strokeStyle = picture ? "rgba(0,0,0,.3)" : "rgba(255,255,255,.07)";
      dc.lineWidth = picture ? 2 : 1.5;
      dc.stroke();
    });
    if (!picture) {
      dc.beginPath();
      dc.arc(0, 0, LR, 0, 6.2832);
      dc.strokeStyle = "rgba(0,0,0,.55)";
      dc.lineWidth = 3;
      dc.stroke();
    }
    dc.beginPath();
    dc.arc(0, 0, R - 1, 0, 6.2832);
    dc.strokeStyle = "rgba(255,255,255,.13)";
    dc.lineWidth = 2;
    dc.stroke();
    // keep the last few: the old and the new cover during a flip, a 33 and a 45
    vinylDiscKeys.push(dk);
    vinylDiscs[dk] = disc;
    while (vinylDiscKeys.length > 4) {
      delete vinylDiscs[vinylDiscKeys.shift()];
    }
  }
  c.save();
  c.translate(cx, cy);
  c.rotate(vinylAngle);
  c.drawImage(disc, -disc.width / 2, -disc.height / 2);
  c.restore();
  // light on the vinyl: two soft fans that stay put while the record turns under them
  var fkey = Math.round(R) + "|" + picture;
  if (vinylFansKey !== fkey) {
    vinylFansKey = fkey;
    var FR = Math.ceil(R);
    vinylFans = document.createElement("canvas");
    vinylFans.width = vinylFans.height = FR * 2;
    var fc = vinylFans.getContext("2d");
    fc.translate(FR, FR);
    [
      [-0.95, -0.55],
      [2.19, 2.59]
    ].forEach(function (w) {
      var g = fc.createRadialGradient(0, 0, R * 0.2, 0, 0, R);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.55, "rgba(255,255,255," + (picture ? 0.12 : 0.075) + ")");
      g.addColorStop(1, "rgba(255,255,255,.02)");
      fc.beginPath();
      fc.moveTo(0, 0);
      fc.arc(0, 0, R - 2, w[0], w[1]);
      fc.closePath();
      fc.fillStyle = g;
      fc.fill();
    });
  }
  c.drawImage(vinylFans, cx - vinylFans.width / 2, cy - vinylFans.height / 2);
  if (vinylSel > 0.02) {
    var hr = R * 0.217 * vinylSel;
    c.beginPath();
    c.arc(cx, cy, hr, 0, 6.2832);
    c.fillStyle = "#18181b";
    c.fill();
    // the 45 adapter: a metal insert with three spokes, it settles in when the record is a 45
    var ad = Math.max(0, (vinylSel - 0.5) * 2),
      as = hr * (1 + (1 - ad) * 0.5);
    c.save();
    c.globalAlpha = ad;
    c.translate(cx, cy);
    c.rotate(vinylAngle);
    var asg = c.createRadialGradient(0, 3 + (1 - ad) * 14, as * 0.8, 0, 3 + (1 - ad) * 14, as * 1.25);
    asg.addColorStop(0, "rgba(0,0,0,.5)");
    asg.addColorStop(1, "rgba(0,0,0,0)");
    c.beginPath();
    c.arc(0, 3 + (1 - ad) * 14, as * 1.25, 0, 6.2832);
    c.fillStyle = asg;
    c.fill();
    var ag = c.createLinearGradient(-as, -as, as, as);
    ag.addColorStop(0, "#d8d9dc");
    ag.addColorStop(0.5, "#8d8e93");
    ag.addColorStop(1, "#c4c5c9");
    c.beginPath();
    c.arc(0, 0, as * 0.97, 0, 6.2832);
    c.fillStyle = ag;
    c.fill();
    for (var sk = 0; sk < 3; sk++) {
      c.save();
      c.rotate(sk * 2.0944);
      c.beginPath();
      c.moveTo(as * 0.3, -as * 0.17);
      c.lineTo(as * 0.78, -as * 0.33);
      c.arc(0, 0, as * 0.78, -0.4, 0.4);
      c.lineTo(as * 0.3, as * 0.17);
      c.closePath();
      c.fillStyle = "#1a1a1d";
      c.fill();
      c.restore();
    }
    c.beginPath();
    c.arc(0, 0, as * 0.97, 0, 6.2832);
    c.strokeStyle = "rgba(255,255,255,.35)";
    c.lineWidth = 1.5;
    c.stroke();
    c.beginPath();
    c.arc(0, 0, as * 0.26, 0, 6.2832);
    c.strokeStyle = "rgba(0,0,0,.35)";
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  }
  var sp = c.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, 10);
  sp.addColorStop(0, "#f4f4f4");
  sp.addColorStop(1, "#7a7a7e");
  c.beginPath();
  c.arc(cx, cy, 9 - vinylSel * 2, 0, 6.2832);
  c.fillStyle = sp;
  c.fill();
  if (flipping) {
    c.fillStyle = "rgba(0,0,0," + 0.5 * (1 - Math.abs(fk)) + ")";
    c.beginPath();
    c.arc(cx, cy, R, 0, 6.2832);
    c.fill();
  }
  c.restore();
  // the arm: parked on its rest when nothing plays, on the groove matching the song's progress otherwise
  var prog = duration ? Math.max(0, Math.min(1, position() / duration)) : 0;
  if (alb) {
    prog = alb.at[alb.i] + prog * (alb.at[alb.i + 1] - alb.at[alb.i]);
  }
  var rest = Math.atan2(pvy + 400 - pvy, pvx + 35 - pvx),
    want = rest,
    down = playing && stateAt > 0 && vinylSpeed > 0.6 && !flipping;
  if (down) {
    // the stylus sits under the cartridge, 34 px past the tube's end and turned 0.38 rad: that point goes on the groove
    var SO = 34,
      LS = Math.sqrt(L * L + SO * SO + 2 * L * SO * Math.cos(0.38)),
      dA = Math.atan2(SO * Math.sin(0.38), L + SO * Math.cos(0.38));
    var r = gOut - (gOut - gIn) * prog,
      dx = cx - pvx,
      dy = cy - pvy,
      d = Math.sqrt(dx * dx + dy * dy);
    var aa = (LS * LS - r * r + d * d) / (2 * d),
      h = Math.sqrt(Math.max(0, LS * LS - aa * aa));
    var bx0 = pvx + (aa * dx) / d,
      by0 = pvy + (aa * dy) / d,
      s1 = [bx0 + (h * dy) / d, by0 - (h * dx) / d],
      s2 = [bx0 - (h * dy) / d, by0 + (h * dx) / d];
    var st = s1[1] > s2[1] ? s1 : s2;
    want = Math.atan2(st[1] - pvy, st[0] - pvx) - dA;
  }
  // it swings over lifted, then lowers; it lifts first, then swings back to its rest
  if (down && Math.abs(want - vinylArm) < 0.01) {
    vinylLift += (0 - vinylLift) * Math.min(1, dt * 2.5);
  }
  if (!down) {
    vinylLift += (1 - vinylLift) * Math.min(1, dt * 3);
    if (vinylLift < 0.9) {
      want = vinylArm;
    }
  }
  vinylArm += (want - vinylArm) * Math.min(1, dt * (down && vinylLift > 0.5 ? 1.5 : 4));
  var ex = pvx + Math.cos(vinylArm) * L,
    ey = pvy + Math.sin(vinylArm) * L,
    bx1 = pvx - Math.cos(vinylArm) * 95,
    by1 = pvy - Math.sin(vinylArm) * 95;
  var off = 8 + vinylLift * 20;
  c.save();
  c.globalAlpha = 0.5 - vinylLift * 0.2;
  c.strokeStyle = "#000";
  c.lineCap = "round";
  c.lineWidth = 12;
  c.beginPath();
  c.moveTo(bx1 + off, by1 + off * 1.3);
  c.lineTo(ex + off, ey + off * 1.3);
  c.stroke();
  c.restore();
  var metal = c.createLinearGradient(pvx - 30, pvy - 30, ex + 30, ey + 30);
  metal.addColorStop(0, "#e2e2e5");
  metal.addColorStop(0.5, "#8e8f94");
  metal.addColorStop(1, "#cfcfd3");
  c.lineCap = "round";
  c.strokeStyle = metal;
  c.lineWidth = 9;
  c.beginPath();
  c.moveTo(bx1, by1);
  c.lineTo(ex, ey);
  c.stroke();
  c.save();
  c.translate(bx1, by1);
  c.rotate(vinylArm);
  var cw = c.createLinearGradient(0, -24, 0, 24);
  cw.addColorStop(0, "#6a6b70");
  cw.addColorStop(0.5, "#2a2b2e");
  cw.addColorStop(1, "#55565b");
  rounded(c, -38, -24, 54, 48, 6);
  c.fillStyle = cw;
  c.fill();
  c.restore();
  c.save();
  c.translate(ex, ey);
  c.rotate(vinylArm + 0.38);
  rounded(c, -6, -17, 50, 34, 4);
  c.fillStyle = "#1d1d20";
  c.fill();
  c.fillStyle = "rgb(" + acc.join(",") + ")";
  c.fillRect(32, -17, 3, 34);
  c.restore();
  var pv = c.createRadialGradient(pvx - 8, pvy - 8, 2, pvx, pvy, 32);
  pv.addColorStop(0, "#ececee");
  pv.addColorStop(1, "#4a4b4f");
  c.beginPath();
  c.arc(pvx, pvy, 26, 0, 6.2832);
  c.fillStyle = pv;
  c.fill();
  // the knobs' metal is in the still layer; only their white marks turn, and the lamp glows when on
  var kx = PX + 110,
    ky = PY + PH - 105,
    kr = 46,
    sx = PX + PW - 130,
    sy = ky;
  c.strokeStyle = "#f4f1ea";
  c.lineWidth = 4;
  c.lineCap = "round";
  [
    [kx, ky, -2.36 + vinylKnob * 1.57],
    [sx, sy, -2.36 + vinylSel * 1.57]
  ].forEach(function (m) {
    c.beginPath();
    c.moveTo(m[0] + Math.cos(m[2]) * kr * 0.25, m[1] + Math.sin(m[2]) * kr * 0.25);
    c.lineTo(m[0] + Math.cos(m[2]) * kr * 0.7, m[1] + Math.sin(m[2]) * kr * 0.7);
    c.stroke();
  });
  var lampOn = vinylKnob > 0.5,
    lx = kx + 92,
    ly = ky + 30;
  if (lampOn) {
    var lg = c.createRadialGradient(lx, ly, 3, lx, ly, 22);
    lg.addColorStop(0, "rgba(255,170,70,.75)");
    lg.addColorStop(1, "rgba(255,170,70,0)");
    c.beginPath();
    c.arc(lx, ly, 22, 0, 6.2832);
    c.fillStyle = lg;
    c.fill();
  }
  c.beginPath();
  c.arc(lx, ly, 6, 0, 6.2832);
  c.fillStyle = lampOn ? "#ffb54a" : "#3a2a1a";
  c.fill();
  c.restore();
  // what is playing, in the margin left of the turntable
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  var tx = 70,
    ty = 470,
    title = String(track.title || "").replace(/\b(Nos?|Op|K|BWV)\. ?(?=\d)/g, "$1.\u00a0");
  c.fillStyle = "#f6f1ea";
  c.font = "600 34px " + VIS_FONT;
  var words = title.split(" "),
    line = "",
    lines = [];
  words.forEach(function (w) {
    var t = line ? line + " " + w : w;
    if (c.measureText(t).width > 360 && line) {
      lines.push(line);
      line = w;
    } else {
      line = t;
    }
  });
  if (line) {
    lines.push(line);
  }
  lines.slice(0, 4).forEach(function (l, i) {
    c.fillText(l, tx, ty + i * 44);
  });
  var ay = ty + Math.min(4, lines.length) * 44 + 6;
  c.fillStyle = "rgba(246,241,234,.66)";
  c.font = "400 26px " + VIS_FONT;
  c.fillText(String(track.artist || "").slice(0, 26), tx, ay);
  c.fillStyle = "rgba(246,241,234,.42)";
  c.font = "400 22px " + VIS_FONT;
  c.fillText(String(track.album || "").slice(0, 30), tx, ay + 34);
}
// the display's name, a moment, when it changes from the remote
// the displays in a row, the current one lit, with the arrows that change it; it shows when the visualizer opens and on left / right
var visToastT = null;
function visToast(ms, cur) {
  var el = $("visToast");
  el.textContent = "";
  var add = function (tagName, cls, text) {
    var x = document.createElement(tagName);
    if (cls) {
      x.className = cls;
    }
    if (text) {
      x.textContent = text;
    }
    el.appendChild(x);
  };
  add("i", "l");
  Object.keys(VIS_MODES).forEach(function (k) {
    add("span", k === (cur || visMode) ? "on" : "", tr(VIS_MODES[k]));
  });
  add("i", "r");
  el.classList.add("on");
  clearTimeout(visToastT);
  visToastT = setTimeout(function () {
    el.classList.remove("on");
  }, ms || 2200);
}
