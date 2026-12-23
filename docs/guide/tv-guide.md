---
title: TV guide
description: >-
  Record a show or a whole series from the 7-day TV guide, keep a watchlist,
  choose your favourite channels, and fix listings that are wrong or missing.
---

# TV guide

The TV guide shows the week ahead on every channel. Press a programme to read about it, watch it if it's on now, or record it.

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="8CAIgknGnho" title="Record free-to-air TV from the Freetvarr TV guide" duration="2:35" />

## Recording a programme

1. Press the programme.
2. Choose **This episode**, or **Every episode** for the whole series.
3. Press **Record** or **Record series**.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/guide">
  <img src="../img/screenshot-programme.png" alt="An episode of Vera in the TV guide, with This episode and Every episode, Start early, Finish late and Advanced above the Record button" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

TV often runs late, so recordings start 2 minutes early and finish 10 minutes after the listed time. You can change both before you press **Record**.

If you pick the SD channel and the same show is on in HD, Freetvarr asks which one you want.

For a series, **Any channel** records the show wherever it airs. **Keep** is normally **All**. If you pick a number, TVHeadend deletes its oldest episodes for good once it has more than that ([Keep the latest](/guide/recordings#recording-options)). There's more in [Series rules and folders](/guide/series).

Recordings go into your media library when they finish. To leave one in [TVHeadend](https://tvheadend.org/) (the program that does the recording) and out of your library, open **Advanced** and turn off **Add to library**.

### Cancel or stop

> [!WARNING]<br>
> If you stop a recording in its first 5 minutes, Freetvarr deletes the part it recorded. TVHeadend still counts the episode as recorded, so a series recording won't pick up a repeat. After 5 minutes, Freetvarr keeps the part it recorded.

Press the programme again and choose:

- **Cancel recording** if it hasn't started.
- **Skip this episode** to miss one and keep the series going. To get it back, open it again and press **Record**.
- **Stop recording** if it's recording now.
- **Cancel series** to stop recording the show.

[Scheduled](/guide/recordings#scheduled) shows everything set to record this week, and warns you if there aren't enough tuners.

### Movies and one-offs

Freetvarr works out from the guide whether something is a movie, a series or a one-off, and that decides where it goes in your library. If it gets a movie wrong, press the programme and choose **Not a movie** or **This is a movie**. That fixes every airing with the same title. You can undo it in Settings → WATCHING → Film and TV info → **Movie corrections**.

## Watchlist

If a show you're waiting for isn't in the guide yet, put it on your watchlist:

1. In the TV guide, press the search button and type the title.
2. If it isn't on this week, press **Add “title” to watchlist** under the results.
3. To record every episode, on any channel, as soon as the show turns up, turn on **Record when it appears**.
4. Press the button at the bottom.

The title has to match the one in the guide, though capitals and punctuation don't matter. *Utopia* won't catch *Utopia: The Series*.

Freetvarr won't send you a message when the show turns up. If you haven't set it to record, look under **WATCHLIST** in [Scheduled](/guide/recordings#scheduled), which is also where you remove it.

## Finding your way around

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/guide">
  <img src="../img/screenshot-guide.png" alt="The TV guide at 7:47pm, with favourite channels first, a ring around the programme that's recording, and buttons for each day, Now and Tonight" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

Pick a day along the top, or press **Now** or **Tonight**. Each day runs until 3am, so late films stay with the night they belong to.

A red dot means a programme is set to record, and a red ring means it's recording now. A channel marked **OFF AIR** isn't broadcasting at the moment.

The search button looks through the whole week, and it [copes with nicknames and misspellings](/guide/home#search). Use the **Filter** box to find a channel by name, or type `film`, `movie` or `series` to see the channels with one on now or next.

## Favourites

Press the star beside a channel to make it a favourite. Favourites come first here and in [Live TV](/guide/live-tv), and they're what you see under **On now** on Home. If you're in Australia, setup starts you off with ABC, Seven, Nine, 10 and SBS.

To put them in a different order, press **Edit order**, drag the channels, and press **Done**.

The **Channels** button, next to search, has the other settings:

- Turn a channel off to hide it.
- **Hide SD simulcasts** hides an SD channel if you also get it in HD.
- **Hide SD channels** leaves only HD. It also hides channels that don't have an HD version, such as 7flix.

Press **Save** when you're done. A favourite is never hidden.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/guide">
  <img src="../img/screenshot-channels.png" alt="The Channels window, with a star, a pencil and a switch for each channel, and the favourites, sort order and Hide SD settings beside them" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

## Wrong or missing listings {#channel-listings}

If a channel shows another channel's programmes, or nothing at all, it's linked to the wrong listings:

1. Press **Channels**.
2. Press the pencil beside the channel.
3. Type part of the name to search, and choose the listings that match.
4. Press the tick, then **Save**.

The channel is empty for a couple of minutes while the new listings load.

> [!IMPORTANT]<br>
> Check [Scheduled](/guide/recordings#scheduled) after this. Series recordings match on the title and the channel, so different listings can change what records.

If there are no pencils, the guide isn't set up yet. Go to Settings → SYSTEM → Setup and press **Guide**. With a [Freetvbox](/guide/freetvbox) there are never any pencils, because the box looks after its own listings.

## Where the listings come from

Broadcasters send a basic guide along with the picture, but it only covers a day or so. Setup gets you a week or more from an online guide instead. What you can use depends on your country, which Freetvarr takes from your time zone.

### Australia and New Zealand

Setup starts you with listings from [i.mjh.nz](https://i.mjh.nz/). Freetvarr can also combine those with the ones from [Freeview](https://www.freeview.com.au/) (or [Freeview NZ](https://freeviewnz.tv/)), so if one has a gap, the other fills it. You may pick up a few extra channels as well.

This is called the merged guide, and it's off until you turn it on:

1. Go to Settings → WATCHING → Guide.
2. Under **MERGED GUIDE**, check what will change.
3. Press **Use the merged guide**, then press it again to confirm.

It can take 15 minutes or so if Freetvarr has to build the guide first. Your series recordings keep matching. If something fails along the way, Freetvarr puts your old guide back.

From then on, Freeview comes first, and a channel switches to i.mjh.nz while its Freeview listings are poor. To choose for yourself, set **Use first**, or use **Pin a channel** for one channel. Freetvarr then keeps to your choice even when those listings are poor, and [Health](/guide/doctor#guide-sources) warns you about it.

To go back, press **Stop using the merged guide**. Any channel that only Freeview lists loses its guide, and Freetvarr shows you which ones before you confirm.

### Everywhere else

Freetvarr doesn't have its own listings for other countries, so TVHeadend uses the broadcast guide, or an [XMLTV](https://wiki.xmltv.org/) address if you have one. That's a TV guide file on the web that TVHeadend can download.

For some countries, **THIRD-PARTY FEEDS** in Settings → WATCHING → Guide lists addresses that other people publish. I haven't checked their licences, so look at the publisher's terms first. To use one:

1. Press **Copy** beside the address.
2. Go to Settings → SYSTEM → Setup and press **Guide**.
3. If a guide is already set up, press **Set up the guide again**.
4. Choose **Another address** if there's a list, and paste the address.
5. Press **Set up guide**.

In Australia and New Zealand, TVHeadend stops using the merged guide if you give it another address. You can also [set up the guide in TVHeadend](/guide/tvheadend-by-hand#_6-load-the-xmltv-guide) yourself.

## Pictures, ratings and trailers {#missing-pictures}

<a id="tmdb-key"></a>
<a id="episode-frames"></a>
<a id="ratings-and-reviews"></a>
<a id="classification"></a>
<a id="cast-and-crew"></a>
<a id="trailer"></a>

Some programmes also have a score, a cast list or a trailer. See [Film and TV info](/guide/film-tv-info) for those, and for what to do about missing pictures. A free [TMDB key](/guide/film-tv-info#tmdb-key) gets you film ratings, trailers and better posters.
