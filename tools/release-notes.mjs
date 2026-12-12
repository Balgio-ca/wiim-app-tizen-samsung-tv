#!/usr/bin/env node
// Prints the GitHub release text for a version, from its English notes in app/notes.json.
// Usage: node tools/release-notes.mjs [version]   (default: the version in package.json)
import { readNotes, readVersion } from "./build.mjs";

const version = process.argv[2] || readVersion();
const notes = readNotes()[version];
if (!notes || !notes.en) {
  console.error("app/notes.json has no English notes for " + version);
  process.exit(1);
}
const REPO = "https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv";
process.stdout.write(`## What's new

${notes.en
  .split("\n")
  .map((l) => "- " + l)
  .join("\n")}

## Install or update

- **Already have WiiM TV?** The app offers this version by itself within a day, or now in Settings > System > Updates.
- **New install:** [Server setup with Docker](${REPO}/blob/main/docs/docker.md), then [TV app](${REPO}/blob/main/docs/install-tv.md). Something does not work? See [Troubleshooting](${REPO}/blob/main/docs/troubleshooting.md).

Found a bug or have an idea? [Open an issue](${REPO}/issues/new/choose) or write to wiimapp@balgio.ca.
`);
