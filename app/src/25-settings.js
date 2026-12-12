// ---- settings: a page per category; the left column shows a picture and explains the chosen row ----
var players = [],
  masterLoc = "",
  switching = false,
  perTvServer = false, // the server lets each TV follow its own WiiM (beta)
  group = null,
  sub = null,
  subTimer = {},
  slaveTimer = {};

function art(kind) {
  if (kind.indexOf("remote") === 0) {
    return remoteArt(kind.split(":")[1]);
  }
  if (kind === "visual") {
    return visualArt();
  }
  var own = {
    son: '<svg viewBox="0 0 24 24"><path d="M3 9.5h3.6L12 5v14l-5.4-4.5H3z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.3 5.7a9 9 0 0 1 0 12.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    caisson:
      '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm7 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/></svg>',
    pieces:
      '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M3 4h7a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm3.5 7a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2zm0-4.4a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zM14 4h7a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm3.5 7a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2zm0-4.4a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z"/></svg>',
    affichage:
      '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M3 4h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v9h16V6zM8 19h8v1.6H8z"/></svg>',
    reset: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 2.5l10.5 18.5H1.5zM11 9v6.2h2V9zm0 7.6v2.1h2v-2.1z"/></svg>'
  };
  if (own[kind]) {
    return own[kind];
  }
  var b = document.querySelector('.btn[data-do="' + kind + '"] svg');
  return b ? b.outerHTML : "";
}

// the remote, drawn with what each key does here (one drawing per kind of remote)
function visualArt() {
  var t = "";
  [-20, -10, -5, -3, -1, 0, 1, 2, 3].forEach(function (d) {
    var a = vuAngle(d) - Math.PI / 2,
      r = 150,
      x = 210,
      y = 285;
    t +=
      '<line x1="' +
      (x + Math.cos(a) * r).toFixed(1) +
      '" y1="' +
      (y + Math.sin(a) * r).toFixed(1) +
      '" x2="' +
      (x + Math.cos(a) * (r + 14)).toFixed(1) +
      '" y2="' +
      (y + Math.sin(a) * (r + 14)).toFixed(1) +
      '" stroke="' +
      (d > 0 ? "#a8291d" : "#231c14") +
      '" stroke-width="3"/>';
  });
  return (
    '<svg viewBox="0 0 420 320"><rect x="20" y="40" width="380" height="240" rx="14" fill="#232221"/><rect x="34" y="54" width="352" height="160" rx="6" fill="#ecdcb6"/>' +
    '<path d="M101 179A150 150 0 0 1 247 136" fill="none" stroke="#231c14" stroke-width="3"/><path d="M247 136A150 150 0 0 1 319 179" fill="none" stroke="#a8291d" stroke-width="8"/>' +
    t +
    '<line x1="210" y1="285" x2="262" y2="120" stroke="#16110c" stroke-width="3"/><rect x="34" y="200" width="352" height="66" fill="#1b1a19"/><text x="210" y="192" text-anchor="middle" font-size="30" fill="#231c14">VU</text></svg>'
  );
}
function remoteArt(m) {
  var model = m || remoteModel || "solar";
  var line = "rgba(246,241,234,.4)",
    out = [],
    ch = function (n) {
      return ACTIONS[keyMap[codeOf(n)] || "none"];
    };
  var lab = function (path, ty, text) {
    out.push(
      '<path d="' +
        path +
        '" fill="none" stroke="' +
        line +
        '" stroke-width="2"/><text x="236" y="' +
        (ty + 7) +
        '">' +
        esc(text) +
        "</text>"
    );
  };
  if (model === "other") {
    var grid = "";
    for (var gy = 0; gy < 9; gy++) {
      for (var gx = 0; gx < 3; gx++) {
        grid +=
          '<rect x="' +
          (63 + gx * 32) +
          '" y="' +
          (60 + gy * 44) +
          '" width="22" height="16" rx="5" fill="' +
          (gy === 4 && gx === 2 ? "#ffb45d" : "#33383f") +
          '"/>';
      }
    }
    lab("M149 244H226", 244, tr("Une touche au choix"));
    out.push(
      '<text x="236" y="276" class="dim">' +
        esc(tr("Appuie, puis choisis")) +
        '</text><text x="236" y="304" class="dim">' +
        esc(tr("ce qu'elle fait.")) +
        "</text>"
    );
    lab("M63 470V500H226", 500, tr("Touches fixes"));
    out.push('<text x="236" y="532" class="dim">' + esc(tr("Flèches, OK, volume")) + "</text>");
    return (
      '<svg class="remote" viewBox="0 0 490 540"><rect x="45" y="20" width="120" height="500" rx="18" fill="#25292e" stroke="rgba(255,255,255,.16)" stroke-width="2"/>' +
      grid +
      '<circle cx="105" cy="38" r="6" fill="#33383f"/>' +
      out.join("") +
      "</svg>"
    );
  }
  if (model === "classic") {
    var keys = "";
    for (var r = 0; r < 4; r++) {
      for (var c = 0; c < 3; c++) {
        keys += '<circle cx="' + (75 + c * 30) + '" cy="' + (52 + r * 30) + '" r="10" fill="#33383f"/>';
      }
    }
    var colors = ["#c9453c", "#4f9a55", "#d6b33f", "#4a78c2"],
      codes = ["ColorF0Red", "ColorF1Green", "ColorF2Yellow", "ColorF3Blue"];
    colors.forEach(function (col, i) {
      keys += '<rect x="' + (56 + i * 26) + '" y="186" width="20" height="11" rx="3" fill="' + col + '"/>';
      out.push(
        '<rect x="236" y="' +
          (178 + i * 34) +
          '" width="16" height="16" rx="3" fill="' +
          col +
          '"/><text x="262" y="' +
          (192 + i * 34) +
          '">' +
          esc(tr(ACTIONS[keyMap[codeOf(codes[i])] || "none"])) +
          "</text>"
      );
    });
    lab("M150 97H226", 97, tr("1 à 9 : préréglages"));
    lab("M149 330H226", 336, tr("Naviguer, choisir"));
    lab("M164 395H226", 395, tr("Lecture, piste, avance"));
    lab("M158 445H226", 445, tr("CH+ : " + ch("ChannelUp")));
    lab("M68 495V510H226", 500, tr("Volume du WiiM"));
    return (
      '<svg class="remote" viewBox="0 0 490 540"><rect x="40" y="10" width="130" height="515" rx="30" fill="#25292e" stroke="rgba(255,255,255,.16)" stroke-width="2"/>' +
      keys +
      '<circle cx="105" cy="290" r="44" fill="#33383f"/><circle cx="105" cy="290" r="19" fill="#f6f1ea"/>' +
      '<circle cx="54" cy="395" r="11" fill="#33383f"/><circle cx="84" cy="395" r="11" fill="#33383f"/><circle cx="114" cy="395" r="11" fill="#33383f"/><circle cx="144" cy="395" r="11" fill="#33383f"/>' +
      '<path d="M140 389v12l8-6zM150 389h2v12h-2z" fill="#f6f1ea"/>' +
      '<rect x="52" y="425" width="32" height="90" rx="16" fill="#33383f"/><rect x="126" y="425" width="32" height="90" rx="16" fill="#33383f"/>' +
      out.join("") +
      "</svg>"
    );
  }
  lab("M161 165H226", 165, tr("Naviguer, choisir"));
  lab("M64 246V226H226", 226, tr("Retour : fermer"));
  lab("M162 262H226", 276, tr("Lecture / pause"));
  lab("M158 392H226", 392, tr("CH+ : " + ch("ChannelUp")));
  lab("M158 440H226", 446, tr("CH− : " + ch("ChannelDown")));
  lab("M68 470V500H226", 500, tr("Volume du WiiM"));
  var smart = model === "smart";
  return (
    '<svg class="remote" viewBox="0 0 490 540"><rect x="40" y="10" width="130" height="515" rx="' +
    (smart ? 34 : 65) +
    '" fill="' +
    (smart ? "#151618" : "#25292e") +
    '" stroke="rgba(255,255,255,.16)" stroke-width="2"/>' +
    '<circle cx="' +
    (smart ? 70 : 105) +
    '" cy="58" r="11" fill="none" stroke="' +
    (smart ? "#c9453c" : "rgba(246,241,234,.5)") +
    '" stroke-width="3"/>' +
    (smart
      ? '<circle cx="140" cy="58" r="11" fill="#33383f"/><rect x="137" y="51" width="6" height="10" rx="3" fill="#f6f1ea"/>'
      : '<rect x="85" y="84" width="40" height="5" rx="2.5" fill="rgba(255,190,90,.55)"/>') +
    '<circle cx="105" cy="165" r="56" fill="#33383f"/><circle cx="105" cy="165" r="24" fill="#f6f1ea"/>' +
    '<path d="M105 117l-7 9h14zM105 213l-7-9h14zM57 165l9-7v14zM153 165l-9-7v14z" fill="rgba(246,241,234,.7)"/>' +
    '<circle cx="64" cy="262" r="17" fill="#33383f"/><circle cx="105" cy="262" r="17" fill="#33383f"/><circle cx="146" cy="262" r="17" fill="#33383f"/>' +
    '<path d="M58 262l6-6v4h6v4h-6v4z" fill="#f6f1ea"/><path d="M141 255v14l10-7zM151 255h2v14h-2z" fill="#f6f1ea"/>' +
    '<rect x="52" y="360" width="32" height="110" rx="16" fill="#33383f"/><rect x="126" y="360" width="32" height="110" rx="16" fill="#33383f"/>' +
    '<text class="k" x="68" y="390">+</text><text class="k" x="68" y="455">−</text><text class="k" x="142" y="390">∧</text><text class="k" x="142" y="455">∨</text>' +
    out.join("") +
    "</svg>"
  );
}
