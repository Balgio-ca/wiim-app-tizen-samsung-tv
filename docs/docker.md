# Server setup with Docker

*[Version française](fr/docker.md)*

The TV app does not talk to your WiiM alone: a small server on your home network does the work for it. This guide installs that server with Docker, on a NAS, a Raspberry Pi or any Linux computer that stays on.

**Time needed:** about 15 minutes.

## Contents

1. [What the server does](#1-what-the-server-does)
2. [What you need](#2-what-you-need)
3. [Reserve fixed IP addresses](#3-reserve-fixed-ip-addresses)
4. [Install on Linux or a Raspberry Pi](#4-install-on-linux-or-a-raspberry-pi)
5. [Install on a Synology NAS](#5-install-on-a-synology-nas)
6. [Other systems: Unraid, QNAP, Portainer, Docker Desktop](#6-other-systems)
7. [Check that everything works](#7-check-that-everything-works)
8. [Connect the TV app](#8-connect-the-tv-app)
9. [Fire mode: the fireplace video](#9-fire-mode-the-fireplace-video)
10. [Update, stop, uninstall](#10-update-stop-uninstall)
11. [Security](#11-security)
12. [Troubleshooting](#12-troubleshooting)

## 1. What the server does

The server is four small containers, started together by one `docker-compose.yml` file.

| Container | Port | What it does |
|---|---|---|
| `wiim-tv-server` | 8098 | [WiiM Now Playing](https://github.com/cvdlinden/wiim-now-playing) by cvdlinden. It finds your WiiM and passes its state and commands to the TV app. |
| `wiim-tv-history` | 8099 | Keeps your listening history. It reads what the WiiM plays every 10 seconds and never sends it a command. |
| `wiim-tv-fire` | 8097 | Streams the fireplace video for the fire mode. |
| `wiim-tv-visual` | 8101, 8102 | The visualizer: a phone near your speakers listens to the room on an HTTPS page (8102) and sends the music's levels to the TV (8101). No sound leaves the phone, only the levels. |
| `wiim-tv-certs` | none | Runs once at the first start to make the certificate the phone page needs, then stops. |

All of them stay on your local network. Each container is read-only, runs as your user instead of root, and has its memory and processes capped.

## 2. What you need

- **A computer that stays on**, on the same network as the WiiM and the TV:
  - a Synology, QNAP or Unraid NAS;
  - a Raspberry Pi 4 or 5 with the **64-bit** Raspberry Pi OS;
  - any Linux mini PC or server.

  The server is light: the four containers are capped at under 500 MB of memory in total.
- **Docker with Compose v2.** The command `docker compose version` must answer.
- **Host networking.** The containers use the computer's own network so they can find the WiiM. This works on Linux and on NAS systems.
- **Docker Desktop on Mac or Windows is not recommended.** Its host networking is limited and has not been tested with this project. See [section 6](#6-other-systems).

These ports must be free on that computer: **8097, 8098, 8099, 8101 and 8102**.

## 3. Reserve fixed IP addresses

The WiiM, the server and the TV find each other by their IP address. By default, your router hands out these addresses for a limited time and can give a device a new one after a power cut or a router restart. When that happens, the history loses the WiiM, or the TV loses the server.

A **DHCP reservation** fixes the problem: the router promises to always give the same address to the same device. It takes two minutes per device, and nothing changes on the devices themselves.

| Device | Why its address must not change | Where it is used |
|---|---|---|
| **WiiM** | The history reads the WiiM at this address. | `WIIM_HOST` in the server's `.env` |
| **Server** (NAS, Raspberry Pi, Linux computer) | The TV app connects to this address. | **Settings > System > Server address** in the TV app |
| **TV** | Recommended: installing a new version of the app with apps2samsung uses it. | The apps2samsung install command |

### Find the current addresses

- **The WiiM:** in the **WiiM Home** app, open your WiiM, then its settings. The IP address is in the device information, for example `192.168.1.50`.
- **The server:** on a Synology, in **Control Panel > Network > Network Interface**. On Linux or a Raspberry Pi, run `hostname -I`; the first address is the one.
- **The TV:** **Settings > General > Network > Network Status > IP Settings** (the menu names vary slightly between TV models).

You can also find all three in your router's list of connected devices.

### Make the reservation in your router

1. Open your router's settings: its app (Deco, eero, Google Home, Orbi...) or its web page, often `http://192.168.0.1` or `http://192.168.1.1`.
2. Find the reservation setting. Its name changes from one brand to another: **Address Reservation**, **DHCP Reservation**, **Reserve IP**, **Static Lease** or **Fixed IP**. It is usually under **Advanced**, **LAN** or **DHCP Server**, or in the settings of the device itself.
3. Choose the device in the list of connected devices, and keep the address it already has. That way, nothing needs to change anywhere else.
4. Save. Repeat for the server and the TV.

> **Tip:** reserve the address the device already uses. If you pick a new one, restart the device so it takes it, then update `WIIM_HOST` in `.env` (for the WiiM) or the server address in the TV app (for the server).

> **Why not a static IP set on the device itself?** It works for the server, but a reservation is safer: the router knows the address is taken and never gives it to another device. The WiiM has no static IP setting anyway.

## 4. Install on Linux or a Raspberry Pi

**Step 1. Install Docker,** if it is not there yet. Follow the official guide for your system: <https://docs.docker.com/engine/install/>. Then let your user run Docker without `sudo`:

```bash
sudo usermod -aG docker $USER
```

Log out and back in for this to take effect.

**Step 2. Download the server files.** With git:

```bash
git clone https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv.git
cd wiim-app-tizen-samsung-tv/server
```

Without git, download the latest release's `.zip` from the project's **Releases** page, unzip it, and open its `server` folder.

**Step 3. Prepare the folder.** Run the setup script as your normal user, without `sudo`:

```bash
./setup.sh
```

It creates the data folders with you as their owner, creates the `.env` settings file, asks for your WiiM's IP address, and offers to download the fireplace video.

**Step 4. Check the settings.** Open `.env` and check its three values:

| Setting | Meaning |
|---|---|
| `WIIM_HOST` | Your WiiM's IP address. Required. |
| `TZ` | Your time zone, for the history. For example `America/Toronto` or `Europe/Paris`. |
| `PUID`, `PGID` | Your user and group numbers, filled in by `setup.sh`. |

**Step 5. Start the server:**

```bash
docker compose up -d
```

The first start downloads the images, which takes a minute or two. Then go to [section 7](#7-check-that-everything-works).

## 5. Install on a Synology NAS

This guide uses DSM 7.2 and Container Manager.

**Step 1. Install Container Manager.** In **Package Center**, search for *Container Manager* and install it. This also creates the `docker` shared folder.

**Step 2. Turn on SSH,** to run two commands: **Control Panel > Terminal & SNMP > Enable SSH service**. You can turn it off again at the end.

**Step 3. Copy the files.** Download the latest release's `.zip` from the project's **Releases** page and unzip it on your computer. In **File Station**, create a folder `wiim-tv` inside the `docker` shared folder. Upload the **contents** of the `server` folder into it. You should then have `/docker/wiim-tv/docker-compose.yml`.

**Step 4. Connect with SSH** from a terminal on your computer. Use your NAS account and your NAS's address:

```bash
ssh your-user@192.168.1.10
cd /volume1/docker/wiim-tv
```

**Step 5. Prepare and start.** Run the setup script as yourself, without `sudo`, then start the server:

```bash
sh setup.sh
sudo docker compose up -d
```

The script asks for your WiiM's IP address, and `sudo` asks for your NAS password. On older DSM versions, use `sudo docker-compose up -d`, with a dash.

The five containers then appear in **Container Manager > Container**. If the Synology firewall is on, allow TCP ports 8097 to 8102 from your local network in **Control Panel > Security > Firewall**.

## 6. Other systems

**Unraid, QNAP, Portainer, CasaOS:**
- Create a "stack" or "compose" project from the project's `docker-compose.yml`.
- Keep `network_mode: host`.
- Set `WIIM_HOST`, `TZ`, `PUID` and `PGID` in the stack's environment variables.
- The `server` folder's files must sit next to the compose file, because they are mounted from there: `history/`, `visual/`, `fire/`, and the empty folders `data/server`, `data/history` and `data/certs`.
- Those folders must belong to `PUID:PGID`.

**Docker Desktop on Mac or Windows:** not recommended and not tested.
- The containers need host networking. In Docker Desktop it is a beta setting: **Settings > Resources > Network > Enable host networking**.
- Even with it on, finding the WiiM and being reached by the TV may fail.
- A Raspberry Pi or a NAS is the reliable choice.

## 7. Check that everything works

**The containers:**

```bash
docker compose ps
```

`wiim-tv-server`, `wiim-tv-history`, `wiim-tv-fire` and `wiim-tv-visual` should be **running**. `wiim-tv-certs` should be **exited (0)**, which is normal: it only runs once.

**From a computer or phone on the same network,** replace `192.168.1.10` with the server's address:

| Open | You should see |
|---|---|
| `http://192.168.1.10:8098` | The WiiM Now Playing page with what your WiiM is playing. |
| `http://192.168.1.10:8099/history` | A list of titles in JSON. It is empty until a song has played for 30 seconds. |
| `https://192.168.1.10:8102` | The visualizer's phone page. The browser first warns about the certificate, which is expected: see [section 12](#the-phone-says-the-connection-is-not-private). |

**The logs, if something is wrong:**

```bash
docker compose logs --tail 50
```

## 8. Connect the TV app

The first time the app opens on the TV, it looks for this server on your network by itself. It tries your TV's network first, then the most common home networks. When it finds the server, choose it and press OK.

If the search finds nothing, choose **Enter the address** and type the IP address of the computer running Docker, with the number pad on the screen or the digit keys of your remote. The app tests the address before saving it.

You can change the address later in **Settings > System > Server address**, and check every service in **Settings > Help > Test the connection**.

Installing the app on the TV is covered in [Install the TV app](install-tv.md).

## 9. Fire mode: the fireplace video

The fire mode shows a fireplace behind what is playing, with the sound of the crackle. The video is a 4K loop of 5 minutes, 323 MB. It is too large for the code repository, so it is attached to each release instead.

**With `setup.sh`:** the script asks whether to download it. Answer **Y** and it downloads the video into `fire/media/fire.mp4`, then checks that the file is intact.

**By hand:** download `fire.mp4` from the latest release on the project's **Releases** page and put it in the `fire/media` folder.

**Your own video:** replace `fire/media/fire.mp4` with any fireplace loop you have the right to use.
- an **MP4** file in **H.264 or H.265 (HEVC)**, 1080p or 4K;
- a loop of a few minutes;
- **with its sound**, because the crackle you hear is the video's own sound track.

Nothing needs restarting. The next time you turn on the fire, the TV plays it.

**Credits:** fireplace video from [Pexels](https://www.pexels.com/video/11751758/), crackle sound from [Pexels](https://www.pexels.com/video/946600/), both under the [Pexels License](https://www.pexels.com/license/).

## 10. Update, stop, uninstall

**Update** to a new release. Replace the files with the new release's, keep your `.env` and `data` folder, then:

```bash
git pull                 # or copy the new release's files
docker compose pull
docker compose up -d
```

**Stop:**

```bash
docker compose down
```

**Uninstall:** run `docker compose down`, then delete the folder. Your history is in `data/history`, so keep that folder if you want it back later.

## 11. Security

- **Keep the server on your local network.** Never forward its ports to the Internet in your router.
  - The WiiM Now Playing page (8098) has no password, and anyone who can open it can control your WiiM and update the server.
  - That is also why this container is read-only.
- The phone page uses a **self-signed certificate**, made on your server at the first start. It only serves to give the phone's browser the right to use the microphone.
- The visualizer sends no sound: the phone measures the music's levels and sends only those numbers to the TV.
- The history only reads what the WiiM plays. It never sends it a command.

## 12. Troubleshooting

### `WIIM_HOST` error at start

```
required variable WIIM_HOST is missing a value: Set WIIM_HOST in .env to your WiiM's IP address
```

The `.env` file has no WiiM address. Run `./setup.sh` again, or edit `.env`, then `docker compose up -d`.

### "Address already in use" or a container keeps restarting

Another program already uses one of the ports 8097 to 8102. Find which one:

```bash
sudo ss -ltnp | grep -E ':(8097|8098|8099|8101|8102)\b'
```

Stop that program, or move it to another port. This project's ports cannot be changed, because the TV app expects them.

### "Permission denied" in the logs

The `data` folders do not belong to the user in `PUID`/`PGID`. This happens when they were created by `sudo` or by Docker itself. Fix it from the `server` folder:

```bash
sudo chown -R "$(id -u):$(id -g)" data
```

Check that `PUID` and `PGID` in `.env` match `id -u` and `id -g`, then `docker compose up -d`.

### The server page shows no WiiM

- Check that the server and the WiiM are on the **same network**. Separate VLANs or a guest Wi-Fi network block the discovery.
- Check that the container uses `network_mode: host`.
- A firewall on the server may block the discovery replies. Allow UDP port 1900, or turn the firewall off for a test.
- Restart it: `docker compose restart server`.

### The TV cannot reach the server

- From a phone on the same Wi-Fi network as the TV, open `http://SERVER-IP:8098`. If it does not open, the server is not reachable from that network.
- On Linux with `ufw`, allow the ports:

  ```bash
  sudo ufw allow 8097:8099/tcp
  sudo ufw allow 8101:8102/tcp
  ```

- On a Synology NAS, check **Control Panel > Security > Firewall**.

### The phone says the connection is not private

This is expected: the certificate is made by your own server, not by a public authority.
- On iPhone, tap **Show Details**, then **visit this website**.
- On Android with Chrome, tap **Advanced**, then **Proceed**.

The browser then lets the page use the microphone.

### The phone page loads but the microphone is refused

- The page must be opened with **https://** and port **8102**.
- Check that the browser has the right to use the microphone, in the phone's settings.
- iPhone: Safari works, while some other browsers do not get microphone access.

### The fire mode shows no video

- Check that `fire/media/fire.mp4` exists and that the TV can read it: open `http://SERVER-IP:8097/fire.mp4` on a computer, and the video should play.
- Use H.264 or H.265 in MP4. Other formats, such as WebM or AV1, may not play on every TV.

### The history or the TV lost track after a power cut

The WiiM or the server got a new address from the router. Find the new one (see [section 3](#3-reserve-fixed-ip-addresses)), then:
- for the WiiM, update `WIIM_HOST` in `.env` and run `docker compose up -d`;
- for the server, change **Settings > System > Server address** in the TV app, or press OK on the "Connecting to the server" screen.

Then make a DHCP reservation so it does not happen again.

### Starting over from scratch

```bash
docker compose down
rm -rf data/certs    # a new certificate is made at the next start
docker compose up -d
```

Deleting `data/history` erases the history, and deleting `data/server` erases the WiiM Now Playing settings.
