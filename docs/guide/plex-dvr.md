---
title: Plex DVR instead
description: >-
  If you have a Plex Pass, Plex's own recorder may be all you need. How it
  compares with Freetvarr, what it costs, and how to set it up in Australia.
---

# Plex DVR instead

[Plex](https://www.plex.tv/) has its own recorder, called Live TV & DVR. With a network tuner such as an [HDHomeRun](https://www.silicondust.com/hdhomerun/), it records free-to-air TV straight into your Plex library.

> [!TIP]<br>
> If you already have a [Plex Pass](https://www.plex.tv/plex-pass/), Plex's paid plan, try this first. You may not need Freetvarr at all.

## How they compare {#comparison}

|                    | Plex DVR                                                                                                 | Freetvarr                                                                                |
| ------------------ | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Cost               | A Plex Pass to record                                                                                    | Free                                                                                     |
| Setup              | Quicker, all inside Plex                                                                                 | An hour or so, with some commands to type                                                |
| Recordings on TV   | In the Plex app                                                                                          | In Plex, Jellyfin or Kodi                                                                |
| Live TV on your TV | In the Plex app                                                                                          | In [Jellyfin or Kodi](/guide/tv-apps), or your tuner's own app                           |
| Live TV elsewhere  | In the Plex apps                                                                                         | In any browser                                                                           |
| Ads                | Marks them so you can skip, or deletes them for good                                                     | Marks them, or [cuts them](/guide/ad-removal) and keeps the original for a while         |
| Captions           | None from Australian channels on live TV                                                                 | On live TV in the browser, and kept in recordings                                        |
| Tuners             | The ones on [Plex's list](https://support.plex.tv/articles/225877427-supported-dvr-tuners-and-antennas/) | Anything [TVHeadend](https://tvheadend.org/) can use, including satellite over a network |
| Away from home     | Works with a Plex Pass                                                                                   | Needs [a private network such as Tailscale](/guide/away-from-home)                       |

Either way you need a TV tuner and a computer that stays on. For live TV, that computer also has to be quick enough to convert video as you watch.

Some people on the Plex forum have [missed recordings after a Plex update](https://forums.plex.tv/t/dvr-fails-after-update/916861). Freetvarr records with TVHeadend, so a problem in Plex doesn't stop it.

## What it costs {#cost}

Watching live TV in Plex is free, but recording needs a Plex Pass. These were the prices in October 2026. Check [Plex's plans page](https://www.plex.tv/en-au/plans/) for today's.

| Plan       | Australia | US        |
| ---------- | --------- | --------- |
| Monthly    | $11       | US$6.99   |
| Yearly     | $110      | US$69.99  |
| Five years | $390      | US$249.99 |
| Lifetime   | $1,190    | US$749.99 |

## Set it up in Australia {#setup}

> [!WARNING]<br>
> Plex expects to have the tuner to itself. Don't record with Plex and Freetvarr on the same tuner at the same time, or you can lose recordings. If you already use Freetvarr, pause its recordings before you try Plex DVR.

Plex explains the whole thing in [Live TV & DVR](https://support.plex.tv/articles/225877347-live-tv-dvr/). In Plex's web app, start at **Settings → Live TV & DVR** and press **DVR Setup**. Some settings to get right:

- Plex has a guide for Australian free-to-air. If it's wrong for your area, choose the option to use an [XMLTV guide](https://support.plex.tv/articles/using-an-xmltv-guide/) (a TV guide file) and give it the address for your city, such as `https://i.mjh.nz/au/Sydney/epg.xml`.
- Shows here often run late, so set Plex to start 2 minutes early and finish 10 minutes late.
- Under **Remove Commercials**, choose the option that marks the ads for skipping. If Plex deletes the wrong part, you can't get it back.

If you'd rather not pay for a Plex Pass, [What Freetvarr is](/guide/) covers what you'd need instead.
