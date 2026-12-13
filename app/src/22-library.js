// ---- library kept by the WiiM (UPnP PlayQueue service) ----
// Browse* only reads. CreateQueue and PlayQueueWithIndex start music and are sent only on OK.
// No account, password or token is read or kept: the WiiM opens the albums with its own sign-ins.
var wiim = "";
var PQ = "urn:schemas-wiimu-com:service:PlayQueue:1";
var lists = { recent: [], stored: [], queue: [], presets: [] };
var queueIndex = 0,
  queueName = "",
  queueTotal = 0,
  loadedAt = 0,
  loading = false,
  opening = "",
  openingAt = 0;

function soap(name, args, done) {
  var x = new XMLHttpRequest(),
    body = "",
    finished = false;
  function end(ok) {
    if (!finished) {
      finished = true;
      done(ok ? x.responseXML || new DOMParser().parseFromString(x.responseText, "text/xml") : null);
    }
  }
  Object.keys(args).forEach(function (k) {
    body += "<" + k + ">" + esc(args[k]) + "</" + k + ">";
  });
  x.open("POST", dryRun ? "/pq" : wiim + "/upnp/control/PlayQueue1", true);
  x.timeout = 10000;
  x.setRequestHeader("Content-Type", 'text/xml; charset="utf-8"');
  x.setRequestHeader("SOAPACTION", '"' + PQ + "#" + name + '"');
  x.onload = function () {
    end(x.status === 200);
  };
  x.onerror = x.ontimeout = function () {
    end(false);
  };
  x.send(
    '<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:' +
      name +
      ' xmlns:u="' +
      PQ +
      '">' +
      body +
      "</u:" +
      name +
      "></s:Body></s:Envelope>"
  );
}

function tag(node, name) {
  var e = node ? node.getElementsByTagName(name)[0] : null;
  return e ? e.textContent : "";
}

function parse(xml) {
  var d = new DOMParser().parseFromString(xml, "text/xml");
  return d.getElementsByTagName("parsererror").length ? null : d;
}

function browse(name, done) {
  soap("BrowseQueue", { QueueName: name }, function (doc) {
    var ctx = doc ? tag(doc, "QueueContext") : "";
    done(ctx ? parse(ctx) : null);
  });
}

function kids(node, re) {
  return node
    ? [].slice.call(node.children).filter(function (c) {
        return re.test(c.tagName);
      })
    : [];
}

function small(url) {
  return String(url || "").replace(/_600\.jpg$/, "_230.jpg");
}

// What an entry is, from its link. A radio station matches nothing and is left out of these shelves.
function listKind(url) {
  if (/\/album\/get|\/albums\//.test(url)) {
    return "Album";
  }
  if (/\/favorite\/getUserFavorites|\/favorites\/|\/library\/tracks/.test(url)) {
    return "Titres favoris";
  }
  if (/\/playlist|\/playlists\/|\/mixes\//.test(url)) {
    return "Playlist";
  }
  return "";
}

// the WiiM's own description of a list, kept word for word so any service replays as it was stored
function innerXml(el) {
  if (!el) {
    return "";
  }
  var s = new XMLSerializer(),
    out = "";
  for (var c = el.firstChild; c; c = c.nextSibling) {
    out += c.nodeType === 1 ? s.serializeToString(c) : "";
  }
  return out.replace(/ xmlns="[^"]*"/g, "");
}

// an album, a playlist or the favorites of any music service, which the WiiM can open again by itself
function readLists(doc) {
  return kids(doc && doc.getElementsByTagName("PlayListInfo")[0], /^List\d+$/)
    .map(function (n) {
      var url = tag(n, "SearchUrl");
      return {
        name: tag(n, "Name").replace(/_#~.*$/, ""),
        source: tag(n, "Source"),
        url: url,
        pic: tag(n, "PicUrl"),
        quality: tag(n, "Quality"),
        time: Number(tag(n, "TimeStamp")) || 0,
        kind: listKind(url),
        info: innerXml(n.getElementsByTagName("ListInfo")[0])
      };
    })
    .filter(function (l) {
      return l.name && l.kind && /^https:\/\//.test(l.url) && !/\/artist\/page/.test(l.url);
    });
}

// the WiiM fills a new queue from the service in a moment: look for the song a few times, then play it
function startOn(want, tries) {
  if (dryRun) {
    sent.push("startOn:" + want.title);
    return;
  }
  loadQueue(function (all) {
    var t = (all || []).filter(function (x) {
      return norm(x.title) === norm(want.title) && (!want.artist || !x.artist || norm(x.artist) === norm(want.artist));
    })[0];
    if (t) {
      lists.queue = all;
      playTrack(t);
    } else if (tries > 1) {
      setTimeout(function () {
        startOn(want, tries - 1);
      }, 1500);
    }
  });
}

// ---- the WiiM's memory: every album, playlist and station WiiM Home started on it, with the service's own link ----
// History replays from here, so any service the WiiM can queue works without knowing its links.
var memory = { lists: [], at: 0 };
function readMemory(doc) {
  var out = [];
  [].forEach.call(doc ? doc.getElementsByTagName("PlayListInfo") : [], function (box) {
    kids(box, /^List\d+$/).forEach(function (n) {
      var url = tag(n, "SearchUrl");
      if (/^https?:\/\//.test(url)) {
        out.push({
          name: tag(n, "Name").replace(/_#~.*$/, ""),
          source: tag(n, "Source"),
          station: tag(n, "StationID"),
          parent: tag(n, "SrcParent"),
          kind: tag(n, "ContentType"),
          pic: tag(n, "PicUrl"),
          quality: tag(n, "Quality"),
          url: url
        });
      }
    });
  });
  return out;
}
// the queue description, from what the WiiM wrote: its link, and a station's id for a radio
function memoryInfo(m) {
  var part = function (k, v) {
    return v ? "<" + k + ">" + esc(v) + "</" + k + ">" : "";
  };
  return (
    "<QueueVersion>2.0</QueueVersion>" +
    part("SourceName", m.source) +
    part("PicUrl", m.pic) +
    (m.quality && m.quality !== "0" ? part("requestQuality", m.quality) : "") +
    part("SearchUrl", m.url) +
    part("StationID", m.station) +
    part("SrcParent", m.parent) +
    part("ContentType", m.kind) +
    "<LastPlayIndex>1</LastPlayIndex>"
  );
}
function loadMemory(done) {
  if (Date.now() - memory.at < 60000) {
    return done();
  }
  // the full list first: its entries keep a station's id, the recent list does not
  var got = {},
    left = 2;
  var step = function () {
    if (--left === 0) {
      memory = { lists: (got.TotalQueue || []).concat(got.RecentlyQueue || []), at: Date.now() };
      done();
    }
  };
  ["TotalQueue", "RecentlyQueue"].forEach(function (q) {
    browse(q, function (d) {
      got[q] = readMemory(d);
      step();
    });
  });
}
// TuneIn and newTuneIn, RadioParadise and RadioParadise2: the same service
function sameSource(a, b) {
  var k = function (x) {
    return String(x || "")
      .toLowerCase()
      .replace(/^new/, "")
      .replace(/\d+$/, "");
  };
  return !!k(a) && k(a) === k(b);
}
// what the WiiM has in memory for a song of the history: its album or playlist, or its radio station
function inMemory(p) {
  var names = [p.album, p.title, p.artist].map(norm).filter(Boolean);
  for (var i = 0; i < memory.lists.length; i++) {
    var m = memory.lists[i];
    if (sameSource(m.source, p.source) && (names.indexOf(norm(m.name)) !== -1 || (m.parent && names.indexOf(norm(m.parent)) !== -1))) {
      return m;
    }
  }
  return null;
}
// the country of the TIDAL account, read from a TIDAL link the WiiM wrote
function tidalCountry() {
  for (var i = 0; i < memory.lists.length; i++) {
    var c = /[?&]countryCode=([A-Z]{2})/.exec(memory.lists[i].url);
    if (sameSource(memory.lists[i].source, "Tidal") && c) {
      return c[1];
    }
  }
  return "";
}
// history: the WiiM's memory first, then the album links known for Qobuz and TIDAL
function replay(p) {
  loadMemory(function () {
    var m = inMemory(p);
    if (m) {
      openQueue(m.name, memoryInfo(m), m.station ? null : p);
      return;
    }
    if (canOpenAlbum(p)) {
      openAlbum(p, p);
      return;
    }
    var country = tidalCountry();
    if (sameSource(p.source, "Tidal") && /^\d+$/.test(p.albumId) && p.album && country) {
      openList(
        {
          name: p.album,
          source: "Tidal",
          pic: p.pic,
          url: "https://api.tidal.com/v1/albums/" + p.albumId + "/tracks?countryCode=" + country + "&offset=0&limit=50"
        },
        p
      );
      return;
    }
    osd(
      /spotify|airplay|bluetooth|dlna/i.test(p.source || "")
        ? "Ce titre vient de " + p.source + " : il ne peut pas être relancé d'ici"
        : "Lance-le une fois depuis WiiM Home pour pouvoir le relancer d'ici"
    );
  });
}

function readQueue(doc) {
  return kids(doc && doc.getElementsByTagName("Tracks")[0], /^Track\d+$/).map(function (n, i) {
    var m = tag(n, "Metadata"),
      g = function (k) {
        var r = new RegExp("<" + k + "[^>]*>([\\s\\S]*?)</" + k + ">").exec(m),
          t = document.createElement("textarea");
        t.innerHTML = r ? r[1].replace(/</g, "&lt;") : "";
        return t.value.trim();
      };
    var dm = /duration="(\d+):(\d+):(\d+)/.exec(m) || [],
      dur = dm[1] ? Number(dm[1]) * 3600 + Number(dm[2]) * 60 + Number(dm[3]) : 0;
    return {
      index: i + 1,
      title: g("dc:title"),
      artist: g("upnp:artist"),
      album: g("upnp:album"),
      pic: g("upnp:albumArtURI"),
      albumId: g("song:albumid"),
      source: tag(n, "Source"),
      dur: dur
    };
  });
}

// the list being played, 100 titles at a time (500 at most)
function loadQueue(done) {
  var all = [];
  (function part(from) {
    soap("BrowseQueueEx", { QueueName: "CurrentQueue", TrackIndex: from, TrackNums: 100 }, function (doc) {
      var ctx = doc ? tag(doc, "QueueContext") : "",
        d = ctx ? parse(ctx) : null;
      if (!d) {
        done(from > 1 ? all : null);
        return;
      }
      if (from === 1) {
        queueName = tag(d, "ListName").replace(/_#~.*$/, "");
        queueTotal = Number(tag(d, "TotalNumber")) || Number(tag(d, "TrackNumber")) || 0;
        queuePic = tag(d, "PicUrl");
        queueSource = tag(d, "SourceName");
      }
      var got = readQueue(d).map(function (t, i) {
        t.index = from + i;
        return t;
      });
      all = all.concat(got);
      if (got.length === 100 && all.length < 500) {
        part(from + 100);
      } else {
        done(all);
      }
    });
  })(1);
}
var queuePic = "",
  queueSource = "";

function refreshIndex() {
  if (!wiim || loading) {
    return;
  }
  soap("GetQueueIndex", { QueueName: "CurrentQueue" }, function (d) {
    if (!d) {
      return;
    }
    queueIndex = Number(tag(d, "CurrentIndex")) || 0;
    var t = lists.queue[queueIndex - 1];
    // other list or other order since the last reading
    if (!t || t.title !== trackTitle) {
      loadedAt = 0;
      loadLibrary();
    } else {
      buildShelves();
      drawList();
    }
  });
}

function loadLibrary() {
  if (!wiim || loading || Date.now() - loadedAt < 3000) {
    return;
  }
  loadServiceCaps();
  loading = true;
  var todo = 4,
    step = function () {
      if (--todo) {
        return;
      }
      loading = false;
      loadedAt = Date.now();
      if (opening && (queueName === opening || Date.now() - openingAt > 25000)) {
        opening = "";
        listAt = -1;
      }
      if (opening) {
        setTimeout(function () {
          loadedAt = 0;
          loadLibrary();
        }, 2000);
      }
      buildShelves();
      drawList();
    };
  browse("RecentlyQueue", function (d) {
    if (d) {
      lists.recent = readLists(d);
    }
    step();
  });
  browse("TotalQueue", function (d) {
    if (d) {
      lists.stored = readLists(d);
    }
    step();
  });
  loadQueue(function (all) {
    if (all) {
      lists.queue = all;
    }
    step();
  });
  soap("GetQueueIndex", { QueueName: "CurrentQueue" }, function (d) {
    if (d) {
      queueIndex = Number(tag(d, "CurrentIndex")) || 0;
    }
    step();
  });
}

// same description as the queues the WiiM writes itself, without tracks: it fetches them
function openList(l, want) {
  var rebuilt =
    "<QueueVersion>2.0</QueueVersion><SourceName>" +
    esc(l.source) +
    "</SourceName>" +
    (l.pic ? "<PicUrl>" + esc(l.pic) + "</PicUrl>" : "") +
    (l.quality && l.quality !== "0" ? "<requestQuality>" + esc(l.quality) + "</requestQuality>" : "") +
    "<SearchUrl>" +
    esc(l.url) +
    "</SearchUrl><LastPlayIndex>1</LastPlayIndex>";
  // Qobuz and Tidal use the rebuilt form (long proven); every other service replays the WiiM's own stored one
  var info = l.source === "Qobuz" || l.source === "Tidal" || !l.info ? rebuilt : l.info;
  openQueue(l.name, info, want);
}
// info: the inside of ListInfo, already escaped. want: a song of the list to start on (from the history)
function openQueue(name, info, want) {
  var l = { name: name };
  var ctx = '<?xml version="1.0"?><PlayList><ListName>' + esc(name) + "</ListName><ListInfo>" + info + "</ListInfo></PlayList>";
  // the WiiM shuffles a queue only when shuffle is switched on: a list opened with shuffle already on would play in order
  var reshuffle = function () {
    if (!shuffled()) {
      return;
    }
    // off then on, as the remote does: the same mode sent again may be ignored
    var rp = repeating(),
      plain = rp === "all" ? 0 : rp === "one" ? 1 : 4;
    setTimeout(function () {
      send("device-api", "setPlayerCmd:loopmode:" + plain);
      setTimeout(function () {
        send("device-api", "setPlayerCmd:loopmode:" + loop);
      }, 600);
    }, 1500);
  };
  var created = function () {
    reshuffle();
    if (want) {
      // after any shuffle, so the song is found where the WiiM put it
      setTimeout(
        function () {
          startOn(want, 6);
        },
        shuffled() ? 3000 : 1500
      );
    }
  };
  if (start("CreateQueue", { QueueContext: ctx }, l.name, created)) {
    opening = l.name;
    openingAt = Date.now();
    lists.queue = [];
    openTracks();
  }
}

function start(name, args, label, done) {
  if (!ready()) {
    return false;
  }
  sent.push(name + ":" + (args.Index || "") + label);
  osd("Chargement : " + label);
  if (dryRun) {
    sent.push(args.QueueContext || "");
    if (done) {
      done();
    }
    return true;
  }
  soap(name, args, function (doc) {
    if (!doc) {
      opening = "";
      osd("Le WiiM a refusé : " + label);
    } else if (done) {
      done();
    }
    loadedAt = 0;
    setTimeout(loadLibrary, 1500);
  });
  return true;
}
