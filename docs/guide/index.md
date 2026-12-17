---
title: What Freetvarr is
description: >-
  Freetvarr records free-to-air TV and files each episode into your media
  library for Plex, Jellyfin, or Kodi. Live TV plays in any browser.
---

# What Freetvarr is

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="b77jeOUO_IQ" title="Freetvarr: your own free-to-air TV recorder" duration="2:19" />

Freetvarr records free-to-air TV and files each episode into your media library. Watch it on your TV in [Plex](https://www.plex.tv/), [Jellyfin](https://jellyfin.org/), [Kodi](https://kodi.tv/), or another media player, with pause, rewind, and skip.

With it, you can:

- **[Record from a 7-day guide](/guide/tv-guide)** on your phone or computer: one episode, or every episode of a series.
- **[Browse your recordings](/guide/recordings)** as shows with posters and episode lists, and see what records next and which tuner each recording uses.
- **[Get suggestions](/guide/for-you)** from the next week of the TV guide, worked out on your own computer from what you record and watch.
- **[Watch recordings in your own player](/guide/series).** Each episode goes into a series and season folder with its episode number, so your player shows the right title and artwork. If you use [Plex](/guide/plex), Freetvarr also tells Plex to scan for new episodes and keeps what you have watched the same in both. For [Jellyfin or Kodi](/guide/jellyfin-and-kodi), you add the folders to the app yourself.
- **[Cut the ad breaks](/guide/ad-removal)**, if you want them gone. Freetvarr keeps the original in case a cut goes wrong.
- **[Watch live TV in a browser](/guide/live-tv)** on any phone, tablet, or computer, with no app to install. Pause or rewind up to `30` minutes (the default; `LIVE_TV_BUFFER_MINUTES` raises it to `120`), start a programme over while it records, or watch up to four channels at once with [Multiview](/guide/player#multiview) (two on a phone). To watch live TV on the TV itself, use one of the TV apps that [Live TV](/guide/live-tv#the-options) lists, or send it from Safari on an iPhone to an Apple TV with [AirPlay](/guide/player#airplay).
- **[Clear out TVHeadend](/guide/remove-from-tvheadend).** Freetvarr can delete each recording from [TVHeadend](https://tvheadend.org/) (the free recording software that runs inside Freetvarr's install) once the episode is in your media library.

<!-- markdownlint-disable-next-line MD033 -->
<BrowserFrame />

Freetvarr runs in [Docker](https://docs.docker.com/) on a computer that stays on, such as a NAS or a mini PC, with a TVHeadend-compatible tuner. TVHeadend drives your tuner and does the recording; Freetvarr sets it up and controls it for you. [Hardware requirements](/guide/hardware-requirements) covers the tuner and the computer, and [Getting started](/guide/getting-started) covers the install.

## Plex DVR

If you have a Plex Pass, you may not need Freetvarr. Plex's own DVR records free-to-air TV from a network tuner straight into your Plex library, and that is a fine choice. [Plex DVR instead](/guide/plex-dvr) compares the two and says what Plex DVR costs without a Plex Pass.

## How it files recordings

TVHeadend names each recording after the programme title only, for example `The Block.ts`. Plex, Jellyfin, and Kodi match a file to an episode only when the name has a season and episode number (`S01E02`) or an air date. Freetvarr finds new recordings. It files each episode of a series into your media library as `Show/Season 01/Show - S01E02 - Episode Title.ts` (new show folders also carry the show's [TheTVDB](https://thetvdb.com/) or TMDB number), or by air date when the TV guide has no episode number. A one-off, such as a sports final, goes to a separate folder named after its title. When Freetvarr sees the recordings folder and the media library through one Docker mount ([One shared mount](/guide/configuration#one-shared-mount)), the import is a hardlink: it is instant and uses no extra disk space.

## Where it works

It works wherever TVHeadend does. Freetvarr talks only to TVHeadend's HTTP API and the recordings folder, so the broadcast standard is TVHeadend's problem: DVB-T/T2 (Australia, New Zealand, UK, Europe), DVB-C and DVB-S, ATSC (United States and Canada), ISDB-T. The tuner model, the TV guide source, and the mux scan list (the broadcast frequencies TVHeadend scans for channels) differ by country, and all of them are TVHeadend settings.

Any tuner that TVHeadend can drive should work: a network tuner, a USB DVB stick, a PCIe card, SAT>IP (a satellite tuner that sends its signal over your network), or IPTV. [Hardware requirements](/guide/hardware-requirements) covers the choice.

> [!NOTE]<br>
> These pages use Australian values in their examples (the `Australia/Sydney` time zone, the `au-Sydney` mux list, a Sydney [XMLTV](https://wiki.xmltv.org/) feed, a `comskip.ini` tuned for Australian channels) because that is where the author lives. XMLTV is a TV guide file format. [Comskip](https://www.kaashoek.com/comskip/) is the ad-detection tool, and `comskip.ini` is its settings file. Each one is an example. Substitute your own region's values as you go; [Hardware requirements](/guide/hardware-requirements) and [TVHeadend by hand](/guide/tvheadend-by-hand) say what to pick instead.

## What Freetvarr isn't

- **Not a downloader.** Freetvarr works with the recordings TVHeadend has made, and its [TV guide](/guide/tv-guide) schedules what TVHeadend records next. It doesn't search the internet for content. If [Sonarr](https://sonarr.tv/) or [Radarr](https://radarr.video/) download to the same Plex library, Freetvarr can list those files in Recordings and delete them through Sonarr and Radarr ([Sonarr and Radarr](/guide/sonarr-radarr)).
- **Not a tuner.** TVHeadend drives the tuner, scans the muxes, and writes the files. Freetvarr talks to TVHeadend's HTTP API and never controls the hardware. See [TVHeadend by hand](/guide/tvheadend-by-hand).
- **Not multi-user.** There are no user accounts, only an optional household password ([Sign-in](/guide/sign-in)), and it is built for a home network you trust. The usual web hardening is in place (CSRF protection, rate limiting, a strict content-security policy), but don't expose it to the internet without a sign-in in front ([Away from home](/guide/away-from-home)). See the [security model](/deep-dive#security-model).
- **Not a converter.** Files arrive from TVHeadend as `.ts` (the raw broadcast format) and stay `.ts`, unless the optional [Save as MKV with chapters](/guide/ad-removal#save-as-mkv-with-chapters) setting copies them into `.mkv` files. Freetvarr never re-encodes them. The optional ad removal drops the ad sections without re-encoding, so there's no quality loss. To re-encode, run the files through [Tdarr](https://home.tdarr.io/) or similar afterwards. To make MP4 copies of your [Fetch TV](https://www.fetchtv.com.au/) recordings yourself, see [Converting recordings to MP4](/guide/leaving-fetch#converting-recordings-to-mp4).
- **Not a notifier.** No Discord / ntfy / push integration. **Add to watchlist** in [Search](/guide/tv-guide#watchlist) adds a show to a list in the app; it sends no message.

> [!IMPORTANT]<br>
> Tested against TVHeadend `4.3` fed by an [HDHomeRun](https://www.silicondust.com/hdhomerun/) Flex Quatro, with Plex Media Server. Other tuners and TVHeadend versions are unverified.

## Background

The author first wrote [Fetcharr](https://github.com/furey/fetcharr), which copied recordings off a Fetch TV box into Plex. When Fetch announced a levy on its Gen 3 boxes ([Leaving Fetch TV](/guide/leaving-fetch#the-levy)), the author bought an HDHomeRun tuner, set up TVHeadend, and swapped Fetcharr's pieces one at a time until the new setup worked. That became Freetvarr. Only after all that did it turn out that the author's Plex Pass already covered Plex DVR, which records from the same tuner with no extra software; [Plex DVR instead](/guide/plex-dvr) compares the two. For people without a Plex Pass, Freetvarr is one option, but the hardware still costs a few hundred dollars. [Leaving Fetch TV](/guide/leaving-fetch) compares that cost with a new Fetch box.

## Where next

- **[Hardware requirements](/guide/hardware-requirements)**: what tuner and computer to buy, and how the tuner wires into the aerial you already have.
- **[Getting started](/guide/getting-started)**: install Freetvarr with Docker, then complete the [setup](/guide/getting-started#_2-run-setup) in a browser.
- **[Home and search](/guide/home)** and **[For you](/guide/for-you)**: what to watch now, and suggestions.
- **[Live TV](/guide/live-tv)** and **[Player](/guide/player)**: watch live and recorded TV in the browser.
- **[TV guide](/guide/tv-guide)**: browse 7 days of programmes and schedule recordings from the browser.
- **[Recordings](/guide/recordings)**: your library, show pages, and what records next.
- **[Settings](/guide/settings)**: what each Settings page holds.
- **[Series rules and folders](/guide/series)**: record a series and choose its folder.
- **[Activity](/guide/syncs)**: watch imports happen and read the status of each one.
- **[Ad removal](/guide/ad-removal)**: find ad breaks with Comskip (an ad-detection tool), and optionally cut them.
- **[Plex](/guide/plex)**, **[Jellyfin and Kodi](/guide/jellyfin-and-kodi)**, **[TV apps](/guide/tv-apps)**, and **[Remove from TVHeadend](/guide/remove-from-tvheadend)**: the optional extras.
- **[TVHeadend by hand](/guide/tvheadend-by-hand)**: what setup changes in TVHeadend, and each step by hand (for a satellite tuner or a TVHeadend you already run).
- **[Freetvbox](/guide/freetvbox)**: use a Fetch Mighty that runs [Freetvbox](https://furey.github.io/freetvbox/) as Freetvarr's TVHeadend and tuner.
- **[Leaving Fetch TV](/guide/leaving-fetch)**: keep a Fetch Mighty with Freetvbox, or save your recordings, buy a tuner, and cancel your Fetch service. Former Fetcharr users also read **[From Fetcharr](/guide/from-fetcharr)**.
- **[Away from home](/guide/away-from-home)** and **[Sign-in](/guide/sign-in)**: reach Freetvarr from outside the house with a VPN such as Tailscale, and ask for a household password.
- **[Configuration](/guide/configuration)**, **[Troubleshooting](/guide/troubleshooting)**, and **[Health](/guide/doctor)**: the [Docker Compose](https://docs.docker.com/compose/) settings, the fixes for common snags, and the built-in checks.

It works on a phone, too.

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
