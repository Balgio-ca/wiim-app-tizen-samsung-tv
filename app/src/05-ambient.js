// ---- ambient view ----
var ambientMin = Number(store("ambientMin") === null ? 5 : store("ambientMin")),
  lastKeyAt = Date.now(),
  ambientOn = false;
// the ambient mode shows the cover large, or opens the visualizer on its chosen display
var AMB_KINDS = { pochette: "La pochette en grand", visuel: "Le visualiseur" },
  ambKind = store("ambKind") === "visuel" ? "visuel" : "pochette",
  visFromAmbient = false;
// at night the whole screen dims, between the chosen hour and 7 h
var NIGHTS = { off: "Désactivée", "21": "De 21 h à 7 h", "22": "De 22 h à 7 h", "23": "De 23 h à 7 h" },
  night = NIGHTS[store("night")] ? store("night") : "off";
function nightCheck() {
  var h = new Date().getHours(),
    on = night !== "off" && (h >= Number(night) || h < 7),
    el = $("night");
  if (el) {
    el.classList.toggle("on", on);
  }
}
setInterval(nightCheck, 30000);
setTimeout(nightCheck, 500);
function drawAmbient() {
  $("ambientPic").classList.toggle("gone", $("cover").classList.contains("gone"));
  if ($("ambientPic").src !== $("cover").src) {
    swapPic($("ambientPic"), $("cover").src);
  }
  $("ambientText").textContent = track.title + (track.artist ? "\n" + track.artist : "");
  if (backShown === backCount) {
    return;
  }
  backShown = backCount;
  var ctx = $("ambientBack").getContext("2d");
  ctx.clearRect(0, 0, BW, BH);
  ctx.drawImage($("backdrop"), 0, 0);
}
function ambient(on) {
  if (on === ambientOn) {
    return;
  }
  ambientOn = on;
  if (on) {
    drawAmbient();
  }
  $("ambient").classList.toggle("on", on);
}
function checkAmbient() {
  var want =
    !fireOn &&
    !visOn &&
    ambientMin > 0 &&
    state === "PLAYING" &&
    stateAt > 0 &&
    zone === "none" &&
    !$("stage").classList.contains("lyr") &&
    Date.now() - lastKeyAt > ambientMin * 60000;
  if (want && ambKind === "visuel") {
    ambient(false);
    visual(true);
    visFromAmbient = true;
    return;
  }
  ambient(want);
  if (!want) {
    return;
  }
  drawAmbient();
}
setInterval(checkAmbient, 2000);
