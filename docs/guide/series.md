---
title: Series rules and folders
description: >-
  Record every episode of a show, change or cancel a series, and choose where
  the episodes are saved.
---

# Series rules and folders

Record a series once from the TV guide and you'll get every new episode, filed in its own folder in your media library. You can change how it records from the show's own page. All your series and their folders are in Settings → RECORDING → **Series rules**.

## Record a series {#how-a-series-recording-works}

1. Press any episode of the show in the [TV guide](/guide/tv-guide#recording-a-programme).
2. Choose **Every episode**.
3. Press **Record series**.

It records on that channel, whatever day and time it airs. The HD and SD versions of a channel count as separate channels, so if you choose the HD one, a repeat that only airs in SD won't record.

<a id="record-on-any-channel"></a>

If a show moves between channels, such as 7 and 7mate, turn on **Any channel** before you press **Record series**. For a series you already have, it's in [Recording options](/guide/recordings#recording-options) on the show's page.

Repeats are skipped as long as the guide gives them an episode number. When it doesn't, the same episode can record twice.

### What counts as the same show {#titles}

A series matches the show's whole title. *The Chase* also gets *The Chase: Celebrity Special*, but not *The Chase Australia* or *Beat The Chase*. Editions tagged with another country are left out, so in Australia *Say Yes To The Dress* doesn't record *Say Yes To The Dress: UK*.

If the show also goes by a longer name, such as *Richard Osman's House Of Games* for *House of Games*, record that one as a series of its own.

<a id="series-rows"></a>

## Pause or cancel a series {#cancel-a-series-recording}

To pause it, open the show's page, press **Recording options** and turn on **Pause recording**. Nothing new records until you turn it off again.

> [!WARNING]<br>
> If an episode is recording when you cancel, **Stop the episode on now** is already on. An episode stopped in its first 5 minutes is deleted. Turn the switch off to let it record to the end.

**Keep title match** is normally off. Leave it off and Freetvarr also forgets the settings for that show's folder, including ad removal, season folders and **Remove from TVHeadend after import**. Turn it on if you might record the show again and want to keep them.

To cancel a series:

1. In **Recording options**, press **Stop recording this show**.
2. Check both switches.
3. Press **Cancel series**.

You keep the episodes you already have, and their files stay where they are.

<a id="automatic-switch-on"></a>

## Other titles in the guide

A guide sometimes changes a show's name in the middle of a season, such as *Big Brother* to *Big Brother Australia*, and a series that only knows the old name stops recording.

When the old title disappears from the guide and the new one airs at the show's usual time on the same channel, Freetvarr normally switches to it and tells you on Home. If it can't be sure, Home shows a warning instead. Don't just close the warning, because that leaves the new title off. To record it:

1. Open Settings → RECORDING → **Series rules** and press the series.
2. Under **Other titles in the guide**, turn on the title that you want recorded as part of it.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/settings/system/series">
  <img src="../img/screenshot-series-drawer.png" alt="The Survivor series open in Series rules, with Survivor Australia listed under Other titles in the guide and its switch off" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

Make sure it really is the same show. *The Chase Australia* and *The Chase* are different shows that can air on the same channel. If Freetvarr turns on the wrong one, turn it off in the same place and it stays off.

## Where episodes are saved {#series-folder-names}

Each series gets a folder in your TV library, named after the show:

```text
Big Brother (AU) {tvdb-76237}/Season 17/Big Brother (AU) - S17E06.ts
```

The number is the show's ID on [TheTVDB](https://thetvdb.com/), an online TV database. It tells [Plex](https://www.plex.tv/) which show it is, so the Australian Big Brother doesn't end up with the American episodes. If you already have a folder for the show, Freetvarr uses that one, and if it can't work out which show it is, the new folder just gets the title.

When the guide has no episode number, the file name has the date the programme aired. An import never replaces a file that's already there. If the name is taken by something else, the new one gets `- copy 2` on the end ([Copy files in the library](/guide/troubleshooting#copy-files-in-the-library)).

### Check which show this is

If the folder has the wrong show's name, or no number:

1. In **Series rules**, press the series.
2. Press the **Show** row.
3. Pick your show, or press **None of these** to use the plain title.

If the folder already exists, you'll need to rename it as well.

### Rename a folder {#rename-folder}

> [!WARNING]<br>
> The rename moves everything in the folder, including videos that Freetvarr didn't record. If Plex already shows the folder, read [Renamed folders](/guide/plex#renamed-folders) first.

1. In **Series rules**, press the series, then press **Rename folder**. The button is only there when Freetvarr has a better name to suggest.
2. Check the new name and the number of other videos that move with it.
3. Press **Rename folder** again.

If [Sonarr](https://sonarr.tv/) also saves episodes in that folder, rename the series in Sonarr instead. A rename in Freetvarr makes Sonarr lose track of its files. Freetvarr only stops you when Sonarr's address is saved in [Settings](/guide/sonarr-radarr) and Plex lists the files, so check for yourself if either isn't set up.

### Choose the folder yourself {#edit-a-series-folder}

> [!WARNING]<br>
> A new folder in **Saves to** only applies to episodes from now on. The ones you have stay where they are, so the show ends up split between two folders.

1. In **Series rules**, press the series. If you see **Assign folder**, press that and choose the folder there.
2. Type a folder name in **Saves to**. It suggests folders you already have.
3. Press **Save**.

**Season folders** in the same place sets how the seasons are named. `Season {season}` gives you `Season 01`, and `Season {season_unpadded}` gives you `Season 1`.

## Remove from TVHeadend

[TVHeadend](https://tvheadend.org/) keeps its own copy of everything it records, even after the episode is in your library. Freetvarr can delete that copy for you. It's off until you turn it on for a series.

It may not save you any space, though. If your recordings and library share [one mount](/guide/configuration#one-shared-mount), as they do in a standard install, the two copies are normally the same file under two names and take up no extra space. Removing one frees space when the import had to make a full copy, or after Freetvarr has cut the ads or saved the episode as MKV.

> [!WARNING]<br>
> TVHeadend's copy is your spare, and removing it can't be undone.
>
> If the series also has its ads **Cut**, the original in your library is normally deleted after 7 days. With TVHeadend's copy gone too, there's then no untouched recording anywhere. If a cut took out part of the show, you can't get it back.
>
> A failed [MKV save](/guide/ad-removal#save-as-mkv-with-chapters) doesn't stop the removal. The `.ts` file stays in your library, but TVHeadend's copy goes.

To turn it on:

1. In Settings → RECORDING → **Series rules**, press the series.
2. Turn on **Remove from TVHeadend after import**.
3. Press **Save**.

It applies to new imports only. Freetvarr waits if someone is watching the recording, or if Plex didn't answer when it was told about the episode, and tries again at the next sync.

If the series is set to **Cut** and a cut fails, TVHeadend's copy stays. If you cut the ads later and that works, Freetvarr removes TVHeadend's copy at the next sync.

If the series is set to **Cut** while **Enable ad removal** is off, Freetvarr tries to remove TVHeadend's copy only once, right after the import. If that doesn't work, the copy stays until you remove it yourself.

You can also remove a single copy by hand. Open Settings → RECORDING → **Recording log**, press the recording, and press **Remove from TVHeadend**. If the episode has had its ads cut, the dialog says so. Once the 7 days are up, TVHeadend's copy is the only uncut one.

TVHeadend remembers that it recorded the episode, so a numbered repeat won't record again. To let it, delete the entry under **Removed Recordings** on TVHeadend's own web page. If a remove fails, see [TVHeadend 401 or 403](/guide/troubleshooting#tvheadend-401-or-403) or [Permission errors](/guide/troubleshooting#permission-errors).

## Title matches

A title match puts recordings in a folder by their title, even when there's no series for them. It doesn't record anything. It's handy for sport: a match on *NRL* puts *NRL Friday Night Football* in your NRL folder, but leaves *NRLW* out.

1. In Settings → RECORDING → **Title matches**, type the text under **Recording titles that contain**.
2. Under **Saves to**, enter the folder.
3. Press **Add title**.

If two folders match, the longer title wins. **Remove title match** forgets the folder's settings, but the recordings stay where they are.

## One-offs {#recordings-with-no-series}

A sports final or a special goes to the one-off folder, `/data/media/one-offs` in a standard install, in a folder of its own with the date and time in the file name:

```text
NRL Grand Final/NRL Grand Final - 2026-10-04 1930.ts
```

It's kept apart from your TV folder because Plex and similar apps try to match everything in a TV library to a known show. Add it to your media server as a separate library (in Plex, the type is **Other Videos**). [The one-off folder](/guide/configuration#the-one-off-folder) has the settings.

If a show ends up on the wrong side, you can [move it](/guide/recordings#wrong-shelf).

## Films

Films go to the one-off folder too, unless you set a **Movies folder** in Settings → RECORDING → Media library. With one set, they're named the way a movie library expects, such as `Isle Of Dogs (2018)/Isle Of Dogs (2018).ts`.

Freetvarr goes by the genre and length in the guide, so a long documentary can be taken for a film. To correct it, choose **Not a movie** or **This is a movie** on the programme in the TV guide, or in its **⋯** menu on Home. That sets the folder for the next recording. The files you already have stay where they are.
