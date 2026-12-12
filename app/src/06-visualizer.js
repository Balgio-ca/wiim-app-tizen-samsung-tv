// ---- visualizer: the music measured by a phone in the room, sent through the server (container wiim-visual) ----
// the phone opens https://<server>:8102 , listens, and sends its levels about 40 times a second:
// [2, beat, VU, peak, 31 third-octave bands from 20 Hz to 20 kHz], each 0-255
var VIS_HOST = (location.search.match(/[?&]vis=([^&]+)/) || [])[1] || SERVER.replace(/^https?:\/\//, "").split(":")[0],
  VIS_WS = "ws://" + VIS_HOST + ":8101/tv",
  // https: a phone gives its microphone only to a secure page, and port 8102 speaks nothing else
  VIS_PAGE = "https://" + VIS_HOST + ":8102";
var visOn = false,
  visWs = null,
  visPhones = 0,
  visLast = 0,
  visRetry = null,
  visFrameAt = 0,
  visKey = "";
var VN = 31,
  visT = new Float32Array(VN),
  visS = new Float32Array(VN),
  visPk = new Float32Array(VN),
  visPkAt = new Float64Array(VN);
var visVu = -20,
  visPeak = -20,
  visHide = null,
  visAccent = [233, 180, 95],
  visAccent2 = [246, 226, 196],
  visAccentT = [233, 180, 95],
  visAccent2T = [246, 226, 196],
  visAccF = [233, 180, 95],
  visAcc2F = [246, 226, 196],
  visAccentAt = -1,
  visTick = 0;
var VIS_FREQ = { 0: "20", 4: "50", 7: "100", 10: "200", 14: "500", 17: "1k", 20: "2k", 24: "5k", 27: "10k", 30: "20k" };
// the choices, kept on the TV
var VIS_MODES = { halo: "Visualiseur", vu: "VU-mètre", analyseur: "Analyseur", cretes: "Crêtes dansantes", vinyle: "Vinyle" };
var VU_COLORS = { creme: "Crème", ambre: "Ambre", nuit: "Bleu nuit", noir: "Noir" };
var AN_STYLES = { segments: "Segments", barres: "Barres fines", courbe: "Courbe" };
var AN_COLORS = { ambre: "Ambre", ivoire: "Ivoire", glacier: "Glacier", pochette: "Couleurs de la pochette" };
var CARD_MODES = { auto: "Comme le mode foyer", toujours: "Toujours affichée", jamais: "Masquée, plein écran" };
var pick = function (k, set, d) {
  var v = store(k);
  return set[v] ? v : d;
};
var visMode = pick("visMode", VIS_MODES, "vinyle"),
  vuColor = pick("vuColor", VU_COLORS, "creme"),
  anStyle = pick("anStyle", AN_STYLES, "segments");
var anColor = pick("anColor", AN_COLORS, "ambre"),
  cardMode = pick("visCard", CARD_MODES, "auto");
// what audiophiles tune: how the needle moves, where 0 VU sits, how long the analyzer keeps its peaks and how fast it falls
var VU_BALL = { vu: "VU classique (300 ms)", ppm: "Crête (PPM)" };
var VU_REFS = { auto: "Automatique", "-14": "\u221214 dBFS", "-18": "\u221218 dBFS", "-20": "\u221220 dBFS" };
var PK_HOLDS = { "0": "Aucun", "1200": "1,2 s", "2500": "2,5 s", "5000": "5 s" };
var AN_FALLS = { lente: "Lente", normale: "Normale", rapide: "Rapide" },
  AN_FALL_K = { lente: 0.035, normale: 0.07, rapide: 0.15 };
var vuBall = pick("vuBall", VU_BALL, "vu"),
  vuRef = pick("vuRef", VU_REFS, "auto"),
  pkHold = pick("pkHold", PK_HOLDS, "1200"),
  anFall = pick("anFall", AN_FALLS, "normale");
// one state per needle: left, right (the left one alone in mono)
var visM = [
    { n: -20, v: 0, led: 0 },
    { n: -20, v: 0, led: 0 }
  ],
  visStereoAt = 0,
  visVuL = -20,
  visVuR = -20,
  visPkL = -20,
  visPkR = -20;
var VU_THEME = {
  creme: {
    f: ["#f7ebcf", "#ecdcb6", "#c9b385"],
    ink: "#231c14",
    red: "#a8291d",
    needle: "#16110c",
    sub: "rgba(40,32,22,.55)",
    glass: 0.13
  },
  ambre: { f: ["#ffdca0", "#f2bb63", "#b5772a"], ink: "#2a1806", red: "#8f1c10", needle: "#1a0f04", sub: "rgba(42,24,6,.55)", glass: 0.12 },
  nuit: {
    f: ["#4f90de", "#2862b0", "#10336f"],
    ink: "#eef4ff",
    red: "#ff8466",
    needle: "#f6f2ea",
    sub: "rgba(238,244,255,.6)",
    glass: 0.08
  },
  noir: {
    f: ["#2c2b29", "#1e1d1c", "#121211"],
    ink: "#e9dfcc",
    red: "#d65a3f",
    needle: "#f0e6d2",
    sub: "rgba(233,223,204,.5)",
    glass: 0.06
  }
};
function anPal() {
  if (anColor === "ivoire") {
    return ["#efe6d6", "#e2d0b0", "#d2ae7c", "rgba(239,230,214,.07)"];
  }
  if (anColor === "glacier") {
    return ["#c4dcf0", "#93bde0", "#6b98cc", "rgba(196,220,240,.07)"];
  }
  if (anColor === "pochette") {
    var a = visAccent,
      mix = function (k) {
        return (
          "rgb(" +
          a
            .map(function (c) {
              return Math.round(Math.min(255, c * k));
            })
            .join(",") +
          ")"
        );
      };
    return [mix(1), mix(0.85), mix(0.68), "rgba(" + a.join(",") + ",.08)"];
  }
  return ["#e9b45f", "#e59a4c", "#d9693f", "rgba(233,169,79,.075)"];
}
function vuAngle(dbv) {
  var lo = Math.pow(10, -1),
    hi = Math.pow(10, 3 / 20),
    v = Math.pow(10, Math.max(-20, Math.min(3, dbv)) / 20);
  return ((((v - lo) / (hi - lo)) * 92 - 46) * Math.PI) / 180;
}
function angleToDb(a) {
  var deg = (a * 180) / Math.PI,
    lo = Math.pow(10, -1),
    hi = Math.pow(10, 3 / 20),
    v = lo + ((deg + 46) / 92) * (hi - lo);
  return 20 * Math.log10(Math.max(0.0001, v));
}
