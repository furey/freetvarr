---
title: Plex
description: >-
  Get your recordings into Plex: install Plex beside Freetvarr or connect the one
  you have, pick the libraries, and keep watched marks the same in both.
---

# Plex

<Illustration name="plex-integration" />

[Plex](https://www.plex.tv/) puts your recordings on the TV, with apps for most TVs, phones and tablets. You don't need it, because Freetvarr files your recordings either way ([Watch on your TV](/guide/tv-apps) covers Jellyfin and Kodi). But if you use Plex, new recordings turn up there by themselves, and you can stop watching in Plex and carry on in Freetvarr, or the other way round.

If you don't have Plex, start below. If it's already running somewhere, go to [Already have Plex](#already-have-plex).

## No Plex yet? {#no-plex-yet}

Freetvarr's [Docker Compose](https://docs.docker.com/compose/) file can run Plex for you. [Install Freetvarr](/guide/getting-started#_1-install) first, because that makes the `freetvarr` folder and the `.env` file you'll change here. A free Plex account is all you need.

1. Add this line to the `.env` file in the `freetvarr` folder:

   ```ini
   COMPOSE_PROFILES=plex
   ```

2. In a terminal in the `freetvarr` folder, download Plex:

   ```sh
   docker compose pull plex
   ```

3. When the download finishes, open `https://plex.tv/claim` in a browser and sign in to Plex.
4. Copy the claim code. It expires after 4 minutes, so do the next two steps straight away.
5. Add the claim code to `.env` on a new line:

   ```ini
   PLEX_CLAIM=claim-xxxxxxxxxxxxxxxxxxxx
   ```

6. Start Plex:

   ```sh
   docker compose up -d
   ```

7. In Freetvarr, open Settings → RECORDING → Plex and enter `http://127.0.0.1:32400` in **Plex URL**.
8. Press **Auto-detect token**.
9. Press **Load libraries**.
10. Check the library names and folders, then press **Create libraries**.
11. Press **Save settings**.

(If you're still in setup, its **Plex** step finds Plex and the token for you. Press **Create libraries** there, then **Next**.)

To name the server, open `http://<address>:32400/web` in a browser, with the IP address of this computer in place of `<address>`. Then install the Plex app on your TV and sign in with the same account.

If Freetvarr says it can't find the token (the key it uses to sign in to Plex), the claim code probably ran out before Plex started. Get a new code, replace the old one in `.env`, and run `docker compose up -d` again.

## Already have Plex

Setup looks for Plex on your home network. Check the libraries it picked and press **Next**. If it finds Plex but not the token, press **Connect Plex by hand** and paste [the token](#the-token).

You can do the same later in Settings → RECORDING → Plex:

1. Press **Auto-discover Plex**, or enter the address in **Plex URL**, for example `http://192.168.1.10:32400`.
2. Press **Auto-detect token** if Plex runs on the same computer as Freetvarr. Otherwise paste the token.
3. Press **Load libraries**.
4. Pick your libraries. If one is missing, press **Create libraries**.
5. Press **Save settings**.

<a id="the-movies-library"></a>
<a id="the-one-off-library"></a>

## Folders and libraries {#the-library-folder}

Each Plex library has to read the same folder that Freetvarr saves into, or the recordings won't show up. These are the folders on your computer, where `data` is the folder inside `freetvarr` unless you [moved it](/guide/configuration#compose-environment):

| Folder                | Plex library                           |
| --------------------- | -------------------------------------- |
| `data/media/tv`       | **TV library**, type TV Shows          |
| `data/media/one-offs` | **One-off library**, type Other Videos |
| Your movies folder    | **Movies library**, type Movies        |

One-offs are recordings that don't belong to a series, such as a sports final. Use Other Videos for them because it keeps their own titles. A Movies library would try to match them to a film.

There's no movies folder until you [set one](/guide/configuration#the-one-off-folder). Without it, films go in with the one-offs.

If your Plex runs in its own Docker container, give that container access to the folders as well. They can have a different path inside it, so when Freetvarr offers to create a library, enter the path that Plex shows when you add a folder. The Plex from Freetvarr's own Docker Compose file sees them at `/data/media`, the same as Freetvarr does.

If something still doesn't appear, see [Plex not refreshing](/guide/troubleshooting#plex-not-refreshing).

## The token

**Auto-detect token** reads the token from Plex's settings file, `Preferences.xml`. That works straight away with the Plex from Freetvarr's Docker Compose file.

If Plex is on another computer, paste the token instead. [Plex's support page](https://support.plex.tv/articles/204059436-finding-an-authentication-token-x-plex-token/) shows where to find it.

If you installed Plex yourself on the same computer as Freetvarr, you can paste it too, or let Freetvarr read the file. How you installed Plex decides where `Preferences.xml` is:

| Plex install    | Where the file is                                                                        |
| --------------- | ---------------------------------------------------------------------------------------- |
| Linux package   | `/var/lib/plexmediaserver/Library/Application Support/Plex Media Server/Preferences.xml` |
| Docker          | `<plex config folder>/Library/Application Support/Plex Media Server/Preferences.xml`     |
| Synology, DSM 7 | `/volume1/PlexMediaServer/AppData/Plex Media Server/Preferences.xml`                     |

1. Add its path to `.env` in the `freetvarr` folder:

   ```ini
   PLEX_PREFS_PATH=/path/to/Preferences.xml
   ```

2. In a terminal in that folder, run:

   ```sh
   docker compose up -d freetvarr
   ```

3. In Settings → RECORDING → Plex, press **Auto-detect token**.

If it says `PlexOnlineToken attribute not found`, nobody has signed in to that Plex server yet. Sign in from Plex's web app, then try again.

## New recordings

Freetvarr tells Plex to look for new files each time it imports a recording. If you've changed something and don't want to wait, press **Refresh Plex now** in Settings → RECORDING → Plex.

> [!WARNING]<br>
> Leave **Wait for Plex before removing recordings from TVHeadend** on. If a series [removes its recordings from TVHeadend](/guide/series#remove-from-tvheadend) after import, this keeps the TVHeadend copy until Plex has accepted the refresh.

Recordings are saved as `.ts` files, the format they were broadcast in. Plex plays them, but skipping forwards and back can be slow. [Save as MKV with chapters](/guide/ad-removal#save-as-mkv-with-chapters) saves new recordings as `.mkv` instead, at the same quality and with captions Plex can show.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/settings/plex">
  <img src="../img/screenshot-plex.png" alt="Settings → RECORDING → Plex, showing Wait for Plex switched on, the libraries to show in Recordings, and watched state on in both directions" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

## Watched state

When you watch an episode in Plex, it's marked as watched in Freetvarr. If you stop halfway, you can pick it up from the same spot. It works the other way too, and for apps that play through Plex, such as [Infuse](https://firecore.com/infuse). You can turn off either direction under **WATCHED STATE** in Settings → RECORDING → Plex.

It can take until the next sync for a change in Plex to reach Freetvarr. An episode you mark as unwatched in Plex can take up to a day. **Sync watched now** does it all straight away.

This covers only the Plex account that the token belongs to. Anyone else in your Plex Home keeps their own watched marks.

## Your whole library

Once Plex is connected, Recordings shows everything in the TV and movie libraries you picked, including files you added yourself. They play in Freetvarr's player, and Freetvarr doesn't move or rename them. To change which libraries it shows, or to see only what you've recorded, look under **YOUR WHOLE LIBRARY** in Settings → RECORDING → Plex.

> [!WARNING]<br>
> If you delete one of these files in Freetvarr, it's gone from the disk. If some came from Sonarr or Radarr, [connect both apps](/guide/sonarr-radarr) before you delete anything. Otherwise Freetvarr can't tell which files are theirs, and they may download them again.

## Renamed folders

When you [rename a series folder](/guide/series#rename-folder), Plex finds the episodes in the new folder at its next scan. If it matches them to the same show, they stay watched. If it matches them to a different show, which is often why you'd rename the folder, they start again as unwatched in Plex. Freetvarr's own watched marks stay.

Plex can empty its trash after every scan, and then the old entries are gone before you've seen that the new ones are right. To keep them until you've checked:

1. In Plex, open **Settings → Library**.
2. Turn off **Empty trash automatically after every scan**, then press **Save Changes**.
3. In Freetvarr, rename the folder.
4. In Plex, check that the show appears with its episodes.
5. On the TV library, choose **⋯ → Manage Library → Empty Trash**.
6. Turn the setting back on if you want it.
