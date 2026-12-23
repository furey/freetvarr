<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://furey.github.io/freetvarr/img/freetvarr-logo-dark.gif"/>
    <img src="https://furey.github.io/freetvarr/img/freetvarr-logo-light.gif" alt="Freetvarr" width="400"/>
  </picture>
</p>

<p align="center">
  <strong>Record free-to-air TV.<br/>Watch it on your TV in any media player, ad free.*</strong><br/>
  A self-hosted TV recorder and player for any <a href="https://tvheadend.org/">TVHeadend</a>-compatible tuner (e.g. <a href="https://www.silicondust.com/hdhomerun/">HDHomeRun</a>).<br/>
  <sub>*optional via Comskip</sub>
</p>

<p align="center">
  <img alt="License: GPL-3.0-or-later" src="https://img.shields.io/badge/license-GPL--3.0--or--later-f28c28.svg?style=flat-square"/>
  <img alt="Node 24+" src="https://img.shields.io/badge/node-24%2B-3ba4ff.svg?style=flat-square"/>
  <img alt="Docker" src="https://img.shields.io/badge/docker-compose-3ba4ff.svg?style=flat-square"/>
  <a href="https://furey.github.io/freetvarr/"><img alt="Documentation" src="https://img.shields.io/badge/docs-vitepress-3ba4ff.svg?style=flat-square"/></a>
</p>

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/hero.webp" alt="Freetvarr opening a live TV channel" width="800"/>
</p>

<p align="center">
  <a href="https://furey.github.io/freetvarr/"><strong>Read the documentation →</strong></a>
</p>

> [!IMPORTANT]<br>
> Leaving Fetch TV? See the [step-by-step guide](https://furey.github.io/freetvarr/guide/leaving-fetch) to save your recordings and own your setup after Fetch's Gen 3 Extended Service Levy.

> [!TIP]<br>
> Have a [Plex Pass](https://www.plex.tv/plex-pass/)? Plex's own DVR may be all you need. See [Plex DVR](#plex-dvr).

## Contents

- [Overview](#overview)
- [Demo](#demo)
- [Screenshots](#screenshots)
- [Prerequisites](#prerequisites)
- [Quick start](#quick-start)
- [Features](#features)
- [Regions](#regions)
- [Plex DVR](#plex-dvr)
- [Without Freetvarr](#without-freetvarr)
- [Out of scope](#out-of-scope)
- [Background](#background)
- [Configuration](#configuration)
- [Security](#security)
- [Technical deep dive](#technical-deep-dive)
- [Troubleshooting](#troubleshooting)
- [Disclaimer](#disclaimer)
- [Contributing](#contributing)
- [Support](#support)
- [Licence](#licence)

## Overview

**Freetvarr** records free-to-air TV and files each episode into your media library. Watch the recordings on your TV in a media player such as [Plex](https://www.plex.tv/), [Jellyfin](https://jellyfin.org/), or [Kodi](https://kodi.tv/), with pause, rewind, and skip.

Freetvarr records through TVHeadend, the free recording software that runs inside Freetvarr's install. TVHeadend drives your tuner and records. Freetvarr sets it up and controls it for you.

TVHeadend names each recording after the programme title only, such as `The Block.ts`. A media player matches a file to an episode only when the name has a season and episode number or an air date. Freetvarr finds each finished recording and files it as `Show/Season 01/Show - S01E02.ts`, or by air date when the TV guide has no episode number. A one-off, such as a sports final, goes to a separate folder. If you use Plex, Freetvarr tells Plex to scan for the new episode.

Freetvarr is also a TV app for your home network. Schedule recordings from a 7-day TV guide on a TV, tablet, or phone. Watch live TV or your recordings in the browser, and pause and rewind live TV for `30` minutes by default (set `LIVE_TV_BUFFER_MINUTES` for more).

Freetvarr runs in [Docker](https://docs.docker.com/) on a computer that stays on, such as a NAS (a small storage box with hard drives) or a mini PC. The install runs TVHeadend for you in its own Docker container. Any TVHeadend-compatible tuner works: a network tuner, a USB DVB stick (a USB digital TV receiver), a PCIe card, SAT>IP (a satellite tuner that sends its signal over your network), or IPTV (TV streamed over the internet).

## Demo

A walkthrough of the app: Home, Live TV, the TV guide, and Recordings.

<https://github.com/user-attachments/assets/858de2d3-83ad-4651-bbce-9f8316ebf8af>

The one-line install, from the `curl` command to the address of the setup wizard.

<https://github.com/user-attachments/assets/5c557238-4642-4603-aaee-d707e70e3c6f>

The setup wizard, from the time zone to the ready step.

<https://github.com/user-attachments/assets/21fd041e-a2da-41e6-b265-2a81bbf64603>

## Screenshots

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/screenshot-dashboard.png" alt="Home" width="100%"/>
  <br/><em>Home</em>
</p>

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/screenshot-guide.png" alt="TV guide" width="100%"/>
  <br/><em>TV guide</em>
</p>

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/screenshot-recordings.png" alt="Recordings library" width="100%"/>
  <br/><em>Recordings</em>
</p>

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/screenshot-for-you.png" alt="For you suggestions" width="100%"/>
  <br/><em>For you</em>
</p>

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/screenshot-live.png" alt="Live TV" width="100%"/>
  <br/><em>Live TV</em>
</p>

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/screenshot-player.png" alt="Live TV player" width="100%"/>
  <br/><em>Live TV player</em>
</p>

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/screenshot-scheduled.png" alt="Scheduled recordings" width="100%"/>
  <br/><em>Scheduled recordings</em>
</p>

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/screenshot-mobile-dashboard.png" alt="Home on mobile" width="32%"/>
  <img src="https://furey.github.io/freetvarr/img/screenshot-mobile-live.png" alt="Live TV on mobile" width="32%"/>
  <img src="https://furey.github.io/freetvarr/img/screenshot-mobile-recordings.png" alt="Recordings on mobile" width="32%"/>
  <br/><em>Mobile</em>
</p>

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/screenshot-series.png" alt="Series rules" width="100%"/>
  <br/><em>Series rules (Settings → RECORDING)</em>
</p>

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/screenshot-syncs.png" alt="Activity" width="100%"/>
  <br/><em>Activity (Settings → SYSTEM)</em>
</p>

## Prerequisites

Before you start, get the hardware and install Docker:

- A **TVHeadend-compatible tuner**. The [Hardware requirements](https://furey.github.io/freetvarr/guide/hardware-requirements) page covers the choice. A USB tuner needs DVB drivers on the host, and most NAS operating systems do not have them.
- A **computer that stays on**, such as a NAS (a small storage box with hard drives) or a mini PC. [The computer](https://furey.github.io/freetvarr/guide/hardware-requirements#the-computer) gives minimum and recommended specs.
- **[Docker with Compose v2](https://docs.docker.com/compose/)** on that computer. For a network tuner such as an HDHomeRun, Docker on Linux (a NAS or mini PC) is the easiest fit. On a Mac, [Docker Desktop](https://docs.docker.com/desktop/) and [OrbStack](https://orbstack.dev) can't find a network tuner on their own, so enter the tuner's IP address in the Channels step of setup instead. Freetvarr is untested on Windows, and the install script does not run there.
- **Plex Media Server** is optional. [Sonarr](https://sonarr.tv) and [Radarr](https://radarr.video) are optional too.

The author uses an HDHomeRun Flex Quatro and a Synology NAS. The [shopping list](https://furey.github.io/freetvarr/guide/hardware-requirements#shopping-list) gives these models, the alternatives, Australian prices, and where to buy them.

## Quick start

- [1. Install](#1-install)
- [2. Run setup](#2-run-setup)
- [3. Record something](#3-record-something)
- [4. Save it as an app](#4-save-it-as-an-app)
- [Updating](#updating)

### 1. Install

In a terminal, run this command in the folder where you want a `freetvarr` folder to appear:

```sh
curl -fsSL https://github.com/furey/freetvarr/releases/latest/download/install.sh | sh
```

The script creates the `freetvarr` folder, downloads its Docker Compose file, and writes its `.env`. It asks you to confirm who owns the project files; press `Enter` to accept the defaults. It then starts the TVHeadend and Freetvarr Docker containers and outputs the URL of the setup wizard.

On a NAS or another remote host, sign in over SSH first. To install by hand or with a NAS container app, see [Getting started](https://furey.github.io/freetvarr/guide/getting-started#_1-install). To have the script install Plex too, get a Plex claim code first ([No Plex yet?](https://furey.github.io/freetvarr/guide/plex#no-plex-yet)).

### 2. Run setup

Open the URL of the setup wizard in a browser and work through the steps: time zone, TVHeadend, channels, guide, folders, and Plex. Setup fills in what it can find, and you check each value before it saves.

### 3. Record something

In Freetvarr, open the TV guide, press a programme, and press **Record** for one airing. Pick **Every episode** and press **Record series** for every episode. To change TVHeadend settings yourself, see [TVHeadend by hand](https://furey.github.io/freetvarr/guide/tvheadend-by-hand).

### 4. Save it as an app

On an iPhone or iPad, open Freetvarr in Safari, tap the Share button, then tap **Add to Home Screen**. Freetvarr then opens full screen from its own icon. On Android, use Chrome's `⋮` menu → **Add to Home screen**. See [Save it as an app](https://furey.github.io/freetvarr/guide/getting-started#_4-save-it-as-an-app).

### Updating

In a terminal in the `freetvarr` folder, download the new Docker images, then restart the Docker containers:

```sh
docker compose pull
docker compose up -d
```

To back up first, go back to an older version, or see what changes in each release, read [Updating Freetvarr](https://furey.github.io/freetvarr/guide/updating).

## Features

- [Recording](#recording)
- [Your library](#your-library)
- [Watching](#watching)
- [Plex, Sonarr, and Radarr](#plex-sonarr-and-radarr)
- [Running it](#running-it)

### Recording

- **Series recording**: a series becomes one automatic recording rule that matches the title and the channel. TVHeadend's duplicate detection skips repeats, and the default padding is `2` minutes before and `10` after, because free-to-air broadcasts run late. Turn on **Any channel** to record a show on whichever channel airs it. Recording on an SD channel offers the HD simulcast instead.
- **TV guide**: a 7-day programme guide. Schedule and cancel recordings, record a series, search the week, and put your favourite channels first. The TV guide keeps the programmes that already aired today, and each day runs on to 3am. A +1 channel gets the listings of its main channel one hour later.
- **Watchlist**: **Add to watchlist** in search lists a show under **WATCHLIST** whenever it is in the TV guide. **Record when it appears** starts an any-channel series recording the first time the show is in the TV guide.
- **Recording options**: each show's page has the channels, how many episodes to keep, the start and finish padding, ad removal, and pause. Settings → RECORDING → Series rules lists every rule with where its episodes save.
- **Scheduled**: Recordings → Scheduled lists what records now, today, tomorrow, and later this week. On a wide screen, a timeline shows what each tuner records and warns when two recordings need more tuners than you have.
- **Optional ad removal**: [Comskip](https://www.kaashoek.com/comskip/) finds the ad breaks. **Detect** mode writes a `.edl` file that Kodi and Freetvarr's player skip. **Cut** mode copies the video across untouched (no re-encode) and keeps a `.orig` backup. Off by default; see [Ad removal](https://furey.github.io/freetvarr/guide/ad-removal).

### Your library

- **Series folders**: each series gets a folder under your media root, matched by name to an existing folder (even when the names are not identical), with a season template.
- **Library-ready filenames**: `Show - S01E02 - Title.ts`, or `Show - YYYY-MM-DD - Title.ts` when the TV guide gave no episode number.
- **Shows, one-offs, and films**: a programme counts as a series when it has a series recording, you recorded it on two or more days, or the TV guide numbers its episodes or seasons. A one-off goes to its own folder for a separate library. A film goes to the movies folder as `Title (Year)` when you set one. **Move to Shows** and **Move to One-offs** correct a wrong guess and move the files.
- **Hardlink imports**: when Freetvarr sees the recordings folder and the media library through one mount, the import is a hardlink. A hardlink is instant and uses no extra disk space. Across mounts, the import is a copy.
- **Short-file detection**: an import more than `1MB` short of what TVHeadend reported stays `partial`, and the next sync (Freetvarr's regular check for new recordings) imports it again.
- **Remove after import**: once an episode is in your library (and the Plex refresh succeeds, if you use Plex), Freetvarr can delete the recording's file from TVHeadend.

### Watching

- **Main pages**: Home, Live TV, TV guide, Recordings, and Settings, on a tab bar on a phone and a rail on a wider screen.
- **Home**: highlights such as the episode to carry on with, a new episode, and what records now; then rows for **For you**, new recordings, what is on now, and what records tonight.
- **For you**: suggestions from the next week of the TV guide, worked out on your own computer from what you record and watch ([For you](https://furey.github.io/freetvarr/guide/for-you)).
- **Live TV in the browser**: watch any channel on a TV, tablet, or phone. Freetvarr checks for a free tuner first and warns when a recording will need it within the hour. It converts channels a browser cannot play, in hardware through [VAAPI](https://github.com/intel/libva) (the Linux interface to the graphics chip's video encoder) when the host has it.
- **Player**: pause and rewind live TV for `30` minutes by default (set `LIVE_TV_BUFFER_MINUTES` for more), **Start over** a programme, and **Go live** to return to now. Recordings resume where you stopped, and **Skip ad** jumps past a detected ad break. **Captions** shows the Teletext subtitles of the broadcast. A Miniplayer keeps playing while you browse, and Multiview shows up to four live channels at once. From Safari on an iPhone, **AirPlay** sends live TV or a recording to an Apple TV ([AirPlay](https://furey.github.io/freetvarr/guide/player#airplay)).
- **Watch on your TV**: Settings → WATCHING → **Watch on TV** makes a TVHeadend login for TV apps and shows each address to copy, so a TV app such as Jellyfin or Kodi plays live TV on the TV itself ([TV apps](https://furey.github.io/freetvarr/guide/tv-apps)).
- **Search**: each page header has **Search**, which finds a show by its title, a nickname, its initials, or a close spelling.

### Plex, Sonarr, and Radarr

- **Plex refresh**: Freetvarr refreshes the Plex library section after every sync that imported something. With no Plex yet, the Docker Compose file can run one (`COMPOSE_PROFILES=plex`), and setup creates its TV, one-off, and movie libraries.
- **Watched sync**: watched, unwatched, and resume points move both ways between Plex and Freetvarr. The check runs after each sync, a few seconds after you watch or mark something, and once a day over every Plex item ([Watched state](https://furey.github.io/freetvarr/guide/plex#watched-state)).
- **Your whole library**: when Plex is connected, Recordings also lists the Plex episodes and films that Freetvarr did not record, such as Sonarr and Radarr downloads ([Your whole library](https://furey.github.io/freetvarr/guide/plex#your-whole-library)).
- **Delete**: a delete removes the episode from your library and its recording from TVHeadend, then refreshes Plex. A dialog lists what it deletes, with the size, before anything changes.
- **Sonarr and Radarr**: with a connection, a delete of a downloaded file goes through Sonarr or Radarr, after Freetvarr stops monitoring it. Without a connection, Freetvarr leaves their files alone. An episode with two versions offers **Both**, **Recording**, or the downloaded copy.

### Running it

- **Setup wizard**: scans for channels and sets up the TV guide, folders, and Plex. If Freetvarr installed TVHeadend for you, setup also creates the admin and Freetvarr logins and closes TVHeadend's open access. Settings → SYSTEM → Setup shows what it saved.
- **Activity**: Settings → SYSTEM → Activity has a **Now** tab with running jobs, recordings in progress, watching sessions, and what runs next. The **Syncs** tab holds the sync history. Press a job to see its steps and log.
- **Health**: Settings → SYSTEM → Health checks TVHeadend, the TV guide, the folders, Plex, and live TV, with the fix and a docs link for each problem. A dot on the Settings icon shows when a check fails.
- **Scheduled and manual sync**: Freetvarr checks for finished recordings every `15` minutes, `30` minutes (the default), hour, or on your own cron expression. It also syncs about a minute after a recording finishes. **Sync now** runs a sync at once.
- **Phone-friendly UI**: every page works on a phone. Add Freetvarr to the Home Screen to open it full screen from its own icon.
- **Sign-in**: an optional household password in Settings → SYSTEM → **Sign-in**, off by default. Tailscale Serve, Authelia, or Authentik can sign people in instead, and an API key serves apps ([Sign-in](https://furey.github.io/freetvarr/guide/sign-in)).
- **Reset**: **Reset Freetvarr** under Settings → DANGER ZONE deletes Freetvarr's settings, series, list of recordings, and sync history, then returns to setup. Your video files and TVHeadend stay as they are.
- **Docker containers**: Freetvarr ([SQLite](https://www.sqlite.org)-backed) and TVHeadend each run in their own Docker container. A short-lived `init` container creates the folders first, then exits. Plex is an optional third container. Once configured, Freetvarr needs only TVHeadend and the recordings folder; Plex and the online lookups (artwork, ratings) are optional.

## Regions

Freetvarr should work anywhere TVHeadend does. It talks only to TVHeadend's HTTP API and the recordings folder, so TVHeadend handles the broadcast standard: DVB-T/T2 (Australia, New Zealand, UK, Europe), DVB-C and DVB-S, ATSC (US and Canada), and ISDB-T.

These differ by country, and all of them are TVHeadend settings:

- the tuner model (a DVB-T tuner in Australia or the UK, an ATSC one in the US);
- the TV guide source (a free [XMLTV](https://wiki.xmltv.org/) feed in Australia and New Zealand, over-the-air Freeview EIT (guide data in the broadcast) in the UK, [Schedules Direct](https://www.schedulesdirect.org/) in the US);
- the mux scan list (a mux is one broadcast frequency).

> [!NOTE]<br>
> The docs use Australian values in their examples, because that is where the author lives. Swap the time zone, the mux list, the TV guide source, and the tuner model for your own region's. The bundled `comskip.ini` and the HD/SD channel aliases are tuned for Australian channels but do no harm elsewhere.

## Plex DVR

If you already have a Plex Pass, Plex's own Live TV & DVR may be all you need, and that is a fine choice. It records from a network tuner straight into your Plex library, with series recording, padding, ad skipping, and live TV in every Plex app. In Australia it uses Plex's own guide (a "Freeview" lineup for your region) or an XMLTV guide feed such as [i.mjh.nz](https://i.mjh.nz/au/).

If you don't have a Plex Pass, compare its price (`A$110` a year, or `A$1,190` lifetime, in October 2026) with a free setup. Freetvarr and the TVHeadend it installs cost nothing, play live TV in any browser, and keep the Teletext captions Australian channels send. [Plex DVR instead](https://furey.github.io/freetvarr/guide/plex-dvr) has the full comparison and a setup guide.

## Without Freetvarr

TVHeadend on its own covers most of the job. Its web interface has a TV guide, one-off and series recording with padding and duplicate detection, and a filename template that can write library-ready paths (`$t/Season $s/$t - S$sE$e.$x`). Its DVR post-processor hook can run a script that calls Plex's refresh URL or comskip. If that is enough, use it and skip Freetvarr.

Freetvarr adds the parts TVHeadend leaves to you:

- a TV guide, Home page, and player that work on a phone;
- a page for each show, with watched marks that match Plex;
- series folders matched to the folders your library already has;
- the Plex refresh, and removal from TVHeadend once the episode is safely in your library;
- the comskip detect and cut pipeline, with a verified swap and `.orig` rollback;
- live progress and a job history you can read.

## Out of scope

- **An indexer**: Freetvarr does not search the internet for content. It works with the recordings TVHeadend makes, and with the Plex library you already have. Sonarr and Radarr connect only so that a delete goes through them.
- **A tuner**: TVHeadend drives the hardware, scans the muxes, and writes the files. Freetvarr talks to TVHeadend's HTTP API and never touches the tuner.
- **User accounts**: Freetvarr has one optional household password, with no users or roles ([Sign-in](https://furey.github.io/freetvarr/guide/sign-in)). Do not expose it to the internet without a sign-in in front (see [Security](#security)).
- **A converter**: files arrive from TVHeadend as `.ts` (the raw broadcast format) and stay `.ts`, unless **Save as MKV with chapters** is on (it copies the picture and sound into an `.mkv` file with no re-encoding). Only the live TV player re-encodes, and only what it streams to the browser. Add [Tdarr](https://home.tdarr.io/) or similar afterwards if you need to re-encode.
- **A notifier**: there is no Discord, ntfy, or push integration. **Add to watchlist** adds a show to a list in the app; it sends no message.

> [!IMPORTANT]<br>
> Tested against TVHeadend `4.3` fed by an HDHomeRun Flex Quatro, with Plex Media Server. Other tuners and TVHeadend versions are unverified.

## Background

The author first wrote [Fetcharr](https://github.com/furey/fetcharr), which copied Fetch TV recordings into Plex. When Fetch announced its Gen 3 Extended Service Levy, the author bought an HDHomeRun and replaced Fetcharr's Fetch parts with TVHeadend, one at a time, until it worked. That became Freetvarr. Only then did the author notice that a Plex Pass already includes [Plex DVR](https://furey.github.io/freetvarr/guide/plex-dvr).

Plex DVR, FlexPass, or another project might suit you better, and that is fine. The author has written software for 20 years and builds Freetvarr for fun, and it does what the author needs. It is shared in case it helps someone. Use it, clone it, or point your own AI agent at it and make it yours. Nothing is for sale.

If you ran Fetcharr, see [From Fetcharr](https://furey.github.io/freetvarr/guide/from-fetcharr).

## Configuration

The TVHeadend URL and login, the Plex token, the Sonarr and Radarr connections, and the storage paths are runtime settings. Set them in Freetvarr's Settings in a browser, not in the `.env`. Every value in the `.env` is optional, and it carries only deploy-level settings:

| Variable                    | Purpose                                                                                                                                       |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUID`/`PGID`               | UID and GID to run as (default `1000`); use your own user (`id -u` and `id -g`). Both Docker containers use the same pair                     |
| `CONFIG_PATH`               | Host folder for both Docker containers' config (default `./config`); Freetvarr's database lives in `${CONFIG_PATH}/freetvarr`                 |
| `DATA_PATH`                 | Host folder (default `./data`) holding `recordings/` (TVHeadend's output) and `media/` (your media library)                                   |
| `FREETVARR_PORT`            | Host port to serve on (default `3733`)                                                                                                        |
| `TZ`                        | IANA time zone (e.g. `Australia/Sydney`). Pre-fills Freetvarr's time zone (a zone chosen in Settings wins), and applies to TVHeadend when set |
| `COMPOSE_PROFILES`          | `plex` adds the Plex service, for a host with no media server yet                                                                             |
| `PLEX_CLAIM`                | `plex` profile only. The claim code from `https://plex.tv/claim` (expires after 4 minutes)                                                    |
| `PLEX_PREFS_PATH`           | Path to Plex's `Preferences.xml`, used by **Auto-detect token**, for a Plex on this host that the `plex` profile did not start                |
| `SONARR_CONFIG_PATH`        | Path to Sonarr's `config.xml`, mounted read-only so Freetvarr can read Sonarr's API key                                                       |
| `RADARR_CONFIG_PATH`        | Path to Radarr's `config.xml`, mounted read-only so Freetvarr can read Radarr's API key                                                       |
| `TVH_URL`                   | Fixes the address **Auto-discover TVHeadend** offers; omit to let Freetvarr probe port `9981` on the host                                     |
| `LIVE_TV_MAX_SESSIONS`      | The most live streams the player plays at once. Unset, Freetvarr measures the computer and sets the default                                   |
| `MOVIES_ROOT`               | The default folder for films with no series folder, e.g. `/data/media/movies`; empty sends them to the one-off folder                         |
| `FREETVARR_ALLOWED_HOSTS`   | Extra names Freetvarr answers to, separated by commas, e.g. `freetvarr.example.com`                                                           |
| `FREETVARR_LOGIN`           | `off` turns [Sign-in](https://furey.github.io/freetvarr/guide/sign-in) off and keeps the password, e.g. when you forgot it                    |
| `FREETVARR_TRUSTED_PROXIES` | Addresses of sign-in proxies on other computers, separated by commas, e.g. `192.168.1.20`                                                     |
| `CSRF_SECRET`               | Override. Freetvarr otherwise generates a secret on first start and saves it to `${CONFIG_PATH}/freetvarr/csrf-secret`                        |

After a change, run `docker compose up -d` in the `freetvarr` folder to restart the Docker containers. [Configuration](https://furey.github.io/freetvarr/guide/configuration) covers every variable, the folders under `DATA_PATH`, and the live TV settings.

Freetvarr keeps two settings for one folder: `recordings_root` is where Freetvarr sees TVHeadend's files, and `tvh_recordings_path` is the path TVHeadend reports. In the example Docker Compose file, TVHeadend sees the folder at `/recordings` and Freetvarr at `/data/recordings`. Freetvarr rewrites the one prefix to the other. The full environment reference is in [`docs/DEEP_DIVE.md`](docs/DEEP_DIVE.md#full-environment-reference).

**Ad removal** lives in Settings, not in the `.env`. Turn it on in Settings → RECORDING → Ad removal (off by default), then pick a mode for each series in Settings → RECORDING → Series rules. Freetvarr ships a `comskip.ini` tuned for Australian free-to-air, the author's own channels. To override it, put your own `comskip.ini` in the `/config` bind mount (a folder on the host that the container reads).

<p align="center">
  <img src="https://furey.github.io/freetvarr/img/screenshot-settings.png" alt="Settings → RECORDING → Media library" width="100%"/>
  <br/><em>Media library (Settings → RECORDING)</em>
</p>

## Security

Freetvarr asks for no password until you turn on [Sign-in](https://furey.github.io/freetvarr/guide/sign-in) (one household password, off by default). Without it, anyone who can reach the port can see everything and change settings, including the TVHeadend, Sonarr, and Radarr credentials it holds. CSRF protection (blocks forged requests from other sites), rate limiting, a strict CSP (a browser rule that limits which scripts run), and `noindex` headers are in place, but the design assumes a home network you trust. Do not port-forward it, and do not put it on the internet without a sign-in in front. To reach it away from home, use a private network such as Tailscale, which can also give Freetvarr an HTTPS address ([Away from home](https://furey.github.io/freetvarr/guide/away-from-home)). [`docs/DEEP_DIVE.md`](docs/DEEP_DIVE.md#security-model) covers the supply-chain hardening and the HTTP security headers. [SECURITY.md](SECURITY.md) covers vulnerability reporting and the accepted residual risks.

## Technical deep dive

[`docs/DEEP_DIVE.md`](docs/DEEP_DIVE.md) holds the architecture diagrams, the TVHeadend API surface, the import state machine, the ad-removal pipeline, the full environment reference, Docker deployment, the security model, and local development. The [documentation site](https://furey.github.io/freetvarr/deep-dive) shows the same page.

## Troubleshooting

- [Troubleshooting overview](#troubleshooting-overview)
- [`TEST CONNECTION` failure](#test-connection-failure)
- [No tuner found](#no-tuner-found)
- [`skipped` recordings](#skipped-recordings)
- [`partial` recordings](#partial-recordings)
- [Slow imports](#slow-imports)
- [Permission errors](#permission-errors)
- [Empty or thin guide](#empty-or-thin-guide)
- [Wrong ad cuts](#wrong-ad-cuts)
- [Wrong timestamps](#wrong-timestamps)

### Troubleshooting overview

The [troubleshooting guide](https://furey.github.io/freetvarr/guide/troubleshooting) has the full list, keyed by symptom. The common snags are below.

### `TEST CONNECTION` failure

- Under host networking, neither Docker container is on a Docker bridge network, so container names do not resolve. Use `http://<host-ip>:9981`, not `http://tvheadend:9981`.
- `HTTP 401` with no username means TVHeadend wants a login. `HTTP 403` means a wrong password, an allowed-networks prefix that leaves out the host, or a missing right.
- In TVHeadend's web interface, check that the access entry has Admin, Streaming, and Video recorder rights. TVHeadend evaluates access entries from the top of the list down.

### No tuner found

- The TVHeadend Docker container must run with host networking (the example Docker Compose file does this). Network tuner discovery broadcasts do not cross Docker's private network.
- On a Mac, Docker Desktop and OrbStack cannot find a network tuner on their own. In the Channels step of setup, press **Enter the tuner's address** and enter the tuner's IP address.
- On any tuner, open Configuration → DVB Inputs → TV adapters in TVHeadend's web interface. An empty list means TVHeadend sees no tuner: check the USB passthrough, the driver, or the SAT>IP/IPTV settings.

### `skipped` recordings

- TVHeadend has no finished file yet (post-recording padding keeps a recording open for up to ten minutes), or it reported a path outside the recordings folder Freetvarr can see. Press the row for the full error and the fix.

### `partial` recordings

- The imported file came up more than `1MB` short of what TVHeadend reported. The next sync imports the file again. If it stays short, the source is short; a weak signal usually causes data errors in TVHeadend's entry.

### Slow imports

- A progress bar means Freetvarr copies the file, because the recordings folder and the media library are on separate mounts or disks. Put both under one mount on one disk, and the copy becomes a hardlink ([One shared mount](https://furey.github.io/freetvarr/guide/configuration#one-shared-mount)).

### Permission errors

- Set `PUID`/`PGID` to match the owner of the bind-mounted host folders, and use the same pair for both Docker containers. Freetvarr hardlinks and deletes files TVHeadend created.

### Empty or thin guide

- Without an XMLTV feed, you get only what the broadcast signal carries. [TVHeadend by hand](https://furey.github.io/freetvarr/guide/tvheadend-by-hand) covers a free Australian feed and the sources for other countries.
- After you install a grabber script, restart TVHeadend (`docker compose restart tvheadend`). TVHeadend looks for grabbers at startup only.

### Wrong ad cuts

- Comskip's accuracy varies by channel. Set the series to **Detect** mode first, and check the breaks in the recording log before you switch to **Cut**.
- A scan uses a lot of CPU: allow about 30 minutes per 75-minute recording on a dual-core Celeron.
- Cuts fall on the nearest keyframe, so a second or two either side of a break is normal. To recover a bad cut, rename the `<file>.ts.orig` backup back.

### Wrong timestamps

- Choose your time zone in Settings → SYSTEM → Schedule. Freetvarr shows every timestamp in that zone, whatever device you browse from. A `TZ` in your `.env` only pre-fills the zone.

## Disclaimer

This project:

- Is licensed under the [GNU GPLv3 License](./LICENSE).
- Is not affiliated with or endorsed by [SiliconDust](https://www.silicondust.com/), TVHeadend, Plex, Sonarr, Radarr, or Fetch TV.
- Shows titles and artwork in its screenshots and videos that belong to their owners and appear for demonstration only. It is not affiliated with any broadcaster, studio, or Fetch TV. This product uses the [TMDB](https://www.themoviedb.org) API but is not endorsed or certified by TMDB.
- Began as a fork of [Fetcharr](https://github.com/furey/fetcharr), with the Fetch TV backend replaced by TVHeadend.
- Is written with the assistance of AI and may contain errors.
- Is intended for educational and experimental purposes only.
- Is provided as-is with no warranty; use at your own risk.

## Contributing

If you hit a problem or want to compare notes, start a thread in [Discussions](https://github.com/furey/freetvarr/discussions).

## Support

To support the author's work on this project:

[Buy Me a Coffee](https://www.buymeacoffee.com/furey) | [GitHub Sponsorship](https://github.com/sponsors/furey)

## Licence

GPL-3.0-or-later. See [LICENSE](LICENSE).
