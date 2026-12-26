---
title: Leaving Fetch TV
description: >-
  What to do when Fetch TV charges for or switches off your Gen 3 box: keep a
  Fetch Mighty with Freetvbox, free, or replace the box with a TV tuner.
image: /social/leaving-fetch.png
imageAlt: 'Leaving Fetch TV? Don’t throw it away. Reuse it. A Fetch box back in use, with a TV behind it and a NAS beside it.'
---

# Leaving Fetch TV

If you have a Fetch Mighty (model `M616T`), keep it. [Freetvbox](https://furey.github.io/freetvbox/) is free software that replaces Fetch's, so the box keeps playing and recording free-to-air TV. There's no levy and nothing new to buy, but you have to [close your Fetch account](#switching-over) before you install it. A suspended account isn't enough.

If you have a Mini, or you'd rather own something Fetch never touched, a TV tuner can take over from the box instead. Either way, sort out your recordings before you cancel anything.

<a id="the-deadline"></a>

## Where things stand {#the-levy}

Fetch asked people with a Gen 3 box and no Fetch subscription to agree to a one-off $29.99 levy by 30 November 2026. That's the Mini `H626T` and the Mighty `M616T`. If you didn't agree, subscribe or cancel, Fetch suspends the box, and says it will switch it off for good if you still do nothing.

You can get a suspended box back, recordings and all. Fetch's [Account Suspended page](https://main.fetchtv.com.au/fetch-extended-service-levy-account-suspended) gives you two ways:

- Fill in the [opt-in form](https://main.fetchtv.com.au/extended-service-levy-opt-in) and pay the $29.99 through the link Fetch emails you. That keeps the box going until at least 30 June 2028.
- Take out a subscription, from $3.99 a month. If you cancel it later, you'll have to pay the levy then.

Fetch looks at hardship cases one by one, so if the money's a problem, or you can't sign in, [get in touch with them](https://www.fetchtv.com.au/contact-us). If you got Fetch through an internet provider such as Optus or Aussie Broadband, you don't pay the levy.

If you're putting Freetvbox on a Mighty, you don't need to pay or subscribe. Close the account instead, even if Fetch has already suspended the box.

The levy won't save every app. Fetch is taking some off these boxes whether you pay or not ([CyberShack has a list](https://cybershack.com.au/consumer-advice/fetch-tv-gen-3/)).

<a id="two-paths"></a>

## Your choices {#tuner-paths}

| If you…                                    | Then                                                                                                                                      |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Own a Mighty                               | Close your Fetch account, then [put Freetvbox on it](#keep-your-fetch-box-install-freetvbox). It's free, and it still records.            |
| Don't want to change anything yet          | [Pay the levy](#the-levy), $29.99 once.                                                                                                   |
| Only watch live TV                         | [Buy a tuner](#path-1-watch-only), about $280–400 once.                                                                                   |
| Want recordings in a library of your own   | [Buy a tuner and add Freetvarr](#path-2-watch-and-record), about $600–1,400 once. If you have a computer that can stay on, it costs less. |
| Already pay for a Plex Pass                | Buy a tuner and use [Plex's own recorder](/guide/plex-dvr).                                                                               |
| Like Fetch, and want its apps in one place | [Buy a new Fetch box](https://store.fetchtv.com.au/), from $149 plus $4.99 a month. Only the dearer Mighty models record.                 |

You'll lose Fetch's paid channel packs whichever way you leave. Netflix, Stan, iview and the rest don't need Fetch: use the apps on your smart TV, or plug in a streaming stick.

## Freetvbox on a Mighty {#keep-your-fetch-box-install-freetvbox}

The box stays connected to your TV, and you keep using the Fetch remote. You get live TV you can pause and rewind, a guide for the week ahead, and series recording. It can detect ad breaks in your recordings, and there's a companion web app with a mobile remote, built-in games, parental controls and so much more.

It can also bring across the recordings already on the box. On my own Mighty, that worked after I'd closed my Fetch account, and the titles, episode numbers and dates came across too. I only had free-to-air recordings to try it with, so don't count on anything from a paid channel.

> [!IMPORTANT]<br>
> Your Fetch account has to be [closed](https://furey.github.io/freetvbox/faq#does-my-fetch-account-have-to-be-closed) before you install Freetvbox. Paused or suspended isn't enough. Fetch's terms limit changes to the box's software while the account is open. The install also starts from the "Welcome to Fetch" screen, and a box with a suspended account doesn't get that far.

Once the account is closed, allow about half an hour. You'll need the Fetch remote, the aerial lead, and a network cable from the box to your router.

1. Check that the box says `M616T` and that it's yours. Some internet providers only [hire them out](https://furey.github.io/freetvbox/faq#is-my-box-mine-to-change).
2. Save any recordings you'd hate to lose. Freetvbox can bring the free-to-air ones across later, but Fetch My Recordings [only works before you cancel](#save-via-desktop-app).
3. [Cancel with Fetch](#switching-over). You can't undo this, so do the first two steps before it.
4. Restart the box and check that the TV shows "Welcome to Fetch". If it says your account is suspended, ask Fetch to close it completely. If it says the box hasn't been activated, ask Fetch about that too, because I don't know a way past that screen.
5. Follow [Install](https://furey.github.io/freetvbox/install) in the Freetvbox docs. On a Mac or a Windows PC, download the installer. You can also install via the command line.

You can [go back to the Fetch software](https://furey.github.io/freetvbox/uninstall) later, but you'd need a Fetch subscription to use it, and a box that Fetch has cancelled may stay cancelled.

If you want the box's recordings and live TV in Plex, or in any browser at home, [Freetvarr can use a Freetvbox as its tuner](/guide/freetvbox). You don't need it to use the box.

## A tuner instead of the box

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="oBGxlVlb2Lk" title="Leaving Fetch TV? Record free-to-air TV with Freetvarr" duration="3:03" />

A tuner is a small box that takes your aerial lead and sends live TV around your home network. The [shopping list](/guide/hardware-requirements#shopping-list) has the one I use, what it costs, and the American models to avoid.

### Just watching {#path-1-watch-only}

Plug the tuner into your aerial and your router, then install an app to watch it with. The HDHomeRun app finds an HDHomeRun tuner by itself, and it can pause and rewind live TV for free. It runs on Apple TV, Google TV, Fire TV, phones, tablets and computers. You'll be watching in about half an hour, and you can add recording later with the same tuner.

### Watching and recording {#path-2-watch-and-record}

For this you need a computer that stays on, such as a NAS (a small box of hard drives) or a mini PC, to run Freetvarr. You pick shows from the [TV guide](/guide/tv-guide) in a browser, and it records them and files them in your own library. You then watch them on the TV in Plex, Jellyfin or Kodi, [with the ads taken out](/guide/ad-removal) if you like.

It takes an evening or two, and you'll be typing a few commands. If you've never done that, ask a friend who has to help.

<a id="saving-your-fetch-recordings"></a>
<a id="copy-with-the-app"></a>
<a id="copy-with-the-terminal"></a>
<a id="save-via-command-line"></a>

## Save your recordings first {#save-via-desktop-app}

> [!WARNING]<br>
> Save your recordings before you cancel. Fetch says that a cancelled box can't be reactivated, and the Fetch software then stops listing your recordings. Don't factory reset the box, because that deletes the recordings.

If you're putting Freetvbox on a Mighty, its installer offers to bring your free-to-air recordings across, even after you've cancelled. If there are any you'd hate to lose, copy those first anyway.

For any other box, [Fetch My Recordings](/guide/saving-fetch-recordings) is a free app that copies them to your computer over your home network. Setting it up takes 10 minutes, and the copying takes a few hours. If the box is suspended and the app finds nothing, [get the box back](#the-levy) first.

<a id="adding-recordings-to-your-media-library"></a>
<a id="adding-them-to-your-media-library"></a>
<a id="converting-recordings-to-mp4"></a>

Once they're saved, you can [add them to your media library](/guide/saving-fetch-recordings#adding-recordings-to-your-media-library), or [convert them to MP4](/guide/converting-recordings) if your TV or phone won't play them.

## Switch to a tuner {#setting-up}

1. Save your Fetch recordings.
2. Order the tuner. Shipping from the US takes about a week.
3. Move the aerial lead from the Fetch box to the tuner. To run both for a while, use a [splitter](/guide/hardware-requirements#two-boxes-on-one-aerial-lead).
4. To record as well, [install Freetvarr](/guide/getting-started).
5. Try it for a week, and check every channel you care about.

## Cancel Fetch {#switching-over}

1. Sign in to [your Fetch account](https://www.fetchtv.com.au/manage/account). If Fetch owes you money, check the card under **Update Billing Details**, because that's where the refund goes.
2. Under **Packages**, choose **Cancel Service**, then **Yes, cancel my service**. This cancels every box on the account.

If you got Fetch through your internet provider, cancel with the provider instead, and ask whether the box has to go back.

A suspended account is still open. If Fetch has suspended yours, you still need to cancel it. If your Fetch login says "User is disabled", the account is already closed.

## After you cancel

The box starts at Fetch's setup screen, "Welcome to Fetch", and asks for an activation code you can't get. That's normal. On a Mighty, free-to-air recordings are still on the drive, and Freetvbox is the only way I know to get them back. Taking the drive out doesn't work: the files copy, but mine played as green blocks.

The box also still has your Wi-Fi password on it. If you're getting rid of the box, change your Wi-Fi password, and keep or destroy the hard drive from a Mighty. Don't sell it, and don't buy a used Gen 3 box for its Fetch service, because Fetch won't reactivate one.

If you used Fetcharr with your Fetch box, see [From Fetcharr](/guide/from-fetcharr).
