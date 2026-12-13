document.addEventListener("keydown", function (e) {
  var rep = e.repeat,
    used = true;
  lastKeyAt = Date.now();
  // the first-start screens and the tutorial take every key while they are open
  if (setupOn) {
    e.preventDefault();
    if (!rep || (e.keyCode >= 37 && e.keyCode <= 40)) {
      setupKey(e.keyCode);
    }
    return;
  }
  if (supportOn) {
    e.preventDefault();
    if (!rep) {
      supportHide();
    }
    return;
  }
  if (tutoOn) {
    e.preventDefault();
    if (!rep) {
      tutoKey(e.keyCode);
    }
    return;
  }
  // the on-screen keyboard is open: every key is for it, not for the app
  if (searchTyping()) {
    return;
  }
  if (e.keyCode === KEY.OK && !socket.connected && !$("wait").classList.contains("gone") && !dryRun) {
    e.preventDefault();
    if (!rep) {
      setupOpen("manual");
    }
    return;
  }
  // learning a key: the next key pressed is the one to set (Back cancels)
  if (learning) {
    e.preventDefault();
    if (rep) {
      return;
    }
    if (e.keyCode === KEY.BACK) {
      learning = false;
      osd("Apprentissage annulé");
      drawList();
      return;
    }
    learnKey(e.keyCode);
    return;
  }
  // the first key only leaves the ambient view (media keys still act)
  // the remote's volume keys drive the WiiM (the music), in every view
  if (e.keyCode === KEY.VOLUP || e.keyCode === KEY.VOLDOWN) {
    setVolume(e.keyCode === KEY.VOLUP ? 1 : -1);
    e.preventDefault();
    return;
  }
  if (e.keyCode === KEY.MUTE) {
    if (!rep) {
      toggleMute();
    }
    e.preventDefault();
    return;
  }
  var mapped = mappedKey(e.keyCode);
  if (mapped) {
    if (!rep) {
      if (ambientOn) {
        ambient(false);
      }
      doAction(keyMap[mapped]);
    }
    e.preventDefault();
    return;
  }
  if (e.keyCode >= 49 && e.keyCode <= 57 && zone !== "list") {
    if (!rep) {
      command("MCUKeyShortClick:" + (e.keyCode - 48), "Préréglage " + (e.keyCode - 48));
    }
    e.preventDefault();
    return;
  }
  // in fire mode, Up and Down set the crackle's level
  if (fireOn && zone === "none" && (e.keyCode === KEY.UP || e.keyCode === KEY.DOWN)) {
    if (!rep) {
      var lv = Math.max(0, Math.min(3, Number(fireVol) + (e.keyCode === KEY.UP ? 1 : -1)));
      fireVol = String(lv);
      store("fireVol", fireVol);
      fireSound();
      osd("Son du feu : " + FIRE_VOL_NAME[fireVol], lv * 33.4);
    }
    e.preventDefault();
    return;
  }
  // fire mode stays on: Back turns it off, arrows and OK only bring the song card back
  // over the fire: OK, Left and Right open the usual bar (track controls, Feu to leave); Back closes it, then leaves the fire
  if (fireOn && zone === "none" && e.keyCode === KEY.BACK) {
    fire(false);
    e.preventDefault();
    return;
  }
  // the visualizer: Back turns it off, OK and the arrows bring the bar over it
  // the visualizer: Back opens what is playing over it, like on the playing screen (the bar's button turns it off)
  // opened by the ambient mode: any key but left / right brings the normal screen back, as the ambient mode does
  if (visOn && visFromAmbient && zone === "none" && e.keyCode !== KEY.LEFT && e.keyCode !== KEY.RIGHT) {
    if (!rep) {
      visual(false);
    }
    e.preventDefault();
    return;
  }
  if (visOn && zone === "none" && (e.keyCode === KEY.LEFT || e.keyCode === KEY.RIGHT)) {
    if (!rep) {
      var nm = cycle(VIS_MODES, visPending || visMode, e.keyCode === KEY.RIGHT ? 1 : -1);
      visApply({ mode: nm });
      visToast(0, nm);
    }
    e.preventDefault();
    return;
  }
  if (visOn && zone === "none" && [KEY.OK, KEY.UP, KEY.DOWN].indexOf(e.keyCode) !== -1) {
    if (!rep) {
      visCard();
      button = buttons.indexOf(document.querySelector('.btn[data-do="play"]'));
      if (button < 0) {
        button = 0;
      }
      go("controls");
    }
    e.preventDefault();
    return;
  }
  if (fireOn && zone === "none" && [KEY.LEFT, KEY.RIGHT, KEY.OK].indexOf(e.keyCode) !== -1) {
    if (!rep) {
      fireCard();
      button = buttons.indexOf(document.querySelector('.btn[data-do="play"]'));
      if (button < 0) {
        button = 0;
      }
      go("controls");
    }
    e.preventDefault();
    return;
  }
  if (ambientOn) {
    ambient(false);
    if ([KEY.UP, KEY.DOWN, KEY.LEFT, KEY.RIGHT, KEY.OK, KEY.BACK].indexOf(e.keyCode) !== -1) {
      e.preventDefault();
      return;
    }
  }
  switch (e.keyCode) {
    case KEY.UP:
      arrow(0, -1, rep);
      break;
    case KEY.DOWN:
      arrow(0, 1, rep);
      break;
    case KEY.LEFT:
      arrow(-1, 0, rep);
      break;
    case KEY.RIGHT:
      arrow(1, 0, rep);
      break;
    case KEY.OK:
      choose(rep);
      break;
    case KEY.PREV:
    case KEY.RW:
      if (!rep) {
        skip("Previous");
      }
      break;
    case KEY.NEXT:
    case KEY.FF:
      if (!rep) {
        skip("Next");
      }
      break;
    case KEY.PLAYPAUSE:
      if (!rep) {
        playPause();
      }
      break;
    case KEY.PLAY:
      if (!rep) {
        action("Play", "Lecture");
      }
      break;
    case KEY.PAUSE:
    case KEY.STOP:
      if (!rep) {
        pause();
      }
      break;
    case KEY.BACK:
      if (!rep) {
        back();
      }
      break;
    default:
      used = false;
  }
  if (used) {
    e.preventDefault();
  }
});

// every key this TV's remotes can send comes to the app, so any of them can be learned
var codesBefore = JSON.stringify(defaultMap());
try {
  tizen.tvinputdevice.getSupportedKeys().forEach(function (k) {
    if (/^(Volume|Exit|Power|Source|Home|Menu|0$|E-Manual|3D|Picture|Sound|Soccer|Teletext)/.test(k.name)) {
      return;
    }
    try {
      tizen.tvinputdevice.registerKey(k.name);
    } catch (e) {
      /* refused by the TV */
    }
    if (KEYINFO[k.name]) {
      KEYINFO[k.name][1] = k.code;
    }
  });
} catch (e) {
  /* not on a TV */
}
if (!store("keyMap") && JSON.stringify(defaultMap()) !== codesBefore) {
  keyMap = defaultMap();
}
[
  "VolumeUp",
  "VolumeDown",
  "VolumeMute",
  "MediaPlayPause",
  "MediaPlay",
  "MediaPause",
  "MediaStop",
  "MediaTrackNext",
  "MediaTrackPrevious",
  "MediaFastForward",
  "MediaRewind"
].forEach(function (name) {
  try {
    tizen.tvinputdevice.registerKey(name);
  } catch (e) {
    /* not on this remote */
  }
});

// in the background: no polling, no page
document.addEventListener("visibilitychange", function () {
  log.push([Date.now(), "visibility", document.hidden]);
  if (document.hidden) {
    screenSaver(false);
    socket.disconnect();
  } else {
    if (HOST) {
      socket.connect();
    }
  }
});

setLang();
LANG0 = lang;
drawFocus();
if (!remoteModel && !dryRun && HOST) {
  setTimeout(remoteSetup, 1200);
}
setInterval(drawProgress, 500);
setInterval(drawLyrics, 250);
window.addEventListener("resize", fit);
fit();
debugApply();
window.focus();
document.body.focus();
// fire mode left on comes back when the app opens again
if (store("fire") === "1" && !dryRun) {
  fire(true);
}

window.__test = {
  fire: function (on) {
    if (testHooks) {
      fire(on);
    }
  },
  visual: function (on) {
    if (testHooks) {
      visual(on);
    }
  },
  visFrame: function (f) {
    if (testHooks) {
      visTake(new Uint8Array(f));
    }
  },
  get fireOn() {
    return fireOn;
  },
  fireVol: function (k) {
    if (testHooks) {
      fireVol = k;
      fireSound();
    }
  },
  get fireSnd() {
    var v = $("fireVid");
    return [v.paused, v.muted, v.volume];
  },
  back: function (img) {
    if (testHooks) {
      var t = performance.now();
      backdrop(img);
      return Math.round(performance.now() - t);
    }
  },
  get track() {
    return track;
  },
  get ambient() {
    return ambientOn;
  },
  idleFor: function (ms) {
    if (testHooks) {
      lastKeyAt = Date.now() - ms;
      checkAmbient();
    }
  },
  plain: function (t) {
    if (testHooks) {
      lines = [];
      plainFor(t);
    }
  },
  findPlain: function () {
    if (testHooks) {
      lines = [];
      plainKey = "";
      findPlain();
    }
  },
  get plainLength() {
    return plain.length;
  },
  get fiche() {
    return fiche;
  },
  get past() {
    return past.length;
  },
  get offset() {
    return lyricsOffset;
  },
  setTrack: function (t) {
    if (testHooks) {
      track = t;
    }
  },
  meta: function (m) {
    if (testHooks) {
      drawTrack(m);
    }
  },
  play: function (pos, dur) {
    if (testHooks) {
      state = "PLAYING";
      stateAt = baseAt = Date.now();
      base = pos;
      duration = dur;
    }
  },
  queue: function (q, i) {
    if (testHooks) {
      lists.queue = q;
      queueIndex = i;
    }
  },
  get guessed() {
    return guessed;
  },
  get vinyl() {
    return [vinylAngle, vinylSpeed];
  },
  get stylus() {
    var a = vinylArm,
      L = 455,
      PX = 960 - 565,
      PY = 540 - 415,
      cx = PX + 485,
      cy = PY + 390,
      pvx = cx + 480,
      pvy = cy - 240,
      sx = pvx + Math.cos(a) * L + Math.cos(a + 0.38) * 34,
      sy = pvy + Math.sin(a) * L + Math.sin(a + 0.38) * 34;
    return Math.sqrt((sx - cx) * (sx - cx) + (sy - cy) * (sy - cy));
  },
  api: function (c, r) {
    if (testHooks) {
      onApi(c, r);
    }
  },
  signal: function () {
    if (testHooks) {
      pageSignal();
    }
  },
  openFicheT: function () {
    if (testHooks) {
      openFiche();
    }
  },
  lib: function () {
    if (testHooks) {
      drawShelves();
      shelf = 0;
      go("library");
    }
  },
  libT: function (a) {
    if (testHooks) {
      shelves = a;
      drawShelves();
      shelf = 0;
      go("library");
    }
  },
  listT: function (n) {
    if (testHooks) {
      openPage(
        {
          id: "menu",
          read: function () {
            var r = [];
            for (var i = 0; i < n; i++) {
              r.push({ title: "Titre numéro " + i, sub: "Artiste " + i + " · Album" });
            }
            return { name: "Liste", rows: r };
          }
        },
        0
      );
    }
  },
  // the demo on the website: lyrics, displays (test pages only, nothing reaches a WiiM)
  lyricsDemo: function (synced, title) {
    if (testHooks) {
      lyricsOn = !!synced;
      readLyrics(synced ? { status: "ok", payload: { syncedLyrics: synced }, signature: { trackName: title || trackTitle } } : null);
      drawLyrics();
    }
  },
  visSet: function (o) {
    if (testHooks) {
      visApply(o);
    }
  },
  cover: function (u) {
    if (testHooks) {
      setCover(u);
    }
  },
  sent: sent,
  log: log,
  get zone() {
    return zone + ":" + (zone === "library" ? shelf + "/" + place() : zone === "list" ? (list && list.id) + "/" + listAt : button);
  },
  get shelves() {
    return shelves.map(function (x) {
      return x.title + " = " + x.items.length;
    });
  },
  get rows() {
    return ((list && list.rows) || []).map(function (r) {
      return (r.now ? "> " : "") + r.title + " / " + (r.sub || "");
    });
  },
  replay: function (p) {
    if (testHooks) {
      memory.at = 0;
      replay(p);
    }
  },
  search: function (query) {
    if (testHooks) {
      openSearch();
      searchQuery = query;
      runSearch();
    }
  },
  caps: function (names) {
    if (testHooks) {
      serviceSearch = names;
      buildShelves();
    }
  },
  open: function (n) {
    if (testHooks) {
      openSettings();
      var f = {
        son: pageSound,
        caisson: pageSub,
        pieces: pageRooms,
        affichage: pageDisplay,
        foyer: pageFire,
        telecommande: pageRemote,
        systeme: pageSystem
      }[n];
      if (f) {
        f();
      }
    }
  },
  down: function (k) {
    if (testHooks) {
      listAt = k;
      drawList();
    }
  },
  setup: function () {
    if (testHooks) {
      remoteSetup();
    }
  },
  model: function (m) {
    if (testHooks) {
      remoteModel = m;
    }
  },
  get learning() {
    return learning;
  },
  lang: function (c) {
    if (testHooks) {
      langPick = c;
      setLang();
      LANG0 = lang;
      drawList();
    }
  },
  tr: function (t) {
    return tr(t);
  },
  newDevices: function (a) {
    if (testHooks) {
      players = a;
      newPlayers();
    }
  },
  players: function (a, perTvOk) {
    if (testHooks) {
      players = a;
      masterLoc = "http://192.168.1.20:49152/description.xml";
      perTvServer = !!perTvOk;
    }
  },
  get keyMap() {
    return keyMap;
  },
  key: function (code, repeat) {
    var ev = new Event("keydown", { cancelable: true });
    Object.defineProperty(ev, "keyCode", { value: code });
    Object.defineProperty(ev, "repeat", { value: !!repeat });
    document.dispatchEvent(ev);
  },
  fakeLyrics: function (m) {
    if (testHooks) {
      readLyrics(m);
    }
  },
  get pos() {
    return position();
  },
  get title() {
    return trackTitle;
  },
  get loop() {
    return loop;
  },
  get eq() {
    return eqList.length;
  },
  get volume() {
    return volume;
  },
  get state() {
    return state;
  },
  get dry() {
    return dryRun;
  },
  get connected() {
    return socket.connected;
  }
};
if (dryRun) {
  window.__test.upd = {
    check: updCheck,
    install: updInstall,
    use: updUse,
    start: updStart,
    state: function () {
      return upd;
    },
    pageUpdates: pageUpdates
  };
}
if (HOST) {
  socket.connect();
} else if (!dryRun) {
  setupOpen("welcome");
}
if ((HOST && remoteModel && !store("tutoDone") && !dryRun) || /[?&]tuto=1/.test(location.search)) {
  tutoOpen();
}
if (/[?&]setup=1/.test(location.search)) {
  setupOpen("welcome");
}
if (!dryRun || /[?&]upd=1/.test(location.search)) {
  setTimeout(updStart, 3000);
}
