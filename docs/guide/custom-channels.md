---
title: Custom channels
description: >-
  Make your own 24/7 channels from your video files with ErsatzTV, add them to
  TVHeadend, and watch them in Freetvarr beside your free-to-air channels.
---

# Custom channels

[ErsatzTV](https://ersatztv.org/) is a free, self-hosted app that makes TV channels from your own video files. You pick the videos, set a schedule, and ErsatzTV plays them as a live channel, all day, with a TV guide. A 90s music video channel with old Australian ads between the clips is one example.

[TVHeadend](https://tvheadend.org/) reads ErsatzTV channels from an [M3U](https://en.wikipedia.org/wiki/M3U) playlist address, the same way it reads any internet TV (IPTV) source. Freetvarr reads its channels from TVHeadend, so an ErsatzTV channel then shows in Freetvarr's Live TV and TV guide beside your free-to-air channels.

> [!NOTE]<br>
> ErsatzTV is a separate open-source project. Freetvarr does not install, control, or support it. This page was tested with ErsatzTV `v26.14.0` and the [linuxserver TVHeadend image](https://docs.linuxserver.io/images/docker-tvheadend/). ErsatzTV's own [documentation](https://ersatztv.org/docs/) is the reference for everything inside ErsatzTV.

## When to use it

Use ErsatzTV when you want a channel that no broadcaster makes, for example:

- A music video channel from the clips you own.
- A channel that plays one show from start to end, around the clock.
- A retro channel with old ads or station idents between programmes.

ErsatzTV does not record or add free-to-air channels. If you only want to watch your own files on demand, a media player app (e.g. [Plex](/guide/plex), [Jellyfin](/guide/jellyfin-and-kodi)) is simpler.

## Before you start

Before you start, you need:

- Freetvarr and TVHeadend running from the example Docker Compose file ([Getting started](/guide/getting-started)).
- A Linux computer or NAS for ErsatzTV. The ErsatzTV [Docker install page](https://ersatztv.org/docs/installation/docker) supports Docker on Linux only, not on Windows or macOS.
- Some video files. [Video from archive.org](#video-from-archive-org) explains one free source.
- The IP address of the computer. This page writes it as `192.168.1.10`.

Make a folder for the videos in your data folder, so the Docker container does not create it with root ownership. In the folder that holds Freetvarr's Docker Compose file, run:

```sh
mkdir -p data/ersatztv
```

## Install ErsatzTV

ErsatzTV runs as its own Docker container beside Freetvarr. Add it with a [Docker Compose](https://docs.docker.com/compose/) override file, which Docker Compose reads together with the main file.

1. In the folder that holds Freetvarr's Docker Compose file, create `docker-compose.override.yml` with the content below. If the file exists already (e.g. for [hardware transcoding](/guide/hardware-requirements#hardware-transcoding)), add the two services under its `services:` line.

   ```yaml
   services:
     ersatztv:
       image: ghcr.io/ersatztv/legacy:latest
       container_name: ersatztv
       restart: unless-stopped
       environment:
         - TZ
       ports:
         - "8409:8409"
       devices:
         - /dev/dri:/dev/dri
       volumes:
         - ${CONFIG_PATH:-./config}/ersatztv:/config
         - ${DATA_PATH:-./data}/ersatztv:/media:ro
       tmpfs:
         - /transcode

     ersatztv-guide:
       image: curlimages/curl:latest
       container_name: ersatztv-guide
       restart: unless-stopped
       user: "${PUID:-1000}:${PGID:-1000}"
       volumes:
         - ${CONFIG_PATH:-./config}/tvheadend:/tvheadend
       entrypoint:
         - sh
         - -c
         - >-
           while true; do
           curl -fsS --create-dirs -o /tvheadend/data/ersatztv.xml.tmp http://192.168.1.10:8409/iptv/xmltv.xml &&
           mv /tvheadend/data/ersatztv.xml.tmp /tvheadend/data/ersatztv.xml;
           sleep 3600; done
   ```

2. Replace `192.168.1.10` with the IP address of your computer.
3. Remove the `devices:` lines if the computer has no `/dev/dri` folder. ErsatzTV then encodes video in software, which uses much more CPU.
4. Run `docker compose up -d` to download the Docker images and start the two containers.
5. Open `http://192.168.1.10:8409` in a browser. The ErsatzTV web interface opens.

The `ersatztv` service is ErsatzTV itself. It stores its settings in `config/ersatztv` and reads videos from `data/ersatztv`, which it sees as `/media`. If your `.env` sets `CONFIG_PATH` or `DATA_PATH`, the folders are under those paths instead ([Configuration](/guide/configuration)). Port `8409` is ErsatzTV's web interface and its stream address. The `tmpfs` line keeps ErsatzTV's temporary video files in memory.

The `ersatztv-guide` service copies ErsatzTV's TV guide into TVHeadend's config folder once an hour, as `data/ersatztv.xml`. [Add the TV guide](#add-the-tv-guide) explains why TVHeadend reads it from a file.

### Hardware encoding

ErsatzTV encodes every channel as it plays. On an Intel computer or NAS, the graphics chip can do this through [VAAPI](https://github.com/intel/libva) (the Linux video encoding interface), which keeps the CPU free. The `devices:` lines above give ErsatzTV the graphics chip. Then turn it on in ErsatzTV:

1. Open **FFmpeg Profiles** in the ErsatzTV menu.
2. Open the profile your channel uses (`1920x1080 x264 aac` is the default).
3. Set **Hardware Acceleration** to **Vaapi**.
4. Leave **VAAPI Driver** on **Default**. Pick `iHD` or `i965` (the two Intel drivers) only if the default fails.
5. Set **VAAPI Device** to `/dev/dri/renderD128`.
6. Save the profile.

ErsatzTV shows `(unavailable)` beside an option it cannot use on this computer. **Support → Troubleshooting** in ErsatzTV helps when hardware encoding fails.

## Build a channel

An ErsatzTV channel needs these parts, made in this order:

- **Library**: a folder of videos that ErsatzTV scans.
- **Collection**: a list of videos picked from the library.
- **Schedule**: the order ErsatzTV plays one or more collections in.
- **Channel**: the channel number and name that TVHeadend sees.
- **Playout**: the link that puts a schedule on a channel.

This example makes a music video channel from one folder.

### Library

1. Copy your videos into `data/ersatztv/music-videos`.
2. In ErsatzTV, open **Media Sources → Local**.
3. Press the pencil beside **Other Videos**.
4. In **Path**, enter `/media/music-videos`, then press **ADD PATH**.
5. Press **SAVE LOCAL LIBRARY**. ErsatzTV scans the folder.

The **Other Videos** library needs no online match, so each file keeps its file name as its title. ErsatzTV also has **Music Videos**, **Movies**, and **Shows** libraries, which read titles and artwork from files beside each video ([Local media](https://ersatztv.org/docs/media/local/)). ErsatzTV can also read a [Plex](https://ersatztv.org/docs/media/plex), [Jellyfin](https://ersatztv.org/docs/media/jellyfin), or [Emby](https://ersatztv.org/docs/media/emby) library instead of a folder.

### Collection

1. Open **Media → Other Videos**. The scanned videos show.
2. Select the videos. **Select All** selects every video on the page; on a narrow screen it is in the menu (three dots) at the top right.
3. Press **Add To Collection** (also in that menu on a narrow screen).
4. Leave **Collection** on **(New Collection)**, enter a name in **New Collection Name** (e.g. `Music videos`), and press **ADD TO COLLECTION**.

ErsatzTV also has **Smart Collections** (a saved search that updates as you add files) and **Multi Collections** (a group of collections), under **Lists** ([Collections](https://ersatztv.org/docs/collections/)).

### Schedule

1. Open **Scheduling → Schedules** and press **ADD SCHEDULE**.
2. Enter a **Name** (e.g. `Music videos all day`) and press **ADD SCHEDULE**. The schedule items page opens.
3. Press **ADD SCHEDULE ITEM**.
4. In **Collection**, type part of the collection name and pick it.
5. Leave **Playback Order** on **Shuffle**, or pick another order.
6. Press **SAVE SCHEDULE ITEMS**.

A schedule with one item plays that collection again and again. Add more items to make a lineup, for example a film at a fixed time each night ([Schedule items](https://ersatztv.org/docs/scheduling/classic/items)).

### Channel

1. Open **Channels** and press **ADD CHANNEL**.
2. Set **Number** to a number that no free-to-air channel uses where you live (e.g. `900`). [Channel numbers](#channel-numbers) says why.
3. Enter a **Name** (e.g. `90s Music Videos`).
4. Leave **Streaming Mode** on **MPEG-TS**. TVHeadend reads this mode.
5. Press **ADD CHANNEL**.

ErsatzTV makes a channel called `ErsatzTV`, number `1`, when it first starts. It has no playout, so delete it from **Channels**, or it shows in TVHeadend as a channel that plays nothing.

### Playout

1. Open **Scheduling → Playouts**.
2. Press **ADD PLAYOUT**, then **Classic Schedule**.
3. Pick your channel in **Channel** and your schedule in **Classic Schedule**.
4. Press **ADD PLAYOUT**.

ErsatzTV now builds the channel's lineup and its TV guide. To check it, press **M3U** at the top right of ErsatzTV. The playlist lists each channel and its stream address, `http://192.168.1.10:8409/iptv/channel/900.ts`.

### Filler

Filler is a short video that ErsatzTV plays around the main videos, such as an old ad, a station ident, or a test pattern. It is optional.

1. Make a collection of the filler videos, as in [Collection](#collection).
2. Open **Lists → Filler Presets** and press **ADD FILLER PRESET**.
3. Enter a **Name**, pick a **Kind**, and pick the filler collection in **Collection**.
4. Press **ADD FILLER PRESET**.
5. Open your schedule's items and pick the preset in the matching field under **Schedule Item Filler**, then press **SAVE SCHEDULE ITEMS**.

The kinds are:

| Kind      | When it plays                                                                |
| --------- | ---------------------------------------------------------------------------- |
| Pre-Roll  | Before each video                                                            |
| Mid-Roll  | At the chapter marks inside a video                                          |
| Post-Roll | After each video                                                             |
| Tail      | After the schedule item ends, until the next one starts                      |
| Fallback  | Looped and cut to fill any gap that is left, so the channel never goes blank |

A channel can also have its own **Fallback Filler**, set on the channel. ErsatzTV's [Filler](https://ersatztv.org/docs/lists/filler/) page explains each **Mode** (count, duration, or pad to a round time).

## Add the channels to TVHeadend

TVHeadend reads ErsatzTV's playlist as an IPTV network ([TVHeadend documentation](https://docs.tvheadend.org/)). Each ErsatzTV channel becomes a mux (one stream in TVHeadend), then a service, then a channel.

1. In TVHeadend's web interface, open **Configuration → DVB Inputs → Networks**.
2. Press **Add**, and set **Type** to **IPTV Automatic Network**.
3. Tick **Enabled**.
4. Enter a **Network name** (e.g. `ErsatzTV`).
5. Set **URL** to `http://192.168.1.10:8409/iptv/channels.m3u`, with your computer's IP address.
6. Set **Maximum # input streams** to the number of ErsatzTV channels you want to watch or record at once (e.g. `2`).
7. Press **Create**.

TVHeadend downloads the playlist and scans each stream. The **Muxes** tab shows one mux for each ErsatzTV channel. When **Scan result** says `OK` for each, open the **Services** tab.

1. Select the ErsatzTV services: click the first row, then Ctrl-click (Cmd-click on a Mac) each other row. The **Network** column shows the network name you entered.
2. Press **Map services**, then **Map selected services**.
3. Press **Map services** in the dialog.

The channels now show in **Configuration → Channel/EPG → Channels**, with ErsatzTV's channel numbers, names, and logos. Use **Map selected services**, not **Map all services**, so TVHeadend does not also map services from your aerial that you left unmapped on purpose.

If a mux shows `FAIL`, ErsatzTV was slow to start that stream. Select the mux in the **Muxes** tab and set **Scan status** to `PEND` to scan it again (or press **Force Scan** on the network). When you add a channel in ErsatzTV later, TVHeadend finds it at its next playlist download, then scan and map its service the same way.

Use the computer's IP address in the URL, not `localhost` or a container name. The playlist repeats the address you used for every stream and logo, and TVHeadend and Freetvarr must both reach it.

### Channel numbers

Freetvarr's **Guide** setup step links a guide channel to a TV channel by its channel number first, then by its name. TVHeadend also links guide channels by number or name when a channel has none. If an ErsatzTV channel has the number of a free-to-air channel (e.g. `2`, which is ABC TV in Australia), it can get that channel's listings. Give ErsatzTV channels a number range your free-to-air channels do not use, such as `900` and up.

## Add the TV guide

TVHeadend reads [XMLTV](https://wiki.xmltv.org/) (a TV guide file format) through grabbers, small programs that each fetch one guide. Freetvarr's [Guide](/guide/tvheadend-by-hand#_6-load-the-xmltv-guide) setup uses the **XMLTV URL grabber** for your free-to-air guide, and that grabber reads only one address. So ErsatzTV's guide goes through the **XML file grabber** instead, which reads every `.xml` file in TVHeadend's `data` folder. The `ersatztv-guide` service in [Install ErsatzTV](#install-ersatztv) keeps that file up to date.

1. In TVHeadend's web interface, open **Configuration → Channel/EPG → EPG Grabber Modules**.
2. Select **Internal: XMLTV: XML file grabber** and tick **Enabled**. Leave **Extra arguments** empty.
3. Press **Save**.
4. Open **Configuration → Channel/EPG → EPG Grabber** and check that **Cron multi-line** has at least one line (e.g. `0 4 * * *` for 4am daily). TVHeadend runs all its internal grabbers on this schedule.
5. Press **Re-run internal EPG grabbers**.
6. Wait a minute, then press **Re-run internal EPG grabbers** again.

The first run finds the guide channels and links each to its TV channel by the channel ID in ErsatzTV's playlist. The second run loads the programmes. TVHeadend's log (**Status → Log**) shows `tv_grab_file: broadcasts tot=` with the number of programmes. Check the result in TVHeadend's **Electronic Program Guide** tab.

The listings come from ErsatzTV, so each video shows as a programme with its own title and times. ErsatzTV builds the guide only for channels that have a playout.

If you do not use Freetvarr's guide setup, the **XMLTV URL grabber** is free. In that case, set its **Extra arguments** to `http://192.168.1.10:8409/iptv/xmltv.xml` and leave out the `ersatztv-guide` service.

## In Freetvarr

Freetvarr shows every enabled TVHeadend channel, so the ErsatzTV channels need no setup in Freetvarr:

- **Live TV**: each ErsatzTV channel has its own row and plays like any other channel ([Live TV](/guide/live-tv)).
- **TV guide**: each channel has a row with ErsatzTV's listings. A channel with no listings has an empty row in the TV guide and shows `No guide data` in Live TV.
- **Recording**: Freetvarr records a programme from the TV guide, so it can record an ErsatzTV programme once the channel has listings ([Recording a programme](/guide/tv-guide#recording-a-programme)). A channel with no listings plays, but cannot record.
- **Hiding**: to hide ErsatzTV channels, press **Channels** in the TV guide and turn them off under **All channels** ([Favourites](/guide/tv-guide#favourites)).

An ErsatzTV channel has no captions in Freetvarr. Freetvarr shows captions only from the Teletext captions that free-to-air channels send ([Captions](/guide/live-tv#captions)).

## Video from archive.org

The [Internet Archive](https://archive.org/) (archive.org) holds a large free library of old films, ads, and TV. Some of it is in the public domain or has an open licence that allows reuse. Much of it does not.

> [!WARNING]<br>
> Many archive.org uploads are not public domain, even in collections with "public domain" in their description. Check the licence of each item before you download it, and keep the channel for your own personal use.

Each item has a licence field, `licenseurl`. A value with `publicdomain` in it (e.g. `http://creativecommons.org/licenses/publicdomain/`) marks the item as public domain. Another Creative Commons address is an open licence with conditions, such as credit to the creator or no commercial use; follow them. An item with no licence field has no stated permission. These collections are a place to start:

| Collection                                                                   | What it holds                                                               |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| [Prelinger Archives](https://archive.org/details/prelinger)                  | Ads, educational, and industrial films; some items are marked public domain |
| [Prelinger commercials](https://archive.org/details/prelinger_commercials)   | TV and cinema ads from the Prelinger Archives                               |
| [Classic TV commercials](https://archive.org/details/classic_tv_commercials) | TV ads uploaded by users; most items have no licence field                  |

The `ia` command-line tool ([internetarchive](https://archive.org/developers/internetarchive/)) searches and downloads items. It needs Python. Install it with [pipx](https://pipx.pypa.io/):

```sh
pipx install internetarchive
```

Search and download need no archive.org account. To list the Prelinger items that are marked public domain, run:

```sh
ia search 'collection:prelinger AND licenseurl:*publicdomain*' --itemlist > items.txt
```

Each line of `items.txt` is an item identifier, the last part of the item's address (e.g. `122Eyes1950` for `https://archive.org/details/122Eyes1950`). To see an item's title and licence, run:

```sh
ia metadata 122Eyes1950
```

To download the item's MP4 files into a folder named after the item, run:

```sh
ia download 122Eyes1950 --glob="*.mp4"
```

An item often has more than one MP4 copy (e.g. a small `_512kb.mp4` copy beside the full one). Add `--dry-run` to list the files first, then keep the copy you want. Move the files into a folder under `data/ersatztv`, and ErsatzTV finds them at its next library scan.

## Limits

- **CPU and graphics chip**: ErsatzTV encodes each channel while someone watches or records it. Freetvarr then encodes the stream again for your browser ([Video handling](/guide/live-tv#video-handling)). On a small NAS without hardware encoding, one channel can use most of the CPU.
- **Tuners**: an ErsatzTV channel uses no aerial tuner. It plays while all your aerial tuners are busy, and it does not take a tuner from your free-to-air channels ([Tuner budget](/guide/live-tv#tuner-budget)). The limit is **Maximum # input streams** on the IPTV network ([Add the channels to TVHeadend](#add-the-channels-to-tvheadend), step 6). When every stream is in use, TVHeadend refuses another ErsatzTV channel, and Freetvarr says why.
- **Third-party project**: ErsatzTV is a separate project, and Freetvarr does not control it. The project calls the current version ErsatzTV Legacy and is writing a replacement, [ErsatzTV Next](https://github.com/ErsatzTV/next). A future ErsatzTV release can change its menus, addresses, or Docker image. Freetvarr's own [Health](/guide/doctor) checks do not cover ErsatzTV.
- **Updates**: Docker pulls a new ErsatzTV image only when you run `docker compose pull` and `docker compose up -d`.
