// ---- the end of a song: the next title, its cover and its lyrics are ready, and change on the beat ----
var lastMeta = null,
  pending = null,
  guessed = null,
  nextPrep = "",
  lyricsAhead = {},
  aheadFor = "";
function nextUp() {
  var q = lists.queue,
    t = q[queueIndex - 1];
  if (radio || shuffled() || repeating() === "one" || !t || t.title !== trackTitle) {
    return null;
  }
  var n = q[queueIndex] || (repeating() === "all" ? q[0] : null);
  return n && n.title ? n : null;
}
function prefetchLyrics(n) {
  var key = n.title + "|" + n.artist;
  if (!lyricsOn || !n.artist || lyricsAhead[key] !== undefined) {
    return;
  }
  lyricsAhead[key] = "";
  load(
    "https://lrclib.net/api/search?track_name=" + encodeURIComponent(n.title) + "&artist_name=" + encodeURIComponent(n.artist),
    function (list) {
      var same = function (r) {
        return norm(r.albumName) === norm(n.album) ? 1 : 0;
      };
      var best = (Array.isArray(list) ? list : [])
        .filter(function (r) {
          return r && r.syncedLyrics && norm(r.trackName) === norm(n.title) && norm(r.artistName) === norm(n.artist);
        })
        .sort(function (a, b) {
          return same(b) - same(a);
        })[0];
      if (best) {
        lyricsAhead[key] = String(best.syncedLyrics);
      }
    }
  );
}
function watchEnd() {
  if (state !== "PLAYING" || !duration || !lastMeta || guessed || pending) {
    return;
  }
  var n = nextUp(),
    left = duration - position();
  if (!n) {
    return;
  }
  if (left < 40 && nextPrep !== n.title + "|" + n.pic) {
    nextPrep = n.title + "|" + n.pic;
    prepCover(n.pic);
    prefetchLyrics(n);
  }
  var c = coverCache[n.pic];
  if (left > 0.2 || !c || !c.ready) {
    return;
  }
  var old = lastMeta.trackMetaData || {},
    m = {},
    k;
  for (k in lastMeta) {
    if (Object.prototype.hasOwnProperty.call(lastMeta, k)) {
      m[k] = lastMeta[k];
    }
  }
  m.trackMetaData = {
    "dc:title": n.title,
    "upnp:artist": n.artist,
    "upnp:album": n.album,
    "upnp:albumArtURI": n.pic,
    "song:rate_hz": old["song:rate_hz"],
    "song:format_s": old["song:format_s"],
    "song:bitrate": old["song:bitrate"]
  };
  guessed = { from: trackTitle, to: n.title, at: Date.now(), dur: duration };
  queueIndex = n.index;
  base = 0;
  baseAt = Date.now();
  duration = 0;
  drawTrack(m, true);
  var words = lyricsAhead[n.title + "|" + n.artist];
  if (words) {
    aheadFor = n.title;
    readLyrics({ status: "ok", payload: { syncedLyrics: words }, signature: { trackName: n.title } }, true);
  }
}
setInterval(watchEnd, 200);

function drawTrack(msg, guess) {
  var tm = msg.trackMetaData || {},
    title = text(tm["dc:title"]),
    pic = text(tm["upnp:albumArtURI"]);
  if (!guess && guessed) {
    // the WiiM confirms the song the app already moved to; the old title a few seconds more is the WiiM catching up
    if (title === guessed.to) {
      guessed = null;
      refreshIndex();
    } else if (title === guessed.from && Date.now() - guessed.at < 12000) {
      return;
    } else {
      guessed = null;
    }
  }
  if (!guess) {
    lastMeta = msg;
  }
  // a new song: the text waits for its cover (2.5 s at most), so that both change together
  var ready = coverCache[pic] && coverCache[pic].ready;
  if (title !== trackTitle && !ready && /^https?:/.test(pic)) {
    if (!pending) {
      pending = { since: Date.now() };
    }
    pending.msg = msg;
    var go = function () {
      if (pending && pending.msg === msg) {
        pending = null;
        applyTrack(msg, false);
      }
    };
    prepCover(pic, go);
    setTimeout(go, Math.max(0, 2500 - (Date.now() - pending.since)));
    return;
  }
  pending = null;
  applyTrack(msg, guess);
}
function applyTrack(msg, guess) {
  var t = msg.trackMetaData || {};
  if (!guess && !fadePick && trackTitle && text(t["dc:title"]) !== trackTitle) {
    // the old song was not at its end: someone picked or skipped
    var lastPos = position();
    if (!duration || duration - lastPos > 5 || Date.now() - pickedAt < 8000) {
      cutUntil = Date.now() + 4000;
    }
  }
  var rate = Number(t["song:rate_hz"]) || 0,
    bits = Number(t["song:format_s"]) || 0,
    kbps = Number(t["song:bitrate"]) || 0;
  sigFmt = { rate: rate, bits: bits, kbps: kbps };
  var q = [];
  if (bits) {
    q.push(Math.min(bits, 24) + "-bit");
  }
  if (rate) {
    q.push((rate / 1000).toFixed(rate % 1000 ? 1 : 0) + " kHz");
  }
  if (kbps) {
    q.push(kbps + " kbps");
  }
  var changed = trackTitle !== text(t["dc:title"]);
  trackTitle = text(t["dc:title"]);
  track = { title: trackTitle, artist: text(t["upnp:artist"]), album: text(t["upnp:album"]), pic: text(t["upnp:albumArtURI"]) };
  if (changed) {
    if (!guess && !guessedJust(trackTitle)) {
      refreshIndex();
    }
    plainFor(null);
  }
  if (Date.now() - loopTouchedAt > 4000 && /^\d$/.test(String(msg.LoopMode))) {
    loop = Number(msg.LoopMode);
  }
  if (Date.now() - muteTouchedAt > 4000) {
    muted = String(msg.CurrentMute) === "1";
  }
  source = text(msg.TrackSource);
  drawModes();
  radio = msg.PlayMedium === "RADIO-NETWORK";
  var words = function () {
    $("source").textContent = text(msg.TrackSource) || text(msg.PlayMedium);
    $("title").textContent = text(t["dc:title"]).replace(/\b(Nos?|Op|K|BWV)\. ?(?=\d)/g, "$1.\u00a0") || tr("Rien en lecture");
    $("artist").textContent = text(t["upnp:artist"]);
    $("album").textContent = text(t["upnp:album"]) || text(t["dc:subtitle"]);
    $("quality").textContent = q.join("  ·  ");
    // Hi-Res: 24-bit, or above CD's 48 kHz
    $("quality").setAttribute("data-hires", bits >= 24 || rate > 48000 ? "1" : "0");
    drawNext();
  };
  var pic = text(t["upnp:albumArtURI"]),
    c = coverCache[pic];
  if (changed && $("title").textContent) {
    infoSwap(words);
  } else if (!infoFadeBusy()) {
    words();
  }
  if (c && c.ready) {
    showCover(pic);
  } else {
    setCover(pic);
  }
}
function guessedJust(title) {
  return guessed && guessed.to === title;
}
function infoFadeBusy() {
  return $("info").style.opacity === "0";
}

var socket = io(SERVER, { autoConnect: false, transports: ["websocket", "polling"], reconnectionDelayMax: 5000 });

var log = [],
  noWiimTimer = null;
socket.on("connect", function () {
  log.push([Date.now(), "connect", socket.io.engine.transport.name, document.hidden]);
  if (viewLoc || store("follow")) {
    socket.emit("wtv-follow", viewLoc || store("follow")); // this TV's own WiiM; other servers ignore it
  }
  socket.emit("server-settings");
  socket.emit("device-api", "EQGetList"); // read only
  socket.emit("lyrics-get");
  socket.emit("device-api", "getPresetInfo"); // read only
  socket.emit("devices-get"); // read only: the other WiiM players, for the rooms page
  waiting("Connecté au serveur. En attente du WiiM...");
  clearTimeout(noWiimTimer);
  noWiimTimer = setTimeout(function () {
    if (!$("wait").classList.contains("gone")) {
      waiting("Le serveur répond, mais aucun WiiM n'est choisi.\nOuvre http://" + HOST + ":8098 sur un ordinateur pour choisir le tien.");
    }
  }, 15000);
});
socket.on("connect_error", function () {
  waiting("Le serveur " + HOST + " ne répond pas. Nouvel essai...\nOK : changer d'adresse");
});
socket.on("disconnect", function (why) {
  log.push([Date.now(), "disconnect", why, document.hidden]);
  stateAt = 0;
  volume = null;
  screenSaver(false);
  waiting("Connexion au serveur...");
});
socket.on("lyrics-get", readLyrics);
socket.on("device-api", onApi);
