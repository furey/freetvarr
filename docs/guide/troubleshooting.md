---
title: Troubleshooting
description: >-
  Fixes for the things that go wrong with Freetvarr: the TVHeadend login, tuners,
  channels, the TV guide, recordings, Plex and playback.
---

# Troubleshooting

Start with Settings → SYSTEM → [Health](/guide/doctor) and press **Run checks**. It finds most problems and links to the fix. If it doesn't, look for what you're seeing below.

Before you run any `docker compose` command below, open a terminal on the computer that runs Freetvarr and go to the `freetvarr` folder (the one with `docker-compose.yml` in it).

## Connecting to TVHeadend

### Login refused {#tvheadend-401-or-403}

You see `TVHeadend rejected the credentials`, with `HTTP 401` or `HTTP 403`. Go through these in order:

1. In Settings → SYSTEM → **TVHeadend**, type the username and password again and press **Test connection**.
2. In [TVHeadend](https://tvheadend.org/)'s web interface, open **Configuration → Users → Passwords**. Check that the user is there, spelt the same way, with **Enabled** ticked. This is where the password lives, not on the access entry.
3. Open **Configuration → Users → Access Entries** and check that the same user has **Enabled** ticked.
4. In that entry, check that **Allowed networks** covers the computer that runs Freetvarr. If the TVHeadend address in Freetvarr is `http://127.0.0.1:9981`, it has to include `127.0.0.1`.
5. If the login works but some things still give a `403`, tick the missing [rights](/guide/tvheadend-by-hand#_8-make-a-user-for-freetvarr) on that entry.

TVHeadend reads its access entries from top to bottom, so an entry above yours can get in the way.

### Setup can't connect {#setup-connection-test}

Look for the message under the TVHeadend address:

| Message                           | What to do                                                                                                                |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `TVHeadend URL is not configured` | Enter the address, such as `http://192.168.1.10:9981`. Use the computer's IP address. `http://tvheadend:9981` won't work. |
| `ECONNREFUSED`                    | TVHeadend isn't running, or isn't at that address. Run `docker compose logs tvheadend` to see why.                        |
| `ECONNABORTED` or `EHOSTUNREACH`  | There was no answer from that address. Check it, and check that the computer is on.                                       |
| `ENOTFOUND`                       | Your network doesn't know that name. Use the IP address.                                                                  |
| Connected, but no channels        | See [No channels](#no-channels).                                                                                          |
| Connected, but no tuners          | See [Missing tuner](#missing-tuner), or give the Freetvarr user the **Admin** right in TVHeadend.                         |

### TVHeadend's own login or wizard

<a id="tvheadend-admin-login"></a>
<a id="setup-wizard-keeps-opening"></a>

If TVHeadend's web interface won't take your admin password, you can get back in with [`--noacl`](/guide/tvheadend-by-hand#securing-by-hand) and set a new one. If its setup wizard opens every time, go through it once more and finish or cancel it.

### TVHeadend crashes at start {#tvheadend-crash-on-start}

If its log stops with signal `11` just after `Purging obsolete autorec entries for current schedule`, that's a bug in TVHeadend, [fixed in September 2026](https://github.com/tvheadend/tvheadend/commit/5acec7ee5c294d887b6ad9858d664e36f095df8c). Back up TVHeadend's config folder, then update its Docker image.

### Freetvarr won't start {#csrf-secret}

If its log says `cannot save the CSRF secret`, Freetvarr can't write to its own config folder. Make the user in your `.env` file the owner of `config/freetvarr` ([Permission errors](#permission-errors)), then run `docker compose up -d freetvarr`.

## Channels and guide

### Missing tuner

TVHeadend can't see your tuner, so setup and Health can't either.

1. Check that the tuner has power and a network cable. An [HDHomeRun](https://www.silicondust.com/hdhomerun/) should open in your browser at `http://<tuner-address>/tuners.html`.
2. In Settings → SYSTEM → Setup, press **Channels**, then **Enter the tuner's address**, and type its IP address. You'll need this on a Mac or a Windows PC, or if the tuner is on another part of your network. On a Mac or a Windows PC, fill in **This computer's address** as well.
3. If you wrote your own Docker Compose file, check that both services have `network_mode: host`. TVHeadend can't look for tuners on your network without it.
4. For a USB or PCIe tuner, pass `/dev/dvb` into the `tvheadend` container.

If TVHeadend lists the tuner under **Configuration → DVB Inputs → TV adapters** but Health says it sees none, give the Freetvarr user the **Admin** right.

For a tuner plugged straight into a spare port on your NAS, see [Direct to a spare NAS port](/guide/hardware-requirements#direct-to-a-spare-nas-port). For a Fetch Mighty, see [Freetvbox's messages](/guide/freetvbox#health-checks).

### No channels

Press **Channels** in Settings → SYSTEM → Setup and scan again. If you're not sure of your transmitter, try another one near you, because the wrong one finds nothing. A scan only adds channels.

If you set TVHeadend up yourself, look at **Configuration → DVB Inputs** in its web interface:

- In **TV adapters**, each tuner needs **Enabled** ticked and a network chosen.
- In **Muxes**, if they all say `FAIL`, it's the wrong transmitter or an aerial problem. (A mux is a group of channels sent together.)
- If the muxes say `OK`, the channels only need adding. In **Services**, press **Map all**.

A channel that's switched off in TVHeadend doesn't show in Freetvarr.

### Empty guide

If the guide is empty, or only goes a day ahead, run the **Guide** step in Settings → SYSTEM → Setup. If there's no guide for your region, [load one yourself](/guide/tvheadend-by-hand#_6-load-the-xmltv-guide). Without one, you only get what's in the TV signal, and in Australia that's about a day.

If you loaded one and nothing shows, the channels probably aren't linked to it. In TVHeadend, link them under **Configuration → Channel/EPG → EPG Grabber Channels**, then press **Re-run internal EPG grabbers**. A grabber you've only just installed needs TVHeadend to restart before it appears.

After a fix in TVHeadend, Freetvarr can take an hour to catch up. To load the guide now, run:

```sh
docker compose restart freetvarr
```

### Wrong programmes on a channel

The channel is linked to the wrong listings. In the TV guide, press **Channels**, then the pencil beside the channel, pick the right listings, and press **Save** ([Channel listings](/guide/tv-guide#channel-listings)). Then check [Scheduled](/guide/recordings#scheduled), because a recording that was booked from the wrong listings might be for the wrong show.

### Missing channel logos

- If every logo is missing, TVHeadend may be looking for logo files (picons) that aren't there. In its web interface, open **Configuration → General → Base** and untick **Prefer picons over channel icons**. If you can't see it, set the view level to **Expert**.
- If one is missing, check that the channel [has listings](#wrong-programmes-on-a-channel), since the logo often comes with them.
- If the logos come from the guide, the Freetvarr user in TVHeadend needs the **Admin** right, and the computer needs to reach the internet. This prints `200` when it can:

  ```sh
  docker exec freetvarr node -e "fetch('https://example.com').then((r) => console.log(r.status))"
  ```

For missing programme pictures, see [Film and TV info](/guide/film-tv-info#missing-pictures).

## Recordings

### What the status means

Settings → RECORDING → **Recording log** lists what TVHeadend has recorded and what happened to it. Press a row to see the full error.

| Status             | What to do                                                                                                                               |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Not imported**   | It was left in TVHeadend because of [a setting](#unimported-recordings), or it's [only on your Freetvbox](#skipped-recordings).          |
| **Skipped**        | Freetvarr couldn't find the file, or had nowhere to put it. See [Skipped recordings](#skipped-recordings).                               |
| **Partial**        | The copy in your library came up short. The next sync tries again. See [Partial recordings](#partial-recordings).                        |
| **Failed**         | The import hit an error, often a [full disk](#full-disk) or a [folder it can't write to](#permission-errors). The next sync tries again. |
| **Replaced**       | Another app put its own file there. See [Replaced recordings](#replaced-recordings).                                                     |
| **Not in library** | The file has gone from your library. If TVHeadend still has its copy, press **Import again**.                                            |

### Finished, but not in my library {#unimported-recordings}

Freetvarr imports a recording about a minute after it finishes. If the show's been over for 10 minutes, open Settings → SYSTEM → [Activity](/guide/syncs), then **Syncs**, and press **Sync now**.

If it still isn't there, find it in the recording log. **Not imported** means one of these:

- You recorded it with **Add to library** off. Press **Import**.
- **Import every recording** is off in Settings → RECORDING → Media library, and the show has no series folder. Press **Import**, or turn that setting on.

If the **Sync** button on a series is greyed out, its folder is switched off. Open the row and press **Save** to switch it back on.

### Skipped recordings

| Message                                         | What to do                                                                                                                                                            |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Recording file not found                        | If the show ended in the last 10 minutes, wait for the next sync. Otherwise, check that Freetvarr can see [TVHeadend's recordings folder](#check-tvheadend-mismatch). |
| Recording path does not match                   | [The two paths](#check-tvheadend-mismatch) need fixing.                                                                                                               |
| Recording file is outside the recordings folder | It's a link to a file somewhere else. Move the real file into the folder that TVHeadend records to.                                                                   |
| TV, One-off or Movies folder not found          | Freetvarr won't create a missing library folder. Mount it, or correct it in Settings → RECORDING → Media library.                                                     |
| TV, One-off or Movies folder is empty           | See [Empty library folder](#empty-library-folder).                                                                                                                    |
| On the Freetvbox box only                       | You can watch it in Freetvarr. To add it to your library, [copy it off the box](https://furey.github.io/freetvbox/freetvarr).                                         |
| Copy not finished                               | Let the copy from your Freetvbox finish. It comes in once the file hasn't changed for 5 minutes.                                                                      |

### Empty library folder

This usually means your media share wasn't connected when Freetvarr started, so it sees an empty folder where your library should be. Until that's fixed, it won't import into the folder or remove anything from TVHeadend, and your shows stay listed.

1. Mount the share on the computer.
2. Run `docker compose restart freetvarr`. A share that's mounted later doesn't reach a container that's already running.
3. Press **Sync now** in Settings → SYSTEM → [Activity](/guide/syncs), under **Syncs**.

If you emptied the folder on purpose, or moved your library somewhere else, Freetvarr won't import again until you delete the old recordings from its list.

> [!WARNING]<br>
> Deleting a recording in Freetvarr deletes TVHeadend's copy too. Save any you want to keep, then [delete the old recordings](/guide/recordings#delete-episodes).

### Partial recordings

**Import came up short** means the file in your library is smaller than TVHeadend's. The next sync tries again. If it stays that way, check that the library disk has space and that Freetvarr [can write to it](#permission-errors).

**TVHeadend reported a problem** means the recording itself may have gaps or stop early, and importing it again won't help. Play it to see. If it's broken up, check the aerial and [the channel's signal](/guide/hardware-requirements#checking-the-signal).

### Full disk

Free up some space, and the next sync brings the recording in. Do it soon, because TVHeadend can't record to a full disk either. If each recording is stored twice, [one shared mount](/guide/configuration#one-shared-mount) stops that, and you can have Freetvarr [remove TVHeadend's copy](/guide/series#remove-from-tvheadend) after each import.

### Permission errors

Freetvarr and TVHeadend both work on the same files, so they have to run as the same user, and that user has to own the folders.

1. In your `.env` file, check `PUID` and `PGID`. Both services use them.
2. See who owns the folder named in the message, with its real path on the computer in place of `<host-folder>`:

   ```sh
   ls -ldn <host-folder>
   ```

3. If the numbers are different, make that user the owner of the folder and everything in it. Check the path before you press `Enter`, because this changes the owner of every file inside:

   ```sh
   sudo chown -R <PUID>:<PGID> <host-folder>
   ```

4. If you changed `.env`, run `docker compose up -d`.

### Test path errors {#test-path-failures}

<a id="slow-imports"></a>

**Test path** in Settings → RECORDING → Media library looks for the folder inside Freetvarr's container, so it needs the path from there and not the one on your computer.

- **"does not exist inside the container"**: the Docker Compose file doesn't share that folder with Freetvarr. Add it under `volumes:` of the `freetvarr` service, then run `docker compose up -d freetvarr`.
- **"is not readable"** or **"is not writable by the container user"**: see [Permission errors](#permission-errors).
- **"so imports copy each file"**: it still works, but imports are slow and take twice the space. Put recordings and library on one disk, and [share one folder that holds both](/guide/configuration#one-shared-mount).

### Paths that don't match {#check-tvheadend-mismatch}

The same folder often has a different path in TVHeadend and in Freetvarr, so Freetvarr needs both. Press **Check TVHeadend** in Settings → RECORDING → Media library.

- **"TVHeadend has no recording path"**: [set one](/guide/tvheadend-by-hand#_7-set-the-recording-path) in TVHeadend.
- **"TVHeadend records to …, not …"**: put the first path in **As TVHeadend sees it**, under **RECORDINGS FOLDER**. Then check that **As Freetvarr sees it** is the same folder from Freetvarr's side ([The two recordings paths](/guide/configuration#the-two-recordings-paths)).

### Replaced recordings

This is usually [Sonarr](https://sonarr.tv/), when it saves to the same library folder. When it downloads a better copy, it moves Freetvarr's file to its recycle bin. To keep your recordings, open the series in Sonarr and stop monitoring the episodes that Freetvarr records.

### Files named "copy 2" {#copy-files-in-the-library}

There was already a file with that name, and Freetvarr didn't put it there, so it left the file alone and saved the recording beside it. Watch both and delete the one you don't want. Use **Delete episode** in Freetvarr for Freetvarr's copy, which deletes TVHeadend's as well.

### Same episode recorded twice

<a id="duplicate-episode-recordings"></a>
<a id="repeat-recordings"></a>

If it records twice in a row, TVHeadend is trying again because of a poor signal. Set **Re-record if errors** to `0` in [its recording profile](/guide/tvheadend-by-hand#_7-set-the-recording-path).

If it's a repeat on another day, the guide probably left out the episode number, so TVHeadend couldn't tell. You can skip it in [Scheduled](/guide/recordings#scheduled). It also happens if you delete the episode's entry in TVHeadend, under **Removed Recordings**, because that's how TVHeadend knows it already has it.

### Scheduled recordings vanished

TVHeadend lost its guide in a restart, and dropped the recordings with it. They come back when the guide does. To hurry that along, press **Re-run internal EPG grabbers** in TVHeadend, under **Configuration → Channel/EPG → EPG Grabber**. To stop it happening again, have TVHeadend [save the guide](/guide/tvheadend-by-hand#saving-the-guide).

### Recordings an hour out after a clock change

Some broadcasters send the wrong times for a while after daylight saving starts or ends. In TVHeadend, press **Re-run internal EPG grabbers** under **Configuration → Channel/EPG → EPG Grabber**, then check the times in its **Electronic Program Guide** tab. If you load a guide from the web, [give it priority](/guide/tvheadend-by-hand#guide-priority) over the one in the TV signal.

### Ads missed, or the show cut {#ad-detection-errors}

If it cut part of the show, open the episode's menu and press **Put the original back**. Do it soon: by default the original is deleted after 7 days.

No ad detection gets it right every time, and some channels are harder than others. Set the series to **Detect** and check the breaks it finds before you go back to **Cut**. A second or two either side of a break is normal. The settings that come with Freetvarr suit Australian channels, so anywhere else you may need [your own `comskip.ini`](/guide/ad-removal#your-own-comskip-settings).

## Plex

### Plex not refreshing

Press **Refresh Plex now** in Settings → RECORDING → Plex. Then look for the message:

| Message                             | What to do                                                                                                            |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `Plex HTTP 401`                     | [Get the Plex token](/guide/plex#the-token) again.                                                                    |
| `Plex HTTP 404`                     | Pick the **TV library** again from the list.                                                                          |
| `ECONNREFUSED` or `ECONNABORTED`    | [Plex](https://www.plex.tv/) isn't running, or the address is wrong. It should look like `http://192.168.1.10:32400`. |
| It worked, but the show isn't there | Plex is looking at a different folder. Add [the library folder](/guide/plex#the-library-folder) to its TV library.    |

<a id="plex-token-auto-detect"></a>

If **Auto-detect token** can't find `Preferences.xml`, [The token](/guide/plex#the-token) says where to look, or how to paste the token in yourself.

### One-offs that stay in Plex

Plex sometimes keeps listing recordings after their files have moved out of the one-off folder. If the **Plex one-off library** check in [Health](/guide/doctor#plex-oneoffs) has a **Create placeholder file** button, press it. Then, in Plex, scan the one-off library and use **Empty Trash** on it.

### Wrong country in Plex

Plex has picked another country's version of the show, such as the US *Big Brother* for the Australian one.

1. In Freetvarr, open Settings → RECORDING → Series rules and press the series.
2. Look at the **Show** row. If it's the wrong show, press it and pick the right one.
3. Read [Renamed folders](/guide/plex#renamed-folders), so you don't lose the old items in Plex before the new ones appear.
4. Press **Rename folder**, then **Rename folder** again.
5. If Plex still has it wrong after its next scan, use **Fix Match** on the show in Plex.

If Freetvarr says that Sonarr also saves to that folder, rename the series in Sonarr, then use **Fix Match**.

## Watching

### Playback failed on HD channels

If SD channels play but HD ones don't, run this:

```sh
docker compose logs freetvarr | grep "\[live\] video"
```

| The line includes                              | What to do                                                                                                                                    |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `LIVE_TV_TRANSCODE=copy`                       | Chrome can't play HD channels this way. Remove that line from `.env`, then run `docker compose up -d freetvarr`.                              |
| `pass /dev/dri into the container`             | Freetvarr is using the processor. To use the graphics chip, set up [hardware transcoding](/guide/hardware-requirements#hardware-transcoding). |
| `permission denied for uid …`                  | Set `RENDER_GID` in `.env` to the number that `stat -c %g /dev/dri/renderD128` prints, then run `docker compose up -d freetvarr`.             |
| `VAAPI test encode failed`                     | The graphics chip or its driver doesn't support it, so Freetvarr uses the processor.                                                          |
| `is not one of auto, hardware, software, copy` | There's a typo in `LIVE_TV_TRANSCODE` in your `.env`.                                                                                         |

If the channel plays but stutters, the processor can't keep up. Pick a smaller picture in the player, or set up hardware transcoding.

### "The stream is no longer available" {#stopped-live-stream}

Press the channel again. This happens when Freetvarr restarts, for example after an update. If it keeps happening, check [Health](/guide/doctor).

### AirPlay error on the TV

The TV can't reach the address you have open in Safari. At home, open Freetvarr at its home address, such as `http://192.168.1.10:3733`, and press AirPlay again. To use a Tailscale address, the Apple TV needs Tailscale too ([AirPlay away from home](/guide/away-from-home#airplay)).

### Missing captions

Not every programme has captions, and some players can't show the kind that Australian channels send. If they work in Freetvarr but not in another app, see [Captions in other apps](/guide/live-tv#captions-in-other-apps).

### A "Live Caption" box in Chrome {#chrome-live-caption}

That box is Chrome's own captions, made from the sound, and not the channel's. To turn it off, open `chrome://settings/accessibility` and switch off **Live Caption**. For the real ones, press **Captions** in Freetvarr's player.

### Wrong times {#wrong-timestamps}

Choose your time zone in Settings → SYSTEM → **Schedule**. Freetvarr uses it on every device, wherever you are, and it wins over a `TZ` line in your `.env` file.

If the times are wrong in TVHeadend too, fix the clock and time zone on the computer that runs it, or set `TZ` in `.env` (such as `Australia/Sydney`) and run `docker compose up -d`.

## Network and access

### Hostname not allowed {#allowed-hostnames}

Freetvarr doesn't know the name you opened it by. IP addresses and one-word names such as `nas` always work, and so do names that end in `.local` or `.lan`. Add any other name you use, such as a Tailscale or reverse proxy name:

1. Open Freetvarr by its IP address, such as `http://192.168.1.10:3733`.
2. Open Settings → SYSTEM → Setup → **Allowed hostnames**.
3. Type the name, without `http://` or a port, and press **Add**.

> [!WARNING]<br>
> Only add names you use. The list stops a website you visit from getting at Freetvarr through your browser. Adding `*` turns that protection off.

For a Home Screen app, add the name from another device. [Configuration](/guide/configuration#allowed-hostnames) covers reverse proxies, wildcards and the `.env` file.

### Other containers can't find Freetvarr {#container-name-lookups}

The name `freetvarr` doesn't work from another container, because Freetvarr is on your computer's own network and not on Docker's. Use the computer's IP address, such as `http://192.168.1.10:3733`.

If Health says that Freetvarr only has Docker bridge addresses, add `network_mode: host` to the `freetvarr` service in `docker-compose.yml`, remove its `ports:` if it has any, and run `docker compose up -d`.

## Reporting a bug

If you're still stuck, or you think it's a bug, start a thread in [Discussions](https://github.com/furey/freetvarr/discussions). Say what you did, what you expected, and what happened instead. Press **Copy** under **VERSIONS** in Settings → ABOUT → About Freetvarr and paste that in too. If there's a newer version out, it says so there, and it's worth [updating](/guide/updating#update) first.
