# WiiM app for Tizen – Samsung TV port

**WiiM TV** is an unofficial app for Samsung Smart TVs (Tizen) that turns the TV into a now playing screen and a remote for your WiiM streamer: cover art, track details and audio quality, playback control, library, VU meter, spectrum analyzer, vinyl visualizer and a fireplace mode. It runs with a small self-hosted server in Docker.

[Version française](README.fr.md)

![Now playing](docs/images/now-playing.jpg)

## Features

- **Now playing:** large cover art, title, artist, album, source, bit depth, sample rate and bitrate, with a Hi-Res mark.
- **Remote control:** play, pause, next, previous, shuffle, repeat, seek, volume, with the TV remote.
- **Library and queue:** browse the WiiM presets and playlists, open the album or playlist being played.
- **Visualizer:** VU meters, spectrum analyzer and vinyl, fed by your phone's microphone.
- **Fireplace mode:** a calm fire video with crackle, for evenings.
- **Synced lyrics, artist and album notes** when available.
- **Easy start:** the app finds the server on your network, with a short tutorial and a connection test.
- **Updates from the app**, with a way back to the previous version.
- **11 languages**, with English and French complete.

![Controls](docs/images/controls.jpg)

## What you need

- A WiiM streamer.
- A Samsung TV running Tizen 6.0 or later (most models from 2021 on), with Developer Mode on.
- A device of your network that stays on and runs Docker: a NAS, a Raspberry Pi or any computer.

## Install

1. **The server:** [Server setup with Docker](docs/docker.md). It takes about ten minutes.
2. **The TV app:** [Install the TV app](docs/install-tv.md), with the free tool Apps2Samsung.
3. Open **WiiM TV** on the TV. It finds the server by itself.

![First start](docs/images/first-start.jpg)

## Privacy

The app and the server talk only inside your home network, except for three things:

- album and artist notes, lyrics and credits come from public databases (Wikipedia, Wikidata, MusicBrainz, LRCLIB);
- once a day, the app checks for updates;
- with the same check, it sends an anonymous count: a random id, the app version and the language. No address, no name, nothing you play. Turn it off in **Settings > System > Anonymous statistics**.

## Help

See the troubleshooting sections of the [server guide](docs/docker.md#12-troubleshooting), or open an issue on GitHub.

## Credits and license

The code is under the [MIT License](LICENSE). See [CREDITS.md](CREDITS.md) for the projects and media this app relies on.

WiiM is a trademark of Linkplay Technology. Samsung and Tizen are trademarks of Samsung Electronics. This project is not affiliated with, endorsed by or sponsored by either company.
