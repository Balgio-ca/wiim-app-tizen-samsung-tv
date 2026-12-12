// ---- first start: find the WiiM TV server on the network, or type its address with the remote ----
var setupOn = false,
  setupStep = "",
  setupAt = 0,
  setupFound = [],
  setupScanning = false,
  setupScanId = 0,
  setupAddr = "",
  setupNote = "",
  setupPrefixes = [];
var PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"];
function hit(url, method, ms, done) {
  var x = new XMLHttpRequest(),
    over = false;
  function end(status, text) {
    if (over) {
      return;
    }
    over = true;
    try {
      x.abort();
    } catch (e) {
      /* done */
    }
    done(status, text || "");
  }
  try {
    x.open(method, url);
    x.timeout = ms;
    x.onload = function () {
      end(x.status || 0, x.responseText);
    };
    x.onerror = x.ontimeout = function () {
      end(0);
    };
    x.send();
  } catch (e) {
    end(0);
  }
  setTimeout(function () {
    end(0);
  }, ms + 400);
}
// any HTTP answer counts, even one the browser may not read (no CORS header): only a dead port fails
function reach(url, ms, done) {
  var over = false,
    ctl = window.AbortController ? new AbortController() : null;
  function end(ok) {
    if (!over) {
      over = true;
      done(ok);
    }
  }
  setTimeout(function () {
    if (ctl) {
      ctl.abort();
    }
    end(false);
  }, ms);
  try {
    fetch(url, { mode: "no-cors", cache: "no-store", signal: ctl ? ctl.signal : undefined }).then(
      function () {
        end(true);
      },
      function () {
        end(false);
      }
    );
  } catch (e) {
    end(false);
  }
}
// a WiiM TV server answers the socket.io handshake on 8098
function probe(host, ms, done) {
  hit("http://" + host + ":8098/socket.io/?EIO=4&transport=polling&t=" + Date.now(), "GET", ms, function (st, text) {
    done(st === 200 && text.indexOf('"sid"') !== -1);
  });
}
// the TV's own network, when the browser tells it; the usual home networks after it
function localPrefix(done) {
  var said = false,
    pc;
  function give(p) {
    if (said) {
      return;
    }
    said = true;
    try {
      pc.close();
    } catch (e) {
      /* closed */
    }
    done(p);
  }
  try {
    // the TV's own address, from Samsung's network API (needs the network.public privilege)
    var ip = String(webapis.network.getIp() || "");
    var own = /^(\d+\.\d+\.\d+)\.\d+$/.exec(ip);
    if (own && isIPv4(ip)) {
      give(own[1]);
      return;
    }
  } catch (e) {
    /* not on a TV, or no network API: ask the browser */
  }
  try {
    pc = new RTCPeerConnection({ iceServers: [] });
    pc.createDataChannel("x");
    pc.onicecandidate = function (ev) {
      var m = ev && ev.candidate && /(\d+\.\d+\.\d+)\.\d+ \d+ typ host/.exec(ev.candidate.candidate);
      if (m && /^(10|172|192)\./.test(m[1])) {
        give(m[1]);
      }
    };
    pc.createOffer()
      .then(function (o) {
        return pc.setLocalDescription(o);
      })
      .catch(function () {
        give("");
      });
  } catch (e) {
    give("");
    return;
  }
  setTimeout(function () {
    give("");
  }, 1500);
}
function setupScan() {
  var id = ++setupScanId;
  setupFound = [];
  setupScanning = true;
  setupNote = "Recherche du serveur...";
  setupAt = 0;
  drawSetup();
  localPrefix(function (mine) {
    setupPrefixes = [
      mine,
      "192.168.0",
      "192.168.1",
      "192.168.2",
      "192.168.68",
      "192.168.86",
      "192.168.50",
      "192.168.100",
      "10.0.0",
      "10.0.1",
      "10.1.1",
      "172.16.0"
    ].filter(function (p, i, a) {
      return p && a.indexOf(p) === i;
    });
    var n = 0;
    (function net() {
      if (id !== setupScanId || !setupOn) {
        return;
      }
      if (setupFound.length === 1) {
        // one server on the network: connect to it, nothing to choose
        setupScanning = false;
        setupTry(setupFound[0]);
        return;
      }
      if (setupFound.length || n >= setupPrefixes.length) {
        setupScanning = false;
        setupNote = setupFound.length
          ? setupFound.length > 1
            ? "Plusieurs serveurs trouvés. Choisis le tien."
            : "Serveur trouvé."
          : "Aucun serveur trouvé sur les réseaux habituels. Entre son adresse à la main.";
        drawSetup();
        return;
      }
      var pre = setupPrefixes[n++],
        next = 1,
        live = 0;
      setupNote = "Recherche sur " + pre + ".x (" + n + " sur " + setupPrefixes.length + ")";
      drawSetup();
      (function more() {
        if (id !== setupScanId) {
          return;
        }
        while (live < 48 && next <= 254) {
          live++;
          (function (h) {
            probe(h, 1500, function (ok) {
              live--;
              if (id !== setupScanId) {
                return;
              }
              if (ok && setupFound.indexOf(h) === -1) {
                setupFound.push(h);
                drawSetup();
              }
              if (next > 254 && !live) {
                net();
              } else {
                more();
              }
            });
          })(pre + "." + next++);
        }
      })();
    })();
  });
}
function setupOpen(step) {
  setupOn = true;
  $("setup").classList.add("on");
  setupGo(step);
}
function setupClose() {
  setupOn = false;
  setupScanId++;
  $("setup").classList.remove("on");
}
function setupGo(step) {
  setupStep = step;
  setupAt = 0;
  setupNote = "";
  if (step === "search") {
    setupScan();
    return;
  }
  if (step === "manual") {
    setupScanId++;
    setupAddr = setupAddr || HOST || (setupPrefixes[0] || "192.168.1") + ".";
  }
  drawSetup();
}
function setupTry(host) {
  setupScanId++;
  setupStep = "test";
  setupAddr = host;
  setupNote = "Connexion à " + host + "...";
  setupAt = 0;
  drawSetup();
  probe(host, 4000, function (ok) {
    if (!setupOn || setupStep !== "test") {
      return;
    }
    if (ok) {
      store("server", host);
      setupNote = "Connecté. L'app redémarre...";
      drawSetup();
      setTimeout(function () {
        location.reload();
      }, 900);
      return;
    }
    setupNote = "Aucun serveur WiiM TV ne répond à " + host + ". Vérifie qu'il tourne et que la télé est sur le même réseau.";
    drawSetup();
  });
}
// what each step shows, and the choices OK can take
function setupView() {
  var back = HOST ? [{ t: "Annuler", run: setupClose }] : [];
  if (setupStep === "welcome") {
    return {
      title: "Bienvenue dans WiiM TV",
      text: "L'app a besoin du serveur WiiM TV, installé avec Docker sur un appareil de ton réseau qui reste allumé, comme un NAS ou un Raspberry Pi.\n\nUne fois par jour, l'app envoie un compte anonyme pour savoir combien de télés l'utilisent. Réglages > Système permet de le couper.\n\nFaite avec amour à Sainte-Sophie, au Québec. Si tu la montres sur Instagram, identifie @matt_giosi.",
      opts: [
        {
          t: "Chercher le serveur",
          run: function () {
            setupGo("search");
          }
        },
        {
          t: "Entrer l'adresse",
          run: function () {
            setupGo("manual");
          }
        }
      ].concat(back)
    };
  }
  if (setupStep === "search") {
    return {
      title: "Recherche du serveur",
      text: setupNote,
      busy: setupScanning,
      qr: !setupScanning && !setupFound.length,
      opts: setupFound
        .map(function (h) {
          return {
            t: "Serveur à " + h,
            run: function () {
              setupTry(h);
            }
          };
        })
        .concat(setupScanning ? [] : [{ t: "Chercher de nouveau", run: setupScan }])
        .concat([
          {
            t: "Entrer l'adresse",
            run: function () {
              setupGo("manual");
            }
          }
        ])
        .concat(back)
    };
  }
  if (setupStep === "test") {
    var failed = setupNote.indexOf("Aucun") === 0;
    return {
      title: "Connexion",
      text: setupNote,
      busy: !failed,
      opts: failed
        ? [
            {
              t: "Réessayer",
              run: function () {
                setupTry(setupAddr);
              }
            },
            {
              t: "Modifier l'adresse",
              run: function () {
                setupGo("manual");
              }
            },
            {
              t: "Chercher le serveur",
              run: function () {
                setupGo("search");
              }
            }
          ]
        : []
    };
  }
  return {
    title: "Adresse du serveur",
    text: "Entre l'adresse IP de l'appareil où tourne le serveur, par exemple 192.168.1.50. Elle se trouve dans la liste des appareils de ton routeur.\n\nLes touches chiffrées de la télécommande fonctionnent aussi.",
    pad: true,
    opts: [
      {
        t: "Se connecter",
        run: function () {
          if (isIPv4(setupAddr)) {
            setupTry(setupAddr);
          } else {
            setupNote = "Cette adresse n'est pas complète.";
            drawSetup();
          }
        }
      }
    ].concat(back)
  };
}
function drawSetup() {
  if (!setupOn) {
    return;
  }
  var v = setupView(),
    box = $("suRight"),
    n = 0;
  $("suTitle").textContent = tr(v.title);
  $("suText").textContent = tr(v.pad ? v.text : v.text || "");
  $("suText").classList.toggle("busy", !!v.busy);
  setupQr(!!v.qr);
  box.textContent = "";
  var count = (v.pad ? PAD.length : 0) + v.opts.length;
  setupAt = Math.max(0, Math.min(count - 1, setupAt));
  if (v.pad) {
    var field = make("div", "", setupAddr);
    field.id = "suField";
    box.appendChild(field);
    if (setupNote) {
      var w = make("div", "", tr(setupNote));
      w.id = "suWarn";
      box.appendChild(w);
    }
    var grid = make("div");
    grid.id = "suPad";
    PAD.forEach(function (k) {
      grid.appendChild(make("div", "suKey" + (n++ === setupAt ? " focus" : ""), k));
    });
    box.appendChild(grid);
  }
  v.opts.forEach(function (o) {
    box.appendChild(make("div", "suOpt" + (n++ === setupAt ? " focus" : ""), tr(o.t)));
  });
  setupCur = v;
}
var setupCur = null,
  setupQrFor = "";
// no server found: a QR code opens the server install guide on a phone, in French or in English
var GUIDE_URL = "https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/blob/main/docs/";
function setupQr(on) {
  $("suQr").classList.toggle("on", on);
  if (!on || typeof qrcode !== "function") {
    return;
  }
  var url = GUIDE_URL + (lang === "fr" ? "fr/" : "") + "docker.md";
  if (setupQrFor !== url) {
    try {
      document.querySelector("#suQr img").src = qrSvg(url);
      setupQrFor = url;
    } catch (e) {
      $("suQr").classList.remove("on");
      return;
    }
  }
  $("suQrText").textContent = tr(
    "Pas encore de serveur ? Vise ce code avec ton téléphone pour ouvrir le guide qui l'installe en quelques minutes."
  );
}
function setupKey(code) {
  var v = setupCur || setupView(),
    pad = v.pad ? PAD.length : 0,
    count = pad + v.opts.length;
  if (code === KEY.BACK) {
    if (setupStep === "welcome") {
      if (HOST) {
        setupClose();
      }
      return;
    }
    if (setupStep === "manual" && HOST) {
      setupClose();
      return;
    }
    setupGo("welcome");
    return;
  }
  if (v.pad && code >= 48 && code <= 57) {
    setupType(String(code - 48));
    return;
  }
  if (v.pad && (code === 8 || code === 46)) {
    setupType("⌫");
    return;
  }
  if (code === KEY.UP || code === KEY.DOWN || code === KEY.LEFT || code === KEY.RIGHT) {
    if (setupAt < pad) {
      var r = Math.floor(setupAt / 3),
        c = setupAt % 3;
      if (code === KEY.LEFT) {
        c = Math.max(0, c - 1);
      } else if (code === KEY.RIGHT) {
        c = Math.min(2, c + 1);
      } else if (code === KEY.UP) {
        r = Math.max(0, r - 1);
      } else {
        r++;
      }
      setupAt = r > 3 ? pad : r * 3 + c;
    } else if (code === KEY.UP) {
      setupAt = setupAt === pad && pad ? pad - 2 : setupAt - 1;
    } else if (code === KEY.DOWN) {
      setupAt = Math.min(count - 1, setupAt + 1);
    }
    drawSetup();
    return;
  }
  if (code === KEY.OK) {
    if (setupAt < pad) {
      setupType(PAD[setupAt]);
      return;
    }
    var o = v.opts[setupAt - pad];
    if (o) {
      o.run();
    }
  }
}
function setupType(k) {
  setupNote = "";
  if (k === "⌫") {
    setupAddr = setupAddr.slice(0, -1);
  } else if (setupAddr.length < 15) {
    setupAddr += k;
  }
  drawSetup();
}
