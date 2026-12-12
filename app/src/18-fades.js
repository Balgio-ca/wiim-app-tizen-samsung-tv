// ---- fades: covers, backgrounds and colors change smoothly; the length is a setting ----
var FADES = { 0: "Aucun", 1000: "Court, 1 s", 2500: "Moyen, 2,5 s", 5000: "Long, 5 s", 10000: "Très long, 10 s" };
var fadeMs = FADES[store("fadeMs")] ? Number(store("fadeMs")) : 2500;
// a song picked or skipped changes at once, unless "fade on a picked song" is on; cutUntil covers that change
var fadePick = store("fadePick") === "1",
  cutUntil = 0;
function fadeNow() {
  return Date.now() < cutUntil ? 0 : fadeMs;
}
var ease = function (t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
};
// a picture crossfades: the old one stays on top as a copy and fades away once the new one is ready
function swapPic(el, src) {
  var old = el.getAttribute("src");
  // the copy goes right after the picture, in the same box, so it stays in the same layer as the picture
  var fadeMs = fadeNow();
  if (!fadeMs || !old || el.classList.contains("gone") || !el.offsetParent || el.offsetParent !== el.parentNode || !el.offsetWidth) {
    el.src = src;
    return;
  }
  var host = el.parentNode,
    cs = getComputedStyle(el),
    g = document.createElement("img");
  g.src = old;
  g.setAttribute(
    "style",
    "position:absolute;pointer-events:none;margin:0;left:" +
      el.offsetLeft +
      "px;top:" +
      el.offsetTop +
      "px;width:" +
      el.offsetWidth +
      "px;height:" +
      el.offsetHeight +
      "px;object-fit:" +
      cs.objectFit +
      ";border-radius:" +
      cs.borderRadius +
      ";transform:" +
      cs.transform +
      ";transition:opacity " +
      fadeMs +
      "ms ease-in-out;opacity:1"
  );
  host.insertBefore(g, el.nextSibling);
  var go = function () {
    setTimeout(function () {
      g.style.opacity = "0";
    }, 30);
    setTimeout(function () {
      if (g.parentNode) {
        g.parentNode.removeChild(g);
      }
    }, fadeMs + 200);
  };
  el.onload = function () {
    el.onload = null;
    go();
  };
  el.src = src;
  setTimeout(function () {
    if (el.onload) {
      el.onload = null;
      go();
    }
  }, 2500);
}
// the blurred background: the new one is drawn aside, then blended over the old one
var backFadeId = 0;
function backFade(next) {
  var fadeMs = fadeNow(),
    id = ++backFadeId,
    cv = $("backdrop"),
    ctx = cv.getContext("2d"),
    prev = document.createElement("canvas"),
    t0 = Date.now();
  prev.width = BW;
  prev.height = BH;
  prev.getContext("2d").drawImage(cv, 0, 0);
  var follow = function () {
    if (ambientOn) {
      var a = $("ambientBack").getContext("2d");
      a.clearRect(0, 0, BW, BH);
      a.drawImage(cv, 0, 0);
    }
    if (visOn) {
      var v = $("visBack").getContext("2d");
      v.clearRect(0, 0, BW, BH);
      v.drawImage(cv, 0, 0);
    }
  };
  var step = function () {
    if (id !== backFadeId) {
      return;
    }
    var t = fadeMs ? Math.min(1, (Date.now() - t0) / fadeMs) : 1;
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, BW, BH);
    ctx.drawImage(prev, 0, 0);
    ctx.globalAlpha = ease(t);
    ctx.drawImage(next, 0, 0);
    ctx.globalAlpha = 1;
    follow();
    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      backCount++;
    }
  };
  step();
}
function backdrop(img) {
  var outC = document.createElement("canvas");
  outC.width = BW;
  outC.height = BH;
  backRender(img, outC.getContext("2d"));
  backFade(outC);
}
function backRender(img, ctx) {
  if (!img || !img.naturalWidth) {
    return;
  }
  var ih = img.naturalHeight,
    iw = img.naturalWidth,
    ph = Math.min(ih, (iw * BH) / BW);
  // a new working canvas each time: one unreadable cover must not spoil the next ones
  var work = document.createElement("canvas"),
    w = work.getContext("2d"),
    d = null;
  work.width = BW;
  work.height = BH;
  w.imageSmoothingQuality = "high";
  w.drawImage(img, 0, (ih - ph) / 2, iw, ph, 0, 0, BW, BH);
  try {
    d = w.getImageData(0, 0, BW, BH);
  } catch (e) {
    d = null;
  }
  if (!d) {
    // cover from another site: the browser blurs it, drawn a little larger to hide the edges
    ctx.filter = "blur(" + BR * 1.2 + "px)";
    if (String(ctx.filter).indexOf("blur") === 0) {
      ctx.drawImage(work, -60, -34, BW + 120, BH + 68);
    }
    ctx.filter = "none";
    ctx.fillStyle = "rgba(8, 9, 11, .55)";
    ctx.fillRect(0, 0, BW, BH);
    return;
  }
  var n = BW * BH,
    a = new Float32Array(n * 3),
    b = new Float32Array(n * 3),
    k;
  for (k = 0; k < n; k++) {
    a[k * 3] = d.data[k * 4];
    a[k * 3 + 1] = d.data[k * 4 + 1];
    a[k * 3 + 2] = d.data[k * 4 + 2];
  }
  for (k = 0; k < 3; k++) {
    boxPass(a, b, BW, BH, BR);
    boxPass(b, a, BH, BW, BR);
  }
  // same overall light for every cover: dark ones are lifted, bright ones held back for the white text
  var mean = 0,
    luma = function (p) {
      return 0.2126 * a[p] + 0.7152 * a[p + 1] + 0.0722 * a[p + 2];
    };
  for (k = 0; k < n; k += 7) {
    mean += luma(k * 3);
  }
  mean /= Math.ceil(n / 7);
  var gain = Math.max(0.4, Math.min(2.6, TARGET / Math.max(1, mean)));
  for (k = 0; k < n; k++) {
    var p = k * 3,
      q = k * 4,
      l = luma(p),
      out = l * gain;
    // soft ceiling, so that light areas keep their shape
    if (out > KNEE) {
      out = KNEE + (CEIL - KNEE) * (1 - Math.exp(-(out - KNEE) / (CEIL - KNEE)));
    }
    var f = l > 0.5 ? out / l : 0,
      grain = (Math.random() + Math.random() - 1) * 1.6;
    for (var ch = 0; ch < 3; ch++) {
      d.data[q + ch] = out + (a[p + ch] * f - out) * SAT + grain;
    }
    d.data[q + 3] = 255;
  }
  ctx.putImageData(d, 0, 0);
}
var backCount = 0,
  backShown = -1;

function large(url) {
  if (/^https:\/\/static\.qobuz\.com\/.*_600\.jpg$/.test(url)) {
    return url.replace(/_600\.jpg$/, "_max.jpg");
  }
  if (/^https:\/\/resources\.tidal\.com\/.*\/(640x640|320x320)\.jpg$/.test(url)) {
    return url.replace(/(640x640|320x320)\.jpg$/, "1280x1280.jpg");
  }
  return "";
}
