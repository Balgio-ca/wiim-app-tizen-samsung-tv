// ---- artist and album page: Wikidata and Wikipedia, only when asked ----
var fiche = null,
  ficheY = 0,
  ficheMax = 0,
  ficheCache = {};
function openFiche() {
  if (!track.artist || radio) {
    osd("Pas de fiche pour cette source");
    return;
  }
  var key = track.artist + "|" + track.album;
  fiche =
    ficheCache[key] ||
    (ficheCache[key] = {
      key: key,
      artist: track.artist,
      album: track.album,
      pic: track.pic,
      about: "",
      facts: "",
      albumFacts: "",
      page: "",
      busy: true
    });
  ficheY = 0;
  go("fiche");
  if (!fiche.asked) {
    fiche.asked = true;
    askFiche(fiche);
  }
  if (!fiche.creditsAsked) {
    fiche.creditsAsked = true;
    askCredits(fiche);
  }
}
var LANG0 = "fr"; // the fiche prefers the app's language, then French, then English
function drawFiche() {
  if (!fiche) {
    return;
  }
  var box = $("ficheBody");
  if (/^https?:/.test(fiche.pic) && $("fichePic").getAttribute("src") !== fiche.pic) {
    $("fichePic").src = fiche.pic;
  }
  box.textContent = "";
  box.appendChild(make("h2", "", fiche.artist));
  if (fiche.facts) {
    box.appendChild(make("p", "facts", fiche.facts));
  }
  box.appendChild(
    make(
      "p",
      "",
      fiche.about ||
        (fiche.busy
          ? "Recherche..."
          : fiche.failed
            ? "Wikidata ne répond pas. Réessaie dans une minute."
            : "Aucun texte trouvé pour cet artiste.")
    )
  );
  if (fiche.album) {
    box.appendChild(make("h2", "", fiche.album));
    box.appendChild(
      make("p", "facts", fiche.albumFacts || (fiche.albumAbout ? "" : fiche.busy ? "Recherche..." : "Rien de plus trouvé sur cet album."))
    );
  }
  if (fiche.albumAbout) {
    box.appendChild(make("p", "", fiche.albumAbout));
  }
  if (fiche.credits && fiche.credits.length) {
    box.appendChild(make("h2", "", tr("Crédits")));
    fiche.credits.forEach(function (l) {
      box.appendChild(make("p", "facts", l));
    });
  }
  if (fiche.page) {
    box.appendChild(make("p", "facts", tr("Sources : " + fiche.page + (fiche.about ? ", CC BY-SA" : ""))));
  }
  ficheMax = Math.max(0, box.offsetHeight - $("ficheText").clientHeight);
  ficheScroll();
}
// scrolling only slides the text, already laid out, on its own layer: nothing is rebuilt or measured again
function ficheScroll() {
  ficheY = Math.max(0, Math.min(ficheY, ficheMax));
  $("ficheBody").style.transform = "translate3d(0," + -ficheY + "px,0)";
}
// the album's credits from MusicBrainz: label, year, production, recording, mixing, mastering, musicians
function askCredits(f) {
  if (!f.album || !f.artist) {
    return;
  }
  var MB = "https://musicbrainz.org/ws/2/";
  var album = f.album.replace(/"/g, "").replace(/\s*[-([]\s*(single|ep|remaster(ed)?[^)\]]*|deluxe[^)\]]*)[)\]]?\s*$/i, "");
  var q = 'release:"' + album + '" AND artist:"' + f.artist.replace(/"/g, "") + '"';
  load(
    MB + "release/?fmt=json&limit=5&query=" + encodeURIComponent(q),
    function (r) {
      var rel = ((r && r.releases) || []).filter(function (x) {
        return x.score >= 90;
      })[0];
      if (!rel) {
        return;
      }
      // MusicBrainz asks for one request a second
      setTimeout(function () {
        load(
          MB + "release/" + rel.id + "?fmt=json&inc=labels+artist-rels+recordings+recording-level-rels",
          function (d) {
            if (!d) {
              return;
            }
            var roles = {};
            var add = function (x) {
              var key = x.type,
                who = x.artist && x.artist.name;
              if (!who) {
                return;
              }
              if (key === "instrument" || key === "vocal") {
                var what = (x.attributes || []).join(", ") || (key === "vocal" ? tr("voix") : "");
                key = "musicians";
                who += what ? " (" + what + ")" : "";
              }
              roles[key] = roles[key] || [];
              if (roles[key].indexOf(who) < 0) {
                roles[key].push(who);
              }
            };
            (d.relations || []).forEach(add);
            (d.media || []).forEach(function (m) {
              (m.tracks || []).forEach(function (t) {
                ((t.recording || {}).relations || []).forEach(add);
              });
            });
            var lines = [],
              labels = (d["label-info"] || [])
                .map(function (li) {
                  return li.label && li.label.name;
                })
                .filter(Boolean);
            var head = [
              labels
                .filter(function (v, i) {
                  return labels.indexOf(v) === i;
                })
                .join(", "),
              String(d.date || "").slice(0, 4),
              d.country
            ]
              .filter(Boolean)
              .join(" · ");
            if (head) {
              lines.push(head);
            }
            [
              ["producer", "Production"],
              ["recording", "Prise de son"],
              ["engineer", "Ingénieur du son"],
              ["mix", "Mixage"],
              ["mastering", "Mastering"],
              ["musicians", "Musiciens"]
            ].forEach(function (n) {
              if (roles[n[0]]) {
                lines.push(tr(n[1]) + " : " + roles[n[0]].slice(0, 12).join(", "));
              }
            });
            if (lines.length) {
              lines.push(tr("Source : MusicBrainz"));
            }
            f.credits = lines;
            if (zone === "fiche" && fiche === f) {
              drawFiche();
            }
          },
          15000
        );
      }, 1100);
    },
    15000
  );
}
function askFiche(f) {
  var WD = "https://www.wikidata.org/w/api.php?format=json&origin=*&";
  f.failed = false;
  f.busy = true;
  var show = function () {
    if (zone === "fiche" && fiche === f) {
      drawFiche();
    }
  };
  var end = function () {
    f.busy = false;
    show();
  };
  var fail = function () {
    f.asked = false;
    f.failed = true;
    end();
  };
  var ids = function (e, p) {
    return ((e.claims && e.claims[p]) || [])
      .map(function (c) {
        var v = c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value;
        return v && v.id;
      })
      .filter(Boolean);
  };
  var year = function (e, p) {
    var y = ((e.claims && e.claims[p]) || [])
      .map(function (c) {
        var v = c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value;
        return v && v.time ? Number(v.time.slice(1, 5)) : 0;
      })
      .filter(Boolean);
    return y.length ? Math.min.apply(null, y) : "";
  };
  var label = function (e) {
    var l = (e && e.labels) || {};
    return l[LANG0] ? l[LANG0].value : l.en ? l.en.value : l.fr ? l.fr.value : l.mul ? l.mul.value : "";
  };
  var called = function (e, name) {
    var all = [];
    Object.keys(e.labels || {}).forEach(function (k) {
      all.push(e.labels[k].value);
    });
    Object.keys(e.aliases || {}).forEach(function (k) {
      e.aliases[k].forEach(function (a) {
        all.push(a.value);
      });
    });
    return all.some(function (v) {
      return norm(v) === norm(name);
    });
  };
  // known by a music catalogue (MusicBrainz, Spotify, Discogs, Deezer): an artist, not a namesake
  var isArtist = function (e) {
    return ["P434", "P1902", "P1953", "P2722"].some(function (p) {
      return e.claims && e.claims[p];
    });
  };
  function entities(list, props, done) {
    if (!list.length) {
      done([]);
      return;
    }
    load(
      WD +
        "action=wbgetentities&languages=" +
        LANG0 +
        "%7Cfr%7Cen%7Cmul&sitefilter=" +
        LANG0 +
        "wiki%7Cfrwiki%7Cenwiki&props=" +
        props +
        "&ids=" +
        list.slice(0, 50).join("%7C"),
      function (r) {
        done(
          r && r.entities
            ? list
                .map(function (id) {
                  return r.entities[id];
                })
                .filter(Boolean)
            : null
        );
      }
    );
  }
  function find(name, done) {
    load(WD + "action=wbsearchentities&type=item&limit=20&language=fr&uselang=fr&search=" + encodeURIComponent(name), function (a) {
      load(WD + "action=wbsearchentities&type=item&limit=20&language=en&uselang=en&search=" + encodeURIComponent(name), function (b) {
        if (!a && !b) {
          done(null);
          return;
        }
        var got = [];
        [a, b].forEach(function (r) {
          ((r && r.search) || []).forEach(function (x) {
            if (got.indexOf(x.id) < 0) {
              got.push(x.id);
            }
          });
        });
        entities(got, "labels%7Caliases%7Cclaims%7Csitelinks", done);
      });
    });
  }
  function wiki(e, done) {
    var l = e.sitelinks || {},
      lang = l[LANG0 + "wiki"] ? LANG0 : l.frwiki ? "fr" : l.enwiki ? "en" : "";
    if (!lang) {
      done("", "");
      return;
    }
    load(
      "https://" +
        lang +
        ".wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&format=json&origin=*&titles=" +
        encodeURIComponent(l[lang + "wiki"].title),
      function (p) {
        var pages = (p && p.query && p.query.pages) || {},
          first = Object.keys(pages)[0];
        done(first && pages[first].extract ? pages[first].extract.trim().replace(/\n+/g, "\n\n").slice(0, 4000) : "", lang);
      }
    );
  }
  find(f.artist, function (found) {
    if (!found) {
      fail();
      return;
    }
    var artists = found.filter(function (e) {
      return isArtist(e) && called(e, f.artist);
    });
    if (!artists.length) {
      end();
      return;
    }
    if (!f.album) {
      choose(null);
      return;
    }
    var title = f.album.replace(/\s*[([].*$/, "").trim() || f.album;
    find(title, function (list) {
      var known = artists.map(function (a) {
        return a.id;
      });
      choose(
        (list || []).filter(function (e) {
          return (
            called(e, title) &&
            (e.claims.P436 || e.claims.P2205 || e.claims.P1954) &&
            ids(e, "P175").some(function (id) {
              return known.indexOf(id) >= 0;
            })
          );
        })[0] || null
      );
    });
    function choose(album) {
      var by = album ? ids(album, "P175") : [];
      var mine = artists.filter(function (a) {
        return by.indexOf(a.id) >= 0;
      });
      // several artists with this name and no album to tell them apart: nothing rather than the wrong one
      var a = mine[0] || (artists.length === 1 ? artists[0] : null);
      if (!a) {
        end();
        return;
      }
      var g1 = ids(a, "P136").slice(0, 4),
        place = ids(a, "P495").concat(ids(a, "P27")).slice(0, 1),
        g2 = album ? ids(album, "P136").slice(0, 4) : [];
      var want = g1.concat(place, g2).filter(function (v, n, all) {
        return all.indexOf(v) === n;
      });
      entities(want, "labels", function (names) {
        var word = function (id) {
          return label(
            (names || []).filter(function (e) {
              return e.id === id;
            })[0]
          );
        };
        var born = year(a, "P569"),
          formed = year(a, "P571") || year(a, "P2031"),
          dead = year(a, "P570"),
          over = year(a, "P576");
        f.facts = [
          place.map(word)[0],
          born ? tr("Naissance : " + born) : formed ? tr("Débuts : " + formed) : "",
          dead ? tr("Décès : " + dead) : over ? tr("Fin : " + over) : "",
          g1.map(word).filter(Boolean).join(", ")
        ]
          .filter(Boolean)
          .join(" · ");
        if (album) {
          f.albumFacts = [year(album, "P577") ? "Parution : " + year(album, "P577") : "", g2.map(word).filter(Boolean).join(", ")]
            .filter(Boolean)
            .join(" · ");
        }
        f.page = "Wikidata";
        show();
        wiki(a, function (words, lang) {
          f.about = words;
          if (words) {
            f.page = "Wikidata, Wikipédia (" + lang + ")";
          }
          show();
          if (!album) {
            end();
            return;
          }
          wiki(album, function (w) {
            f.albumAbout = w;
            end();
          });
        });
      });
    }
  });
}
