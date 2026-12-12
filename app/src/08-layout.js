// ---- layout: one region for the chosen display, larger when the card is never shown ----
function visRegion() {
  return cardMode === "jamais" ? { x: 120, y: 120, w: 1680, h: 820 } : { x: 170, y: 150, w: 1580, h: 470 };
}
function visStereo() {
  return Date.now() - visStereoAt < 3000;
}
function visBoxes() {
  var R = visRegion(),
    vw,
    vh;
  if (visMode === "vu" && visStereo()) {
    // two meters side by side, left and right
    var gap = 60;
    vh = Math.min(R.h, (R.w - gap) / 2 / 1.5714);
    vw = vh * 1.5714;
    var x0 = R.x + (R.w - vw * 2 - gap) / 2,
      y0 = R.y + (R.h - vh) / 2 + (vh * (86 / 420)) / 2;
    return { vu: { x: x0, y: y0, w: vw, h: vh, ch: "L" }, vu2: { x: x0 + vw + gap, y: y0, w: vw, h: vh, ch: "R" } };
  }
  if (visMode === "vu") {
    vh = R.h;
    vw = vh * 1.5714;
    return { vu: { x: R.x + (R.w - vw) / 2, y: R.y + (vh * (86 / 420)) / 2, w: vw, h: vh } };
  }
  if (visMode === "halo") {
    return { halo: true };
  }
  if (visMode === "vinyle") {
    return { vinyl: true };
  }
  if (visMode === "cretes") {
    return { cretes: { x: 0, y: 0, w: 1920, h: 1080 } };
  }
  var o = {};
  o[visMode === "analyseur" ? "an" : visMode] = { x: R.x, y: R.y, w: R.w, h: R.h };
  return o;
}
var VIS_FONT = '"SamsungOne", "Samsung Sans", "Helvetica Neue", Arial, sans-serif';
function spaced(c, text, x, y, gap, align) {
  // the TV's canvas has no letter-spacing: letters are placed one by one
  var w = 0,
    i;
  for (i = 0; i < text.length; i++) {
    w += c.measureText(text[i]).width + (i < text.length - 1 ? gap : 0);
  }
  var cx = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  c.textAlign = "left";
  for (i = 0; i < text.length; i++) {
    c.fillText(text[i], cx, y);
    cx += c.measureText(text[i]).width + gap;
  }
}
function rounded(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function bezel(c, b, k) {
  // smoked glass in a thin frame: a colored background still shows through
  var g = c.createLinearGradient(0, b.y, 0, b.y + b.h),
    m = 12 * k;
  g.addColorStop(0, "rgba(255,246,230,.10)");
  g.addColorStop(0.5, "rgba(255,246,230,.04)");
  g.addColorStop(1, "rgba(255,246,230,.08)");
  c.fillStyle = g;
  rounded(c, b.x - m, b.y - m, b.w + 2 * m, b.h + 2 * m, 18 * k);
  c.fill();
  c.strokeStyle = "rgba(255,246,230,.14)";
  c.lineWidth = 1;
  c.stroke();
}
