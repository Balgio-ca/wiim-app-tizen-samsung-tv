// ---- the visualizer: the cover in a slow halo of light drawn from its own colors ----
var HN = 180,
  haloS = new Float32Array(VN);
var haloMix = 0,
  haloTurn = 0,
  haloSrc = "",
  haloOld = null,
  haloAt = 0;
function haloDynamic(c, now) {
  var full = cardMode === "jamais",
    cx = 960,
    cy = full ? 540 : 470,
    side = full ? 440 : 380,
    R0 = side * 0.5 * 1.32 + 6,
    i;
  var low = 0,
    high = 0;
  for (i = 0; i < VN; i++) {
    haloS[i] += (visS[i] - haloS[i]) * 0.14;
    if (i < 10) {
      low += haloS[i];
    } else if (i > 18) {
      high += haloS[i];
    }
  }
  low /= 10;
  high /= 12;
  // the colors slide between the cover's two colors: bass leans to the first, cymbals and voices to the second
  haloMix += (high / (low + high + 0.001) - haloMix) * 0.02;
  haloTurn += 0.0006 + low * 0.002; // the ring turns slowly, a little faster when the bass is strong
  var mixC = function (t) {
    t = Math.max(0, Math.min(1, t));
    return [0, 1, 2].map(function (k) {
      return Math.round(visAccent[k] + (visAccent2[k] - visAccent[k]) * t);
    });
  };
  var rgba = function (c3, al) {
    return "rgba(" + c3[0] + "," + c3[1] + "," + c3[2] + "," + al.toFixed(3) + ")";
  };
  var gc = mixC(haloMix),
    energy = (low + high) / 2;
  var glow = c.createRadialGradient(cx, cy, R0 * 0.7, cx, cy, R0 + 380);
  glow.addColorStop(0, rgba(gc, 0.1 + energy * 0.16));
  glow.addColorStop(1, rgba(gc, 0));
  c.fillStyle = glow;
  c.fillRect(0, 0, 1920, 1080);
  c.lineCap = "round";
  c.lineWidth = 2.4;
  for (var r = 0; r < HN; r++) {
    var half = r < HN / 2 ? r : HN - 1 - r,
      pos = (half / (HN / 2 - 1)) * (VN - 1),
      j = Math.floor(pos),
      fr = pos - j;
    var v = haloS[j] * (1 - fr) + haloS[Math.min(VN - 1, j + 1)] * fr,
      a = (r / HN) * Math.PI * 2 - Math.PI / 2 + haloTurn,
      len = 4 + v * 124;
    // each ray takes its color from where it sits around the ring and from the music's balance
    var t = 0.5 + 0.5 * Math.sin((r / HN) * Math.PI * 2 + haloTurn * 3) * 0.6 + (haloMix - 0.5) * 0.8;
    c.strokeStyle = rgba(mixC(t), 0.3 + v * 0.66);
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * R0, cy + Math.sin(a) * R0);
    c.lineTo(cx + Math.cos(a) * (R0 + len), cy + Math.sin(a) * (R0 + len));
    c.stroke();
  }
  c.strokeStyle = rgba(gc, 0.18);
  c.lineWidth = 1;
  c.beginPath();
  c.arc(cx, cy, R0 - 10, 0, Math.PI * 2);
  c.stroke();
  var img = $("cover"),
    has = img && img.src && !img.classList.contains("gone") && img.naturalWidth > 0,
    x = cx - side / 2,
    y = cy - side / 2;
  if (has && img.src !== haloSrc) {
    if (haloSrc && fadeNow()) {
      haloOld = new Image();
      haloOld.src = haloSrc;
      haloAt = now;
    }
    haloSrc = img.src;
  }
  var mixT = haloOld && fadeMs ? Math.min(1, (now - haloAt) / fadeMs) : 1;
  if (mixT >= 1) {
    haloOld = null;
  }
  c.save();
  c.shadowColor = "rgba(0,0,0,.6)";
  c.shadowBlur = 70;
  c.shadowOffsetY = 26;
  rounded(c, x, y, side, side, 12);
  c.fillStyle = "#151413";
  c.fill();
  c.restore();
  c.save();
  rounded(c, x, y, side, side, 12);
  c.clip();
  try {
    if (haloOld && haloOld.naturalWidth) {
      c.drawImage(haloOld, x, y, side, side);
    }
    if (has) {
      c.globalAlpha = haloOld ? ease(mixT) : 1;
      c.drawImage(img, x, y, side, side);
      c.globalAlpha = 1;
    }
  } catch (e) {
    /* not ready */
  }
  c.restore();
  if (full) {
    return;
  }
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.fillStyle = "#f6f1ea";
  c.font = "600 46px " + VIS_FONT;
  c.fillText(String(track.title || "").slice(0, 60), cx, 868);
  c.fillStyle = "rgba(246,241,234,.62)";
  c.font = "400 30px " + VIS_FONT;
  c.fillText(String(track.artist || "").slice(0, 70), cx, 916);
}
