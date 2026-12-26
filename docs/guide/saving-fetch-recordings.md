---
title: Save your Fetch recordings
description: >-
  Copy the recordings off a Fetch TV box to your computer or NAS before you
  cancel, with a free app or via the command line.
---

# Save your Fetch recordings

You can copy the recordings on your Fetch box to your computer over your home network, and keep them for good. There's a free app for it, called [Fetch My Recordings](https://github.com/furey/fetch-my-recordings).

> [!WARNING]<br>
> Save your recordings before you cancel with Fetch. Once the account is cancelled, the box stops listing them. Don't factory reset the box either, because that deletes them.

If you're putting [Freetvbox](/guide/leaving-fetch#keep-your-fetch-box-install-freetvbox) on a Fetch Mighty, its installer offers to bring your free-to-air recordings across after you've cancelled. If there are any you'd hate to lose, copy them with this app first.

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="cCP5A1czJes" title="Fetch My Recordings: Save your Fetch TV recordings from your Fetch TV box" duration="2:40" />

## Before you start

- Use a computer on the same home network as the Fetch box, and turn the box on.
- Check that you have enough disk space. An hour of HD takes about 3GB, and an hour of SD about 3.5GB.
- Allow a few hours for the copying, or longer if the box is full. Setting it up takes 10 minutes.

## Save via desktop app

I made this app, and it isn't connected with Fetch TV. It doesn't need your Fetch login, and it doesn't delete anything from the box.

<!-- markdownlint-disable-next-line MD033 -->
<DownloadApp />

### Install it

Your computer will warn you the first time you open the app, because I haven't paid Apple or Microsoft for a signing certificate. You only need to get past the warning once, and the [app's own guide](https://github.com/furey/fetch-my-recordings#first-open) has pictures of each message.

**On a Mac:**

1. Open the `.dmg` file and drag Fetch My Recordings into Applications.
2. Open the app from Applications, and close the warning. Don't click **Move to Trash**.
3. Open System Settings → Privacy & Security and click **Open Anyway**.
4. If your Mac asks about devices on your local network, click **Allow**. Without that, the app can't find the box.

**On Windows:**

1. Open the `.exe` file.
2. If Windows says it protected your PC, click **More info**, then **Run anyway**.
3. If Windows Security asks about networks, tick **Private networks** and click **Allow access**.

**On Linux**, make the `.AppImage` file executable (`chmod +x` and the file name), then open it. If it doesn't open, you may [need one more package](https://github.com/furey/fetch-my-recordings#first-open-on-linux).

### Copy your recordings

<!-- markdownlint-disable-next-line MD033 -->
<BrowserFrame src="/fetch-my-recordings-demo.mp4" poster="/fetch-my-recordings-demo-poster.jpg" ratio="1600 / 1268" label="Fetch My Recordings" single aria-label="Fetch My Recordings finds a Fetch box, lists its recordings, and saves the chosen ones to a folder with names for Plex, Jellyfin or Kodi turned on" />

1. Press **Start**. The app looks for your box and lists its recordings. If you have more than one box, choose one.
2. Tick the recordings you want, then press **Next**.
3. Check the folder. To save somewhere else, press **Change**.
4. If you use Plex, Jellyfin or Kodi, turn on **Names for Plex, Jellyfin or Kodi**.
5. Press **Save**.

If some recordings don't save, press **Save again**. It skips the ones you already have and carries on with the rest. With hundreds of recordings, you'll probably need to do that several times.

If Freetvarr is already running on your NAS, you can [save straight into its library](#saving-straight-to-the-nas) instead.

### If it can't find your recordings

**It doesn't find the box.** Turn off any VPN on the computer and search again. On a Mac, also check that Fetch My Recordings is turned on in System Settings → Privacy & Security → Local Network. You can also type the box's address under **Or type its IP address** and press **Connect**. It looks like `192.168.1.50`, and it's in your router's list of devices or in the network details of the box's settings.

**It finds the box, but some or all recordings are missing.** Switch the box off at the wall, wait 15 seconds and switch it on again. If the TV shows Fetch's setup or activation screen, Fetch has suspended or cancelled the box. You can get a suspended box back by [paying the levy or taking out a subscription](/guide/leaving-fetch#the-levy).

## Save via command line

The app is built on [`fetchtv`](https://github.com/furey/fetchtv), a command-line tool that you can also run by itself. It works on Macs too old for the app, and it can run [on a NAS or in Docker](https://github.com/furey/fetchtv#installation).

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="vdl2ovk8eoo" title="Save your Fetch TV recordings before you cancel, with fetchtv" duration="2:49" />

1. Install [Node.js](https://nodejs.org/en/download), which runs the tool. Choose the LTS version, or version 22 on macOS 12, because newer ones need macOS 13.5.
2. Open **Terminal** on a Mac, or **Command Prompt** on Windows.
3. Find the box's address:

   ```sh
   npx fetchtv@latest
   ```

   If it asks to install `fetchtv`, type `y` and press Enter.
4. List your recordings, with your box's address in place of the example:

   ```sh
   npx fetchtv@latest shows --ip=192.168.1.50
   ```

5. Copy them all:

   ```sh
   npx fetchtv@latest recordings --ip=192.168.1.50 --for-plex --save=./fetch-recordings
   ```

They go in a `fetch-recordings` folder, inside the folder the terminal opened in. That's usually your home folder. If the copying stops, run the same command again and it picks up where it left off.

To copy one show, add `--show=` and part of its name:

```sh
npx fetchtv@latest recordings --ip=192.168.1.50 --for-plex --show=MasterChef --save=./fetch-recordings
```

The [`fetchtv` README](https://github.com/furey/fetchtv#usage) lists every option.

> [!TIP]<br>
> If PowerShell says that running scripts is disabled, use Command Prompt, or type `npx.cmd` in place of `npx`. If Windows doesn't recognise `npx`, close the window and open a new one.

## Watch them

The recordings are `.ts` files. [VLC](https://www.videolan.org/vlc/), a free video player, opens them on any computer. If your phone or TV won't play them, you can [convert them to MP4](/guide/converting-recordings).

## Adding recordings to your media library

If you have Plex, Jellyfin or Kodi, your Fetch recordings can sit next to everything else. Save them with **Names for Plex, Jellyfin or Kodi** turned on, or with `--for-plex`, so that each episode gets a name your library understands.

With [Freetvarr](/guide/getting-started), open the NAS's shared folder from your computer and find `freetvarr/data/media`. Then drag each show or film from the folder you saved to into one of these:

| What it is                                        | Where it goes                                                                |
| ------------------------------------------------- | ---------------------------------------------------------------------------- |
| A series, with `Season` folders inside            | `tv`                                                                         |
| A film                                            | `movies` if you set up a [movies folder](/guide/series#films), or `one-offs` |
| Anything else, such as the news or a sports final | `one-offs`                                                                   |

They'll turn up after the next library scan. In Plex, you can start one with **Scan Library Files** in the library's menu.

### Saving straight to the NAS

You can also save directly into those folders. It won't overwrite anything that's already there. Connect your computer to the shared folder first: on Windows, type its address (such as `\\NAS\docker`) in File Explorer. On a Mac, use Finder → Go → Connect to Server with an address such as `smb://NAS`.

In the app, save in rounds, because films and news don't belong in the `tv` folder:

1. Press **Select none**, tick your series, and press **Next**.
2. Press **Change** and choose the `tv` folder.
3. Turn on **Names for Plex, Jellyfin or Kodi**, then press **Save**.
4. When it's done, press **Choose other recordings** and tick only the films.
5. Save them to `movies` or `one-offs`, with the names option turned off.
6. Do the same for everything else, and save it to `one-offs`.

On the command line, use `--exclude=` to leave shows out and `--show=` to pick them. These examples are for a Mac connected to a shared folder called `docker`:

```console
npx fetchtv@latest recordings --ip=192.168.1.50 --for-plex --exclude=News --save=/Volumes/docker/freetvarr/data/media/tv
npx fetchtv@latest recordings --ip=192.168.1.50 --show="Some Film" --save=/Volumes/docker/freetvarr/data/media/movies
npx fetchtv@latest recordings --ip=192.168.1.50 --show=News --save=/Volumes/docker/freetvarr/data/media/one-offs
```

On Windows, the first path would be `\\NAS\docker\freetvarr\data\media\tv`. Add an `--exclude=` for each film too. Leave the `fetchtv.json` file where it is, because the app and `fetchtv` use it to remember what they've saved.

### Episode numbers

Fetch sometimes numbers an episode differently from other TV guides. For example, The Block's `S22 E34` on Fetch is `S22E35` in the guide that Freetvarr uses. If you have the same show from both, compare the dates and rename the Fetch files that don't match.
