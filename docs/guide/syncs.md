---
title: Activity
description: >-
  When a finished recording turns up in your library, how to make it happen
  now, and what to do when a sync fails.
---

# Activity

When a recording finishes, Freetvarr files it in your media library about a minute later. It also checks every 30 minutes for anything it missed. Each check is called a sync.

You can see them in Settings → SYSTEM → **Activity**, on the **Syncs** tab. The **Now** tab shows what's running, recording and being watched at the moment.

## If a recording hasn't turned up

A recording normally runs 10 minutes past the listed end of the programme, so check that it has finished. Then:

1. Open the **Syncs** tab and press **Sync now**.
2. When it's done, press the sync to see what it imported and what it couldn't.

If something failed, the sync says what went wrong and how to fix it. If the recording isn't mentioned at all, look for it in the [recording log](/guide/recordings#recording-log), or go through [Unimported recordings](/guide/troubleshooting#unimported-recordings).

A big recording can take a while if Freetvarr has to make a full copy of it, and finding the ads takes even longer. **Now** shows how far along it is.

## Change how often it syncs {#scheduled-and-manual}

1. Open Settings → SYSTEM → **Schedule**.
2. Pick a **Sync schedule**: every 15 minutes, every 30 minutes, every hour, or **Custom**.
3. Press **Save settings**.

**Custom** takes a [cron expression](https://crontab.guru/), such as `0 */2 * * *` for every two hours. Don't use a date that doesn't exist, like 31 February, to switch syncs off. That also stops the one after each recording.

## Restarts {#restart-during-a-sync}

You can restart Freetvarr in the middle of a sync. It puts back the original of any half-finished ad cut, and the next sync does the imports that were left.

## Sync history {#history}

The list keeps the latest 500 syncs, and hides the ones that found nothing new. Deleting a sync, or pressing **Clear history**, only tidies the list. Your recordings stay.

## Pull to refresh

In the [Home Screen app](/guide/getting-started#_4-save-it-as-an-app) on an iPhone, you can pull down from the top of a page to reload what's on it.
