// ---- rooms (multiroom groups of WiiM players) ----
function masterIp() {
  var m = /\/\/([0-9.]+)/.exec(masterLoc || wiim || "");
  return m ? m[1] : "";
}
function askGroup() {
  send("device-api", "multiroom:getSlaveList");
}
function readGroup(r) {
  group = (r.slave_list || []).map(function (x) {
    return { name: x.name || x.ip, ip: x.ip, volume: Number(x.volume) || 0, mute: Number(x.mute) === 1 };
  });
  drawList();
}
function slaveVolume(x, dir) {
  x.volume = Math.max(0, Math.min(100, x.volume + dir * 2));
  clearTimeout(slaveTimer[x.ip]);
  slaveTimer[x.ip] = setTimeout(function () {
    send("device-api", "multiroom:SlaveVolume:" + x.ip + ":" + x.volume);
  }, 350);
}
function emitRaw(ev, arg) {
  sent.push(ev + ":" + (arg || ""));
  if (!dryRun) {
    if (arg === undefined) {
      socket.emit(ev);
    } else {
      socket.emit(ev, arg);
    }
  }
}
// with the WiiM TV server each TV has its own default WiiM (beta): it shows only that one, whatever plays elsewhere.
// OK on another WiiM shows it until the app restarts; OK held makes it the default.
var houseLoc = "", // the server's WiiM, for a TV without a default of its own
  viewLoc = ""; // a WiiM shown for now, not the default
function perTv() {
  return perTvServer;
}
function defaultLoc() {
  return store("follow") || houseLoc;
}
function playerName(loc) {
  var p = players.filter(function (x) {
    return x.location === loc;
  })[0];
  return p ? p.friendlyName : "";
}
// points this TV at a WiiM: on its own with the WiiM TV server, for every TV otherwise ("" = the house's WiiM)
function pointAt(loc) {
  if (perTv()) {
    emitRaw("wtv-follow", loc || "");
  } else if (loc) {
    emitRaw("device-set", loc);
  }
}
function showPlayer(p) {
  viewLoc = p.location === defaultLoc() ? "" : p.location;
  pointAt(viewLoc || store("follow") || "");
  osd("Affiché : " + p.friendlyName);
  setTimeout(function () {
    emitRaw("server-settings");
    askGroup();
  }, 1500);
}
function makeDefault(p) {
  store("follow", p.location);
  viewLoc = "";
  pointAt(p.location);
  osd(p.friendlyName + " : WiiM par défaut de cette télé");
  drawList();
}
// a player joins only when it is told to: the NAS points at it for a moment, sends the order, then comes back
function joinRoom(p) {
  var ip = masterIp(),
    back = perTv() ? viewLoc || store("follow") || "" : masterLoc;
  if (!ip || (!back && !perTv()) || !p.location) {
    osd("Adresse du WiiM principal inconnue");
    return;
  }
  switching = true;
  osd("Ajout de " + p.friendlyName + " au groupe");
  pointAt(p.location);
  setTimeout(function () {
    emitRaw("device-api", "ConnectMasterAp:JoinGroupMaster:eth" + ip + ":wifi0.0.0.0");
  }, 1500);
  setTimeout(function () {
    pointAt(back);
  }, 4000);
  setTimeout(function () {
    switching = false;
    emitRaw("server-settings");
    askGroup();
  }, 6500);
}
function controlPlayer(p) {
  if (p.location === masterLoc) {
    closeList();
    return;
  }
  if (perTv()) {
    showPlayer(p);
    return;
  }
  emitRaw("device-set", p.location);
  setTimeout(function () {
    emitRaw("server-settings");
    askGroup();
  }, 1500);
  osd("Contrôle : " + p.friendlyName);
  closeList();
}
