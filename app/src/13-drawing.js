// ---- drawing ----
function visStatic() {
  var c = $("visStatic").getContext("2d"),
    bx = visBoxes();
  c.clearRect(0, 0, 1920, 1080);
  if (bx.vu) {
    vuStatic(c, bx.vu);
  }
  if (bx.vu2) {
    vuStatic(c, bx.vu2);
  }
  if (bx.an) {
    anStatic(c, bx.an);
  }
  // the turntable's still parts live on this layer; the moving parts are drawn over it
  vinylBaseShown = null;
  $("visual").classList.toggle("full", cardMode === "jamais");
  $("visual").classList.toggle("halo", visMode === "halo" || visMode === "vinyle");
  $("visual").classList.toggle("wide", visMode === "cretes");
}
function visRestyle() {
  visGhost();
  visKey = "";
}
// a picture of what was on screen, laid on top and faded out: any change of display or color is a crossfade
function visGhost() {
  var g = $("visGhost");
  if (!fadeMs || !visOn || !g) {
    return;
  }
  var c = g.getContext("2d");
  c.clearRect(0, 0, 1920, 1080);
  c.drawImage($("visStatic"), 0, 0);
  c.drawImage($("vis"), 0, 0);
  g.style.transition = "none";
  g.style.transform = getComputedStyle($("vis")).transform;
  g.style.opacity = "1";
  void g.offsetWidth;
  g.style.transition = "opacity " + fadeMs + "ms ease-in-out";
  g.style.opacity = "0";
}
var visWhole = true;
function visDraw() {
  if (!visOn) {
    return;
  }
  requestAnimationFrame(visDraw);
  // a page (the sheet, a list, the library) covers the visualizer: it waits, so the page alone uses the TV's power
  if (zone === "fiche" || zone === "list" || zone === "library") {
    visTick = 0;
    vinylAt = 0;
    return;
  }
  var now = Date.now(),
    stale = now - visLast > 700,
    c = $("vis").getContext("2d"),
    bx = visBoxes();
  // the colors move toward their target at the chosen fade speed
  var dt = visTick ? Math.min(100, now - visTick) : 16,
    rate = fadeNow() ? Math.min(1, dt / (fadeNow() / 3)) : 1;
  visTick = now;
  for (var q2 = 0; q2 < 3; q2++) {
    visAccF[q2] += (visAccentT[q2] - visAccF[q2]) * rate;
    visAcc2F[q2] += (visAccent2T[q2] - visAcc2F[q2]) * rate;
  }
  visAccent = visAccF.map(Math.round);
  visAccent2 = visAcc2F.map(Math.round);
  var key = [
    lang,
    visMode,
    vuColor,
    anStyle,
    anColor,
    cardMode,
    anColor === "pochette" ? visAccent.join() : "",
    visMode === "vu" && visStereo() ? "st" : ""
  ].join("|");
  if (key !== visKey) {
    var settle = anColor === "pochette" && visKey && visKey.split("|").slice(0, 6).join("|") === key.split("|").slice(0, 6).join("|");
    if (visKey && !settle) {
      visGhost();
    }
    visKey = key;
    visStatic();
    visWhole = true;
  }
  // calm movement: quick enough to follow the music, never jumpy
  for (var i = 0; i < VN; i++) {
    var t = stale ? 0 : visT[i];
    visS[i] += (t - visS[i]) * (t > visS[i] ? 0.3 : AN_FALL_K[anFall]);
    var hold = Number(pkHold);
    if (!hold) {
      visPk[i] = 0;
    } else if (visS[i] >= visPk[i]) {
      visPk[i] = visS[i];
      visPkAt[i] = now;
    } else if (now - visPkAt[i] > hold) {
      visPk[i] = Math.max(0, visPk[i] - 0.006);
    }
  }
  // the turntable only redraws its own area: the record and arm, and the title column on the left
  if (bx.vinyl && !visWhole) {
    c.clearRect(440, 140, 1050, 800);
    c.clearRect(0, 380, 445, 460);
  } else {
    c.clearRect(0, 0, 1920, 1080);
    visWhole = false;
  }
  if (bx.vu) {
    vuDynamic(c, bx.vu, stale, visM[0], bx.vu2 ? visVuL : visVu, bx.vu2 ? visPkL : visPeak);
  }
  if (bx.vu2) {
    vuDynamic(c, bx.vu2, stale, visM[1], visVuR, visPkR);
  }
  if (bx.an) {
    anDynamic(c, bx.an, now);
  }
  if (bx.cretes) {
    ridgeDynamic(c, bx.cretes, now);
  }
  if (bx.halo) {
    haloDynamic(c, now);
  }
  if (bx.vinyl) {
    vinylDynamic(c, now);
  }
  if (now - visFrameAt > 1000) {
    visFrameAt = now;
    visHelp();
    if (cardMode !== "jamais" && visMode !== "halo" && visMode !== "vinyle") {
      drawCard("vis");
    }
    if (visAccentAt !== backCount) {
      visAccentAt = backCount;
      visTint();
    }
  }
}
// the blurred cover behind, and its liveliest color for the "cover" palette
function visTint() {
  var bc = $("visBack").getContext("2d"),
    d = null,
    best = -1,
    pickC = [233, 180, 95];
  bc.clearRect(0, 0, BW, BH);
  bc.drawImage($("backdrop"), 0, 0);
  try {
    d = $("backdrop").getContext("2d").getImageData(0, 0, BW, BH).data;
  } catch (e) {
    d = null;
  }
  if (!d) {
    return;
  }
  for (var q = 0; q < d.length; q += 4 * 37) {
    var r = d[q],
      gg = d[q + 1],
      bb = d[q + 2],
      mx = Math.max(r, gg, bb),
      mn = Math.min(r, gg, bb),
      score = (mx - mn) * 1.4 + mx * 0.3;
    if (score > best) {
      best = score;
      pickC = [r, gg, bb];
    }
  }
  var hue = function (c) {
    var r = c[0],
      g = c[1],
      b = c[2],
      mx = Math.max(r, g, b),
      mn = Math.min(r, g, b),
      d = mx - mn || 1,
      h = mx === r ? (g - b) / d : mx === g ? 2 + (b - r) / d : 4 + (r - g) / d;
    return (h * 60 + 360) % 360;
  };
  var lift = function (c) {
    var t = Math.max(c[0], c[1], c[2], 1);
    return c.map(function (v) {
      return Math.round(Math.min(255, ((v * 230) / t) * 0.85 + 38));
    });
  };
  var h1 = hue(pickC),
    second = null,
    best2 = -1;
  for (q = 0; q < d.length; q += 4 * 37) {
    var c2 = [d[q], d[q + 1], d[q + 2]],
      m2 = Math.max(c2[0], c2[1], c2[2]),
      n2 = Math.min(c2[0], c2[1], c2[2]),
      dh = Math.abs(hue(c2) - h1);
    dh = Math.min(dh, 360 - dh);
    var sc = (m2 - n2) * 1.4 + m2 * 0.3;
    if (dh > 40 && m2 - n2 > 30 && sc > best2) {
      best2 = sc;
      second = c2;
    }
  }
  visAccentT = lift(pickC);
  // no second color on the cover: a warm white that sits with any palette
  visAccent2T = second ? lift(second) : [246, 226, 196];
}
function visCard() {
  clearTimeout(visHide);
  if (cardMode === "jamais") {
    $("visual").classList.remove("show");
    return;
  }
  $("visual").classList.add("show");
  if (cardMode === "auto") {
    visHide = setTimeout(function () {
      $("visual").classList.remove("show");
    }, FIRE_SHOW_MS);
  }
}
function visual(on) {
  if (on === visOn) {
    return;
  }
  visOn = on;
  visFromAmbient = false;
  $("visual").classList.toggle("on", on);
  clearTimeout(visRetry);
  if (on) {
    ambient(false);
    if (fireOn) {
      fire(false);
    }
    visFrameAt = 0;
    visLast = 0;
    visKey = "";
    visAccentAt = -1;
    ridge = [];
    cardSong.vis = null;
    $("visAddr").textContent = VIS_PAGE;
    visQr();
    visConnect();
    visHelp();
    visCard();
    requestAnimationFrame(visDraw);
    visToast(4000);
    screenSaver(true);
  } else {
    if (visWs) {
      try {
        visWs.close();
      } catch (e) {
        /* already closed */
      }
      visWs = null;
    }
    clearTimeout(visHide);
    $("visual").classList.remove("show");
    screenSaver(state === "PLAYING");
  }
}
function cycle(set, cur, x) {
  var ks = Object.keys(set);
  return ks[(ks.indexOf(cur) + (x || 1) + ks.length) % ks.length];
}
function pageVisual() {
  openPage(
    {
      id: "visualiseur",
      read: function () {
        return {
          name: "Visualiseur",
          info: visOn ? "Allumé" : "Éteint",
          art: "visual",
          rows: [
            {
              title: visOn ? "Éteindre le visualiseur" : "Allumer le visualiseur",
              help: "Le visualiseur en plein écran. Le bouton du visualiseur dans la barre du bas fait la même chose, Retour ouvre ce qui joue par-dessus, et le bouton l'éteint.",
              run: function () {
                closeList();
                if (visOn) {
                  visual(false);
                } else {
                  go("none");
                  visual(true);
                }
              }
            },
            {
              title: "Affichage",
              val: VIS_MODES[visMode],
              help: "Gauche et droite changent l'affichage directement dans le visualiseur. Vinyle : un disque qui tourne quand la musique joue, sans téléphone, le bras suit la chanson. Visualiseur : la pochette dans un halo de lumière qui change de couleur avec la musique. VU-mètre : une aiguille qui suit le niveau, comme sur un amplificateur. Analyseur : les fréquences de 20 Hz à 20 kHz. Crêtes dansantes : une chaîne de montagnes tirée du spectre, les basses à gauche et les aigus à droite, une crête par bande. Les chaînes derrière reprennent la première avec un léger retard. Le choix se fait ici ou sur la page du téléphone.",
              adjust: function (x) {
                visApply({ mode: cycle(VIS_MODES, visMode, x) });
              }
            },
            {
              title: "Couleur du VU-mètre",
              val: VU_COLORS[vuColor],
              help: "Le cadran du VU-mètre : crème comme les appareils classiques, ambre rétroéclairé, bleu nuit, ou noir.",
              adjust: function (x) {
                visApply({ vu: cycle(VU_COLORS, vuColor, x) });
              }
            },
            {
              title: "Aiguille du VU-mètre",
              val: VU_BALL[vuBall],
              help: "VU classique : l'aiguille amortie des appareils d'époque, qui montre le niveau moyen comme l'oreille le perçoit. Crête (PPM) : elle monte tout de suite à chaque crête et redescend lentement, comme les crêtemètres de studio.",
              adjust: function (x) {
                vuBall = cycle(VU_BALL, vuBall, x);
                store("vuBall", vuBall);
              }
            },
            {
              title: "Référence 0 VU",
              val: VU_REFS[vuRef],
              help: "Automatique convient au micro du téléphone : le 0 suit les passages forts de la musique. Avec une interface branchée à la sortie du WiiM, choisis un niveau fixe : 0 VU correspond alors à ce niveau numérique. −18 dBFS est la norme européenne de studio, −20 dBFS la norme SMPTE, −14 dBFS convient à la musique moderne très compressée. Le double VU-mètre gauche et droite apparaît tout seul quand le téléphone ou l'ordinateur reçoit un signal stéréo.",
              adjust: function (x) {
                visApply({ ref: cycle(VU_REFS, vuRef, x) });
              }
            },
            {
              title: "Style de l'analyseur",
              val: AN_STYLES[anStyle],
              help: "Segments lumineux, barres fines avec un repère de crête, ou une courbe continue.",
              adjust: function (x) {
                visApply({ style: cycle(AN_STYLES, anStyle, x) });
              }
            },
            {
              title: "Maintien des crêtes",
              val: PK_HOLDS[pkHold],
              help: "Combien de temps le repère de crête reste en haut de chaque bande de l'analyseur avant de redescendre. Aucun retire les repères.",
              adjust: function (x) {
                pkHold = cycle(PK_HOLDS, pkHold, x);
                store("pkHold", pkHold);
              }
            },
            {
              title: "Retombée de l'analyseur",
              val: AN_FALLS[anFall],
              help: "La vitesse à laquelle les bandes redescendent après un son. Lente donne un affichage posé, rapide suit chaque note.",
              adjust: function (x) {
                anFall = cycle(AN_FALLS, anFall, x);
                store("anFall", anFall);
              }
            },
            {
              title: "Couleur du spectre",
              val: AN_COLORS[anColor],
              help: "La couleur de l'analyseur et des crêtes. Couleurs de la pochette suit chaque album.",
              adjust: function (x) {
                visApply({ color: cycle(AN_COLORS, anColor, x) });
              }
            },
            {
              title: "Disque du vinyle",
              val: VINYL_DISCS[vinylDisc],
              help: "Pochette en étiquette : la pochette au centre du disque noir, comme un vrai 33 tours. Disque imprimé : la pochette sur tout le disque, comme un picture disc.",
              adjust: function (x) {
                vinylDisc = cycle(VINYL_DISCS, vinylDisc, x);
                store("vinylDisc", vinylDisc);
              }
            },
            {
              title: "Vitesse du vinyle",
              val: VINYL_SPEEDS[vinylRpmMode],
              help: "Automatique : 45 tours pour un single, 33 tours pour un album. Le 45 tours est un disque plus petit.",
              adjust: function (x) {
                vinylRpmMode = cycle(VINYL_SPEEDS, vinylRpmMode, x);
                store("vinylRpm", vinylRpmMode);
              }
            },
            {
              title: "Fiche du titre",
              val: CARD_MODES[cardMode],
              help: "Comme le mode foyer : la fiche apparaît à chaque chanson puis s'efface. Toujours affichée : elle reste. Masquée, plein écran : l'affichage occupe tout l'écran.",
              adjust: function (x) {
                visApply({ card: cycle(CARD_MODES, cardMode, x) });
              }
            },
            {
              title: "Le téléphone",
              val: VIS_PAGE,
              help: "La musique ne passe pas par la télé : un téléphone posé près des enceintes l'écoute pour elle. Ouvre cette adresse sur le téléphone, ou vise le code QR du visualiseur. Le navigateur demandera d'accepter la connexion une fois. Garde la page à l'écran pendant l'écoute, car un téléphone coupe le micro des pages web quand on change d'app."
            }
          ]
        };
      }
    },
    0
  );
}
