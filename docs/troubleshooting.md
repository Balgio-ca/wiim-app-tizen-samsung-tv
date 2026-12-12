# Troubleshooting

[Version française](fr/troubleshooting.md)

Most problems come from the network. Start with the first section, then look for your symptom below. The TV app has the same help in **Settings > Help > Troubleshooting**, and **Settings > Help > Test the connection** checks each part of the server one by one.

Still stuck? [Open an issue](https://github.com/Balgio-ca/wiim-app-tizen-samsung-tv/issues/new/choose) or write to **wiimapp@balgio.ca**.

## Network

WiiM TV only works when the **TV, the WiiM and the server are on the same network**. The app finds the WiiM and the server by looking around the TV's own network. It cannot see devices on another one.

You probably have more than one network if:

- you have **several routers or access points**, and the devices on one of them get addresses like `192.168.1.x` while the others get `192.168.0.x`;
- the TV or the WiiM is on a **guest Wi-Fi**;
- your network uses **separate VLANs** for TVs or smart devices;
- a mesh system or extender is set up as a **router** instead of an access point.

How to check: compare the first three numbers of the addresses. On the TV, open **Settings > General > Network > Network Status > IP Settings**. The WiiM Home app shows the WiiM's IP address in the device's settings, and so does your router's list of devices. The server's address is the one you reserved during the [server setup](docker.md#10-reserve-fixed-ip-addresses). If the TV has `192.168.0.40` and the WiiM has `192.168.0.25`, they are on the same network. If one has `192.168.1.x`, they are not.

How to fix it:

- Put the extra router or mesh unit in **access point** (or **bridge**) mode, so it hands out addresses from the main router.
- Or connect the TV, the WiiM and the server to the same router.
- Take the TV and the WiiM off the guest Wi-Fi.

## Installing the app on the TV

### The 1 2 3 4 5 code does nothing

Open the **Apps** menu, press **Down** to the **See all apps** button, select it, then type **1 2 3 4 5** on that screen. The code does nothing on the home screen.

### Apps2Samsung does not find the TV, or the install is refused

- In Developer Mode, **Host PC IP** must be the address of the device that runs Apps2Samsung, as the TV sees it. Restart the TV after any change: hold the power button until the Samsung logo shows.
- The device that runs Apps2Samsung must be on the same network as the TV (see [Network](#network)).
- The [Apps2Samsung FAQ](https://github.com/Apps2Samsung/Apps2Samsung) covers the special cases.

## In the TV app

### The app stays on "Connecting to the server"

The server is not answering. Open `http://<server address>:8098` on a computer: the status page says what is wrong. If it does not open, check that the container runs with `docker ps`, and that the TV and the server are on the same network. OK on that screen lets you change the address.

### No WiiM appears

Open the server's status page, `http://<server address>:8098`, to see whether it found the WiiM. A guest Wi-Fi network or separate VLANs block the search: put the WiiM's address in `WIIM_HOST` in the Compose file, then run `docker compose up -d` again.

### The library is empty

It fills with what the WiiM played recently. Play an album from the WiiM Home app, then open the library again.

### The visualizer does not move

On a phone placed near the speakers, scan the QR code that the visualizer shows on the TV, or open `https://<server address>:8102`. Accept the certificate warning, then allow the microphone. The phone must be on the same network as the server.

### The fire does not show

The fireplace video is not on the server yet. The status page shows whether it is still downloading, off (`FIRE_VIDEO: "off"`) or failed. See [the fireplace video](docker.md#12-the-fireplace-video).

### The history stays empty

A track is added after 30 seconds of listening. The status page shows how many titles are noted.

### A key does not do what it should

**Settings > Remote** shows what each key does and lets you change them one by one.

### The server's address changed

**Settings > System > Server address** lets you enter a new one. A DHCP reservation in the router keeps the address from changing.

## On the server

Docker errors, ports already in use, firewall rules and the phone's certificate warning are covered in the [server guide's troubleshooting section](docker.md#16-troubleshooting).
