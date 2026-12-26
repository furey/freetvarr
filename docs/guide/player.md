---
title: Player
description: >-
  Watch in the browser: send it to your TV, turn on captions, watch several
  channels at once, and keep watching in a small window.
---

# Player

Everything you watch in Freetvarr plays in the browser on your phone, tablet or computer, and the buttons are much the same for live TV and recordings. To pause a live show or go back to its start, see [Pause and rewind](/guide/live-tv#pause-and-rewind).

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/live">
  <img src="../img/screenshot-player.png" alt="The player showing a surfing programme live, with Multiview, Series and Record at the top and the info, captions, Miniplayer and full screen buttons at the bottom right" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

## Controls

Tap the picture to show the controls, or move the mouse on a computer. Double-tap the left side of the picture to go back 10 seconds, or the right side to go forward. If a button isn't on the screen, look under **⋯**.

The info button at the bottom right tells you what you're watching. For a recording, it also shows which file is playing.

## Send it to your TV {#airplay}

If your TV or streaming box has an app such as Plex, Jellyfin or Kodi, [use that](/guide/tv-apps) for everyday watching. To send something across from your phone:

| You have                                                      | How                                                                                                  |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| An iPhone, and an Apple TV or a TV with AirPlay               | Open Freetvarr in Safari, play something, press the AirPlay button and choose the TV.                |
| An Android phone or a computer, and a Chromecast or Google TV | Open Freetvarr in Chrome at an [`https` address](/guide/away-from-home), then press the Cast button. |

To bring it back, press **Watch on iPhone** (AirPlay) or **Watch here** (Cast).

The TV fetches the video itself, so it has to be able to reach the address you're using. If it shows an error, that's usually why. At home, open Freetvarr at its home address, such as `http://192.168.1.10:3733`, before you use AirPlay. An address you use while you're out only works if the TV can reach it too ([AirPlay away from home](/guide/away-from-home#airplay)).

## Captions

Press the **Captions** button at the bottom right. Freetvarr remembers your choice on that device.

The captions come from the broadcaster. If the button is dimmed, the channel or recording doesn't have any. Some shows have none even on a channel that usually does.

## Recordings

<a id="start-over"></a>

A recording picks up where you left off, on any device. Press **Start over** to go back to the beginning.

If [ad removal](/guide/ad-removal) has found the ad breaks, press **Skip ad** when one starts. They're also marked on the bar at the bottom.

Near the end of an episode, Freetvarr counts down 10 seconds and plays the next one you haven't watched. Press **Cancel** to stay where you are, or turn it off for good in the [settings](#playback-settings).

## Miniplayer

The **Miniplayer** button shrinks the picture so you can look through the guide while you watch. On a phone, you can swipe down on the picture instead. Tap it to go back to full size. To stop watching and free the tuner, choose **Close player** under **⋯**.

<a id="pop-out"></a>

**Pop out (picture in picture)**, also under **⋯**, puts the picture in a window that stays on top of your other apps, if your browser can do that.

## Full screen

On a phone, turn it sideways. On a computer, double-click the middle of the picture or press `f`.

On an iPhone, the **Full screen** button opens Apple's own video player, which doesn't have Freetvarr's buttons. Turn the phone sideways to keep them.

## Multiview

You can watch up to four live channels at once on a tablet or computer, and two on a phone. Good for a weekend when two matches are on together.

1. Open a channel.
2. Press **Multiview**.
3. Pick the second channel.
4. For a third or fourth, press **Add channel**.

You'll hear one channel at a time. Press **Muted** on another to switch to its sound. The pictures can be the same size, or one big and the rest small, and you can pause each one separately.

Each channel needs its own tuner unless it's marked **No extra tuner**, which means it's from the same broadcaster as something already playing. If every tuner is busy, you can't add another. A recording always comes first, so one of your channels may stop when a recording starts.

## Playback settings

These are in Settings → WATCHING → Playback, and each device keeps its own:

- **Start muted** plays everything with the sound off until you turn it on.
- **Play the next episode automatically** is on unless you turn it off.
- **Hide player controls after** sets how long the buttons stay up, from 1 to 5 seconds.

### Live streams at once

This is on the same page, but it applies to the whole house. It's how many streams Freetvarr plays at the same time, from 1 to 4. Recordings watched in Freetvarr count too. Two people on the same live channel count once.

The computer has to convert the video for every stream. Freetvarr tests how many yours can handle and sets the number for you, so you can usually leave it alone. If you choose more than it recommends, the picture may stutter. To get more out of the computer, see [Video conversion](/guide/hardware-requirements#video-conversion).

## Keyboard shortcuts

| Key                   | What it does                        |
| --------------------- | ----------------------------------- |
| Space or `k`          | Pause or play                       |
| Left and right arrows | Back or forward 10 seconds          |
| `f`                   | Full screen                         |
| `i`                   | Programme info                      |
| `c`                   | Captions                            |
| `m`                   | Mute                                |
| `Esc`                 | Close the info, or close the player |
