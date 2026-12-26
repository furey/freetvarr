---
title: Custom channels
description: >-
  Make your own TV channel from your own videos with ErsatzTV, and watch it in
  Freetvarr beside your free-to-air channels.
---

# Custom channels

You can make a TV channel out of your own videos, such as 90s music clips with old ads between them, and watch it in Freetvarr beside the ABC. [ErsatzTV](https://ersatztv.org/) is a free app that plays your files as a channel around the clock, with its own TV guide. [TVHeadend](https://tvheadend.org/), the recorder behind Freetvarr, picks the channel up from there.

ErsatzTV is a separate project, so I can't fix problems in it. I tested these steps with version 26.14.0. The project calls that version Legacy and is working on [ErsatzTV Next](https://github.com/ErsatzTV/next), so its menus may change. Its [documentation](https://ersatztv.org/docs/) covers far more than the example here.

## Before you start

You need:

- Freetvarr and TVHeadend, installed as in [Getting started](/guide/getting-started).
- A Linux computer or a NAS. ErsatzTV doesn't support its Docker image on Windows or a Mac.
- A folder of videos.
- The IP address of the computer. The steps use `192.168.1.10`, so put yours in its place.

ErsatzTV converts the video for as long as someone is watching. On a small NAS with no graphics chip to help, one channel can take up most of the processor.

## Install ErsatzTV

1. In a terminal in the `freetvarr` folder, make a folder for the videos:

   ```sh
   mkdir -p data/ersatztv/music-videos
   ```

2. Copy your videos into that folder. (If you [moved `data`](/guide/configuration#compose-environment), make the `ersatztv/music-videos` folder there instead.)
3. In the `freetvarr` folder, create `docker-compose.override.yml` with this content. If you already have that file, add the two services under its `services:` line.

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

4. Change `192.168.1.10` to the IP address of your computer.
5. If the computer has no `/dev/dri` folder, delete the `devices:` line and the line under it.
6. Start both containers:

   ```sh
   docker compose up -d
   ```

7. Open `http://192.168.1.10:8409` in a browser.

Once an hour, the `ersatztv-guide` container copies ErsatzTV's TV guide into TVHeadend's folder.

If the computer has Intel graphics, use them for the converting. In ErsatzTV, open **FFmpeg Profiles** and edit the profile. Set **Hardware Acceleration** to **Vaapi** and **VAAPI Device** to `/dev/dri/renderD128`, then save.

## Build a channel

These steps make a music video channel that shuffles one folder.

1. Open **Media Sources → Local** and press the pencil beside **Other Videos**.
2. In **Path**, enter `/media/music-videos`. Press **ADD PATH**, then **SAVE LOCAL LIBRARY**.
3. Open **Media → Other Videos**. When your videos appear, press **Select All**, then **Add To Collection**. On a phone, both are in the menu at the top right.
4. Name the new collection `Music videos` and press **ADD TO COLLECTION**.
5. Open **Scheduling → Schedules** and press **ADD SCHEDULE**. Name it and press **ADD SCHEDULE** again.
6. Press **ADD SCHEDULE ITEM**, pick your collection in **Collection**, and leave **Playback Order** on **Shuffle**. Press **SAVE SCHEDULE ITEMS**.
7. Open **Channels** and press **ADD CHANNEL**. Set **Number** to `900`, enter a name, and leave **Streaming Mode** on **MPEG-TS**. Press **ADD CHANNEL**.
8. Open **Scheduling → Playouts** and press **ADD PLAYOUT**, then **Classic Schedule**. Pick your channel and your schedule, then press **ADD PLAYOUT**.
9. In **Channels**, delete the channel called `ErsatzTV`. ErsatzTV adds it at the start, and it plays nothing.

If you make more channels, number them from 900 up as well. Freetvarr and TVHeadend match TV listings by channel number, so a channel numbered 2 could end up with the ABC's listings.

To play old ads between the clips, see [Filler](https://ersatztv.org/docs/lists/filler/) in ErsatzTV's documentation. It can also use [your Plex library](https://ersatztv.org/docs/media/plex) in place of a folder.

## Add the channels to TVHeadend

1. Open TVHeadend at `http://192.168.1.10:9981` and go to **Configuration → DVB Inputs → Networks**.
2. Press **Add** and set **Type** to **IPTV Automatic Network**.
3. Tick **Enabled** and enter `ErsatzTV` as the **Network name**.
4. Set **URL** to `http://192.168.1.10:8409/iptv/channels.m3u`. Use the IP address here, not `localhost`.
5. Set **Maximum # input streams** to the number of your own channels you want to watch or record at once, for example `2`.
6. Press **Create**.
7. Open the **Muxes** tab and wait until **Scan result** says `OK` for each ErsatzTV channel.
8. Open the **Services** tab and select the ErsatzTV rows. Hold `Ctrl` (`Cmd` on a Mac) to select more than one.
9. Press **Map services → Map selected services**, then **Map services**.

Don't choose **Map all services**, because that also adds any free-to-air channels you'd left out.

If a scan says `FAIL`, ErsatzTV was probably slow to start. Select the row in **Muxes** and set **Scan status** to `PEND` to try again. When you make another channel later, TVHeadend finds it by itself, and you map it the same way.

## Add the TV guide

1. In TVHeadend, open **Configuration → Channel/EPG → EPG Grabber Modules**.
2. Select **Internal: XMLTV: XML file grabber**, tick **Enabled**, and press **Save**.
3. Open **Configuration → Channel/EPG → EPG Grabber** and check that **Cron multi-line** has a line in it, for example `0 4 * * *` for 4am every day.
4. Press **Re-run internal EPG grabbers**.
5. Wait a minute, then press it again. The first run finds the channels, and the second loads their programmes.

This is separate from the **XMLTV URL grabber**, which Freetvarr uses for your free-to-air guide. Leave that one as it is.

## In Freetvarr

The channel is now in [Live TV](/guide/live-tv) and the [TV guide](/guide/tv-guide), and you can record from it like any other. If it plays but has no programmes, you can't record from it yet, so check [the guide steps](#add-the-tv-guide). It won't have captions, because Freetvarr only shows the ones broadcasters send.

To hide it, press **Channels** in the TV guide and turn it off under **All channels**.

## Limits

Your own channels don't use an aerial tuner, so they play even when every tuner is busy. The limits are the **Maximum # input streams** you set in TVHeadend and how much video the computer can convert at once. ErsatzTV converts it first, and Freetvarr may convert it again for your browser ([hardware transcoding](/guide/hardware-requirements#hardware-transcoding)).

## Finding videos {#video-from-archive-org}

The [Internet Archive](https://archive.org/) has old films, ads and TV that you can download. The [Prelinger Archives](https://archive.org/details/prelinger) is a good place to start for ads and educational films, and some of it is marked as public domain.

> [!WARNING]<br>
> Many uploads on archive.org are not public domain, even in collections with "public domain" in their description. Check the licence of each item before you download it. An item with no licence has no stated permission. Keep the channel for your own personal use.
