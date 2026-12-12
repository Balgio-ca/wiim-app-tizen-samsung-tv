# Changelog

What changed in each version of WiiM TV. The notes shown in the app come from `app/notes.json`.

## 1.61.0

- A new WiiM TV server: one Docker image, `ghcr.io/balgio-ca/wiim-tv`, replaces the four containers, and its page says in plain words what works. It downloads the fireplace video by itself at its first start.
- Beta, with the new server: each TV can show its own WiiM and keep its own default WiiM, in Settings > Rooms.
- The subwoofer and the EQ can be set for each WiiM, without changing the one shown.
- The app tells you about a WiiM it has never seen on your network.
- On first start, the app connects by itself when it finds a single server.
- The visualizer's QR code opens the phone page over https: before, the phone could not open it.
- After two weeks, a card offers once to support the app on Ko-fi.
- The website has a live demo of the real app, with its server and three WiiM players emulated in the page, and a guided install.

## 1.60.0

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
