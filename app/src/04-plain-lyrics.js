// ---- plain lyrics, when there is no timed version (same service, asked by the TV) ----
var plain = "",
  plainKey = "",
  plainRetryAt = 0,
  lyricsMissing = false;
function norm(v) {
  return String(v || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function plainFor(words) {
  plain = words || "";
  $("plainText").textContent = plain;
  $("plainText").style.transform = "none";
  drawLyrics();
}
function findPlain() {
  var key = track.title + "|" + track.artist + "|" + track.album,
    want = Math.round(duration);
  if (!lyricsOn || radio || !track.title || !track.artist || !want || plainKey === key || Date.now() < plainRetryAt) {
    return;
  }
  plainKey = key;
  var q = function (o) {
    return Object.keys(o)
      .map(function (k) {
        return k + "=" + encodeURIComponent(o[k]);
      })
      .join("&");
  };
  load("https://lrclib.net/api/search?" + q({ track_name: track.title, artist_name: track.artist }), function (list) {
    if (plainKey !== key || key !== track.title + "|" + track.artist + "|" + track.album || lines.length) {
      return;
    }
    if (!list) {
      plainKey = "";
      plainRetryAt = Date.now() + 60000;
      return;
    }
    var best = (Array.isArray(list) ? list : [])
      .filter(function (r) {
        return (
          r &&
          !r.instrumental &&
          r.plainLyrics &&
          norm(r.trackName) === norm(track.title) &&
          norm(r.artistName) === norm(track.artist) &&
          Math.abs(r.duration - want) <= 12
        );
      })
      .sort(function (a, b) {
        return Math.abs(a.duration - want) - Math.abs(b.duration - want);
      })[0];
    if (best) {
      plainFor(String(best.plainLyrics).trim());
    }
  });
}
function scrollPlain() {
  var box = $("plain"),
    t = $("plainText"),
    room = box.clientHeight,
    over = t.offsetHeight - room;
  if (over <= 0 || !duration) {
    t.style.transform = "none";
    return;
  }
  // the middle of the screen follows the position in the title
  var y = Math.max(0, Math.min(over, (position() / duration) * t.offsetHeight - room / 2));
  t.style.transform = "translateY(-" + Math.round(y) + "px)";
}

function shiftLyrics(step) {
  lyricsOffset = step === 0 ? 0 : Math.max(-10000, Math.min(10000, lyricsOffset + step));
  sent.push("lyrics-offset:" + lyricsOffset);
  if (!dryRun && socket.connected) {
    socket.emit("lyrics-settings", { features: { lyrics: { offsetMs: lyricsOffset } } });
  }
  shownLine = null;
  drawLyrics();
  osd("Paroles : " + offsetWords());
}
function offsetWords() {
  return lyricsOffset
    ? (Math.abs(lyricsOffset) / 1000).toFixed(1).replace(".", ",") + " s plus " + (lyricsOffset > 0 ? "tôt" : "tard")
    : "sans décalage";
}
