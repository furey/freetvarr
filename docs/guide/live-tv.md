---
title: Live TV
description: >-
  Watch free-to-air TV live on your TV, phone or computer. Pause it, go back to
  the start, record what's on, and see what happens when the tuners are busy.
---

# Live TV

Your tuner can send live TV to any screen in the house, with no subscription. On the TV itself, it's best to use a TV app. On a phone or computer, Freetvarr plays live TV in the browser, and you can pause, rewind and record.

## Ways to watch {#the-options}

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="R3PEi4rLf7k" title="Watch recordings and live TV on your TV with Freetvarr" duration="2:20" />

| App                                                                              | Good for                                                                                                                                                     |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Jellyfin](https://jellyfin.org/) or [Kodi](https://kodi.tv/)                    | The TV, with the full guide. Works with any tuner. [How to set it up](/guide/tv-apps).                                                                       |
| The tuner's own app, e.g. [HDHomeRun](https://www.silicondust.com/hdhomerun/)    | The least setup, because it finds the tuner by itself. USB and PCIe tuners don't have an app.                                                                |
| <a id="plex"></a>[Plex](https://support.plex.tv/articles/225877347-live-tv-dvr/) | The TV, if you have an HDHomeRun and already use Plex. Watching live is free. You'd need a Plex Pass to record in Plex, but Freetvarr does that part anyway. |
| Freetvarr                                                                        | A phone, tablet or computer, with nothing to install. You can also [send it to the TV](/guide/player#airplay).                                               |

## In Freetvarr

Open **Live TV** and press a channel. To stop, press the back button at the top left, which also frees the tuner.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/live">
  <img src="../img/screenshot-live.png" alt="The Live TV page, with favourites first and what's on now and next on each channel" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

Press the star beside a channel to keep it at the top. To change the order or hide channels, see [Favourites](/guide/tv-guide#favourites). You can type `film` or `movie` in the filter box to see only the channels with a movie on now or next.

A channel marked **Off air** isn't broadcasting at the moment. If you think it should be, go to Settings → SYSTEM → Setup, press **Channels**, and press **Scan again**.

<a id="programme-info"></a>

The [Player](/guide/player) page covers captions, watching two or more channels at once, and keeping the picture going in a small window.

## Pause and rewind

Freetvarr keeps the last 30 minutes of the channel you're watching, so you can pause it or drag the bar at the bottom to go back. **Go live** catches you up. If you pause for longer than 30 minutes, you'll miss whatever came before the last 30.

You can only go back as far as when you opened the channel. When you close the player or change channel, what it had kept is gone.

**Start over** takes you back to when you tuned in. If the show is being recorded, you can choose **From the start** instead, even when you tuned in late. So if you might miss the start of something, set it to record.

If you lock your phone or switch to another app, you can come back to the channel within 30 minutes and carry on. It uses a tuner all that time, so close the player if someone else needs it.

To keep more than 30 minutes, set `LIVE_TV_BUFFER_MINUTES` in the [`.env` file](/guide/configuration#compose-environment). It goes up to `120`, and `0` turns pause and rewind off. Every 30 minutes takes roughly 1–2GB of disk space for each channel being watched.

## Record what you're watching {#record-from-the-player}

Press **Record** in the player for this show, or **Series** for every episode. The recording starts from now, so you won't get the part you've already seen.

> [!WARNING]<br>
> If you stop a recording in its first 5 minutes, Freetvarr deletes the part it recorded. TVHeadend still counts the episode as recorded, so a series recording won't pick up a repeat. After 5 minutes, Freetvarr keeps the part it recorded.

To stop, press **Recording**, then **Stop recording**. If it's part of a series, later episodes still record, but the one you stopped won't record again when it's repeated.

## Tuners {#tuner-budget}

Watching and recording share the same tuners. Each channel you watch or record needs one, though channels from the same broadcaster can often share. My tuner box has four, so I can record three things at once and still watch something else.

Recordings come first. If one needs the tuner you're watching on, live TV stops. The player warns you when that's going to happen within the hour. If every tuner is busy when you open a channel, it tells you what's using them.

Channels from an internet source, such as [ones you make yourself](/guide/custom-channels), don't use a tuner.

## Captions in other apps

<a id="captions"></a>

In Freetvarr, press [**Captions**](/guide/player#captions) in the player. In other apps, it depends on how your broadcaster sends them. In Australia that's [Teletext](https://en.wikipedia.org/wiki/Teletext), and not every app can show it.

Kodi, [VLC](https://www.videolan.org/vlc/) and [Channels](https://getchannels.com/) can. I haven't been able to confirm that the HDHomeRun app does. The same goes for recordings, because the captions are saved inside them.

## If a channel won't play or stutters {#stream-handling}

<a id="video-handling"></a>

A channel can take 15 seconds or so to start. After that, the player tells you it's still waiting for a signal, and you can press **Try again**. If HD channels fail in Chrome but SD ones work, see [Playback failed on HD channels](/guide/troubleshooting#playback-failed-on-hd-channels).

Browsers can't play most broadcasts as they are, so Freetvarr converts the video while you watch. How many channels it can manage at once depends on [your computer](/guide/player#live-streams-at-once). If the picture stutters, see [Video conversion](/guide/hardware-requirements#video-conversion).
