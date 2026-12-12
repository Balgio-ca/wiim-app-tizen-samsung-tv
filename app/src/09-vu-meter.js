// ---- VU meter (drawn for a 660 x 420 face, scaled to its box) ----
function vuGeo(b) {
  var k = b.h / 420;
  return { k: k, px: b.x + b.w / 2, py: b.y + 436 * k, R: 316 * k, lip: b.y + 334 * k };
}
function vuStatic(c, b) {
  var g = vuGeo(b),
    k = g.k,
    th = VU_THEME[vuColor],
    P = function (r, a) {
      return [g.px + Math.cos(a) * r, g.py + Math.sin(a) * r];
    };
  var fb = { x: b.x, y: b.y, w: b.w, h: g.lip - b.y };
  bezel(c, fb, k);
  c.save();
  rounded(c, fb.x, fb.y, fb.w, fb.h, 7 * k);
  c.clip();
  var f = c.createRadialGradient(g.px, b.y + 330 * k, 40 * k, g.px, b.y + 200 * k, 520 * k);
  f.addColorStop(0, th.f[0]);
  f.addColorStop(0.55, th.f[1]);
  f.addColorStop(1, th.f[2]);
  c.fillStyle = f;
  c.fillRect(b.x, b.y, b.w, b.h);
  c.strokeStyle = th.sub;
  c.lineWidth = 1.5 * k;
  c.beginPath();
  c.arc(g.px, g.py, g.R - 62 * k, vuAngle(-20) - Math.PI / 2, vuAngle(0) - Math.PI / 2);
  c.stroke();
  c.fillStyle = th.sub;
  c.font = "300 " + Math.round(17 * k) + "px " + VIS_FONT;
  c.textBaseline = "middle";
  c.textAlign = "center";
  [20, 40, 60, 80, 100].forEach(function (p) {
    var a = vuAngle(20 * Math.log10(p / 100)) - Math.PI / 2,
      p1 = P(g.R - 62 * k, a),
      p2 = P(g.R - 71 * k, a),
      t = P(g.R - 88 * k, a);
    c.beginPath();
    c.moveTo(p1[0], p1[1]);
    c.lineTo(p2[0], p2[1]);
    c.stroke();
    c.fillText(String(p), t[0], t[1]);
  });
  c.strokeStyle = th.ink;
  c.lineWidth = 2.5 * k;
  c.beginPath();
  c.arc(g.px, g.py, g.R, vuAngle(-20) - Math.PI / 2, vuAngle(0) - Math.PI / 2);
  c.stroke();
  c.strokeStyle = th.red;
  c.lineWidth = 9 * k;
  c.beginPath();
  c.arc(g.px, g.py, g.R + 3.5 * k, vuAngle(0) - Math.PI / 2, vuAngle(3) - Math.PI / 2);
  c.stroke();
  [-15, -9, -8, -6, -4, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5].forEach(function (d) {
    var a = vuAngle(d) - Math.PI / 2,
      p1 = P(g.R, a),
      p2 = P(g.R + 10 * k, a);
    c.strokeStyle = d > 0 ? th.red : th.ink;
    c.lineWidth = 1.5 * k;
    c.beginPath();
    c.moveTo(p1[0], p1[1]);
    c.lineTo(p2[0], p2[1]);
    c.stroke();
  });
  c.font = "400 " + Math.round(26 * k) + "px " + VIS_FONT;
  [-20, -10, -7, -5, -3, -2, -1, 0, 1, 2, 3].forEach(function (d) {
    var a = vuAngle(d) - Math.PI / 2,
      p1 = P(g.R, a),
      p2 = P(g.R + 20 * k, a),
      t = P(g.R + 44 * k, a);
    c.strokeStyle = c.fillStyle = d > 0 ? th.red : th.ink;
    c.lineWidth = 2.5 * k;
    c.beginPath();
    c.moveTo(p1[0], p1[1]);
    c.lineTo(p2[0], p2[1]);
    c.stroke();
    c.fillText(String(Math.abs(d)), t[0], t[1]);
  });
  c.font = "300 " + Math.round(30 * k) + "px " + VIS_FONT;
  var e1 = P(g.R + 10 * k, vuAngle(-20) - Math.PI / 2 - 0.09),
    e2 = P(g.R + 10 * k, vuAngle(3) - Math.PI / 2 + 0.09);
  c.fillStyle = th.ink;
  c.fillText("−", e1[0], e1[1]);
  c.fillStyle = th.red;
  c.fillText("+", e2[0], e2[1]);
  c.fillStyle = th.ink;
  c.font = "300 " + Math.round(50 * k) + "px " + VIS_FONT;
  spaced(c, "VU", g.px, b.y + 292 * k, 8 * k, "center");
  c.fillStyle = th.sub;
  c.font = "400 " + Math.round(14 * k) + "px " + VIS_FONT;
  spaced(c, "PEAK", b.x + b.w - 66 * k, b.y + 34 * k, 3 * k, "center");
  if (b.ch) {
    c.fillStyle = th.ink;
    c.font = "400 " + Math.round(26 * k) + "px " + VIS_FONT;
    spaced(c, b.ch, b.x + 66 * k, b.y + 40 * k, 0, "center");
  }
  c.restore();
}
function vuDynamic(c, b, stale, m, vu, pk) {
  var g = vuGeo(b),
    k = g.k,
    th = VU_THEME[vuColor],
    a;
  if (vuBall === "ppm") {
    // a peak meter: it rises almost at once and falls back about 20 dB in 1.7 s
    var tp = stale ? -21 : pk;
    m.n = tp > m.n ? m.n + (tp - m.n) * 0.6 : Math.max(tp, m.n - 0.2);
    a = Math.max(vuAngle(-20) - 0.04, Math.min(vuAngle(3) + 0.05, vuAngle(m.n)));
  } else {
    // a VU: a damped needle that takes about 300 ms to reach the level
    var target = stale ? -21 : vu;
    m.v += (vuAngle(target) - vuAngle(m.n)) * 0.05;
    m.v *= 0.8;
    a = Math.max(vuAngle(-20) - 0.04, Math.min(vuAngle(3) + 0.05, vuAngle(m.n) + m.v));
    m.n = angleToDb(a);
  }
  c.save();
  rounded(c, b.x, b.y, b.w, g.lip - b.y, 7 * k);
  c.clip();
  var na = a - Math.PI / 2,
    L = g.R + 16 * k;
  c.strokeStyle = "rgba(0,0,0,.16)";
  c.lineWidth = 3 * k;
  c.beginPath();
  c.moveTo(g.px + 6 * k, g.py + 4 * k);
  c.lineTo(g.px + 6 * k + Math.cos(na) * L, g.py + 4 * k + Math.sin(na) * L);
  c.stroke();
  c.strokeStyle = th.needle;
  c.lineWidth = 2.2 * k;
  c.beginPath();
  c.moveTo(g.px, g.py);
  c.lineTo(g.px + Math.cos(na) * L, g.py + Math.sin(na) * L);
  c.stroke();
  // the peak lamp glows softly, it never flashes
  m.led = Math.max(0, m.led - 0.012);
  var lx = b.x + b.w - 66 * k,
    ly = b.y + 64 * k,
    glow = Math.min(1, m.led * 1.2),
    lg = c.createRadialGradient(lx, ly, 0, lx, ly, 16 * k);
  lg.addColorStop(0, "rgba(255," + Math.round(120 + 80 * glow) + ",80," + (0.3 + glow * 0.55) + ")");
  lg.addColorStop(0.4, "rgba(170,40,25," + (0.45 + glow * 0.3) + ")");
  lg.addColorStop(1, "rgba(170,40,25,0)");
  c.fillStyle = lg;
  c.beginPath();
  c.arc(lx, ly, 16 * k, 0, Math.PI * 2);
  c.fill();
  // a thin shadow line where the face meets the frame, nothing darker
  c.fillStyle = "rgba(0,0,0,.18)";
  c.fillRect(b.x, g.lip - 2, b.w, 2);
  var glass = c.createLinearGradient(b.x, b.y, b.x + b.w * 0.7, b.y + b.h);
  glass.addColorStop(0, "rgba(255,255,255," + th.glass + ")");
  glass.addColorStop(0.4, "rgba(255,255,255,.02)");
  glass.addColorStop(0.41, "rgba(255,255,255,0)");
  c.fillStyle = glass;
  c.fillRect(b.x, b.y, b.w, b.h);
  c.restore();
}
