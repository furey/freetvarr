---
title: TV apps
description: >-
  Live TV with the TV guide in Jellyfin or Kodi on your TV, tablet, or phone,
  straight from TVHeadend, with addresses you copy from Freetvarr.
---

# TV apps

<Illustration name="tv-apps" />

In Freetvarr, Settings → WATCHING → **Watch on TV** lets you use [Jellyfin](https://jellyfin.org/) or [Kodi](https://kodi.tv/) instead of your tuner's own app (e.g. the app for an [HDHomeRun](https://www.silicondust.com/hdhomerun/) tuner). It makes a watch-only login in [TVHeadend](https://tvheadend.org/) (the TV login) and shows the details to copy into the app, so you don't have to open TVHeadend's own settings. You still record in Freetvarr's [TV guide](/guide/tv-guide).

> [!NOTE]<br>
> Once set up, the app plays straight from TVHeadend, so live TV keeps working even when Freetvarr is stopped. The TV guide listings come from TVHeadend too. Your recordings show up separately, in a library app such as [Plex](https://www.plex.tv/), [Infuse](https://firecore.com/infuse), Jellyfin, or Kodi ([Jellyfin and Kodi](/guide/jellyfin-and-kodi)).

> [!TIP]<br>
> A Freetvarr app for Apple TV and Android TV is planned. Stay tuned!

| App      | On the TV                                                                          | Needs                                                     |
| -------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Jellyfin | Apple TV, Google TV and Android TV, Fire TV, some smart TVs (e.g. LG)              | A Jellyfin server on an always-on computer (e.g. the NAS) |
| Kodi     | Google TV and Android TV (from Google Play); Apple TV and Fire TV take extra steps | Nothing else; the app talks to TVHeadend itself           |

If you already run Jellyfin, use it: one server feeds every Jellyfin app in the house, and it can show your recordings too ([Jellyfin and Kodi](/guide/jellyfin-and-kodi)). If you don't, Kodi on a Google TV or Android TV is the quickest start.

## The TV login

On a Fetch Mighty that runs [Freetvbox](https://furey.github.io/freetvbox/), the **Watch on TV** page has no **Make a TV login**. TV apps use the box's own login instead, and the page says where the box shows it ([Freetvbox](/guide/freetvbox) in this guide).

1. In Freetvarr, open Settings → WATCHING → **Watch on TV**.
2. Check the login name. `tv` is the default. Use only letters, numbers, dots, dashes, and underscores.
3. Press **Make a TV login** to create the TV login in TVHeadend.

Freetvarr creates a TVHeadend login that can only watch: it cannot record, change settings, or open TVHeadend's web pages. The login works only from the same networks as the TVHeadend login that Freetvarr itself uses. Freetvarr keeps the password and shows it in the panel, so you can copy it again later.

Freetvarr then fills in **TVHeadend address for TV apps** with the host of your TVHeadend address. When that is a name only Freetvarr can reach (such as `localhost` or `tvheadend`), Freetvarr uses the address your browser used to open Freetvarr instead. Check the address. It must be the IP address of the computer that runs TVHeadend (e.g. `192.168.1.10`). Change it if it is wrong (the addresses below it change too).

> [!NOTE]<br>
> The **Tuner (M3U) URL** (an [M3U](https://en.wikipedia.org/wiki/M3U) playlist of the channels) and **Guide (XMLTV) URL** (an [XMLTV](https://wiki.xmltv.org/) file of the TV guide) addresses carry a code instead of a password. Anyone on your home network who has them can watch your channels, but they cannot change TVHeadend or your recordings.

### Delete the TV login

Delete the TV login when no TV app uses it any more, or to stop everyone who has its details.

1. In Freetvarr, open Settings → WATCHING → **Watch on TV**.
2. Under **TV LOGIN**, press **Delete TV login**.
3. Read the confirmation, then press **Delete TV login** again.

Freetvarr deletes only the login it made: the TVHeadend user and password with that name and the note Freetvarr adds to them. Other TVHeadend logins stay. TV apps that use the deleted login stop getting channels until you make a new TV login and enter its details in each app.

## Jellyfin

Jellyfin has its own TVHeadend plugin, but each plugin release suits only some Jellyfin versions. The tuner address and the TV guide address below work with any recent Jellyfin.

1. Open Jellyfin in a browser and sign in as an administrator.
2. Open the user menu (top right), then **Dashboard → Live TV**.
3. Under **Tuner Devices**, press **Add Tuner Device**.
4. Set **Tuner Type** to **M3U Tuner**.
5. In Freetvarr, press **Copy** beside **Tuner (M3U) URL**.
6. In Jellyfin, paste the address into **File or URL**, then press **Save**.
7. Under **TV Guide Data Providers**, press **Add Provider** and choose **XMLTV**.
8. In Freetvarr, press **Copy** beside **Guide (XMLTV) URL**.
9. In Jellyfin, paste the address into **File or URL**, then press **Save**.
10. Press **Refresh Guide Data**, beside **Add Provider**, and wait for the progress bar to finish.

Open **Live TV** in any Jellyfin app on your TV, tablet, or phone. The channels show TVHeadend's channel names and logos, and the TV guide fills in after the refresh.

If Jellyfin cannot load the tuner, Jellyfin may connect from a network the TV login does not allow (e.g. Jellyfin in [Docker](https://docs.docker.com/) on its own network). With host networking, a container shares the computer's network. In TVHeadend's web interface, open **Configuration → Users → Access Entries**, open the TV login, and add that network to **Allowed networks**.

## Kodi

1. In Kodi, open **Settings → Add-ons → Install from repository → PVR clients**.
2. Choose [**Tvheadend HTSP Client**](https://kodi.wiki/view/Add-on:Tvheadend_HTSP_Client) (HTSP is TVHeadend's own streaming protocol) and press **Install**.
3. Press **Configure** on the add-on.
4. Enter the values from the **KODI (TVHEADEND HTSP CLIENT)** rows in Freetvarr's Settings → WATCHING → **Watch on TV**: **Hostname**, **HTTP port**, **HTSP port**, **Username**, and **Password**.
5. Press **OK**, then go back to the Kodi home screen.

**TV** on the home screen now lists the channels, and its **Guide** shows the TV guide. Kodi shows Australian captions, which most other apps do not ([Captions in other apps](/guide/live-tv#captions-in-other-apps)).

## Plex

Plex Live TV accepts only HDHomeRun-style tuners. It cannot read TVHeadend's channels without an extra program in between, so Freetvarr does not set Plex up. With an HDHomeRun, Plex finds the tuner itself (see [Live TV](/guide/live-tv#plex)). Plex still plays your recordings as usual.

## Tuners

Each app that watches a channel uses a tuner, the same as a recording. If every tuner is busy, the app cannot start the channel. In TVHeadend's web interface, the **Status → Stream** page shows what is using each tuner.
