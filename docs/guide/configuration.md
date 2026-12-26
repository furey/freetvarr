---
title: Configuration
description: >-
  Change Freetvarr's port, folders or user in the .env file, set up the
  recordings and library folders, and allow a web address of your own.
---

# Configuration

Most of what you'd want to change is in Freetvarr's own [Settings](/guide/settings). This page covers the rest: the `.env` file, the folders on your disk, and the web addresses where you can open Freetvarr.

## The `.env` file {#compose-environment}

The `.env` file sits beside `docker-compose.yml` in your `freetvarr` folder. It has one setting on each line, such as `FREETVARR_PORT=3800`, and you can leave out any that you don't need. After a change, run this in that folder:

```sh
docker compose up -d
```

If a setting does nothing, your `docker-compose.yml` may be older than the setting, because an update doesn't change that file. `FREETVARR_LOGIN` and `FREETVARR_TRUSTED_PROXIES` need one from 3.5.0 or later, for example. Copy the missing line from [`docker-compose.example.yml`](https://github.com/furey/freetvarr/blob/main/docker-compose.example.yml).

### Files, port and time zone

| Setting           | What it does                                                                                                                                                          |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUID` and `PGID` | The user and group that own your files (default `1000`). Use your own: `id -u` and `id -g` show them                                                                  |
| `CONFIG_PATH`     | The folder for settings (default `./config`)                                                                                                                          |
| `DATA_PATH`       | The folder for recordings and your library (default `./data`). See [One shared mount](#one-shared-mount)                                                              |
| `FREETVARR_PORT`  | The port you open Freetvarr on (default `3733`)                                                                                                                       |
| `TZ`              | Your time zone, such as `Australia/Sydney`. It fills in the zone in setup, and sets TVHeadend's. A zone you choose in Settings → SYSTEM → Schedule wins for Freetvarr |

If you change `CONFIG_PATH` or `DATA_PATH` later, stop everything with `docker compose down` while nothing is recording, and move the folders yourself before you start it again. Otherwise it starts fresh in the new place, with none of your settings.

### Plex, Sonarr and Radarr

| Setting                                       | What it does                                                                                                                              |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `COMPOSE_PROFILES`                            | `plex` installs [Plex](https://www.plex.tv/) as well ([No Plex yet?](/guide/plex#no-plex-yet))                                            |
| `PLEX_CLAIM`                                  | The code from `https://plex.tv/claim` that signs the new Plex in to your account. It expires after 4 minutes, so get it last              |
| `PLEX_PREFS_PATH`                             | The path to `Preferences.xml` of a Plex you installed yourself on this computer, so Freetvarr can [find its token](/guide/plex#the-token) |
| `SONARR_CONFIG_PATH` and `RADARR_CONFIG_PATH` | The path to each one's `config.xml`, so Freetvarr can [read its API key](/guide/sonarr-radarr#read-the-api-keys-for-you)                  |

### Web addresses and sign-in

| Setting                     | What it does                                                                                                                                                                        |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FREETVARR_ALLOWED_HOSTS`   | Extra names that Freetvarr answers to, separated by commas, such as `tv.example.com` ([Allowed hostnames](#allowed-hostnames))                                                      |
| `FREETVARR_LOGIN`           | `off` turns [Sign-in](/guide/sign-in) off if you've forgotten the password. Take the line out to turn it on again                                                                   |
| `FREETVARR_TRUSTED_PROXIES` | The addresses of [sign-in proxies](/guide/sign-in#sign-in-proxy) on other computers, separated by commas. Anyone at these addresses can say who is signed in, so list only your own |

### Live TV

| Setting                  | What it does                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `LIVE_TV_BUFFER_MINUTES` | How far back you can [rewind live TV](/guide/live-tv#pause-and-rewind) (default `30`, up to `120`). `0` turns it off                 |
| `LIVE_TV_MAX_SESSIONS`   | The most [live streams at once](/guide/player#live-streams-at-once). Leave it out and Freetvarr picks a number to suit your computer |
| `LIVE_TV_TRANSCODE`      | How Freetvarr [converts video](/guide/hardware-requirements#video-conversion): `auto` (default), `hardware`, `software` or `copy`    |
| `RENDER_GID`             | The group that owns the graphics chip. You need it for [hardware transcoding](/guide/hardware-requirements#hardware-transcoding)     |
| `LIVE_TV_VAAPI_DEVICE`   | The graphics device, if it isn't `/dev/dri/renderD128`                                                                               |

<a id="csrf-secret"></a>

### Rarely needed

| Setting              | What it does                                                                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MOVIES_ROOT`        | The [movies folder](#the-one-off-folder), as Freetvarr sees it, such as `/data/media/movies`. A folder saved in Settings wins                                    |
| `TVH_URL`            | The address that **Auto-discover TVHeadend** offers, such as `http://192.168.1.10:9981`                                                                          |
| `IMAGE_CACHE_MAX_MB` | The space for resized pictures and channel logos, in megabytes (default `100`)                                                                                   |
| `CSRF_SECRET`        | The secret that stops other websites sending changes to Freetvarr. It makes its own and keeps it in `config/freetvarr/csrf-secret`, so you don't need to set one |

<a id="backups"></a>

Your settings and history are in `config/freetvarr`. [Updating](/guide/updating#back-up) shows how to back them up.

## One shared mount

Freetvarr keeps everything in one folder on your disk, `data`:

```text
data/
├── recordings/       TVHeadend records here
└── media/
    ├── tv/           series
    ├── one-offs/     everything else
    └── movies/       films, if you make this folder
```

Keep it that way if you can. When the recordings and the library are inside one mounted folder, on one disk, Freetvarr can add a recording to your library instantly, with no extra space used. If you mount them separately, every import is a full copy, which is slower and takes twice the space while TVHeadend still has the original.

If your folders are in different places, move them into one, or mount one parent folder that holds them all. This is the part of `docker-compose.yml` to match:

```yaml
    volumes:
      - ${DATA_PATH:-./data}:/data
    environment:
      - MEDIA_ROOT=/data/media/tv
      - ONEOFF_ROOT=/data/media/one-offs
      - RECORDINGS_ROOT=/data/recordings
      - TVH_RECORDINGS_PATH=/recordings
```

Don't keep anything else in that folder, because Freetvarr can write to all of it. The Hardlinks check in [Health](/guide/doctor#paths-hardlink) tells you whether imports are instant or copied.

## The two recordings paths

Freetvarr and TVHeadend share a recordings folder, but each runs in its own Docker container and can see it at a different path. So Settings → RECORDING → Media library has two fields for it, under **RECORDINGS FOLDER**:

| Field                    | In the standard install |
| ------------------------ | ----------------------- |
| **As Freetvarr sees it** | `/data/recordings`      |
| **As TVHeadend sees it** | `/recordings`           |

If you used the standard install, both are already right. If you mount the folder somewhere else, **Test path** checks the first one and **Check TVHeadend** compares the second with what TVHeadend uses. When they're wrong, recordings show as **Skipped**.

## The one-off and movies folders {#the-one-off-folder}

A recording that doesn't belong to a series goes to the one-off folder, `data/media/one-offs`. If you'd like [films](/guide/series#films) in a folder of their own:

1. Make the folder `movies` in `data/media`, owned by the user and group in your `.env` file.
2. In Settings → RECORDING → Media library, set **Movies folder** to `/data/media/movies`.
3. Press **Test path**, then **Save settings**.

New films go there from then on. The ones you already have stay where they are.

To move the TV library or the one-off folder, move it on the disk first, then change its path in Settings → RECORDING → Media library. Freetvarr updates its own records to match. You can't put one library folder inside another, and if a library folder goes missing, recordings that belong in it show as **Skipped**.

To keep one-offs out of your library altogether, turn off **Import every recording** in Settings → RECORDING → Media library. Freetvarr then adds only your series, and recordings you made with **Add to library** on.

If you use Plex, give it a library for each folder: [the one-off library](/guide/plex#the-one-off-library) and [the movies library](/guide/plex#the-movies-library).

## Changing a server's address {#runtime-settings}

When you change the address of TVHeadend, Plex, Sonarr or Radarr in Settings, enter its password, token or API key again before you save. Freetvarr only sends a saved one to the address it was saved with.

## Allowed hostnames

If you open Freetvarr by a name such as `tv.example.com` and see **Hostname not allowed**, the name isn't on its list. This protects you from websites that try to reach Freetvarr through your browser.

These always work:

- IP addresses, such as `http://192.168.1.10:3733`.
- `localhost`, and one-word names such as `nas`.
- Names that end in `.local`, `.lan`, `.home`, `.home.arpa`, `.internal`, `.localdomain`, `.corp` or `.localhost`.
- The name of the computer that runs Freetvarr.

You need to add anything else, such as a reverse proxy name, a full Tailscale name (`nas.tail1234.ts.net`, see [Away from home](/guide/away-from-home)) or a router name such as `nas.fritz.box`.

1. Open Freetvarr by its IP address.
2. Go to Settings → SYSTEM → Setup → **Allowed hostnames**.
3. Type the name, with no `http://`, port or path, and press **Add**.

[Health](/guide/doctor#host-names) lists the names it has refused, and can add one that you opened yourself.

> [!WARNING]<br>
> Add only names you use. One you don't recognise can be a website that tried to reach Freetvarr through a browser on your network.

`*.example.com` allows every name under `example.com`, but not `example.com` itself. A single `*` allows any name at all, which turns the protection off.

If you can't open Settings, put the names in `FREETVARR_ALLOWED_HOSTS` in your `.env` file, then run `docker compose up -d`. Settings marks those **from the .env file**, and to remove one you edit the file. If you installed before 2.8.0, your `docker-compose.yml` also needs this line under `environment:` of the `freetvarr` service:

```yaml
      - FREETVARR_ALLOWED_HOSTS=${FREETVARR_ALLOWED_HOSTS:-}
```

A Home Screen app has no address bar, so if it's the app that shows the message, add its name from another device. Or delete the icon and add it again from the IP address.

### Behind a reverse proxy

A reverse proxy on the same computer has to pass on the name you typed, in the `Host` header or in `X-Forwarded-Host`. nginx doesn't do that by default, which turns the check off for everything that comes through it. For nginx, add this line, then add the proxy's name to the list:

```nginx
proxy_set_header Host $host;
```
