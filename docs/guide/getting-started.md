---
title: Getting started
description: >-
  Install Freetvarr on a NAS or another computer that stays on, run setup, and
  record your first show.
---

# Getting started

Freetvarr works alongside [TVHeadend](https://tvheadend.org/), the free software that drives your TV tuner and does the recording. The install gives you both, and setup connects them, finds your channels and loads the TV guide. You'll need an hour or so, and a good part of that is waiting for downloads and the channel scan.

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="3Gpb-4VRgIE" title="Install Freetvarr and run setup on a NAS or mini PC" duration="2:52" />

## Prerequisites

Before you start, you need:

- A TV tuner that's plugged into your aerial and your network. If you haven't bought one yet, [Hardware requirements](/guide/hardware-requirements) will help you choose. A Fetch Mighty that runs [Freetvbox](/guide/freetvbox) works too.
- A computer that stays on, such as a NAS (a small box of hard drives) or a mini PC.
- [Docker](https://docs.docker.com/) on that computer, with the `docker compose` command. On most NAS units you install it from the app store.

A Mac works, though Docker on a Mac can't find a network tuner by itself, so have the tuner's IP address handy for setup. I haven't tested Windows ([what might work](/guide/windows)).

If you already have Plex, setup connects to it. If you already run TVHeadend, read [An existing TVHeadend](#an-existing-tvheadend) before you install.

## 1. Install

Open a terminal on the computer that will run Freetvarr. On a NAS, that means signing in over SSH first, and you may need `sudo sh` in place of `sh` at the end of the command.

(If your NAS has no SSH, use [its container app](#install-nas-container-app) instead.)

Go to the folder where you want Freetvarr to live, then run:

```sh
curl -fsSL https://github.com/furey/freetvarr/releases/latest/download/install.sh | sh
```

The script makes a `freetvarr` folder, downloads its Docker Compose file, and asks who should own the files it writes. Press `Enter` to accept what it suggests, or `e` if your media share belongs to a different user.

The first start downloads the Docker images, which takes a few minutes. When it's done, the script gives you an address such as `http://192.168.1.10:3733`. Open it in a browser and you're in setup.

If you'd rather not run a script, you can install [by hand](#install-by-hand).

## 2. Run setup

Setup fills in what it can find, so mostly you're checking its guesses.

1. **Start**: check your time zone and press **Start setup**.
2. **TVHeadend**: choose an admin password of at least 8 characters, and write it down, because Freetvarr doesn't keep a copy. Press **Secure and connect**, then **Save and next**.
3. **Channels**: check the tuner and the transmitter your aerial points at, then press **Find channels**. The scan takes a few minutes. Press **Next** when it finishes.
4. **Guide**: check your region and press **Set up guide**. Setup picks the listings for each channel. Check any that it isn't sure of, then press **Save and next**.
5. **Folders**: press **Next** if the checks pass. If one fails, its message says what to do.
6. **Plex**: check the libraries it found and press **Next**. If you don't use Plex, press **Next**, or **Skip Plex** if setup found one.

Press **Start watching** and you're done. If you run out of time, press **Finish later**. You can come back to any of this in Settings → SYSTEM → Setup.

### If setup gets stuck

**It can't find the tuner.** Press **Enter the tuner's address** and type its IP address, which is in your router's list of devices. On a Mac or in WSL, fill in **This computer's address** as well. [Missing tuner](/guide/troubleshooting#missing-tuner) has more to try.

**You don't know your transmitter.** Start with the one that setup suggests. If channels are missing afterwards, pick another and press **Scan again**. A scan only adds channels, so you won't lose any.

**There's no guide for your region.** Setup has guides for Australia and New Zealand. Anywhere else, enter the web address of an [XMLTV guide](/guide/tvheadend-by-hand#_6-load-the-xmltv-guide) (a TV guide file) if you have one, or press **Skip** and add one later.

**You don't have Plex yet but want it.** Finish setup first, then follow [No Plex yet?](/guide/plex#no-plex-yet).

## 3. Record something

Open the [TV guide](/guide/tv-guide), press a programme, and press **Record**. For the whole series, choose **Every episode** and press **Record series**.

<!-- markdownlint-disable-next-line MD033 -->
<BrowserFrame src="/record-demo.mp4" poster="/record-demo-poster.jpg" label="http://freetvarr.lan/#/guide" aria-label="Recording a programme from the TV guide: press the programme and press Record for one airing, then pick Every episode on another programme and press Record series" />

A minute or so after the show ends, it's in your media library and in [Recordings](/guide/recordings). If something doesn't look right, Settings → SYSTEM → [Health](/guide/doctor) checks the whole setup and tells you what to fix.

## 4. Save it as an app

Add Freetvarr to the Home Screen of your phone or tablet, and it opens full screen like any other app.

On an iPad or iPhone:

1. Open Freetvarr's address in Safari.
2. Tap the Share button.
3. Tap **Add to Home Screen**, then **Add**.

On Android, open the address in Chrome, tap the `⋮` menu, then tap **Add to Home screen**.

<!-- markdownlint-disable-next-line MD033 -->
<BrowserFrame bare src="/home-screen-demo.mp4" poster="/home-screen-demo-poster.jpg" ratio="1114 / 918" aria-label="An iPad and an iPhone, each with the Freetvarr icon on its Home Screen: a tap on each icon opens Freetvarr full screen on Home, in the phone layout and then the tablet layout" />

From here, [Live TV](/guide/live-tv) shows you around the player, [TV apps](/guide/tv-apps) gets your channels onto the TV itself, and [Away from home](/guide/away-from-home) is for setting a recording while you're out.

## Other ways to install

These give you the same result as the script. Afterwards, carry on from [2. Run setup](#_2-run-setup).

### Install: by hand

1. Create a folder and move into it:

   ```sh
   mkdir freetvarr && cd freetvarr
   ```

2. Download the Docker Compose file:

   ```sh
   curl -fsSL https://github.com/furey/freetvarr/releases/latest/download/docker-compose.example.yml -o docker-compose.yml
   ```

3. Create a file called `.env` with your user and group numbers, so your recordings belong to you. `id -u` and `id -g` print them:

   ```ini
   PUID=1000
   PGID=1000
   ```

4. Start the Docker containers:

   ```sh
   docker compose up -d
   ```

5. Open `http://<address>:3733` in a browser, with the IP address of this computer in place of `<address>`.

::: details Check the downloads (optional)

Each [release](https://github.com/furey/freetvarr/releases) has the files `install.sh`, `docker-compose.example.yml`, `docker-compose.hwaccel.example.yml`, and `SHA256SUMS`. The install script checks the SHA-256 hash of the Docker Compose file that it downloads. If the hash is different, the script stops and changes nothing.

To check a Docker Compose file that you downloaded by hand, run these two commands in the `freetvarr` folder. The two hashes must be the same.

```sh
curl -fsSL https://github.com/furey/freetvarr/releases/latest/download/SHA256SUMS | grep docker-compose.example.yml
sha256sum docker-compose.yml
```

On a Mac, use `shasum -a 256 docker-compose.yml` for the second command.

GitHub also keeps a signed record of the files of each release. To check a file against that record, use the [GitHub CLI](https://cli.github.com/) `2.81.0` or later. Download the file first, then give its path and the version of its release, for example `gh release verify-asset 3.12.1 ./install.sh --repo furey/freetvarr`.

:::

### Install: NAS container app

Use this if your NAS has no SSH, or if you like to manage everything in its container app.

1. In the NAS file manager, create a folder such as `docker/freetvarr`.
2. Create two folders inside it: `config` for settings, and `data` for recordings and your media library. Some NAS units won't start the containers without them.
3. Save a file called `.env` in the folder with your NAS user's numbers, for example `PUID=1026` and `PGID=100`.
4. In the container app, create a Compose project (some apps call it a stack) in that folder.
5. Upload [`docker-compose.example.yml`](https://github.com/furey/freetvarr/releases/latest/download/docker-compose.example.yml), or paste its content.
6. Start the project.
7. Open `http://<address>:3733` in a browser, with the IP address of the NAS in place of `<address>`.

> [!NOTE]<br>
> My NAS is a Synology. There, the file manager is File Station and the container app is [Container Manager](https://www.synology.com/en-global/dsm/feature/container-manager) (**Project → Create**). The first user is often `PUID=1026` and `PGID=100`.

## An existing TVHeadend

You can keep a TVHeadend that already runs on another computer or in another Docker project. (For a Fetch Mighty with Freetvbox, follow [Freetvbox](/guide/freetvbox) instead.)

Use the [by-hand install](#install-by-hand), and change `docker-compose.yml` before you start it:

1. Delete the `tvheadend` service.
2. Remove `tvheadend` from the `depends_on` of `freetvarr`.
3. Add the folder that TVHeadend records into to the `volumes` of the `freetvarr` service:

   ```yaml
   - /path/to/tvheadend/recordings:/data/recordings
   ```

4. Run `docker compose up -d`.
5. In TVHeadend, [make a user for Freetvarr](/guide/tvheadend-by-hand#_8-make-a-user-for-freetvarr). Its allowed networks must include the address of the computer that runs Freetvarr.
6. In the **TVHeadend** step of setup, enter `http://<tvheadend-address>:9981` and that username and password.
7. In the **Folders** step, press **Change folders**.
8. Set **Recordings folder, as Freetvarr sees it** to `/data/recordings`.
9. Set **Recordings folder, as TVHeadend sees it** to the path that TVHeadend writes to, then press **Test**.

> [!NOTE]<br>
> With a separate recordings folder like this, each import makes a full copy, so a recording takes up twice the space until TVHeadend's copy is deleted. [One shared mount](/guide/configuration#one-shared-mount) avoids that.

## Settings and updates

Everything you'd normally change is in Freetvarr's own Settings. For ports, folder locations and the rest of the `.env` file, see [Configuration](/guide/configuration). When a new version comes out, [Updating Freetvarr](/guide/updating) has the commands.
