---
title: Jellyfin and Kodi
description: >-
  Use Jellyfin or Kodi as the player for your recordings: which folders to add, which
  content types to choose, and which Plex-only features you do without.
---

# Jellyfin and Kodi

[Jellyfin](https://jellyfin.org/) and [Kodi](https://kodi.tv/) are media player apps that organise your video files into libraries, like [Plex](/guide/plex). Freetvarr has no Jellyfin or Kodi connection, so you add the folders to the app yourself, once. After that, each new episode shows when the app next scans the folder. This page is for recordings. For live TV in these apps, see [TV apps](/guide/tv-apps).

## What Freetvarr does

Freetvarr writes plain files into your media folders, and any app that reads folders can use them:

- **Episodes**: saved in a folder for each series, named after the show with its TVDB number in curly brackets (e.g. `Big Brother (AU) {tvdb-76237}`), then a season folder ([Series rules](/guide/series)). A [TVDB](https://thetvdb.com/) number is the show's ID on the TV database site.
- **Films**: saved in the [movies folder](/guide/configuration#the-one-off-folder) if you set one, and in the one-off folder if you did not.
- **Recordings with no series folder**: saved in the [one-off folder](/guide/configuration#the-one-off-folder), with an empty hidden file, `.freetvarr-keep`, so the folder is never empty.
- **Ad breaks**: in **Detect** mode, an `.edl` file beside the video with the same name, which lists each break ([Ad removal](/guide/ad-removal#skip-instead-of-cut)).

On the host, with the example Docker Compose file, the folders are `${DATA_PATH}/media/tv`, `${DATA_PATH}/media/movies` (if you set a movies folder), and `${DATA_PATH}/media/one-offs`. This page writes them as `/data/media/tv`, `/data/media/movies`, and `/data/media/one-offs`. Use the path your player sees, which may differ if the player runs in a Docker container or on another computer ([The library folder](/guide/plex#the-library-folder) explains the same point for Plex).

## What only Plex gets

These features need [Plex](/guide/plex). Without Plex, they stay off:

| Feature                                             | With Jellyfin or Kodi                                                                                             |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Library refresh after each import                   | Your app finds new files on its own schedule, or when you scan by hand                                            |
| Watched state in both apps                          | Each app keeps its own watched marks; Freetvarr's **New** badges ignore what you watch there                      |
| Your whole library in Recordings                    | Recordings lists only what Freetvarr imported                                                                     |
| The Plex checks in Health ([Health](/guide/doctor)) | Health skips them when Plex is not set up                                                                         |
| Waiting for Plex before the TVHeadend removal       | Freetvarr removes a recording without waiting for any app ([Remove from TVHeadend](/guide/remove-from-tvheadend)) |

## Jellyfin

Jellyfin's [library documentation](https://jellyfin.org/docs/general/server/libraries/) describes each setting below.

1. Open Jellyfin in a browser and sign in as an administrator.
2. Open **Dashboard**, then **Libraries** (under **Server**).
3. Press **Add Media Library**.
4. Set **Content type** to **Shows**.
5. Enter a **Display name**, such as `TV`.
6. Under **Folders**, press the add button, then pick `/data/media/tv` and press **OK**.
7. Turn on **Enable real time monitoring**, then press **OK**.
8. Press **Add Media Library** again and add `/data/media/movies` as a **Movies** library, if you set a movies folder.
9. Press **Add Media Library** once more and add `/data/media/one-offs` with the content type **Home Videos and Photos**.

Real time monitoring makes Jellyfin notice new files as they appear, but only on file systems that report changes. On Linux it uses inotify, and Jellyfin's [troubleshooting page](https://jellyfin.org/docs/general/administration/troubleshooting/#real-time-monitoring) says NFS does not support it. For a folder shared over the network, use the scheduled scan instead: open **Dashboard → Scheduled Tasks** (under **Advanced**) and set a trigger on **Scan Media Library**.

> [!NOTE]<br>
> Jellyfin's **Mixed Movies and Shows** content type is documented as unreliable for metadata, so keep the three folders in three libraries.

**Home Videos and Photos** does no online matching, so a sports final or a special keeps its own title, the same as Plex's Other Videos type ([The one-off library](/guide/plex#the-one-off-library)).

Jellyfin's own naming puts the ID in square brackets, `Show (Year) [tvdbid-…]`. Freetvarr uses curly brackets, `Show {tvdb-…}`. Jellyfin 12 and later read both forms and match the show by its TVDB number. Jellyfin 10.11 and earlier read only square brackets, so they search for the show with the whole folder name, number included, and can fail to match it. If a show is wrong or missing in an older version, open it and choose **Identify** to pick the right one.

For ad skips, Jellyfin needs a plugin that reads `.edl` files ([Skip instead of cut](/guide/ad-removal#skip-instead-of-cut)). Without the plugin, use **Cut** mode.

## Kodi

Kodi's wiki covers [adding video sources](https://kodi.wiki/view/Adding_video_sources) and the [edit decision list](https://kodi.wiki/view/Edit_decision_list) (`.edl`) format.

1. In Kodi, open **Videos**, then **Files**.
2. Choose **Add videos...**, then **Browse**.
3. Pick `/data/media/tv` (or the network share that holds it), then press **OK** twice.
4. In **This directory contains**, choose **TV shows**.
5. Press **Choose information provider** and pick a TV scraper, then press **OK**.
6. Choose **Yes** when Kodi asks "Do you want to refresh information for all items within this path?".
7. Repeat steps 2 to 6 for `/data/media/movies` with **Movies**, if you set a movies folder.
8. Repeat steps 2 to 4 for `/data/media/one-offs`, and choose **None** under **This directory contains**. Kodi then lists the files by name, with no online matching.

Kodi scans on start-up when **Update library on startup** is on (Settings → Media → Library). To scan at once, open the folder's context menu and choose **Scan for new content**.

When Kodi plays a recording from a folder on the same computer or on a network share, it reads the `.edl` file beside the video (same name, `.edl` extension) and skips each ad break once, by itself. Rewind to watch a break. Play the file from the library or **Files**, not through a Kodi PVR add-on, because Kodi reads `.edl` files only for files in folders. Freetvarr's **Detect** mode is enough for Kodi, so **Cut** is optional ([Ad removal](/guide/ad-removal)).

## Renamed folders

When you [rename a series folder](/guide/series#rename-folder), the app finds the episodes at the new path at its next scan. Jellyfin and Kodi then match the show again from the new name.
