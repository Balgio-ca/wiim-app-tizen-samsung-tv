// Pure helpers of WiiM TV: no page, no state, no network. The build puts this file before app/src
// in app.js, and the unit tests (tests/unit) load it alone.
window.WTVLib = (function () {
  "use strict";

  function clock(n) {
    n = Math.max(0, Math.floor(n));
    var h = Math.floor(n / 3600),
      m = Math.floor((n % 3600) / 60),
      s = n % 60;
    return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function newerThan(a, b) {
    a = String(a).split(".");
    b = String(b).split(".");
    for (var i = 0; i < 3; i++) {
      var d = (Number(a[i]) || 0) - (Number(b[i]) || 0);
      if (d) {
        return d > 0;
      }
    }
    return false;
  }

  // SHA-256 of the UTF-8 bytes of a text (no WebCrypto on every TV)
  function sha256(text) {
    var bytes = unescape(encodeURIComponent(text)),
      K = [],
      H = [1779033703, -1150833019, 1013904242, -1521486534, 1359893119, -1694144372, 528734635, 1541459225],
      n = 2,
      c = 0;
    while (c < 64) {
      var prime = true;
      for (var d = 2; d * d <= n; d++) {
        if (n % d === 0) {
          prime = false;
          break;
        }
      }
      if (prime) {
        K[c++] = (Math.pow(n, 1 / 3) * 4294967296) | 0;
      }
      n++;
    }
    var len = bytes.length,
      words = [],
      i;
    for (i = 0; i < len; i++) {
      words[i >> 2] |= bytes.charCodeAt(i) << (24 - (i % 4) * 8);
    }
    words[len >> 2] |= 0x80 << (24 - (len % 4) * 8);
    var total = (((len + 8) >> 6) + 1) * 16;
    for (i = (len >> 2) + 1; i < total; i++) {
      words[i] = words[i] | 0;
    }
    words[total - 1] = len * 8;
    words[total - 2] = Math.floor(len / 536870912);
    var w = [];
    for (var j = 0; j < total; j += 16) {
      var a = H.slice(0);
      for (i = 0; i < 64; i++) {
        if (i < 16) {
          w[i] = words[j + i] | 0;
        } else {
          var x = w[i - 15],
            y = w[i - 2];
          w[i] =
            ((((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) +
              (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10)) +
              w[i - 7] +
              w[i - 16]) |
            0;
        }
        var e = a[4],
          t1 =
            (a[7] +
              (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) +
              ((e & a[5]) ^ (~e & a[6])) +
              K[i] +
              w[i]) |
            0;
        var f = a[0],
          t2 =
            ((((f >>> 2) | (f << 30)) ^ ((f >>> 13) | (f << 19)) ^ ((f >>> 22) | (f << 10))) + ((f & a[1]) ^ (f & a[2]) ^ (a[1] & a[2]))) |
            0;
        a = [(t1 + t2) | 0].concat(a.slice(0, 7));
        a[4] = (a[4] + t1) | 0;
      }
      for (i = 0; i < 8; i++) {
        H[i] = (H[i] + a[i]) | 0;
      }
    }
    return H.map(function (v) {
      return ("00000000" + (v >>> 0).toString(16)).slice(-8);
    }).join("");
  }

  function esc(v) {
    return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function db(v) {
    return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v) + " dB";
  }

  function delayWords(v) {
    return v === 0 ? "Aucun" : Math.abs(v) + " ms " + (v > 0 ? "au caisson" : "aux enceintes");
  }

  // an IPv4 address typed with the remote, each part 0 to 255
  function isIPv4(text) {
    var parts = String(text).split(".");
    return (
      parts.length === 4 &&
      parts.every(function (p) {
        return /^\d{1,3}$/.test(p) && Number(p) <= 255;
      })
    );
  }

  return { clock: clock, newerThan: newerThan, sha256: sha256, esc: esc, db: db, delayWords: delayWords, isIPv4: isIPv4 };
})();
