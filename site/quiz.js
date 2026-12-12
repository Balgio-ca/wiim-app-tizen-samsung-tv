// The install quiz: a few answers, then a step by step guide for that setup. Everything stays in the page.
(function () {
  "use strict";
  var RAW = "https://raw.githubusercontent.com/Balgio-ca/wiim-app-tizen-samsung-tv/main/install/";
  var TZ = (Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC").replace(/[^\w/+-]/g, "");
  var C = window.COMPOSE || { host: "", desktop: "" };
  var quiz = document.getElementById("quiz"),
    guide = document.getElementById("guide");
  var answers = {},
    wiimIp = "";

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function validIp(s) {
    return (
      /^(\d{1,3}\.){3}\d{1,3}$/.test(s) &&
      s.split(".").every(function (n) {
        return Number(n) <= 255;
      })
    );
  }
  // the compose files of the repository, with this visitor's time zone (and WiiM address on Docker Desktop)
  function compose(desktop) {
    var text = (desktop ? C.desktop : C.host).replace(/TZ: [^\s#]+/, "TZ: " + TZ);
    if (desktop) {
      text = text.replace(/WIIM_HOST: ""/, 'WIIM_HOST: "' + (validIp(wiimIp) ? wiimIp : "") + '"');
    }
    return text;
  }
  function runCmd() {
    return (
      "docker run -d --name wiim-tv --network host --restart unless-stopped \\\n" +
      "  -e TZ=" +
      TZ +
      " -v wiim-tv-data:/data \\\n" +
      "  --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges:true \\\n" +
      "  ghcr.io/balgio-ca/wiim-tv:latest"
    );
  }
  function pre(text, id) {
    return "<pre" + (id ? ' id="' + id + '"' : "") + ">" + esc(text) + "</pre>";
  }

  // ---- the questions ----
  var SERVERS = [
    { id: "synology", title: "Synology NAS", sub: "DSM 7.2 or later" },
    { id: "ugreen", title: "UGREEN NAS", sub: "UGOS Pro" },
    { id: "nas", title: "Another NAS", sub: "QNAP, TrueNAS, Unraid, Asustor..." },
    { id: "linux", title: "Raspberry Pi or Linux", sub: "Raspberry Pi 3, 4 or 5 (64-bit), a mini PC, a server" },
    { id: "mac", title: "A Mac", sub: "That stays on" },
    { id: "windows", title: "A Windows PC", sub: "That stays on" },
    { id: "unsure", title: "I'm not sure", sub: "Help me choose" }
  ];
  var DEVICES = [
    { id: "windows", title: "A Windows PC" },
    { id: "mac", title: "A Mac" },
    { id: "linux", title: "A Linux computer" },
    { id: "android", title: "An Android phone or tablet" },
    { id: "iphone", title: "An iPhone or iPad", sub: "Possible, but a computer is simpler" }
  ];
  var DOCKER_NAME = {
    synology: "Container Manager",
    ugreen: "the Docker app",
    nas: "Docker (Container Station, Apps or a Compose tool)",
    linux: "Docker",
    mac: "Docker Desktop",
    windows: "Docker Desktop"
  };

  var steps = [
    {
      key: "server",
      title: "What will run the server?",
      help: "It needs to stay on, on the same network as your TV and your WiiM. It uses very little: about 64 MB of memory.",
      choices: function () {
        return SERVERS;
      }
    },
    {
      key: "docker",
      title: function () {
        return "Is " + DOCKER_NAME[answers.server] + " already installed on it?";
      },
      help: "If you don't know, choose No: the guide shows how to check.",
      choices: function () {
        return [
          { id: "yes", title: "Yes" },
          { id: "no", title: "No, or I don't know" }
        ];
      }
    },
    {
      key: "tvfrom",
      title: "What will you use to put the app on the TV?",
      help: "You install it once, with the free tool Apps2Samsung. It must be on the same network as the TV.",
      choices: function () {
        return DEVICES;
      }
    }
  ];
  var at = 0,
    unsure = false;

  function drawQuestion() {
    var s = steps[at],
      title = typeof s.title === "function" ? s.title() : s.title,
      html = '<div class="q-step">Question ' + (at + 1) + " of " + steps.length + "</div>";
    html += '<div class="q-title">' + esc(title) + '</div><p class="q-help">' + esc(s.help) + "</p>";
    if (unsure && s.key === "server") {
      html +=
        '<p class="tip">The best choice is something that is already always on. A NAS is perfect. Without one, a Raspberry Pi (about 60 dollars) is the quietest option, and a Mac or a PC also works if it never goes to sleep.</p>';
    }
    html += '<div class="choices">';
    s.choices().forEach(function (c) {
      if (unsure && c.id === "unsure") {
        return;
      }
      html +=
        '<button class="choice" data-id="' + c.id + '">' + esc(c.title) + (c.sub ? "<small>" + esc(c.sub) + "</small>" : "") + "</button>";
    });
    html += "</div>";
    if (at > 0) {
      html += '<button class="q-back">&larr; Back</button>';
    }
    quiz.innerHTML = html;
    quiz.hidden = false;
    guide.hidden = true;
    quiz.querySelectorAll(".choice").forEach(function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-id");
        if (s.key === "server" && id === "unsure") {
          unsure = true;
          drawQuestion();
          return;
        }
        answers[s.key] = id;
        at++;
        if (at < steps.length) {
          drawQuestion();
        } else {
          drawGuide();
        }
      });
    });
    var back = quiz.querySelector(".q-back");
    if (back) {
      back.addEventListener("click", function () {
        at--;
        drawQuestion();
      });
    }
  }

  // ---- the guide ----
  var n = 0;
  function step(title, body) {
    n++;
    return '<div class="step"><span class="num">' + n + "</span><div><h4>" + title + "</h4>" + body + "</div></div>";
  }
  function serverSteps() {
    var s = answers.server,
      needDocker = answers.docker !== "yes",
      out = "";
    if (s === "synology") {
      if (needDocker) {
        out += step(
          "Install Container Manager",
          '<ol><li>Open <b>Package Center</b> on your Synology.</li><li>Search for <b>Container Manager</b>, then choose <b>Install</b>.</li></ol><p class="tip">Already there? Skip this step. Container Manager needs DSM 7.2 or later.</p>'
        );
      }
      out += step(
        "Make a folder for the server",
        "<ol><li>Open <b>File Station</b>.</li><li>Open the <b>docker</b> shared folder (Container Manager made it).</li><li>Create a folder named <b>wiim-tv</b>.</li></ol>"
      );
      out += step(
        "Create the project",
        "<ol><li>Open <b>Container Manager</b>, then <b>Project</b>, then <b>Create</b>.</li><li>Project name: <b>wiim-tv</b>. Path: the <b>docker/wiim-tv</b> folder.</li><li>Source: <b>Create docker-compose.yml</b>, then paste this:</li></ol>" +
          pre(compose(false)) +
          '<ol start="4"><li>Choose <b>Next</b>, skip the web portal, then <b>Done</b>.</li></ol><p>It downloads about 75 MB, then starts by itself. It also starts by itself after a restart of the NAS.</p>'
      );
    } else if (s === "ugreen") {
      if (needDocker) {
        out += step(
          "Install Docker",
          '<ol><li>Open the <b>App Center</b> on your UGREEN NAS.</li><li>Find <b>Docker</b>, then choose <b>Install</b>.</li></ol><p class="tip">Already there? Skip this step.</p>'
        );
      }
      out += step(
        "Create the project",
        "<ol><li>Open <b>Docker</b>, then <b>Project</b>, then <b>Create</b>.</li><li>Name: <b>wiim-tv</b>. Pick a folder to keep it in, for example a new <b>wiim-tv</b> folder.</li><li>Paste this in the Compose box:</li></ol>" +
          pre(compose(false)) +
          '<ol start="4"><li>Choose <b>Deploy</b>. It downloads about 75 MB, then starts by itself.</li></ol><p class="tip">Button names can differ a little between UGOS versions.</p>'
      );
    } else if (s === "nas") {
      out += step(
        "Create a Compose project",
        "<p>Every NAS has a place to paste a Docker Compose file. Find yours:</p><ul>" +
          "<li><b>QNAP</b>: Container Station, Applications, Create.</li>" +
          "<li><b>TrueNAS SCALE</b> (24.10 or later): Apps, Discover Apps, the menu, Install via YAML.</li>" +
          "<li><b>Unraid</b>: install the Compose Manager plugin, then Add New Stack.</li>" +
          "<li><b>Portainer</b>, on any NAS: Stacks, Add stack, Web editor.</li></ul><p>Name it <b>wiim-tv</b> and paste this:</p>" +
          pre(compose(false)) +
          "<p>Then deploy or start it. It downloads about 75 MB, then starts by itself.</p>"
      );
    } else if (s === "linux") {
      if (needDocker) {
        out += step(
          "Install Docker",
          "<p>Open a terminal on the Pi or the computer and run:</p>" +
            pre("curl -fsSL https://get.docker.com | sudo sh") +
            '<p class="tip">On a Raspberry Pi, use the 64-bit Raspberry Pi OS. The 32-bit version is not supported.</p>'
        );
      }
      out += step(
        "Start the server",
        "<p>Copy this whole block into the terminal. It makes a <b>wiim-tv</b> folder, writes the settings with your time zone (" +
          esc(TZ) +
          "), then starts the server:</p>" +
          pre(
            "mkdir -p ~/wiim-tv && cd ~/wiim-tv\ncat > docker-compose.yml <<'EOF'\n" + compose(false) + "EOF\nsudo docker compose up -d"
          ) +
          "<p>It starts by itself after a restart.</p>"
      );
    } else {
      var mac = s === "mac";
      if (needDocker) {
        out += step(
          "Install Docker Desktop",
          '<ol><li>Download Docker Desktop from <a href="https://www.docker.com/products/docker-desktop/">docker.com</a> and open it.</li>' +
            (mac
              ? "<li>Drag it to Applications, open it, then accept the terms.</li>"
              : "<li>Follow the installer. If it asks to install WSL, accept and restart the PC.</li>") +
            "<li>In its Settings, turn on <b>Start Docker Desktop when you sign in</b>.</li></ol>"
        );
      }
      out += step(
        "Find your WiiM's IP address",
        "<p>In the <b>WiiM Home</b> app: choose your WiiM, the gear, then <b>Device info</b>. Type it here, it goes into your file:</p>" +
          '<div class="field"><input id="wiimIp" inputmode="decimal" placeholder="192.168.1.30" value="' +
          esc(wiimIp) +
          '" aria-label="WiiM IP address" /></div>' +
          '<p class="tip">On a Mac or a PC, Docker cannot find the WiiM by itself, so it needs this address.</p>'
      );
      out += step(
        "Save the server's file",
        "<ol><li>Make a folder named <b>wiim-tv</b>, for example in your Documents.</li><li>Download this file into it:</li></ol>" +
          '<p><button class="btn" id="dl">Download docker-compose.yml</button></p><details><summary>See what is in it</summary>' +
          pre(compose(true), "deskCompose") +
          "</details>"
      );
      out += step(
        "Start the server",
        mac
          ? "<ol><li>Open <b>Terminal</b> (in Applications, Utilities).</li><li>Type <code>cd</code> and a space, drag the <b>wiim-tv</b> folder into the window, then press Return.</li><li>Then run:</li></ol>" +
              pre("docker compose up -d")
          : "<ol><li>Open the <b>wiim-tv</b> folder, right-click in it, then choose <b>Open in Terminal</b>.</li><li>Then run:</li></ol>" +
              pre("docker compose up -d") +
              '<p class="tip">If Windows asks about the firewall, allow <b>private networks</b>.</p>'
      );
      out += step(
        "Keep the computer awake",
        mac
          ? "<p>System Settings, <b>Energy</b> (or Battery, Options): turn on <b>Prevent automatic sleeping when the display is off</b>.</p>"
          : "<p>Settings, System, <b>Power</b>: set sleep to <b>Never</b> when plugged in.</p>"
      );
    }
    var where =
      s === "synology"
        ? "the address you use to open your Synology (or Control Panel, Network, Network Interface)"
        : s === "ugreen" || s === "nas"
          ? "the address you use to open your NAS"
          : s === "linux"
            ? "the one <code>hostname -I</code> shows first"
            : s === "mac"
              ? "System Settings, Wi-Fi (or Network), Details"
              : "Settings, Network, Properties, IPv4 address";
    out += step(
      "Check that it works",
      "<p>On any computer or phone of your network, open <code>http://&lt;server address&gt;:8098</code>. The server address is " +
        where +
        ".</p>" +
        '<img src="img/status-page.png" alt="The server status page: WiiM found, waiting for the TV" loading="lazy" />' +
        "<p>The status page says in plain words what works. The TV dot turns green once the app is installed.</p>"
    );
    return out;
  }

  var A2S = {
    windows:
      "Run <code>winget install Apps2Samsung.Apps2Samsung</code>, or download the <code>-win-x64.zip</code> from the latest release.",
    mac: "Download the <code>-macos-arm64.dmg</code> (Apple silicon) or <code>-macos-x64.dmg</code> (Intel) from the latest release.",
    linux: "Download the <code>.deb</code>, <code>.rpm</code>, AppImage or <code>.tar.gz</code> from the latest release.",
    android: "Download the <code>-android.apk</code> from the latest release, or get it through Obtainium or F-Droid.",
    iphone: "It is not on the App Store: it goes through SideStore, which needs a computer once. If you have a computer, use it instead."
  };
  function tvSteps() {
    var out = "";
    out += step(
      "Get Apps2Samsung",
      "<p>" +
        A2S[answers.tvfrom] +
        ' Everything is on the <a href="https://github.com/Apps2Samsung/Apps2Samsung">Apps2Samsung page</a>.</p>'
    );
    out += step(
      "Turn on Developer Mode on the TV",
      "<ol><li>On the TV, open <b>Apps</b>.</li><li>Press Down to reach <b>See all apps</b> and select it.</li><li>Type <b>1 2 3 4 5</b> on the remote (or the on-screen number pad).</li><li>Turn <b>Developer mode</b> on.</li><li>In <b>Host PC IP</b>, enter the IP address of the device that runs Apps2Samsung.</li><li>Choose OK, then restart the TV: hold the power button until the Samsung logo shows.</li></ol>"
    );
    out += step(
      "Install WiiM TV",
      "<ol><li>Open Apps2Samsung and select your TV.</li><li>Open the catalog, search for <b>WiiM TV</b>, then choose <b>Install</b>.</li></ol>" +
        '<p class="tip">Prefer a file? Download <code>WiiM-TV-&lt;version&gt;.wgt</code> from the <a href="https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/releases/latest">latest release</a> and install it as a custom file.</p>'
    );
    out += step(
      "Open it",
      "<p>WiiM TV finds the server by itself, then a short tutorial shows the remote keys.</p>" +
        '<img src="img/first-start.jpg" alt="First start: the app looks for the server" loading="lazy" />' +
        "<p>If it does not find it, type the server address with the remote. After this, the app updates itself.</p>"
    );
    return out;
  }

  function drawGuide() {
    n = 0;
    var sv = SERVERS.filter(function (x) {
        return x.id === answers.server;
      })[0],
      dv = DEVICES.filter(function (x) {
        return x.id === answers.tvfrom;
      })[0];
    var html =
      '<div class="summary">Your guide for <span class="chip">' +
      esc(sv.title) +
      '</span><span class="chip">' +
      esc(dv.title) +
      '</span><button class="q-back" id="again">Change my answers</button></div>' +
      '<h3 class="part-title">Part 1. The server</h3>' +
      serverSteps() +
      '<h3 class="part-title">Part 2. The TV app</h3>' +
      tvSteps() +
      '<div class="done"><b>That\'s it. Enjoy!</b><p>Settings, Help on the TV has a connection test. For the visualizer, open Settings, Visualizer and scan the code with your phone. Stuck? See <a href="https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/blob/main/docs/troubleshooting.md">troubleshooting</a>.</p></div>';
    guide.innerHTML = html;
    quiz.hidden = true;
    guide.hidden = false;
    addCopy(guide);
    document.getElementById("again").addEventListener("click", function () {
      answers = {};
      at = 0;
      unsure = false;
      drawQuestion();
      document.getElementById("install").scrollIntoView();
    });
    var ip = document.getElementById("wiimIp");
    if (ip) {
      ip.addEventListener("input", function () {
        wiimIp = ip.value.trim();
        var p = document.getElementById("deskCompose");
        p.textContent = compose(true);
        addCopy(p.parentNode);
      });
    }
    var dl = document.getElementById("dl");
    if (dl) {
      dl.addEventListener("click", function () {
        var a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([compose(true)], { type: "text/yaml" }));
        a.download = "docker-compose.yml";
        a.click();
        setTimeout(function () {
          URL.revokeObjectURL(a.href);
        }, 2000);
      });
    }
    document.getElementById("install").scrollIntoView();
  }

  // a Copy button on every code block
  function addCopy(root) {
    root.querySelectorAll("pre").forEach(function (p) {
      if (p.querySelector(".copy")) {
        return;
      }
      var b = document.createElement("button");
      b.className = "copy";
      b.textContent = "Copy";
      b.addEventListener("click", function () {
        var text = p.firstChild && p.firstChild.nodeType === 3 ? p.firstChild.nodeValue : p.textContent.replace(/Copy(ied)?$/, "");
        navigator.clipboard.writeText(text).then(function () {
          b.textContent = "Copied";
          setTimeout(function () {
            b.textContent = "Copy";
          }, 1500);
        });
      });
      p.appendChild(b);
    });
  }

  // the Advanced section shows the same files
  document.getElementById("composeHost").textContent = compose(false);
  document.getElementById("composeDesktop").textContent = compose(true);
  document.getElementById("runCmd").textContent = runCmd();
  addCopy(document.getElementById("advanced"));
  drawQuestion();
  window.WTV_RAW = RAW;
})();
