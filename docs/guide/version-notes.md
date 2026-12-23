---
title: Version notes
description: >-
  The Freetvarr releases that change something on your install, from 2.0.0
  on, and how to undo their database changes to go back.
---

# Version notes

Before you [update](/guide/updating), read each release here between your version and the newest. If a release isn't listed, it needs nothing but the update; [GitHub](https://github.com/furey/freetvarr/releases) has the full list.

Many releases change Freetvarr's database automatically, the first time the new version starts. After that, an older version can't open the database. Freetvarr [saves a copy first](/guide/updating#automatic-snapshots), and if you have no copy you can [undo the changes](#going-back). Each change has a number, such as `0061`, and you'll need those numbers to undo them.

The ones that need the most care are [3.0.0](#_3-0-0) and [2.0.0](#_2-0-0). If you record series, read [2.10.2](#_2-10-2), [2.10.0](#_2-10-0) and [2.7.0](#_2-7-0) too.

## Releases

### 3.12.0

[Release notes for 3.12.0](https://github.com/furey/freetvarr/releases/tag/3.12.0)

**Database change `0061`** stores the season, episode number and episode title with each episode you skip. Freetvarr uses them to find the episode again when the guide moves it to a new time, so it stays skipped.

### 3.11.0

[Release notes for 3.11.0](https://github.com/furey/freetvarr/releases/tag/3.11.0)

**Database change `0060`** marks each recording that shows with a series because of an [other title](/guide/series#other-titles-in-the-guide) that's on, and keeps the series name with each other title. The first time this version starts, recordings under an other title that's on move in with their series.

### 3.9.0

[Release notes for 3.9.0](https://github.com/furey/freetvarr/releases/tag/3.9.0)

**Database change `0059`** keeps the [trailers](/guide/film-tv-info) that TMDB lists, and a list of the trailers that YouTube doesn't let Freetvarr play.

### 3.8.0

[Release notes for 3.8.0](https://github.com/furey/freetvarr/releases/tag/3.8.0)

**Database change `0058`** keeps the [other titles](/guide/series#other-titles-in-the-guide) you turned off for each series, and the ones that Freetvarr turned on [by itself](/guide/series#automatic-switch-on).

### 3.6.0

[Release notes for 3.6.0](https://github.com/furey/freetvarr/releases/tag/3.6.0)

- **Database change `0056`** records whether Freetvarr saved a recording as MKV, when, and where it keeps the original from before an ad cut.
- **Database change `0057`** stores the number of data errors that TVHeadend counts in each recording, so Freetvarr can show [reception problems](/guide/hardware-requirements#reception-in-recordings). The next sync fills it in for the recordings that TVHeadend still has.

### 3.5.0

[Release notes for 3.5.0](https://github.com/furey/freetvarr/releases/tag/3.5.0)

- **Capitals in addresses matter now.** `/API/...` or `/Index.html` no longer opens a page. If a bookmark or a reverse proxy rule has capitals in the path, change it to lowercase.
- **You can set a household password** ([Sign-in](/guide/sign-in)). It's off until you turn it on in Settings → SYSTEM → Manage sign-in, so your devices keep working as they are.

### 3.2.0

[Release notes for 3.2.0](https://github.com/furey/freetvarr/releases/tag/3.2.0)

**Database change `0055`** keeps the Freeview listings that the merged guide reads, so a restart doesn't have to fetch them all again.

### 3.0.0

[Release notes for 3.0.0](https://github.com/furey/freetvarr/releases/tag/3.0.0)

This release can lock out a web address or change which user Freetvarr runs as, so check these before you update.

- **Names that aren't on the list get `403`.** Freetvarr now refuses a hostname that isn't on [Allowed hostnames](/guide/configuration#allowed-hostnames). Before you update, open [Health](/guide/doctor#host-names) and check **Allowed hostnames**. If it names one you use, such as a reverse proxy name, press **Allow `<name>`** or add it in Settings. After the update the IP address still works, such as `http://192.168.1.10:3733`, so you can add a name then too.
- **If you use Tailscale or a tunnel** to reach Freetvarr [away from home](/guide/away-from-home), put that name in `FREETVARR_ALLOWED_HOSTS` in your `.env` file before you update. That works without a browser.
- **If you have a reverse proxy on the same computer**, it must pass on the original `Host` header or set `X-Forwarded-Host`. By default nginx sends `Host: 127.0.0.1:3733`, which hides the name, so the check is off for requests through the proxy. Add `proxy_set_header Host $host;`, then add the proxy's name to Allowed hostnames.
- **Freetvarr no longer runs as root.** If the `freetvarr` service in your `docker-compose.yml` has a `user:` line, as in [`docker-compose.example.yml`](https://github.com/furey/freetvarr/blob/main/docker-compose.example.yml), nothing changes. Without one, it now runs as user `1000`. Add `user: "PUID:PGID"` with the numbers that TVHeadend uses, such as `user: "1026:100"`. Don't `chown` the folders to `1000`, because TVHeadend then can't write its recordings. If Freetvarr can't write to its config folder, it won't start, and the log gives you the `user:` line and the `chown` command.
- **Two optional lines for `docker-compose.yml`** take away system permissions that Freetvarr doesn't use. The install script doesn't change a file you already have, so add them yourself under `user:` of the `freetvarr` service. They need a `user:` line that isn't root.

  ```yaml
      cap_drop: [ALL]
      security_opt: ["no-new-privileges:true"]
  ```

- **To go back to 2.35.4**, just change the version, because 3.0.0 doesn't change the database. If you added `cap_drop` but have no `user:` line, take `cap_drop` out too, because 2.35.4 then runs as root and needs those permissions.

### 2.34.0

[Release notes for 2.34.0](https://github.com/furey/freetvarr/releases/tag/2.34.0)

**Database change `0054`** adds an empty table for the answers of the optional [category labeller](/guide/film-tv-info#category-labeller). It stays empty unless you add a TypeSafe key.

### 2.31.0

[Release notes for 2.31.0](https://github.com/furey/freetvarr/releases/tag/2.31.0)

- **Database change `0053`** keeps one kind (film, series or one-off) for each title, with the evidence for it.
- **Fewer things count as films.** The first guide load works out the kind of each title once. Sport and news that the guide lists as sport or news no longer show as films, so some titles leave **Movies this week** in For you.
- **For you takes longer to show** after the first start, because Freetvarr works out all the suggestions again, once.

### 2.28.0

[Release notes for 2.28.0](https://github.com/furey/freetvarr/releases/tag/2.28.0)

- **Your category hides are cleared.** Database change `0052` deletes the category hides (seasonal ones too), **More** choices and category switches from before 2.28.0, and adds an empty table for category changes in a later release. Hide the categories again in For you, or turn them off in Settings → WATCHING → For you → **Categories**. Shows you hid stay hidden.
- **"Theme" is now "category" everywhere, and the categories have changed.** **Documentaries**, **Talk shows**, **Gardening**, **Medical**, **Entertainment news**, **Mystery and paranormal**, **Engineering and machines**, **Business and money**, and **Military and war** are new. **Science and health** is now **Science and technology**, and **Fitness** is part of **Health and lifestyle** ([Category rows](/guide/for-you#category-rows)).
- **Settings names changed.** **Hidden shows** is now **Hidden shows and categories**. **Themes** is now **Categories**, grouped into **Formats**, **Topics**, **Sport**, and **Seasonal**.
- **For you takes longer to show** after the first start, because Freetvarr works out all the suggestions again, once. It also looks up genres again in the background over a few days, so rows and labels can change in that time.
- **Scripts** that call `/api/for-you/themes` must call `/api/for-you/categories`.

### 2.26.0

[Release notes for 2.26.0](https://github.com/furey/freetvarr/releases/tag/2.26.0)

**New recordings get their own episode's picture.** In Australia and New Zealand the Freeview episode picture comes first, then the picture from the guide. If neither exists, the recording shows the show's picture but no longer saves a copy of it, and it isn't in the recording pictures at the top of Home. Pictures saved before 2.26.0 stay as they are, and the database doesn't change. A sync no longer waits for pictures: Freetvarr saves them in the background after the imports.

### 2.25.0

[Release notes for 2.25.0](https://github.com/furey/freetvarr/releases/tag/2.25.0)

- **Fewer like this no longer hides a show.** It now lowers the show and others like it. A show you marked **Fewer like this** before 2.25.0 stays hidden and stays in **Hidden shows**, with **Show again** ([For you](/guide/for-you#the-for-you-page)).
- **For you takes longer to show** after the first start, because Freetvarr works out all the suggestions again, once.

### 2.24.0

[Release notes for 2.24.0](https://github.com/furey/freetvarr/releases/tag/2.24.0)

- **Database change `0051`** stores where a channel logo or badge sits in each corner of a picture, and how much detail the picture has. Freetvarr uses that to find channel title cards, and shows one only when there's no better picture.
- **Some pictures change.** After the first start, Freetvarr measures every saved guide and recording picture again, once, in the background, and chooses each title's picture again. For a recording, the episode picture or a frame now comes before a title card; for a show, online show art does. The title card stays in the recording's picture choices.

### 2.23.0

[Release notes for 2.23.0](https://github.com/furey/freetvarr/releases/tag/2.23.0)

**Database change `0050`** gives each title a short code that changes when its guide or recording picture changes, so your browser loads the new picture.

### 2.22.0

[Release notes for 2.22.0](https://github.com/furey/freetvarr/releases/tag/2.22.0)

- **Database change `0049`** keeps a small fingerprint of each guide picture, so Freetvarr can find channel logos and other stand-in pictures.
- **Pictures are found again** for every title, once, and saved guide pictures that are channel logos are deleted.

### 2.20.0

[Release notes for 2.20.0](https://github.com/furey/freetvarr/releases/tag/2.20.0)

- **Database change `0048`** keeps a score for each guide source and channel, after each time the merged guide is built.
- **The merged guide is ready to turn on.** Home and Health tell you about it. TVHeadend keeps reading its guide as before until you press **Use the merged guide** in Settings → WATCHING → Guide ([where the listings come from](/guide/tv-guide#where-the-listings-come-from)).

### 2.19.0

[Release notes for 2.19.0](https://github.com/furey/freetvarr/releases/tag/2.19.0)

- **Database change `0047`** keeps the title that series rules use for each title that two guide sources write differently.
- **Guide files** are saved in the `guide/` folder of the config folder. If you go back to an older version, you can delete that folder.

### 2.16.0

[Release notes for 2.16.0](https://github.com/furey/freetvarr/releases/tag/2.16.0)

**Database change `0046`** lists the guide pictures that Freetvarr saves, one for each picture address and up to 4 for each title, so a programme keeps its picture when the guide source stops serving it. The pictures are in the `artwork/guide/` folder of the config folder. If you go back to an older version, you can delete that folder.

### 2.14.0

[Release notes for 2.14.0](https://github.com/furey/freetvarr/releases/tag/2.14.0)

**Database change `0045`** adds two columns to the picture table, so that an open page can show a picture as soon as Freetvarr finds it.

### 2.13.0

[Release notes for 2.13.0](https://github.com/furey/freetvarr/releases/tag/2.13.0)

**Database change `0044`** keeps the picture that Freetvarr chose for each title, so that lists and show pages use the same one.

### 2.10.2

[Release notes for 2.10.2](https://github.com/furey/freetvarr/releases/tag/2.10.2)

**Series recordings follow the country of your time zone.** The country tags that a series recording leaves out, and the words for [other titles in the guide](/guide/series#other-titles-in-the-guide), now come from that country ([how a series recording works](/guide/series#how-a-series-recording-works)). In Australia and New Zealand, nothing changes.

Anywhere else, Freetvarr changes the title of each series recording it made to suit the country. It does this the first time it starts or syncs with TVHeadend, and after you save a new time zone. In the UK, a series recording of `Say Yes To The Dress` then records `Say Yes To The Dress: UK` and leaves out `Say Yes To The Dress (US)`. It changes only rules whose comment is `freetvarr`, whose title is the show name, and that use neither **Merge-text** nor full-text search. It doesn't delete any rules. In TVHeadend:

- The scheduled recordings of the editions that the new title leaves out are dropped, and the editions it now records are scheduled. The Freetvarr log names each one dropped (`[rules] timer ... stops matching`).
- The other scheduled recordings of each changed rule are scheduled again. If you changed the padding of one episode, it goes back to the padding of the rule.
- If Freetvarr doesn't know the country of your time zone, it doesn't change any titles. Choose your time zone in Settings → SYSTEM → Schedule, and it changes the titles for that country.
- If you later change to a time zone in another country, the titles change again, once.

### 2.10.0

[Release notes for 2.10.0](https://github.com/furey/freetvarr/releases/tag/2.10.0)

**Database change `0043`** keeps the [other titles](/guide/series#other-titles-in-the-guide) you turn on for each series.

**Series recordings leave out foreign editions.** The first time this version starts and reaches TVHeadend, Freetvarr changes the title of each series recording it made, so that `UK`, `US` or `USA` alone after the show title no longer matches ([how a series recording works](/guide/series#how-a-series-recording-works)). A series recording of `Say Yes To The Dress` then stops recording `Say Yes To The Dress: UK`. It changes only rules whose comment is `freetvarr`, whose title is the show name, and that don't use **Merge-text**. It doesn't delete any rules. In TVHeadend:

- The scheduled recordings of foreign editions are dropped. The Freetvarr log names each one (`[rules] timer ... stops matching`). To record one, press **Record** on it in the TV guide.
- The other scheduled recordings of each changed rule are scheduled again. If you changed the padding of one episode, it goes back to the padding of the rule.
- If you go back to an older version, the new titles stay in TVHeadend. The older version then shows the title in Series rules as a long pattern that starts `^The Chase( ?[:(-]`, and **Record series** on that show makes a second rule. To avoid this, cancel each series in Series rules before you go back, then record it again on the older version.

### 2.8.0

[Release notes for 2.8.0](https://github.com/furey/freetvarr/releases/tag/2.8.0)

- **Freetvarr starts to note hostnames it doesn't know.** It refuses nothing yet, except changes to the list from a page opened by an unlisted name. Open [Health](/guide/doctor#host-names) and check **Allowed hostnames**. If it names one you use, such as a reverse proxy name, add it to [Allowed hostnames](/guide/configuration#allowed-hostnames) before 3.0.0, which refuses unlisted names.
- **`FREETVARR_ALLOWED_HOSTS` needs a new line in an old `docker-compose.yml`.** To use it, add `- FREETVARR_ALLOWED_HOSTS=${FREETVARR_ALLOWED_HOSTS:-}` under `environment:` of the `freetvarr` service, as in [`docker-compose.example.yml`](https://github.com/furey/freetvarr/blob/main/docker-compose.example.yml).

### 2.7.0

[Release notes for 2.7.0](https://github.com/furey/freetvarr/releases/tag/2.7.0)

**Database change `0041`** keeps the rating and category labels of a +1 channel apart from those of its main channel. **Database change `0042`** marks a [Remove after import](/guide/series#remove-from-tvheadend) that Freetvarr must try again.

**Series recordings match the whole title.** The first time this version starts and reaches TVHeadend, Freetvarr changes the title of each series recording it made to the [whole-title form](/guide/series#how-a-series-recording-works). It changes only rules whose comment is `freetvarr`, whose title is the show name, and that don't use **Merge-text**. It doesn't delete any rules. If TVHeadend refuses a change, the rule keeps its old title, Health warns under **Series recordings**, and Freetvarr tries again after the next sync. In TVHeadend:

- Scheduled recordings whose title is longer than the show title are dropped. The Freetvarr log names each one (`[rules] timer ... stops matching`). It comes back by itself if the XMLTV guide lists that airing under the show title. To record one that doesn't come back, press **Record** on it in the TV guide.
- The other scheduled recordings of each changed rule are scheduled again. If you changed the padding of one episode, it goes back to the padding of the rule.
- If you go back to an older version, the new titles stay in TVHeadend. The older version then shows the title in Series rules as a pattern, such as `^The Chase( ?[:(-].*)?$`, and **Record series** on that show makes a second rule.

**Recordings that TVHeadend removed itself**, for example with **Keep the latest**, are marked as not in TVHeadend at the first sync. The ones that were never imported leave the Recording log 30 days later.

### 2.6.4

[Release notes for 2.6.4](https://github.com/furey/freetvarr/releases/tag/2.6.4)

- **Clear no longer hides a recording from the library.** It only clears it from the Recording log.
- **Database change `0040`** moves the date of each recording you've already cleared to a new column.

### 2.4.0

[Release notes for 2.4.0](https://github.com/furey/freetvarr/releases/tag/2.4.0)

- **Some sport moves to One-offs.** After the first sync, Freetvarr moves the files of a sport title that isn't on [TheTVDB](https://thetvdb.com/) or [TMDB](https://www.themoviedb.org/), such as `Rugby League World Cup 2026` or `AFLW`, from the TV folder to the one-off folder. It turns off the title match it made for that title and removes the empty TV folder. Sport that you record with **Record series**, or that you moved with **Move to Shows**, stays in Shows ([Library](/guide/recordings#library)).
- **Title matches match whole words.** `NRL` no longer matches `NRLW` ([Title matches](/guide/series#title-matches)).
- **There's a new hidden file** in the one-off folder, `.freetvarr-keep`. It's empty and it's meant to be there ([One-offs that stay in Plex](/guide/troubleshooting#one-offs-that-stay-in-plex)).
- **Database change `0039`** is part of this release.

### 2.0.2

[Release notes for 2.0.2](https://github.com/furey/freetvarr/releases/tag/2.0.2)

- **New series get a new style of folder name**: the show's name and its number on TheTVDB, an online TV database, such as `Big Brother (AU) {tvdb-76237}`. The country code appears only when shows from other countries have the same title. New episode files are named like `Big Brother (AU) - S17E06.ts` ([Series folder names](/guide/series#series-folder-names)).
- **Folders you already have keep their names**, and new episodes keep going to them.
- **Check which show this is**: when you edit a series, Freetvarr names the show it found, and asks you to pick if it isn't sure ([Check which show this is](/guide/series#check-which-show-this-is)).
- **You can rename an old folder** to the new style with **Rename folder** ([how it works](/guide/series#rename-folder)). If Plex already shows the folder, first turn off **Empty trash automatically after every scan** in Plex ([Renamed folders](/guide/plex#renamed-folders)). Freetvarr doesn't offer this for a folder that [Sonarr](https://sonarr.tv/) or [Radarr](https://radarr.video/) also saves into.
- **Database changes `0037` and `0038`** are part of this release.

### 2.0.0

[Release notes for 2.0.0](https://github.com/furey/freetvarr/releases/tag/2.0.0)

> [!IMPORTANT]<br>
> This is the update from Freetvarr 1.x. [Back up](/guide/updating#back-up) first, because 1.x can't open the database afterwards.

- **Database changes `0007` to `0036`** (30 of them) happen at the first start.
- **Your files are sorted once.** About 3 minutes after the first start, Freetvarr sorts every title as a show, a one-off or a movie, and moves the files to match. It never overwrites a file. If one is in the way, it skips the move and lists it in Settings → SYSTEM → Activity, under the **Library folders** job.
- **Watched state syncs with Plex**, both ways (**From Plex** and **Back to Plex**), if you've set up Plex. You can turn either off in Settings → RECORDING → Plex.
- **Recordings shows your whole Plex library**, the TV and Movies libraries included. If you delete one of those files in Freetvarr, it's deleted from your library for good. Turn the list off with **Show your whole Plex library** in Settings → RECORDING → Plex.
- **Live streams are limited to 2** by a `docker-compose.yml` from before 2.0.0. To let Freetvarr choose the limit for your computer, change `${LIVE_TV_MAX_SESSIONS:-2}` to `${LIVE_TV_MAX_SESSIONS:-}` in that file, then run:

  ```sh
  docker compose up -d
  ```

- **Freetvarr can read your Sonarr and Radarr API keys** if you want. Add the lines from [`docker-compose.example.yml`](https://github.com/furey/freetvarr/blob/main/docker-compose.example.yml) to your `docker-compose.yml` ([Sonarr and Radarr](/guide/sonarr-radarr)).

## Going back without a backup {#going-back}

If you have a [snapshot or a backup](/guide/updating#go-back-to-an-older-version), use that, because it's simpler. Without one, you can undo the database changes yourself. If you don't undo them, the older version stops and restarts over and over.

> [!WARNING]<br>
> Each undo deletes what the change stored. [Back up](/guide/updating#back-up) the database as it is now before you start, so you can change your mind.

Do this on the newer version, before you change the image. If you've already changed it and Freetvarr keeps restarting, change it back to the newer version first.

1. In the table below, find each release that's newer than the version you want. Those are the changes to undo. To go from 3.12.0 back to 3.8.0, for example, undo `0061`, `0060` and `0059`.
2. Stop Freetvarr:

   ```sh
   docker compose stop freetvarr
   ```

3. Undo the newest change:

   ```sh
   docker compose run --rm --entrypoint "" freetvarr node node_modules/.bin/knex migrate:down
   ```

4. Run that command again for each of the other changes. Each run undoes the next newest one, so for three changes you run it three times in all.
5. In `docker-compose.yml`, change the image of the `freetvarr` service to the older version, such as `ghcr.io/furey/freetvarr:3.8.0`.
6. Start Freetvarr:

   ```sh
   docker compose up -d
   ```

Type the command exactly. Without `--entrypoint ""`, Freetvarr makes the changes again instead of undoing them. Don't use `migrate:rollback`, which can undo several changes at once, including ones the older version needs.

Your recordings, series and settings stay, apart from what the table lists. If you go back past 2.10.0 or 2.7.0, read those notes first, because the new series titles stay in TVHeadend. If you go back past 3.0.0, read its last point about `cap_drop`.

When you're ready to update again, change the image back to `ghcr.io/furey/freetvarr:latest`.

| Release | Undo                | What you lose                                                                                                                                                                                                 |
| ------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3.12.0  | `0061`              | The season and episode details of your skips. The skips stay, but one can be lost if the guide moves that episode                                                                                             |
| 3.11.0  | `0060`              | Recordings under an other title show under their own title again. Merges you made yourself stay                                                                                                               |
| 3.9.0   | `0059`              | Nothing. Freetvarr looks up the trailers again next time you update                                                                                                                                           |
| 3.8.0   | `0058`              | The other titles you turned off, and the marks on ones Freetvarr turned on. Titles that are on stay on                                                                                                        |
| 3.6.0   | `0057`, then `0056` | The data error counts. MKV recordings stay as `.mkv` files. **Put the original back** can't find an original kept from before an ad cut of an MKV recording; the file stays on the disk, so delete it by hand |
| 3.2.0   | `0055`              | Nothing. Freetvarr reads the Freeview listings again                                                                                                                                                          |
| 2.34.0  | `0054`              | The category labeller's answers. With a key saved, Freetvarr asks for them again next time you update                                                                                                         |
| 2.31.0  | `0053`              | Nothing. Freetvarr works out the kinds again next time you update                                                                                                                                             |
| 2.28.0  | `0052`              | Nothing more, but the category hides and switches that this release deleted don't come back                                                                                                                   |
| 2.24.0  | `0051`              | The measurements of logos and detail in pictures                                                                                                                                                              |
| 2.23.0  | `0050`              | The codes that tell your browser a picture changed                                                                                                                                                            |
| 2.22.0  | `0049`              | The picture fingerprints                                                                                                                                                                                      |
| 2.20.0  | `0048`              | The guide source scores                                                                                                                                                                                       |
| 2.19.0  | `0047`              | The list of titles that guide sources write differently                                                                                                                                                       |
| 2.16.0  | `0046`              | The list of saved guide pictures                                                                                                                                                                              |
| 2.14.0  | `0045`              | Nothing you'd notice in the older version                                                                                                                                                                     |
| 2.13.0  | `0044`              | The record of which picture Freetvarr chose for each title                                                                                                                                                    |
| 2.10.0  | `0043`              | The other titles you turned on                                                                                                                                                                                |
| 2.7.0   | `0042`, then `0041` | The labels of +1 channels, and the marks for removals from TVHeadend that Freetvarr was still to try again                                                                                                    |
| 2.6.4   | `0040`              | Recordings you cleared from the log are hidden from the library again                                                                                                                                         |

This takes you back as far as 2.4.0. For anything older, you need a backup.
