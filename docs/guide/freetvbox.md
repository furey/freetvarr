---
title: Use a Freetvbox
description: >-
  Let Freetvarr use the tuners and recorder in a Fetch Mighty that runs
  Freetvbox: turn on the box's login, connect, and copy recordings across.
---

# Use a Freetvbox

[Freetvbox](https://furey.github.io/freetvbox/) is my other TV project. It's free software for an old Fetch Mighty, and it turns the box into a free-to-air recorder with four tuners. Freetvarr can use those tuners, so you don't have to buy one.

You keep using the box as before. Freetvarr adds live TV in any browser at home, and it can put the box's recordings in Plex, Jellyfin or Kodi once you copy them across. The TV and Freetvarr share the tuners, and the box doesn't need a TV attached once it's set up.

## Before you start

You need:

- A Fetch Mighty (model `M616T`) with [Freetvbox installed](https://furey.github.io/freetvbox/install). Other Fetch boxes won't work. If you haven't installed it yet, your Fetch account has to be [closed first](https://furey.github.io/freetvbox/faq#does-my-fetch-account-have-to-be-closed), not just suspended.
- Freetvarr 3.13.0 or later, [installed](/guide/getting-started) on a computer on the same home network as the box.

## 1. Get the box's login {#box-login}

1. On the TV, open Settings › Recordings › Share recordings and live TV › Let other apps use recordings, and choose On. In the Freetvbox web app, it's in Settings › Recordings › Let other apps use recordings.
2. Write down the address, username and password that it shows.

> [!IMPORTANT]<br>
> Keep this login to yourself. It can play everything on the box, even what the parental controls block.

It only works on your home network. If you ever need a new password, press Yellow ● on that page of the TV, then update it in Freetvarr.

## 2. Connect Freetvarr {#connect-freetvarr}

### In first-time setup {#first-time}

1. In the **TVHeadend** step, type the box's address in **TVHeadend address**, for example `http://192.168.1.20:9981`. Replace anything that's already there.
2. Type the username (`apps`) and the password, then press **Save and next**.
3. Press **Next** in the **Channels** and **Guide** steps, because the box looks after those.
4. Carry on with the [rest of setup](/guide/getting-started#_2-run-setup) as usual.

### If you already use Freetvarr {#already-installed}

1. Open Settings → SYSTEM → TVHeadend.
2. Write down the address and login that are there now, in case you want to go back.
3. Type the box's details in **TVHeadend URL**, **Username** and **Password**.
4. Press **Test connection**, then **Save settings**.

Freetvarr then uses the box in place of your old tuner. The [TV guide](/guide/tv-guide), [series recording](/guide/series) and [live TV](/guide/live-tv) work the same way as with any other tuner. The series you'd already set up don't move to the box, so record each one again from the guide.

## Recordings in your media library {#recordings-folder}

Recordings stay on the box's hard drive, and Freetvarr plays them from there. The [recording log](/guide/recordings#recording-log) marks them **Not imported**, which is normal.

Before Freetvarr can add one to your library or remove its ads, it needs its own copy. The Freetvbox docs explain how to [copy recordings to your server on a schedule](https://furey.github.io/freetvbox/freetvarr#recordings-folder). It takes a few commands. If you use the standard install, Freetvarr already looks in the right folder.

A finished copy goes into your library at Freetvarr's next [regular check](/guide/syncs#scheduled-and-manual), which is every 30 minutes unless you've changed it. The original stays on the box, so delete it there when you need the space.

## Cancelling, stopping and deleting {#deleting}

You can record, cancel, skip and stop from Freetvarr as with any other tuner. You can't delete a recording that's on the box, because that request can crash TVHeadend there and cut every recording that's running. Delete it on the box instead.

- **Stop recording** keeps what's recorded so far on the box, even in the first 5 minutes.
- **Delete** in Recordings removes the episode from your media library. The box keeps its recording, and the copy in your recordings folder stays too. If an episode is only on the box, **Delete** is off.
- **Remove from TVHeadend after import** and **Remove from TVHeadend** don't work with a box.

## If Freetvarr can't use the box {#health-checks}

Open Settings → SYSTEM → [Health](/guide/doctor) and find the **Freetvbox** check.

| Health says                                       | What to do                                                                        |
| ------------------------------------------------- | --------------------------------------------------------------------------------- |
| The box needs its own login for other apps        | Type the [box's login](#box-login) into Freetvarr. The username is always `apps`. |
| Other apps are turned off on the box              | Turn on [Let other apps use recordings](#box-login).                              |
| The box answers only devices on your home network | Run Freetvarr on a computer on the same network as the box.                       |
| The login for other apps is changing on the box   | Wait a minute, then press **Run checks**.                                         |
| The box did not say which tuners are in use       | Check that the box is on, then press **Run checks**.                              |

## Stop using the box {#switching-back}

1. In Freetvarr, open Settings → SYSTEM → TVHeadend and put your old details back.
2. Press **Save settings**.
3. If you set up a copy schedule, turn it off.
4. On the box, set Let other apps use recordings to Off. This deletes the login.

Anything already in your media library stays there. The box also keeps recording any series you set up through Freetvarr, until you cancel them on the box.
