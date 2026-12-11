# Publishing a version

1. Raise `VERSION` in `app/app.js`, `var B` in `app/index.html` (the loader) and `version` in `app/config.xml`. Add the release notes to `NOTES` in `app/app.js`.
2. Build the TV package: `cd app && zip -qX ../WiiM-TV-<version>.wgt config.xml index.html app.js i18n.js qrcode.js socket.io.min.js icon.png`
3. Build the in-app update package: `python3 tools/make-bundle.py app dist --fr "..." --en "..."`. It writes `app-bundle.json` and `app-bundle.sha256`.
4. Create a GitHub release tagged `v<version>` with these files: the `.wgt`, `app-bundle.json`, `app-bundle.sha256` and `fire.mp4`.

The update service (`updates/`, a Cloudflare Worker) reads the latest release. TVs see it within a day, or at once with **Check for updates**.

An in-app update replaces the page and its code only. A version that adds a file to the TV package must be installed with Apps2Samsung: say so in its notes.
