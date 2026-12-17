---
title: Leaving Fetch TV
description: >-
  A step-by-step guide for Fetch TV Gen 3 owners after the Gen 3 Extended
  Service Levy: keep a Fetch Mighty with Freetvbox, or save your recordings,
  buy a tuner, and cancel.
image: /social/leaving-fetch.png
imageAlt: 'A step-by-step guide: Leaving Fetch TV? Keep recording free-to-air TV and watching it on your TV.'
---

# Leaving Fetch TV

<Illustration name="leaving-fetch" />

[Fetch TV](https://www.fetchtv.com.au/) is an Australian set-top box service. If you have a Fetch Mini Gen 3 or Mighty Gen 3, Fetch asked you to opt in to a one-off levy by `30 November 2026` to keep it working until at least `June 2028`. Fetch suspends a box whose owner did not act. Fetch also removes some apps from these boxes, whether you pay or not. A Mighty owner can keep the box and replace its software with [Freetvbox](https://furey.github.io/freetvbox/). The other paths below replace the box with hardware you own. Free-to-air TV is free to receive, so once you've installed Freetvbox or bought the hardware, there's no monthly fee.

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="oBGxlVlb2Lk" title="Leaving Fetch TV? Record free-to-air TV with Freetvarr" duration="3:03" />

## Keep your Fetch box: install Freetvbox

For most people with a Fetch Mighty, [Freetvbox](https://furey.github.io/freetvbox/) is the best option. Freetvbox is free software that replaces the Fetch software on the box. The box becomes a free-to-air TV box and recorder that needs no Fetch subscription. It suits Mighty owners who want to keep the box: there is no new hardware to buy, and Freetvbox costs nothing.

On the box, Freetvbox gives you:

- Live TV and a TV guide, on the TV with the Fetch remote.
- Series recording on all four tuners, to the box's own hard drive.
- A web app on your phone, with a remote, the guide, and your recordings.
- Voice search with the Fetch voice remote.
- Games, an API, and shell access.

You install Freetvbox yourself, with these steps:

1. Plug a network cable from your router into the box.
2. Put the box in Service Mode (a factory test mode that you start with a key sequence on the remote; see [Service Mode](https://furey.github.io/freetvbox/service-mode)).
3. Run one command on a computer on the same network ([Install](https://furey.github.io/freetvbox/install) in the Freetvbox docs).

The installer offers to bring across your Fetch recordings, series recordings, favourite channels, and settings. To go back to the Fetch software, [uninstall](https://furey.github.io/freetvbox/uninstall) Freetvbox.

Freetvbox works only on the Fetch Mighty with model number `M616T`. It plays free-to-air TV only; streaming apps run on your smart TV or a streaming stick ([Streaming apps](#streaming-apps)). With a Mini or another Fetch model, or for more control over the hardware and the software, take [Path 1](#path-1-watch-only) or [Path 2](#path-2-watch-and-record) below.

## What you'll need

For Path 1 and Path 2, which replace the Fetch box, you need:

1. **A tuner**: a small box that takes your aerial lead and sends live TV over your home network. An [HDHomeRun](https://www.silicondust.com/hdhomerun/), made by [SiliconDust](https://www.silicondust.com/), is a good one. The HDHomeRun Flex Quatro has four tuners inside, so it receives four channels at once.

   <div class="product-shot">
     <img src="https://shop.silicondust.com/shop/wp-content/uploads/2020/11/UK-Quatro-for-shopsite.jpg" alt="A black HDHomeRun Flex Quatro network tuner, a small square box" width="400" height="400" loading="lazy" referrerpolicy="no-referrer">
     <p>The HDHomeRun Flex Quatro. The aerial lead and a network cable plug into the back.<br><em>Image: <a href="https://shop.silicondust.com/shop/product/hdfx-4dt/">SiliconDust</a>, shown from silicondust.com.</em></p>
   </div>

2. **Somewhere to store recordings**: a hard drive. A NAS (a small storage box with hard drives that stays on) suits this well, because it can also run the recording software.

   <div class="product-shot">
     <img src="../img/hardware/synology-ds223j.webp" alt="A small white Synology NAS with two drive bays, about the size of a shoebox, on a wooden table" width="1000" height="668" loading="lazy">
     <p>A two-bay NAS ([Synology](https://www.synology.com/en-global) DS223j). It holds two hard drives and stays on all the time.<br><em>Photo: <a href="https://commons.wikimedia.org/wiki/File:Synology_Disk_Station_DS223J_-_NAS-Server.jpg">DYVER</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, via Wikimedia Commons;&nbsp;resized.</em></p>
   </div>

3. **Recording software** on a computer that stays on, such as the NAS. It reads the TV guide and records the programmes you choose. Free options include [TVHeadend](https://tvheadend.org/) and [Jellyfin](https://jellyfin.org/). Paid options include [Plex](https://www.plex.tv/)'s own recording feature (it needs a [Plex Pass](https://www.plex.tv/plex-pass/) subscription), [Channels DVR](https://getchannels.com/dvr-server/), and SiliconDust's own recording service. Plex and Jellyfin are also media players: apps that show your recordings and other videos on your TV.

To watch live TV only, the tuner and a free player app are enough; the drive and the software are for recording.

[Freetvarr](/guide/) is one more optional piece. Freetvarr's author built it for a home setup and shares it in case it makes things easier. Freetvarr's install includes TVHeadend, and Freetvarr's [setup](/guide/getting-started#_2-run-setup) sets up TVHeadend for you: logins, channels, and the TV guide. Freetvarr can install Plex too. If you already run TVHeadend or Plex, Freetvarr uses yours. You can use any of the other software instead.

> [!TIP]<br>
> If you already pay for a Plex Pass, Plex's own recorder may be all you need: buy the tuner, set up Plex DVR, and skip Freetvarr. [Plex DVR instead](/guide/plex-dvr) compares the two, including the Plex Pass price if you don't have one.

## What the Fetch box did

On a Mighty, [Freetvbox](#keep-your-fetch-box-install-freetvbox) does the live TV, recording, and guide jobs on the same box. [Path 1](#path-1-watch-only) and [Path 2](#path-2-watch-and-record) in the table are the routes that replace the box: Path 1 is for watching live TV only, and Path 2 also records. [Tuner paths](#tuner-paths) compares them.

| Job                 | Fetch box                          | Replacement                                                                                                                       |
| ------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Live free-to-air TV | Fetch's guide and remote           | A network tuner and its free app ([Path 1](#path-1-watch-only)), or Freetvarr in any browser ([Path 2](#path-2-watch-and-record)) |
| Recording           | Mighty only, to its own hard drive | TVHeadend, free recording software, on an always-on computer ([Path 2](#path-2-watch-and-record))                                 |
| 7-day guide         | Fetch's cloud                      | A free online guide for your city, loaded into TVHeadend ([Path 2](#path-2-watch-and-record))                                     |
| Streaming apps      | Netflix, Stan, Disney+, and others | The apps on your smart TV, or a streaming stick ([FAQ](#streaming-apps))                                                          |

Fetch's paid channel packs and streamed international channels have no free replacement. See [Channel packs](#channel-packs).

<a id="the-deadline"></a>

## The levy

The facts below come from Fetch's [levy FAQ](https://main.fetchtv.com.au/gen-3-extended-service-levy), as of `5 November 2026`. I checked the deadline, suspension, and payment details again on `2 December 2026`, and the suspension details on `5 December 2026` against Fetch's [Account Suspended page](https://main.fetchtv.com.au/fetch-extended-service-levy-account-suspended):

- **Who pays**: households with a Mini Gen 3 (`H626T`) or Mighty Gen 3 (`M616T`) on a retail account and no active Fetch subscription (Fetch Access, Multiroom, Movie Box, or a channel pack; these are Fetch's monthly subscriptions). Apps billed through Fetch, such as Netflix, do not count. The cheapest subscription that avoids the levy is Movie Box at `$3.99` a month. Fetch checks each account from `1 December 2026`: if you upgraded, started an eligible subscription, or cancelled by `30 November 2026`, Fetch does not charge the levy. If you get Fetch through an internet provider such as Optus or Aussie Broadband, you do not pay the levy.
- **More than one box**: a second box needs Multiroom at `$4.49` a month, so most homes with two or more boxes do not pay the levy. They already pay Fetch `$53.88` a year.
- **How much**: `$29.99` once per household, however many Gen 3 boxes you have.
- **How to pay**: the deadline to submit Fetch's [opt-in form](https://main.fetchtv.com.au/extended-service-levy-opt-in) was `30 November 2026`. The form still works after a suspension; see **If you did nothing** below. If you opted in, Fetch charges the payment details it holds from `1 December 2026`, with at least 7 days' notice. If Fetch has no payment details, it emails a payment link from `1 December 2026`; pay by the due date in that email.
- **Concessions and hardship**: pensioners, eligible concession card holders, and households in financial difficulty can ask Fetch Customer Support to review their circumstances. Members of Fetch user groups report that Fetch asks for evidence (e.g. a letter from a financial counsellor, a bank statement, or a statutory declaration), and that some had to raise a concession card more than once.
- **Credit if you upgrade**: if you buy a new Fetch box or start an eligible subscription within 30 days of the levy charge, Fetch credits the full levy to your account. There is no credit after 30 days, or while the account is suspended.
- **What it buys**: service until at least `30 June 2028`. Fetch makes no promise after that. Members report that some Fetch support replies give "at least 31 October 2027" instead, so check the date in your own Fetch email or account.
- **Free trials**: levy payers can claim one month of the Ultimate Pack and Movie Box at `$0`. Each trial continues at the full monthly price unless you cancel it before the month ends.
- **If you did nothing**: Fetch suspends the box from `1 December 2026`. A box is also suspended when you opted in but the levy payment failed; Fetch emails how to update your card or pay through a link. If you still take no action, Fetch deactivates the box permanently; Fetch gives no date for this. A deactivated box no longer lists its recordings in the Fetch software ([Switching over](#switching-over) has what the author found on a cancelled Mighty).
- **Restoring a suspended box**: Fetch's [Account Suspended page](https://main.fetchtv.com.au/fetch-extended-service-levy-account-suspended) gives two ways back, and the FAQ says recordings come back with the account:
  - Opt in to the levy with the same [opt-in form](https://main.fetchtv.com.au/extended-service-levy-opt-in). Fetch emails a secure payment link for the `$29.99`, and service comes back on its own once you pay.
  - Or take a new Fetch box (with a loyalty discount) or an eligible subscription from `$3.99` a month. Fetch says this way can take some time.
- **If you cancel**: Fetch says a cancelled box "cannot be reactivated in the future by you or anyone else". The box still turns on, but it restarts at Fetch's setup screen and asks for an activation code, which needs an active Fetch account, so it shows no TV and lists no recordings.
- **Used boxes**: Fetch says Gen 3 boxes "should not be re-sold", because Fetch does not reactivate a cancelled box. Members report that a Gen 3 box bought secondhand was deactivated and factory reset remotely when its original account was unknown. Do not buy or sell a used Gen 3 box.
- **Apps**: Fetch removes some apps from Gen 3 boxes whether you pay the levy or not. [CyberShack reports](https://cybershack.com.au/consumer-advice/fetch-tv-gen-3/) that the Mini loses Netflix, Paramount+, SBS On Demand, and Hayu, and the Mighty loses Paramount+.

Fetch changed these terms in October 2026, then moved the opt-in deadline from `31 October 2026` to `30 November 2026`. Its September emails said Fetch would charge the card automatically on `1 November 2026` and cover the box until 2027. If your email says that, the FAQ is newer.

If neither way works, contact Fetch through its [contact page](https://www.fetchtv.com.au/contact-us) (an email form or Live Chat), and keep a copy of what you send. Use the same page if you cannot sign in to your Fetch account or reset its password; members reported both problems in late October 2026.

Fetch's own offer is a new Fetch box, which needs a Fetch Access subscription at `$4.99` a month.

<div class="product-shot">
  <img src="https://main.fetchtv.com.au/hs-fs/hubfs/mighty-4k.webp" alt="A black Fetch Mighty set-top box with its remote control" width="652" height="262" loading="lazy" referrerpolicy="no-referrer">
  <p>The new Fetch Mighty and its remote.<br><em>Image: <a href="https://www.fetchtv.com.au/">Fetch TV</a>, shown from fetchtv.com.au.</em></p>
</div>

> [!WARNING]<br>
> Save your recordings before you cancel. If Fetch has suspended the box and it lists no recordings, recover the account first, then save them before Fetch deactivates the box. Once you cancel, the Fetch software no longer lists them, although they stay on the drive. On a Mighty, [Freetvbox](#keep-your-fetch-box-install-freetvbox) can still bring free-to-air recordings across after you cancel; on other boxes, the author knows of no way to reach them. [Saving your Fetch recordings](#saving-your-fetch-recordings) takes an afternoon; do it before you cancel.

<a id="two-paths"></a>

## Tuner paths

These paths suit people who don't have a Mighty, or who want more control over the hardware and the software. Both paths start with the same network tuner: a small box that takes your aerial lead and sends live TV over your home network. Pick the path that fits you. You can start with [Path 1](#path-1-watch-only) and add [Path 2](#path-2-watch-and-record) later with the same tuner.

Path 1 needs no technical skill. Path 2 means installing and setting up software on a computer; if you have never done that, ask a friend who has.

|                  | Path 1: Watch only                  | Path 2: Watch and record                                                                                                |
| ---------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Cost             | about `A$280–400` once              | about `A$600–1,400` once, or the tuner alone if you already own an always-on computer                                   |
| What you get     | Live TV on TVs, tablets, and phones | Everything in [Path 1](#path-1-watch-only), plus a 7-day guide, recordings to watch on your TV, and optional ad removal |
| Your time        | about `30 minutes`                  | `1–2` evenings                                                                                                          |
| Needs a computer | No                                  | Yes, one that stays on: a NAS (a home storage box) or a mini PC (a small desktop computer)                              |

On cost alone, paying the levy or buying a new Fetch box can come out cheaper. [Staying with Fetch](#staying-with-fetch) has the numbers.

Some households leaving Fetch report two other routes: a smart TV that records free-to-air to a USB drive (check the TV's manual for USB recording), or no recording at all, with the channels' free catch-up apps instead.

### Path 1: Watch only

Buy a network tuner, plug in the aerial lead and a network cable from your router, and install an app that plays live TV from the tuner on your TV, tablet, or phone (e.g. the HDHomeRun app, [Kodi](https://kodi.tv/), or [VLC](https://www.videolan.org/vlc/)). The HDHomeRun app is an easy place to start: it finds the tuner on its own and shows every free-to-air channel with a short TV guide. SiliconDust, the company that makes HDHomeRun tuners, [lists the app](https://www.silicondust.com/hdhomerun/) for iPhone and iPad, Android, Apple TV, Google TV and Android TV, Fire TV, Roku, Xbox, Windows, macOS, and Linux. The app is free, and it can pause and rewind live TV with no subscription.

Add [Path 2](#path-2-watch-and-record) later and the TV apps also get its 7-day guide: Freetvarr shows the addresses to copy into Jellyfin or Kodi ([TV apps](/guide/tv-apps)). Members report that with a guide from another source, Jellyfin showed no programmes until they matched each guide channel to a tuner channel by hand in Jellyfin's TV guide settings.

SiliconDust also sells a recording service, its [DVR service](https://info.hdhomerun.com/info/dvr), that works in Australia. Series recording and the longer TV guide cost `US$35` a year, and the service needs a storage device to record to. [Path 2](#path-2-watch-and-record) records with no subscription.

### Path 2: Watch and record

This is the author's setup. Freetvarr runs on an always-on computer at home. Its install includes TVHeadend, the free recording software that drives your tuner and records. Freetvarr sets TVHeadend up and controls it for you, and gives you:

- A 7-day [TV guide](/guide/tv-guide), where you record one programme or a whole series.
- [Recordings](/guide/recordings) filed into your media library (the folders of video files that Plex, Jellyfin, or Kodi reads), so you watch them on your TV in Plex, Jellyfin, or Kodi, with pause, rewind, and skip.
- Optional [ad removal](/guide/ad-removal) from recordings.
- [Live TV](/guide/live-tv) in the browser on any phone, tablet, or computer in the house, with no app to install. On the TV itself, an app such as Jellyfin or Kodi plays live TV with the 7-day guide: Freetvarr shows the addresses to copy into the app ([TV apps](/guide/tv-apps)).

The clip below shows Freetvarr in use.

<!-- markdownlint-disable-next-line MD033 -->
<BrowserFrame />

Recording works like the record button on the Fetch remote. In Freetvarr's [TV guide](/guide/tv-guide), press a programme to open it, then press **Record** for one episode. Pick **Every episode** and press **Record series** for every episode.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/guide">
  <img src="../img/screenshot-programme.png" alt="A programme sheet in the TV guide, with its image, description, More info, a Recording card with This episode and Every episode, Start early, Finish late, and Advanced, the Record button, and the Hide this show item" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

On a phone, open Freetvarr in the browser, open Live TV, and tap a channel. The browser plays the channel, with no app to install.

<!-- markdownlint-disable MD033 -->
<div class="phone-frames">
  <BrowserFrame phone label="freetvarr.lan/#/live">
    <img src="../img/screenshot-mobile-live.png" alt="The Live TV page on a phone, listing channels with the programme on now" width="780" height="1688" loading="lazy">
  </BrowserFrame>
  <BrowserFrame phone label="freetvarr.lan/#/live">
    <img src="../img/screenshot-mobile-player.png" alt="The live TV player on a phone, playing a channel" width="780" height="1688" loading="lazy">
  </BrowserFrame>
</div>
<!-- markdownlint-enable MD033 -->

Live TV on a phone: the channel list, then the player.

The always-on computer can be a NAS (a small storage box with hard drives) or a mini PC. Setup uses [Docker](https://docs.docker.com/) (free software that runs apps such as TVHeadend) and a few commands typed in a terminal (a window where you type commands). The guides linked in [Setting up](#setting-up) show each step.

To use other recording software from [What you'll need](#what-you-ll-need), buy the same tuner, drive, and computer, and follow that software's own setup guide. With a Plex Pass, Plex's own recorder is often the simplest choice; see [Plex DVR instead](/guide/plex-dvr).

Channels DVR is paid recording software with its own apps for Apple TV, Fire TV, Google TV, and phones. It costs `US$8` a month or `US$80` a year after a free month, and its apps stop working if you stop paying; your recordings stay on your drive. It has no Australian guide of its own, so you load a free one (e.g. the TV guide Freetvarr uses). It has no app for Roku or most smart TVs.

## Use your Fetch box as Freetvarr's tuner

Freetvbox and Path 2 also work together. Freetvarr can use a Mighty that runs Freetvbox as its TVHeadend and its tuner, in place of a network tuner. You then keep the box on the TV, and get Freetvarr's TV guide, series rules, and browser player on top. To file the box's recordings into your media library, Freetvarr needs a copy of them on the always-on computer. [Freetvbox](/guide/freetvbox) in this guide has the steps, and [Use with Freetvarr](https://furey.github.io/freetvbox/freetvarr) in the Freetvbox docs covers the box side.

## Shopping list

Some links below are affiliate links: as an Amazon Associate I earn from qualifying purchases, at no extra cost to you.

Prices are in Australian dollars, as of October 2026, and change often. Check the model number before you buy.

### Path 1 shopping

| Item                                              | Why                                                                                                                                  | Price                                                                                | Where to buy                                                                                                                                                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HDHomeRun Flex Quatro (`HDFX-4DT`)                | The tuner. It has four tuners inside, so it receives four channels at once                                                           | `US$199.99` direct (about `A$280–330` with GST), `A$370–400` from Australian sellers | [SiliconDust](https://shop.silicondust.com/shop/product/hdfx-4dt/), [Standard Computers](https://www.standard.com.au/silicondust-hd-homerun-quatro-flex-tv-tuner-hdfx-4dt-au-aussie-version/product-detail) |
| HDHomeRun Flex Quatro, refurbished (`HDFX-4DT-R`) | The same tuner, cheaper, with a `90 day` warranty; not always in stock                                                               | `US$174.99` direct                                                                   | [SiliconDust](https://shop.silicondust.com/shop/product/dvb-t-t2-c-hdhomerun-flex-quatro-hdfx-4dt-r/)                                                                                                       |
| F-to-PAL adapter                                  | Australian aerial leads have a PAL plug; the tuner has an F socket. Ask for one in the order notes; buy one only if it does not come | `A$4–6`                                                                              | [Jaycar `PA3672`](https://www.jaycar.com.au/f-59-plug-to-pal-tv-socket/p/PA3672)                                                                                                                            |
| 5-port network switch                             | Only if your router has no free network (ethernet) port                                                                              | `A$23–29`                                                                            | [Amazon AU `TL-SG105`](https://www.amazon.com.au/dp/B00A128S24?tag=freetvarr-22), [Umart](https://www.umart.com.au/product/tp-link-5-port-steel-gigabit-switch-tl-sg105-25339)                              |

<div class="product-shot">
  <img src="../img/hardware/pal-and-f-plugs.webp" alt="Two aerial leads side by side: a PAL plug with a plain metal barrel on the left, and a smaller threaded F plug with a bare centre wire on the right" width="1000" height="644" loading="lazy">
  <p>Left: the PAL plug on an Australian aerial lead. Right: an F plug, the type the tuner takes. The F-to-PAL adapter joins the two.<br><em>Photo: <a href="https://commons.wikimedia.org/wiki/File:TV_antenna_connectors.jpg">Sajad-HasanAhmadi</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, via Wikimedia Commons;&nbsp;resized.</em></p>
</div>

Buy only a `DT` model. Anything with `US` in the model number, any Flex Duo, and anything branded 4K is built for American TV and cannot receive Australian channels. Most HDHomeRun listings on Amazon AU and eBay AU are these American models. When you order from SiliconDust, write in the order notes that you need the AU/NZ power adapter and an F-to-PAL aerial adapter. SiliconDust has power adapters for the US, UK, EU, and AU/NZ. The author asked for both in the order notes, and both came in the box. Shipping from the US takes about a week, so order early.

### Path 2 shopping

Everything in [Path 1](#path-1-shopping), plus an always-on computer and somewhere to store recordings:

| Item                                     | Why                                                                                                                                                          | Price                  | Where to buy                                                                                                                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Synology DS225+ NAS                      | Runs TVHeadend, Freetvarr, and Plex, and holds the recordings. Its Intel graphics chip converts live TV for the browser and leaves the processor almost idle | `A$549–620`, no drives | [Amazon AU](https://www.amazon.com.au/dp/B0FC2888KF?tag=freetvarr-22), [Umart](https://www.umart.com.au/brand/synology-271)                                                |
| NAS hard drive, 4TB                      | Room for about `650–1,300` hours of HD                                                                                                                       | `A$330–360`            | [Scorptec, Seagate IronWolf](https://www.scorptec.com.au/brand/seagate)                                                                                                    |
| NAS hard drive, 8TB                      | Twice that                                                                                                                                                   | `A$590–640`            | [Scorptec, Seagate IronWolf](https://www.scorptec.com.au/brand/seagate)                                                                                                    |
| Or: a mini PC with an Intel N150 or N100 | Cheaper than a NAS. Runs Linux and Docker; its Intel graphics chip converts live TV for the browser                                                          | about `A$290–370`      | [Amazon AU, Beelink EQ14](https://www.amazon.com.au/dp/B0G1M7C1V9?tag=freetvarr-22), [Amazon AU, GMKtec G3 Plus](https://www.amazon.com.au/dp/B0FKYPD8JR?tag=freetvarr-22) |
| Or, with a mini PC: a USB tuner          | Cheaper than a network tuner, but it works only plugged into the Linux computer that runs TVHeadend, not a NAS                                               | `A$100–190`            | [PB Tech, Hauppauge WinTV-dualHD](https://www.pbtech.com/au/product/TVNHGR1590/Hauppauge-WinTV-dualHD-Dual-Tuner-DVB-TT2C-Digital)                                         |

An hour of HD free-to-air takes about `3–6GB` on disk, and SD about half that. Plex is free for watching your own media library at home; see [Plex's plans](https://www.plex.tv/en-au/plans/) for what its paid tier adds.

> [!NOTE]<br>
> The author's own hardware: an HDHomeRun Flex Quatro bought direct from SiliconDust (`A$281.56` with GST, September 2026), a Synology DS220+ NAS that was already at home, and a TP-Link `TL-SG105` switch. The DS220+ is no longer sold; the DS225+ above is the current model with a similar Intel chip. The author also added a `16GB` memory module to the DS220+ (see [Memory upgrade](/guide/hardware-requirements#the-computer-memory-upgrade)); it is optional. Most always-on computers that run Docker will do; [The computer](/guide/hardware-requirements#the-computer) gives minimum and recommended specs.

## Saving your Fetch recordings

With [Freetvbox](#keep-your-fetch-box-install-freetvbox), your recordings stay on the box: its installer offers to bring them in. The steps below are for people who leave the box behind.

Save your recordings before you cancel. After that, the Fetch software no longer lists them; see [Switching over](#switching-over) for what the author tested on a cancelled Mighty. If Fetch has suspended the box and the steps below find no recordings, recover the account first ([The levy](#the-levy)).

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="cCP5A1czJes" title="Fetch My Recordings: Save your Fetch TV recordings from your Fetch TV box" duration="2:40" />

The simplest way is the [Fetch My Recordings](https://github.com/furey/fetch-my-recordings) desktop app. The [command line](#save-via-command-line) does the same job by hand, and also runs on a NAS or in Docker.

<a id="copy-with-the-app"></a>

### Save via desktop app

[Fetch My Recordings](https://github.com/furey/fetch-my-recordings) is a free desktop app that copies the recordings on a Fetch box to your computer over your home network. It needs no Fetch account, and it deletes nothing from the box. It is open source and not made by Fetch TV: Freetvarr's author built it on the [`fetchtv`](https://github.com/furey/fetchtv) tool. Allow `10 minutes` to set it up, then a few hours of copying, depending on how many recordings you have.

<!-- markdownlint-disable-next-line MD033 -->
<BrowserFrame src="/fetch-my-recordings-demo.mp4" poster="/fetch-my-recordings-demo-poster.jpg" ratio="1600 / 1268" label="Fetch My Recordings" single aria-label="Fetch My Recordings finds a Fetch box, lists its recordings, and saves the chosen ones to a folder with names for Plex, Jellyfin or Kodi turned on" />

Download the app on the computer you will copy to. It must be on the same home network as the Fetch box. The app needs macOS 13 or later, Windows 10 or later (64-bit), or 64-bit Linux. On an older Mac, use [Save via command line](#save-via-command-line).

<!-- markdownlint-disable-next-line MD033 -->
<DownloadApp />

The first time you open the app, your computer warns that it cannot check it. [First open](https://github.com/furey/fetch-my-recordings#first-open) in the Fetch My Recordings README shows what to press, with pictures.

1. Download the app for your computer from the download box above.
2. Install the app:
   - On a Mac, open the `.dmg` file, drag Fetch My Recordings into the Applications folder, then open it from Applications.
   - On Windows, open the `.exe` file. It installs the app and opens it.
   - On Linux, make the `.AppImage` file executable (in a terminal, `chmod +x` and the file name), then open it. On Ubuntu 22.04 or later, if the app does not open, run `sudo apt install libfuse2` (`libfuse2t64` on Ubuntu 24.04 or later). The [Fetch My Recordings README](https://github.com/furey/fetch-my-recordings#first-open-on-linux) covers the rest.
3. If your computer warns that it cannot check the app, allow it once. The app has no paid developer signature, so macOS and Windows warn the first time you open it. On a Mac, open System Settings → Privacy & Security and click **Open Anyway**. On Windows, click **More info**, then **Run anyway**.
4. Press **Start**. The app searches your home network for the Fetch box. When it first searches, your Mac can ask about devices on your local network; click **Allow**. If you clicked **Don't Allow**, open System Settings → Privacy & Security → Local Network, then turn on Fetch My Recordings. On Windows, if Windows Security asks, tick **Private networks** and click **Allow access**. Without that access, the app finds no box. With one box, it lists the box's recordings; with more than one, choose your box.
5. If the app finds no Fetch box, type the box's IP address (four numbers such as `192.168.1.50`) under **Or type its IP address**, and press **Connect**. The IP address is in your router's list of connected devices, or in the network details of the Fetch box's settings menu.
6. Choose the recordings to save (**Select all** chooses every one), and press **Next**.
7. Check the folder. The app saves to a `Fetch recordings` folder inside your Videos folder (Movies on a Mac). Press **Change** to choose another folder. The app shows how much space the recordings need and how much is free.
8. Turn on **Names for Plex, Jellyfin or Kodi** if the recordings will go into a media library (the folders of video files that Plex, Jellyfin, or Kodi reads). [Adding recordings to your media library](#adding-recordings-to-your-media-library) explains the names.
9. Press **Save**.

When the copy ends, the app shows tiles for **Saved**, **Already saved**, and **Not saved**, and **Stopped** if you pressed **Stop**. Press a tile (or its **Show list**) to see those recordings in a list.

If the copy stops part way, or some recordings show as not saved, press **Save again**. It is the main button while anything is unsaved. The app skips the recordings it already saved and carries on with the rest. With hundreds of recordings, expect to do this several times.

The files play in VLC (a free video player). For other ways to watch them, press **How to watch your recordings** in the **I have my files, but now what?** card on the finished screen. To make MP4 files for other players, see [Converting recordings to MP4](#converting-recordings-to-mp4).

<a id="copy-with-the-terminal"></a>

### Save via command line

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="vdl2ovk8eoo" title="Save your Fetch TV recordings before you cancel, with fetchtv" duration="2:49" />

The [`fetchtv`](https://github.com/furey/fetchtv) tool is the manual way: you type its commands in a terminal. The app runs the same tool, so the files get the same names. Use the terminal to run it on a NAS or in Docker (the [`fetchtv` README](https://github.com/furey/fetchtv#installation) covers both), or for options the app does not have, such as leaving out shows by name. These steps run it on a Windows PC or a Mac on the same network as the box. Allow `15 minutes` to set it up.

1. Install [Node.js](https://nodejs.org/en/download), the free software that runs the tool. Download the LTS (long-term support) installer from nodejs.org and run it.
2. Open a terminal (a window where you type commands): **Terminal** on a Mac, or **Command Prompt** on Windows (search the Start menu for `cmd`). If you use **PowerShell** instead and it says "running scripts is disabled on this system", Windows is blocking PowerShell scripts, which is its default setting. Use Command Prompt, or type `npx.cmd` wherever these steps say `npx`. Running PowerShell as administrator does not change this. (Some PCs already allow PowerShell scripts, e.g. with PowerShell 7, so `npx` works there unchanged.) If Windows says `npx` is not recognized, close the window and open a new one after installing Node.js.
3. Find the box. In the terminal, type this command and press Enter:

   ```sh
   npx fetchtv@latest
   ```

   If the terminal asks to install `fetchtv`, type `y` and press Enter. The tool searches your network and prints the IP address of the Fetch box it finds (four numbers such as `192.168.1.50`). With more than one box, find each box's address in your router's list of devices, then use `--ip=` with the address of the box you want.
4. If the tool finds no Fetch box, look up the box's IP address in your router's list of connected devices, or in the network details of the Fetch box's settings menu.
5. List your recordings. Put your box's IP address in place of the example, and run:

   ```sh
   npx fetchtv@latest shows --ip=192.168.1.50
   ```

6. Check that the computer has enough free disk space. Each hour of HD takes about `3–6GB`.
7. Copy every recording. Put your box's IP address in place of the example, and run:

   ```sh
   npx fetchtv@latest recordings --ip=192.168.1.50 --for-plex --save=./fetch-recordings
   ```

   The `--for-plex` option names each file the way Freetvarr, Plex, Jellyfin, and Kodi expect.

The recordings go into a `fetch-recordings` folder inside the folder the terminal opened in (usually your home folder), with a folder for each show and a `Season` folder inside it (e.g. `Gogglebox Australia/Season 20/Gogglebox Australia - S20E08.ts`; `.ts` is the video file type the box records). While a recording copies, the tool saves it as a `.part` file and renames it when the copy is complete, so a half-copied recording never looks finished. If the copy stops, run the same command again (the tool skips the files it already copied and resumes the one that was part-way). With hundreds of recordings, expect to run the command several times.

To copy one show only, add `--show=` and part of its name:

```sh
npx fetchtv@latest recordings --ip=192.168.1.50 --for-plex --show=MasterChef --save=./fetch-recordings
```

The [`fetchtv` README](https://github.com/furey/fetchtv#usage) lists every option.

The files play in VLC (a free video player). To make MP4 files for other players, see [Converting recordings to MP4](#converting-recordings-to-mp4).

<a id="adding-them-to-your-media-library"></a>

## Adding recordings to your media library

On [Path 2](#path-2-watch-and-record), your media library (e.g. Plex, Jellyfin, or Kodi) shows your Fetch recordings next to your new ones. This works the same for recordings saved with the desktop app and with the command line. With **Names for Plex, Jellyfin or Kodi** turned on in the app, or `--for-plex` on the command line, the files get the names a media library expects: a folder for each show, a `Season` folder inside it, and file names that end with the season and episode (e.g. `Gogglebox Australia/Season 20/Gogglebox Australia - S20E08.ts`). You do not rename anything.

Once the NAS and Freetvarr are set up (steps 5–7 of [Setting up](#setting-up)), open the NAS's shared folder from your computer (File Explorer on Windows, Finder on a Mac). Drag each folder out of the folder you saved to (`Fetch recordings` from the app, or `fetch-recordings` from the command line) into one of the folders inside Freetvarr's `media` folder. The install script creates it at `freetvarr/data/media`, with a `tv` and a `one-offs` folder inside:

| Fetch folder                                                                                      | Goes into                                                                         |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| A series, with `Season` folders and file names that end with a season and episode (e.g. `S20E08`) | `tv`                                                                              |
| A film (saved without a season folder)                                                            | `movies`, if you set a [movies folder](/guide/series#films); otherwise `one-offs` |
| Anything else, such as a news bulletin or a sports final                                          | `one-offs`                                                                        |

Your media library finds the new files on its next scan. To start a scan now, choose **Scan Library Files** from the library's menu in Plex. When Plex has them, Freetvarr's [Recordings](/guide/recordings#library) lists them beside your new recordings, on the same show page (Settings → RECORDING → Plex → [YOUR WHOLE LIBRARY](/guide/plex#your-whole-library) turns this off).

### Saving straight to the NAS

If the NAS is already running Freetvarr when you save your Fetch recordings, you can save them straight into the NAS and skip the drag. Save in separate rounds, one for each folder in the table above, because films and news do not belong in `tv`. The first round saves the series into `tv`, with the media library names. The later rounds save the films into `movies` (or `one-offs`) and everything else into `one-offs`, without the names.

The examples below use a NAS named `NAS`, with Freetvarr in a shared folder named `docker`. The `tv` folder is then `\\NAS\docker\freetvarr\data\media\tv` on Windows, and `/Volumes/docker/freetvarr/data/media/tv` on a Mac. Put your NAS's name and shared folder in place of the examples.

This is safe if the NAS already holds Freetvarr recordings: the app and `fetchtv` never overwrite a file they did not save. If a file already has the name a recording would get, the recording is saved as `<name> - copy 2.ts` instead. While a recording copies, it is saved as a `.part` file, which Plex and Freetvarr do not read. The app and `fetchtv` also write a `fetchtv.json` file at the top of the save folder, with a list of the files they saved. Leave it there, so that a later run knows which files are its own (Plex and Freetvarr ignore it).

#### From the desktop app

1. Connect your computer to the NAS's shared folder:
   - On Windows, open File Explorer, type `\\NAS\docker` in the address bar, and press Enter. Sign in with your NAS user name and password if Windows asks.
   - On a Mac, open Finder and choose Go → Connect to Server. Type `smb://NAS` (or `smb://NAS.local` if that does not connect), press **Connect**, sign in with your NAS user name and password, and choose the `docker` shared folder.
2. Open Fetch My Recordings and press **Start**. The app lists the recordings on your Fetch box, with every recording that is not yet saved ticked.
3. Press **Select none**, then tick each series. Press **Next**.
4. On **Choose a folder**, press **Change**. A folder chooser opens.
5. In the folder chooser, go to Freetvarr's `media` folder. This works because your computer is connected to the shared folder (step 1):
   - On Windows, click the address bar, type `\\NAS\docker\freetvarr\data\media`, and press Enter. If you mapped the shared folder to a drive letter, you can choose that drive under This PC instead.
   - On a Mac, press Command-Shift-G, type `/Volumes/docker/freetvarr/data/media`, and press Return.
6. Select the `tv` folder and press **Use this folder**.
7. Check that **Names for Plex, Jellyfin or Kodi** is turned on.
8. Press **Save**.
9. When the copy ends, press **Choose other recordings**. The list now ticks only the recordings that are not yet saved, such as films and news.
10. Press **Select none**, then tick the films. Press **Next**.
11. Press **Change**, choose the `movies` folder (or `one-offs` if you have no [movies folder](/guide/series#films)), and press **Use this folder**.
12. Check that **Names for Plex, Jellyfin or Kodi** is turned off, and press **Save**.
13. Repeat steps 9–12 for everything else (e.g. news): press **Select none**, tick only the remaining recordings, and save them into the `one-offs` folder.

#### From the command line

Keep `--for-plex`, and put the path of the `tv` folder in `--save`. To get its path, open the `tv` folder from your computer. On Windows, click the File Explorer address bar and copy the path. On a Mac, hold Option, Control-click the folder in Finder, and choose **Copy as Pathname**. For example, with Freetvarr in a shared folder named `docker` on a NAS named `NAS`, use `--save=\\NAS\docker\freetvarr\data\media\tv` on Windows, or `--save=/Volumes/docker/freetvarr/data/media/tv` on a Mac. Use your own path in place of the example.

Add `--exclude=` with the name of each film or news show to leave it out of the TV folder (e.g. `--exclude=News`). Then save those with `--show=` into `movies` or `one-offs`, without `--for-plex`. These lines use the example path from above:

```console
npx fetchtv@latest recordings --ip=192.168.1.50 --for-plex --exclude=News --save=/Volumes/docker/freetvarr/data/media/tv
npx fetchtv@latest recordings --ip=192.168.1.50 --show="Some Film" --save=/Volumes/docker/freetvarr/data/media/movies
npx fetchtv@latest recordings --ip=192.168.1.50 --show=News --save=/Volumes/docker/freetvarr/data/media/one-offs
```

### Episode numbers

Fetch numbers episodes from its own guide data, and the numbers can differ from the guide that Freetvarr and Plex use by one (e.g. The Block `S22 E34` on Fetch is `S22E35` in the guide). When a show has Fetch and Freetvarr recordings from the same weeks, compare the air dates and rename the Fetch files where the numbers differ. The app and `fetchtv` cannot see the guide, so they cannot fix the numbers themselves.

## Converting recordings to MP4

The saved recordings are `.ts` files: the broadcast exactly as the Fetch box recorded it, in one file. To convert a recording is to copy its picture and sound into a different kind of video file. MP4 is the kind of video file that most phones, tablets, TVs, and video apps open.

You may not need to convert anything. VLC (a free video player), Plex, Jellyfin, and Kodi play `.ts` files as they are. Convert only the recordings that a device or app you use will not open.

> [!WARNING]<br>
> Renaming a `.ts` file to `.mp4` does not convert it. The file inside stays the same, and QuickTime Player will not open it.

> [!WARNING]<br>
> Download video software only from the official sites named below: VLC from [videolan.org](https://www.videolan.org), HandBrake from [handbrake.fr](https://handbrake.fr), and [FFmpeg](https://ffmpeg.org/) through [Homebrew](https://brew.sh), [`winget`](https://learn.microsoft.com/en-us/windows/package-manager/winget/), or your Linux package manager. Search ads and look-alike sites offer "free video converters" that can install unwanted software or malware on your computer.

The ways below go from least to most work:

- [Play them as they are](#play-them-as-they-are): nothing to convert.
- [Convert via HandBrake](#convert-via-handbrake): a free app with buttons. It does a full convert, which takes several minutes to an hour or more for each hour of recording.
- [Convert via command line](#convert-via-command-line): a fast copy into MP4, which takes under a minute for an hour of HD from a local drive, or a full convert.

### Play them as they are

On a computer, open the recordings in VLC, a free video player for Windows, Mac, and Linux.

On a TV, add the recordings to your media library (see [Adding recordings to your media library](#adding-recordings-to-your-media-library)) and watch them in Plex, Jellyfin, or Kodi. On an Apple TV, iPhone, or iPad, an app such as [Infuse](https://firecore.com/infuse) or VLC plays the files from a shared folder on your computer or NAS. Many TVs and media players also play `.ts` files from a USB drive. Format the drive first, as exFAT (a drive format that holds files over 4 GB) if your TV reads it; the Fetch My Recordings guide explains [how to watch on your TV from a USB drive](https://github.com/furey/fetch-my-recordings#watch-on-your-tv-from-a-usb-drive), including the Mac and Windows steps.

### Convert via HandBrake

HandBrake is a free, open-source app for Windows, Mac, and Linux that converts video files. It does a full convert: it makes a new picture and new sound, so it takes a while. The new file plays on almost any device.

These steps follow HandBrake's own [documentation](https://handbrake.fr/docs/en/latest/). They were not tried on every computer, and a few labels differ between Windows, Mac, and Linux.

1. Download HandBrake from [handbrake.fr](https://handbrake.fr) and install it.
2. Open HandBrake and press **Open Source**. Choose one `.ts` recording.
3. Choose a preset (a saved set of settings) from the **Preset** list, under **General**:
   - **Fast 1080p30** for an HD recording. HandBrake shows the recording's size under **Source**: `1920x1080` is HD.
   - **Fast 576p25** for an SD recording (`720x576`).

   Both presets make an MP4 file with stereo sound. They also fix the interlaced picture that TV broadcasts use (each frame sent as two halves), so moving edges do not look striped.
4. Check the file name in **Save As** and the folder in **To**. Press **Browse** to choose another folder.
5. Press **Start**. A full convert takes several minutes to an hour or more for each hour of recording, depending on the computer.

To convert many recordings, choose a folder in **Open Source** instead of one file, and add every recording to HandBrake's queue (a list of files to convert one after another). HandBrake's [queue guide](https://handbrake.fr/docs/en/latest/advanced/queue.html) shows how on each computer. It also says HandBrake ignores the folders inside the folder you choose, so open each `Season` folder in turn.

### Convert via command line

FFmpeg is a free command-line tool that converts video. You type its commands in a terminal. It has two ways to convert:

- **Fast copy**: puts the recording's picture and sound unchanged into an MP4 file, with no loss of quality. It suits HD recordings.
- **Full convert**: makes a new picture and new sound, like HandBrake. It takes much longer, and the file plays on almost any device. Use it for SD recordings, and for any device that will not play a fast copy.

On the author's 2019 MacBook Pro (Intel Core i9), a fast copy ran at more than `100` times the speed of playback, so an hour of HD took under a minute. That was with the recordings on the computer's own drive. Over Wi-Fi to a NAS it takes longer, because the whole recording travels over the network twice (once to read it and once to write the MP4). A full convert of HD ran at about `2` times the speed of playback, so an hour of HD took about `30–40 minutes`.

#### Getting ready

1. Install FFmpeg on your computer:
   - **Mac**: install Homebrew, a free tool that installs command-line software. Copy the install command from [brew.sh](https://brew.sh), paste it into **Terminal**, and press Enter. Homebrew supports macOS 15 (Sequoia) and later. On macOS 11 to 14 it may work without support, and it does not run on macOS 10.15 or earlier. On an older Mac, use VLC or HandBrake instead. Then run:

     ```sh
     brew install ffmpeg
     ```

   - **Windows**: open **Command Prompt** (search the Start menu for `cmd`) and run:

     ```sh
     winget install Gyan.FFmpeg
     ```

     `winget` is the Windows Package Manager, built into Windows 10 and 11. The first time you use it, it asks you to agree to the terms of its download source: type `Y` and press Enter. When it finishes, close the window and open a new one, so that Windows finds `ffmpeg`.
   - **Linux**: on Debian or Ubuntu, run `sudo apt install ffmpeg`. On Fedora, Fedora's own FFmpeg package leaves out the H.264 encoder that the full convert uses. Turn on [RPM Fusion](https://rpmfusion.org/Configuration) first, then run `sudo dnf swap ffmpeg-free ffmpeg --allowerasing`.
2. Check that FFmpeg works. In the terminal, run:

   ```sh
   ffmpeg -version
   ```

   The first line starts with `ffmpeg version`.
3. Go to the folder that holds your recordings. Type `cd` and a space, drag the folder from Finder or File Explorer onto the terminal window, and press Enter. In Command Prompt, type `cd /d` instead of `cd`, so it can change drive too. Command Prompt cannot open a network folder (a path that starts with `\\`); use PowerShell for those (search the Start menu for `PowerShell`).

#### One recording

Each command below reads the `.ts` file named after `-i` and writes the `.mp4` file named last. Put your recording's file name in place of the example in both places, and keep the quotation marks. The commands are the same on Mac, Windows, and Linux.

A fast copy:

```sh
ffmpeg -fflags +genpts -i "Gogglebox Australia - S20E08.ts" -map 0:v:0 -map 0:a -c copy -sn -dn -ignore_unknown -movflags +faststart "Gogglebox Australia - S20E08.mp4"
```

A full convert:

```sh
ffmpeg -fflags +genpts -i "Gogglebox Australia - S20E08.ts" -map 0:v:0 -map 0:a -vf bwdif=mode=send_frame -c:v libx264 -crf 20 -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -ac 2 -sn -dn -movflags +faststart "Gogglebox Australia - S20E08.mp4"
```

Both keep the picture and every sound track. Both leave out the captions and the TV guide data that broadcasts carry, because an MP4 file cannot hold them in that form; keep the `.ts` file if you watch with captions. The full convert also fixes the interlaced broadcast picture (see [Convert via HandBrake](#convert-via-handbrake)) and turns the sound into stereo, which every TV and phone plays.

Try a fast copy first. Use a full convert instead when:

- The MP4 will not open, or plays sound with no picture. Australian SD channels broadcast an older kind of picture (MPEG-2) that Apple devices and many apps do not play inside an MP4 file.
- The MP4 plays a picture with no sound, or a sound track is missing (such as audio description). Some channels send a sound track in an older format (MP2) that Apple devices do not play inside an MP4 file.

For the second case, this command keeps the picture as it is and converts only the sound, so it runs much faster than a full convert:

```sh
ffmpeg -fflags +genpts -i "Gogglebox Australia - S20E08.ts" -map 0:v:0 -map 0:a -c:v copy -c:a aac -b:a 192k -ac 2 -sn -dn -ignore_unknown -movflags +faststart "Gogglebox Australia - S20E08.mp4"
```

> [!TIP]<br>
> On a Mac, a full convert runs about `4` times faster on the Mac's video chip: in the full convert, use `-c:v h264_videotoolbox` and `-b:v 6M` in place of `-c:v libx264`, `-crf 20`, and `-preset medium`. Every hour then takes about `2.8GB`, whatever the recording.

#### A whole folder

These commands convert every `.ts` file in the folder the terminal is in, and in every folder inside it (such as the show and `Season` folders that Fetch My Recordings and `fetchtv` create). Each MP4 file goes next to its `.ts` file, with the same name. The `.ts` files stay as they are. If an MP4 file already exists, the command skips that recording, so you can run it again after a stop. To stop a command, press Control-⁠C (Ctrl+C on Windows). In bash, the usual Linux terminal, press it again for each recording that starts, or close the window. After a stop, delete the last MP4 file the command wrote before you run it again, because that file is incomplete.

Choose the tab for your terminal. On a Mac, use **Terminal**. On Windows, use PowerShell or Command Prompt.

A fast copy of every recording:

::: code-group

```sh [Mac/Linux]
find . -type f -name '*.ts' -print0 | while IFS= read -r -d '' f; do ffmpeg -nostdin -n -fflags +genpts -i "$f" -map 0:v:0 -map 0:a -c copy -sn -dn -ignore_unknown -movflags +faststart "${f%.ts}.mp4"; done
```

```powershell [PowerShell]
Get-ChildItem -Recurse -File -Filter *.ts | ForEach-Object { ffmpeg -nostdin -n -fflags +genpts -i $_.FullName -map 0:v:0 -map 0:a -c copy -sn -dn -ignore_unknown -movflags +faststart ([IO.Path]::ChangeExtension($_.FullName, 'mp4')) }
```

```cmd [Command Prompt]
for /r %I in (*.ts) do ffmpeg -nostdin -n -fflags +genpts -i "%I" -map 0:v:0 -map 0:a -c copy -sn -dn -ignore_unknown -movflags +faststart "%~dpnI.mp4"
```

:::

A full convert of every recording:

::: code-group

```sh [Mac/Linux]
find . -type f -name '*.ts' -print0 | while IFS= read -r -d '' f; do ffmpeg -nostdin -n -fflags +genpts -i "$f" -map 0:v:0 -map 0:a -vf bwdif=mode=send_frame -c:v libx264 -crf 20 -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -ac 2 -sn -dn -movflags +faststart "${f%.ts}.mp4"; done
```

```powershell [PowerShell]
Get-ChildItem -Recurse -File -Filter *.ts | ForEach-Object { ffmpeg -nostdin -n -fflags +genpts -i $_.FullName -map 0:v:0 -map 0:a -vf bwdif=mode=send_frame -c:v libx264 -crf 20 -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -ac 2 -sn -dn -movflags +faststart ([IO.Path]::ChangeExtension($_.FullName, 'mp4')) }
```

```cmd [Command Prompt]
for /r %I in (*.ts) do ffmpeg -nostdin -n -fflags +genpts -i "%I" -map 0:v:0 -map 0:a -vf bwdif=mode=send_frame -c:v libx264 -crf 20 -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -ac 2 -sn -dn -movflags +faststart "%~dpnI.mp4"
```

:::

The Command Prompt lines are for typing at the prompt. In a `.bat` file, write `%%I` and `%%~dpnI` in place of `%I` and `%~dpnI`.

Check that a few MP4 files play before you delete any `.ts` files. If the recordings are in your media library, it has two files for each episode until you delete one of them.

## Setting up

For Path 1 or Path 2, do these in order. The times are for someone doing it the first time.

1. **[Save your Fetch recordings](#saving-your-fetch-recordings)**. `10 minutes` with the app, plus a few hours of copying.
2. **Order the tuner** ([Shopping list](#shopping-list)). `10 minutes`, then about a week for delivery.
3. **Wire the tuner** ([Hardware requirements](/guide/hardware-requirements)). Move the aerial lead from the Fetch box to the tuner, through the adapter, and plug the tuner into your router. `15 minutes`.
4. **[Path 1](#path-1-watch-only) stops here**: install a player app (e.g. the HDHomeRun app) and watch live TV. `10 minutes`.
5. **Set up the NAS or mini PC**, and install Docker (on most NAS units, Docker is an app in the vendor's app store). `1–2 hours`.
6. **Install Freetvarr** ([Getting started](/guide/getting-started)). The install script also installs TVHeadend. To get Plex as well, add your Plex claim code before you run it ([No Plex yet?](/guide/plex#no-plex-yet)). If you already run TVHeadend or Plex, Freetvarr connects to them instead ([An existing TVHeadend](/guide/getting-started#an-existing-tvheadend)). `15–30 minutes`.
7. **Run the Freetvarr [setup](/guide/getting-started#_2-run-setup)**. It secures TVHeadend, scans for channels, loads the TV guide, sets the recording folders, and creates your Plex libraries. `30–60 minutes`.
8. **[Add your Fetch recordings](#adding-recordings-to-your-media-library)** to your media library (e.g. Plex, Jellyfin, or Kodi): drag them into Freetvarr's `media` folder. `15 minutes`, plus copying time.
9. **Watch [Live TV](/guide/live-tv)** in Freetvarr in a browser to check that the whole setup works. `5 minutes`.

## Switching over

1. Move the aerial lead from the Fetch box to the tuner. Some homes have a small power box for an aerial amplifier (a masthead amplifier power injector) between the wall socket and the Fetch box. If yours does, leave it in place and plug the tuner into its TV port.
2. Watch and record for a week. Check that every channel you watch works.
3. Sign in to [Fetch account management](https://www.fetchtv.com.au/manage/account). Your username is your email address, in lower case.
4. Choose **Cancel Service** under **Packages** in the left menu.
5. Choose **Yes, cancel my service**. This cancels every box on the account, so you do not need to remove the boxes one at a time first.
6. Unplug the Fetch box.

After you cancel, signing in to the Fetch account shows "User is disabled". The box itself restarts at Fetch's setup screen ("System is ready. Please continue to setup your Fetch Box.") and lists no recordings on the network, so Fetch My Recordings and `fetchtv` find none. **Continue** leads to "Enter your Activation Code", which a cancelled account cannot supply.

Cancelling does not wipe a Mighty. On the author's cancelled Mighty, the hard drive still held all 241 recordings. The Fetch software does not list them, but the free-to-air recordings on the drive are not encrypted: they are ordinary MPEG transport stream files (H.264 video, AC-3 audio). Recordings of Fetch subscription channels were not tested and may be encrypted.

Some advice online says to take the drive out and copy the recordings off it. That does not work for a Mighty: the files copy, but the author's free-to-air copies showed only green blocks in a player.

The author also tested the box with no internet connection, so it could not check with Fetch, and with its drive back in place. It still listed no recordings. The author's cancelled Mighty now runs [Freetvbox](#keep-your-fetch-box-install-freetvbox), which replaces the Fetch software, so the box works again as a free-to-air TV box and recorder. Its installer brought the free-to-air recordings across with their titles, episode numbers, and dates, and they play. The box needed no active Fetch subscription for this.

If Fetch has only suspended your box, ask Fetch to restore it, then save your recordings straight away. After you cancel, Freetvbox is the only way the author knows to get them back, and it runs only on a Mighty. Do not factory reset the box first: Fetch's manual says a factory reset deletes the recordings.

The cancelled box also keeps your Wi-Fi network name and password, and joins your Wi-Fi each time it starts. Its drive also holds your recording history. If the box leaves your home, change your Wi-Fi password, and keep or destroy the Mighty's hard drive.

Fetch pays any refund to the card on file. If Fetch owes you money, check your card under **Update Billing Details** before you cancel.

If you got Fetch through your internet provider, cancel through that provider instead. Ask it whether you must return the box.

To keep the Fetch box running during the test week, use a two-way TV splitter: it connects both boxes to one aerial lead. Each side gets less signal, so skip it if your reception is already weak. If your home has an amplifier power injector, put the splitter after it, on its TV port, so the amplifier keeps its power:

```mermaid
flowchart LR
  subgraph wall["At the wall"]
    plate["Aerial wall socket"]
    inj["Power injector<br>(only if fitted)"]
  end
  subgraph test["Test week"]
    split["Two-way splitter"]
    fetch["Fetch box"]
    tuner["Network tuner"]
  end
  plate --> inj -->|"TV port"| split
  split --> fetch
  split --> tuner
```

If you opted in to the `$29.99` levy, the Fetch box keeps working until at least `30 June 2028`, so you can take as long as you need to finish the new setup. If Fetch has suspended the box, recover the account before you rely on it ([The levy](#the-levy)).

## FAQ

### Streaming apps

Netflix, Stan, Disney+, ABC iview, SBS On Demand, and the rest run on most smart TVs. On an older TV, a streaming stick plugged into a spare HDMI port adds them, such as a Google TV Streamer, a Fire TV Stick, or an Apple TV. These apps do not depend on Fetch, so you keep them when you leave.

### Channel packs

Fetch's paid channel packs and its streamed international channels belong to Fetch. A tuner receives only free-to-air broadcasts, so those channels are gone when you leave. Some of the same programmes are on streaming services.

### A NAS

You need one only for [Path 2](#path-2-watch-and-record). [Path 1](#path-1-watch-only) needs no computer at all. For Path 2, an always-on computer that runs Docker does the job, such as a NAS, a mini PC, or an old PC with Linux. A NAS is a handy choice because it also stores the recordings.

### Watching away from home

Freetvarr asks for no password unless you turn on [Sign-in](/guide/sign-in), so never forward a port on your router to it. To watch away from home, connect your phone to your home network with a VPN (a private, encrypted link) such as [Tailscale](https://tailscale.com) or [WireGuard](https://www.wireguard.com/). Freetvarr then works as if you were at home. [Away from home](/guide/away-from-home) sets up Tailscale, and an optional HTTPS address for Freetvarr.

### Captions

Australian channels send captions in an older format called Teletext. Freetvarr's browser player shows them: press the **Captions** button at the bottom right of the player (see [Captions](/guide/live-tv#captions)). The HDHomeRun app may not show them, because SiliconDust does not say it supports Teletext. Kodi and VLC (free video players) show them too (see [Captions in other apps](/guide/live-tv#captions-in-other-apps)).

### Your aerial

If the Fetch box gets a clear picture now, the tuner should too, since it uses the same aerial lead. After setup, the tuner's status page shows signal strength for each channel ([Checking the signal](/guide/hardware-requirements#checking-the-signal) explains how to open and read it).

### Staying with Fetch

If you opted in to the `$29.99` levy, or recover a suspended account through it, keeping the box is often the cheapest choice: it keeps the box you already have until at least `30 June 2028`, against about `A$280–1,400` for the two paths. It does not keep the apps Fetch removes ([The levy](#the-levy)). [Freetvbox](#keep-your-fetch-box-install-freetvbox) keeps a Mighty for free, with no Fetch subscription. The rest of this guide is for people who want to leave Fetch anyway.

A new Fetch box can also come out cheaper than either path. Fetch's prices from its [store](https://store.fetchtv.com.au/) and its [Gen 3 upgrade offer](https://store.fetchtv.com.au/pages/fetch-gen-3-upgrade), in `October 2026`:

| Box              | Price                                  | Records         | Three years with Fetch Access |
| ---------------- | -------------------------------------- | --------------- | ----------------------------- |
| Mini Gen 5       | `A$149` for Gen 3 owners (RRP `A$199`) | No              | about `A$300`                 |
| Mighty Gen 4     | `A$659`                                | Yes, `1TB` disk | about `A$840`                 |
| Mighty Gen 4 Pro | `A$799` pre-order (RRP `A$999`)        | Yes, `2TB` disk | about `A$980`                 |

Every new box needs Fetch Access at `A$4.99` a month (`A$59.88` a year). With the Mighty Gen 4 Pro, Fetch also sells Fetch Access for Life: a one-off `A$250` instead of the monthly fee, for as long as the Fetch account stays active. Fetch Access includes Movie Box, 30+ streamed channels, and games; apps such as Netflix cost extra. Gen 3 owners who buy the Mini also get `A$29.94` of credit, which is six months of Fetch Access. The offer ended on `31 October 2026`; check Fetch's store for what it offers now.

[Path 1](#path-1-watch-only) costs about `A$280–400` once, about the same as a Mini over three years. [Path 2](#path-2-watch-and-record) costs about `A$600–1,400` once, so a Mighty can cost less than a new NAS and drive. After three years, a Fetch box still costs `A$59.88` a year, and the tuner route has no ongoing fee.

The tuner route gets you control: you own the hardware and the recordings, and no company can charge a levy, remove an app, or switch the box off. The way Fetch brought in the levy has annoyed enough people that some will gladly pay a bit more for that.

### Former Fetcharr users

[Fetcharr](https://github.com/furey/fetcharr) is the earlier tool by the same author, which filed recordings from a Fetch box into a media library. See [From Fetcharr](/guide/from-fetcharr) for what carries over.
