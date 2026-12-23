---
title: Health
description: >-
  Find out what's wrong with Freetvarr, TVHeadend, the TV guide, your folders or
  Plex, and what to do about each check that fails.
---

# Health

Health checks everything Freetvarr relies on and tells you what to fix. It's in Settings → SYSTEM → **Health**.

1. Press **Run checks**.
2. Start with the first row under **NEEDS ATTENTION**. If there isn't one, start under **NEEDS A LOOK**, which has the warnings.
3. Do what the row says. **Read more** opens the steps for that problem.
4. Press **Run checks** again.

It's worth going from the top, because one problem often causes the next. If Freetvarr can't sign in to [TVHeadend](https://tvheadend.org/), for example, several other checks are skipped until it can.

Freetvarr also runs the checks on its own every 3 hours. If it finds something, you'll see a dot on the Settings icon. Amber means have a look when you get a chance, and red means something needs fixing. The dot can also be about a recording or a sync that failed, so if every check is fine, look in Settings → RECORDING → **Recording log** and Settings → SYSTEM → [Activity](/guide/syncs).

The checks don't change your settings or your recordings. The Hardlinks check puts an empty test file in your folders and deletes it again.

## TVHeadend

| Check                                                 | If there's a problem                                                                                                                                                                                 |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <a id="tvh-reach"></a>**TVHeadend connection**        | TVHeadend isn't running, or the address is wrong. See [Setup can't connect](/guide/troubleshooting#setup-connection-test).                                                                           |
| <a id="tvh-auth"></a>**TVHeadend login**              | TVHeadend rejected the username or password. See [Login refused](/guide/troubleshooting#tvheadend-401-or-403).                                                                                       |
| <a id="tvh-rights"></a>**TVHeadend user rights**      | The login works, but it's missing some rights. Tick the ones the check lists ([the full list](/guide/tvheadend-by-hand#_8-make-a-user-for-freetvarr)).                                               |
| <a id="tvh-open"></a>**TVHeadend open access**        | Anyone on your network can change TVHeadend without a login. [Secure TVHeadend](/guide/tvheadend-by-hand#_2-secure-tvheadend).                                                                       |
| <a id="tvh-box"></a>**TVHeadend freetvbox**           | Only shows if your tuner is a Fetch Mighty with Freetvbox. See [its messages](/guide/freetvbox#health-checks).                                                                                       |
| <a id="tvh-tuners"></a>**TVHeadend tuners**           | TVHeadend can't find a tuner, or none is turned on. See [Missing tuner](/guide/troubleshooting#missing-tuner). If all you have is [custom channels](/guide/custom-channels), this is only a warning. |
| <a id="tvh-channels"></a>**TVHeadend channels**       | There are no channels yet. See [No channels](/guide/troubleshooting#no-channels).                                                                                                                    |
| <a id="tvh-rules"></a>**TVHeadend series recordings** | A series might also record other shows with its name in their titles. Freetvarr tries to fix this after each sync. If the warning stays, the Freetvarr log says why.                                 |
| <a id="tvh-reception"></a>**TVHeadend reception**     | The channels it lists had poor reception on 2 or more days in the last week. Check the aerial lead and its plugs, then [the signal](/guide/hardware-requirements#reception-in-recordings).           |

## Guide

| Check                                           | If there's a problem                                                                                                                                                                                                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| <a id="guide-depth"></a>**Guide depth**         | The guide runs out within 2 days, or a lot of channels have nothing listed. See [Empty guide](/guide/troubleshooting#empty-guide). If it's about a changed address, run the **Guide** step in Settings → SYSTEM → Setup again. |
| <a id="guide-logos"></a>**Channel logos**       | A TVHeadend setting is hiding the logos. See [Missing channel logos](/guide/troubleshooting#missing-channel-logos).                                                                                                            |
| <a id="guide-other-titles"></a>**Other titles** | One of your series is in the guide under another name, so it won't record. Open the series and [turn that title on](/guide/series#other-titles-in-the-guide).                                                                  |

### Guide pictures

You get a warning when more than one in five titles over the next 2 days have no picture. Check that the computer can reach the internet, and that **Missing pictures** is on in Settings → WATCHING → **Film and TV info**. Pictures fill in after each guide load, so give it until the next one before you check again.

In Australia, Freetvarr also gets pictures from [Freeview](https://www.freeview.com.au/). If it says Freeview pictures are off, the Freetvarr user in TVHeadend needs the **Admin** right.

### Guide sources

Freetvarr can build the TV guide from more than one source and use the best one for each channel ([where the listings come from](/guide/tv-guide#where-the-listings-come-from)). If the source you picked has gaps, press **Switch to Automatic**. If TVHeadend isn't reading Freetvarr's guide any more, the guide address in TVHeadend has changed. [+1 channels](/guide/tvheadend-by-hand#_1-channels) has the address to put back.

Outside Australia and New Zealand, Freetvarr has no listings of its own, so the check looks at the guide you have in TVHeadend. When that's short, the check suggests a guide file for your country if there's one on Freetvarr's list. Those come from other people, and I haven't checked their licences.

### Category labeller {#guide-labeller}

You'll only see this if you added a TypeSafe key for the [category labeller](/guide/film-tv-info#category-labeller). If TypeSafe rejected the key, paste a new one in Settings → WATCHING → **Film and TV info**, or remove it. If you're out of credit, add some in the TypeSafe console and Freetvarr tries again within a day. Your other categories keep working either way.

## Storage

| Check                                                | If there's a problem                                                                                                                                                                   |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <a id="paths-recordings"></a>**Recordings folder**   | Freetvarr can't open the folder TVHeadend records into. See [Test path errors](/guide/troubleshooting#test-path-failures).                                                             |
| <a id="paths-match"></a>**TVHeadend recording path** | Freetvarr and TVHeadend disagree about where recordings go. See [Paths that don't match](/guide/troubleshooting#check-tvheadend-mismatch).                                             |
| <a id="paths-media"></a>**Media folder**             | Your library folder is missing, or Freetvarr can't write to it. See [Permission errors](/guide/troubleshooting#permission-errors).                                                     |
| <a id="paths-mounted"></a>**Library folders**        | A library folder is empty when it should have recordings in it, usually because a network share didn't mount. See [Empty library folder](/guide/troubleshooting#empty-library-folder). |

### Write access {#paths-write}

If Freetvarr can't write to the recordings folder, it may have to copy each recording into your library, and then you're storing it twice. The check covers the one-off folder too, and Freetvarr can't save one-offs there without write access. Set the same `PUID` and `PGID` for Freetvarr and TVHeadend in `.env`, or make the user it names the owner of the folder ([how to do that](/guide/troubleshooting#permission-errors)).

### Hardlinks {#paths-hardlink}

A hardlink lets one file sit in two folders without using any more space, and it's how a recording gets into your library straight away. When this check warns, Freetvarr makes full copies instead, and each recording takes twice the space until TVHeadend's copy is deleted. Usually the fix is [one shared mount](/guide/configuration#one-shared-mount).

### Free space {#disk-free}

When the disk fills up, recordings fail. You'll get a warning under 20GB or 10% free, and also when the recordings booked for the next 7 days won't fit. Under 10GB the check fails. It also tells you roughly how many hours of TV will still fit.

If you run Docker on a Mac or a Windows PC, the figure is for Docker's own virtual disk, so check how much space the computer has as well.

## Plex and syncs

| Check                                             | If there's a problem                                                                                                                                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <a id="plex-reach"></a>**Plex library**           | Freetvarr can't reach [Plex](https://www.plex.tv/), or Plex is looking at another folder. See [Plex not refreshing](/guide/troubleshooting#plex-not-refreshing).                                  |
| <a id="plex-oneoffs"></a>**Plex one-off library** | Plex still lists recordings that have moved. If there's a **Create placeholder file** button, press it, then see [One-offs that stay in Plex](/guide/troubleshooting#one-offs-that-stay-in-plex). |
| <a id="sync-health"></a>**Syncs**                 | The last sync failed, or some recordings didn't import. Settings → SYSTEM → [Activity](/guide/syncs) has the error. If the check says the sync schedule isn't running, restart Freetvarr.         |

## Live TV and the computer

| Check                                          | If there's a problem                                                                                                                                                                                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| <a id="live-encoder"></a>**Live TV encoder**   | HD channels are being converted by the processor, which is slow on a small NAS. See [Hardware transcoding](/guide/hardware-requirements#hardware-transcoding).                                                                                         |
| <a id="live-streams"></a>**Live streams**      | You've allowed more streams than this computer can keep up with, so the picture may stutter. Lower [Live streams at once](/guide/player#live-streams-at-once).                                                                                         |
| <a id="ads-comskip"></a>**Ad removal tools**   | [Ad removal](/guide/ad-removal) is on, but the programs it needs aren't installed. The Freetvarr Docker image includes them.                                                                                                                           |
| <a id="host-env"></a>**Time zone and network** | Choose your time zone in Settings → SYSTEM → **Schedule** ([Wrong times](/guide/troubleshooting#wrong-timestamps)). If it's about Docker bridge addresses, see [Other containers can't find Freetvarr](/guide/troubleshooting#container-name-lookups). |

### Allowed hostnames {#host-names}

A browser tried to open Freetvarr by a name it doesn't know, so it refused. If that was you, press the **Allow** button if there is one, or add the name in [Allowed hostnames](/guide/troubleshooting#allowed-hostnames).

> [!WARNING]<br>
> Only add names you use yourself. A name you don't recognise could be a website trying to get at Freetvarr through a browser on your network. If your list has `*` in it, take it out, because that lets any name in.
