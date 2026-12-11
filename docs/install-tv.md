# Install the TV app

[Version française](fr/install-tv.md)

The app is not in the Samsung store. You install it yourself from a computer, a phone or a tablet on the same network as the TV, with the free tool [Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung). It runs on Windows, macOS, Linux, Android and iOS.

Install the server first: see [Server setup with Docker](docker.md). The app shows nothing without it.

## 1. Turn on Developer Mode on the TV

1. On the TV, open **Apps**.
2. On the remote, type **1 2 3 4 5** quickly. On a remote without digits, use the on-screen number pad.
3. In the window that opens, turn **Developer mode** to **On**.
4. In **Host PC IP**, enter the IP address of the computer, phone or tablet that runs Apps2Samsung.
5. Choose **OK**, then restart the TV: hold the power button of the remote until the Samsung logo shows.

If your network has two routers, enter the address of the device as the TV sees it. The [Apps2Samsung FAQ](https://github.com/Apps2Samsung/Apps2Samsung) covers the special cases.

## 2. Download the app

Download `WiiM-TV-<version>.wgt` from the [latest release](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/releases/latest).

## 3. Install it

1. Open Apps2Samsung and select your TV.
2. Choose to install a custom `.wgt` file and pick the file you downloaded.
3. Wait for the end of the install. **WiiM TV** shows up in the TV's apps.

## 4. First start

The app looks for the server on your network. See [Connect the TV app](docker.md#8-connect-the-tv-app). A short tutorial then shows the remote keys. You can open it again in **Settings > Help**.

## Updates

After this first install, you no longer need Apps2Samsung for most updates. The app checks once a day for a new version, then asks you, installs it by itself, or waits, as you choose in **Settings > System > Updates**. The same page lets you go back to the previous version, or to the one installed with Apps2Samsung. If a new version fails to start twice in a row, the app goes back by itself.

A few updates need new files on the TV. Their release notes say so: install the new `.wgt` with Apps2Samsung, as the first time.

## Anonymous statistics

Once a day, the app sends a random id, its version and its language, to count how many TVs use it. It sends no address, no name and nothing about what you play. Turn it off in **Settings > System > Anonymous statistics**.

## Remove the app

On the TV, open **Apps**, select **WiiM TV**, hold OK on the remote, then choose **Delete**.
