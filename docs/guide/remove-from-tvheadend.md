---
title: Remove from TVHeadend
description: >-
  Optional remove-after-import through TVHeadend's DVR API, once the file is
  in your library (and the Plex refresh succeeds, if you use Plex).
---

# Remove from TVHeadend

<Illustration name="removes-that-work" />

Once an episode is in your library, you no longer need the copy in [TVHeadend](https://tvheadend.org/)'s recordings folder. Freetvarr can remove it after the import (Freetvarr's hardlink or copy of the finished recording into your media library) and after the Plex refresh, if you use [Plex](/guide/plex). This is optional, and you turn it on per series.

## How it works

Freetvarr deletes the recording file and keeps TVHeadend's entry for it. That entry is how TVHeadend knows the episode is already recorded. Before a series recording records a repeat, TVHeadend's duplicate check looks for an earlier entry with the same episode. If the entry is gone, TVHeadend records the repeat, and the next [sync](/guide/syncs) imports the same episode again.

For each recording, Freetvarr makes these calls to TVHeadend's DVR API (its web API for recordings), in this order:

1. `idnode/delete` on any re-record TVHeadend has scheduled for the recording ([Re-records](#re-records)).
2. `idnode/save` sets the entry's **DVR log retention** to `Forever`. The entry otherwise takes the **Recording info retention period** of the DVR profile (TVHeadend's recording settings), which defaults to `On file removal` and drops the entry as soon as the file goes.
3. `dvr/entry/prevrec/set` marks the entry as previously recorded. The mark survives a TVHeadend restart and stops TVHeadend from re-recording the entry.
4. `dvr/entry/remove` deletes the file. The entry moves to TVHeadend's **Removed Recordings** tab.

These calls go straight to TVHeadend on your home network, with no cloud service involved.

## Re-records

A TVHeadend DVR profile can re-record a recording that has too many data errors. TVHeadend then schedules the next broadcast of the same episode as a child entry of the first recording. Freetvarr still imports the first recording and shows the errors as a warning on the Recorded step. Once that import succeeds, the re-record is unwanted, so Freetvarr deletes the child entry before it removes the parent. On TVHeadend `4.3-2794~g5ce3ff63c`, a parent removed while its re-record was still scheduled was followed by a TVHeadend crash. Deleting the child first avoids that state.

## Duplicate detection

Freetvarr's series recordings use the TVHeadend `Record if different episode number` setting. The kept entries let that setting skip a repeat of an imported episode. The setting needs an episode number on both sides. A repeat that the TV guide lists without one still records, and Freetvarr imports it again.

To let TVHeadend record an episode again, delete its entry in the **Removed Recordings** tab of TVHeadend's web interface. The entries hold no video, so they use almost no disk space.

## Turn it on

Remove after import is a per-series switch in [Series rules](/guide/series#edit-a-series-folder). Press a series, turn on **Remove from TVHeadend after import**, then press **Save**. Turn it on for series you are happy to keep only in your media library. Leave it off for anything you want a second copy of.

## When it removes

Freetvarr removes a recording only after it imports the file, and only when these checks pass:

- **The Plex guard.** If Plex is set up and the library refresh after the import failed, Freetvarr skips the remove and the recording stays in TVHeadend for now. To turn this off, switch off **Wait for Plex before removing recordings from TVHeadend** in Settings → RECORDING → Plex.
- **Playing now.** While someone plays a recording, Freetvarr does not remove it from TVHeadend.
- **The library file.** Freetvarr reads the library file before each remove. If the file is missing, empty, or unreadable, TVHeadend keeps its copy.
- **The cut guard.** For a show whose ad removal is in **Cut** mode (Freetvarr cuts the ad breaks out of its copy), the TVHeadend copy is the last untouched original once Freetvarr has rewritten the local file. The remove waits for the cut to pass its checks. A failed cut keeps the original ([Ad removal](/guide/ad-removal)).

A remove that Freetvarr skipped, or that TVHeadend refused, runs again at each sync until it works, while **Remove after import** stays on for that series. If Freetvarr restarts during an ad scan of such a recording, it stops trying, and you remove the recording yourself. Episodes imported before you turned the switch on stay in TVHeadend.

Removed recordings stay in the [recording log](/guide/recordings#not-in-tvheadend) until you clear them. The **TVHeadend** filter set to **Not in TVHeadend** lists them.

**Delete** in [Recordings](/guide/recordings#delete-episodes) uses the same calls when it removes a recording from TVHeadend, so a deleted episode does not record again either.

## If a remove fails

- **"Recording(s) not in TVHeadend's finished list"** means the entry has left TVHeadend's **Finished Recordings** tab, usually because you removed or deleted it in TVHeadend's own web interface. Nothing needs fixing (the row stays as it is).
- **An HTTP `401` or `403`** means the Freetvarr user lacks DVR rights. In TVHeadend's web interface, tick **Video recorder** `Basic`, `View all`, and `Manage all` under **Configuration → Users → Access Entries** (`Manage all` covers recordings another user scheduled). See [TVHeadend](/guide/tvheadend-by-hand#_8-make-a-user-for-freetvarr).
- **A file that won't disappear** is a permissions problem, not an API one. TVHeadend deletes the file as its own user, so check that `PUID` and `PGID` (the user and group IDs that own the files) in the `.env` file match across both [Docker](https://docs.docker.com/) containers ([Compose environment](/guide/configuration#compose-environment)).
