// ---- support the app: a card with a QR code to Ko-fi, from Settings > Credits, and once after two weeks of use ----
var SUPPORT_URL = "https://ko-fi.com/mathieugiosi",
  SUPPORT_AFTER_DAYS = 14,
  supportOn = false,
  supportTimer = 0;
function supportShow(stay) {
  if (supportOn) {
    return;
  }
  try {
    document.querySelector("#support img").src = qrSvg(SUPPORT_URL);
  } catch (e) {
    /* the address stays written next to the code */
  }
  supportOn = true;
  $("support").classList.add("show");
  clearTimeout(supportTimer);
  if (!stay) {
    supportTimer = setTimeout(supportHide, 30000);
  }
}
function supportHide() {
  clearTimeout(supportTimer);
  supportOn = false;
  $("support").classList.remove("show");
}
// once, after two weeks: only on the playing screen, with nothing else open
function supportMaybe() {
  if (store("supportShown") || dryRun) {
    return;
  }
  var since = Number(store("since")) || 0;
  if (!since) {
    store("since", String(Date.now()));
    return;
  }
  if (Date.now() - since < SUPPORT_AFTER_DAYS * 86400000) {
    return;
  }
  if (setupOn || tutoOn || list || !socket.connected) {
    setTimeout(supportMaybe, 60000);
    return;
  }
  store("supportShown", "1");
  supportShow(false);
}
if (HOST) {
  setTimeout(supportMaybe, 90000);
}
if (dryRun) {
  window.__test.support = { show: supportShow, hide: supportHide };
}
