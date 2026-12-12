// The live demo: the real TV app with a guided tour. Its server and WiiM players are emulated in the page (emu.js),
// so the library, the rooms, the settings and the controls all work. Covers come from the iTunes Search API.
(function () {
  "use strict";
  var frame = document.getElementById("app"),
    screen = document.getElementById("screen"),
    BACK = 10009,
    OK = 13;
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
  frame.src = "demo/index.html";

  function fit() {
    frame.style.transform = "scale(" + screen.clientWidth / 1920 + ")";
  }
  window.addEventListener("resize", fit);
  fit();

  var T = null,
    E = null;
  function key(code) {
    if (T) {
      T.key(code);
    }
  }
  function play(i, from) {
    E.play(i, from);
  }
  // back to the plain playing screen
  function home() {
    for (var i = 0; i < 8 && !/^none/.test(T.zone); i++) {
      T.key(BACK);
    }
  }
  function display(mode) {
    T.visSet({ mode: mode });
    T.visual(true);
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
        T.lib();
      }
    },
    {
      title: "Every room, every TV",
      text: "Group your WiiM players, or give each TV its own. Hold OK on a WiiM to make it this TV's default. This part is in beta.",
      run: function () {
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
    home();
    T.visual(false);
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
        E = frame.contentWindow && frame.contentWindow.WTV_EMU;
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
        go(0);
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
