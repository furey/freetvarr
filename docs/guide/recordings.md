---
title: Recordings
description: >-
  Where your recordings are, how to watch, keep and delete them, and what to do
  when two shows clash.
---

# Recordings

Everything you've recorded is under **Library** on the Recordings page, and everything that's about to record is under **Scheduled**. A new recording turns up a minute or so after it finishes. Freetvarr normally keeps recording for 10 minutes past the listed end, in case the show runs late, so allow for that too.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/recordings">
  <img src="../img/screenshot-recordings.png" alt="Recordings, Library: a row of show posters above a row of movie posters" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

## Library

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="ZkVVYPSEmuA" title="Freetvarr recordings library, with Plex, Sonarr, and Radarr" duration="2:38" />

Your recordings are sorted into **Shows**, **Movies**, and **Specials and one-offs**, which is where a grand final or an awards night goes. If you use [Plex](https://www.plex.tv/), the rest of your Plex TV and movie libraries can sit here too ([Your whole library](/guide/plex#your-whole-library)).

[TVHeadend](https://tvheadend.org/) does the recording and keeps it in a folder of its own. Freetvarr then files it in your media library by show and season, which is called an import. An episode can end up in both places, so read [Delete episodes](#delete-episodes) before you clear any out.

<a id="show-pages"></a>
<a id="episode-menu"></a>
<a id="show-menu"></a>
<a id="recording-info"></a>
<a id="about-and-cast-and-crew"></a>

## Watch a recording {#playback}

Press a poster, then **Play**, or press any episode in the list. It plays in the [player](/guide/player) in your browser, and remembers where you got up to. If ad breaks have been found, a **Skip ad** button shows during each one ([Ad removal](/guide/ad-removal)).

On the TV itself, an app that reads your media library is usually nicer to use: see [Watch on your TV](/guide/tv-apps) or [Plex](/guide/plex).

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/recordings/show/ncis">
  <img src="../img/screenshot-show.png" alt="The NCIS page, with Resume and Recording options buttons, the next recording, and a list of episodes" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

Press **⋯** beside an episode to mark it as watched, see its file and details, or delete it. The **⋯** at the top of the page is for the whole show. It has **Change picture**, for when you'd like a different poster or a picture of your own. The descriptions, cast and ratings come from [Film and TV info](/guide/film-tv-info).

To mark or delete a batch, press **Select** above the episodes and pick the ones you want.

### While it's still recording {#recordings-in-progress}

You can start a show from the beginning before it has finished:

1. Press the poster with the **REC** badge.
2. Press **Watch from the start**.

This doesn't use a tuner, but it does count as one of your [live streams at once](/guide/player#live-streams-at-once).

### Stop a recording

> [!WARNING]<br>
> If you stop a recording in its first 5 minutes, Freetvarr deletes the part it recorded, and you can't undo that. If the episode belongs to a series recording, TVHeadend counts it as recorded, so its repeats don't record either.

1. On the show's page, press **⋯** beside the episode.
2. Press **Stop recording…**, then **Stop recording**.
3. Check what the dialog says will be kept or deleted, then confirm.

After 5 minutes, the part recorded so far is kept and goes into your library.

## Scheduled

**Scheduled** shows what will record over the next 7 days, along with your [watchlist](/guide/tv-guide#watchlist).

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/recordings/scheduled">
  <img src="../img/screenshot-scheduled.png" alt="Recordings, Scheduled: what is recording now, the recordings for the week with a switch on each, and a timeline of the tuners" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

To skip an episode, turn off its switch. The rest of the series still records, and you can turn it back on any time before it airs.

Repeats of an episode that's already recorded or scheduled are hidden. If one you expected is missing, press **Show repeats** to see why it won't record. If the first airing fails, the repeat records instead.

### Clashes {#tuners}

Each recording needs a tuner. When more shows overlap than you have tuners, the row says **No free tuner** with the part you'd miss. On a tablet or computer, the timeline beside the list shows what else is on at that time.

To fix it, turn off one of the recordings, or find another airing of it in the [TV guide](/guide/tv-guide). Shorter **Start early** and **Finish late** times help when two shows only overlap by a few minutes.

## Recording options

These change how a series records. Open the show's page and press **Recording options**. Each change saves by itself.

| Option              | What it does                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Channels**        | Picks the channels to record from. **Any channel** follows the show wherever it airs.                                                                         |
| **Keep the latest** | Limits how many episodes TVHeadend keeps. Read the warning below first.                                                                                       |
| **Start early**     | Starts this many minutes before the listed time. It's normally 2.                                                                                             |
| **Finish late**     | Finishes this many minutes after. It's normally 10.                                                                                                           |
| **Remove ads**      | Cuts the ad breaks out of new episodes. Read [Ad removal](/guide/ad-removal) first, because the original is normally deleted after 7 days.                    |
| **Pause recording** | Stops recording new episodes until you turn it off again.                                                                                                     |
| **Advanced**        | Changes the show's folder. Under **Also known as**, you can add a name of your own, such as *MKR*, so that [search](/guide/home#search) finds the show by it. |

> [!WARNING]<br>
> **Keep the latest** makes TVHeadend delete its oldest episodes for good. Copies already in your media library stay there until you delete them, so it doesn't limit the size of your library. If you recorded with **Add to library** off, TVHeadend's copy is the only one you have.

**Stop recording this show** is at the bottom. It [cancels the series](/guide/series#cancel-a-series-recording), and keeps the episodes you have.

## A show on the wrong shelf {#wrong-shelf}

Freetvarr works out from the guide whether something is a series or a one-off, and sometimes it's wrong. Moving a show also moves its recorded files on the disk, between your TV folder and your one-off folder. The move starts straight away without asking you to confirm, and it won't replace a file that's already there.

Press **⋯** under the poster, then **Move to Shows** or **Move to One-offs**. To change your mind, go to Settings → WATCHING → Film and TV info → **Movie corrections** and press **Undo** beside the show. The files move back.

For a film that's listed as something else, or the other way round, see [Films](/guide/series#films).

## Merge into another show

Sometimes the guide changes a show's title and you end up with two posters for it. To put the episodes together:

1. Press **⋯** on the show with the wrong title.
2. Press **Merge into another show…**.
3. Pick the right show. If it isn't there, type its full title and press **New show named "…"**.

If you pick the wrong one, press **Undo** in the message that comes up.

Merging covers the episodes you've already recorded. Downloads that Plex lists stay with the show Plex gives them. If more are coming under the other title, turn it on in [Other titles in the guide](/guide/series#other-titles-in-the-guide) as well.

## Delete episodes

> [!WARNING]<br>
> A delete removes the episode from your media library and from TVHeadend, along with the original that's kept after an ad cut. You can't undo it.
>
> It also works on files that Freetvarr didn't record. If Plex lists downloads or videos you copied in yourself, **Delete all episodes** includes them, and **Delete watched episodes** includes the ones you've watched.

1. Press **⋯** beside an episode and choose **Delete episode**. For more than one, use **Delete watched episodes** or **Delete all episodes** in the show's own **⋯** menu.
2. Read **What gets deleted** and **What stays** in the dialog.
3. Press the red button to delete, or **Cancel**.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/recordings/show/ncis">
  <img src="../img/screenshot-delete.png" alt="The delete dialog for an NCIS episode, with a choice of Both, Recording or Sonarr copy, then What gets deleted and What stays" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

If there are two versions of an episode, the dialog asks which one to delete, and starts on **Both**. You only get that choice when you delete a single episode. When you delete several at once, both versions go.

The series keeps recording new episodes, unless you turn on **Stop recording this show too**. The one you deleted won't record again when it's repeated, as long as the guide gives the repeat an episode number. If you do want it again, open TVHeadend's own web page, find the episode under **Removed Recordings**, and delete its entry there.

### Files Freetvarr didn't record {#files-not-recorded}

A file that [Sonarr or Radarr](/guide/sonarr-radarr) downloaded is deleted through that app, so it goes to the app's recycle bin if you have one turned on. Connect the app in Settings before you delete any of its files. Without that, Freetvarr can't tell that the file belongs to Sonarr or Radarr, and it deletes it from the disk for good.

Any other file is deleted straight from the disk, unless it's outside your library folders. When you delete a single file, the dialog shows its full path first.

## If a recording isn't here

Give it a few minutes, then try **Sync now** in Settings → SYSTEM → [Activity](/guide/syncs). If it still doesn't show up, look for it in the recording log.

### Recording log

The log lists every recording TVHeadend has finished, including the ones that didn't make it into your library. It's in Settings → RECORDING → **Recording log**. Press a row to see what went wrong and what to do about it. [Unimported recordings](/guide/troubleshooting#unimported-recordings) goes through the causes.

A row that says **Not imported** was recorded with **Add to library** off, or didn't match a series while **Import every recording** was off. Press **Import** to add it to your library. If a row says **Not in library**, the file has gone from your library. While TVHeadend still has its copy, press **Import again** to bring it back.

<a id="not-in-tvheadend"></a>

Clearing a row only takes it off the list and doesn't delete any files. If the recording was never imported and TVHeadend still has it, the next sync lists it again.

<a id="re-scan-and-re-cut"></a>

You can also look for ads in a recording from here. That's covered in [One episode at a time](/guide/ad-removal#one-episode).
