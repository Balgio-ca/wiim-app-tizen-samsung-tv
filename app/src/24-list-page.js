// ---- list page: titles being played, settings, small menus ----
var list = null,
  listAt = -1,
  rowsShown = 10;

function drawList() {
  if (zone !== "list" || !list) {
    return;
  }
  var v = list.read();
  list.rows = v.rows;
  if (listAt < 0) {
    listAt = Math.max(0, v.at || 0);
  }
  listAt = Math.max(0, Math.min(v.rows.length - 1, listAt));
  var cur = v.rows[listAt] || {},
    artNow = cur.art || v.art || "";
  $("list").classList.toggle("set", !!v.art);
  $("listPic").classList.toggle("gone", !!artNow || !/^https?:/.test(v.pic || ""));
  if (!artNow && /^https?:/.test(v.pic || "") && $("listPic").getAttribute("src") !== v.pic) {
    $("listPic").src = v.pic;
  }
  var artHtml = artNow ? art(artNow) : "";
  if ($("listArt").getAttribute("data-k") !== artHtml) {
    $("listArt").setAttribute("data-k", artHtml);
    $("listArt").innerHTML = artHtml;
  }
  $("listArt").classList.toggle("gone", !artHtml);
  $("listArt").classList.toggle("tall", artNow.indexOf("remote") === 0);
  var data = list.id === "tracks" || list.id === "history",
    rt = function (x) {
      return data ? x : tr(x);
    };
  $("listName").textContent = rt(v.name);
  $("listInfo").textContent = tr(v.info || "");
  $("listHelp").textContent = tr(cur.help || v.help || "");
  var from = Math.max(0, Math.min(listAt - 4, v.rows.length - rowsShown)),
    box = $("rows");
  box.textContent = "";
  v.rows.slice(from, from + rowsShown).forEach(function (r, n) {
    var el = make("div", "row" + (r.now ? " now" : "") + (r.sub ? "" : " solo") + (from + n === listAt ? " focus" : ""));
    el.appendChild(make("i", "", r.now ? "\u25B6" : r.mark === undefined ? "" : r.mark));
    el.appendChild(make("b", "", rt(r.title)));
    if (r.sub) {
      el.appendChild(make("span", "", rt(r.sub)));
    }
    if (r.val !== undefined) {
      el.classList.add("hasval");
      el.appendChild(make("em", r.adjust ? "adj" : "", tr(String(r.val))));
    }
    box.appendChild(el);
  });
  // a long title opens the chosen row onto several lines: drop rows that no longer fit
  while (box.lastChild && box.scrollHeight > box.clientHeight && !box.lastChild.classList.contains("focus")) {
    box.removeChild(box.lastChild);
  }
}

function openPage(def, at) {
  if (list && zone === "list") {
    def.parent = def.parent || list;
    def.parentAt = listAt;
  }
  list = def;
  listAt = at === undefined ? -1 : at;
  go("list");
}

function openTracks() {
  list = null;
  openPage({
    id: "tracks",
    read: function () {
      var wait = opening !== "",
        q = wait ? [] : lists.queue,
        now = queueIndex - 1;
      return {
        name: wait ? opening : queueName || tr("Titres"),
        pic: wait ? "" : queuePic || (q[0] && q[0].pic),
        info: wait
          ? "Chargement..."
          : q.length
            ? queueSource + " · " + (queueTotal || q.length) + " titres" + (shuffled() ? " · aléatoire" : "")
            : "Aucune liste en lecture",
        help: q.length ? "OK : jouer ce titre\nDroite : autres choix" : "",
        at: now,
        rows: q.map(function (t) {
          return {
            title: t.title,
            sub: t.artist + (t.album && t.album !== queueName ? " · " + t.album : ""),
            mark: t.index,
            now: t.index === queueIndex && t.title === trackTitle,
            run: function () {
              playTrack(t);
            },
            more: function () {
              trackMenu(t);
            }
          };
        })
      };
    }
  });
  refreshIndex();
}

function playTrack(t) {
  if (start("PlayQueueWithIndex", { QueueName: "CurrentQueue", Index: t.index }, t.title)) {
    queueIndex = t.index;
    pickedAt = Date.now();
  }
}

function trackMenu(t) {
  openPage(
    {
      id: "menu",
      read: function () {
        var rows = [
          {
            title: "Jouer ce titre",
            run: function () {
              playTrack(t);
              closeList();
            }
          }
        ];
        if (canOpenAlbum(t)) {
          rows.push({
            title: "Jouer l'album au complet",
            sub: t.album,
            run: function () {
              openAlbum(t);
            }
          });
        }
        rows.push({ title: "Retour à la liste", run: closeList });
        return { name: t.title, info: t.artist, pic: t.pic, help: t.album, rows: rows };
      }
    },
    0
  );
}

function choices(name, info, rows) {
  return function () {
    openPage(
      {
        id: name,
        read: function () {
          return { name: name, info: info, rows: rows() };
        }
      },
      0
    );
  };
}
function api(title, cmd, label) {
  return {
    title: title,
    run: function () {
      command(cmd, label || title);
      closeList();
    }
  };
}
