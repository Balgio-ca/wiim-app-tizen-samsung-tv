// ---- navigation: arrows move, OK chooses ----
var HIDE_MS = 20000;
var buttons = [].slice.call(document.querySelectorAll("#controls .btn"));
var zone = "none",
  button = 2,
  hideTimer = null; // none, seek, controls, library, list

function drawFocus() {
  var bar = zone === "controls" || zone === "seek";
  $("controls").classList.toggle("on", bar);
  $("fire").classList.toggle("barup", fireOn && bar);
  $("visual").classList.toggle("barup", visOn && bar);
  $("library").classList.toggle("on", zone === "library");
  $("list").classList.toggle("on", zone === "list");
  $("fiche").classList.toggle("on", zone === "fiche");
  if (zone === "fiche") {
    drawFiche();
  }
  $("track").classList.toggle("focus", zone === "seek");
  if ($("stage").classList.contains("idle") !== (zone === "none")) {
    $("stage").classList.toggle("idle", zone === "none");
    if ($("stage").classList.contains("lyr")) {
      fitLyrics();
    }
  }
  showBuild();
  buttons.forEach(function (b, i) {
    b.classList.toggle("focus", zone === "controls" && i === button);
  });
  if (zone === "library") {
    // only what changed is touched, and rows and strips slide with transforms: no layout while they move
    shelfEls.forEach(function (s, n) {
      var at = Math.min(shelves[n].items.length - 1, places[shelves[n].id] || 0),
        lit = n === shelf ? at : -1;
      if (s.sel !== (n === shelf)) {
        s.sel = n === shelf;
        s.box.classList.toggle("sel", s.sel);
      }
      if (s.lit !== lit) {
        if (s.lit >= 0 && s.cards[s.lit]) {
          s.cards[s.lit].classList.remove("focus");
        }
        if (lit >= 0 && s.cards[lit]) {
          s.cards[lit].classList.add("focus");
        }
        s.lit = lit;
      }
      // 6 cards of 284 px fit
      var x = -Math.max(0, Math.min(at - 2, s.cards.length - 6)) * 284;
      if (s.x !== x) {
        s.x = x;
        s.strip.style.transform = "translate3d(" + x + "px,0,0)";
      }
    });
    var y = -Math.max(0, Math.min(shelf, shelves.length - 2)) * 410;
    if (shelvesY !== y) {
      shelvesY = y;
      $("shelves").style.transform = "translate3d(0," + y + "px,0)";
    }
    drawCovers();
  }
  if (zone === "list") {
    drawList();
  }
}

function go(to) {
  zone = to;
  if (to === "none" || to === "controls" || to === "seek") {
    backPage = null;
  }
  if (to === "library" && !shelves.length) {
    zone = "controls";
    osd("Rien reçu du WiiM pour l'instant");
    loadLibrary();
  }
  if (to !== "list") {
    list = null;
  }
  syncKbd();
  drawFocus();
  // over a page, only the blurred colours of the cover stay behind it
  $("stage").classList.toggle("paged", zone === "list" || zone === "library" || zone === "fiche");
  $("fire").classList.toggle("paged", zone === "list" || zone === "library" || zone === "fiche");
  // the TV ignored the class rules here: hide the whole fire layer directly while a page is open
  var underPage = zone === "list" || zone === "library" || zone === "fiche";
  $("fire").style.visibility = underPage ? "hidden" : "";
  $("fireVid").style.visibility = underPage ? "hidden" : "";
  clearTimeout(hideTimer);
  // pages stay open, only the bar hides by itself
  if (zone === "controls" || zone === "seek") {
    hideTimer = setTimeout(function () {
      zone = "none";
      drawFocus();
    }, HIDE_MS);
  }
}

function library() {
  loadHistory();
  if (Date.now() - loadedAt > 30000) {
    loadLibrary();
  }
  shelf = 0;
  go("library");
}

function arrow(x, y, rep) {
  if (zone === "none") {
    if (!rep) {
      go("controls");
    }
    return;
  }
  if (zone === "controls") {
    if (y < 0) {
      go("seek");
      return;
    }
    if (y > 0) {
      openTracks();
      return;
    }
    button = Math.max(0, Math.min(buttons.length - 1, button + x));
    go("controls");
    return;
  }
  if (zone === "seek") {
    if (y > 0) {
      go("controls");
      return;
    }
    if (y < 0) {
      go("none");
      return;
    }
    seekBy(x * 10);
    go("seek");
    return;
  }
  if (zone === "library") {
    if (y) {
      if (y < 0 && shelf === 0) {
        if (!rep) {
          go("controls");
        }
        return;
      }
      shelf = Math.max(0, Math.min(shelves.length - 1, shelf + y));
    } else {
      places[shelves[shelf].id] = place() + x;
      places[shelves[shelf].id] = place();
    }
    go("library");
    return;
  }
  if (zone === "fiche") {
    if (y) {
      ficheY += y * 160;
      ficheScroll();
    } else if (x < 0 && !rep) {
      go("controls");
    }
    return;
  }
  if (zone === "list") {
    if (y) {
      if (y < 0 && listAt <= 0) {
        if (!rep && list && !list.parent) {
          closeList();
        }
        return;
      }
      listAt = Math.max(0, Math.min(list.rows.length - 1, listAt + y));
      drawList();
    } else if (list.rows[listAt] && list.rows[listAt].adjust) {
      list.rows[listAt].adjust(x, rep);
      drawList();
    } else if (x > 0 && !rep) {
      var r = list.rows[listAt];
      if (r && r.more) {
        r.more();
      }
    } else if (x < 0 && !rep) {
      closeList();
    }
  }
}

var holdDone = false;
function choose(repeat) {
  if (zone === "none") {
    if (!repeat) {
      button = 2;
      go("controls");
    }
    return;
  }
  if (zone === "seek") {
    if (!repeat) {
      playPause();
      go("seek");
    }
    return;
  }
  if (zone === "fiche") {
    return;
  }
  if (zone === "library" || zone === "list") {
    if (repeat) {
      // OK held: a row may do something more (make a WiiM the default), once per press
      var held = zone === "list" && list && list.rows && list.rows[listAt];
      if (held && held.hold && !holdDone) {
        holdDone = true;
        held.hold();
      }
      return;
    }
    holdDone = false;
    if (Date.now() - lastActionAt < 700) {
      return;
    }
    var item = zone === "library" ? shelves[shelf] && shelves[shelf].items[place()] : list && list.rows && list.rows[listAt];
    if (!item) {
      return;
    }
    lastActionAt = Date.now();
    item.run();
    return;
  }
  go("controls");
  var what = buttons[button].getAttribute("data-do");
  if (what === "volUp") {
    setVolume(1);
    return;
  }
  if (what === "volDown") {
    setVolume(-1);
    return;
  }
  if (repeat) {
    return;
  }
  doAction(what);
}

// one place for every action: the bar's buttons and the remote's remapped keys
function doAction(what) {
  if (what === "prev") {
    skip("Previous");
  }
  if (what === "next") {
    skip("Next");
  }
  if (what === "play") {
    playPause();
  }
  if (what === "shuffle") {
    setLoop(!shuffled(), repeating());
  }
  if (what === "repeat") {
    setLoop(shuffled(), { "": "all", all: "one", one: "" }[repeating()]);
  }
  if (what === "lyrics") {
    toggleLyrics();
  }
  if (what === "tracks") {
    openTracks();
  }
  if (what === "fiche") {
    go("controls");
    openFiche();
  }
  if (what === "fire") {
    if (fireOn) {
      fire(false);
    } else {
      go("none");
      fire(true);
    }
  }
  if (what === "library") {
    library();
  }
  if (what === "settings") {
    openSettings();
  }
  if (what === "mute") {
    toggleMute();
  }
  if (what === "ambient") {
    go("none");
    ambient(true);
  }
  if (what === "visual") {
    if (visOn) {
      visual(false);
    } else {
      go("none");
      visual(true);
    }
  }
}

// Back on the playing screen opens what is playing (its album or playlist, the library for a radio);
// Back on that page closes it; three Back in a row leave the app (Home also leaves)
var backPage = null,
  backStreak = 0,
  backLast = 0;
function quit() {
  try {
    tizen.application.getCurrentApplication().exit();
  } catch (e) {
    sent.push("exit");
  }
}
function back() {
  var t = Date.now();
  backStreak = t - backLast < 1500 ? backStreak + 1 : 1;
  backLast = t;
  if (backStreak >= 3) {
    quit();
    return;
  }
  if (backPage && ((zone === "list" && list === backPage) || (zone === "library" && backPage === "library"))) {
    go("none");
    if (backStreak === 2) {
      osd("Appuie encore sur Retour pour quitter");
    }
    return;
  }
  if (zone === "list") {
    closeList();
    return;
  }
  if (zone === "library" || zone === "seek" || zone === "fiche") {
    go("controls");
    return;
  }
  if (zone === "controls") {
    go("none");
    return;
  }
  if (zone === "none" && (lists.queue.length || shelves.length)) {
    if (lists.queue.length) {
      openTracks();
      backPage = zone === "list" ? list : null;
    } else {
      library();
      backPage = zone === "library" ? "library" : null;
    }
    return;
  }
  var now = Date.now();
  if (now - backAt < 2500) {
    quit();
    return;
  }
  backAt = now;
  osd("Appuie encore sur Retour pour quitter");
}
