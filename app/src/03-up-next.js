// ---- up next ----
var nextOn = store("upNext") !== "0";
function drawNext() {
  var box = $("upnext"),
    q = lists.queue,
    t = q[queueIndex - 1];
  box.textContent = "";
  if (!nextOn || radio || repeating() === "one" || opening || !t || t.title !== trackTitle) {
    return;
  }
  var coming = q.slice(queueIndex, queueIndex + 3);
  if (!coming.length) {
    return;
  }
  box.appendChild(make("h3", "", tr("À suivre")));
  coming.forEach(function (n) {
    var row = make("div", "", n.title);
    if (n.artist && n.artist !== t.artist) {
      row.appendChild(make("em", "", "  " + n.artist));
    }
    box.appendChild(row);
  });
  // long titles first: drop the last rows rather than overflow
  while (box.lastChild && $("info").scrollHeight > $("info").clientHeight) {
    box.removeChild(box.lastChild);
  }
  if (box.children.length === 1) {
    box.textContent = "";
  }
}
