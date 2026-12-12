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
// a player joins only when it is told to: the NAS points at it for a moment, sends the order, then comes back
function joinRoom(p) {
  var ip = masterIp(),
    back = masterLoc;
  if (!ip || !back || !p.location) {
    osd("Adresse du WiiM principal inconnue");
    return;
  }
  switching = true;
  osd("Ajout de " + p.friendlyName + " au groupe");
  emitRaw("device-set", p.location);
  setTimeout(function () {
    emitRaw("device-api", "ConnectMasterAp:JoinGroupMaster:eth" + ip + ":wifi0.0.0.0");
  }, 1500);
  setTimeout(function () {
    emitRaw("device-set", back);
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
  emitRaw("device-set", p.location);
  setTimeout(function () {
    emitRaw("server-settings");
    askGroup();
  }, 1500);
  osd("Contrôle : " + p.friendlyName);
  closeList();
}
