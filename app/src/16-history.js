// ---- listening history kept by the NAS ----
var HISTORY = SERVER.replace(/:\d+$/, ":8099") + "/history",
  past = [],
  pastState = "";
function loadHistory() {
  load(
    dryRun ? "/history" : HISTORY,
    function (v) {
      pastState = Array.isArray(v) ? "" : "L'historique du serveur ne répond pas";
      if (Array.isArray(v)) {
        past = v.filter(function (p) {
          return p && p.title;
        });
      }
      buildShelves();
      drawList();
    },
    6000
  );
}
function when(ts) {
  var d = new Date(ts * 1000),
    now = new Date(),
    two = function (n) {
      return (n < 10 ? "0" : "") + n;
    };
  var day = function (x) {
    return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  };
  var ago = Math.round((day(now) - day(d)) / 86400000);
  return (
    (ago === 0
      ? tr("Aujourd'hui")
      : ago === 1
        ? tr("Hier")
        : d.getDate() +
          " " +
          tr(["janv.", "févr.", "mars", "avr.", "mai", "juin", "juill.", "août", "sept.", "oct.", "nov.", "déc."][d.getMonth()])) +
    " " +
    (lang === "fr"
      ? d.getHours() + " h " + two(d.getMinutes())
      : lang === "en"
        ? (d.getHours() % 12 || 12) + ":" + two(d.getMinutes()) + (d.getHours() < 12 ? " AM" : " PM")
        : d.getHours() + ":" + two(d.getMinutes()))
  );
}
function openHistory() {
  loadHistory();
  openPage(
    {
      id: "history",
      read: function () {
        return {
          name: "Historique",
          pic: past[0] && past[0].pic,
          info: pastState || (past.length ? past.length + " derniers titres" : "Rien encore"),
          help: "OK : jouer l'album (Qobuz)",
          rows: past.map(function (p) {
            return {
              title: p.title,
              sub: when(p.time) + " · " + [p.artist, p.album].filter(Boolean).join(" · "),
              run: function () {
                if (canOpenAlbum(p)) {
                  openAlbum(p);
                } else {
                  osd("Seuls les albums Qobuz peuvent être relancés ici");
                }
              }
            };
          })
        };
      }
    },
    0
  );
}
