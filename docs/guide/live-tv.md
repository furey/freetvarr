---
title: Live TV
description: >-
  Watching free-to-air live off the tuner, in Freetvarr's browser player or
  from the tuner's own app, Plex, Jellyfin, or Kodi, with no subscription.
---

# Live TV

<Illustration name="live-tv" />

A network tuner streams live channels to devices on your home network, and [TVHeadend](https://tvheadend.org) streams from any tuner it controls, at no cost. Freetvarr's own player is good for a quick look in a browser. For an evening on the couch, the apps below work better, and they don't need Freetvarr at all.

To watch with the TV guide in [Jellyfin](https://jellyfin.org) or [Kodi](https://kodi.tv/) on your TV, copy the addresses from Freetvarr's Settings → WATCHING → Watch on TV ([TV apps](/guide/tv-apps) has the steps).

## The options

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="R3PEi4rLf7k" title="Watch recordings and live TV on your TV with Freetvarr" duration="2:20" />

| App                                                                           | Platforms                                | Points at              | Note                                                                                                                                                      |
| ----------------------------------------------------------------------------- | ---------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Freetvarr                                                                     | Any modern browser, phones included      | TVHeadend              | No install. Pause and rewind `30` minutes. Captions. [Multiview](/guide/player#multiview). [AirPlay](/guide/player#airplay) to an Apple TV from an iPhone |
| The tuner's own app, e.g. [HDHomeRun](https://www.silicondust.com/hdhomerun/) | Apple TV, iOS, Android, Fire TV, Windows | The tuner              | No server in the path; the simplest setup                                                                                                                 |
| [Plex](https://www.plex.tv) live TV                                           | Every Plex client                        | The tuner              | Free. Plex Pass is only needed to record, which Freetvarr already does                                                                                    |
| Jellyfin live TV                                                              | Apple TV, iOS, Android, web              | TVHeadend or the tuner | Free, and carries the TV guide. [TV apps](/guide/tv-apps) sets it up                                                                                      |
| Kodi + TVHeadend PVR add-on                                                   | Apple TV, Android, Shield                | TVHeadend              | Full guide, and it renders captions. [TV apps](/guide/tv-apps) sets it up                                                                                 |

## In Freetvarr

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/live">
  <img src="../img/screenshot-live.png" alt="The Live TV page" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

Open **Live TV** and press a channel to watch it. You can also press a card under **On now** on [Home](/guide/home), or press **Watch live** in a [programme sheet](/guide/tv-guide#recording-a-programme). A channel with no guide listing plays too. Until you connect TVHeadend, the page says `Connect TVHeadend in Settings to watch live TV.` The [player](/guide/player) fills the screen. Press the back button at the top left to close the player and free the tuner, or press **Miniplayer** to keep watching while you use the rest of Freetvarr.

The header shows a clock and a recording chip (a banner on a narrow screen) while a recording runs. The page has these controls:

- **Favourites** shows only your favourite channels. Press it again to show every channel. The channels under **FAVOURITES** always come first, then **OTHER CHANNELS**.
- The **Filter channels or shows** field narrows the list by channel name or programme title. Type `film`, `movie`, `series`, or `one-off` to see only channels with that kind of programme on now or next; the list under the field also offers to match the word in names and titles instead. A movie has a `Movie` tag beside its title.
- **Images** shows a picture of what is on. **Zoom** has three levels, **S**, **M**, and **L**. Each browser remembers both.
- The **Channels** button (sliders) at the top right, next to search, opens the same settings as the TV guide: favourites, sort order, hidden channels, and listings. See [Favourites](/guide/tv-guide#favourites).
- The star adds a channel to the favourites, or removes it. With no favourites, the page says `No favourites yet. Tap the star next to a channel to add it.`

To reorder the favourites:

- On a phone, press **Edit order** above the favourites. The **Favourite order** sheet opens. Drag a channel by its handle, or press the menu button on its row and pick a move. Press **Done** to save the order.
- On a tablet or computer, press **Edit order** at the right of the **FAVOURITES** heading. A handle (three lines) appears at the start of each favourite. Drag a favourite by its handle to its new place. With a keyboard, tab to a handle, press Space to pick the channel up, move it with the arrow keys, and press Space again to drop it. Press **Done**, or press Esc, to hide the handles.

Each drop saves the new order. To go back, drag the channel to its old place.

Each row shows the channel number and logo, the programme on now with a progress bar, and the time left. The time left reads `12 min left`, or the end time such as `until 9:30pm` when an hour or more remains. **Next** shows the programme after it. A channel with no guide listing shows `No guide data`. A `Movie` tag marks a film, both on now and next. A `REC` badge marks a channel that records now. An `HD` or `SD` tag on the logo shows the channel's picture quality while **Hide SD simulcasts** and **Hide SD channels** are both off; see [Favourites](/guide/tv-guide#favourites). Press **Next**, or the info button at the end of a row, to open that programme's [sheet](/guide/tv-guide#recording-a-programme) over the list.

A dimmed channel marked `Off air` is not broadcasting right now, so a press shows a message instead of starting a stream. The mark clears by itself once TVHeadend sees the channel again, after a channel scan.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/live">
  <img src="../img/screenshot-player.png" alt="The full-screen player" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

The [Player](/guide/player) page covers the controls that live TV shares with recordings: **Start over**, sound, captions, the Miniplayer, **Pop out (picture in picture)**, [AirPlay](/guide/player#airplay), full screen, [Multiview](/guide/player#multiview), and the keyboard shortcuts.

## Programme info

Press the **Programme info** button, at the bottom right of the player, to show what is on. On a keyboard, press `i`. The panel sits over the bottom of the picture and shows:

- The channel logo, number, and name.
- The title, the episode title, and the season and episode number.
- The start and end times, and how much of the programme has played.
- The genre, the classification, and the start of the description.
- The programme that is on next, and when it starts.

On a wide screen, the panel also shows the programme picture. While you watch from the [rewind buffer](#pause-and-rewind), the panel describes what you are watching, not what is on air, and reads `FROM BUFFER`. The title at the top of the player changes when a new programme starts. If the guide has nothing for the channel, the panel says so.

When you tune in to a channel, and when a new programme starts, the classification (such as `M` or `MA15+`) shows over the picture for 5 seconds. The panel also shows it. The label does not show in the miniplayer or in Multiview. See [Classification](/guide/tv-guide#classification).

Press **Programme info** again, or click the picture above the panel, to close it. That click closes the panel only: it does not pause or skip. The **Captions**, **Programme info**, and **Full screen** buttons stay at the bottom right while the panel is open.

## Captions

Press the **Captions** button, at the bottom right of the player, to turn captions on or off. On a keyboard, press `c`. Captions are off until you turn them on, and each browser remembers your choice for the next channel. While the programme info panel is open, captions hide and the **Captions** button is dimmed. Closing the panel brings them back if they were on.

Captions come from the broadcast's [Teletext](https://en.wikipedia.org/wiki/Teletext) subtitles (text data that broadcasters send with the picture). On a channel that does not carry them, the **Captions** button is dimmed, and some programmes on a channel with captions have none at all. To watch captions in other apps, see [Captions in other apps](#captions-in-other-apps).

## Record from the player

Press **Record** in the top bar to record the programme on now, or **Series** to record every episode. Both buttons open the [programme sheet](/guide/tv-guide#recording-a-programme) over the player, with **Record** for this airing, **Record series** where the programme belongs to a series, the folder it saves to, and the option to keep it out of your library. A recording starts from the moment you confirm, so the part that already aired is not included. On a narrow screen, **Series** is **Record series** in the **⋯** menu.

If the guide has no listing for what is on now, both buttons are dimmed. **Series** is hidden for a movie or a programme that is not part of a series. **Series** turns on while a series recording records the programme; press it to change or cancel the series.

While the programme on now records, the record button reads **Recording**. Press it to open the sheet, then press **Stop recording**. A dialog asks you to confirm, and says what happens to the part already recorded:

- After `5` minutes or more, the recording stops and the part recorded so far stays, and imports to your library like any finished recording. Press **Stop recording** in the dialog.
- Before `5` minutes, the recording stops and Freetvarr deletes the part recorded so far. The dialog lists it under **What gets deleted**; press **Stop and delete**.

For an episode of a series recording, the dialog also says that the next episode still records. Press **Cancel** to keep recording.

Stopping an episode of a series recording stops that episode only. The series keeps recording future episodes, and it does not record the stopped episode again.

## Pause and rewind

Freetvarr keeps the last `30` minutes of the channel you watch in a rewind buffer, so you can pause and rewind live TV.

- **Pause** (the large button) pauses. The channel keeps recording into the buffer. Press **Play** to carry on from where you paused. Pausing for longer than the buffer resumes from the oldest part the buffer still holds.
- **Start over** offers **From the start**, when TVHeadend is recording the programme, and **Back to when you tuned in**. See [Start over](/guide/player#start-over).
- **Go live** returns to now. At live, the button is replaced by the `LIVE` mark.

Drag the position bar at the bottom of the picture to rewind. While you are behind live, the text under **Go live** says how far behind you are, such as `2 min behind`. Set `LIVE_TV_BUFFER_MINUTES` in the `.env` ([Configuration](/guide/configuration)) to keep more or fewer minutes (up to `120`), or `0` to turn it off.

To skip, double-tap (phone or tablet) or double-click (computer) the left third of the picture to go back `10` seconds, or the right third to go forward `10` seconds. On a computer, the left and right arrow keys skip `10` seconds too. Skipping stops at the start of the buffer and at live.

If you lock the phone or switch to another app, Freetvarr keeps the channel and its buffer for as long as the buffer lasts (`30` minutes by default), so you can come back to it. The tuner stays in use for that time (close the player to free it at once). When you open another channel, a recording, or **From the start** on the same phone or in the same browser, Freetvarr ends the kept channel first, so it does not take a stream from the new one. A kept channel that someone else also watches stays on.

The buffer starts when you open the channel, so you can rewind only as far back as that. To watch a programme from its start, record it; **From the start** then plays the recording while it records. A paused channel keeps its tuner. Changing channel or closing the player deletes the buffer.

Freetvarr keeps the buffer on disk, in the temporary folder of the Freetvarr [Docker](https://docs.docker.com/) container. At typical broadcast quality, `30` minutes takes about `1–2GB` for each channel that is playing.

## Keyboard shortcuts

The player's keys are the same for live TV and recordings. See [Keyboard shortcuts](/guide/player#keyboard-shortcuts).

## Stream handling

If a channel takes longer than about `15` seconds to start, the player says it is still waiting for a signal. If the network drops for a few seconds, the player connects to the stream again. If a stream stops, the player says why (for example, a recording took the tuner), and **Try again** tunes the channel again. After **From the start** stops, **Try again** plays the recording again from where you were.

Freetvarr gets the channel from TVHeadend and converts it with [FFmpeg](https://ffmpeg.org/) (a free video conversion program) into a stream that any modern browser can play:

- **H.264 video** (the format most browsers play) is deinterlaced and re-encoded to progressive H.264. See [Video handling](#video-handling).
- **MPEG-2, HEVC, or VC-1 video** is re-encoded to H.264, because browsers cannot play MPEG-2. Standard-definition channels are re-encoded in software and stay at `576` lines. With [hardware transcoding](/guide/hardware-requirements#hardware-transcoding), HD video in those formats is decoded and re-encoded on the GPU at up to `720` lines, and 4K video drops to `1080` lines. Without it, HD and 4K video is re-encoded in software at `540` lines to keep the CPU load down. If the GPU cannot decode a recording or a Plex file, Freetvarr starts its playback again in software.
- **Audio** becomes stereo, in TVHeadend's default language, without the audio-description track.

Each channel needs a tuner, unless a tuner already carries its multiplex (the group of channels that one broadcast frequency carries), in which case the two share it. If every tuner is busy, the player says what is using each one. If a recording in the next hour needs the tuner, the player warns you. When the recording starts, the recording takes the tuner and the live stream stops.

Stream limits:

- **One to four channels at once, and never more than your tuner count**, set by [Live streams at once](/guide/player#live-streams-at-once) in Settings → WATCHING → Playback. Freetvarr measures your computer after it starts and each day, and picks the default. `LIVE_TV_MAX_SESSIONS` in the `.env` caps it. Recordings that play in Freetvarr count against the same limit, and viewers of the same channel share one stream.
- **The stream stops 20 seconds** after the last viewer closes the player or the tab. A locked phone or a hidden tab keeps it for the buffer length instead ([Pause and rewind](#pause-and-rewind)).
- **CPU**: a software re-encode costs far more CPU than a hardware one. See [Video handling](#video-handling).

> [!NOTE]<br>
> The Freetvarr user in TVHeadend needs the streaming right, which [TVHeadend by hand: step 8](/guide/tvheadend-by-hand#_8-make-a-user-for-freetvarr) already grants. TVHeadend gives Freetvarr's stream a low priority (`weight` `50`; extra Multiview pictures use `40`, `30`, and `20`), so a recording always takes the tuner first.

## Video handling

Many broadcasters send HD as interlaced H.264 (Australian 1080i, for example: `1080` lines, each frame sent as two alternating halves). Chrome cannot play interlaced H.264; Safari can. So Freetvarr deinterlaces H.264 and re-encodes it to progressive H.264.

The hardware method uses [VAAPI](https://github.com/intel/libva) (the Linux interface to the graphics chip's video encoder) on Intel Quick Sync or AMD, set up as in [Hardware transcoding](/guide/hardware-requirements#hardware-transcoding). The result is capped at `720` lines. The device defaults to `/dev/dri/renderD128`; set `LIVE_TV_VAAPI_DEVICE` in the `.env` to use another. NVIDIA ([NVENC](https://developer.nvidia.com/video-codec-sdk)) is not supported, so an NVIDIA host uses software.

At startup Freetvarr reads `LIVE_TV_TRANSCODE` and picks one method:

| Value            | Behaviour                                                                                                  |
| ---------------- | ---------------------------------------------------------------------------------------------------------- |
| `auto` (default) | Hardware if a test encode passes on the VAAPI device, software otherwise                                   |
| `hardware`       | The same test and the same fallback as `auto`                                                              |
| `software`       | Always software: `yadif` and `libx264`, capped at `540` lines. Costs much more CPU                         |
| `copy`           | The old behaviour: H.264 passes through untouched. Safari plays it; Chrome cannot play interlaced channels |

Freetvarr logs the choice and the reason on a line that starts with `[live] video`. To read it, run this in a terminal in the `freetvarr` folder (the folder that [the install](/guide/getting-started#_1-install) creates):

```sh
docker compose logs freetvarr | grep "\[live\] video"
```

> [!NOTE]<br>
> The author's NAS (Synology DS220+, Intel Celeron J4025 with two cores) re-encodes `1080i` to `720p` in hardware at about `6.5x` real time, using about `5%` of one core. Software at `720p` ran at only `1.36x` real time on both cores, which is why the software path caps at `540` lines.

## Browser notes

If an HD channel fails in Chrome, see [Playback failed on HD channels](/guide/troubleshooting#playback-failed-on-hd-channels).

## The tuner's own app

The author uses the HDHomeRun app, which finds the tuner by itself. The app talks to the tuner directly and skips TVHeadend, so it competes with recordings for tuners. A USB or PCIe tuner has no app of its own, so watch it through TVHeadend instead, in an app such as Jellyfin or Kodi ([TV apps](/guide/tv-apps)).

## Plex

Plex discovers an HDHomeRun the same way its own DVR feature does, and plays live channels on any client without a Plex Pass ([Plex: Live TV & DVR](https://support.plex.tv/articles/225877347-live-tv-dvr/)). You need a Plex Pass only to *record* through Plex, and Freetvarr already does that for free. With a USB or PCIe tuner, use an app that connects to TVHeadend instead, such as Jellyfin or Kodi.

## Captions in other apps

Captions arrive either as Teletext or as DVB subtitles, and your broadcaster decides which. Australian broadcasters send Teletext, and not every app shows it:

- **The native HDHomeRun app is unproven.** SiliconDust documents DVB subtitle support but says nothing about Teletext, and the author has not tested it on an Australian channel.
- **Kodi, [VLC](https://www.videolan.org/vlc/), and the [Channels](https://getchannels.com) app do render them.** If you need captions in another app, use one of those.

> [!NOTE]<br>
> The same applies to recordings. A `.ts` from TVHeadend carries the Teletext stream, so a player that decodes Teletext shows captions and one that doesn't shows nothing.

## Tuner budget

Recording and watching share your tuners. The author's Flex Quatro has four tuners, so recording three overlapping programmes leaves one tuner for live TV. In TVHeadend's web interface, **Status → Stream** shows what is using each tuner.

Custom channels from an internet TV (IPTV) source, such as [ErsatzTV](/guide/custom-channels), use no aerial tuner. Freetvarr does not count them against your tuners, and a busy aerial tuner does not stop them. TVHeadend limits them with the IPTV network's **Maximum # input streams** instead ([Custom channels limits](/guide/custom-channels#limits)).
