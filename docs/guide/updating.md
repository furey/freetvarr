---
title: Updating Freetvarr
description: >-
  Back up, update Freetvarr with Docker Compose, read what changes in each
  release, and go back to an older version.
---

# Updating Freetvarr

Freetvarr runs as a [Docker](https://docs.docker.com/) container. To update it, you download the newest Freetvarr Docker image and restart the container. Your settings, series rules, connections, and recording history carry over.

The steps, in order:

1. Read the [version notes](#version-notes) for the releases between your version and the newest one.
2. Optional: [back up](#back-up) the Freetvarr settings folder.
3. [Update](#update).

Before an update changes the database, Freetvarr saves a copy of the database by itself ([Automatic snapshots](#automatic-snapshots)). A backup by hand also keeps the rest of the settings folder, such as your uploaded pictures.

## The compose folder

Each command on this page runs in the folder that holds your `docker-compose.yml`:

- **Installed with the install script**: the script made a folder called `freetvarr` in the folder where you ran it (e.g. `~/freetvarr`), and its final message shows the update command with that folder.
- **Set up by hand**: the folder where you saved `docker-compose.yml`.
- **Set up as a project in a NAS container app** (e.g. Synology [Container Manager](https://www.synology.com/en-global/dsm/feature/container-manager)): the folder you made for the project (e.g. `docker/freetvarr`).

## Back up

A backup by hand is optional: [automatic snapshots](#automatic-snapshots) keep the database. Make one when you want a copy of the whole settings folder. The copy also holds the `backups` folder with the automatic snapshots.

Freetvarr keeps its database and settings in a folder called `freetvarr`, inside the `config` folder next to your `docker-compose.yml` (the setting `CONFIG_PATH` in the `.env` file beside `docker-compose.yml` can move the `config` folder). The database is the file `state.db`. Its most recent changes sit in two files beside it, `state.db-wal` and `state.db-shm`, so always copy the whole folder:

1. Open a terminal in the [compose folder](#the-compose-folder).
2. Stop Freetvarr:

   ```sh
   docker compose stop freetvarr
   ```

3. Copy the whole `config/freetvarr` folder somewhere safe, such as `config/freetvarr-backup`.

In a NAS container app, stop the project, copy the `config/freetvarr` folder in the NAS file manager, and start the project again.

A backup matters most before an update that changes the database, because an older Freetvarr cannot always open a database that a newer one updated. Without a backup, you can undo database changes one at a time ([Go back without a backup](#go-back-without-a-backup)). [Backups](/guide/configuration#backups) also covers the settings folder of [TVHeadend](https://tvheadend.org/).

## Automatic snapshots

When an update has database changes to make, Freetvarr copies the database before it makes them. The copy goes in the `backups` folder of the settings folder, such as `config/freetvarr/backups`, and has a name like this:

```text
state.db.pre-0055-to-3.6.0-20261202-070501Z
```

- **`pre-0055`**: the database had change `0055` as its newest change. Each [version note](#version-notes) names the database change that its release adds.
- **`to-3.6.0`**: the Freetvarr version that made the database changes.
- **`20261202-070501Z`**: the date and time of the copy, in UTC.

Freetvarr keeps the newest 3 snapshots and deletes older ones after an update that works. It never deletes other files, such as a backup that you made by hand. An update with no database changes takes no snapshot. Health shows the newest snapshot under **Database snapshot**.

Freetvarr copies the database while it runs, so the copy is complete without the `state.db-wal` and `state.db-shm` files. Only the user that Freetvarr runs as can read it, because the database holds your passwords and keys.

When the disk has too little free space for the copy and some space to spare, Freetvarr writes a warning in its log, updates the database without a copy, and starts as usual. It does the same when the copy fails for another reason. To see the log, run:

```sh
docker compose logs freetvarr
```

If a database change fails, Freetvarr stops, and the log names the snapshot and the commands to restore it. The container then restarts and tries again. A try within 6 hours keeps the same snapshot; a later try takes a new one.

### Restore a snapshot

1. Open a terminal in the [compose folder](#the-compose-folder).
2. Stop Freetvarr:

   ```sh
   docker compose stop freetvarr
   ```

3. Go to the settings folder:

   ```sh
   cd config/freetvarr
   ```

4. Keep the current database, and its newest changes in `state.db-wal`, under other names:

   ```sh
   mv state.db state.db.before-restore
   if [ -e state.db-wal ]; then mv state.db-wal state.db.before-restore-wal; fi
   ```

5. Delete `state.db-shm`, the index that SQLite keeps beside the database. SQLite makes a new one:

   ```sh
   rm -f state.db-shm
   ```

6. Copy the snapshot to `state.db`. Use the name of your snapshot:

   ```sh
   cp backups/state.db.pre-0055-to-3.6.0-20261202-070501Z state.db
   ```

7. Go back to the compose folder:

   ```sh
   cd ../..
   ```

8. In your `docker-compose.yml`, change the image of the `freetvarr` service from `ghcr.io/furey/freetvarr:latest` to the version you had before the update, such as `ghcr.io/furey/freetvarr:3.5.2`. The newer version would make the same database changes again at its next start.
9. Start Freetvarr:

   ```sh
   docker compose up -d
   ```

Run the commands as the user that owns the settings folder. If Freetvarr cannot write to `state.db` after the restore, it stops at start, and the log gives the `chown` command. In a NAS container app, stop the project and do steps 4 to 6 in the NAS file manager.

## Update

If you set up Freetvarr as a project in a NAS container app, update the project in the container app instead. The app downloads the new Docker images and restarts the project.

Otherwise, in a terminal in the [compose folder](#the-compose-folder), download the new Docker images, then restart the Docker containers:

```sh
docker compose pull
docker compose up -d
```

Your `docker-compose.yml` uses the image `ghcr.io/furey/freetvarr:latest`, so `docker compose pull` downloads the newest Freetvarr release. It also downloads the newest TVHeadend image, and the newest [Plex](https://www.plex.tv/) image if your `docker-compose.yml` runs Plex.

On its first start after an update, Freetvarr updates its database by itself. A Freetvarr browser tab left open during the update shows a card with **Reload** to load the new version.

When a newer release is out, **VERSIONS** in Settings → ABOUT → About Freetvarr shows it beside **Updates**, such as `2.1.0 available`. Press it to open **How to update**: your version and the new one, a link to the release notes, and the backup and update commands from this page, each with **Copy**. If the release notes have a "What changes for existing installs" section, it also asks you to read the [version notes](#version-notes) first.

## Update automatically with Watchtower

One option is Watchtower, a container that checks for new Docker images on a schedule. When it finds one, it downloads the image and restarts the container with the same settings ([Watchtower](https://watchtower.nickfedor.com/)).

Watchtower controls Docker through the Docker socket, `/var/run/docker.sock`, the file that takes commands for Docker. A container with the Docker socket has full control of the host: it can start, stop, and change every container, and through them read and change any file on the computer. Add Watchtower only if you accept that.

The original Watchtower project (`containrrr/watchtower`) stopped on `2025-12-17` ([announcement](https://github.com/containrrr/watchtower/discussions/2135)), and its image fails on Docker Engine `29` with the error `client version 1.25 is too old` ([issue 2124](https://github.com/containrrr/watchtower/issues/2124)). The example below uses the maintained fork by Nick Fedor ([fork documentation](https://watchtower.nickfedor.com/), [source](https://github.com/nicholas-fedor/watchtower)), which takes the same settings. Its images are built from the public source by GitHub Actions and signed, and its HTTP API, Git mode, and lifecycle hooks are off unless you turn them on. One person maintains it, so decide for yourself whether you trust it.

1. In your `docker-compose.yml`, add a label to the `freetvarr` service. Watchtower then updates Freetvarr and leaves the other containers alone:

   ```yaml
     freetvarr:
       labels:
         - com.centurylinklabs.watchtower.enable=true
   ```

2. Add a `watchtower` service under `services:`:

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

3. In a terminal in the [compose folder](#the-compose-folder), run:

   ```sh
   docker compose up -d
   ```

   In a NAS container app, add the same lines to the project and start it again.

The settings, from the Watchtower [container selection](https://watchtower.nickfedor.com/v1.23.2/configuration/container-selection/), [scheduling](https://watchtower.nickfedor.com/v1.23.2/configuration/scheduling/), and [update behaviour](https://watchtower.nickfedor.com/v1.23.2/configuration/update-behavior/) pages:

- **`image`**: a fixed version, so Watchtower never pulls a new Watchtower release that nobody reviewed. To update Watchtower, change the version by hand after you read its [release notes](https://github.com/nicholas-fedor/watchtower/releases).
- **`WATCHTOWER_LABEL_ENABLE`**: Watchtower updates only the containers with the label `com.centurylinklabs.watchtower.enable=true`, and leaves the others alone.
- **`WATCHTOWER_SCHEDULE`**: when Watchtower checks, as a cron expression with 6 fields (seconds first). `0 0 4 * * *` checks every day at 4am, in the time zone that `/etc/localtime` gives it.
- **`WATCHTOWER_CLEANUP`**: Watchtower deletes the old Freetvarr image after an update, to free disk space.

Watchtower updates without reading the [version notes](#version-notes). Freetvarr still saves a copy of the database before each database change ([Automatic snapshots](#automatic-snapshots)), but no copy of the rest of the settings folder. If you want a full [backup](#back-up) before each update, leave Watchtower out and update by hand. TVHeadend and Plex have no label, so they update only when you run the [update](#update) commands.

## Version notes

These releases change something on your install when you update to them. Read each one between your version and the newest. Other releases need nothing beyond the update; [Releases on GitHub](https://github.com/furey/freetvarr/releases) lists what each release changes.

### 3.12.0

[Release notes for `3.12.0`](https://github.com/furey/freetvarr/releases/tag/3.12.0)

- **Database**: the first start adds one database change (database change `0061`). `0061` stores the season, episode number, and episode title with each episode that you skip. Freetvarr uses them to find the episode again when the guide moves it to a new time, so that a skipped episode stays skipped. A version that is older than `0061` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).

### 3.11.0

[Release notes for `3.11.0`](https://github.com/furey/freetvarr/releases/tag/3.11.0)

- **Database**: the first start adds one database change (database change `0060`). `0060` adds a mark to each recording that shows with a series because of an [other title](/guide/series#other-titles-in-the-guide) that is on, and keeps the series name with each other title. At the first start, the recordings under each other title that is on show with their series. A version that is older than `0060` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).

### 3.9.0

[Release notes for `3.9.0`](https://github.com/furey/freetvarr/releases/tag/3.9.0)

- **Database**: the first start adds one database change (database change `0059`). `0059` adds a table that keeps the [trailer](/guide/tv-guide#trailer) answers from TMDB, and the trailers that YouTube does not let Freetvarr play. A version that is older than `0059` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).

### 3.8.0

[Release notes for `3.8.0`](https://github.com/furey/freetvarr/releases/tag/3.8.0)

- **Database**: the first start adds one database change (database change `0058`). `0058` adds a table that keeps the [other titles](/guide/series#other-titles-in-the-guide) you turned off for each series, and the titles that Freetvarr turned on itself ([Automatic switch on](/guide/series#automatic-switch-on)). A version that is older than `0058` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).

### 3.6.0

[Release notes for `3.6.0`](https://github.com/furey/freetvarr/releases/tag/3.6.0)

- **Database**: the first start adds two database changes (database changes `0056` and `0057`). `0056` adds three columns to each recording: whether Freetvarr saved it as MKV, when, and where the original from before an ad cut is kept. `0057` adds a column for the data error count that TVHeadend gives each recording, so Freetvarr can show [reception problems](/guide/hardware-requirements#reception-in-recordings). The next sync fills it for the recordings that TVHeadend still has. A version that is older than `0056` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).

### 3.5.0

[Release notes for `3.5.0`](https://github.com/furey/freetvarr/releases/tag/3.5.0)

- **Addresses are case-sensitive**: Freetvarr matches the path of an address exactly, so `/API/...` or `/Index.html` gets no page. If a bookmark or a reverse proxy rule has capitals in the path, change it to lowercase.
- **Sign-in is off**: the update adds an optional household password ([Sign-in](/guide/sign-in)). It stays off until you turn it on in Settings → SYSTEM → **Sign-in**, so nothing changes for the devices you use now.

### 3.2.0

[Release notes for `3.2.0`](https://github.com/furey/freetvarr/releases/tag/3.2.0)

- **Database**: the first start adds one database change (database change `0055`). `0055` adds a table that keeps the Freeview listings that the merged guide reads, so a restart does not read them all from Freeview again. A version that is older than `0055` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).

### 3.0.0

[Release notes for `3.0.0`](https://github.com/furey/freetvarr/releases/tag/3.0.0)

- **Hostnames not on the list get `403`**: Freetvarr now refuses a hostname that is not on [Allowed hostnames](/guide/troubleshooting#allowed-hostnames). Before you update, open [Health](/guide/doctor#host-names) and check **Allowed hostnames**. If it names a hostname you use, such as a reverse proxy name, press **Allow `<name>`** or add the name in Settings. After the update, the IP address always works, such as `http://192.168.1.10:3733`, so you can add a name then too.
- **Away from home**: if you reach Freetvarr through Tailscale or a tunnel ([Away from home](/guide/away-from-home)), put that name in `FREETVARR_ALLOWED_HOSTS` in your `.env` before you update. It works with no browser.
- **Reverse proxy on the same computer**: the proxy must pass the original `Host` header or set `X-Forwarded-Host`. nginx sends `Host: 127.0.0.1:3733` by default, which hides the name from the check. Without this, the check is off for requests through the proxy. Add `proxy_set_header Host $host;`, then add the proxy name to Allowed hostnames.
- **The container runs as a user that is not root**: an install with a `user:` line on the `freetvarr` service, as in [`docker-compose.example.yml`](https://github.com/furey/freetvarr/blob/main/docker-compose.example.yml), sees no change. With no `user:` line, Freetvarr now runs as uid `1000`. Add `user: "PUID:PGID"` with the `PUID` and `PGID` of TVHeadend, such as `user: "1026:100"`. Do not `chown` the folders to `1000`, because TVHeadend then cannot write its recordings. When Freetvarr cannot write to its config folder, it stops at start, and the log gives the `user:` line and the `chown` command.
- **Optional compose lines**: `install.sh` keeps an existing `docker-compose.yml`. To drop the Linux capabilities that Freetvarr does not use, add these two lines under `user:` of the `freetvarr` service. They need a `user:` line that is not root.

  ```yaml
      cap_drop: [ALL]
      security_opt: ["no-new-privileges:true"]
  ```

- **Go back to `2.35.4`**: `3.0.0` makes no database change, so `2.35.4` opens the database. If you added `cap_drop` but have no `user:` line, remove `cap_drop` too, because `2.35.4` then runs as root and needs its capabilities.

### 2.34.0

[Release notes for `2.34.0`](https://github.com/furey/freetvarr/releases/tag/2.34.0)

- **Database**: the first start adds one database change (database change `0054`). `0054` adds an empty table for the answers of the optional [category labeller](/guide/for-you#category-labeller). Without a TypeSafe key the table stays empty. A version that is older than `0054` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).

### 2.31.0

[Release notes for `2.31.0`](https://github.com/furey/freetvarr/releases/tag/2.31.0)

- **Database**: the first start adds one database change (database change `0053`). `0053` adds a table that keeps one kind (film, series, or one-off) for each title, with the evidence for it. A version that is older than `0053` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).
- **Kinds**: the first guide load works out the kind of each title once. Sport and news that the guide lists as sport or news no longer show as films, so some titles leave **Movies this week** in For you.
- **For you**: the first start works out the suggestions again from new, once, so For you takes longer than usual to show after that start.

### 2.28.0

[Release notes for `2.28.0`](https://github.com/furey/freetvarr/releases/tag/2.28.0)

- **Database**: the first start adds one database change (database change `0052`). `0052` deletes the category hides (seasonal hides too), **More** choices, and category switches from before `2.28.0`, and adds an empty table for category changes in a later release. Shows you hid stay hidden. A version that is older than `0052` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).
- **Categories**: "theme" is now "category" everywhere. Category hides, seasonal hides, and switches from before `2.28.0` are cleared; hide them again in For you or turn them off again in Settings → WATCHING → **For you** → **Categories**. The categories also change: **Documentaries**, **Talk shows**, **Gardening**, **Medical**, **Entertainment news**, **Mystery and paranormal**, **Engineering and machines**, **Business and money**, and **Military and war** are new; **Science and health** is now **Science and technology**, and **Fitness** is now part of **Health and lifestyle**. See [Category rows](/guide/for-you#category-rows).
- **For you**: the first start works out the suggestions again from new, once, so For you takes longer than usual to show after that start. Genre lookups refresh in the background over a few days, so rows and labels can change during that time.
- **Settings**: **Hidden shows** is now **Hidden shows and categories**, and **Themes** is now **Categories**, grouped into **Formats**, **Topics**, **Sport**, and **Seasonal**.
- **API**: scripts that call `/api/for-you/themes` must call `/api/for-you/categories`.

### 2.26.0

[Release notes for `2.26.0`](https://github.com/furey/freetvarr/releases/tag/2.26.0)

- **Recording pictures**: pictures that recordings saved before `2.26.0` stay as they are, with no database change. A new recording saves the picture of its own airing: in Australia and New Zealand the Freeview episode picture comes first, then the recording's own guide picture. A recording whose airing has no guide or Freeview picture no longer saves show art. It still shows the show's picture, but it is not in the Home hero's recording pictures. Sync no longer waits for recording pictures: they are saved in the background after the imports.

### 2.25.0

[Release notes for `2.25.0`](https://github.com/furey/freetvarr/releases/tag/2.25.0)

- **For you**: the first start works out the suggestions again from new, once, so For you takes longer than usual to show after that start.
- **Fewer like this**: a show you marked **Fewer like this** before `2.25.0` stays hidden and stays in **Hidden shows**, with **Show again**. From `2.25.0`, **Fewer like this** lowers the show and the shows like it, and does not hide the show. See [For you](/guide/for-you#the-for-you-page).

### 2.24.0

[Release notes for `2.24.0`](https://github.com/furey/freetvarr/releases/tag/2.24.0)

- **Database**: the first start adds one database change (database change `0051`). `0051` adds two columns to the picture checks: where a channel logo or badge sits in each corner of a picture, and how much detail the picture has, so Freetvarr can find channel title cards and use them only when no better picture exists. A version that is older than `0051` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).
- **Pictures**: the first start measures every saved guide and recording picture again, once, in the background, and chooses each title's picture again once. A recording picture that is a channel title card stays in the recording's picture choices. Freetvarr shows it only when no better picture exists: for a recording, the episode picture or a frame comes first; for a show, online show art comes first.

### 2.23.0

[Release notes for `2.23.0`](https://github.com/furey/freetvarr/releases/tag/2.23.0)

- **Database**: the first start adds one database change (database change `0050`). `0050` adds a table of picture stamps: for each title, a short code that changes when a guide or recording picture of the title changes, so the browser loads the new picture. A version that is older than `0050` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).

### 2.22.0

[Release notes for `2.22.0`](https://github.com/furey/freetvarr/releases/tag/2.22.0)

- **Database**: the first start adds one database change (database change `0049`). `0049` adds a table of picture checks: for each guide picture address, a small fingerprint of the picture, so Freetvarr can find channel logos and other stand-in pictures. A version that is older than `0049` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).
- **Pictures**: Freetvarr finds pictures again for every title once, and deletes saved guide pictures that are channel logos.

### 2.20.0

[Release notes for `2.20.0`](https://github.com/furey/freetvarr/releases/tag/2.20.0)

- **Database**: the first start adds one database change (database change `0048`). `0048` adds a table of guide source scores: after each build of the merged guide, one row per guide source and channel. A version that is older than `0048` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).
- **Guide**: Home and Health show a notice when the merged guide is ready. TVHeadend reads its guide as before until you press **Use the merged guide** on the Settings **Guide** page ([Guide](/guide/settings#guide)).

### 2.19.0

[Release notes for `2.19.0`](https://github.com/furey/freetvarr/releases/tag/2.19.0)

- **Database**: the first start adds one database change (database change `0047`). `0047` adds a table of guide titles: for each title one guide source writes differently from another, the title that series rules use. A version that is older than `0047` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).
- **Guide files**: Freetvarr saves guide files in the `guide/` folder of the config folder. After you go back, you can delete that folder.

### 2.16.0

[Release notes for `2.16.0`](https://github.com/furey/freetvarr/releases/tag/2.16.0)

- **Database**: the first start adds one database change (database change `0046`). `0046` adds a table that lists the guide pictures Freetvarr saves, one per picture address and up to `4` per title, so that a programme keeps its picture when the guide source stops serving it. The pictures go in the `artwork/guide/` folder of the config folder. A version that is older than `0046` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup). After you go back, you can delete the `artwork/guide/` folder.

### 2.14.0

[Release notes for `2.14.0`](https://github.com/furey/freetvarr/releases/tag/2.14.0)

- **Database**: the first start adds one database change (database change `0045`). `0045` adds two columns to the picture table, so that an open page can swap in a picture as soon as Freetvarr finds it. A version that is older than `0045` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).

### 2.13.0

[Release notes for `2.13.0`](https://github.com/furey/freetvarr/releases/tag/2.13.0)

- **Database**: the first start adds one database change (database change `0044`). `0044` adds a table that keeps the picture Freetvarr chose for each title, so that lists and show pages use the same picture. A version that is older than `0044` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).

### 2.10.2

[Release notes for `2.10.2`](https://github.com/furey/freetvarr/releases/tag/2.10.2)

- **Series recordings follow the country of your time zone**: the country tags that a series recording leaves out, and the words for [other titles in the guide](/guide/series#other-titles-in-the-guide), now come from the country of your time zone ([how a series recording works](/guide/series#how-a-series-recording-works)). Australian and New Zealand installs see no change: the titles in TVHeadend stay as they are. On the first start or sync that reaches TVHeadend, and after a new time zone is saved, an install in another country changes the title of each series recording it made to the form for its country. A series recording of `Say Yes To The Dress` in the UK then records `Say Yes To The Dress: UK` and leaves out `Say Yes To The Dress (US)`. It changes only rules whose comment is `freetvarr`, whose title is the show name, and that use neither **Merge-text** nor full-text search; it deletes no rule. What changes in TVHeadend:
  - TVHeadend drops the scheduled timers of the editions that the new title leaves out, and makes timers for the editions it now records. The Freetvarr log names each dropped timer (`[rules] timer ... stops matching`).
  - TVHeadend makes the other timers of each changed rule again. A padding change you made on one episode goes back to the padding of the rule.
  - When Freetvarr does not know the country of your time zone, it changes no title. Choose your time zone in Settings → SYSTEM → Schedule; Freetvarr then changes the titles for that country.
  - A later change of time zone to another country changes the titles again, once.

### 2.10.0

[Release notes for `2.10.0`](https://github.com/furey/freetvarr/releases/tag/2.10.0)

- **Database**: the first start adds one database change (database change `0043`). `0043` adds a table that keeps the [other titles](/guide/series#other-titles-in-the-guide) you turn on for each series. A version that is older than `0043` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).
- **Series recordings leave out foreign editions**: on the first start that reaches TVHeadend, Freetvarr changes the title of each series recording it made, so that `UK`, `US`, or `USA` alone after the show title no longer matches ([how a series recording works](/guide/series#how-a-series-recording-works)). A series recording of `Say Yes To The Dress` then stops recording `Say Yes To The Dress: UK`. It changes only rules whose comment is `freetvarr`, whose title is the show name, and that do not use **Merge-text**; it deletes no rule. What changes in TVHeadend:
  - TVHeadend drops the scheduled timers of foreign editions. The Freetvarr log names each one (`[rules] timer ... stops matching`). To record one, press **Record** on the airing in the TV guide.
  - TVHeadend makes the other timers of each changed rule again. A padding change you made on one episode goes back to the padding of the rule.
  - Going back to an older version keeps the new titles in TVHeadend. The older version then shows the title as a long pattern that starts `^The Chase( ?[:(-]` in Series rules, and **Record series** on that show makes a second rule. To avoid this, cancel each series in Series rules before you go back, then record it again on the older version.

### 2.8.0

[Release notes for `2.8.0`](https://github.com/furey/freetvarr/releases/tag/2.8.0)

- **Hostname check, report only**: Freetvarr notes each hostname it does not know, but refuses nothing yet, except changes to the list from a page opened by an unlisted name. Open [Health](/guide/doctor#host-names) and check **Allowed hostnames**. If it names a hostname you use, such as a reverse proxy name, add it to [Allowed hostnames](/guide/troubleshooting#allowed-hostnames) before `3.0.0`, which refuses unlisted names.
- **`FREETVARR_ALLOWED_HOSTS`**: an old `docker-compose.yml` does not pass this variable to the container. To use it, add `- FREETVARR_ALLOWED_HOSTS=${FREETVARR_ALLOWED_HOSTS:-}` under `environment:` of the `freetvarr` service, as in [`docker-compose.example.yml`](https://github.com/furey/freetvarr/blob/main/docker-compose.example.yml).

### 2.7.0

[Release notes for `2.7.0`](https://github.com/furey/freetvarr/releases/tag/2.7.0)

- **Database**: the first start adds two database changes (database changes `0041` and `0042`). `0041` adds a column that keeps the rating and category labels of a +1 channel apart from those of its main channel. `0042` adds a column that marks a [Remove after import](/guide/remove-from-tvheadend) that Freetvarr must try again. A version that is older than `0041` cannot open the database; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).
- **Series recordings match the whole title**: on the first start that reaches TVHeadend, Freetvarr changes the title of each series recording it made to the [whole-title form](/guide/series#how-a-series-recording-works). It changes only rules whose comment is `freetvarr`, whose title is the show name, and that do not use **Merge-text**; it deletes no rule. If TVHeadend refuses a change, the rule keeps its old title, Health shows a warning under **Series recordings**, and Freetvarr tries again after the next sync. What changes in TVHeadend:
  - TVHeadend drops the scheduled timers whose title is longer than the show title. The Freetvarr log names each one (`[rules] timer ... stops matching`). Such a timer comes back by itself when the XMLTV guide lists that airing under the show title. To record one that does not come back, press **Record** on the airing in the TV guide.
  - TVHeadend makes the other timers of each changed rule again. A padding change you made on one episode goes back to the padding of the rule.
  - Going back to an older version keeps the new titles in TVHeadend. The older version then shows the title as a pattern, such as `^The Chase( ?[:(-].*)?$`, in Series rules, and **Record series** on that show makes a second rule.
- **Recordings TVHeadend removed itself**: the first sync marks each recording that TVHeadend removed on its own (for example with **Keep the latest**) as not in TVHeadend. Rows that were never imported then leave the Recordings log 30 days later.

### 2.6.4

[Release notes for `2.6.4`](https://github.com/furey/freetvarr/releases/tag/2.6.4)

- **Cleared items stay in the library**: **Clear** on the Recording log no longer hides a recording from the library. The first start moves each cleared date to a new column.
- **Database**: the first start adds one database change (database change `0040`). Version `2.6.3` and older cannot open the database after it; to go back without a backup, see [Go back without a backup](#go-back-without-a-backup).

### 2.4.0

[Release notes for `2.4.0`](https://github.com/furey/freetvarr/releases/tag/2.4.0)

- **Sport with no TVDB or TMDB entry moves to One-offs**: after the first sync, Freetvarr moves the files of a sport title that has no entry on [TheTVDB](https://thetvdb.com/) or [TMDB](https://www.themoviedb.org/) (The Movie Database), such as `Rugby League World Cup 2026` or `AFLW`, from the TV folder to the one-off folder. It switches off the title match it made for that title and removes the empty TV folder. Sport titles that you record with **Record series**, or that you moved with **Move to Shows**, stay in Shows ([Library](/guide/recordings#library)).
- **Title matches match whole words**: `NRL` no longer matches `NRLW` ([Title matches](/guide/series#title-matches)).
- **Placeholder file**: Freetvarr adds an empty hidden file, `.freetvarr-keep`, to the one-off folder ([One-offs that stay in Plex](/guide/troubleshooting#one-offs-that-stay-in-plex)).
- **Database**: the first start adds one database change (database change `0039`).

### 2.0.2

[Release notes for `2.0.2`](https://github.com/furey/freetvarr/releases/tag/2.0.2)

- **New series folders**: a series recorded for the first time after the update gets a folder named after the show, with its TVDB number (the show's ID on TheTVDB, an online TV database), such as `Big Brother (AU) {tvdb-76237}`. The country code appears only when shows from other countries have the same title. New episode files take the form `Big Brother (AU) - S17E06.ts`. See [Series folder names](/guide/series#series-folder-names).
- **Existing folders keep their names**: new episodes keep going to each series' current folder.
- **Check which show this is**: the edit form of a series names the show Freetvarr found, and asks you to pick when Freetvarr is not sure ([Check which show this is](/guide/series#check-which-show-this-is)).
- **Rename folder**: renames an existing series folder to the new name. Before you rename a folder that Plex already shows, turn off **Empty trash automatically after every scan** in Plex ([Renamed folders](/guide/plex#renamed-folders)). Freetvarr does not offer the rename for a folder that [Sonarr](https://sonarr.tv/) or [Radarr](https://radarr.video/) also saves into ([Rename folder](/guide/series#rename-folder)).
- **Database**: the first start adds two database changes (migrations `0037` and `0038`).

### 2.0.0

[Release notes for `2.0.0`](https://github.com/furey/freetvarr/releases/tag/2.0.0)

This is the update from Freetvarr 1.x. Back up first: Freetvarr 1.x cannot open the database after this update.

- **Database**: the first start adds 30 database changes (migrations `0007` to `0036`).
- **Files move once**: about 3 minutes after the first start, Freetvarr sorts every title as a show, a one-off, or a movie, and moves the files once to match. A move never overwrites a file. Freetvarr skips that file and lists it in Settings → SYSTEM → Activity, under the **Library folders** job.
- **Plex watched sync**: if Plex is set up, watched state syncs both ways (**From Plex** and **Back to Plex**). Turn either off in Settings → RECORDING → Plex.
- **Your whole Plex library**: Recordings lists the episodes and films in your Plex TV and Movies libraries. Turn it off in Settings → RECORDING → Plex → **Show your whole Plex library**.
- **Live streams at once**: a `docker-compose.yml` from before 2.0.0 caps live streams at `2`. To let Freetvarr choose the limit for your computer, change `${LIVE_TV_MAX_SESSIONS:-2}` to `${LIVE_TV_MAX_SESSIONS:-}` in your `docker-compose.yml`, then run:

  ```sh
  docker compose up -d
  ```

- **Sonarr and Radarr mounts (optional)**: to let Freetvarr read their API keys, add the lines from [`docker-compose.example.yml`](https://github.com/furey/freetvarr/blob/main/docker-compose.example.yml) to your `docker-compose.yml` ([Sonarr and Radarr](/guide/sonarr-radarr)).

## Go back to an older version

To go back with an automatic snapshot, see [Restore a snapshot](#restore-a-snapshot). To go back with a backup that you made by hand, restore it:

1. Stop Freetvarr:

   ```sh
   docker compose stop freetvarr
   ```

2. Rename the current `config/freetvarr` folder to `config/freetvarr-new`, then copy your backup (such as `config/freetvarr-backup`) to `config/freetvarr`. In a NAS container app, do this in the NAS file manager.
3. In your `docker-compose.yml`, change the image of the `freetvarr` service from `ghcr.io/furey/freetvarr:latest` to the version you backed up from, such as `ghcr.io/furey/freetvarr:2.0.1`.
4. Start Freetvarr:

   ```sh
   docker compose up -d
   ```

To return to the newest release later, change the image back to `ghcr.io/furey/freetvarr:latest`, then [update](#update) as usual.

## Go back without a backup

Use this when you updated, did not make a backup, and want the older version. The older version fails to start on the newer database: its container stops and restarts again and again, because the database lists a database change that the older version does not have. The fix is to undo those database changes with the newer version, then change the image.

Run these steps on the version you want to leave, before you change the image. If you already changed the image and Freetvarr keeps restarting, change the image back to the newer version first.

1. Find the database changes to undo. Each [version note](#version-notes) names the database change that its release adds:
   - To go back from `3.12.0` to `3.11.0` or newer (up to `3.11.x`), undo `0061`. The skips stay, but lose their season and episode details, so a skip can be lost when the guide moves that episode to a new time.
   - To go back from `3.11.0` to `3.9.0` or newer (up to `3.10.x`), undo `0060`. The recordings that show with a series because of an other title show under their own title again. Merges you made yourself stay.
   - To go back from `3.9.0` to `3.8.0` or newer (up to `3.8.x`), undo `0059`. Nothing is lost: `0059` only removes the saved trailer answers, and Freetvarr asks TMDB again when you update again.
   - To go back from `3.8.0` to `3.6.0` or newer (up to `3.7.x`), undo `0058`. The titles you turned off and the marks for titles that Freetvarr turned on itself are lost. The titles that are on stay on.
   - To go back from `3.6.0` to `3.2.0` or newer (up to `3.5.x`), undo `0057`, then `0056`. The data error counts are lost. Recordings saved as MKV stay as `.mkv` files. An original kept from before an ad cut of an MKV recording stays on disk, but **Put the original back** no longer finds it; delete it by hand.
   - To go back from `3.2.0` to `2.34.0` or newer (up to `3.1.x`), undo `0055`. Nothing is lost: `0055` only removes the saved Freeview listings, and Freetvarr reads them from Freeview again.
   - To go back from `2.34.0` to `2.31.0` or newer (up to `2.33.x`), undo `0054`. Only the category labeller answers are lost; Freetvarr asks TypeSafe again for them when you update again with a key saved.
   - To go back from `2.34.0` to `2.28.0` or newer (up to `2.30.x`), undo `0054`, then `0053`.
   - To go back from `2.31.0` to `2.28.0` or newer (up to `2.30.x`), undo `0053`. Nothing is lost: `0053` only removes the title kind table, and Freetvarr works the kinds out again when you update again.
   - To go back from `2.31.0` to `2.24.0` or newer (up to `2.27.x`), undo `0053`, then `0052`.
   - To go back from `2.28.0` to `2.24.0` or newer (up to `2.27.x`), undo `0052`. The category hides and switches that `0052` deleted do not come back.
   - To go back from `2.28.0` to `2.23.x`, undo `0052`, then `0051`.
   - To go back from `2.24.0` to `2.23.x`, undo `0051`.
   - To go back from `2.24.0` to `2.22.x`, undo `0051`, then `0050`.
   - To go back from `2.23.0` to `2.22.x`, undo `0050`.
   - To go back from `2.23.0` to `2.20.0` or `2.21.x`, undo `0050`, then `0049`.
   - To go back from `2.22.0` to `2.20.0` or `2.21.x`, undo `0049`.
   - To go back from `2.22.0` to `2.19.0`, undo `0049`, then `0048`.
   - To go back from `2.20.0` to `2.19.0`, undo `0048`.
   - To go back from `2.20.0` to `2.18.0` or older (down to `2.16.0`), undo `0048`, then `0047`.
   - To go back from `2.19.0` to `2.18.0` or older (down to `2.16.0`), undo `0047`.
   - To go back from `2.19.0` to `2.15.0` or `2.14.0`, undo `0047`, then `0046`.
   - To go back from `2.16.0` to `2.15.0` or `2.14.0`, undo `0046`.
   - To go back from `2.16.0` to `2.13.0`, undo `0046`, then `0045`.
   - To go back from `2.14.0` to `2.13.0`, undo `0045`.
   - To go back from `2.14.0` to `2.12.3` or older (down to `2.10.0`), undo `0045`, then `0044`.
   - To go back from `2.13.0` to `2.12.3` or older (down to `2.10.0`), undo `0044`.
   - To go back from `2.13.0` to `2.9.0` or older (down to `2.7.0`), undo `0044`, then `0043`.
   - To go back from `2.10.0` to `2.9.0` or older (down to `2.7.0`), undo `0043`.
   - To go back from `2.7.0` to `2.6.4`, undo `0042`, then `0041`.
   - To go back from `2.7.0` to `2.6.3` or older, undo `0042`, `0041`, then `0040`.
   - To go back from `2.6.4` to `2.6.3` or older, undo `0040`.
2. Stop Freetvarr:

   ```sh
   docker compose stop freetvarr
   ```

3. Undo the newest database change:

   ```sh
   docker compose run --rm --entrypoint "" freetvarr node node_modules/.bin/knex migrate:down
   ```

4. Run the command in step 3 again for each remaining database change from step 1. Each run undoes the next newest change.
5. In your `docker-compose.yml`, change the image of the `freetvarr` service to the older version, such as `ghcr.io/furey/freetvarr:2.6.3`.
6. Start Freetvarr:

   ```sh
   docker compose up -d
   ```

The command has two parts that matter:

- **`--entrypoint ""`**: the Freetvarr image starts through a script, `docker-entrypoint.sh`, that ignores the command you give it. It runs every pending database change and starts Freetvarr. Without `--entrypoint ""`, the command above would run `knex migrate:latest`, undo nothing, and start the server. The empty value removes the script for this one run.
- **`migrate:down`, not `migrate:rollback`**: `migrate:down` undoes one database change. `migrate:rollback` undoes every change from the last start that ran database changes. If you skipped versions, that is more than one change, and it can include a change that the older version needs.

An undo restores the old columns and keeps your recordings, series, and settings. Data that only the newer version stores, such as the +1 labels of `0041`, is dropped.
