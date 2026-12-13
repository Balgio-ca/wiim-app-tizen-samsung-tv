// ---- shelves ----
var shelves = [],
  shelf = 0,
  places = {},
  shelfEls = [];

function buildShelves() {
  var keep = shelves[shelf] ? shelves[shelf].id : "",
    seen = {},
    out = [];
  var all = lists.recent
    .slice()
    .sort(function (a, b) {
      return b.time - a.time;
    })
    .concat(lists.stored)
    .filter(function (l) {
      var key = l.source + l.url.replace(/[?&](offset|limit)=\d+/g, "");
      if (seen[key]) {
        return false;
      }
      seen[key] = true;
      return true;
    });
  [
    ["Album", "albums"],
    ["Playlist", "playlists"],
    ["Titres favoris", "favoris"]
  ].forEach(function (k) {
    var items = all
      .filter(function (l) {
        return l.kind === k[0];
      })
      .map(function (l) {
        return {
          title: l.name,
          sub: l.source,
          pic: l.pic,
          run: function () {
            openList(l);
          }
        };
      });
    if (items.length) {
      out.push({
        id: k[1],
        title: { albums: "Albums récents", playlists: "Playlists récentes", favoris: "Titres favoris" }[k[1]],
        items: items
      });
    }
  });
  var heard = {},
    played = past
      .filter(function (p) {
        if (!canOpenAlbum(p) || heard[p.albumId]) {
          return false;
        }
        heard[p.albumId] = true;
        return true;
      })
      .slice(0, 40);
  if (played.length) {
    out.push({
      id: "heard",
      title: "Écoutés sur ce WiiM",
      items: played.map(function (p) {
        return {
          title: p.album,
          sub: when(p.time).replace(/ \d+ h \d+$/, ""),
          pic: p.pic,
          run: function () {
            openAlbum(p);
          }
        };
      })
    });
  }
  var albums = {},
    mine = lists.queue.filter(function (t) {
      if (!canOpenAlbum(t) || albums[t.albumId]) {
        return false;
      }
      albums[t.albumId] = true;
      return true;
    });
  if (mine.length > 1) {
    out.push({
      id: "here",
      title: queueName ? "Albums de « " + queueName + " »" : "Albums de la file d'attente",
      items: mine.map(function (t) {
        return {
          title: t.album,
          sub: t.artist,
          pic: t.pic,
          run: function () {
            openAlbum(t);
          }
        };
      })
    });
  }
  if (lists.presets.length) {
    out.push({
      id: "presets",
      title: "Préréglages et radios",
      items: lists.presets.map(function (p) {
        return {
          title: p.name || "Préréglage " + p.number,
          sub: "",
          pic: p.picurl,
          mark: p.number,
          run: function () {
            if (!ready()) {
              return;
            }
            send("device-api", "MCUKeyShortClick:" + Number(p.number));
            osd(p.name || "Préréglage " + p.number);
            go("none");
            loadedAt = 0;
            setTimeout(loadLibrary, 6000);
          }
        };
      })
    });
  }
  var toSearch = searchableSources();
  if (toSearch.length) {
    out.unshift({
      id: "find",
      title: "Rechercher",
      items: [
        {
          title: "Rechercher",
          sub: toSearch
            .map(function (s) {
              return SERVICE_NAMES[s] || s;
            })
            .join(", "),
          loupe: true,
          run: openSearch
        }
      ]
    });
  }
  var print = JSON.stringify(
    out.map(function (x) {
      return [
        x.title,
        x.items.map(function (i) {
          return i.title + i.pic;
        })
      ];
    })
  );
  drawNext();
  var same = print === shelvesPrint;
  shelvesPrint = print;
  shelves = out;
  if (same) {
    return;
  }
  shelf = Math.max(
    0,
    shelves
      .map(function (x) {
        return x.id;
      })
      .indexOf(keep)
  );
  drawShelves();
  if (zone === "library") {
    go(shelves.length ? "library" : "controls");
  } else {
    drawFocus();
  }
}
var shelvesPrint = "";

function canOpenAlbum(t) {
  return t && t.source === "Qobuz" && /^\w+$/.test(t.albumId);
}
function openAlbum(t, want) {
  openList(
    {
      name: t.album,
      source: "Qobuz",
      pic: t.pic,
      quality: "27",
      url: "https://www.qobuz.com/api.json/0.2/album/get?album_id=" + t.albumId + "&offset=0&limit=50"
    },
    want
  );
}

function drawPresets(list) {
  lists.presets = list.filter(function (p) {
    return Number(p.number) > 0;
  });
  buildShelves();
}

function make(name, cls, words) {
  var el = document.createElement(name);
  if (cls) {
    el.className = cls;
  }
  if (words !== undefined) {
    el.textContent = words;
  }
  return el;
}

function drawShelves() {
  $("shelves").textContent = "";
  shelfEls = shelves.map(function (sh) {
    var box = make("div", "shelf"),
      strip = make("div", "strip");
    box.appendChild(make("h2", "", tr(sh.title)));
    var cards = sh.items.map(function (it, i) {
      var el = make("div", "card" + (it.loupe ? " loupe" : "")),
        label = make("span", "", it.title + (it.sub ? "\n" + it.sub : ""));
      label.style.whiteSpace = "pre-line";
      el.appendChild(make("b", "", it.mark || i + 1));
      el.appendChild(label);
      strip.appendChild(el);
      return el;
    });
    box.appendChild(strip);
    $("shelves").appendChild(box);
    return { box: box, strip: strip, cards: cards, lit: -1, x: 0, sel: false };
  });
  shelvesY = 0;
  $("shelves").style.transform = "";
}
var shelvesY = 0;

function place() {
  var sh = shelves[shelf];
  if (!sh) {
    return 0;
  }
  return Math.max(0, Math.min(sh.items.length - 1, places[sh.id] || 0));
}

// covers only near what is on screen
function drawCovers() {
  for (var n = Math.max(0, shelf - 1); n < Math.min(shelves.length, shelf + 3); n++) {
    var at = Math.min(shelves[n].items.length - 1, places[shelves[n].id] || 0);
    for (var i = Math.max(0, at - 8); i < Math.min(shelves[n].items.length, at + 10); i++) {
      var el = shelfEls[n].cards[i],
        pic = shelves[n].items[i].pic;
      if (el.hasImage || !/^https?:/.test(pic || "")) {
        continue;
      }
      el.hasImage = true;
      var img = make("img");
      img.alt = "";
      img.decoding = "async";
      img.onerror = function () {
        if (this.parentNode) {
          this.parentNode.removeChild(this);
        }
      };
      img.src = small(pic);
      el.insertBefore(img, el.lastChild);
    }
  }
}
