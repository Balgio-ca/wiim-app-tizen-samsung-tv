// ---- searching a music service and playing an album from it (Qobuz, then more) ----
// The server searches the service with its public app id (no account key), and sends the TV
// only titles, album ids and cover art. The TV hands the WiiM an album id to play, the same
// way the WiiM's own app does.

var SERVICE_NAMES = { Qobuz: "Qobuz", Tidal: "TIDAL" },
  searchQuery = "",
  searchState = "idle", // idle | load | ok | empty | error
  searchHits = [], // merged results across services, each tagged .source
  searchFilter = "", // "" = every service; else only that one
  searchPending = 0,
  serviceSearch = [], // the services this WiiM is signed in to and can search (from the server)
  capsAsked = false;

// which services to offer: only the ones the person is actually signed in to on this WiiM.
// The server decides, so a person without Qobuz or Tidal never sees the search shelf.
function searchableSources() {
  return serviceSearch.filter(function (s) {
    return SERVICE_NAMES[s];
  });
}

function loadServiceCaps() {
  if (capsAsked) {
    return;
  }
  capsAsked = true;
  load(
    dryRun ? "/services.json" : SERVER + "/services.json",
    function (v) {
      serviceSearch = (v && v.search) || [];
      buildShelves();
    },
    8000
  );
}

// the link the WiiM opens to play a whole album, by service
function serviceAlbumUrl(source, id) {
  if (source === "Tidal") {
    return "https://api.tidal.com/v1/albums/" + id + "/tracks?countryCode=" + tidalCountry() + "&offset=0&limit=50";
  }
  return "https://www.qobuz.com/api.json/0.2/album/get?album_id=" + id + "&offset=0&limit=50";
}

function playServiceAlbum(item) {
  openList({
    name: item.name,
    source: item.source,
    pic: item.pic,
    quality: item.source === "Qobuz" ? "27" : "0",
    url: serviceAlbumUrl(item.source, item.albumId)
  });
}

// search every service the person is signed in to, and gather the albums into one list,
// each tagged with the service it came from
function runSearch() {
  var q = searchQuery.trim(),
    sources = searchableSources();
  if (!q || !sources.length) {
    return;
  }
  searchState = "load";
  searchHits = [];
  searchPending = sources.length;
  var failed = 0;
  drawList();
  sources.forEach(function (src) {
    load(
      dryRun
        ? "/svc/" + src + "/search?q=" + encodeURIComponent(q)
        : SERVER + "/service/" + src.toLowerCase() + "/search?q=" + encodeURIComponent(q),
      function (v) {
        var items = v && v.items;
        if (!Array.isArray(items)) {
          failed++;
        } else {
          items.forEach(function (i) {
            i.source = i.source || src;
          });
          searchHits = searchHits.concat(items);
        }
        if (--searchPending <= 0) {
          searchState = searchHits.length ? "ok" : failed ? "error" : "empty";
          drawList();
        }
      },
      12000
    );
  });
}

function filteredHits() {
  return searchFilter
    ? searchHits.filter(function (h) {
        return h.source === searchFilter;
      })
    : searchHits;
}

// the keyboard: a real but off-screen input, so the TV shows its own on-screen keyboard and its
// own bar of typed text. We read the text back when it commits (Done) or the field loses focus.
var kbdBound = false;

function bindKbd() {
  if (kbdBound) {
    return;
  }
  kbdBound = true;
  var box = $("kbd");
  box.addEventListener("change", function () {
    searchQuery = box.value;
    runSearch();
  });
  box.addEventListener("blur", function () {
    searchQuery = box.value;
    drawList();
  });
}

function typeSearch() {
  var box = $("kbd");
  bindKbd();
  box.value = searchQuery;
  box.focus();
}

function serviceList() {
  return searchableSources()
    .map(function (s) {
      return SERVICE_NAMES[s] || s;
    })
    .join(", ");
}

function searchInfo() {
  if (searchState === "load") {
    return "Recherche...";
  }
  if (searchState === "error") {
    return "La recherche n'a rien renvoyé";
  }
  if (searchState === "empty") {
    return "Rien trouvé pour « " + searchQuery + " »";
  }
  if (searchState === "ok") {
    var n = filteredHits().length;
    return n + (n === 1 ? " album" : " albums") + " pour « " + searchQuery + " »";
  }
  return "OK pour écrire au clavier — recherche sur " + serviceList();
}

function cycleFilter() {
  var srcs = searchableSources(),
    i = searchFilter ? srcs.indexOf(searchFilter) + 1 : 0;
  searchFilter = i >= srcs.length ? "" : srcs[i];
  listAt = -1;
  drawList();
}

function searchRows() {
  var srcs = searchableSources(),
    rows = [
      {
        title: searchQuery || "Rechercher...",
        search: true,
        help: "OK : écrire au clavier",
        run: typeSearch
      }
    ];
  // more than one service: a line to narrow the results to one of them
  if (srcs.length > 1 && searchHits.length) {
    rows.push({
      title: "Service : " + (searchFilter ? SERVICE_NAMES[searchFilter] || searchFilter : "tous"),
      help: "OK : changer de service",
      run: cycleFilter
    });
  }
  return rows.concat(
    filteredHits().map(function (i) {
      return {
        title: i.name,
        sub: i.artist + (srcs.length > 1 ? " · " + (SERVICE_NAMES[i.source] || i.source) : ""),
        pic: i.pic,
        help: "OK : jouer cet album",
        run: function () {
          playServiceAlbum(i);
        }
      };
    })
  );
}

function openSearch() {
  searchQuery = "";
  searchState = "idle";
  searchHits = [];
  searchFilter = "";
  openPage({
    id: "search",
    read: function () {
      return {
        name: searchQuery || "Rechercher",
        pic: filteredHits()[0] && filteredHits()[0].pic,
        info: searchInfo(),
        rows: searchRows()
      };
    }
  });
  if (!dryRun) {
    setTimeout(typeSearch, 300);
  }
}

// while the on-screen keyboard is up, every remote key belongs to it, not to the app
function searchTyping() {
  return document.activeElement === $("kbd");
}

// the search field must never keep focus once the search page is gone, or it would swallow keys
function syncKbd() {
  if (!(zone === "list" && list && list.id === "search") && document.activeElement === $("kbd")) {
    $("kbd").blur();
  }
}
