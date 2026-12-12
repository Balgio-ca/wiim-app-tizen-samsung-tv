// The live demo: the real TV app in test mode (?dry=1), with real albums and a guided tour.
// It is connected to nothing: no server, no WiiM. Covers and track details come from the iTunes Search API.
(function () {
  "use strict";
  var frame = document.getElementById("app"),
    screen = document.getElementById("screen"),
    BACK = 10009,
    OK = 13;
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

  // the app keeps its choices in localStorage: English, a remote already chosen, no tutorial on the TV, no statistics
  try {
    localStorage.setItem("lang", "en");
    localStorage.setItem("remote", "solar");
    localStorage.setItem("tutoDone", "1");
    localStorage.setItem("stats", "0");
    localStorage.setItem("supportShown", "1");
    localStorage.setItem("upd.mode", "never");
  } catch (e) {
    /* private mode: the demo still runs */
  }
  frame.src = "demo/index.html?dry=1";

  function fit() {
    frame.style.transform = "scale(" + screen.clientWidth / 1920 + ")";
  }
  window.addEventListener("resize", fit);
  fit();

  var T = null,
    now = null,
    startedAt = 0;
  function key(code) {
    if (T) {
      T.key(code);
    }
  }
  // a song from the list; the queue around it gives the "Up next" lines
  function play(i, from) {
    var a = ALBUMS[i];
    now = a;
    var q = ALBUMS.slice(i)
      .concat(ALBUMS.slice(0, i))
      .map(function (x) {
        return { title: x.title, artist: x.artist, album: x.album, pic: x.pic };
      });
    T.queue(q, 1);
    T.meta({
      trackMetaData: {
        "dc:title": a.title,
        "upnp:artist": a.artist,
        "upnp:album": a.album,
        "upnp:albumArtURI": a.pic,
        "song:format_s": a.bits,
        "song:rate_hz": a.rate,
        "song:bitrate": a.kbps
      }
    });
    from = from === undefined ? Math.round(a.dur * 0.25) : from;
    startedAt = Date.now() - from * 1000;
    T.play(from, a.dur);
  }
  function position() {
    return (Date.now() - startedAt) / 1000;
  }
  // back to the plain playing screen
  function home() {
    for (var i = 0; i < 8 && !/^none/.test(T.zone); i++) {
      T.key(BACK);
    }
  }

  // ---- the visualizer: a made-up signal in the format a phone sends (v2: beat, VU, peak, 31 bands) ----
  var feed = null,
    beatAt = 0,
    level = new Array(31).fill(0);
  function frameOf(t) {
    var beatLen = 60000 / 112,
      beat = t - beatAt >= beatLen;
    if (beat) {
      beatAt = t;
    }
    var kick = Math.max(0, 1 - (t - beatAt) / 260),
      out = [2, beat ? 1 : 0, 0, 0],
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
  function startFeed() {
    if (!feed) {
      feed = setInterval(function () {
        if (T && document.visibilityState === "visible") {
          T.visFrame(frameOf(Date.now()));
        }
      }, 33);
    }
  }
  function stopFeed() {
    clearInterval(feed);
    feed = null;
  }
  function display(mode) {
    T.visSet({ mode: mode });
    T.visual(true);
    startFeed();
  }

  // the library: real albums, OK on one plays it
  function shelves() {
    var card = function (a) {
      return {
        title: a.album,
        sub: a.artist,
        pic: a.pic,
        run: function () {
          home();
          play(ALBUMS.indexOf(a), 0);
        }
      };
    };
    var pick = function (list) {
      return list.map(function (i) {
        return card(ALBUMS[i]);
      });
    };
    return [
      { id: "heard", title: "Écoutés sur ce WiiM", items: pick([0, 3, 6, 7, 1, 2]) },
      { id: "recent", title: "Albums récents", items: pick([8, 9, 10, 11, 4, 5]) }
    ];
  }

  // ---- the guided tour ----
  var STEPS = [
    {
      title: "This is your TV",
      text: "When your WiiM plays, the TV shows the cover, the title, the album and the quality of the signal. The colors come from the cover itself.",
      run: function () {
        play(0);
      }
    },
    {
      title: "Press OK for the controls",
      text: "OK or any arrow opens the control bar. Left and Right choose a button, OK presses it, Back closes the bar. Try it with the remote below the TV.",
      run: function () {
        play(0);
        setTimeout(function () {
          key(OK);
        }, 250);
      }
    },
    {
      title: "Up next",
      text: "The next songs of the WiiM queue show under the title, so you always know what is coming.",
      run: function () {
        play(1);
      }
    },
    {
      title: "Lyrics, in time",
      text: "Turn lyrics on in Settings: the server finds them on lrclib.net and the TV follows the song line by line. These words are in the public domain.",
      run: function () {
        play(3, 30);
        T.lyricsDemo(lrc(SILENT_NIGHT, 6, 7), ALBUMS[3].title);
      }
    },
    {
      title: "A turntable for every album",
      text: "The vinyl display spins the album at the right speed, and the tonearm follows the song from the first groove to the last.",
      run: function () {
        play(2);
        display("vinyle");
      }
    },
    {
      title: "VU meters that move with the music",
      text: "Put a phone near your speakers: it listens and the TV moves the needles. Here the signal is simulated.",
      run: function () {
        play(10);
        display("vu");
      }
    },
    {
      title: "Five displays",
      text: "Visualizer, VU meter, analyzer, dancing peaks and vinyl. While one is on, Left and Right switch to the next.",
      run: function () {
        play(11);
        display("cretes");
      }
    },
    {
      title: "Your library",
      text: "Recent albums and playlists, your favorites and your presets. Choose an album with the arrows, then press OK: it plays.",
      run: function () {
        T.libT(shelves());
      }
    },
    {
      title: "Every room, every TV",
      text: "Group your WiiM players, or give each TV its own. Hold OK on a WiiM to make it this TV's default. This part is in beta.",
      run: function () {
        T.players(PLAYERS, true);
        T.open("pieces");
      }
    },
    {
      title: "Sound and settings",
      text: "Source, EQ, subwoofer, sleep timer, the fireplace, lyrics and the displays. Everything is set with the remote.",
      run: function () {
        T.open(null);
      }
    },
    {
      title: "Ready for your own TV?",
      text: "It takes about fifteen minutes: a small server on a NAS or a computer, then the app on the TV. The guide below adapts to your setup.",
      cta: true,
      run: function () {
        play(4);
      }
    }
  ];
  var at = 0,
    stepEl = document.getElementById("tourStep"),
    titleEl = document.getElementById("tourTitle"),
    textEl = document.getElementById("tourText"),
    prevEl = document.getElementById("tourPrev"),
    nextEl = document.getElementById("tourNext"),
    dotsEl = document.getElementById("tourDots");
  STEPS.forEach(function (s, i) {
    var d = document.createElement("button");
    d.setAttribute("aria-label", "Step " + (i + 1) + ": " + s.title);
    d.addEventListener("click", function () {
      go(i);
    });
    dotsEl.appendChild(d);
  });
  function go(i) {
    if (!T) {
      return;
    }
    at = Math.max(0, Math.min(STEPS.length - 1, i));
    var s = STEPS[at];
    stopFeed();
    home();
    T.visual(false);
    T.lyricsDemo(null);
    s.run();
    stepEl.textContent = "Step " + (at + 1) + " of " + STEPS.length;
    titleEl.textContent = s.title;
    textEl.textContent = s.text;
    prevEl.disabled = at === 0;
    nextEl.textContent = s.cta ? "Install it" : "Next";
    nextEl.classList.toggle("cta-next", !!s.cta);
    [].forEach.call(dotsEl.children, function (d, n) {
      d.classList.toggle("on", n === at);
    });
  }
  prevEl.addEventListener("click", function () {
    go(at - 1);
  });
  nextEl.addEventListener("click", function () {
    if (STEPS[at].cta) {
      document.getElementById("install").scrollIntoView();
    } else {
      go(at + 1);
    }
  });
  window.WTV_TOUR = { go: go, steps: STEPS.length };

  frame.addEventListener("load", function () {
    var tries = 0,
      wait = setInterval(function () {
        var t = frame.contentWindow && frame.contentWindow.__test;
        if (!t && ++tries < 100) {
          return;
        }
        clearInterval(wait);
        T = t;
        if (!T) {
          return;
        }
        var doc = frame.contentDocument;
        // no server here: the "connecting" screen of the TV would sit on top of the demo
        var st = doc.createElement("style");
        st.textContent = "#wait{display:none!important}html,body{touch-action:manipulation}";
        doc.head.appendChild(st);
        // Esc and Backspace stand for the Back key of the remote
        doc.addEventListener(
          "keydown",
          function (e) {
            if (e.key === "Escape" || e.key === "Backspace") {
              e.preventDefault();
              e.stopPropagation();
              T.key(BACK);
            }
          },
          true
        );
        T.players(PLAYERS, true);
        go(0);
        // at its end, a song gives way to the next album
        setInterval(function () {
          if (now && position() > now.dur - 1) {
            play((ALBUMS.indexOf(now) + 1) % ALBUMS.length, 0);
          }
        }, 1000);
      }, 50);
  });

  document.querySelectorAll(".remote button").forEach(function (b) {
    b.addEventListener("click", function () {
      key(Number(b.getAttribute("data-key")));
    });
  });
  // the outline says the keyboard goes to the TV
  window.addEventListener("blur", function () {
    setTimeout(function () {
      if (document.activeElement === frame) {
        screen.classList.add("live");
      }
    });
  });
  window.addEventListener("focus", function () {
    screen.classList.remove("live");
  });
})();
