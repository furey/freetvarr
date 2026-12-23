---
title: Updating Freetvarr
description: >-
  Update Freetvarr to the newest version, back it up first if you like, and
  go back to an older version if something goes wrong.
---

# Updating Freetvarr

Your settings, series, recordings and history all carry over when you update.

## Update

1. Read the [version notes](/guide/version-notes) for the releases since yours. A few of them ask you to change something first.
2. In a terminal in your [`freetvarr` folder](#the-compose-folder), download the new version:

   ```sh
   docker compose pull
   ```

3. Restart Freetvarr:

   ```sh
   docker compose up -d
   ```

This also updates [TVHeadend](https://tvheadend.org/), and [Plex](https://www.plex.tv/) if Freetvarr installed it for you. If TVHeadend has a new version too, the restart interrupts any recording that's running, so update when nothing is recording.

If you use a NAS container app, update the project there instead. It downloads the new images and restarts everything.

Freetvarr tells you when there's a new version in Settings → ABOUT → About Freetvarr. Press the version number beside **Updates** to see **How to update**, with the release notes and the commands to copy.

### The `freetvarr` folder {#the-compose-folder}

Every command here runs in the folder that holds your `docker-compose.yml`. The install script made one called `freetvarr` in the folder where you ran it. If you installed by hand or in a NAS container app, it's the folder you made.

## Back up

You don't have to back up before each update, because Freetvarr [copies its database](#automatic-snapshots) whenever an update is about to change it. A backup of your own also keeps the pictures you've uploaded. Put a copy on another disk as well, in case this one fails.

Freetvarr keeps its settings and history in `config/freetvarr`. (If you set `CONFIG_PATH` in your `.env` file, look in that folder instead of `config`.)

1. Stop Freetvarr:

   ```sh
   docker compose stop freetvarr
   ```

2. Copy the whole folder, not just `state.db`, because recent changes can be in the files beside it. Use a new name for each backup, such as the version you have now:

   ```sh
   cp -a config/freetvarr config/freetvarr-3.12.2
   ```

3. Start Freetvarr again. It doesn't add new recordings to your library while it's stopped:

   ```sh
   docker compose start freetvarr
   ```

TVHeadend keeps its settings and its list of recordings in `config/tvheadend`. To back that up too, do the same with the `tvheadend` service, but not while something is recording.

In a NAS container app, stop the project, copy the folders in the file manager, and start the project again.

## Version notes

Some releases change how something works, or need a change to your install. [Version notes](/guide/version-notes) lists them all, from 2.0.0 on.

<a id="_2-8-0"></a>
<a id="_2-10-0"></a>

## Go back to an older version

An older Freetvarr can't open a database that a newer one has changed, so you need to go back on both. Use one of these:

- [Restore a snapshot](#restore-a-snapshot), the copy Freetvarr made before the update.
- Restore [your own backup](#restore-a-backup).
- If you have neither, [undo the database changes](/guide/version-notes#going-back).

> [!WARNING]<br>
> A snapshot or a backup takes Freetvarr's settings and history back to the day it was made. Changes since then are lost. Your recordings stay on the disk.

Each way sets an older version in `docker-compose.yml`, and Freetvarr stays on it. When you're ready to update again, change the image back to `ghcr.io/furey/freetvarr:latest`.

If you set `CONFIG_PATH` in your `.env` file, use that folder in place of `config` in the commands below.

### Restore a backup

1. Stop Freetvarr:

   ```sh
   docker compose stop freetvarr
   ```

2. Rename the current folder, so you still have it:

   ```sh
   mv config/freetvarr config/freetvarr-new
   ```

3. Copy your backup into its place:

   ```sh
   cp -a config/freetvarr-3.12.2 config/freetvarr
   ```

4. In `docker-compose.yml`, change the image of the `freetvarr` service from `ghcr.io/furey/freetvarr:latest` to the version that the backup is from, such as `ghcr.io/furey/freetvarr:3.12.2`.
5. Start Freetvarr:

   ```sh
   docker compose up -d
   ```

In a NAS container app, stop the project, do steps 2 and 3 in the file manager, change the image, and start the project again.

### Restore a snapshot

Run these as the user that owns the `config` folder. In a NAS container app, stop the project and do steps 3 to 5 in the file manager.

1. Stop Freetvarr:

   ```sh
   docker compose stop freetvarr
   ```

2. Go to its folder and list the snapshots:

   ```sh
   cd config/freetvarr
   ls backups
   ```

   A name such as `state.db.pre-0055-to-3.6.0-20261202-070501Z` is the database from just before the update to 3.6.0, with the date and the time in UTC.
3. Rename the current database, so you still have it:

   ```sh
   mv state.db state.db.before-restore
   if [ -e state.db-wal ]; then mv state.db-wal state.db.before-restore-wal; fi
   ```

4. Delete the index file beside it. Freetvarr makes a new one:

   ```sh
   rm -f state.db-shm
   ```

5. Copy your snapshot into place, using its name:

   ```sh
   cp backups/state.db.pre-0055-to-3.6.0-20261202-070501Z state.db
   ```

6. Go back to the `freetvarr` folder that holds `docker-compose.yml`. With the standard `config` folder, that's:

   ```sh
   cd ../..
   ```

7. In `docker-compose.yml`, change the image of the `freetvarr` service from `ghcr.io/furey/freetvarr:latest` to the version you had before, such as `ghcr.io/furey/freetvarr:3.5.2`. If you leave it, the newer version makes the same changes again.
8. Start Freetvarr:

   ```sh
   docker compose up -d
   ```

If it doesn't start, look at the log with `docker compose logs freetvarr`. When the cause is file ownership, the log gives you the command to fix it.

### Go back without a backup

You can undo the database changes one at a time: see [Going back](/guide/version-notes#going-back) in the version notes.

## Automatic snapshots

Before an update changes the database, Freetvarr saves a copy in `config/freetvarr/backups`. It keeps the newest 3. Health shows the latest one under **Database snapshot**.

If there isn't enough free space for the copy, Freetvarr writes a warning in its log and updates anyway, so make sure the disk isn't nearly full before a big update.

If a change to the database fails, Freetvarr doesn't start, and the log gives you the steps to go back. Snapshots hold your passwords and keys, so treat them as private.

## Update automatically with Watchtower

[Watchtower](https://watchtower.nickfedor.com/) is a separate program that checks for new versions on a schedule and updates Freetvarr for you.

> [!WARNING]<br>
> Watchtower needs the Docker socket, which gives it full control of the computer it runs on. It can read and change any file. It also updates without reading the [version notes](/guide/version-notes). Add it only if you accept both.

Use the fork by Nick Fedor, as below. The original (`containrrr/watchtower`) [stopped in December 2025](https://github.com/containrrr/watchtower/discussions/2135) and [fails on Docker Engine 29](https://github.com/containrrr/watchtower/issues/2124). One person looks after the fork, so decide for yourself whether you trust it.

1. In `docker-compose.yml`, add this label to the `freetvarr` service, so that Watchtower updates Freetvarr and nothing else:

   ```yaml
     freetvarr:
       labels:
         - com.centurylinklabs.watchtower.enable=true
   ```

2. Add Watchtower under `services:`. This checks at 4am every day:

   ```yaml
     watchtower:
       image: ghcr.io/nicholas-fedor/watchtower:1.23.2
       container_name: watchtower
       restart: unless-stopped
       environment:
         - WATCHTOWER_LABEL_ENABLE=true
         - WATCHTOWER_SCHEDULE=0 0 4 * * *
         - WATCHTOWER_CLEANUP=true
       volumes:
         - /var/run/docker.sock:/var/run/docker.sock
         - /etc/localtime:/etc/localtime:ro
   ```

3. Start it:

   ```sh
   docker compose up -d
   ```

In a NAS container app, add the same lines to your project and start it again.

The version is fixed on purpose, so a new Watchtower doesn't get that access before you've read its [release notes](https://github.com/nicholas-fedor/watchtower/releases). TVHeadend and Plex still update only when you [update](#update) by hand.
