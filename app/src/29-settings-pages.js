function pickLang(c) {
  langPick = c;
  store("lang", c);
  setLang();
  LANG0 = lang;
  closeList();
  drawList();
  drawNext();
  drawModes();
  osd(
    tr("Langue") +
      (lang === "fr" ? " : " : ": ") +
      ((
        LANGS.filter(function (l) {
          return l.code === lang;
        })[0] || {}
      ).name || lang)
  );
}
function resetApp() {
  try {
    localStorage.clear();
  } catch (e) {
    /* no storage */
  }
  sent.push("reset");
  if (!dryRun) {
    location.reload();
  }
}

function settingsRows() {
  return [
    {
      title: "Son",
      art: "son",
      sub: "Source, égaliseur, volume, caisson de basse",
      help: "Ce que le WiiM joue et comment il le rend : la source, l'égaliseur, le volume et les réglages du caisson de basse.",
      run: pageSound
    },
    {
      title: "Pièces",
      art: "pieces",
      sub:
        group && group.length
          ? group.length + " autre" + (group.length > 1 ? "s" : "") + " pièce" + (group.length > 1 ? "s" : "") + " dans le groupe"
          : "Jouer dans plusieurs pièces",
      help: "Regroupe d'autres lecteurs WiiM pour jouer la même musique dans plusieurs pièces, avec un volume pour chacune.",
      run: pageRooms
    },
    {
      title: "Affichage",
      art: "affichage",
      sub: "À suivre, mode ambiance, paroles",
      help: "Ce que l'écran montre pendant l'écoute : les prochains titres, le mode ambiance et le décalage des paroles.",
      run: pageDisplay
    },
    {
      title: "Mode foyer",
      art: "fire",
      sub: "Feu " + (fireOn ? "allumé" : "éteint") + " · son " + FIRE_VOL_NAME[fireVol].toLowerCase(),
      help: "Le feu de foyer avec son crépitement, qui joue sur la télé sous la musique du WiiM.",
      run: pageFire
    },
    {
      title: "Visualiseur",
      art: "visual",
      sub: VIS_MODES[visMode],
      help: "Le visualiseur, un VU-mètre, un analyseur ou des crêtes, qui suivent la musique grâce au micro d'un téléphone posé près des enceintes.",
      run: pageVisual
    },
    {
      title: "Télécommande",
      art: "remote",
      sub: (MODELS[remoteModel] || MODELS.solar).name + " · touches à changer",
      help: "Le dessin montre ce que fait chaque touche dans l'app. Certaines touches peuvent faire autre chose, à ton choix.",
      run: pageRemote
    },
    {
      title: "Aide",
      art: "remote",
      sub: "Tutoriel, test de connexion, dépannage",
      help: "Revoir le tutoriel, vérifier que chaque service du serveur répond, et les solutions aux problèmes courants.",
      run: pageHelp
    },
    {
      title: "Système",
      art: "settings",
      sub: "Minuterie, historique, version " + VERSION,
      help: "La minuterie de sommeil, l'historique d'écoute, la version de l'app et sa réinitialisation.",
      run: pageSystem
    },
    {
      title: "Crédits",
      art: "settings",
      sub: "Conception, sources et questions",
      help: "Qui a fait l'app, d'où viennent les textes, les paroles et le feu, et où écrire pour une question.",
      run: pageCredits
    }
  ];
}
function pageCredits() {
  openPage(
    {
      id: "credits",
      read: function () {
        return {
          name: "Crédits",
          info: "WiiM TV " + VERSION,
          art: "settings",
          help: "Une question, un problème ou une idée ? Écris à wiimapp@balgio.ca.",
          rows: [
            {
              title: "Conception",
              val: "Mathieu Giosi",
              help: "WiiM TV est conçue et entretenue par Mathieu Giosi, à Sainte-Sophie, au Québec."
            },
            {
              title: "Instagram",
              val: "@matt_giosi",
              help: "Faite avec amour à Sainte-Sophie, au Québec. Si tu montres l'app sur Instagram, identifie @matt_giosi."
            },
            {
              title: "Soutenir l'app",
              val: "ko-fi.com/mathieugiosi",
              help: "Tu aimes l'app ? Paye-moi une bière ! OK affiche un code à viser avec ton téléphone.",
              run: function () {
                supportShow(true);
              }
            },
            {
              title: "Questions et idées",
              val: "wiimapp@balgio.ca",
              help: "Écris à wiimapp@balgio.ca pour une question, un problème ou une idée. Chaque message est lu."
            },
            {
              title: "Serveur",
              val: "WiiM TV",
              help: "Le serveur fait partie de ce projet, sous licence MIT. Il s'inspire de WiiM Now Playing de cvdlinden et reste compatible avec lui."
            },
            {
              title: "Textes sur les artistes",
              val: "Wikipédia, Wikidata",
              help: "Les biographies et les fiches viennent de Wikipédia et de Wikidata, sous licence CC BY-SA."
            },
            {
              title: "Crédits des albums",
              val: "MusicBrainz",
              help: "Les notes et les crédits des albums viennent de MusicBrainz, dont les données sont sous licence CC0."
            },
            { title: "Paroles", val: "LRCLIB", help: "Les paroles synchronisées viennent de LRCLIB, une base libre et ouverte." },
            {
              title: "Feu et crépitement",
              val: "Pexels",
              help: "La vidéo du foyer et le son du crépitement viennent de Pexels, sous la licence Pexels."
            },
            {
              title: "Code",
              val: "socket.io, qrcode-generator",
              help: "Le client socket.io et qrcode-generator de Kazuhiko Arase, tous deux sous licence MIT."
            }
          ]
        };
      }
    },
    0
  );
}
function openSettings() {
  list = null;
  send("device-api", "getSubLPF");
  askGroup();
  openPage(
    {
      id: "settings",
      read: function () {
        return { name: "Réglages", info: deviceName, art: "settings", rows: settingsRows() };
      }
    },
    0
  );
}

// the first row of Son and Caisson: which WiiM these settings change (the one shown, unless another is chosen)
function soundDeviceRow() {
  return {
    title: "Appareil",
    val: playerName(soundLoc) || deviceName || "WiiM affiché",
    help: "Le WiiM que ces réglages changent. Par défaut, celui que la télé affiche. OK pour en choisir un autre.",
    run: choices("Appareil", "Le WiiM à régler", function () {
      return players.map(function (p) {
        return {
          title: p.friendlyName,
          sub: p.modelName,
          now: p.location === (soundLoc || masterLoc),
          run: function () {
            setSound(p.location);
            closeList();
          }
        };
      });
    })
  };
}
function withDevice(rows) {
  return perTvServer && players.length > 1 ? [soundDeviceRow()].concat(rows) : rows;
}
function pageSound() {
  resetSound();
  openPage(
    {
      id: "son",
      read: function () {
        var other = !!soundLoc;
        return {
          name: "Son",
          info: playerName(soundLoc) || deviceName,
          art: "son",
          help: "Chaque choix s'applique tout de suite au WiiM.",
          rows: withDevice([
            {
              title: "Volume",
              val: volume === null ? "?" : volume + " %",
              adjust: function (x) {
                setVolume(x);
              },
              help: "Gauche et Droite changent le volume du WiiM. Les touches de volume de la télécommande font la même chose partout dans l'app."
            },
            {
              mute: true,
              title: muted ? "Remettre le son" : "Couper le son",
              val: muted ? "Coupé" : "Actif",
              help: "Coupe la sortie du WiiM sans changer le volume. La touche sourdine de la télécommande fait la même chose.",
              run: function () {
                if (ready()) {
                  toggleMute();
                  drawList();
                }
              }
            },
            {
              title: "Source",
              val: "Choisir",
              help: "Change l'entrée que le WiiM joue : le réseau (Qobuz, Spotify, AirPlay et les autres), le HDMI de la télé, l'optique, l'entrée ligne, le phono ou le Bluetooth.",
              run: choices("Source", "Change ce que le WiiM joue", function () {
                return [
                  api("Réseau (Wi-Fi / Ethernet)", "setPlayerCmd:switchmode:wifi"),
                  api("HDMI ARC (télé)", "setPlayerCmd:switchmode:HDMI"),
                  api("Optique", "setPlayerCmd:switchmode:optical"),
                  api("Entrée ligne", "setPlayerCmd:switchmode:line-in"),
                  api("Phono", "setPlayerCmd:switchmode:phono"),
                  api("Bluetooth", "setPlayerCmd:switchmode:bluetooth")
                ];
              })
            },
            {
              title: "Égaliseur",
              val: eqList.length ? eqList.length + " réglages" : "Liste non reçue",
              help: "Les courbes d'égalisation enregistrées dans le WiiM. « Désactivé » rend le son sans aucune correction, ce que préfèrent la plupart des audiophiles.",
              run: function () {
                if (!eqList.length) {
                  osd("Liste non reçue");
                  return;
                }
                choices("Égaliseur", "", function () {
                  return [api("Désactivé", "EQOff", "Égaliseur désactivé")].concat(
                    eqList.map(function (n) {
                      return api(n, "EQLoad:" + n, "Égaliseur : " + n);
                    })
                  );
                })();
              }
            },
            {
              title: "Chemin du signal",
              val: "Voir",
              help: "Ce que le WiiM fait au son entre la source et la sortie : format, égaliseur, volume, caisson, et si le signal reste bit-perfect.",
              run: pageSignal
            },
            {
              title: "Caisson de basse",
              art: "caisson",
              val: sub ? sub.cross + " Hz · " + db(sub.level) : "Lecture...",
              help: "Fréquence de coupure, niveau, délai et phase du caisson branché au WiiM.",
              run: pageSub
            }
          ]).filter(function (r) {
            // volume, mute and the signal path belong to the WiiM the TV shows
            return !other || (["Volume", "Chemin du signal"].indexOf(r.title) === -1 && !r.mute);
          })
        };
      }
    },
    0
  );
}

function pageSub() {
  if (!(list && list.id === "son")) {
    resetSound();
  }
  send("device-api", "getSubLPF");
  openPage(
    {
      id: "caisson",
      read: function () {
        if (!sub) {
          return {
            name: "Caisson de basse",
            info: "Lecture des réglages du WiiM...",
            art: "caisson",
            rows: withDevice([
              {
                title: "Relire les réglages",
                run: function () {
                  send("device-api", "getSubLPF");
                }
              }
            ])
          };
        }
        return {
          name: "Caisson de basse",
          info: (soundLoc ? playerName(soundLoc) + " · " : "") + (sub.plugged ? "Caisson détecté" : "Aucun caisson détecté"),
          art: "caisson",
          rows: withDevice([
            {
              title: "Niveau",
              val: db(sub.level),
              adjust: function (x, r) {
                subStep("level", x, r);
              },
              help: "Le volume du caisson par rapport aux enceintes. Monte-le si les basses manquent, baisse-le si elles couvrent les voix. De −15 à +15 dB."
            },
            {
              title: "Fréquence de coupure",
              val: sub.cross + " Hz",
              adjust: function (x, r) {
                subStep("cross", x, r);
              },
              help: "Sous cette fréquence, le son va au caisson. Choisis une valeur un peu au-dessus de la limite basse de tes enceintes : 80 Hz convient à la plupart des enceintes de bibliothèque. Garde la touche pour aller plus vite."
            },
            {
              title: "Délai",
              val: delayWords(sub.sub_delay),
              adjust: function (x, r) {
                subStep("sub_delay", x, r);
              },
              help: "Aligne le caisson sur les enceintes quand ils ne sont pas à la même distance. Vers la droite, le caisson joue plus tard. Vers la gauche, ce sont les enceintes qui attendent."
            },
            {
              title: "Phase",
              val: sub.phase + "°",
              adjust: function () {
                subToggle("phase", 0, 180);
              },
              run: function () {
                subToggle("phase", 0, 180);
              },
              help: "Inverse le caisson. Garde la position qui donne les basses les plus pleines à ta place d'écoute, souvent 0° quand le caisson est près des enceintes."
            },
            {
              title: "Basses aux enceintes",
              val: sub.main_filter ? "Retirées" : "Gardées",
              adjust: function () {
                subToggle("main_filter", 1, 0);
              },
              run: function () {
                subToggle("main_filter", 1, 0);
              },
              help: "« Retirées » laisse toutes les basses sous la coupure au caisson, ce qui soulage les enceintes. « Gardées » les fait jouer aussi par les enceintes, pour plus de corps avec de petits haut-parleurs."
            },
            {
              title: "Filtre du caisson",
              val: sub.sub_filter ? "Par le WiiM" : "Contourné",
              adjust: function () {
                subToggle("sub_filter", 1, 0);
              },
              run: function () {
                subToggle("sub_filter", 1, 0);
              },
              help: "Le WiiM coupe le haut du signal envoyé au caisson. Contourne ce filtre seulement si le caisson a son propre filtre, réglé à la main."
            },
            {
              title: "Revenir aux valeurs d'origine",
              help: "Remet les réglages lus la première fois que cette page a été ouverte sur cette télé.",
              run: subRestore
            },
            {
              title: "Relire les réglages",
              help: "Relit les valeurs dans le WiiM, par exemple après un changement fait dans l'app WiiM Home.",
              run: function () {
                send("device-api", "getSubLPF");
                osd("Lecture du caisson");
              }
            }
          ])
        };
      }
    },
    0
  );
}

// every WiiM on the network: OK shows one on this TV, OK held makes it this TV's default
function pageWiims() {
  var help = "OK : afficher ce WiiM sur cette télé. Garder OK enfoncé : en faire son WiiM par défaut. Les autres télés gardent le leur.";
  openPage(
    {
      id: "wiims",
      read: function () {
        return {
          name: "WiiM du réseau",
          info: "Bêta : chaque télé a son WiiM par défaut",
          art: "pieces",
          help: help,
          rows: players.map(function (p) {
            var mark = p.location === defaultLoc() ? "Par défaut" : p.location === masterLoc ? "Affiché" : "";
            return {
              title: p.friendlyName,
              val: mark || p.modelName.replace(/^WiiM /, ""),
              now: p.location === masterLoc,
              help: help,
              run: function () {
                showPlayer(p);
              },
              hold: function () {
                makeDefault(p);
              }
            };
          })
        };
      }
    },
    Math.max(
      0,
      players.findIndex(function (p) {
        return p.location === masterLoc;
      })
    )
  );
}

function pageRooms() {
  askGroup();
  openPage(
    {
      id: "pieces",
      read: function () {
        var rows = [],
          inGroup = {};
        (group || []).forEach(function (x) {
          inGroup[x.ip] = true;
        });
        if (perTv() && players.length > 1) {
          rows.push({
            title: deviceName || "WiiM affiché",
            val: "Changer",
            help: "Le WiiM que cette télé affiche et contrôle. Les autres télés gardent le leur. OK pour voir tous les WiiM du réseau.",
            run: pageWiims
          });
          rows.push({
            title: "WiiM par défaut",
            val: playerName(defaultLoc()) || "Choisir",
            help: "Le seul WiiM que cette télé affiche au démarrage. Ce qui joue sur un autre WiiM n'apparaît pas ici. Raccourci : garde OK enfoncé sur un WiiM dans la liste.",
            run: choices("WiiM par défaut", "Le WiiM que cette télé affiche au démarrage", function () {
              return players.map(function (p) {
                return {
                  title: p.friendlyName,
                  sub: p.modelName,
                  now: p.location === defaultLoc(),
                  run: function () {
                    makeDefault(p);
                    closeList();
                  }
                };
              });
            })
          });
        } else {
          rows.push({
            title: deviceName || "WiiM principal",
            val: players.length > 1 ? "Changer" : "Principal",
            help:
              (perTv()
                ? "Le lecteur que cette télé montre. Les autres télés gardent le leur."
                : "Le lecteur que cette télé contrôle. Les autres pièces suivent sa musique.") +
              (players.length > 1 ? " OK pour contrôler un autre lecteur." : ""),
            run: function () {
              if (players.length < 2) {
                return;
              }
              choices("Lecteur contrôlé", "Le lecteur que cette télé contrôle", function () {
                return players.map(function (p) {
                  return {
                    title: p.friendlyName,
                    sub: p.modelName,
                    now: p.location === masterLoc,
                    run: function () {
                      controlPlayer(p);
                    }
                  };
                });
              })();
            }
          });
        }
        (group || []).forEach(function (x) {
          rows.push({
            title: x.name,
            val: x.mute ? "Muet" : x.volume + " %",
            adjust: function (d) {
              slaveVolume(x, d);
            },
            help: "Gauche et Droite règlent le volume de cette pièce seulement. OK pour couper son son ou la retirer du groupe.",
            run: function () {
              openPage(
                {
                  id: "piece",
                  read: function () {
                    return {
                      name: x.name,
                      info: "Pièce du groupe",
                      art: "pieces",
                      rows: [
                        {
                          title: x.mute ? "Remettre le son de la pièce" : "Couper le son de la pièce",
                          run: function () {
                            x.mute = !x.mute;
                            send("device-api", "multiroom:SlaveMute:" + x.ip + ":" + (x.mute ? 1 : 0));
                            closeList();
                          }
                        },
                        {
                          title: "Retirer du groupe",
                          help: "La pièce arrête de jouer la musique du groupe. Tu peux l'ajouter de nouveau ensuite.",
                          run: function () {
                            send("device-api", "multiroom:SlaveKickout:" + x.ip);
                            group = group.filter(function (g) {
                              return g !== x;
                            });
                            closeList();
                            setTimeout(askGroup, 2000);
                          }
                        }
                      ]
                    };
                  }
                },
                0
              );
            }
          });
        });
        players.forEach(function (p) {
          var m = /\/\/([0-9.]+)/.exec(p.location || ""),
            ip = m ? m[1] : "";
          if (p.location === masterLoc || inGroup[ip]) {
            return;
          }
          rows.push({
            title: "Ajouter " + p.friendlyName,
            val: p.modelName.replace(/^WiiM /, ""),
            help: "Ce lecteur rejoint le groupe et joue la même musique, en synchro. L'opération prend quelques secondes.",
            run: function () {
              joinRoom(p);
            }
          });
        });
        if (group && group.length) {
          rows.push({
            title: "Dissoudre le groupe",
            help: "Chaque pièce redevient indépendante. La musique continue seulement sur le lecteur principal.",
            run: function () {
              send("device-api", "multiroom:Ungroup");
              group = [];
              drawList();
              setTimeout(askGroup, 2000);
            }
          });
        }
        rows.push({
          title: "Chercher d'autres lecteurs",
          help:
            (players.length < 2
              ? "Aucun autre lecteur WiiM n'a été trouvé sur le réseau pour l'instant. Le caisson WiiM Sub Pro ne compte pas comme une pièce : il se règle dans Son, Caisson de basse. "
              : "") + "La recherche prend environ cinq secondes.",
          run: function () {
            emitRaw("devices-refresh");
            osd("Recherche des lecteurs");
            setTimeout(function () {
              emitRaw("devices-get");
              askGroup();
            }, 5000);
          }
        });
        return {
          name: "Pièces",
          info:
            group === null
              ? "Lecture du groupe..."
              : group.length
                ? group.length + 1 + " pièces jouent ensemble"
                : "Aucun groupe en ce moment",
          art: "pieces",
          rows: rows
        };
      }
    },
    0
  );
}

function pageDisplay() {
  openPage(
    {
      id: "affichage",
      read: function () {
        return {
          name: "Affichage",
          info: "Ce que l'écran montre",
          art: "affichage",
          rows: [
            {
              title: "À suivre",
              val: nextOn ? "Affiché" : "Masqué",
              help: "Les trois prochains titres de la file, sous le titre en cours.",
              adjust: function () {
                nextOn = !nextOn;
                store("upNext", nextOn ? "1" : "0");
                drawNext();
              },
              run: function () {
                nextOn = !nextOn;
                store("upNext", nextOn ? "1" : "0");
                drawNext();
                drawList();
              }
            },
            {
              title: "Mode ambiance",
              val: ambientMin ? "Après " + ambientMin + " min" : "Désactivé",
              help: "Après un moment sans toucher à la télécommande, la pochette s'affiche en grand avec un fond flou. N'importe quelle touche ramène l'écran normal.",
              adjust: function (x) {
                var steps = [0, 2, 5, 10, 20],
                  n = Math.max(0, Math.min(steps.length - 1, steps.indexOf(ambientMin) + x));
                ambientMin = steps[n];
                store("ambientMin", String(ambientMin));
              }
            },
            {
              title: "Le mode ambiance montre",
              val: AMB_KINDS[ambKind],
              help: "La pochette en grand avec un fond flou, ou le visualiseur sur l'affichage choisi, le vinyle par exemple. N'importe quelle touche ramène l'écran normal.",
              adjust: function (x) {
                ambKind = cycle(AMB_KINDS, ambKind, x);
                store("ambKind", ambKind);
              }
            },
            {
              title: "Gradation la nuit",
              val: NIGHTS[night],
              help: "Le soir, tout l'écran baisse doucement de moitié, jusqu'à 7 h le matin. Pratique quand la télé reste allumée dans une pièce sombre.",
              adjust: function (x) {
                night = cycle(NIGHTS, night, x);
                store("night", night);
                nightCheck();
              }
            },
            {
              title: "Fondu des couleurs",
              val: FADES[fadeMs],
              help: "Le temps que prennent les changements : une pochette qui laisse place à la suivante, le fond flou, et les couleurs du visualiseur. Aucun change tout d'un coup.",
              adjust: function (x) {
                var ks = Object.keys(FADES)
                    .map(Number)
                    .sort(function (a, b) {
                      return a - b;
                    }),
                  n = Math.max(0, Math.min(ks.length - 1, ks.indexOf(fadeMs) + x));
                fadeMs = ks[n];
                store("fadeMs", String(fadeMs));
              }
            },
            {
              title: "Fondu sur un titre choisi",
              val: fadePick ? "Activé" : "Désactivé",
              help: "Quand tu choisis ou sautes une chanson, la pochette et les couleurs changent d'un coup. Active ce réglage pour qu'elles passent aussi en fondu. À la fin naturelle d'une chanson, le fondu se fait toujours.",
              adjust: function () {
                fadePick = !fadePick;
                store("fadePick", fadePick ? "1" : "0");
              },
              run: function () {
                fadePick = !fadePick;
                store("fadePick", fadePick ? "1" : "0");
              }
            },
            {
              title: "Décalage des paroles",
              val: offsetWords(),
              help: "Si les paroles arrivent trop tôt ou trop tard, décale-les par pas d'une demi-seconde. Droite : plus tôt. Gauche : plus tard. OK remet à zéro. Le choix est gardé sur le serveur.",
              adjust: function (x) {
                shiftLyrics(x * 500);
              },
              run: function () {
                shiftLyrics(0);
                drawList();
              }
            }
          ]
        };
      }
    },
    0
  );
}

function pageFire() {
  openPage(
    {
      id: "foyer",
      read: function () {
        return {
          name: "Mode foyer",
          info: fireOn ? "Le feu est allumé" : "Le feu est éteint",
          art: "fire",
          rows: [
            {
              title: fireOn ? "Éteindre le feu" : "Allumer le feu",
              help: "Le bouton du feu dans la barre du bas fait la même chose. En mode foyer, Haut et Bas règlent le crépitement, OK ramène la barre, Retour éteint le feu.",
              run: function () {
                closeList();
                if (fireOn) {
                  fire(false);
                } else {
                  go("none");
                  fire(true);
                }
              }
            },
            {
              title: "Son du feu",
              val: FIRE_VOL_NAME[fireVol],
              help: "Le crépitement joue sur la télé, sous la musique du WiiM. Gauche et Droite changent son niveau.",
              adjust: function (x) {
                var lv = Math.max(0, Math.min(3, Number(fireVol) + x));
                fireVol = String(lv);
                store("fireVol", fireVol);
                fireSound();
              }
            }
          ]
        };
      }
    },
    0
  );
}

function pageRemote() {
  openPage(
    {
      id: "telecommande",
      read: function () {
        var m = MODELS[remoteModel] || MODELS.solar,
          pad = remoteModel === "classic" ? "" : "Les chiffres et les couleurs sont dans le pavé 123 de la télécommande. ";
        var rows = [
          {
            title: "Modèle",
            val: m.name,
            help: m.help + " OK pour changer de modèle.",
            run: function () {
              choices("Modèle", "Le modèle de télécommande", function () {
                return Object.keys(MODELS).map(function (k) {
                  return {
                    title: MODELS[k].name,
                    sub: MODELS[k].sub,
                    help: MODELS[k].help,
                    art: "remote:" + k,
                    now: remoteModel === k,
                    run: function () {
                      setModel(k);
                    }
                  };
                });
              })();
            }
          }
        ];
        Object.keys(keyMap)
          .sort(function (a, b) {
            var o = [codeOf("ChannelUp"), codeOf("ChannelDown"), 403, 404, 405, 406],
              x = o.indexOf(Number(a)),
              y = o.indexOf(Number(b));
            return (x < 0 ? 99 : x) - (y < 0 ? 99 : y) || a - b;
          })
          .forEach(function (code) {
            rows.push({
              title: keyName(code),
              val: ACTIONS[keyMap[code]],
              help: (/^40[3-6]$/.test(code) ? pad : "") + "OK pour choisir ce que fait cette touche dans l'app.",
              run: function () {
                actionPage(code);
              }
            });
          });
        rows.push({
          title: "Apprendre une touche",
          val: learning ? "Appuie sur une touche..." : "",
          help: "OK, puis appuie sur la touche de ta télécommande à configurer, puis choisis son rôle. Les flèches, OK, Retour et le volume gardent leur rôle. Retour annule.",
          run: function () {
            learning = true;
            drawList();
            osd("Appuie sur la touche à configurer");
          }
        });
        rows.push({
          title: "Chiffres 1 à 9",
          val: "Préréglages",
          help: "Chaque chiffre lance le préréglage du WiiM qui porte ce numéro, comme dans l'app WiiM Home. " + pad
        });
        rows.push({
          title: "Rétablir les touches d'origine",
          help: "Remet chaque touche à son rôle de départ : Chaîne + et − pour changer de titre, rouge pour le feu, vert pour les paroles, jaune pour la file, bleu pour la bibliothèque. Les touches apprises sont oubliées.",
          run: function () {
            keyMap = defaultMap();
            saveKeys();
            osd("Touches d'origine rétablies");
            drawList();
          }
        });
        return { name: "Télécommande", info: m.name, art: "remote", rows: rows };
      }
    },
    0
  );
}

function pageSystem() {
  openPage(
    {
      id: "systeme",
      read: function () {
        return {
          name: "Système",
          info: "WiiM TV " + VERSION,
          art: "settings",
          rows: [
            {
              title: "Minuterie de sommeil",
              val: "Choisir",
              help: "Le WiiM s'éteint tout seul après le délai choisi.",
              run: choices("Minuterie", "Le WiiM s'éteint après le délai", function () {
                return [api("Annuler la minuterie", "setShutdown:-1", "Minuterie annulée")].concat(
                  [15, 30, 45, 60, 90].map(function (m) {
                    return api(m + " minutes", "setShutdown:" + m * 60, "Arrêt dans " + m + " minutes");
                  })
                );
              })
            },
            {
              title: "Historique d'écoute",
              sub: pastState || (past.length ? "Dernier : " + past[0].title : "Rien encore"),
              help: "Les derniers titres écoutés sur le WiiM, notés par le serveur. OK sur un titre pour le rejouer.",
              run: openHistory
            },
            {
              title: "Rafraîchir la bibliothèque",
              help: "Relit les albums, listes et préréglages, par exemple après un ajout dans l'app WiiM Home.",
              run: function () {
                loadedAt = 0;
                loadLibrary();
                send("device-api", "getPresetInfo");
                osd("Rafraîchissement");
              }
            },
            {
              title: "Mises à jour",
              val:
                upd.latest && newerThan(upd.latest, VERSION) && (store("upd.active") || "") !== upd.latest
                  ? "Version " + upd.latest + " disponible"
                  : VERSION,
              help: "Chercher et installer une nouvelle version de l'app, choisir le mode, ou revenir à une version précédente.",
              run: pageUpdates
            },
            {
              title: "Statistiques anonymes",
              val: statsOn() ? "Actives" : "Coupées",
              help: "Une fois par jour, l'app envoie un identifiant tiré au hasard, sa version et sa langue, pour compter combien de télés utilisent WiiM TV. Aucune adresse, aucun nom, rien de ce que tu écoutes. Couper ce réglage arrête l'envoi.",
              adjust: function () {
                store("stats", statsOn() ? "0" : "1");
              },
              run: function () {
                store("stats", statsOn() ? "0" : "1");
                drawList();
              }
            },
            {
              title: "Adresse du serveur",
              val: HOST || "Aucune",
              help: "L'adresse IP de l'ordinateur où tourne le serveur WiiM TV avec Docker. OK pour la changer ou chercher le serveur de nouveau. L'app redémarre après le changement.",
              run: function () {
                setupOpen("manual");
              }
            },
            {
              title: "Infos de diagnostic",
              val: debugOn ? "Affichées" : "Masquées",
              help: "Montre la version, la taille de l'écran et de la pochette en haut à droite quand la barre est ouverte, et les messages d'erreur du mode foyer. Utile pour un dépannage, masqué sinon.",
              adjust: function () {
                debugOn = !debugOn;
                store("debug", debugOn ? "1" : "0");
                debugApply();
              },
              run: function () {
                debugOn = !debugOn;
                store("debug", debugOn ? "1" : "0");
                debugApply();
                drawList();
              }
            },
            {
              title: "Cles des services (debug)",
              val: "OK",
              help: "Temporaire : montre le NOM des champs que le WiiM donne pour chaque service, jamais leur valeur. Sert a batir la recherche. A retirer avant la publication.",
              run: function () {
                probeServiceKeys();
                go("none");
              }
            },
            {
              title: "À propos",
              val: VERSION,
              help:
                "WiiM TV " +
                VERSION +
                ", pour les télés Samsung. Lecteur : " +
                (deviceName || "inconnu") +
                (masterIp() ? " (" + masterIp() + ")" : "") +
                ". Serveur : " +
                (HOST || "aucun") +
                ", port 8098."
            },
            {
              title: "Langue",
              val:
                (
                  LANGS.filter(function (l) {
                    return l.code === lang;
                  })[0] || {}
                ).name || lang,
              help: "Langue de l'app. « Automatique » suit la langue de la télé.",
              run: function () {
                openPage(
                  {
                    id: "langue",
                    read: function () {
                      var tvName = (
                        LANGS.filter(function (l) {
                          return l.code === tvLang;
                        })[0] || { name: tvLang }
                      ).name;
                      return {
                        name: "Langue",
                        info: "Langue de l'app. « Automatique » suit la langue de la télé.",
                        art: "affichage",
                        rows: [
                          {
                            title: "Automatique (" + tvName + ")",
                            now: langPick === "auto",
                            run: function () {
                              pickLang("auto");
                            }
                          }
                        ].concat(
                          LANGS.map(function (l) {
                            var c = coverage(l.code);
                            return {
                              title: l.name,
                              now: langPick === l.code,
                              sub:
                                c === 0
                                  ? "Traduction à venir, l'anglais la remplace pour l'instant"
                                  : c < 100
                                    ? "Traduction partielle : " + c + " %"
                                    : "",
                              run: function () {
                                pickLang(l.code);
                              }
                            };
                          })
                        )
                      };
                    }
                  },
                  0
                );
              }
            },
            {
              title: "Réinitialiser l'application",
              art: "reset",
              help: "Efface tous les réglages de l'app sur cette télé. Une confirmation sera demandée.",
              run: function () {
                openPage(
                  {
                    id: "reset",
                    read: function () {
                      return {
                        name: "Réinitialiser l'application",
                        info: "Cette action ne peut pas être annulée",
                        art: "reset",
                        help: "Tous les réglages de l'app sur cette télé seront effacés : les touches de la télécommande, le son du feu, le mode ambiance, l'affichage des titres à suivre et les valeurs d'origine du caisson. Les réglages du WiiM lui-même ne changent pas. L'app redémarre ensuite.",
                        rows: [
                          { title: "Annuler", run: closeList },
                          { title: "Oui, tout effacer et redémarrer", run: resetApp }
                        ]
                      };
                    }
                  },
                  0
                );
              }
            }
          ]
        };
      }
    },
    0
  );
}

function closeList() {
  var p = list && list.parent,
    at = list ? list.parentAt : 0;
  if (p) {
    list = p;
    listAt = at;
    go("list");
  } else {
    resetSound();
    go("controls");
  }
}
