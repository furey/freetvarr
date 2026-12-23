---
title: Save your Fetch recordings
description: >-
  Copy the recordings off a Fetch TV box to your computer or NAS before you
  cancel, with a free app or the command line.
---

# Save your Fetch recordings

With [Freetvbox](/guide/leaving-fetch#keep-your-fetch-box-install-freetvbox), your recordings stay on the box: its installer offers to bring them in. The steps below are for people who leave the box behind.

Save your recordings before you cancel. After that, the Fetch software no longer lists them; see [Switching over](/guide/leaving-fetch#after-you-cancel) for what the author tested on a cancelled Mighty. If Fetch has suspended the box and the steps below find no recordings, recover the account first ([The levy](/guide/leaving-fetch#the-levy)).

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="cCP5A1czJes" title="Fetch My Recordings: Save your Fetch TV recordings from your Fetch TV box" duration="2:40" />

The simplest way is the [Fetch My Recordings](https://github.com/furey/fetch-my-recordings) desktop app. The [command line](#save-via-command-line) does the same job by hand, and also runs on a NAS or in Docker.

<a id="copy-with-the-app"></a>

## Save via desktop app

[Fetch My Recordings](https://github.com/furey/fetch-my-recordings) is a free desktop app that copies the recordings on a Fetch box to your computer over your home network. It needs no Fetch account, and it deletes nothing from the box. It is open source and not made by Fetch TV: Freetvarr's author built it on the [`fetchtv`](https://github.com/furey/fetchtv) tool. Allow `10 minutes` to set it up, then a few hours of copying, depending on how many recordings you have.

<!-- markdownlint-disable-next-line MD033 -->
<BrowserFrame src="/fetch-my-recordings-demo.mp4" poster="/fetch-my-recordings-demo-poster.jpg" ratio="1600 / 1268" label="Fetch My Recordings" single aria-label="Fetch My Recordings finds a Fetch box, lists its recordings, and saves the chosen ones to a folder with names for Plex, Jellyfin or Kodi turned on" />

Download the app on the computer you will copy to. It must be on the same home network as the Fetch box. The app needs macOS 13 or later, Windows 10 or later (64-bit), or 64-bit Linux. On an older Mac, use [Save via command line](#save-via-command-line).

<!-- markdownlint-disable-next-line MD033 -->
<DownloadApp />

The first time you open the app, your computer warns that it cannot check it. [First open](https://github.com/furey/fetch-my-recordings#first-open) in the Fetch My Recordings README shows what to press, with pictures.

1. Download the app for your computer from the download box above.
2. Install the app:
   - On a Mac, open the `.dmg` file, drag Fetch My Recordings into the Applications folder, then open it from Applications.
   - On Windows, open the `.exe` file. It installs the app and opens it.
   - On Linux, make the `.AppImage` file executable (in a terminal, `chmod +x` and the file name), then open it. On Ubuntu 22.04 or later, if the app does not open, run `sudo apt install libfuse2` (`libfuse2t64` on Ubuntu 24.04 or later). The [Fetch My Recordings README](https://github.com/furey/fetch-my-recordings#first-open-on-linux) covers the rest.
3. If your computer warns that it cannot check the app, allow it once. The app has no paid developer signature, so macOS and Windows warn the first time you open it. On a Mac, open System Settings → Privacy & Security and click **Open Anyway**. On Windows, click **More info**, then **Run anyway**.
4. Press **Start**. The app searches your home network for the Fetch box. When it first searches, your Mac can ask about devices on your local network; click **Allow**. If you clicked **Don't Allow**, open System Settings → Privacy & Security → Local Network, then turn on Fetch My Recordings. On Windows, if Windows Security asks, tick **Private networks** and click **Allow access**. Without that access, the app finds no box. With one box, it lists the box's recordings; with more than one, choose your box.
5. If the app finds no Fetch box, type the box's IP address (four numbers such as `192.168.1.50`) under **Or type its IP address**, and press **Connect**. The IP address is in your router's list of connected devices, or in the network details of the Fetch box's settings menu.
6. Choose the recordings to save (**Select all** chooses every one), and press **Next**.
7. Check the folder. The app saves to a `Fetch recordings` folder inside your Videos folder (Movies on a Mac). Press **Change** to choose another folder. The app shows how much space the recordings need and how much is free.
8. Turn on **Names for Plex, Jellyfin or Kodi** if the recordings will go into a media library (the folders of video files that Plex, Jellyfin, or Kodi reads). [Adding recordings to your media library](#adding-recordings-to-your-media-library) explains the names.
9. Press **Save**.

When the copy ends, the app shows tiles for **Saved**, **Already saved**, and **Not saved**, and **Stopped** if you pressed **Stop**. Press a tile (or its **Show list**) to see those recordings in a list.

If the copy stops part way, or some recordings show as not saved, press **Save again**. It is the main button while anything is unsaved. The app skips the recordings it already saved and carries on with the rest. With hundreds of recordings, expect to do this several times.

The files play in VLC (a free video player). For other ways to watch them, press **How to watch your recordings** in the **I have my files, but now what?** card on the finished screen. To make MP4 files for other players, see [Converting recordings to MP4](/guide/converting-recordings).

<a id="copy-with-the-terminal"></a>

## Save via command line

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="vdl2ovk8eoo" title="Save your Fetch TV recordings before you cancel, with fetchtv" duration="2:49" />

The [`fetchtv`](https://github.com/furey/fetchtv) tool is the manual way: you type its commands in a terminal. The app runs the same tool, so the files get the same names. Use the terminal to run it on a NAS or in Docker (the [`fetchtv` README](https://github.com/furey/fetchtv#installation) covers both), or for options the app does not have, such as leaving out shows by name. These steps run it on a Windows PC or a Mac on the same network as the box. Allow `15 minutes` to set it up.

1. Install [Node.js](https://nodejs.org/en/download), the free software that runs the tool. Download the LTS (long-term support) installer from nodejs.org and run it.
2. Open a terminal (a window where you type commands): **Terminal** on a Mac, or **Command Prompt** on Windows (search the Start menu for `cmd`). If you use **PowerShell** instead and it says "running scripts is disabled on this system", Windows is blocking PowerShell scripts, which is its default setting. Use Command Prompt, or type `npx.cmd` wherever these steps say `npx`. Running PowerShell as administrator does not change this. (Some PCs already allow PowerShell scripts, e.g. with PowerShell 7, so `npx` works there unchanged.) If Windows says `npx` is not recognized, close the window and open a new one after installing Node.js.
3. Find the box. In the terminal, type this command and press Enter:

   ```sh
   npx fetchtv@latest
   ```

   If the terminal asks to install `fetchtv`, type `y` and press Enter. The tool searches your network and prints the IP address of the Fetch box it finds (four numbers such as `192.168.1.50`). With more than one box, find each box's address in your router's list of devices, then use `--ip=` with the address of the box you want.
4. If the tool finds no Fetch box, look up the box's IP address in your router's list of connected devices, or in the network details of the Fetch box's settings menu.
5. List your recordings. Put your box's IP address in place of the example, and run:

   ```sh
   npx fetchtv@latest shows --ip=192.168.1.50
   ```

6. Check that the computer has enough free disk space. Each hour of HD takes about `3–6GB`.
7. Copy every recording. Put your box's IP address in place of the example, and run:

   ```sh
   npx fetchtv@latest recordings --ip=192.168.1.50 --for-plex --save=./fetch-recordings
   ```

   The `--for-plex` option names each file the way Freetvarr, Plex, Jellyfin, and Kodi expect.

The recordings go into a `fetch-recordings` folder inside the folder the terminal opened in (usually your home folder), with a folder for each show and a `Season` folder inside it (e.g. `Gogglebox Australia/Season 20/Gogglebox Australia - S20E08.ts`; `.ts` is the video file type the box records). While a recording copies, the tool saves it as a `.part` file and renames it when the copy is complete, so a half-copied recording never looks finished. If the copy stops, run the same command again (the tool skips the files it already copied and resumes the one that was part-way). With hundreds of recordings, expect to run the command several times.

To copy one show only, add `--show=` and part of its name:

```sh
npx fetchtv@latest recordings --ip=192.168.1.50 --for-plex --show=MasterChef --save=./fetch-recordings
```

The [`fetchtv` README](https://github.com/furey/fetchtv#usage) lists every option.

The files play in VLC (a free video player). To make MP4 files for other players, see [Converting recordings to MP4](/guide/converting-recordings).

<a id="adding-them-to-your-media-library"></a>

## Adding recordings to your media library

On [Path 2](/guide/leaving-fetch#path-2-watch-and-record), your media library (e.g. Plex, Jellyfin, or Kodi) shows your Fetch recordings next to your new ones. This works the same for recordings saved with the desktop app and with the command line. With **Names for Plex, Jellyfin or Kodi** turned on in the app, or `--for-plex` on the command line, the files get the names a media library expects: a folder for each show, a `Season` folder inside it, and file names that end with the season and episode (e.g. `Gogglebox Australia/Season 20/Gogglebox Australia - S20E08.ts`). You do not rename anything.

Once the NAS and Freetvarr are set up (see [Leaving Fetch TV](/guide/leaving-fetch#setting-up)), open the NAS's shared folder from your computer (File Explorer on Windows, Finder on a Mac). Drag each folder out of the folder you saved to (`Fetch recordings` from the app, or `fetch-recordings` from the command line) into one of the folders inside Freetvarr's `media` folder. The install script creates it at `freetvarr/data/media`, with a `tv` and a `one-offs` folder inside:

| Fetch folder                                                                                      | Goes into                                                                         |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| A series, with `Season` folders and file names that end with a season and episode (e.g. `S20E08`) | `tv`                                                                              |
| A film (saved without a season folder)                                                            | `movies`, if you set a [movies folder](/guide/series#films); otherwise `one-offs` |
| Anything else, such as a news bulletin or a sports final                                          | `one-offs`                                                                        |

Your media library finds the new files on its next scan. To start a scan now, choose **Scan Library Files** from the library's menu in Plex. When Plex has them, Freetvarr's [Recordings](/guide/recordings#library) lists them beside your new recordings, on the same show page (Settings → RECORDING → Plex → [YOUR WHOLE LIBRARY](/guide/plex#your-whole-library) turns this off).

### Saving straight to the NAS

If the NAS is already running Freetvarr when you save your Fetch recordings, you can save them straight into the NAS and skip the drag. Save in separate rounds, one for each folder in the table above, because films and news do not belong in `tv`. The first round saves the series into `tv`, with the media library names. The later rounds save the films into `movies` (or `one-offs`) and everything else into `one-offs`, without the names.

The examples below use a NAS named `NAS`, with Freetvarr in a shared folder named `docker`. The `tv` folder is then `\\NAS\docker\freetvarr\data\media\tv` on Windows, and `/Volumes/docker/freetvarr/data/media/tv` on a Mac. Put your NAS's name and shared folder in place of the examples.

This is safe if the NAS already holds Freetvarr recordings: the app and `fetchtv` never overwrite a file they did not save. If a file already has the name a recording would get, the recording is saved as `<name> - copy 2.ts` instead. While a recording copies, it is saved as a `.part` file, which Plex and Freetvarr do not read. The app and `fetchtv` also write a `fetchtv.json` file at the top of the save folder, with a list of the files they saved. Leave it there, so that a later run knows which files are its own (Plex and Freetvarr ignore it).

#### From the desktop app

1. Connect your computer to the NAS's shared folder:
   - On Windows, open File Explorer, type `\\NAS\docker` in the address bar, and press Enter. Sign in with your NAS user name and password if Windows asks.
   - On a Mac, open Finder and choose Go → Connect to Server. Type `smb://NAS` (or `smb://NAS.local` if that does not connect), press **Connect**, sign in with your NAS user name and password, and choose the `docker` shared folder.
2. Open Fetch My Recordings and press **Start**. The app lists the recordings on your Fetch box, with every recording that is not yet saved ticked.
3. Press **Select none**, then tick each series. Press **Next**.
4. On **Choose a folder**, press **Change**. A folder chooser opens.
5. In the folder chooser, go to Freetvarr's `media` folder. This works because your computer is connected to the shared folder (step 1):
   - On Windows, click the address bar, type `\\NAS\docker\freetvarr\data\media`, and press Enter. If you mapped the shared folder to a drive letter, you can choose that drive under This PC instead.
   - On a Mac, press Command-Shift-G, type `/Volumes/docker/freetvarr/data/media`, and press Return.
6. Select the `tv` folder and press **Use this folder**.
7. Check that **Names for Plex, Jellyfin or Kodi** is turned on.
8. Press **Save**.
9. When the copy ends, press **Choose other recordings**. The list now ticks only the recordings that are not yet saved, such as films and news.
10. Press **Select none**, then tick the films. Press **Next**.
11. Press **Change**, choose the `movies` folder (or `one-offs` if you have no [movies folder](/guide/series#films)), and press **Use this folder**.
12. Check that **Names for Plex, Jellyfin or Kodi** is turned off, and press **Save**.
13. Repeat steps 9–12 for everything else (e.g. news): press **Select none**, tick only the remaining recordings, and save them into the `one-offs` folder.

#### From the command line

Keep `--for-plex`, and put the path of the `tv` folder in `--save`. To get its path, open the `tv` folder from your computer. On Windows, click the File Explorer address bar and copy the path. On a Mac, hold Option, Control-click the folder in Finder, and choose **Copy as Pathname**. For example, with Freetvarr in a shared folder named `docker` on a NAS named `NAS`, use `--save=\\NAS\docker\freetvarr\data\media\tv` on Windows, or `--save=/Volumes/docker/freetvarr/data/media/tv` on a Mac. Use your own path in place of the example.

Add `--exclude=` with the name of each film or news show to leave it out of the TV folder (e.g. `--exclude=News`). Then save those with `--show=` into `movies` or `one-offs`, without `--for-plex`. These lines use the example path from above:

```console
npx fetchtv@latest recordings --ip=192.168.1.50 --for-plex --exclude=News --save=/Volumes/docker/freetvarr/data/media/tv
npx fetchtv@latest recordings --ip=192.168.1.50 --show="Some Film" --save=/Volumes/docker/freetvarr/data/media/movies
npx fetchtv@latest recordings --ip=192.168.1.50 --show=News --save=/Volumes/docker/freetvarr/data/media/one-offs
```

### Episode numbers

Fetch numbers episodes from its own guide data, and the numbers can differ from the guide that Freetvarr and Plex use by one (e.g. The Block `S22 E34` on Fetch is `S22E35` in the guide). When a show has Fetch and Freetvarr recordings from the same weeks, compare the air dates and rename the Fetch files where the numbers differ. The app and `fetchtv` cannot see the guide, so they cannot fix the numbers themselves.
