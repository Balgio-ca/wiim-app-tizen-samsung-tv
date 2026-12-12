// The website demo's server, in the page itself: a WiiM TV server and three WiiM players emulated in JavaScript.
// It loads before the TV app in place of the socket.io client, and answers what the real server and a WiiM would:
// the socket events, the library (UPnP PlayQueue), the history, the sound settings and the visualizer's levels.
// Nothing leaves the browser but the album covers, and the artist pages the app reads from MusicBrainz and Wikidata.
(function () {
  "use strict";
  var ART = "https://is1-ssl.mzstatic.com/image/thumb/";
  // real albums; durations in seconds; the format is what a WiiM reports for a typical stream of it
  var ALBUMS = [
    {
      title: "Linus and Lucy",
      artist: "Vince Guaraldi Trio",
      album: "A Charlie Brown Christmas",
      dur: 184,
      bits: "24",
      rate: "96000",
      kbps: "4608",
      art: "Music221/v4/b8/38/ab/b838ab1f-be3d-8992-b2ae-9b2e31cb21b7/12CMGIM34347.rgb.jpg"
    },
    {
      title: "So What",
      artist: "Miles Davis",
      album: "Kind of Blue",
      dur: 548,
      bits: "24",
      rate: "192000",
      kbps: "9216",
      art: "Music/7f/9f/d6/mzi.vtnaewef.jpg"
    },
    {
      title: "Take Five",
      artist: "The Dave Brubeck Quartet",
      album: "Time Out",
      dur: 324,
      bits: "24",
      rate: "96000",
      kbps: "4608",
      art: "Music115/v4/7a/e3/06/7ae30672-0c73-a4d4-0a74-624eefc2843b/dj.ytdbjvto.jpg"
    },
    {
      title: "Silent Night",
      artist: "Frank Sinatra",
      album: "A Jolly Christmas from Frank Sinatra",
      dur: 146,
      bits: "16",
      rate: "44100",
      kbps: "1411",
      art: "Music112/v4/b2/dd/ff/b2ddffc3-a222-6046-e40b-ddc154c9020b/13UAAIM05202.rgb.jpg"
    },
    {
      title: "Waltz for Debby",
      artist: "Bill Evans Trio",
      album: "Waltz for Debby",
      dur: 414,
      bits: "24",
      rate: "96000",
      kbps: "4608",
      art: "Music126/v4/74/90/e4/7490e4c9-1fdf-69b8-6f5c-309fba19b5ac/09CMGIM01610.rgb.jpg"
    },
    {
      title: "Blue Train",
      artist: "John Coltrane",
      album: "Blue Train",
      dur: 643,
      bits: "24",
      rate: "192000",
      kbps: "9216",
      art: "Music122/v4/6e/1a/13/6e1a134d-8f6f-d90f-b855-ea69436a2e8b/17UM1IM45370.rgb.jpg"
    },
    {
      title: "Jingle Bells",
      artist: "Ella Fitzgerald",
      album: "Ella Wishes You a Swinging Christmas",
      dur: 145,
      bits: "24",
      rate: "96000",
      kbps: "4608",
      art: "Music116/v4/b6/0b/c0/b60bc03c-e899-8bf7-0632-8067aa00795b/06UMGIM12344.rgb.jpg"
    },
    {
      title: "The Christmas Song",
      artist: "Nat King Cole",
      album: "The Christmas Song",
      dur: 192,
      bits: "16",
      rate: "44100",
      kbps: "1411",
      art: "Music116/v4/0f/19/eb/0f19eb0e-1d72-9b00-6e3b-4a8a6fca817d/18UMGIM52342.rgb.jpg"
    },
    {
      title: "Come Away With Me",
      artist: "Norah Jones",
      album: "Come Away With Me",
      dur: 198,
      bits: "24",
      rate: "192000",
      kbps: "9216",
      art: "Music122/v4/80/7b/02/807b023b-fb9e-de08-4c62-dd45d7d2317e/22UMGIM10696.rgb.jpg"
    },
    {
      title: "Dreams",
      artist: "Fleetwood Mac",
      album: "Rumours",
      dur: 258,
      bits: "24",
      rate: "96000",
      kbps: "4608",
      art: "Music125/v4/dd/77/35/dd773533-06a7-4566-bef4-2c43c24d08f6/603497925759.jpg"
    },
    {
      title: "Get Lucky",
      artist: "Daft Punk",
      album: "Random Access Memories",
      dur: 370,
      bits: "24",
      rate: "88200",
      kbps: "4234",
      art: "Music115/v4/e8/43/5f/e8435ffa-b6b9-b171-40ab-4ff3959ab661/886443919266.jpg"
    },
    {
      title: "Time",
      artist: "Pink Floyd",
      album: "The Dark Side of the Moon",
      dur: 423,
      bits: "24",
      rate: "192000",
      kbps: "9216",
      art: "Music221/v4/3e/76/b0/3e76b0e3-762b-2286-a019-8afb19cee541/886445635829.jpg"
    }
  ];
  ALBUMS.forEach(function (a) {
    a.pic = ART + a.art + "/600x600bb.jpg";
  });
  // "Silent Night": words by Joseph Mohr (1818), English by John Freeman Young (1859), in the public domain
  var SILENT_NIGHT = [
    "Silent night, holy night",
    "All is calm, all is bright",
    "Round yon Virgin, Mother and Child",
    "Holy Infant so tender and mild",
    "Sleep in heavenly peace",
    "Sleep in heavenly peace",
    "",
    "Silent night, holy night",
    "Shepherds quake at the sight",
    "Glories stream from heaven afar",
    "Heavenly hosts sing Alleluia",
    "Christ the Savior is born",
    "Christ the Savior is born",
    "",
    "Silent night, holy night",
    "Son of God, love's pure light",
    "Radiant beams from Thy holy face",
    "With the dawn of redeeming grace"
  ];
  function lrc(words, start, step) {
    return words
      .map(function (w, i) {
        var t = start + i * step,
          m = Math.floor(t / 60),
          s = (t % 60).toFixed(2);
        return "[" + (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s + "]" + w;
      })
      .join("\n");
  }
  var PLAYERS = [
    {
      friendlyName: "Living Room",
      modelName: "WiiM Ultra",
      manufacturer: "Linkplay",
      location: "http://192.168.1.20:49152/description.xml",
      UDN: "uuid:demo-1"
    },
    {
      friendlyName: "Kitchen",
      modelName: "WiiM Mini",
      manufacturer: "Linkplay",
      location: "http://192.168.1.30:49152/description.xml",
      UDN: "uuid:demo-2"
    },
    {
      friendlyName: "Basement",
      modelName: "WiiM Amp",
      manufacturer: "Linkplay",
      location: "http://192.168.1.40:49152/description.xml",
      UDN: "uuid:demo-3"
    }
  ];

  ALBUMS.forEach(function (a, i) {
    a.id = "demo" + i;
  });
  var PLAYLISTS = [
    { name: "Late Night Jazz", id: "late-night-jazz", tracks: [1, 2, 4, 5] },
    { name: "Christmas at Home", id: "christmas", tracks: [0, 3, 6, 7] }
  ];
  var HOST = "wiim-tv.demo",
    PQ = "urn:schemas-wiimu-com:service:PlayQueue:1";
  // the demo's own choices, written here because a browser may reload this frame before the page's script runs:
  // this server, English, a remote already chosen, no tutorial, no statistics, no update checks
  try {
    var prefs = { server: HOST, lang: "en", remote: "solar", tutoDone: "1", stats: "0", supportShown: "1", "upd.mode": "never" };
    Object.keys(prefs).forEach(function (k) {
      localStorage.setItem(k, prefs[k]);
    });
  } catch (e) {
    /* private mode */
  }

  // ---- the WiiM players ----
  var devs = PLAYERS.map(function (p, n) {
    return {
      info: p,
      ip: p.location.split("/")[2].split(":")[0],
      name: "",
      queue: [],
      idx: 0,
      pos: 0,
      at: Date.now(),
      playing: false,
      stopped: true,
      vol: [32, 24, 40][n],
      mute: false,
      loop: 0,
      eq: { on: false, name: "Flat" },
      sub: { level: 0, cross: 80, sub_delay: 0, phase: 0, main_filter: 1, sub_filter: 1, plugged: n === 0 ? 1 : 0 },
      out: 2,
      slaves: n === 0 ? [{ name: "Kitchen", ip: "192.168.1.30", volume: 24, mute: 0 }] : []
    };
  });
  function now() {
    return Date.now();
  }
  function pos(d) {
    return d.playing ? d.pos + (now() - d.at) / 1000 : d.pos;
  }
  function cur(d) {
    return d.queue.length ? ALBUMS[d.queue[d.idx]] : null;
  }
  function setPos(d, p) {
    d.pos = Math.max(0, p);
    d.at = now();
  }
  function hms(s) {
    s = Math.max(0, s);
    var h = Math.floor(s / 3600),
      m = Math.floor((s % 3600) / 60),
      sec = (s % 60).toFixed(3);
    return h + ":" + (m < 10 ? "0" : "") + m + ":" + (sec < 10 ? "0" : "") + sec;
  }
  // a list starting at song i: the album, then the other albums, as a WiiM keeps going after an album
  function around(i) {
    return ALBUMS.map(function (a, n) {
      return (i + n) % ALBUMS.length;
    });
  }
  function load(d, list, name, at, from, play) {
    d.queue = list;
    d.name = name || "";
    d.idx = at || 0;
    setPos(d, from || 0);
    d.playing = play !== false;
    d.stopped = false;
    changed(d);
  }

  // ---- what the house has heard, newest first ----
  var history = [];
  function heard(d) {
    var a = cur(d);
    if (a && d === devs[0]) {
      history.unshift({
        title: a.title,
        artist: a.artist,
        album: a.album,
        pic: a.pic,
        albumId: a.id,
        source: "Qobuz",
        time: Math.floor(now() / 1000)
      });
      history = history.slice(0, 200);
    }
  }
  [6, 1, 9, 3, 0, 11, 7, 2, 8, 4].forEach(function (i, n) {
    var a = ALBUMS[i];
    history.push({
      title: a.title,
      artist: a.artist,
      album: a.album,
      pic: a.pic,
      albumId: a.id,
      source: "Qobuz",
      time: Math.floor(now() / 1000) - 1800 - n * 5 * 3600
    });
  });

  // ---- the socket: the app's link to the server ----
  var handlers = {},
    follow = null,
    lyricsOn = true,
    offsetMs = 0,
    house = devs[0].info.location;
  function fire(ev) {
    var args = [].slice.call(arguments, 1);
    (handlers[ev] || []).forEach(function (f) {
      try {
        f.apply(null, args);
      } catch (e) {
        setTimeout(function () {
          throw e;
        });
      }
    });
  }
  function later(ev) {
    var args = arguments;
    setTimeout(
      function () {
        if (sock.connected) {
          fire.apply(null, args);
        }
      },
      40 + Math.random() * 60
    );
  }
  function shown() {
    return byLoc(follow || house) || devs[0];
  }
  function byLoc(loc) {
    for (var i = 0; i < devs.length; i++) {
      if (devs[i].info.location === loc) {
        return devs[i];
      }
    }
    return null;
  }
  function byHost(url) {
    for (var i = 0; i < devs.length; i++) {
      if (url.indexOf("//" + devs[i].ip + ":") !== -1) {
        return devs[i];
      }
    }
    return null;
  }
  function publicDev(d) {
    var p = d.info;
    return { friendlyName: p.friendlyName, manufacturer: p.manufacturer, modelName: p.modelName, location: p.location, UDN: p.UDN };
  }
  function settings(d) {
    var sel = publicDev(d);
    sel.actions = ["GetInfoEx"];
    return {
      selectedDevice: sel,
      timeouts: { state: 1000, metadata: 4000, rescan: 60000 },
      features: { lyrics: { enabled: lyricsOn, offsetMs: offsetMs }, perTv: true },
      defaultDevice: house,
      version: { server: "wiim-tv-server demo" }
    };
  }
  function stateOf(d) {
    var a = cur(d),
      t = now();
    return {
      CurrentTransportState: d.stopped || !a ? "STOPPED" : d.playing ? "PLAYING" : "PAUSED_PLAYBACK",
      RelTime: hms(pos(d)),
      TrackDuration: hms(a ? a.dur : 0),
      PlayMedium: "SONGLIST-NETWORK",
      TimeStamp: t,
      metadataTimeStamp: t,
      stateTimeStamp: t
    };
  }
  function metaOf(d) {
    var a = cur(d) || {},
      t = now();
    return {
      trackMetaData: a.title
        ? {
            "dc:title": a.title,
            "upnp:artist": a.artist,
            "upnp:album": a.album,
            "upnp:albumArtURI": a.pic,
            "song:format_s": a.bits,
            "song:rate_hz": a.rate,
            "song:bitrate": a.kbps,
            "song:albumid": a.id
          }
        : {},
      CurrentVolume: d.vol,
      CurrentMute: d.mute ? "1" : "0",
      LoopMode: d.loop,
      TrackSource: "Qobuz",
      PlayMedium: "SONGLIST-NETWORK",
      RelTime: hms(pos(d)),
      TrackDuration: hms(a.dur || 0),
      metadataTimeStamp: t
    };
  }
  function lyricsOf(d) {
    var a = cur(d);
    if (!a) {
      return null;
    }
    var synced = a === ALBUMS[3] ? lrc(SILENT_NIGHT, 6, 7) : "";
    return {
      status: synced ? "ok" : "not_found",
      payload: synced ? { trackName: a.title, artistName: a.artist, syncedLyrics: synced } : null,
      signature: { trackName: a.title, artistName: a.artist }
    };
  }
  // a new song, a pause or a new setting: the TV hears it now, not at the next reading
  function changed(d) {
    if (d === shown()) {
      later("metadata", metaOf(d));
      later("state", stateOf(d));
      if (lyricsOn) {
        later("lyrics-get", lyricsOf(d));
      }
    }
    heard(d);
  }
  function push() {
    var d = shown();
    later("server-settings", settings(d));
    later("state", stateOf(d));
    later("metadata", metaOf(d));
    if (lyricsOn) {
      later("lyrics-get", lyricsOf(d));
    }
  }
  function next(d, by) {
    if (!d.queue.length) {
      return;
    }
    d.idx = (d.idx + by + d.queue.length) % d.queue.length;
    setPos(d, 0);
    d.playing = true;
    d.stopped = false;
    changed(d);
  }
  var beat = 0;
  setInterval(function () {
    devs.forEach(function (d) {
      var a = cur(d);
      if (a && d.playing && pos(d) >= a.dur) {
        if (d.loop === 1) {
          setPos(d, 0);
          changed(d);
        } else {
          next(d, 1);
        }
      }
    });
    if (sock.connected) {
      var d = shown();
      fire("state", stateOf(d));
      if (++beat % 4 === 0) {
        fire("metadata", metaOf(d));
      }
    }
  }, 1000);

  function action(name, d) {
    if (name === "Play") {
      if (d.stopped) {
        setPos(d, 0);
      } else {
        setPos(d, pos(d));
      }
      d.playing = true;
      d.stopped = false;
    } else if (name === "Pause") {
      setPos(d, pos(d));
      d.playing = false;
    } else if (name === "Stop") {
      setPos(d, 0);
      d.playing = false;
      d.stopped = true;
    } else if (name === "Next") {
      next(d, 1);
      return { status: "OK" };
    } else if (name === "Previous") {
      if (pos(d) > 3) {
        setPos(d, 0);
      } else {
        next(d, -1);
        return { status: "OK" };
      }
    } else {
      return null;
    }
    changed(d);
    return { status: "OK" };
  }
  var PRESETS = [0, 1, 7, 10];
  function api(cmd, d) {
    var p = cmd.split(":"),
      n = Number(p[2]);
    switch (p[0]) {
      case "EQGetList":
        return [
          "Flat",
          "Acoustic",
          "Bass Booster",
          "Bass Reducer",
          "Classical",
          "Dance",
          "Deep",
          "Electronic",
          "Hip-Hop",
          "Jazz",
          "Latin",
          "Loudness",
          "Lounge",
          "Piano",
          "Pop",
          "R&B",
          "Rock",
          "Small Speakers",
          "Spoken Word",
          "Treble Booster",
          "Treble Reducer",
          "Vocal Booster"
        ];
      case "EQGetBand":
        return { status: "OK", EQStat: d.eq.on ? "On" : "Off", Name: d.eq.name };
      case "EQLoad":
        d.eq = { on: true, name: cmd.slice(7) };
        return { status: "OK" };
      case "EQOff":
        d.eq.on = false;
        return { status: "OK" };
      case "getPresetInfo":
        return {
          preset_num: PRESETS.length,
          preset_list: PRESETS.map(function (i, k) {
            var a = ALBUMS[i];
            return { number: k + 1, name: a.album, url: "", source: "Qobuz", picurl: a.pic };
          })
        };
      case "MCUKeyShortClick":
        var k = Number(p[1]) - 1;
        if (PRESETS[k] === undefined) {
          return "Failed";
        }
        load(d, around(PRESETS[k]), ALBUMS[PRESETS[k]].album);
        return "OK";
      case "getSubLPF":
        var r = { status: "OK" };
        Object.keys(d.sub).forEach(function (key) {
          r[key] = d.sub[key];
        });
        return r;
      case "setSubLPF":
        if (p[1] in d.sub) {
          d.sub[p[1]] = n;
        }
        return "OK";
      case "getNewAudioOutputHardwareMode":
        return { hardware: String(d.out), source: "0", audiocast: "0" };
      case "multiroom":
        if (p[1] === "getSlaveList") {
          return { slaves: d.slaves.length, wmrm_version: "4.2", slave_list: d.slaves };
        }
        var ip = p[2],
          s = d.slaves.filter(function (x) {
            return x.ip === ip;
          })[0];
        if (p[1] === "Ungroup") {
          d.slaves = [];
        } else if (p[1] === "SlaveKickout") {
          d.slaves = d.slaves.filter(function (x) {
            return x !== s;
          });
        } else if (s && p[1] === "SlaveVolume") {
          s.volume = Number(p[3]);
        } else if (s && p[1] === "SlaveMute") {
          s.mute = Number(p[3]);
        }
        return "OK";
      case "ConnectMasterAp":
        // this WiiM joins the group of the one at that address
        var host = /eth([\d.]+)/.exec(cmd),
          master = devs.filter(function (x) {
            return host && x.ip === host[1] && x !== d;
          })[0];
        if (!master) {
          return "Failed";
        }
        if (
          !master.slaves.some(function (x) {
            return x.ip === d.ip;
          })
        ) {
          master.slaves.push({ name: d.info.friendlyName, ip: d.ip, volume: d.vol, mute: 0 });
        }
        return "OK";
      case "setPlayerCmd":
        if (p[1] === "vol") {
          d.vol = Math.max(0, Math.min(100, n));
        } else if (p[1] === "mute") {
          d.mute = n === 1;
        } else if (p[1] === "seek") {
          setPos(d, n);
          changed(d);
        } else if (p[1] === "loopmode") {
          d.loop = n;
        }
        return "OK";
      default:
        return "OK";
    }
  }
  function on(ev, args) {
    var arg = args[0];
    if (ev === "server-settings") {
      later("server-settings", settings(shown()));
    } else if (ev === "device-api" && typeof arg === "string") {
      later("device-api", arg, api(arg, shown()));
    } else if (ev === "device-action" && typeof arg === "string") {
      later("device-action", arg, action(arg, shown()));
    } else if (ev === "wtv-api" && arg && typeof arg.cmd === "string" && byLoc(arg.location)) {
      later("device-api", arg.cmd, api(arg.cmd, byLoc(arg.location)));
    } else if (ev === "lyrics-get") {
      if (lyricsOn) {
        later("lyrics-get", lyricsOf(shown()));
      }
    } else if (ev === "lyrics-settings") {
      var ly = (arg && arg.features && arg.features.lyrics) || {};
      if (typeof ly.enabled === "boolean") {
        lyricsOn = ly.enabled;
      }
      if (typeof ly.offsetMs === "number") {
        offsetMs = ly.offsetMs;
      }
      push();
    } else if (ev === "devices-get" || ev === "devices-refresh") {
      later("devices-get", devs.map(publicDev));
    } else if (ev === "device-set" && byLoc(arg)) {
      house = arg;
      push();
    } else if (ev === "wtv-follow") {
      follow = arg && byLoc(arg) ? arg : null;
      push();
    }
  }
  var sock = {
    connected: false,
    io: { engine: { transport: { name: "websocket" } } },
    on: function (ev, f) {
      (handlers[ev] = handlers[ev] || []).push(f);
      return sock;
    },
    emit: function (ev) {
      var args = [].slice.call(arguments, 1);
      if (sock.connected) {
        on(ev, args);
      }
      return sock;
    },
    connect: function () {
      if (!sock.connected) {
        setTimeout(function () {
          sock.connected = true;
          fire("connect");
          push();
        }, 200);
      }
      return sock;
    },
    disconnect: function () {
      if (sock.connected) {
        sock.connected = false;
        fire("disconnect", "io client disconnect");
      }
      return sock;
    }
  };
  window.io = function () {
    return sock;
  };

  // ---- the WiiM's library, as its UPnP PlayQueue service describes it ----
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function el(name, v) {
    return "<" + name + ">" + esc(v) + "</" + name + ">";
  }
  var QOBUZ = "https://www.qobuz.com/api.json/0.2/";
  function listXml(items) {
    return (
      '<?xml version="1.0"?><PlayListInfo><ListNum>' +
      items.length +
      "</ListNum>" +
      items
        .map(function (l, k) {
          return (
            "<List" +
            (k + 1) +
            ">" +
            el("Name", l.name) +
            el("Source", "Qobuz") +
            el("SearchUrl", l.url) +
            el("PicUrl", l.pic) +
            el("Quality", "27") +
            el("TimeStamp", l.time) +
            "</List" +
            (k + 1) +
            ">"
          );
        })
        .join("") +
      "</PlayListInfo>"
    );
  }
  function albumItem(i, k) {
    var a = ALBUMS[i];
    return {
      name: a.album,
      url: QOBUZ + "album/get?album_id=" + a.id + "&offset=0&limit=50",
      pic: a.pic,
      time: Math.floor(now() / 1000) - k * 7200
    };
  }
  function playlistItem(l, k) {
    return {
      name: l.name,
      url: QOBUZ + "playlist/get?playlist_id=" + l.id + "&offset=0&limit=50",
      pic: ALBUMS[l.tracks[0]].pic,
      time: Math.floor(now() / 1000) - k * 9000
    };
  }
  function didl(a) {
    return (
      '<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" xmlns:song="www.wiimu.com/song/"><item>' +
      el("dc:title", a.title) +
      el("upnp:artist", a.artist) +
      el("upnp:album", a.album) +
      el("upnp:albumArtURI", a.pic) +
      el("song:albumid", a.id) +
      '<res duration="' +
      hms(a.dur) +
      '"></res></item></DIDL-Lite>'
    );
  }
  function queueXml(d, from, count) {
    var tracks = d.queue.slice(from - 1, from - 1 + count),
      first = cur(d);
    return (
      '<?xml version="1.0"?><PlayList>' +
      el("ListName", d.name) +
      "<ListInfo>" +
      el("SourceName", "Qobuz") +
      el("PicUrl", d.queue.length ? ALBUMS[d.queue[0]].pic : first ? first.pic : "") +
      el("TrackNumber", d.queue.length) +
      el("TotalNumber", d.queue.length) +
      "</ListInfo><Tracks>" +
      tracks
        .map(function (i, k) {
          var n = "Track" + (k + 1);
          return "<" + n + ">" + el("Source", "Qobuz") + el("Metadata", didl(ALBUMS[i])) + "</" + n + ">";
        })
        .join("") +
      "</Tracks></PlayList>"
    );
  }
  function arg(body, name) {
    var m = new RegExp("<" + name + ">([\\s\\S]*?)</" + name + ">").exec(body || "");
    if (!m) {
      return "";
    }
    var t = document.createElement("textarea");
    t.innerHTML = m[1];
    return t.value;
  }
  function soap(d, name, body) {
    var out = "";
    if (name === "BrowseQueue") {
      var q = arg(body, "QueueName");
      out =
        q === "RecentlyQueue"
          ? el("QueueContext", listXml([8, 9, 10, 11, 4, 5].map(albumItem)))
          : el("QueueContext", listXml(PLAYLISTS.map(playlistItem).concat([0, 1, 2, 6, 7, 3].map(albumItem))));
    } else if (name === "BrowseQueueEx") {
      out = el("QueueContext", queueXml(d, Number(arg(body, "TrackIndex")) || 1, Number(arg(body, "TrackNums")) || 100));
    } else if (name === "GetQueueIndex") {
      out = el("CurrentIndex", d.queue.length ? d.idx + 1 : 0);
    } else if (name === "PlayQueueWithIndex") {
      var i = Number(arg(body, "Index")) - 1;
      if (i >= 0 && i < d.queue.length) {
        d.idx = i;
        setPos(d, 0);
        d.playing = true;
        d.stopped = false;
        changed(d);
      }
    } else if (name === "CreateQueue") {
      var ctx = arg(body, "QueueContext"),
        url = arg(ctx, "SearchUrl"),
        album = /album_id=demo(\d+)/.exec(url),
        list = /playlist_id=([\w-]+)/.exec(url);
      if (album) {
        load(d, around(Number(album[1])), ALBUMS[Number(album[1])].album);
      } else if (list) {
        var pl = PLAYLISTS.filter(function (x) {
          return x.id === list[1];
        })[0];
        if (!pl) {
          return null;
        }
        load(d, pl.tracks.slice(), pl.name);
      } else {
        return null;
      }
    }
    return (
      '<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><u:' +
      name +
      'Response xmlns:u="' +
      PQ +
      '">' +
      out +
      "</u:" +
      name +
      "Response></s:Body></s:Envelope>"
    );
  }

  // ---- requests: the emulated ones are answered here, the others go out as usual ----
  var X = XMLHttpRequest.prototype,
    open = X.open,
    send = X.send,
    header = X.setRequestHeader;
  function route(url) {
    url = String(url);
    if (/\/upnp\/control\/PlayQueue1$/.test(url) && byHost(url)) {
      return { soap: byHost(url) };
    }
    if (url.indexOf("//" + HOST + ":") !== -1) {
      return { local: url };
    }
    if (/lrclib\.net|qobuz\.com|workers\.dev/.test(url)) {
      return { none: url };
    }
    return null;
  }
  X.open = function (method, url) {
    this.__emu = route(url);
    if (!this.__emu) {
      return open.apply(this, arguments);
    }
    this.__h = {};
  };
  X.setRequestHeader = function (k, v) {
    if (!this.__emu) {
      return header.apply(this, arguments);
    }
    this.__h[k.toUpperCase()] = v;
  };
  X.send = function (body) {
    var r = this.__emu,
      x = this;
    if (!r) {
      return send.apply(this, arguments);
    }
    var status = 404,
      text = "";
    if (r.soap) {
      var name = String(this.__h.SOAPACTION || "").replace(/^.*#|"$/g, "");
      text = soap(r.soap, name, body) || "";
      status = text ? 200 : 500;
    } else if (r.local && /:8099\/history/.test(r.local)) {
      status = 200;
      text = JSON.stringify(history);
    } else if (r.none && /lrclib\.net/.test(r.none)) {
      status = 200;
      text = "[]";
    }
    setTimeout(
      function () {
        Object.defineProperty(x, "readyState", { value: 4, configurable: true });
        Object.defineProperty(x, "status", { value: status, configurable: true });
        Object.defineProperty(x, "responseText", { value: text, configurable: true });
        Object.defineProperty(x, "responseXML", { value: null, configurable: true });
        if (x.onload) {
          x.onload();
        }
      },
      60 + Math.random() * 80
    );
  };

  // ---- the phone that listens: levels in the format a phone sends (v2: beat, VU, peak, 31 bands) ----
  var level = new Array(31).fill(0),
    beatAt = 0;
  function frameOf(t) {
    var beatLen = 60000 / 112,
      hit = t - beatAt >= beatLen;
    if (hit) {
      beatAt = t;
    }
    var kick = Math.max(0, 1 - (t - beatAt) / 260),
      out = [2, hit ? 1 : 0, 0, 0],
      sum = 0;
    for (var b = 0; b < 31; b++) {
      var tilt = 1 - b / 40,
        wave = 0.5 + 0.5 * Math.sin(t / (380 + b * 37) + b * 1.7),
        punch = b < 6 ? kick * (1 - b / 6) : 0,
        v = Math.min(1, tilt * (0.35 + 0.4 * wave) + punch * 0.5);
      level[b] += (v - level[b]) * (v > level[b] ? 0.6 : 0.18);
      out.push(Math.round(level[b] * 235));
      sum += level[b];
    }
    var vu = Math.min(1, sum / 31 + kick * 0.25);
    out[2] = Math.round(140 + vu * 95);
    out[3] = Math.round(Math.min(255, out[2] + 18));
    return out;
  }
  var RealWS = window.WebSocket;
  function Phone() {
    var ws = this,
      feed = 0;
    ws.readyState = 0;
    ws.send = function () {};
    ws.close = function () {
      if (ws.readyState === 3) {
        return;
      }
      ws.readyState = 3;
      clearInterval(feed);
      if (ws.onclose) {
        ws.onclose({});
      }
    };
    setTimeout(function () {
      ws.readyState = 1;
      if (ws.onopen) {
        ws.onopen();
      }
      if (ws.onmessage) {
        ws.onmessage({ data: JSON.stringify({ phones: 1 }) });
      }
      feed = setInterval(function () {
        var d = shown();
        if (ws.onmessage && d.playing && document.visibilityState === "visible") {
          ws.onmessage({ data: new Uint8Array(frameOf(now())).buffer });
        }
      }, 33);
    }, 150);
  }
  window.WebSocket = function (url, p) {
    return /:8101\//.test(url) ? new Phone() : p === undefined ? new RealWS(url) : new RealWS(url, p);
  };
  window.WebSocket.OPEN = 1;

  // ---- for the guided tour of the website ----
  devs.forEach(function (d, n) {
    var start = [0, 4, 9][n];
    load(d, around(start), "", 0, Math.round(ALBUMS[start].dur * [0.25, 0.4, 0.1][n]), n !== 2);
  });
  window.WTV_EMU = {
    albums: ALBUMS,
    // song i of the albums, from a second (a quarter of it by default), on the WiiM the TV shows
    play: function (i, from) {
      var d = shown();
      load(d, around(i), "", 0, from === undefined ? Math.round(ALBUMS[i].dur * 0.25) : from);
    },
    playing: function () {
      return ALBUMS.indexOf(cur(shown()));
    },
    paused: function () {
      return !shown().playing;
    }
  };
})();
