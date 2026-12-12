// ---- the remote: its kind, and keys that can be given a job ----
var ACTIONS = {
  none: "Rien",
  next: "Titre suivant",
  prev: "Titre précédent",
  play: "Lecture / pause",
  fire: "Mode foyer",
  lyrics: "Paroles",
  tracks: "File d'attente",
  library: "Bibliothèque",
  settings: "Réglages",
  fiche: "Infos du titre",
  mute: "Couper le son",
  ambient: "Mode ambiance",
  visual: "Visualiseur",
  shuffle: "Aléatoire",
  repeat: "Répéter"
};
// Samsung key names, with the usual code (the TV gives the real code at start)
var KEYINFO = {
  ChannelUp: ["Chaîne +", 427],
  ChannelDown: ["Chaîne −", 428],
  ColorF0Red: ["Touche rouge", 403],
  ColorF1Green: ["Touche verte", 404],
  ColorF2Yellow: ["Touche jaune", 405],
  ColorF3Blue: ["Touche bleue", 406],
  MediaFastForward: ["Avance rapide", 417],
  MediaRewind: ["Retour rapide", 412],
  MediaTrackNext: ["Piste suivante", 10233],
  MediaTrackPrevious: ["Piste précédente", 10232],
  MediaRecord: ["Enregistrer", 416],
  Info: ["Info", 457],
  Guide: ["Guide", 458],
  Tools: ["Outils", 10135],
  ChannelList: ["Liste des chaînes", 10073],
  PreviousChannel: ["Chaîne précédente", 10190],
  Caption: ["Sous-titres", 10221],
  Extra: ["Extra", 10253],
  Teletext: ["Télétexte", 10200]
};
// arrows, OK, Back, Exit, volume and mute keep their job
var RESERVED = [37, 38, 39, 40, 13, 10009, 10182, 447, 448, 449];
var MODELS = {
  solar: {
    name: "SolarCell / One Remote",
    sub: "Frame et télés Samsung depuis 2021",
    help: "Petite télécommande à recharge solaire ou USB-C. Elle a Lecture / pause, VOL et CH, mais pas de touches Suivant ni Précédent : CH les remplace. Les chiffres et les couleurs sont dans le pavé 123, à l'écran."
  },
  smart: {
    name: "Smart Remote",
    sub: "Télés Samsung de 2016 à 2020",
    help: "Télécommande à piles avec micro. Comme la SolarCell, elle a Lecture / pause, VOL et CH, et le bouton 123 ouvre les chiffres et les couleurs à l'écran."
  },
  classic: {
    name: "Télécommande classique",
    sub: "Avec chiffres, couleurs et touches de lecture",
    help: "Grande télécommande avec un pavé de chiffres, quatre touches de couleur et des touches de lecture, d'avance et de piste. Toutes ces touches marchent directement."
  },
  other: {
    name: "Autre télécommande",
    sub: "L'app apprend tes touches",
    help: "Une télécommande universelle ou un autre modèle. Après ce choix, appuie sur chaque touche à utiliser pour lui donner un rôle."
  }
};
var remoteModel = store("remote"),
  learning = false;
function codeOf(name) {
  return KEYINFO[name] ? KEYINFO[name][1] : -1;
}
function keyName(code) {
  var hit = "";
  Object.keys(KEYINFO).forEach(function (k) {
    if (KEYINFO[k][1] === Number(code)) {
      hit = KEYINFO[k][0];
    }
  });
  return hit || "Touche " + code;
}
function defaultMap() {
  var m = {};
  m[codeOf("ChannelUp")] = "next";
  m[codeOf("ChannelDown")] = "prev";
  m[codeOf("ColorF0Red")] = "fire";
  m[codeOf("ColorF1Green")] = "lyrics";
  m[codeOf("ColorF2Yellow")] = "tracks";
  m[codeOf("ColorF3Blue")] = "library";
  return m;
}
var keyMap = readKeyMap();
function readKeyMap() {
  var saved = null,
    out = {};
  try {
    saved = JSON.parse(store("keyMap") || "null");
  } catch (e) {
    saved = null;
  }
  if (!saved) {
    return defaultMap();
  }
  Object.keys(saved).forEach(function (k) {
    var code = /^\d+$/.test(k) ? k : String(codeOf(k)); // 1.25 saved names, newer versions save codes
    if (ACTIONS[saved[k]] && code !== "-1") {
      out[code] = saved[k];
    }
  });
  return out;
}
function saveKeys() {
  store("keyMap", JSON.stringify(keyMap));
}
function mappedKey(code) {
  return keyMap[String(code)] ? String(code) : "";
}
function setKey(code, a) {
  if (a === "none") {
    delete keyMap[code];
  } else {
    keyMap[code] = a;
  }
  saveKeys();
  osd(tr(keyName(code)) + (lang === "fr" ? " : " : ": ") + tr(ACTIONS[a]));
}
function actionPage(code) {
  choices(keyName(code), "Ce que fait cette touche", function () {
    return Object.keys(ACTIONS).map(function (a) {
      return {
        title: ACTIONS[a],
        now: (keyMap[code] || "none") === a,
        run: function () {
          setKey(String(code), a);
          closeList();
        }
      };
    });
  })();
}
// learning: the next key pressed is the one to set
function learnKey(code) {
  learning = false;
  if (RESERVED.indexOf(code) !== -1 || (code >= 48 && code <= 57)) {
    osd("Cette touche sert déjà dans l'app. Essaie une autre touche.");
    drawList();
    return;
  }
  actionPage(code);
}
function setModel(m) {
  var first = list && list.id === "setup";
  remoteModel = m;
  store("remote", m);
  list = null;
  pageRemote();
  if (m === "other") {
    learning = true;
    drawList();
    osd("Appuie sur la touche à configurer");
  }
  // first start: the tutorial comes right after the remote is chosen
  else if (first && !store("tutoDone")) {
    tutoOpen();
  }
}
// first start: ask which remote is used, once
function remoteSetup() {
  list = null;
  openPage(
    {
      id: "setup",
      read: function () {
        var rows = Object.keys(MODELS).map(function (m) {
          return {
            title: MODELS[m].name,
            sub: MODELS[m].sub,
            help: MODELS[m].help,
            art: "remote:" + m,
            now: remoteModel === m,
            run: function () {
              setModel(m);
            }
          };
        });
        return {
          name: "Ta télécommande",
          info: "Première configuration",
          art: "remote",
          help: "Choisis le modèle qui ressemble le plus au tien. L'app s'adapte à ses touches. Tu pourras changer ce choix dans Réglages, Télécommande.",
          rows: rows
        };
      }
    },
    0
  );
}
