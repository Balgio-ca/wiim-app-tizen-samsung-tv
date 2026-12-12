# Install the TV app

[Version française](fr/install-tv.md)

The app is not in the Samsung store. You install it yourself from a computer, a phone or a tablet on the same network as the TV, with the free tool [Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung). It runs on Windows, macOS, Linux, Android and iOS.

## Before you start

**Your TV must be from 2021 or later (Tizen 6.0 and up).** Older models refuse the install.

WiiM TV has two parts, and this page covers the second one:

1. **The server**, one small Docker container on a device of your network that stays on (a NAS, a Raspberry Pi or a computer). It talks to the WiiM, keeps the history, serves the fireplace video and relays the visualizer. Install it first with the [Server setup with Docker](docker.md) guide. Without it, the app shows nothing.
2. **The TV app**, installed below with Apps2Samsung. Docker is not involved in this part.

**Everything must be on the same network:** the TV, the WiiM, the server, and the computer or phone that runs Apps2Samsung. Most homes have one network and this is automatic. It is not if you have a guest Wi-Fi, separate VLANs, or a second router or access point that makes its own network (its devices get addresses like `192.168.1.x` while the others get `192.168.0.x`). In that case the TV cannot find the server or the WiiM. Put the second router in access point (bridge) mode, or connect everything to the same one. See [Troubleshooting](troubleshooting.md#network).

## 1. Get Apps2Samsung

Apps2Samsung is free. Install it on a computer if you can: it is the simplest.

| On | How |
| --- | --- |
| **Windows** | `winget install Apps2Samsung.Apps2Samsung`, or the `-win-x64.zip` from the [latest release](https://github.com/Apps2Samsung/Apps2Samsung/releases/latest). |
| **macOS** | The `-macos-arm64.dmg` (Apple silicon) or `-macos-x64.dmg` (Intel) from the [latest release](https://github.com/Apps2Samsung/Apps2Samsung/releases/latest). |
| **Linux** | The `.deb`, `.rpm`, AppImage or `.tar.gz` from the [latest release](https://github.com/Apps2Samsung/Apps2Samsung/releases/latest). |
| **Android** | The `-android.apk` from the [latest release](https://github.com/Apps2Samsung/Apps2Samsung/releases/latest), or through Obtainium or F-Droid as their page explains. |
| **iPhone** | Not on the App Store: it goes through SideStore, which needs a computer once. Prefer a computer. |

Details and special cases: the [Apps2Samsung page](https://github.com/Apps2Samsung/Apps2Samsung).

## 2. Turn on Developer Mode on the TV

1. On the TV, open the **Apps** menu.
2. Press **Down** on the remote to reach the **See all apps** button, and select it.
3. On that screen, type **1 2 3 4 5** quickly on the remote. On a remote without digits, use the on-screen number pad.
4. In the window that opens, turn **Developer mode** to **On**.
5. In **Host PC IP**, enter the IP address of the computer, phone or tablet that runs Apps2Samsung.
6. Choose **OK**, then restart the TV: hold the power button of the remote until the Samsung logo shows.

If your network has two routers, enter the address of the device as the TV sees it. The [Apps2Samsung FAQ](https://github.com/Apps2Samsung/Apps2Samsung) and our [Troubleshooting](troubleshooting.md) page cover the special cases.

## 3. Install the app

There are two ways. The first is the simplest.

### Option A, recommended: from the Apps2Samsung catalog

1. Open Apps2Samsung and select your TV.
2. Open the catalog, search for **WiiM TV**, then choose **Install**.
3. Wait for the end of the install. **WiiM TV** shows up in the TV's apps.

Apps2Samsung downloads the latest version by itself, so there is no file to fetch.

### Option B: from the `.wgt` file

Use it if you want a specific version, or if the catalog is not available to you.

1. Download `WiiM-TV-<version>.wgt` from the [latest release](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/releases/latest).
2. Open Apps2Samsung and select your TV.
3. Choose to install a custom `.wgt` file and pick the file you downloaded.
4. Wait for the end of the install. **WiiM TV** shows up in the TV's apps.

## 4. First start

The app looks for the server on your network. See [Connect the TV app](docker.md#8-connect-the-tv-app). A short tutorial then shows the remote keys. You can open it again in **Settings > Help**.

## Updates

After this first install, you no longer need Apps2Samsung for most updates. The app checks once a day for a new version, then asks you, installs it by itself, or waits, as you choose in **Settings > System > Updates**. The same page lets you go back to the previous version, or to the one installed with Apps2Samsung. If a new version fails to start twice in a row, the app goes back by itself.

A few updates need new files on the TV. Their release notes say so: install it again with Apps2Samsung, from the catalog or with the new `.wgt`.

## Anonymous statistics

Once a day, the app sends a random id, its version and its language, to count how many TVs use it. It sends no address, no name and nothing about what you play. Turn it off in **Settings > System > Anonymous statistics**.

## Remove the app

On the TV, open **Apps**, select **WiiM TV**, hold OK on the remote, then choose **Delete**.
