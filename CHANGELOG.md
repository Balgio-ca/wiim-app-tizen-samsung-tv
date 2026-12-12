# Changelog

What changed in each version of WiiM TV. The notes shown in the app come from `app/notes.json`.

## Unreleased

- The app says "server" instead of "NAS": the server can run on any computer.
- Typing the server's address refuses a part above 255.
- Requests sent to the WiiM escape double quotes again (a duplicate function hid the right one).
- For contributors: one version number in `package.json`, `npm run build`, ESLint and Prettier, unit, screen and server tests, CI on every push, releases from a tag. The code lives in `app/src`, one file per feature, joined by the build into the same single `app.js`.
- The server's services report their health to Docker.

## 1.59.3

- On first start, when the app finds no server, a QR code opens the install guide on your phone.
- The queue button's tooltip is now translated.

## 1.59.2

- A new Credits page in Settings, with wiimapp@balgio.ca for your questions and ideas.
- The first start and the help are simpler to read.

## 1.59.1

- Updates from the app, with a way back to the previous version.
- Anonymous statistics, which you can turn off in Settings > System.
- Back on the playing screen opens the album or playlist being played. Three Back presses in a row leave the app.

## 1.59.0 and before

See the [releases](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/releases).
