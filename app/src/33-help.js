// ---- Settings > Help ----
function pageHelp() {
  openPage(
    {
      id: "aide",
      read: function () {
        return {
          name: "Aide",
          info: "WiiM TV " + VERSION,
          art: "remote",
          help: "Une question, un problème ou une idée ? Écris à wiimapp@balgio.ca.",
          rows: [
            {
              title: "Revoir le tutoriel",
              help: "Les six écrans du premier démarrage : la barre, la ligne du temps, la bibliothèque, le visualiseur et le mode foyer.",
              run: tutoOpen
            },
            { title: "Tester la connexion", help: "Vérifie que chaque service du serveur répond à la télé.", run: pageCheck },
            { title: "Dépannage", help: "Les problèmes les plus courants et leur solution.", run: pageTrouble },
            { title: "Touches de la télécommande", help: "Ce que fait chaque touche dans l'app, et comment les changer.", run: pageRemote },
            {
              title: "Adresse du serveur",
              val: HOST || "Aucune",
              help: "L'adresse IP de l'appareil où tourne le serveur WiiM TV. OK pour la changer. L'app redémarre après le changement.",
              run: function () {
                setupOpen("manual");
              }
            }
          ]
        };
      }
    },
    0
  );
}
var checks = {};
function runChecks() {
  var base = "http://" + HOST;
  checks = { server: "...", history: "...", fire: "...", visual: "..." };
  var put = function (k, v) {
    checks[k] = v;
    drawList();
  };
  probe(HOST, 4000, function (ok) {
    put("server", ok ? "Répond" : "Ne répond pas");
  });
  reach(base + ":8099/history", 4000, function (ok) {
    put("history", ok ? "Répond" : "Ne répond pas");
  });
  reach(base + ":8101/", 4000, function (ok) {
    put("visual", ok ? "Répond" : "Ne répond pas");
  });
  (function file(i) {
    if (i >= FIRE_FILES.length) {
      put("fire", checks.fireUp ? "Vidéo manquante" : "Ne répond pas");
      return;
    }
    hit(FIRE_BASE + "/" + FIRE_FILES[i], "HEAD", 4000, function (st) {
      if (st === 200 || st === 206) {
        put("fire", "Vidéo présente");
      } else {
        checks.fireUp = checks.fireUp || st > 0;
        file(i + 1);
      }
    });
  })(0);
  drawList();
}
function pageCheck() {
  runChecks();
  openPage(
    {
      id: "test",
      read: function () {
        return {
          name: "Test de connexion",
          info: HOST,
          art: "settings",
          help: "OK relance le test.",
          rows: [
            {
              title: "Serveur WiiM TV",
              sub: "Port 8098",
              val: checks.server,
              help: "Le service principal : il trouve le WiiM et transmet ses commandes. S'il ne répond pas, vérifie qu'il tourne avec « docker compose ps » sur le serveur.",
              run: runChecks
            },
            {
              title: "WiiM",
              sub: "Choisi sur le serveur",
              val: deviceName || "Aucun",
              help: "Le WiiM que le serveur suit. Pour en choisir un autre, ouvre l'adresse du serveur au port 8098 sur un ordinateur, ou passe par Réglages > Pièces.",
              run: runChecks
            },
            {
              title: "Historique",
              sub: "Port 8099",
              val: checks.history,
              help: "Garde la liste des titres écoutés. Vérifie WIIM_HOST dans le fichier .env du serveur s'il ne répond pas.",
              run: runChecks
            },
            {
              title: "Mode foyer",
              sub: "Port 8097",
              val: checks.fire,
              help: "Diffuse la vidéo du foyer. Le serveur la télécharge à son premier démarrage, et sa page d'état montre où il en est. Avec l'ancien serveur à quatre conteneurs, relance setup.sh.",
              run: runChecks
            },
            {
              title: "Visualiseur",
              sub: "Ports 8101 et 8102",
              val: checks.visual,
              help: "Reçoit les niveaux de la musique envoyés par le téléphone. Sur le téléphone, vise le code QR du visualiseur, ou ouvre l'adresse du serveur en https au port 8102.",
              run: runChecks
            }
          ]
        };
      }
    },
    0
  );
}
function pageTrouble() {
  openPage(
    {
      id: "depannage",
      read: function () {
        return {
          name: "Dépannage",
          info: "",
          art: "settings",
          help: "Choisis un problème pour voir sa solution.",
          rows: [
            {
              title: "L'app reste sur « Connexion au serveur »",
              help: "Le serveur ne répond pas. Vérifie qu'il tourne avec « docker compose ps », et que la télé et le serveur sont sur le même réseau. OK sur cet écran permet de changer l'adresse."
            },
            {
              title: "Aucun WiiM n'apparaît",
              help: "Ouvre l'adresse du serveur au port 8098 sur un ordinateur pour choisir ton WiiM. Un réseau Wi-Fi invité ou des VLAN séparés bloquent la recherche du WiiM."
            },
            {
              title: "La bibliothèque est vide",
              help: "Elle se remplit avec ce que le WiiM a joué récemment. Lance un album depuis l'app WiiM Home, puis rouvre la bibliothèque."
            },
            {
              title: "Le visualiseur ne bouge pas",
              help: "Sur un téléphone posé près des enceintes, vise le code QR du visualiseur, ou ouvre l'adresse du serveur en https au port 8102. Accepte l'avertissement du certificat, puis autorise le micro."
            },
            {
              title: "Le feu ne s'affiche pas",
              help: "La vidéo du foyer n'est pas encore sur le serveur. Il la télécharge à son premier démarrage en quelques minutes, et sa page d'état montre où il en est. Avec l'ancien serveur, relance setup.sh. La section 12 du guide Docker explique comment mettre ta propre vidéo."
            },
            {
              title: "L'historique reste vide",
              help: "Un titre y entre après 30 secondes d'écoute. Vérifie aussi que WIIM_HOST, dans le fichier .env du serveur, est bien l'adresse de ton WiiM."
            },
            {
              title: "Une touche ne fait pas ce qui est prévu",
              help: "Réglages > Télécommande montre ce que fait chaque touche et permet de les changer une à une."
            },
            {
              title: "Le serveur a changé d'adresse",
              help: "Réglages > Système > Adresse du serveur permet d'en entrer une nouvelle. Une réservation DHCP dans le routeur évite que l'adresse change."
            }
          ]
        };
      }
    },
    0
  );
}

// the phone page's QR code, drawn for this network's server address
var visQrFor = "";
// a QR code as an SVG data URL, light on dark like the rest of the app
function qrSvg(text) {
  var q = qrcode(0, "M");
  q.addData(text);
  q.make();
  var n = q.getModuleCount(),
    d = "";
  for (var y = 0; y < n; y++) {
    for (var x = 0; x < n; x++) {
      if (q.isDark(y, x)) {
        d += "M" + x + " " + y + "h1v1h-1z";
      }
    }
  }
  var svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ' +
    (n + 4) +
    " " +
    (n + 4) +
    '" shape-rendering="crispEdges"><rect x="-2" y="-2" width="' +
    (n + 4) +
    '" height="' +
    (n + 4) +
    '" fill="#f6f1ea"/><path fill="#14110e" d="' +
    d +
    '"/></svg>';
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
function visQr() {
  if (visQrFor === VIS_PAGE || typeof qrcode !== "function") {
    return;
  }
  try {
    document.querySelector("#visHelp img").src = qrSvg(VIS_PAGE);
    visQrFor = VIS_PAGE;
  } catch (e) {
    /* the address stays written under the code */
  }
}
