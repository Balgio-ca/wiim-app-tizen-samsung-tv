# Contributing

Thanks for helping. Bugs go in the [issues](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/issues), ideas and votes in [Ideas](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/discussions/categories/ideas); questions to wiimapp@balgio.ca.

## The layout

| Folder | What it is |
| --- | --- |
| `app/` | The TV app (Tizen web app). `src/NN-name.js` holds the code, one file per feature; `lib.js` the pure helpers; `i18n.js` the translations; `notes.json` the release notes. |
| `tools/` | `build.mjs` (build and packages), `lint.mjs`, `release-notes.mjs`. |
| `server/` | The server the app talks to: plain Python, built into one Docker image by `server/Dockerfile` (`core/`, `history/`, `visual/`). `docker-compose.yml` and `setup.sh` are the old four-container setup, kept for those who still run it. |
| `install/` | The Compose files users copy (`docker-compose.yml`, `docker-compose.desktop.yml`). |
| `site/` | The website, with the live demo (`emu.js` emulates the server and three WiiM players). `node tools/build-site.mjs` builds it into `build/site`. |
| `docs/` | The guides, in English and in `docs/fr` in French. Change both. |
| `updates/` | The Cloudflare Worker that tells TVs about a new version. |
| `tests/` | `unit/` (Node), `e2e/` (Playwright), `server/` (Python). |

## Working on the app

Node 20 or newer.

```bash
npm install
npm run build        # build/app, plus dist/ with the .wgt and the update bundle
npm run lint
npm run format       # Prettier
npm test             # unit tests
npm run test:e2e     # screen tests (first run: npx playwright install chromium)
python3 -m unittest discover -s tests/server
node tools/build-site.mjs   # the website, after npm run build
```

Open `build/app/index.html?dry=1` in Chrome at 1920 x 1080 to try the app without a WiiM: `window.__test` drives it from the console.

## Rules of the code

- The TV runs old browsers: the app is ES5 (`var`, no arrow functions, no modules). ESLint enforces it.
- The files in `app/src` are parts of one closure, joined in name order. They share variables; there is no `import`.
- An in-app update replaces `index.html`, `app.js` and `i18n.js` only. Adding a file to the package needs an Apps2Samsung install: avoid it, or say so in the notes.
- Every text shown goes through `tr("French text")` and gets its English in `app/i18n.js`. A test fails when one is missing.
- No flashing effects, no song lyrics in the repo.

## Pull requests

Keep one change per pull request, with a test when it fixes a bug. CI runs lint, format, all tests and the build. Releases are described in [docs/releasing.md](docs/releasing.md).
