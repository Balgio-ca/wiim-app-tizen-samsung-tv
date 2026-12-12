// ---- the tutorial: shown once after the first connection, and from Settings > Help ----
var tutoOn = false,
  tutoAt = 0;
var TUTO = [
  [
    "Bienvenue dans WiiM TV",
    "L'app montre ce que joue ton WiiM : la pochette, le titre, l'artiste et la qualité du signal. Tout se fait avec la télécommande de la télé."
  ],
  [
    "La barre de commandes",
    "OK ou une flèche ouvre la barre du bas. Gauche et Droite choisissent un bouton, OK l'active, et Retour referme la barre."
  ],
  [
    "Dans le titre et la file",
    "Depuis la barre, Haut choisit la ligne du temps : Gauche et Droite reculent ou avancent de 10 secondes, et Bas ouvre la file d'attente. Sur l'écran principal, Retour ouvre l'album ou la playlist en cours, et un autre Retour referme cette page. Pour quitter, appuie trois fois de suite sur Retour ou sur le bouton Home."
  ],
  [
    "Bibliothèque et volume",
    "Le bouton Bibliothèque montre tes albums et playlists récents, tes favoris et tes préréglages. Les touches de volume de la télécommande règlent le WiiM, pas la télé."
  ],
  [
    "Visualiseur et mode foyer",
    "Le visualiseur suit la musique grâce au micro d'un téléphone posé près des enceintes. Le mode foyer allume un feu de foyer derrière ce qui joue."
  ],
  ["Besoin d'aide ?", "Réglages > Aide rassemble ce tutoriel, un test de connexion et les solutions aux problèmes courants."]
];
// the card keeps the tutorial's size; the notes of a version make it as tall as their text, up to the whole screen
function fitCard(text) {
  var card = $("tutoCard").style,
    words = $("tutoText").style;
  card.top = card.height = words.fontSize = words.lineHeight = "";
  if (!text) {
    return;
  }
  var size = 34;
  for (;;) {
    words.fontSize = size + "px";
    words.lineHeight = Math.round(size * 1.5) + "px";
    var h = 240 + $("tutoText").offsetHeight + 150;
    if (h <= 1040 || size <= 22) {
      h = Math.max(640, Math.min(1040, h));
      card.height = h + "px";
      card.top = Math.round((1080 - h) / 2) + "px";
      return;
    }
    size -= 2;
  }
}
function tutoOpen() {
  tutoOn = true;
  tutoAt = 0;
  fitCard(false);
  $("tuto").classList.add("on");
  drawTuto();
}
function tutoClose() {
  tutoOn = false;
  store("tutoDone", "1");
  $("tuto").classList.remove("on");
}
function drawTuto() {
  var t = TUTO[tutoAt],
    last = tutoAt === TUTO.length - 1;
  $("tutoStep").textContent = tutoAt + 1 + " / " + TUTO.length;
  $("tutoTitle").textContent = tr(t[0]);
  $("tutoText").textContent = tr(t[1]);
  $("tutoHint").textContent = tr(
    last
      ? "OK : commencer · Gauche : précédent"
      : tutoAt
        ? "Droite : suivant · Gauche : précédent · Retour : passer"
        : "Droite ou OK : suivant · Retour : passer"
  );
  $("tutoDots").textContent = "";
  TUTO.forEach(function (x, i) {
    $("tutoDots").appendChild(make("i", i === tutoAt ? "on" : ""));
  });
}
function tutoKey(code) {
  if (newsOn) {
    if (code === KEY.OK || code === KEY.BACK) {
      newsOn = false;
      tutoOn = false;
      $("tuto").classList.remove("on");
    }
    return;
  }
  if (code === KEY.BACK) {
    tutoClose();
    return;
  }
  if (code === KEY.LEFT) {
    tutoAt = Math.max(0, tutoAt - 1);
    drawTuto();
    return;
  }
  if (code === KEY.RIGHT || code === KEY.OK) {
    if (tutoAt === TUTO.length - 1) {
      tutoClose();
    } else {
      tutoAt++;
      drawTuto();
    }
  }
}
