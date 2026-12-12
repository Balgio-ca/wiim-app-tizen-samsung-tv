// ---- analyzer: segments, fine bars or a curve ----
function anGeo(b) {
  var k = b.h / 420;
  return { k: k, x0: b.x + 96 * k, pitch: (b.w - 136 * k) / VN, top: b.y + 46 * k, H: b.h - 108 * k, rows: 26 };
}
function anStatic(c, b) {
  var g = anGeo(b),
    k = g.k,
    pal = anPal(),
    rowH = g.H / g.rows;
  bezel(c, b, k);
  c.fillStyle = "rgba(0,0,0,.32)";
  rounded(c, b.x, b.y, b.w, b.h, 7 * k);
  c.fill();
  c.font = "300 " + Math.round(17 * k) + "px " + VIS_FONT;
  c.textBaseline = "middle";
  [0, -12, -24, -36, -48].forEach(function (d) {
    var y = g.top + (-d / 48) * g.H;
    c.fillStyle = "rgba(240,226,200,.45)";
    c.textAlign = "right";
    c.fillText(d ? "−" + Math.abs(d) : "0", g.x0 - 20 * k, y);
    c.fillStyle = "rgba(240,226,200,.06)";
    c.fillRect(g.x0 - 10 * k, Math.round(y), g.pitch * VN + 4 * k, 1);
  });
  for (var i = 0; i < VN; i++) {
    if (anStyle === "segments") {
      for (var r = 0; r < g.rows; r++) {
        c.fillStyle = pal[3];
        c.fillRect(Math.round(g.x0 + i * g.pitch), g.top + g.H - (r + 1) * rowH + 2, Math.round(g.pitch - 8 * k), rowH - 4);
      }
    }
    if (VIS_FREQ[i]) {
      c.textAlign = "center";
      c.fillStyle = "rgba(240,226,200,.5)";
      c.fillText(VIS_FREQ[i], g.x0 + i * g.pitch + (g.pitch - 8 * k) / 2, g.top + g.H + 26 * k);
    }
  }
  c.fillStyle = "rgba(240,226,200,.45)";
  c.font = "400 " + Math.round(15 * k) + "px " + VIS_FONT;
  spaced(c, "dB", g.x0 - 20 * k, b.y + 22 * k, 2, "right");
  spaced(c, "Hz", g.x0 - 20 * k, g.top + g.H + 26 * k, 2, "right");
}
function anDynamic(c, b, now) {
  var g = anGeo(b),
    k = g.k,
    pal = anPal(),
    rowH = g.H / g.rows,
    base = g.top + g.H,
    i;
  if (anStyle === "courbe") {
    var pts = [];
    for (i = 0; i < VN; i++) {
      pts.push([g.x0 + i * g.pitch + (g.pitch - 8 * k) / 2, base - visS[i] * g.H]);
    }
    var path = function () {
      c.moveTo(pts[0][0], pts[0][1]);
      for (i = 1; i < VN; i++) {
        var mx = (pts[i - 1][0] + pts[i][0]) / 2,
          my = (pts[i - 1][1] + pts[i][1]) / 2;
        c.quadraticCurveTo(pts[i - 1][0], pts[i - 1][1], mx, my);
      }
      c.lineTo(pts[VN - 1][0], pts[VN - 1][1]);
    };
    var fill = c.createLinearGradient(0, g.top, 0, base);
    fill.addColorStop(0, pal[0]);
    fill.addColorStop(1, "rgba(0,0,0,0)");
    c.save();
    c.globalAlpha = 0.28;
    c.fillStyle = fill;
    c.beginPath();
    path();
    c.lineTo(pts[VN - 1][0], base);
    c.lineTo(pts[0][0], base);
    c.closePath();
    c.fill();
    c.restore();
    c.strokeStyle = pal[0];
    c.lineWidth = 2.5 * k;
    c.lineJoin = "round";
    c.beginPath();
    path();
    c.stroke();
    return;
  }
  for (i = 0; i < VN; i++) {
    var x = Math.round(g.x0 + i * g.pitch),
      w = Math.round(g.pitch - 8 * k);
    if (anStyle === "barres") {
      var bw = Math.max(3, Math.round(w * 0.5)),
        bx = x + Math.round((w - bw) / 2),
        h = visS[i] * g.H,
        gr = c.createLinearGradient(0, base - g.H, 0, base);
      gr.addColorStop(0, pal[2]);
      gr.addColorStop(0.35, pal[1]);
      gr.addColorStop(1, pal[0]);
      c.fillStyle = gr;
      c.fillRect(bx, base - h, bw, h);
      if (visPk[i] > 0.02) {
        c.fillStyle = "rgba(255,240,215,.85)";
        c.fillRect(bx, Math.round(base - visPk[i] * g.H) - 2, bw, 2);
      }
      continue;
    }
    var lit = Math.round(visS[i] * g.rows);
    for (var r = 0; r < lit; r++) {
      c.fillStyle = r >= g.rows - 4 ? pal[2] : r >= g.rows - 9 ? pal[1] : pal[0];
      c.fillRect(x, base - (r + 1) * rowH + 2, w, rowH - 4);
    }
    var pr = Math.min(g.rows - 1, Math.round(visPk[i] * g.rows));
    if (visPk[i] > 0.02 && pr >= lit) {
      c.fillStyle = "rgba(255,236,205,.9)";
      c.fillRect(x, base - (pr + 1) * rowH + 2, w, rowH - 4);
    }
  }
}

// ---- ridges: the spectrum's recent history as stacked lines, calm and monochrome ----
// the lines glide up continuously between two snapshots, and each line is a smooth curve
var ridgeCard = 0,
  ridge = [];
// ---- dancing peaks: nothing scrolls; the front line bounces with the music and each line behind echoes it ----
var embers = [],
  ridgeBeat = 0;
function rgbOf(cs) {
  if (cs.indexOf("rgb") === 0) {
    return cs
      .replace(/rgba?\(|\)/g, "")
      .split(",")
      .slice(0, 3)
      .map(Number);
  }
  return [parseInt(cs.substr(1, 2), 16), parseInt(cs.substr(3, 2), 16), parseInt(cs.substr(5, 2), 16)];
}
// a mountain range drawn from the spectrum: the bass on the left, the treble on the right, one sharp crest per band.
// the front range follows the music quickly; each range behind is the same range a moment earlier, so the crests ripple back
var peakF = new Float32Array(VN),
  PR = 9;
function ridgeDynamic(c, b, now) {
  var i, j, m;
  var beat = visBeatAt > ridgeBeat;
  if (beat) {
    ridgeBeat = visBeatAt;
  }
  // quick up, a little slower down: crests jump with the music and do not flicker
  var energy = 0;
  for (i = 0; i < VN; i++) {
    var t = visT[i];
    peakF[i] += (t - peakF[i]) * (t > peakF[i] ? 0.55 : 0.16);
    energy += peakF[i] / VN;
  }
  if (ridge.length !== PR) {
    ridge = [];
    for (i = 0; i < PR; i++) {
      ridge.push(Float32Array.from(peakF));
    }
  }
  var F = PR - 1;
  for (i = 0; i < VN; i++) {
    ridge[F][i] = peakF[i];
  }
  for (m = F - 1; m >= 0; m--) {
    for (i = 0; i < VN; i++) {
      ridge[m][i] += (ridge[m + 1][i] * 0.92 - ridge[m][i]) * 0.3;
    }
  }
  var pal = anPal(),
    cFront = anColor === "pochette" ? visAccent : rgbOf(pal[0]),
    cFar = anColor === "pochette" ? visAccent2 : rgbOf(pal[2]);
  var top = 250,
    bottom = 1010,
    gap = (bottom - top) / PR,
    amp = 230;
  c.save();
  c.translate(960, top + (bottom - top) * 0.55);
  c.scale(1, 0.32);
  var glow = c.createRadialGradient(0, 0, 0, 0, 0, 1000);
  glow.addColorStop(0, "rgba(" + cFront.join(",") + "," + (0.07 + energy * 0.14).toFixed(3) + ")");
  glow.addColorStop(1, "rgba(" + cFront.join(",") + ",0)");
  c.fillStyle = glow;
  c.fillRect(-1000, -1000, 2000, 2000);
  c.restore();
  ridgeCard += (($("visual").classList.contains("show") || $("visual").classList.contains("barup") ? 1 : 0) - ridgeCard) * 0.04;
  c.lineJoin = "round";
  c.lineCap = "round";
  var front = null;
  for (var n = 0; n < PR; n++) {
    var row = ridge[n],
      d = (n + 1) / PR,
      y0 = top + (n + 1) * gap,
      pts = [];
    var a2 = amp * (0.45 + 0.55 * d);
    // the spectrum, smoothed between bands, raised to a power so the loud bands stand up as crests and the rest lies low
    var P = 150;
    for (j = 0; j <= P; j++) {
      var u = j / P,
        pos = u * (VN - 1),
        ii = Math.floor(pos),
        f = pos - ii;
      var q0 = row[Math.max(0, ii - 1)],
        q1 = row[ii],
        q2 = row[Math.min(VN - 1, ii + 1)],
        q3 = row[Math.min(VN - 1, ii + 2)];
      var v = 0.5 * (2 * q1 + (-q0 + q2) * f + (2 * q0 - 5 * q1 + 4 * q2 - q3) * f * f + (-q0 + 3 * q1 - 3 * q2 + q3) * f * f * f);
      var e1 = Math.min(1, Math.min(u, 1 - u) / 0.06),
        edge = e1 * e1 * (3 - 2 * e1);
      pts.push([u * 1920, y0 - Math.pow(Math.max(0, v), 1.8) * a2 * 1.4 * edge]);
    }
    if (n === F) {
      front = pts;
    }
    var curve = function () {
      c.moveTo(pts[0][0], pts[0][1]);
      for (j = 1; j < pts.length - 1; j++) {
        c.quadraticCurveTo(pts[j][0], pts[j][1], (pts[j][0] + pts[j + 1][0]) / 2, (pts[j][1] + pts[j + 1][1]) / 2);
      }
      c.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    };
    var col = [0, 1, 2].map(function (k) {
      return Math.round(cFar[k] + (cFront[k] - cFar[k]) * d);
    });
    var deep = [0, 1, 2].map(function (k) {
      return Math.round(col[k] * (0.07 + 0.12 * (1 - d)));
    });
    c.beginPath();
    curve();
    c.lineTo(1920, 1080);
    c.lineTo(0, 1080);
    c.closePath();
    c.fillStyle = "rgba(" + deep.join(",") + ",0.94)";
    c.fill();
    c.beginPath();
    curve();
    c.save();
    c.shadowColor = "rgba(" + col.join(",") + ",.6)";
    c.shadowBlur = 6 + 14 * d;
    c.strokeStyle = "rgba(" + col.join(",") + "," + (0.3 + 0.65 * d).toFixed(3) + ")";
    c.lineWidth = 1.5 + 1.5 * d;
    c.stroke();
    c.restore();
  }
  var top2 = top,
    RN2 = PR,
    gap2 = gap;
  // on a beat, a few sparks lift from the highest peaks and drift up, fading out
  if (beat && front && embers.length < 36) {
    for (var spark = 0; spark < 3; spark++) {
      var best = 4 + Math.floor(Math.random() * (front.length - 8)),
        k2;
      for (k2 = 0; k2 < 6; k2++) {
        var o = 4 + Math.floor(Math.random() * (front.length - 8));
        if (front[o][1] < front[best][1]) {
          best = o;
        }
      }
      if (front[best][1] < top2 + RN2 * gap2 - 40) {
        embers.push({
          x: front[best][0],
          y: front[best][1] - 4,
          vx: (Math.random() - 0.5) * 0.3,
          vy: -0.4 - Math.random() * 0.5,
          at: now,
          life: 2200 + Math.random() * 1600,
          r: 1.4 + Math.random() * 1.6
        });
      }
    }
  }
  embers = embers.filter(function (e) {
    return now - e.at < e.life;
  });
  embers.forEach(function (e) {
    var age = (now - e.at) / e.life,
      al = Math.sin(age * Math.PI) * 0.55;
    e.x += e.vx;
    e.y += e.vy;
    e.vy *= 0.995;
    c.beginPath();
    c.arc(e.x, e.y, e.r, 0, 6.283);
    c.fillStyle = "rgba(" + cFront.join(",") + "," + al.toFixed(3) + ")";
    c.fill();
  });
  if (ridgeCard > 0.01) {
    var fade = c.createLinearGradient(0, 560, 0, 860);
    fade.addColorStop(0, "rgba(0,0,0,0)");
    fade.addColorStop(1, "rgba(0,0,0," + (0.97 * ridgeCard).toFixed(3) + ")");
    c.save();
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = fade;
    c.fillRect(0, 560, 1920, 520);
    c.restore();
  }
}
