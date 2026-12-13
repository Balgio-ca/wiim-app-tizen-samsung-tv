// TEMPORARY, debug only: shows the FIELD NAMES the WiiM returns for a service
// (GetUserInfo), never their values, so the search feature can be built without
// any account key passing through a developer's screen. Remove before release.

function keyShape(v) {
  // a value's kind and, for a string, only its length: never its content
  if (v === null) {
    return "null";
  }
  if (Array.isArray(v)) {
    return "liste[" + v.length + "]";
  }
  if (typeof v === "object") {
    return "objet{" + Object.keys(v).join(",") + "}";
  }
  if (typeof v === "string") {
    return "texte(" + v.length + ")";
  }
  return typeof v;
}

function describeKeys(obj) {
  return Object.keys(obj)
    .map(function (k) {
      return k + ":" + keyShape(obj[k]);
    })
    .join("  ");
}

function probeOneService(source, extra, done) {
  var args = { AccountSource: source };
  Object.keys(extra || {}).forEach(function (k) {
    args[k] = extra[k];
  });
  soap("GetUserInfo", args, function (doc) {
    if (!doc) {
      done(source + " : pas de reponse");
      return;
    }
    var result = tag(doc, "Result");
    var out;
    if (result) {
      try {
        var obj = JSON.parse(result);
        out = describeKeys(obj);
        // nested objects: show their keys too, on their own line (names only, no value)
        Object.keys(obj).forEach(function (k) {
          if (obj[k] && typeof obj[k] === "object" && !Array.isArray(obj[k])) {
            var keys = Object.keys(obj[k]);
            // the fields we need (id, country) first, so they are not cut off the edge
            var hot = keys.filter(function (x) {
              return /id|country/i.test(x);
            });
            out +=
              "\n  ." +
              k +
              " : " +
              hot
                .concat(
                  keys.filter(function (x) {
                    return hot.indexOf(x) === -1;
                  })
                )
                .join(",");
          }
        });
      } catch (e) {
        out = "Result texte(" + result.length + "), pas du JSON";
      }
    } else {
      // no Result tag: list the child tag names of the response body instead
      var names = [];
      [].forEach.call(doc.getElementsByTagName("*"), function (n) {
        if (n.children.length === 0 && names.indexOf(n.tagName) === -1 && !/^(s:|u:)/.test(n.tagName)) {
          names.push(n.tagName);
        }
      });
      out = "champs : " + names.join(",");
    }
    done(source + " -> " + out);
  });
}

// runs the probe for each service in turn and shows each line long enough to read
function probeServiceKeys() {
  var services = [
    ["Qobuz", {}],
    ["Tidal", { Version: "2" }],
    ["Prime", {}],
    ["newTuneIn", {}]
  ];
  var i = 0;
  (function step() {
    if (i >= services.length) {
      osd("Cles des services : termine", undefined, 4000);
      return;
    }
    var s = services[i++];
    probeOneService(s[0], s[1], function (line) {
      osd(line, undefined, 12000);
      setTimeout(step, 12500);
    });
  })();
}
