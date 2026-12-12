# Server setup with Docker

*[Version française](fr/docker.md)*

The TV app does not talk to your WiiM alone: a small server on your home network does the work for it. It is one Docker image, `ghcr.io/balgio-ca/wiim-tv`, that runs on a NAS, a Raspberry Pi, a Linux computer, a Mac or a Windows PC.

**Time needed:** about 10 minutes.

> **The easy way:** the [install guide on the website](https://balgio-ca.github.io/wiim-app-tizen-samsung-tv/#install) asks three questions and shows only the steps for your setup, with the file ready to paste.

## Contents

1. [What the server does](#1-what-the-server-does)
2. [What you need](#2-what-you-need)
3. [Install on a Synology NAS](#3-install-on-a-synology-nas)
4. [Install on a UGREEN NAS](#4-install-on-a-ugreen-nas)
5. [Install on another NAS or in Portainer](#5-install-on-another-nas-or-in-portainer)
6. [Install on Linux or a Raspberry Pi](#6-install-on-linux-or-a-raspberry-pi)
7. [Install on a Mac or a Windows PC](#7-install-on-a-mac-or-a-windows-pc)
8. [Check that everything works](#8-check-that-everything-works)
9. [Connect the TV app](#9-connect-the-tv-app)
10. [Reserve fixed IP addresses](#10-reserve-fixed-ip-addresses)
11. [Settings](#11-settings)
12. [The fireplace video](#12-the-fireplace-video)
13. [Update, stop, uninstall](#13-update-stop-uninstall)
14. [Moving from the old setup](#14-moving-from-the-old-setup)
15. [Security](#15-security)
16. [Troubleshooting](#16-troubleshooting)

## 1. What the server does

One container does everything the TV app needs:

| Port | What it does |
|---|---|
| 8098 | Finds your WiiM, passes its state and the remote's commands, finds lyrics. Its page, `http://<server>:8098`, says in plain words what works. |
| 8099 | Keeps the history of what played. |
| 8097 | Streams the fireplace video. |
| 8101 | Sends the visualizer's levels to the TV. |
| 8102 | The phone page of the visualizer (HTTPS). The phone listens near the speakers and sends only levels, never sound. |

Everything is kept in one volume, `/data`: settings, history, the phone page's certificate and the fireplace video. The image is about 75 MB and uses about 64 MB of memory. It runs on `amd64` and `arm64`.

## 2. What you need

- **Something that stays on,** on the same network as the WiiM and the TV: a NAS, a Raspberry Pi 3, 4 or 5 with the **64-bit** Raspberry Pi OS, a Linux mini PC, or a Mac or PC that never sleeps.
- **Docker.** NAS systems have it in their app store (Container Manager on Synology, Docker on UGREEN, Container Station on QNAP). On a computer: Docker Engine on Linux, Docker Desktop on Mac and Windows.
- **Free ports:** 8097, 8098, 8099, 8101 and 8102.

Two Compose files are in the [`install`](../install) folder:

- [`docker-compose.yml`](../install/docker-compose.yml) for Linux, Raspberry Pi and NAS. It uses host networking, so the server finds the WiiM by itself.
- [`docker-compose.desktop.yml`](../install/docker-compose.desktop.yml) for Docker Desktop on Mac and Windows. Host networking does not work there, so the ports are published and the WiiM's address must be given.

## 3. Install on a Synology NAS

DSM 7.2 or later.

1. **Install Container Manager:** open **Package Center**, search for **Container Manager**, then **Install**. It creates the `docker` shared folder.
2. **Make a folder:** in **File Station**, open the `docker` shared folder and create a folder named `wiim-tv`.
3. **Create the project:** open **Container Manager**, then **Project**, then **Create**.
   - Project name: `wiim-tv`.
   - Path: the `docker/wiim-tv` folder.
   - Source: **Create docker-compose.yml**, then paste the content of [`install/docker-compose.yml`](../install/docker-compose.yml). Change `TZ` to your time zone.
4. Choose **Next**, skip the web portal, then **Done**.

It downloads the image, then starts. It starts again by itself after a restart of the NAS. Then go to [section 8](#8-check-that-everything-works).

## 4. Install on a UGREEN NAS

1. **Install Docker:** open the **App Center**, find **Docker**, then **Install**.
2. Open **Docker**, then **Project**, then **Create**.
3. Name it `wiim-tv`, pick a folder to keep it in, and paste the content of [`install/docker-compose.yml`](../install/docker-compose.yml) in the Compose box. Change `TZ` to your time zone.
4. Choose **Deploy**.

Button names can differ a little between UGOS versions. Then go to [section 8](#8-check-that-everything-works).

## 5. Install on another NAS or in Portainer

Every NAS has a place to paste a Compose file. Paste the content of [`install/docker-compose.yml`](../install/docker-compose.yml), change `TZ`, then deploy:

- **QNAP:** Container Station, **Applications**, **Create**.
- **TrueNAS SCALE** 24.10 or later: **Apps**, **Discover Apps**, the menu, **Install via YAML**.
- **Unraid:** install the **Compose Manager** plugin, then **Add New Stack**.
- **Portainer** or **Dockge**, on any system: **Stacks**, **Add stack**.
- **CasaOS:** **Custom Install**, then **Import** the Compose file.

## 6. Install on Linux or a Raspberry Pi

1. **Install Docker,** if it is not there yet:

   ```bash
   curl -fsSL https://get.docker.com | sudo sh
   ```

2. **Start the server** in a new folder:

   ```bash
   mkdir -p ~/wiim-tv && cd ~/wiim-tv
   curl -fsSLO https://raw.githubusercontent.com/Balgio-ca/wiim-app-tizen-samsung-tv/main/install/docker-compose.yml
   sudo docker compose up -d
   ```

   Edit `TZ` in `docker-compose.yml` first if you want the history in your time zone.

Without Compose, one command does the same:

```bash
docker run -d --name wiim-tv --network host --restart unless-stopped \
  -e TZ=America/Toronto -v wiim-tv-data:/data \
  --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges:true \
  ghcr.io/balgio-ca/wiim-tv:latest
```

## 7. Install on a Mac or a Windows PC

1. **Install Docker Desktop** from [docker.com](https://www.docker.com/products/docker-desktop/). On Windows, accept the WSL install if it asks, then restart. In its settings, turn on **Start Docker Desktop when you sign in**.
2. **Find your WiiM's IP address:** in the **WiiM Home** app, choose your WiiM, the gear, then **Device info**.
3. **Make a folder** named `wiim-tv`, and save [`install/docker-compose.desktop.yml`](../install/docker-compose.desktop.yml) in it under the name `docker-compose.yml`.
4. **Put the WiiM's address** in `WIIM_HOST`, for example `WIIM_HOST: "192.168.1.30"`. Change `TZ`. You can also put the computer's own address in `SERVER_IP`, for the status page.
5. **Start it:** open a terminal in that folder (on a Mac, Terminal, then `cd` and drag the folder in; on Windows, right-click in the folder, then **Open in Terminal**), then run:

   ```bash
   docker compose up -d
   ```

6. **Keep the computer awake.** On a Mac: System Settings, **Energy**, **Prevent automatic sleeping when the display is off**. On Windows: Settings, System, **Power**, sleep **Never** when plugged in. If Windows asks about the firewall, allow **private networks**.

## 8. Check that everything works

On any computer or phone of your network, open:

```
http://<server address>:8098
```

The server's address is the one you open your NAS with, or the first one `hostname -I` shows on Linux, or the one in your Wi-Fi settings on a Mac or PC.

![The status page](images/status-page.png)

The page says in plain words what works: the WiiM found, the TV connected, the fireplace video, the history, the visualizer and the lyrics. A green dot means ready, orange means something to look at, and the line tells you what. The TV dot turns green once the app is installed. It refreshes every 10 seconds; **Advanced** shows the technical details, also at `/status.json`.

## 9. Connect the TV app

Install the app on the TV with Apps2Samsung: [Install the TV app](install-tv.md). When it opens, it finds the server by itself. If it does not, type the server's address with the remote. **Settings > System > Server address** changes it later.

## 10. Reserve fixed IP addresses

The TV finds the server by its IP address, and the server finds the WiiM by its own. Your router can hand out new addresses after a power cut. A **DHCP reservation** keeps them: the router always gives the same address to the same device. It takes two minutes per device.

1. Open your router's app (Deco, eero, Google Home, Orbi...) or its web page, often `http://192.168.0.1` or `http://192.168.1.1`.
2. Find the setting called **Address Reservation**, **DHCP Reservation**, **Reserve IP**, **Static Lease** or **Fixed IP**, often under **Advanced**, **LAN** or **DHCP Server**.
3. Choose the server in the list of devices and keep the address it already has. Do the same for the WiiM, and for the TV.

Reserve the address each device already uses: then nothing needs to change anywhere else.

## 11. Settings

Every setting is an environment variable in the Compose file. All are optional.

| Variable | Default | What it does |
|---|---|---|
| `TZ` | `UTC` | Your time zone, for the history and the clock, for example `America/Toronto` or `Europe/Paris`. |
| `WIIM_HOST` | empty | The WiiM's IP address. Found by itself with host networking; required on Docker Desktop. A port may follow, as in `192.168.1.30:49152`. |
| `FIRE_VIDEO` | `on` | `off` skips the fireplace video download (323 MB). |
| `SERVER_IP` | guessed | The address the status page shows for this server, when it guesses wrong. |

**Several WiiM players:** the server finds every WiiM on the network. Each TV chooses the one it shows in **Settings > Rooms**, and keeps its own default (beta).

## 12. The fireplace video

At its first start, the server downloads the fireplace video (323 MB) into the volume. The status page shows the progress. To skip it, set `FIRE_VIDEO: "off"`.

To use your own video, put it in the volume's `fire` folder under the name `fire.mp4`. From the folder that holds your video, here `my-fire.mp4`:

```bash
docker run --rm --user 0 --entrypoint sh \
  -v wiim-tv-data:/data -v "$PWD:/new:ro" ghcr.io/balgio-ca/wiim-tv:latest -c \
  'cp /new/my-fire.mp4 /data/fire/fire.mp4 && chown 1000:1000 /data/fire/fire.mp4'
docker restart wiim-tv
```

An H.264 MP4 in 1080p or 4K with a seamless loop works best.

## 13. Update, stop, uninstall

In the folder of the Compose file:

```bash
docker compose pull && docker compose up -d   # update the server
docker logs -f wiim-tv                          # see what it is doing
docker compose down                             # stop it
docker compose down -v                          # stop it and erase its data
```

On a NAS, the same buttons are in the project's page (**Action**, **Build** or **Update** in Container Manager). For automatic updates, point Watchtower or your NAS's update tool at `ghcr.io/balgio-ca/wiim-tv`.

The TV app updates itself, as set in **Settings > System > Updates**.

## 14. Moving from the old setup

Before version 1.61, the server was four containers started from the repository's `server` folder, with a `.env` file and `setup.sh`. The new image replaces all of them. Your history and your fireplace video come along, so the server does not download the video again. To move:

1. **Copy your history and the fireplace video** into the new server's volume. Run this in the old `server` folder, while the old server still runs. It only reads the old files:

   ```bash
   docker volume create wiim-tv-data
   docker run --rm --user 0 --entrypoint sh \
     -v wiim-tv-data:/data -v "$PWD:/old:ro" ghcr.io/balgio-ca/wiim-tv:latest -c \
     'mkdir -p /data/history /data/fire;
      cp /old/data/history/history.jsonl /data/history/ 2>/dev/null;
      cp /old/fire/media/fire.mp4 /data/fire/ 2>/dev/null;
      chown -R 1000:1000 /data; ls -l /data/history /data/fire'
   ```

   The list at the end shows what was copied. Nothing listed means there was nothing to keep: the new server starts with an empty history and downloads the video.

2. **Stop the old server,** in the same folder. `stop` keeps its containers, so you can go back with `docker compose start`:

   ```bash
   docker compose stop
   ```

3. **Start the new one** with one of sections 3 to 7, from a new folder.

When the new server starts, Docker may say that the volume `wiim-tv-data` "already exists but was not created by Docker Compose". It is harmless: it is the volume you filled in step 1, and the server uses it.

The TV app keeps its address: if the new server runs on the same machine, nothing changes on the TV. The phone shows the certificate warning one more time when you open the visualizer, because the new server has its own certificate. When everything works, you can delete the old containers with `docker compose down` in the old folder.

## 15. Security

- The server is made for your home network and has no password. **Never forward its ports to the Internet.**
- The container runs as a normal user, read-only, with no Linux capabilities, `no-new-privileges` and a 256 MB memory limit.
- Its pages refuse requests sent from other websites.
- It only talks to your WiiM, to lrclib.net when lyrics are on, to cover art servers, and once to download the fireplace video.

## 16. Troubleshooting

### The status page does not open

- Check that the container runs: `docker ps` must list `wiim-tv`. If it keeps restarting, `docker logs wiim-tv` says why.
- Check that the computer and the server are on the same network, and that the server's address is right.
- On Windows, allow Docker Desktop on **private networks** in the firewall.

### The status page shows no WiiM

- With host networking, the server looks for the WiiM on the network. Guest Wi-Fi, separate VLANs or a second router block that search: see [Troubleshooting > Network](troubleshooting.md#network).
- Put the WiiM's address in `WIIM_HOST`, then run `docker compose up -d` again. On Docker Desktop, it is required.

### "Address already in use"

Another program uses one of the ports 8097 to 8102. The old four-container server is the usual one: stop it ([section 14](#14-moving-from-the-old-setup)).

### The TV cannot reach the server

- The TV and the server must be on the same network.
- On Docker Desktop, the TV connects to the computer's address, not to Docker's: put it in `SERVER_IP` so the status page shows the right one.
- A firewall on the server must let ports 8097 to 8102 through on the local network.

### The phone says the connection is not private

The phone page uses a certificate made by the server, which browsers do not know. Choose **Show details**, then **Visit this website** (or **Advanced**, then **Proceed**). It stays inside your network.

### Starting over from scratch

```bash
docker compose down -v
docker compose up -d
```

This erases the history, the certificate and the fireplace video, which downloads again.
