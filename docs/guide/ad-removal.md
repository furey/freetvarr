---
title: Ad removal
description: >-
  Skip the ad breaks in your recordings, or cut them out, and what to do when a
  cut goes wrong.
---

# Ad removal

<Illustration name="ad-removal" />

Freetvarr can find the ad breaks in your recordings, so you can skip them or have them cut out. It's off until you turn it on.

The breaks are found by [Comskip](https://www.kaashoek.com/comskip/), a free tool that comes with Freetvarr. It isn't always right, and it does better on some channels than others, so start by skipping, and only switch to cutting on shows where it gets the breaks right.

## Skip or cut {#skip-instead-of-cut}

**Detect** finds the breaks and leaves the video alone. If it gets one wrong, you rewind. **Cut** saves the episode again without the breaks, so if it gets one wrong, part of the show is missing.

Which one you need depends on what you watch with:

| Player                            | What to use                                                                                                                         |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Freetvarr                         | **Detect**. Press **Skip ad** during a break.                                                                                       |
| [Kodi](https://kodi.tv/)          | **Detect**. It skips each break automatically.                                                                                      |
| [Jellyfin](https://jellyfin.org/) | **Detect**, with a plugin that reads `.edl` files, such as [EDL to Media Segments](https://github.com/VTRunner/EdlToMediaSegments). |
| Plex, Infuse and VLC              | **Cut**. They ignore the breaks Freetvarr marks.                                                                                    |

**Detect** saves the break times in a small `.edl` file beside the video. If you move or rename a video by hand, take its `.edl` file with it.

## Turn it on

> [!WARNING]<br>
> **Cut** normally keeps the original recording for 7 days, then deletes it. After that, the cut can't be undone.
>
> If **Remove from TVHeadend after import** is also on for the series, no untouched copy is left anywhere after those 7 days. Leave that switch off until you trust the cuts.

1. Open Settings → RECORDING → **Ad removal** and turn on **Enable ad removal**.
2. To keep originals for longer, change **Keep the original after a cut for (days)**.
3. Press **Save settings**.
4. Open Settings → RECORDING → **Series rules** and press a series.
5. Under **Ad removal**, choose **Detect** or **Cut**. Start with **Detect**.
6. Press **Save**.

It applies to new recordings from then on. **Remove ads** in a show's [Recording options](/guide/recordings#recording-options) does the same as choosing **Cut** here.

Play a few episodes in Freetvarr and see where **Skip ad** turns up. If it matches the real breaks, you can switch the show to **Cut**. Expect to be a second or two out at each join.

Finding the ads takes about half the length of the recording on a small NAS, and keeps its processor busy while it runs.

## One episode at a time {#one-episode}

Once ad removal is on, you can also run it on an episode you already have. Press **⋯** beside it on the show's page. You'll see **Find ads**, or **Remove ads** if the series is set to **Cut**. Before it starts, a dialog says what will change and, for a cut, when the original will be deleted.

<a id="backups-and-retention"></a>

## Undo a cut

While the original is still there, press **⋯** beside the episode and choose **Put the original back**. The episode goes back to how it was recorded, ads and all.

You can also choose **Remove ads again**, which starts again from the original. That doesn't give you more time: the original is still deleted on the same day.

> [!WARNING]<br>
> Once the original has been deleted, **Remove ads again** works on the version that's already been cut, and can take out more of the show. The dialog tells you which version it keeps.

Deleting an episode deletes its original too. If a cut fails, the episode stays as it was.

## Save as MKV with chapters

This saves new recordings as `.mkv` files instead of `.ts`, at the same quality. It turns the broadcast captions into a subtitle track that Plex can show, and with **Detect**, each ad break becomes a chapter named Advertisement. Plex shows the chapters but doesn't skip them, while Jellyfin can with its Chapter Segments Provider plugin. You can use MKV with ad removal on or off.

> [!WARNING]<br>
> Freetvarr deletes the `.ts` file from your library once the `.mkv` file passes its checks.
>
> If the save fails, the `.ts` file stays in your library. But TVHeadend's copy is still removed if **Remove from TVHeadend after import** is on.

The `.mkv` is a new file, so while TVHeadend keeps its own copy, a recording takes up twice the space. That's about 3GB more for an hour of HD.

1. Open Settings → RECORDING → **Ad removal**.
2. Turn on **Save as MKV with chapters**.
3. Press **Save settings**.

A few recordings stay as `.ts` because their picture or sound format doesn't suit MKV.

## Your own Comskip settings

The settings that come with Freetvarr are tuned for Australian free-to-air channels, because that's what I watch. To use your own, put a file called `comskip.ini` in `config/freetvarr`, next to your `docker-compose.yml`. Settings → RECORDING → Ad removal shows which file is in use.
