---
title: Watch on your TV
description: >-
  Watch your recordings and live TV on the TV itself, with Jellyfin, Kodi or Plex:
  which app to pick, and how to set it up.
---

# Watch on your TV

<Illustration name="tv-apps" />

Freetvarr records your shows, and an app on your TV plays them. The same app can show your live channels, with the TV guide. I'm planning a Freetvarr app for Apple TV and Android TV, but for now you use one of these:

| App                               | What to know                                                                                                                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Plex](https://www.plex.tv/)      | The least work for recordings, because Freetvarr connects to it. It only does live TV with a network tuner like the HDHomeRun. Set it up on the [Plex](/guide/plex) page.                        |
| [Jellyfin](https://jellyfin.org/) | Free, for recordings and live TV. It needs a Jellyfin server on a computer that stays on. There are apps for Google TV, Android TV, Fire TV, LG and Samsung TVs, and Apple TV (called Swiftfin). |
| [Kodi](https://kodi.tv/)          | Free, for recordings and live TV, with no server. It's in the app store on Google TV and Android TV, but Apple TV and Fire TV take extra steps. It also shows Australian captions.               |

If you already use one of them, stay with it. Any other app that plays files from a shared folder, such as [Infuse](https://firecore.com/infuse), works for recordings too.

## Your recordings

The recordings are ordinary video files, in folders inside `freetvarr` on the computer that runs it (or wherever you [moved `data`](/guide/configuration#compose-environment)):

| Folder                | What's in it                                                     |
| --------------------- | ---------------------------------------------------------------- |
| `data/media/tv`       | Series, by show and season                                       |
| `data/media/one-offs` | Everything else, such as sport and specials                      |
| Your movies folder    | Films, if you [set one](/guide/configuration#the-one-off-folder) |

The app has to be able to reach those folders. If Jellyfin runs in [Docker](https://docs.docker.com/), add them to its container. For Kodi on a TV, share the `media` folder on your home network. On a NAS, you do that in its settings.

Freetvarr doesn't connect to Jellyfin or Kodi the way it does to Plex. They find new episodes when they next scan the folders, and what you watch there isn't marked as watched in Freetvarr.

## The TV login

You need this for live TV only. The TV app gets the channels straight from [TVHeadend](https://tvheadend.org/), the recorder behind Freetvarr, so they keep working even when Freetvarr is stopped.

If your tuner is a Fetch Mighty with [Freetvbox](/guide/freetvbox), the box has its own login for Kodi, so use that and skip these steps. On the TV, it's under Settings › Recordings › Share recordings and live TV › Let other apps use recordings. In its web app, it's under Settings › Recordings › Let other apps use recordings. Jellyfin connects to the box [a different way](https://furey.github.io/freetvbox/other-screens#plex-and-jellyfin).

For any other tuner:

1. In Freetvarr, open Settings → WATCHING → **Watch on TV**.
2. Press **Make a TV login**.
3. Check **TVHeadend address for TV apps**. It must be the IP address of the computer that runs TVHeadend, for example `192.168.1.10`.

The page then shows the details to copy into Jellyfin or Kodi. The login can only watch, so nobody can use it to record or change your settings, and it works only on the networks that Freetvarr's own TVHeadend login allows.

> [!WARNING]<br>
> The Jellyfin addresses work without a password. Anyone on your home network who has them can watch your channels, so don't post them in a screenshot or a support question.

To cut off every app that uses the login, press **Delete TV login** on the same page. They won't work again until you make a new login and enter its details in each one. Your other TVHeadend logins stay.

## Jellyfin

Open Jellyfin in a browser and sign in as an administrator.

### Recordings in Jellyfin

1. Open **Dashboard → Libraries** and press **Add Media Library**.
2. Set **Content type** to **Shows** and enter a **Display name**, such as `TV`.
3. Under **Folders**, add the `tv` folder.
4. Turn on **Enable real time monitoring**, then press **OK**.
5. Add another library for the `one-offs` folder, with the content type **Home Videos and Photos**.
6. If you have a movies folder, add it as a **Movies** library.

Keep them as separate libraries. Jellyfin [advises against](https://jellyfin.org/docs/general/server/libraries/) its mixed type, because the show details come out unreliable.

If new episodes don't turn up, Jellyfin may be reading the folder over the network. Real time monitoring doesn't work over NFS, for example. Open **Dashboard → Scheduled Tasks** and set a schedule for **Scan Media Library** instead.

If a show has the wrong name or artwork, open its menu and choose **Identify**. That's more likely before Jellyfin 12, because older versions can't read the show number that Freetvarr puts in the folder name.

To skip ads, turn on [ad detection](/guide/ad-removal#skip-instead-of-cut) in Freetvarr and add a Jellyfin plugin that reads its `.edl` files, or have Freetvarr cut the ads out.

### Live TV in Jellyfin

1. In Jellyfin, open **Dashboard → Live TV**.
2. Press **Add Tuner Device**.
3. Set **Tuner type** to **M3U Tuner**.
4. In Freetvarr, press **Copy** beside **Tuner (M3U) URL**.
5. In Jellyfin, paste it into **File or URL** and press **Save**.
6. Press **Add Provider** and choose **XMLTV**.
7. In Freetvarr, press **Copy** beside **Guide (XMLTV) URL**.
8. In Jellyfin, paste it into **File or URL** and press **Save**.
9. Press **Refresh Guide Data**.

The channels are now under **Live TV** in the Jellyfin app on your TV.

If Jellyfin runs in Docker and can't load the tuner, the TV login may not allow Docker's network. In TVHeadend, open **Configuration → Users → Access Entries**, choose the TV login, and add Jellyfin's Docker network to **Allowed networks**.

## Kodi

### Recordings in Kodi

1. In Kodi, open **Videos → Files → Add videos...**, then **Browse**.
2. Pick the `tv` folder in your shared folder, then press **OK** twice.
3. Under **This directory contains**, choose **TV shows**.
4. Press **Choose information provider**, pick one for TV shows, then press **OK**.
5. Press **Yes** when Kodi asks to refresh the information.
6. Do the same for `one-offs`, but choose **None** under **This directory contains**, so Kodi keeps the names as they are.
7. If you have a movies folder, add it with **Movies** instead.

To have Kodi look for new episodes each time it opens, turn on **Update library on startup** in **Settings → Media → Library**.

Kodi can also skip the ads. Set the series to **Detect** in Freetvarr's [ad removal](/guide/ad-removal#skip-instead-of-cut), and play the recording from **Videos** or the library. If Kodi skips something it shouldn't, rewind and it plays that part.

### Live TV in Kodi

1. In Kodi, open **Settings → Add-ons → Install from repository → PVR clients**.
2. Choose [**Tvheadend HTSP Client**](https://kodi.wiki/view/Add-on:Tvheadend_HTSP_Client) and press **Install**.
3. Press **Configure**.
4. Enter the hostname, ports, username and password from **Watch on TV** in Freetvarr.
5. Press **OK**.

Your channels are now under **TV** on Kodi's home screen, with the TV guide.

## If a channel won't start

Live TV and recordings share your tuners. If they're all busy, the app can't start another channel. [Tuner budget](/guide/live-tv#tuner-budget) explains how many you can watch and record at once.
