// ---- fireplace view: a 4K fire loop behind what is playing; any arrow, OK or Back leaves it ----
// the fire video and crackle are streamed from the NAS (container wiim-fire, port 8097)
var FIRE_BASE = "http://" + (HOST || "127.0.0.1") + ":8097";
var FIRE_VOL = { "0": 0, "1": 0.25, "2": 0.5, "3": 1 },
  FIRE_VOL_NAME = { "0": "Désactivé", "1": "Doux", "2": "Moyen", "3": "Fort" };
var fireVol = FIRE_VOL[store("fireVol")] !== undefined ? store("fireVol") : "0";
// the crackle is the fire video's own audio track: the TV plays one media element at a time,
// so a second <audio> stopped the video
function fireSound() {
  var v = $("fireVid");
  v.volume = FIRE_VOL[fireVol] || 0;
  v.muted = fireVol === "0";
}

var fireOn = false,
  fireHide = null,
  FIRE_SHOW_MS = 10000;
// the card floats in for 10 seconds when the view opens and at each new song, then fades away
function fireCard() {
  $("fire").classList.add("show");
  clearTimeout(fireHide);
  fireHide = setTimeout(function () {
    $("fire").classList.remove("show");
  }, FIRE_SHOW_MS);
}
var cardSong = { fire: null, vis: null };
function drawCard(p) {
  var pic = $("cover").src,
    hasPic = !$("cover").classList.contains("gone") && !!pic;
  $(p + "Pic").classList.toggle("gone", !hasPic);
  if (hasPic && $(p + "Pic").src !== pic) {
    swapPic($(p + "Pic"), pic);
  }
  glide(p + "Title", track.title || (state === "PLAYING" ? "" : tr("Rien en lecture")));
  glide(p + "Artist", track.artist || "");
  glide(p + "Album", track.album || "");
  var song = (track.title || "") + "|" + (track.artist || "");
  if (song !== cardSong[p]) {
    cardSong[p] = song;
    if (track.title) {
      if (p === "fire") {
        fireCard();
      } else {
        visCard();
      }
    }
  }
  var kick = [$("source").textContent, $("quality").textContent.split("  ·  ").slice(0, 2).join(" · ")]
    .filter(function (x) {
      return x;
    })
    .join(" · ");
  $(p + "Kicker").textContent = kick;
  $(p + "Kicker").setAttribute("data-hires", $("quality").getAttribute("data-hires") || "0");
  var pos = position();
  if (duration) {
    pos = Math.min(pos, duration);
  }
  $(p + "Fill").style.width = duration ? (pos / duration) * 100 + "%" : "0";
  $(p + "Played").textContent = stateAt && duration ? clock(pos) : "";
  $(p + "Left").textContent = stateAt && duration ? "-" + clock(duration - pos) : "";
  $(p + "Time").style.visibility = duration ? "visible" : "hidden";
  var d = new Date(),
    m = d.getMinutes();
  var hh = d.getHours(),
    mm = (m < 10 ? "0" : "") + m;
  $(p + "Clock").textContent =
    lang === "fr" ? hh + " h " + mm : lang === "en" ? (hh % 12 || 12) + ":" + mm + (hh < 12 ? " AM" : " PM") : hh + ":" + mm;
}
function drawFire() {
  drawCard("fire");
}
var FIRE_FILES = ["fire-a.mp4", "fire.mp4"],
  fireWatch = null;
function fireDiag(t) {
  $("fireDiag").textContent = t || "";
  log("fire " + t);
}
function fireSrc(name) {
  var v = $("fireVid");
  v.setAttribute("src", FIRE_BASE + "/" + name);
  try {
    v.load();
    var p = v.play();
    if (p && p.catch) {
      p.catch(function (e) {
        fireDiag("Lecture refusée : " + (e && e.name));
      });
    }
  } catch (e) {
    /* plays when ready */
  }
}
// after an error the TV's video player stays stuck, even with a new src: the next file gets a fresh player
function fireFresh() {
  var old = $("fireVid"),
    v = old.cloneNode(false);
  v.removeAttribute("src");
  old.removeAttribute("src");
  try {
    old.load();
  } catch (e) {
    /* already empty */
  }
  old.parentNode.replaceChild(v, old);
  v.addEventListener("error", fireError);
  fireSound();
}
function fireFallback(why) {
  var v = $("fireVid"),
    cur = (v.getAttribute("src") || "").split("/").pop(),
    next = FIRE_FILES[FIRE_FILES.indexOf(cur) + 1];
  fireDiag(why + (next ? " · essai de " + next : " · " + FIRE_BASE + " injoignable ?"));
  if (next && fireOn) {
    fireFresh();
    fireSrc(next);
    clearTimeout(fireWatch);
    fireWatch = setTimeout(fireCheck, 12000);
  }
}
function fireCheck() {
  var v = $("fireVid");
  if (!fireOn) {
    return;
  }
  if (v.readyState < 3 || v.paused) {
    fireFallback("Vidéo du feu bloquée (état " + v.readyState + "/" + v.networkState + ")");
  } else {
    fireDiag("");
  }
}
function fireError() {
  var e = $("fireVid").error;
  fireFallback("Erreur vidéo " + (e ? e.code : "?"));
}
$("fireVid").addEventListener("error", fireError);
// a line too long for the card slides slowly to its end, pauses, then comes back
function glide(id, text) {
  var el = $(id);
  if (el.getAttribute("data-t") === text) {
    return;
  }
  el.setAttribute("data-t", text);
  el.classList.remove("glide");
  el.textContent = "";
  var span = document.createElement("span");
  span.textContent = text;
  el.appendChild(span);
  setTimeout(function () {
    if (el.getAttribute("data-t") !== text) {
      return;
    }
    var over = span.offsetWidth - el.clientWidth;
    if (over <= 2 || !span.animate) {
      return;
    }
    el.classList.add("glide");
    var move = over + 40,
      ms = Math.max(1500, (move / 55) * 1000),
      hold = 2500,
      back = 2000,
      total = hold + ms + back + ms;
    span.animate(
      [
        { transform: "translateX(0)", offset: 0 },
        { transform: "translateX(0)", offset: hold / total },
        { transform: "translateX(-" + move + "px)", offset: (hold + ms) / total },
        { transform: "translateX(-" + move + "px)", offset: (hold + ms + back) / total },
        { transform: "translateX(0)", offset: 1 }
      ],
      { duration: total, iterations: Infinity, easing: "ease-in-out" }
    );
  }, 80);
}
function fire(on) {
  if (on === fireOn) {
    return;
  }
  fireOn = on;
  store("fire", on ? "1" : "0");
  var v = $("fireVid");
  if (on) {
    ambient(false);
    if (!v.getAttribute("src")) {
      fireSrc(FIRE_FILES[0]);
    }
    clearTimeout(fireWatch);
    fireWatch = setTimeout(fireCheck, 12000);
    try {
      v.play();
    } catch (e) {
      /* plays when ready */
    }
    cardSong.fire = null;
    drawFire();
    fireCard();
    fireSound();
    screenSaver(true);
  } else {
    v.pause();
    fireOn = false;
    fireSound();
    clearTimeout(fireHide);
    $("fire").classList.remove("show");
    screenSaver(state === "PLAYING");
  }
  $("fire").classList.toggle("on", on);
  $("stage").classList.toggle("fireon", on);
  var fb = document.querySelector('.btn[data-do="fire"]');
  if (fb) {
    fb.classList.toggle("on", on);
  }
  drawFocus();
}
setInterval(function () {
  if (fireOn) {
    drawFire();
  }
}, 1000);
// the answer can come before the title it belongs to
setInterval(function () {
  if (lyricsMissing && !plain && lyricsTitle === trackTitle) {
    findPlain();
  }
}, 3000);
