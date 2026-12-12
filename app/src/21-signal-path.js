// ---- the signal path: what the WiiM does to the music between the source and its output ----
var sig = { eq: null, eqName: "", out: 0 },
  sigFmt = { rate: 0, bits: 0, kbps: 0 };
var SIG_OUTS = { 1: "Optique", 2: "Sortie ligne", 3: "Coaxiale" };
function askSignal() {
  send("device-api", "EQGetBand");
  send("device-api", "getNewAudioOutputHardwareMode");
  send("device-api", "getSubLPF");
}
function sigFormat() {
  var q = [];
  if (sigFmt.bits) {
    q.push(Math.min(sigFmt.bits, 24) + "-bit");
  }
  if (sigFmt.rate) {
    q.push((sigFmt.rate / 1000).toFixed(sigFmt.rate % 1000 ? 1 : 0) + " kHz");
  }
  if (sigFmt.kbps) {
    q.push(sigFmt.kbps + " kbps");
  }
  return q.length ? q.join(" · ") : tr("Inconnu");
}
function sigPerfect() {
  if (sig.eq === null || volume === null) {
    return tr("Lecture...");
  }
  var why = [];
  if (sig.eq) {
    why.push(tr("égaliseur"));
  }
  if (volume < 100) {
    why.push(tr("volume") + " " + volume + " %");
  }
  if (sub && sub.plugged && sub.main_filter) {
    why.push(tr("filtre du caisson"));
  }
  return why.length ? tr("Non") + " : " + why.join(", ") : tr("Oui");
}
function pageSignal() {
  askSignal();
  openPage(
    {
      id: "signal",
      read: function () {
        return {
          name: "Chemin du signal",
          info: deviceName,
          art: "son",
          rows: [
            {
              title: "Bit-perfect",
              val: sigPerfect(),
              help: "Oui quand le WiiM ne touche pas au signal : égaliseur désactivé, volume à 100 % et aucun filtre de caisson sur les enceintes. Le WiiM peut aussi rééchantillonner selon son réglage de sortie, que l'app ne peut pas lire."
            },
            { title: "Source", val: source || tr("Inconnue"), help: "Le service ou l'entrée qui joue." },
            { title: "Format", val: sigFormat(), help: "La résolution que la source envoie au WiiM pour ce titre." },
            {
              title: "Égaliseur",
              val: sig.eq === null ? tr("Lecture...") : sig.eq ? tr("Activé") + " : " + sig.eqName : tr("Désactivé"),
              help: "L'égaliseur du WiiM modifie le signal. On le change dans Son, Égaliseur."
            },
            {
              title: "Volume",
              val: volume === null ? "?" : volume + " %",
              help: "Sous 100 %, le WiiM réduit le volume dans le numérique, ce qui modifie les échantillons."
            },
            {
              title: "Caisson de basse",
              val: !sub
                ? tr("Lecture...")
                : !sub.plugged
                  ? tr("Aucun")
                  : tr("Coupure") + " " + sub.cross + " Hz" + (sub.main_filter ? ", " + tr("filtre sur les enceintes") : ""),
              help: "Avec le filtre sur les enceintes, le WiiM retire les basses des enceintes principales pour les donner au caisson."
            },
            {
              title: "Sortie",
              val: sig.out ? tr(SIG_OUTS[sig.out] || "Autre") : tr("Lecture..."),
              help: "La sortie active du WiiM, selon ce qu'il déclare."
            },
            { title: "Relire", help: "Demande de nouveau l'état du WiiM.", run: askSignal }
          ]
        };
      }
    },
    0
  );
}
function onApi(cmd, res) {
  if (cmd === "EQGetBand" && res && typeof res === "object") {
    sig.eq = res.EQStat === "On";
    sig.eqName = String(res.Name || "");
    drawList();
  }
  if (cmd === "getNewAudioOutputHardwareMode" && res && typeof res === "object") {
    sig.out = Number(res.hardware) || 0;
    drawList();
  }
  if (waitingReply && cmd === waitingReply.cmd) {
    osd(res && res.status === "Failed" ? "Le WiiM a refusé : " + waitingReply.label : waitingReply.label);
    waitingReply = null;
  }
  if (cmd === "EQGetList" && Array.isArray(res)) {
    eqList = res.map(String);
  }
  if (cmd === "getPresetInfo") {
    drawPresets((res && res.preset_list) || []);
  }
  if (cmd === "getSubLPF" && res && typeof res === "object" && res.cross !== undefined) {
    readSub(res);
  }
  if (cmd === "multiroom:getSlaveList" && res && typeof res === "object") {
    readGroup(res);
  }
  if (
    /^(setSubLPF:|multiroom:Slave|multiroom:Ungroup)/.test(cmd) &&
    !/OK/i.test(typeof res === "string" ? res : JSON.stringify(res || ""))
  ) {
    osd("Le WiiM n'a pas confirmé ce réglage");
  }
}
// a WiiM the TV has never seen: say so once, the choice of WiiM only shows when there are several
function newPlayers() {
  var known = (store("wiims") || "").split("\n").filter(Boolean),
    fresh = players.filter(function (p) {
      return known.indexOf(p.UDN || p.location) === -1;
    });
  if (!fresh.length) {
    return;
  }
  if (known.length) {
    osd(
      (fresh.length === 1 ? "Nouvel appareil trouvé : " : "Nouveaux appareils trouvés : ") +
        fresh
          .map(function (p) {
            return p.friendlyName;
          })
          .join(", ") +
        ". Pour le choisir : Réglages, Pièces.",
      undefined,
      9000
    );
  }
  store(
    "wiims",
    known
      .concat(
        fresh.map(function (p) {
          return p.UDN || p.location;
        })
      )
      .join("\n")
  );
}
socket.on("devices-get", function (all) {
  players = (Array.isArray(all) ? all : []).filter(function (d) {
    return /linkplay|wiim/i.test((d.manufacturer || "") + " " + (d.modelName || ""));
  });
  newPlayers();
  drawList();
});
socket.on("server-settings", function (msg) {
  var d = (msg && msg.selectedDevice) || {};
  var m = /^(http:\/\/[^/]+)\//.exec(d.location || "");
  var ly = (msg && msg.features && msg.features.lyrics) || {};
  if (!dryRun) {
    lyricsOn = ly.enabled === true;
    if (lyricsOn && !lines.length && !plain) {
      plainKey = "";
    }
  }
  lyricsOffset = Number(ly.offsetMs) || 0;
  drawModes();
  drawLyrics();
  perTvServer = !!(msg && msg.features && msg.features.perTv === true);
  houseLoc = (msg && msg.defaultDevice) || "";
  deviceName = d.friendlyName || "";
  masterLoc = d.location || "";
  wiim = m ? m[1] : "";
  loadLibrary();
  if (!pastAsked) {
    pastAsked = true;
    loadHistory();
  }
});
socket.on("state", function (msg) {
  if (!msg || switching) {
    return;
  }
  state = msg.CurrentTransportState || null;
  stateAt = Date.now();
  if (guessed && Date.now() - guessed.at < 12000 && seconds(msg.TrackDuration) === guessed.dur && seconds(msg.RelTime) > 2) {
    screenSaver(state === "PLAYING" || fireOn);
    drawProgress();
    return;
  }
  duration = seconds(msg.TrackDuration);
  var lag = (msg.stateTimeStamp - msg.metadataTimeStamp) / 1000;
  var said = seconds(msg.RelTime) + (state === "PLAYING" && lag > 0 && lag < 30 ? lag : 0);
  if (seekHold) {
    var want = seekHold.to + (state === "PLAYING" ? (Date.now() - seekHold.at) / 1000 : 0);
    if (Date.now() - seekHold.at < 10000 && Math.abs(said - want) > 3) {
      screenSaver(state === "PLAYING" || fireOn);
      drawProgress();
      return;
    }
    seekHold = null;
  }
  base = said;
  baseAt = stateAt;
  screenSaver(state === "PLAYING" || fireOn);
  drawProgress();
});
socket.on("metadata", function (msg) {
  if (!msg || switching) {
    return;
  }
  drawTrack(msg);
  $("wait").classList.add("gone");
  if (msg.CurrentVolume === undefined || msg.CurrentVolume === null || msg.CurrentVolume === "") {
    return;
  }
  var v = Number(msg.CurrentVolume);
  // the polled value lags behind the key presses
  if (v >= 0 && v <= 100 && Date.now() - volumeTouchedAt > 5000) {
    volume = v;
  }
});

function ready() {
  if (socket.connected && state && Date.now() - stateAt < STALE_MS) {
    return true;
  }
  osd("Le WiiM ne répond pas encore");
  return false;
}

var eqList = [];
var pastAsked = false;
var waitingReply = null;
function command(cmd, label) {
  if (!ready()) {
    return;
  }
  waitingReply = { cmd: cmd, label: label };
  send("device-api", cmd);
  osd(label);
}

// the WiiM whose sound and subwoofer are being set; "" = the one the TV shows
var soundLoc = "",
  SOUND_CMD = /^(EQ|getSubLPF|setSubLPF|getNewAudioOutputHardwareMode|setPlayerCmd:switchmode)/;
function setSound(loc) {
  soundLoc = loc === masterLoc ? "" : loc;
  sub = null;
  eqList = [];
  send("device-api", "EQGetList");
  askSignal();
  drawList();
}
function resetSound() {
  if (soundLoc) {
    setSound("");
  }
}
function send(event, message) {
  if (event === "device-api" && soundLoc && perTvServer && SOUND_CMD.test(message)) {
    sent.push("wtv-api:" + soundLoc + ":" + message);
    if (!dryRun) {
      socket.emit("wtv-api", { location: soundLoc, cmd: message });
    }
    return;
  }
  sent.push(event + ":" + message);
  if (!dryRun) {
    socket.emit(event, message);
  }
}

function action(name, label) {
  var now = Date.now();
  if (now - lastActionAt < ACTION_GAP_MS || !ready()) {
    return;
  }
  lastActionAt = now;
  send("device-action", name);
  osd(label);
}

function toggleMute() {
  if (!ready()) {
    return;
  }
  muted = !muted;
  muteTouchedAt = Date.now();
  command("setPlayerCmd:mute:" + (muted ? 1 : 0), muted ? "Son coupé" : "Son remis");
}
function setVolume(direction) {
  var now = Date.now();
  if (now - lastVolumeAt < VOLUME_REPEAT_MS || !ready()) {
    return;
  }
  if (volume === null) {
    osd("Volume encore inconnu");
    return;
  }
  lastVolumeAt = now;
  volumeTouchedAt = now;
  volume = Math.max(0, Math.min(100, volume + direction * VOLUME_STEP));
  send("device-api", "setPlayerCmd:vol:" + volume);
  osd("Volume " + volume, volume);
}

function playing() {
  return state === "PLAYING" || state === "TRANSITIONING";
}

// a radio stream is stopped, not paused, and has nothing to skip to
function pause() {
  if (radio) {
    action("Stop", "Arrêt");
  } else {
    action("Pause", "Pause");
  }
}
function playPause() {
  if (playing()) {
    pause();
  } else {
    action("Play", "Lecture");
  }
}
var pickedAt = 0;
function skip(name) {
  pickedAt = Date.now();
  skip2(name);
}
function skip2(name) {
  if (radio) {
    osd("Radio : rien à sauter");
  } else {
    action(name, name === "Next" ? "Suivante" : "Précédente");
  }
}
