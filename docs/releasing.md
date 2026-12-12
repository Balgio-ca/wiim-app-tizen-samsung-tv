# Publishing a version

1. Raise `version` in `package.json`. The build writes it into `config.xml`, the loader in `index.html` and the app.
2. Add the release notes to `app/notes.json`, newest first, in French and English, one change per line.
3. Check: `npm run lint`, `npm test`, `npm run test:e2e`, and `npm run build:release`. The last one writes `dist/WiiM-TV-<version>.wgt`, `dist/app-bundle.json` and `dist/app-bundle.sha256`, and refuses a version without notes.
4. Install the `.wgt` on a TV and try it before publishing.
5. Merge to `main`, then push the tag: `git tag v<version> && git push origin v<version>`. The Release workflow builds again, checks that the tag matches `package.json`, and creates the GitHub release with the `.wgt`, the bundle, its `.sha256` and `fire.mp4` (taken from the previous release). It also builds the server image for amd64 and arm64 and pushes it to `ghcr.io/balgio-ca/wiim-tv` with the tags `v<version>` and `latest`.
6. The first time only: on GitHub, open the `wiim-tv` package, then **Package settings > Change visibility > Public**. Until then, nobody can pull the image the guides point to.

The update service (`updates/`, a Cloudflare Worker) reads the latest release within the hour. TVs see it within a day, or at once with **Check for updates**.

An in-app update replaces the page and its code only. A version that adds a file to the TV package must be installed with Apps2Samsung: say so in its notes.
