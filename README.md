# WiiM app for Tizen – Samsung TV port

**WiiM TV** turns a Samsung Smart TV (Tizen) into a now playing screen and a full remote for your WiiM streamer, with a realistic vinyl turntable, VU meters, a spectrum analyzer and a fireplace mode. It runs with a small server you host yourself with Docker.

**[Try the live demo and the guided install](https://balgio-ca.github.io/wiim-app-tizen-samsung-tv/)** · [Version française](README.fr.md) · [Install](#install) · [Troubleshooting](docs/troubleshooting.md) · [Vote for ideas](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/discussions/categories/ideas) · [Report a bug](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/issues/new/choose) · Questions: **wiimapp@balgio.ca**

![Now playing](docs/images/now-playing.jpg)

## Contents

- [Now playing](#now-playing)
- [The vinyl turntable](#the-vinyl-turntable)
- [VU meters, analyzer and more](#vu-meters-analyzer-and-more)
- [Fireplace mode](#fireplace-mode)
- [Library, queue and artist notes](#library-queue-and-artist-notes)
- [Remote control](#remote-control)
- [Settings](#settings)
- [Setup, help and updates](#setup-help-and-updates)
- [What you need](#what-you-need) · [Install](#install) · [Help us make it better](#help-us-make-the-best-wiim-app-for-tvs) · [Privacy](#privacy)

## Now playing

- Large cover art on a soft blurred background in the colors of the album.
- Title, artist, album and source: Qobuz, TIDAL, Spotify, radio, AirPlay, HDMI and the other inputs.
- Audio quality: bit depth, sample rate and bitrate, with the Hi-Res Audio mark for 24-bit or above 48 kHz.
- Progress bar with elapsed and remaining time, and the name of the room.
- **Up next:** the next three tracks of the queue under the current one.
- **Synced lyrics** that follow the song line by line, with an offset setting.
- **Ambient mode:** after a while without the remote, the cover fills the screen, or the visualizer of your choice opens.
- **Night dimming:** in the evening the whole screen dims by half until 7 am.
- Smooth crossfades between songs, covers and colors. No flashing, ever: it is made to stay on screen all evening.

## The vinyl turntable

![The turntable starting up](docs/images/vinyl.gif)

A turntable seen from above, drawn and animated like the real thing. It needs no phone: it follows the WiiM.

- **It starts like a real deck.** When the music plays, the power knob turns and its lamp lights, then the platter comes up to speed. When the music stops, the platter coasts down instead of stopping dead.
- **True speeds.** The platter turns at exactly 33⅓ rpm for an album and 45 rpm for a single. In automatic mode the app reads the album name ("- Single", "(Single)") to know which one it is, or you choose the speed yourself.
- **A 45 is a 45.** For a single, the record shrinks to a 7-inch disc, a metal adapter with three spokes settles into the large centre hole, and the speed knob turns to 45.
- **The arm follows the song.** At rest it waits on its post. When the music starts it swings over lifted, then lowers onto the groove. The stylus moves from the outer edge toward the label as the song plays, and goes back to its rest when the music stops.
- **The record knows the album.** When you play an album, the record shows a gap between each track at its real place, from the length of each song, and the arm sits on the track that is playing.
- **A new song turns the record over.** The disc flips edge-on and comes back with the new cover, its shadow growing as it lifts.
- **Your cover is the label,** in the centre of a black record with its grooves and light reflections. You can also choose a picture disc, with the cover printed across the whole record.
- Strobe marks on the platter rim, a rubber mat, soft shadows and a cartridge that sits where the stylus really touches the groove.

| Album at 33⅓ rpm | Single at 45 rpm | Picture disc |
| --- | --- | --- |
| ![Vinyl at 33](docs/images/vinyl-33.jpg) | ![Vinyl at 45](docs/images/vinyl-45.jpg) | ![Picture disc](docs/images/vinyl-picture.jpg) |

## VU meters, analyzer and more

The other displays react to what really comes out of your speakers, measured by a phone in the room.

### How it works

1. On a phone near the speakers, scan the QR code that the TV shows, or open `https://SERVER-IP:8102`. Accept the certificate warning once, then allow the microphone.
2. The phone listens and measures the sound about 30 times a second: the average level (VU), the peak level, 31 third-octave bands from 20 Hz to 20 kHz, and the beats.
3. It sends only these numbers, through your server, to the TV. The sound itself never leaves the phone.
4. The phone page also picks what the TV shows, and keeps its screen on while it listens.

For true left and right meters, plug an audio interface into the phone and feed it the WiiM's line output: the meters then read the real signal of each channel.

### The displays

| VU meters, cream | VU meters, black |
| --- | --- |
| ![Cream VU meters](docs/images/vu-creme.jpg) | ![Black VU meters](docs/images/vu-noir.jpg) |

- **VU meters:** a pair of analog meters, left and right, with a red peak lamp. Four faces: cream, amber, night blue and black. The needle can move like a classic VU (300 ms, the way the ear hears loudness) or like a studio peak meter (PPM). The 0 VU reference is automatic, or fixed at −14, −18 or −20 dBFS for a line signal.

| Analyzer, segments | Analyzer, curve in the cover's colors |
| --- | --- |
| ![Analyzer in segments](docs/images/analyzer-segments.jpg) | ![Analyzer as a curve](docs/images/analyzer-curve.jpg) |

- **Spectrum analyzer:** 31 bands from 20 Hz to 20 kHz, drawn as lit segments, thin bars with peak markers, or a continuous curve. Colors: amber, ivory, glacier, or the colors of each album cover. Peak hold and fall-back speed can be set.

| Ridges | Halo |
| --- | --- |
| ![Ridges](docs/images/ridges.jpg) | ![Halo](docs/images/halo.jpg) |

- **Ridges:** a slow landscape of the spectrum, line after line.
- **Halo:** the cover in a slow halo of light drawn from its own colors.
- The song card can follow the fire mode (it appears with each song, then fades), stay on screen, or be hidden for a full-screen display.

## Fireplace mode

![Fireplace mode](docs/images/fireplace.jpg)

- A calm fire video with the song's card and the time.
- Optional crackle under the music, with its own level, set with Up and Down.
- Turn it on from the bottom bar or a color key of the remote.

## Library, queue and artist notes

![Library](docs/images/library.jpg)

- **Library:** recent albums, recent playlists, favorite tracks, albums heard on this WiiM, and the presets and radios, in shelves with their covers. OK plays them.
- **Queue:** the album or playlist being played, with the current track marked. Play any track, or the whole album.
- **Listening history:** the latest tracks played on the WiiM, kept by the server.

| Queue | Artist and album notes |
| --- | --- |
| ![Queue](docs/images/queue.jpg) | ![Artist notes](docs/images/info.jpg) |

- **Notes:** the artist's biography, country, years and genres from Wikipedia and Wikidata, in the app's language when it exists, with the album's notes and credits from MusicBrainz.

## Remote control

![Control bar](docs/images/controls.jpg)

- Play, pause, next, previous, shuffle, repeat and seek with the TV remote, and the WiiM's volume with the remote's volume keys.
- A bottom bar with every action, opened with OK or an arrow.
- **Back on the playing screen** opens the album or playlist being played. Press Back three times in a row, or Home, to leave the app.
- **Your remote, your keys:** choose your Samsung remote model, see what each key does, and teach the app any extra key (digits, color keys) for the action of your choice.

## Settings

| Settings | Sound |
| --- | --- |
| ![Settings](docs/images/settings.jpg) | ![Sound settings](docs/images/settings-sound.jpg) |
| **Visualizer** | **Remote** |
| ![Visualizer settings](docs/images/settings-visualizer.jpg) | ![Remote settings](docs/images/settings-remote.jpg) |

- **Sound:** source, volume, mute, the WiiM's equalizer presets, and the subwoofer (crossover, level, delay, phase) on models that have one.
- **Signal path:** what the WiiM does to the sound between the source and the output, and whether the signal stays bit-perfect.
- **Rooms:** group other WiiM players so the same music plays in several rooms, each with its own volume.
- **Display:** up next, ambient mode, lyrics offset, night dimming, cover fades.
- **Sleep timer:** the WiiM turns itself off after 15 to 90 minutes.
- **Credits:** who made the app, where the texts, lyrics and fire come from, and where to write.

## Setup, help and updates

| First start | Tutorial |
| --- | --- |
| ![First start](docs/images/first-start.jpg) | ![Tutorial](docs/images/tutorial.jpg) |
| **Connection test** | **Updates** |
| ![Connection test](docs/images/connection-test.jpg) | ![Updates](docs/images/updates.jpg) |

- The app finds the server on your network by itself. Otherwise, type its address with the on-screen number pad.
- A six-card tutorial explains the remote. Open it again in **Settings > Help**.
- **Connection test:** checks the server, the WiiM, the history, the fire video and the visualizer, one by one.
- **Troubleshooting:** the common problems and their fixes, on the TV and in [docs/troubleshooting.md](docs/troubleshooting.md).
- **Updates:** the app checks once a day, then asks you, installs by itself, or waits, as you choose. Each download is verified before use, the previous version is kept so you can go back, and a version that fails to start twice in a row is rolled back by itself.
- **Languages:** English, French, Spanish, Italian, German, Portuguese, Dutch, Chinese, Japanese, Korean and Russian. English and French are complete; help with the others is welcome.

![Credits](docs/images/credits.jpg)

## What you need

- A WiiM streamer.
- A Samsung TV from 2021 or later (Tizen 6.0 and up), with Developer Mode on.
- A device that stays on and runs Docker: a NAS (Synology, UGREEN, QNAP, Unraid, TrueNAS), a Raspberry Pi with a 64-bit system, a Linux computer, or a Mac or Windows PC that never sleeps.
- **The TV, the WiiM and the server on the same network.** Several routers or access points that each make their own network, a guest Wi-Fi or separate VLANs will keep them from seeing each other. See [Troubleshooting > Network](docs/troubleshooting.md#network).
- For the VU meters, analyzer, ridges and halo: a phone near the speakers. The vinyl needs none.

## Install

The easiest way is the [guided install on the website](https://balgio-ca.github.io/wiim-app-tizen-samsung-tv/#install): three questions, then only the steps for your setup.

1. **The server:** one Docker image, `ghcr.io/balgio-ca/wiim-tv`. On a NAS, paste [`install/docker-compose.yml`](install/docker-compose.yml) as a new project. On Linux or a Raspberry Pi:

   ```bash
   mkdir -p ~/wiim-tv && cd ~/wiim-tv
   curl -fsSLO https://raw.githubusercontent.com/Balgio-ca/wiim-app-tizen-samsung-tv/main/install/docker-compose.yml
   sudo docker compose up -d
   ```

   Then open `http://<server address>:8098`: the status page says what works. Every system, step by step, Mac and Windows included: [Server setup](docs/docker.md). Already running the old four-container server? See [Moving from the old setup](docs/docker.md#14-moving-from-the-old-setup).
2. **The TV app, with Apps2Samsung.** No Docker on this side. [Install the TV app](docs/install-tv.md) shows both ways:
   - **Recommended:** in Apps2Samsung, open the catalog, search for **WiiM TV** and install it. No file to download.
   - **Or** download `WiiM-TV-<version>.wgt` from the [latest release](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/releases/latest) and install it as a custom file.
3. Open **WiiM TV** on the TV. It finds the server by itself.

Something does not work? See [Troubleshooting](docs/troubleshooting.md).

## Help us make the best WiiM app for TVs

This app grows with its users. Tell us what works, what breaks and what you would like to see:

- **A bug?** [Open a bug report](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/issues/new?template=bug_report.md) with your TV model, your WiiM model and what happened.
- **An idea?** [Post it or vote in Ideas](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/discussions/categories/ideas): Android TV, Roku, LG, Apple TV, Home Assistant and more. We look at the most voted ideas first.
- **A translation fix?** Open an issue or a pull request on `app/i18n.js`.
- **A question?** Write to **wiimapp@balgio.ca**.
- **Code?** Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

Look through the [existing issues](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/issues) first: a thumbs up on one helps us see what matters most.

**Liking the app?** It is free and has no ads. [Buy me a beer on Ko-fi](https://ko-fi.com/mathieugiosi), and if you post it on Instagram, tag [@matt_giosi](https://www.instagram.com/matt_giosi/). Made with love in Sainte-Sophie, Quebec.

## Privacy

The app and the server talk only inside your home network, except for three things:

- album and artist notes, lyrics and credits come from public databases (Wikipedia, Wikidata, MusicBrainz, LRCLIB);
- once a day, the app checks for updates;
- with the same check, it sends an anonymous count: a random id, the app version and the language. No address, no name, nothing you play. Turn it off in **Settings > System > Anonymous statistics**.

## Credits and license

The code is under the [MIT License](LICENSE). See [CREDITS.md](CREDITS.md) for the projects and media this app relies on.

## Trademarks

WiiM and the WiiM logo are trademarks of Linkplay Technology Inc. The Hi-Res Audio logo is a trademark of the Japan Audio Society. Samsung and Tizen are trademarks of Samsung Electronics. Album covers belong to their owners. These names and logos are used only to show what the app works with. They do not belong to this project, which is not affiliated with, endorsed by or sponsored by these companies.
