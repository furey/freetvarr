---
title: What Freetvarr is
description: >-
  Freetvarr records free-to-air TV at home and files it in your media library
  for Plex, Jellyfin or Kodi. Live TV plays in any browser.
---

# What Freetvarr is

Freetvarr records free-to-air TV and puts it in your own media library, so you can watch it in [Plex](https://www.plex.tv/), [Jellyfin](https://jellyfin.org/) or [Kodi](https://kodi.tv/) whenever you like. It's free, with no subscription, and it runs on your own computer.

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="b77jeOUO_IQ" title="Freetvarr: your own free-to-air TV recorder" duration="2:19" />

You pick shows from a [TV guide](/guide/tv-guide) on your phone or computer, one episode or the whole series. Each recording gets its proper name and season folder, which is how Plex and the others know what to show for it. Freetvarr can also [take the ads out](/guide/ad-removal), and it plays [live TV](/guide/live-tv) in the browser, with pause and rewind.

<!-- markdownlint-disable MD033 -->
<div class="phone-frames">
  <BrowserFrame phone label="freetvarr.lan/#/home">
    <img src="../img/screenshot-mobile-dashboard.png" alt="Home on a phone" width="780" height="1688" loading="lazy">
  </BrowserFrame>
  <BrowserFrame phone label="freetvarr.lan/#/guide">
    <img src="../img/screenshot-mobile-guide.png" alt="The TV guide on a phone" width="780" height="1688" loading="lazy">
  </BrowserFrame>
  <BrowserFrame phone label="freetvarr.lan/#/live">
    <img src="../img/screenshot-mobile-live.png" alt="Live TV on a phone" width="780" height="1688" loading="lazy">
  </BrowserFrame>
</div>
<!-- markdownlint-enable MD033 -->

## What you need

- A TV tuner that works with [TVHeadend](https://tvheadend.org/), the free software that does the recording. Freetvarr installs TVHeadend and runs it for you. [Hardware requirements](/guide/hardware-requirements) helps you choose a tuner.
- A computer that stays on, such as a NAS (a small box of hard drives) or a mini PC, with [Docker](https://docs.docker.com/) on it.

If you have an old Fetch Mighty (model `M616T`), you may not need to buy a tuner. Close your Fetch account, put [Freetvbox](https://furey.github.io/freetvbox/) on the box, and [Freetvarr can use the tuners in the box](/guide/freetvbox). [Leaving Fetch TV](/guide/leaving-fetch) covers that, and what to do with any other Fetch box.

> [!NOTE]<br>
> The only network tuner I've tested is the [HDHomeRun](https://www.silicondust.com/hdhomerun/) Flex Quatro, with TVHeadend `4.3`. Freetvarr should work with any tuner and in any country that TVHeadend supports. I live in Sydney, so the examples in these pages are Australian. Swap in your own time zone, channels and TV guide.

## When you don't need it {#without-freetvarr}

If you already pay for a Plex Pass, try [Plex's own recorder](/guide/plex-dvr) first. I'd built Freetvarr before I noticed that my Plex Pass came with one.

TVHeadend can also do a lot without Freetvarr. It has its own guide, series recording and file naming, and it can run a script after each recording. If you're happy to set that up, you may not need anything else. Freetvarr adds:

- pages that work on a phone, and a player that remembers where you stopped
- recordings filed in the show folders your library already has
- watched marks that match Plex
- ad removal that keeps the original in case a cut goes wrong

## What it doesn't do

It doesn't search the internet for shows or download them. If you use [Sonarr or Radarr](/guide/sonarr-radarr) for that, their files can appear next to your recordings.

There are no separate accounts for the people in your home, only [one optional password](/guide/sign-in). It can't send alerts to your phone either.

> [!WARNING]<br>
> Freetvarr has no password until you turn one on. Don't open it to the internet without a sign-in in front of it. [Away from home](/guide/away-from-home) shows the safe ways to reach it.

## Where it came from

I used to run [Fetcharr](https://github.com/furey/fetcharr), which copied recordings from my Fetch TV box into Plex. When Fetch announced a levy on those boxes, I bought a tuner and swapped the Fetch parts for TVHeadend, and that became Freetvarr. I build it for fun, and I share it in case it's useful to you too.

To install it, go to [Getting started](/guide/getting-started).
