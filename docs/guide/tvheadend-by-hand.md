---
title: TVHeadend by hand
description: >-
  Set up TVHeadend yourself for a satellite tuner, or check that a TVHeadend
  you already run has what Freetvarr needs.
---

# TVHeadend by hand

[TVHeadend](https://tvheadend.org/) is the free software that drives your tuner and does the recording. If Freetvarr installed it for you and you have an aerial or cable tuner, [setup](/guide/getting-started#_2-run-setup) does all of this and you don't need this page. You don't need it for a Fetch Mighty with [Freetvbox](/guide/freetvbox) either.

Use it if:

- **You have a satellite tuner.** Let setup do step 2, follow steps 3 to 7 here, then go back to setup.
- **You already run TVHeadend yourself.** Go to [step 7](#_7-set-the-recording-path) and [step 8](#_8-make-a-user-for-freetvarr), and check the other steps against what you have.

I'm in Sydney with an [HDHomeRun](https://www.silicondust.com/hdhomerun/), so that's what the examples show. Use your own tuner, transmitter and guide. If a setting isn't where a step says it is, TVHeadend may be hiding it: switch the view level to **Advanced** or **Expert**.

## 1. Run the container

If you used Freetvarr's [install](/guide/getting-started#_1-install), TVHeadend is already running at `http://<address>:9981`, where `<address>` is the IP address of the computer it runs on.

If you run your own, make sure it has:

- **An address that Freetvarr can reach.** That's port `9981` on the computer that runs TVHeadend.
- **Host networking**, if TVHeadend runs in [Docker](https://docs.docker.com/) and you have a network tuner or a SAT>IP one (a satellite tuner that sends its signal over your network). Set `network_mode: host` on the `tvheadend` service, or it won't find the tuner. For a USB stick or a PCIe card, pass the `/dev/dvb` devices into the container instead.
- **A shared recordings folder.** Freetvarr has to be able to open the folder that TVHeadend records into. [An existing TVHeadend](/guide/getting-started#an-existing-tvheadend) shows how to mount it.
- **The same owner.** Give both containers the same `PUID` and `PGID`, or one can't manage the other's files.

## 2. Secure TVHeadend

A new TVHeadend lets anyone on your network change anything, with no login. Freetvarr's setup can close that for you: in the **TVHeadend** step, choose an admin password and press **Secure and connect**. That makes two logins, one for you and one called `freetvarr` that Freetvarr uses.

Write your admin password down, because Freetvarr doesn't keep it. Both logins work only from the networks listed under allowed networks. Setup fills in your home network, and you can add any others you sign in from.

If either new login doesn't work, setup removes them and leaves TVHeadend open, so you won't be locked out. To undo it later, press **Restore open access** in Settings → SYSTEM → TVHeadend.

If your TVHeadend already has users, skip this and make one for Freetvarr in [step 8](#_8-make-a-user-for-freetvarr).

### Securing by hand

TVHeadend has its own wizard, which you can use if you'd rather not use Freetvarr's setup.

1. In TVHeadend, open **Configuration → General → Base** and press **Start wizard**.
2. Choose your languages.
3. Set the allowed network to your home network, such as `192.168.1.0/24`.
4. Set an admin username and password. Leave the user login empty.
5. Skip the tuner, scan and channel pages. Steps 3 to 5 cover them.
6. Press **Finish**. This removes the open access.

Finish or cancel the wizard once you've started it, or it opens again every time you load TVHeadend.

> [!WARNING]<br>
> TVHeadend's password field has no confirm box, and a typo or a password manager's autofill leaves you locked out with `403 Forbidden`. To get back in, add `RUN_OPTS=--noacl` to the `environment:` of the `tvheadend` service in `docker-compose.yml`, then restart TVHeadend:
>
> ```sh
> docker compose up -d tvheadend
> ```
>
> That option switches off all access checks. Set a new password in **Configuration → Users → Passwords**, then remove `--noacl` and run the same command again.

## 3. Add the tuner

In TVHeadend, open **Configuration → DVB Inputs → TV adapters**. A box with four tuners shows up as four entries. If there's nothing there, go back to [step 1](#_1-run-the-container) and check the networking, or the `/dev/dvb` devices for a USB or PCIe tuner.

Then make a network, which tells TVHeadend what kind of signal to look for:

1. Open **Configuration → DVB Inputs → Networks** and press **Add**.
2. Choose the type that matches your broadcasts: **DVB-T** in Australia, New Zealand, the UK and Europe, **ATSC-T** in North America, **DVB-C** for cable, or **DVB-S** for satellite.
3. Give it a name, such as `Free-to-air`.
4. Under **Pre-defined muxes**, choose your transmitter (see [step 4](#_4-scan-the-muxes)).
5. Press **Save**.
6. Go back to **TV adapters** and select a tuner. Tick **Enabled**, set **Networks** to the network you made, and press **Save**. Do this for each tuner.

A satellite tuner also needs the details of your dish, on the same **TV adapters** screen. [TVHeadend's own docs](https://docs.tvheadend.org/) cover that part, and I haven't tried it.

## 4. Scan the muxes

A mux is one broadcast frequency, and it carries several channels. TVHeadend comes with [lists of them](https://github.com/tvheadend/dtv-scan-tables), named by country code and place, such as `au-Newcastle`.

Pick the transmitter your aerial points at, which isn't always the nearest city. Avoid `au-ALL`, which scans every frequency in Australia and takes ages.

> [!NOTE]<br>
> The names in the list can be missing their last letter, so `au-Sydney` shows as `au-Sydne`. That's a fault in the TVHeadend image, but the entry still works. If you search for the full name you'll only find the longer ones, such as `au-Sydney_Kings_Cros`, which is a different transmitter.

The scan starts when you save the network. Watch it in **Configuration → DVB Inputs → Muxes**, where each one ends up as `OK` or `FAIL`. A few failures are normal, because lists go out of date and your aerial can't reach everything. Delete the failed ones so TVHeadend stops trying them.

## 5. Map services to channels

A service is a stream that the scan found. Mapping turns it into a channel you can watch.

1. Open **Configuration → DVB Inputs → Services** and press **Map all**.
2. Tick **Check availability** and **Merge same name**.
3. Leave **Include encrypted** off.
4. Start the mapping.

Your channels appear in **Configuration → Channel/EPG → Channels**. You can fix the numbers there, and delete any radio or data channels you don't want.

## 6. Load the XMLTV guide

The guide that comes with the TV signal is thin in some countries. In Australia it covers about a day and often leaves out episode numbers, and Freetvarr needs those for [series recording](/guide/series) and file names. An [XMLTV](https://wiki.xmltv.org/) guide (a TV guide file that TVHeadend downloads) is better.

In Australia and New Zealand, the **Guide** step of Freetvarr's setup can do this for you, and it takes the address of any other XMLTV guide too. To do it by hand:

1. Find the address of your guide. In Australia, [Matt Huisman](https://i.mjh.nz/au/) publishes a free one for each capital city at `https://i.mjh.nz/au/<City>/epg.xml`, such as `https://i.mjh.nz/au/Sydney/epg.xml`.
2. In TVHeadend, open **Configuration → Channel/EPG → EPG Grabber Modules**.
3. Select **Internal: XMLTV: XMLTV URL grabber** and tick **Enabled**.
4. Put the address in **Extra arguments** and press **Save**.
5. Open the **EPG Grabber** tab and set **Cron multi-line** to when it should download. `0 4 * * *` means 4am every day.
6. Turn on the two settings in [Saving the guide](#saving-the-guide).
7. Press **Save**, then **Re-run internal EPG grabbers** to download the guide now.
8. [Link the guide to your channels](#linking-the-guide-to-your-channels).

If the free guide ever stops, [IceTV](https://www.icetv.com.au/xmltv-subscription/) sells one for Australia for $3.99 a month.

### Saving the guide

TVHeadend keeps the guide in memory. If it restarts without a saved copy, you lose the guide and any recordings your series had scheduled, until the guide loads again. In **Configuration → Channel/EPG → EPG Grabber**, set:

- **Periodic save** to `1` hour.
- **Save after import** on.

### Linking the guide to your channels

The guide and the broadcast often call a channel by different names, such as `Seven` and `7 Sydney`, and TVHeadend only links the ones that match. You'll have to link the rest.

1. Open **Configuration → Channel/EPG → EPG Grabber Channels**. Each row is a channel in the guide.
2. In the **Channels** column, choose your channel for that row.
3. When you've done them all, press **Re-run internal EPG grabbers** again.

Then look at the **Electronic Program Guide** tab. A channel with nothing in it isn't linked, or the guide doesn't cover it.

### Outside Australia

| Where                 | Guide to use                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New Zealand           | `https://i.mjh.nz/nz/epg.xml`, free, with the steps above                                                                                               |
| UK                    | The Freeview guide in the TV signal, free and 7 days ahead. It's already on: **Over-the-air: EIT: DVB Grabber**                                         |
| Europe                | The guide in the TV signal, or an XMLTV guide for your country with the steps above                                                                     |
| United States, Canada | [Schedules Direct](https://www.schedulesdirect.org/), about US$35 a year. Use **Internal: XMLTV: Schedules Direct JSON API** in **EPG Grabber Modules** |

### +1 channels

The Australian guide has no listings for +1 channels, so Freetvarr can copy the main channel's listings and move them an hour later. The **Guide** step of Freetvarr's setup does this for you, and points TVHeadend at `http://<freetvarr-address>:3733/guide/xmltv.xml`. Don't enter that address by hand. Until setup has run, Freetvarr doesn't know which guide to copy, so TVHeadend gets nothing from it.

Freetvarr has to be running when TVHeadend downloads the guide from that address. If it isn't, TVHeadend keeps what it has until the next download.

### Merged guide

In Australia, Freetvarr can also combine Freeview's listings with the free guide above, which covers more channels. Turn it on in Settings → WATCHING → Guide, and Freetvarr changes TVHeadend for you ([where the listings come from](/guide/tv-guide#where-the-listings-come-from)). It uses the same address as +1 channels.

### Guide priority

If you have both an XMLTV guide and the guide in the TV signal, the one with the higher priority in **EPG Grabber Modules** wins. XMLTV starts at `3` and the TV signal (**EIT**) at `1`. Keep it that way, because some channels broadcast times that are an hour out around daylight saving. If you see that, [Recordings an hour out after a clock change](/guide/troubleshooting#recordings-an-hour-out-after-a-clock-change) has the fix.

## 7. Set the recording path

1. Open **Configuration → Recording → Digital Video Recorder Profiles**.
2. Select the default profile, which is listed as `(Default profile)`. Freetvarr always records with this one.
3. Check **Recording system path**. It's the folder as TVHeadend sees it: `/recordings` in Freetvarr's install.
4. Set **Re-record if errors** to `0`. Otherwise a few seconds of bad reception makes TVHeadend record the same episode again.
5. Press **Save**.

In the **Folders** step of Freetvarr's setup, **Recordings folder, as TVHeadend sees it** must be the same path. [The two recordings paths](/guide/configuration#the-two-recordings-paths) explains why there are two.

You can leave the file names and padding alone. Freetvarr renames each file as it adds it to your library, and starts recordings 2 minutes early and ends them 10 minutes late unless you [choose otherwise](/guide/tv-guide#recording-a-programme).

## 8. Make a user for Freetvarr

If you pressed **Secure and connect** in setup, this is already done.

TVHeadend keeps a user in two places, the rights in one and the password in the other, so you need to make both:

1. Open **Configuration → Users → Access Entries** and press **Add**.
2. Tick **Enabled** and set **Username** to `freetvarr`.
3. Set **Allowed networks** to include the computer that runs Freetvarr, such as `192.168.1.0/24` for a home network of `192.168.1.x` addresses.
4. Under **Change parameters**, keep **Rights** ticked, or the user gets none.
5. Tick the rights in the table below, then press **Save**.
6. Open **Configuration → Users → Passwords** and press **Add**.
7. Tick **Enabled**, enter the same username, choose a password, and press **Save**.
8. Enter that username and password in the **TVHeadend** step of Freetvarr's setup.

| Right              | What to tick                      | What it's for                                                      |
| ------------------ | --------------------------------- | ------------------------------------------------------------------ |
| **Admin**          | On                                | Tuner status, channel logos from the guide, and the recording path |
| **Video recorder** | `Basic`, `View all`, `Manage all` | Recording, and removing recordings after import                    |
| **Streaming**      | `Basic`, `Advanced`, `HTSP`       | [Live TV](/guide/live-tv)                                          |
| **Web interface**  | Optional                          | Signing in to TVHeadend's own pages as this user                   |

**Admin** isn't optional. Without it, the connection test still passes, but it doesn't mention any tuners, and some channels have no logo.

TVHeadend reads its access entries from top to bottom. If there's an open one above yours, with the username `*`, it can still let anyone in, so delete it once your own admin login works. [Health](/guide/doctor#tvh-open) warns you while there's an open admin entry.

If Freetvarr can't sign in, [TVHeadend 401 or 403](/guide/troubleshooting#tvheadend-401-or-403) has a quick test and the usual causes.
