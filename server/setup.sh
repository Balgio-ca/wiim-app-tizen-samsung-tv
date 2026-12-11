#!/bin/sh
# Prepares the server folder: makes the data folders with your user as owner, and the .env file.
# Run it as your normal user (not with sudo), from this folder: ./setup.sh
set -e
cd "$(dirname "$0")"
if [ "$(id -u)" = "0" ]; then
  echo "Run ./setup.sh as your normal user, without sudo: the data folders must belong to you." >&2
  exit 1
fi
mkdir -p data/server data/history data/certs fire/media
if [ ! -f .env ]; then
  sed -e "s/^PUID=.*/PUID=$(id -u)/" -e "s/^PGID=.*/PGID=$(id -g)/" .env.example > .env
  echo "Made .env with PUID=$(id -u) and PGID=$(id -g)."
fi
if ! grep -Eq '^WIIM_HOST=[0-9a-zA-Z]' .env; then
  printf "IP address of your WiiM (for example 192.168.1.50): "
  read -r ip
  [ -n "$ip" ] && sed -i.bak "s/^WIIM_HOST=.*/WIIM_HOST=$ip/" .env && rm -f .env.bak
fi
# the fireplace video for the fire mode: 4K, 5 minutes, 323 MB, attached to the project's releases
FIRE_URL="https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/releases/latest/download/fire.mp4"
FIRE_SHA256="75bb0b20bdda4c57d2fb90227c0e0ad7534a108d6f10b20deb03ef0fb3380cf3"
if [ ! -s fire/media/fire.mp4 ]; then
  printf "Download the fireplace video for the fire mode (323 MB)? [Y/n] "
  read -r yes
  case "$yes" in
    [nN]*) echo "Skipped. You can add it later: see docs/docker.md, section 9." ;;
    *)
      if command -v curl >/dev/null 2>&1; then curl -fL --progress-bar -o fire/media/fire.part "$FIRE_URL"
      else wget -O fire/media/fire.part "$FIRE_URL"; fi
      sum=""
      if command -v sha256sum >/dev/null 2>&1; then sum=$(sha256sum fire/media/fire.part | cut -d" " -f1)
      elif command -v shasum >/dev/null 2>&1; then sum=$(shasum -a 256 fire/media/fire.part | cut -d" " -f1); fi
      if [ -n "$sum" ] && [ "$sum" != "$FIRE_SHA256" ]; then
        rm -f fire/media/fire.part
        echo "The download is damaged (checksum differs). Run ./setup.sh again to retry." >&2
      else
        mv fire/media/fire.part fire/media/fire.mp4
        echo "Fireplace video ready."
      fi ;;
  esac
fi
echo "Ready. Start the server with: docker compose up -d"
