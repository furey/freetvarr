---
title: Freetvbox
description: >-
  Use a Fetch Mighty that runs Freetvbox as Freetvarr's TVHeadend and tuner:
  the box login, setup, tuners, the recordings folder, and Health.
---

# Freetvbox

[Freetvbox](https://furey.github.io/freetvbox/) is free software that replaces the Fetch software on a [Fetch TV](https://www.fetchtv.com.au/) Mighty set-top box (model `M616T`; other Fetch models are not supported). The box becomes a free-to-air TV box and recorder with four tuners, and its recorder is [TVHeadend](https://tvheadend.org/). Freetvarr can use the box as its TVHeadend and its tuner, in place of the TVHeadend in Freetvarr's install and a separate network tuner. The box records and streams live TV for Freetvarr with or without a TV attached. [Leaving Fetch TV](/guide/leaving-fetch#keep-your-fetch-box-install-freetvbox) describes what else Freetvbox gives a Fetch Mighty owner, and Freetvbox's own page for this setup is [Use with Freetvarr](https://furey.github.io/freetvbox/freetvarr).

## Prerequisites

Before you start, you need:

- A Fetch Mighty with Freetvbox installed ([Install](https://furey.github.io/freetvbox/install) in the Freetvbox docs).
- Freetvarr installed on a computer on the same home network as the box ([Getting started](/guide/getting-started)). The box answers only devices on your home network.
- The TV connected to the box, or the Freetvbox web app on your phone, to turn on the box login.

## Box login

Freetvarr signs in to the box's TVHeadend with a login that the box makes for other apps:

1. On the TV, open Settings → Network → Let other apps use recordings, and turn it on. In the Freetvbox web app, the same switch is under Status → Let other apps use recordings.
2. Note the address that the page shows (e.g. `http://192.168.1.20:9981`), the username `apps`, and the password.

Use this login in Freetvarr. The box makes and keeps its own admin login, and does not show it. The login for other apps works only on your home network. To make a new password, press the yellow key on that page, then enter the new password in Freetvarr.

## Connect Freetvarr

In [setup](/guide/getting-started#_2-run-setup) (the first visit to Freetvarr, or Settings → SYSTEM → Setup):

1. In the **TVHeadend** step, enter the box's address in **TVHeadend address**, e.g. `http://192.168.1.20:9981`. If the field holds the address of the TVHeadend from Freetvarr's install, replace it.
2. Enter `apps` in **Username** and the box's password in **Password**.
3. Press **Save and next**.
4. In the **Channels** step, press **Next**. The step says that Freetvbox sets up the channels on the box.
5. In the **Guide** step, press **Next**. The step says that Freetvbox sets up the guide on the box.
6. Continue with the **Folders** and **Plex** steps as usual. To file box recordings into your media library, also set up the [recordings folder](#recordings-folder).

To move a Freetvarr that already runs to the box, open Settings → SYSTEM → TVHeadend. Under **Server**, enter the box's address in **TVHeadend URL**, `apps` in **Username**, and the box's password in **Password**. Press **Test connection**, then press **Save settings**.

Freetvarr also reads tuner use from the box at `http://192.168.1.20:9990/apps/tuners`, with the same login. You enter only the TVHeadend address and the login; Freetvarr finds this address by itself.

The TVHeadend from Freetvarr's install, and any tuner it uses, stay installed, but Freetvarr no longer uses them while it points at the box.

## Box and Freetvarr roles

Freetvbox sets up the box's TVHeadend: the channels, the TV guide, and the logins. Freetvarr uses them as they are:

- Setup shows that the TVHeadend runs on a Freetvbox, and has no **Secure TVHeadend** part.
- [TV apps](/guide/tv-apps) such as Jellyfin and Kodi use the box's login for other apps. Settings → WATCHING → **Watch on TV** says where the box shows it.

Freetvarr does the rest through the box: the [TV guide](/guide/tv-guide), recording one programme or a whole series, [series rules](/guide/series), and [Live TV](/guide/live-tv) in the browser. The box saves the recordings on its own hard drive.

## Tuners

The box has four tuners. The TV and Freetvarr share them, and Freetvarr reads from the box which tuners are in use:

- Channels on the same multiplex share one tuner. A multiplex is the group of channels that one broadcaster sends on one frequency (e.g. ABC, ABC Kids, and ABC News).
- A tuner that the TV uses for live TV counts as busy.
- The box's own guide update does not count as busy.

Freetvarr uses this count when it checks for a free tuner before live TV or a recording.

## Recordings folder

The box saves recordings on its own hard drive. Freetvarr plays them from the box, so you can watch a finished recording in Freetvarr with no extra steps. The [recording log](/guide/recordings#recording-log) shows it as **Not imported**, and its details say **On the Freetvbox box only**.

To add recordings to your media library (e.g. Plex), or to remove their ad breaks, Freetvarr needs a copy of each file in its recordings folder: a folder on the computer that runs Freetvarr ([The two recordings paths](/guide/configuration#the-two-recordings-paths)). The box has no network share (NFS or SMB) for its recordings, so copy them to that folder on a schedule:

1. On the box, turn on Developer mode and add the SSH key of the computer that runs Freetvarr ([Developer mode](https://furey.github.io/freetvbox/developer-mode) in the Freetvbox docs).
2. On that computer, run this command on a schedule (e.g. a cron job every `15` minutes). Replace `/path/to/data` with the folder that `DATA_PATH` names in Freetvarr's `.env`:

   ```sh
   rsync -a root@192.168.1.20:/tmp/sda1/freetvbox/alpine/recordings/ /path/to/data/recordings/
   ```

The box reports its recordings under `/recordings`, the default **TVHeadend recordings path**. In the default install, Freetvarr reads `${DATA_PATH}/recordings` as its recordings folder, so the two recordings paths need no change. The next sync after a copy imports the recording. While a copy is still changing, the recording's details say **Copy not finished**. A sync imports the recording once its file has not changed for `5` minutes. Until then, Freetvarr plays the recording from the box. The copy leaves each recording on the box too, so the box's hard drive fills up unless you delete recordings on the box.

## Health checks

With a box, [Health](/guide/doctor) adds a **Freetvbox** check to the TVHeadend checks. It shows one of these messages:

| Message                                              | Result | Fix                                                                          |
| ---------------------------------------------------- | ------ | ---------------------------------------------------------------------------- |
| `Freetvbox box: 4 tuners.`                           | Pass   | None                                                                         |
| `The box refused the login for other apps.`          | Fail   | Enter the username and password that the box shows ([Box login](#box-login)) |
| `Other apps are turned off on the box.`              | Fail   | On the box, turn on Let other apps use recordings under Settings → Network   |
| `The box answers only devices on your home network.` | Fail   | Run Freetvarr on a computer on the same home network as the box              |
| `The login for other apps is changing on the box.`   | Warn   | Wait a minute, then press **Run checks**                                     |
| `The box did not say which tuners are in use.`       | Warn   | Check that the box is on, then press **Run checks**                          |

The **TVHeadend recording path** check skips on a box, because the login for other apps cannot read where the box saves recordings.

## Switching back

1. In Settings → SYSTEM → TVHeadend, enter the address and login of your own TVHeadend in **TVHeadend URL**, **Username**, and **Password**.
2. Press **Save settings**.
3. Stop the `rsync` schedule.
4. On the box, turn off Let other apps use recordings. The box deletes the login for other apps.

Recordings already in your media library stay there. Series recordings that you set through Freetvarr stay on the box until you delete them on the box.
