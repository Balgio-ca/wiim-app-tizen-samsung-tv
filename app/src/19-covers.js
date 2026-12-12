// ---- covers prepared ahead: the picture and its blurred background are ready before anything changes ----
var coverCache = {},
  coverKeys = [];
function prepCover(raw, done) {
  var c = coverCache[raw];
  if (c && c.ready) {
    if (done) {
      done(c);
    }
    return;
  }
  if (c) {
    if (done) {
      c.wait.push(done);
    }
    return;
  }
  c = coverCache[raw] = { ready: false, img: null, back: null, big: "", wait: done ? [done] : [] };
  coverKeys.push(raw);
  if (coverKeys.length > 8) {
    delete coverCache[coverKeys.shift()];
  }
  var finish = function (img) {
    c.ready = true;
    c.img = img;
    c.back = document.createElement("canvas");
    c.back.width = BW;
    c.back.height = BH;
    backRender(img, c.back.getContext("2d"));
    var big = img && large(raw);
    if (big) {
      var hd = new Image();
      hd.onload = function () {
        c.big = big;
        if (coverUrl === raw) {
          $("cover").src = big;
        }
      };
      hd.src = big;
    }
    c.wait.splice(0).forEach(function (f) {
      f(c);
    });
  };
  if (!/^(https?:|data:image\/)/.test(raw)) {
    finish(null);
    return;
  }
  var img = new Image(),
    https = raw.indexOf("https:") === 0,
    // the demo on the website has no server: its covers load directly, from a host that allows it
    isProxy = https && !testHooks;
  if (https) {
    img.crossOrigin = "anonymous";
  }
  img.onload = function () {
    finish(img);
  };
  img.onerror = function () {
    finish(null);
  };
  img.src = isProxy ? SERVER + "/proxy-art?url=" + encodeURIComponent(raw) : raw;
}
function showCover(raw) {
  var c = coverCache[raw];
  if (raw === coverUrl || !c || !c.ready) {
    return;
  }
  coverUrl = raw;
  if (!c.img) {
    $("cover").classList.add("gone");
    backFade(c.back);
    return;
  }
  var src = c.big || c.img.src;
  if ($("cover").classList.contains("gone")) {
    $("cover").src = src;
  } else {
    swapPic($("cover"), src);
  }
  $("cover").classList.remove("gone");
  backFade(c.back);
}
function setCover(raw) {
  prepCover(raw, function () {
    if (track.pic === raw) {
      showCover(raw);
    }
  });
}

// the title fades out and back in while the cover crossfades: both change in the same moment
var infoFade = 0;
function infoSwap(apply) {
  var fadeMs = fadeNow(),
    box = $("info"),
    id = ++infoFade;
  if (!fadeMs) {
    box.style.transition = "none";
    box.style.opacity = "";
    apply();
    return;
  }
  var half = Math.min(1200, fadeMs / 2);
  box.style.transition = "opacity " + half + "ms ease-in";
  box.style.opacity = "0";
  setTimeout(function () {
    if (id !== infoFade) {
      return;
    }
    apply();
    box.style.transition = "opacity " + half + "ms ease-out";
    box.style.opacity = "1";
  }, half);
}
