---
title: Film and TV info
description: >-
  Get film posters, ratings and trailers with a free TMDB key, fix missing
  pictures, and choose what Freetvarr looks up online.
---

# Film and TV info

The TV guide gives you a title, a time and a short description. Freetvarr looks up the rest online: missing pictures, scores, cast, and genres for your [suggestions](/guide/for-you). Most of it works without an account. Film ratings, film cast photos, reviews and trailers need a free key from TMDB.

The settings are all in Settings → WATCHING → Film and TV info.

## TMDB key

[TMDB](https://www.themoviedb.org/) is a film and TV database. To get a key:

1. [Sign up](https://www.themoviedb.org/signup).
2. Open [API settings](https://www.themoviedb.org/settings/api) and ask for a free developer key.
3. Fill in the form. It's written for people making apps, so use the answers below.
4. Copy the **API Key**.
5. In Freetvarr, paste it into **TMDB API key (optional)**.
6. Press **Test key**, then **Save key**.

| TMDB asks for       | What to put                                                                  |
| ------------------- | ---------------------------------------------------------------------------- |
| Application Name    | `Freetvarr (personal)`                                                       |
| Application URL     | `https://github.com/furey/freetvarr`                                         |
| Type of Use         | **Personal**, or **Other** if that isn't there                               |
| Application Summary | `Personal use: posters and backdrops for my own Freetvarr TV guide at home.` |

TMDB also wants your name, email address, phone number and street address. Those go to TMDB, not to Freetvarr. The key stays on the computer that runs Freetvarr. To stop using TMDB, press **Remove key**.

This product uses the TMDB API but is not endorsed or certified by TMDB. Some show ratings and cast lists come from [TVmaze](https://www.tvmaze.com/).

## Missing pictures

When the guide doesn't have a picture, Freetvarr looks for one in your Plex library (if you have one) and online. In Australia it uses the pictures from [Freeview](https://www.freeview.com.au/) too. If it can't find a match it's sure of, you see the title on a coloured background.

For a recorded show, you can choose the picture yourself. Open it in [Recordings](/guide/recordings#show-menu), press **⋯**, and choose **Change picture**.

### Stills from recordings {#episode-frames}

If nothing else turns up, Freetvarr can use a frame from the recording itself.

> [!NOTE]<br>
> A frame can give things away, such as who wins. To avoid that, set **Use stills** to **Off**.

If you'd rather each episode had its own frame than the same picture for the whole show, choose **Before series picture**.

Freetvarr doesn't take frames until it knows where the ads are, so you'll mostly see them for shows with [ad removal](/guide/ad-removal) turned on. ABC channels in Australia don't have ads, so their recordings don't need it.

## Ratings and reviews

Open a programme and you may see a score out of 10 on its picture, and a line from a review below. Press the score to see where it came from.

You'll only get these for films, dramas, comedies, animation and documentaries. News, sport, reality and game shows don't have them. Film scores and all the reviews need a TMDB key. Series scores work without one. If Freetvarr isn't sure it has the right show, or a TMDB score has fewer than 50 votes, it leaves it out.

### Classification

The `PG` or `MA15+` on a programme comes from the TV guide or the broadcast, so it doesn't need a key. If it isn't there, neither of them had it.

## Cast and crew

Press **More info** on a programme to see who's in it. Without a TMDB key, films have names but no photos.

## Trailer

With a TMDB key, some films and series have a **Trailer** button on their picture. Trailers play from YouTube, so YouTube can see that you're watching one. You won't see the button while you're playing something on the TV with AirPlay or Cast. To get rid of trailers altogether, turn off both **Ratings** and **Reviews**.

## What gets sent {#what-gets-sent}

To look something up, Freetvarr sends the title, sometimes with the year. If Plex or Sonarr already has an ID number for the show, it can send that instead. These are all on to begin with, and they include titles from the guide and from your recordings:

| Switch               | Who gets the titles                                 |
| -------------------- | --------------------------------------------------- |
| **Missing pictures** | TVmaze, Wikidata and Wikipedia, and TMDB with a key |
| **Ratings**          | TVmaze, and TMDB with a key                         |
| **Reviews**          | TMDB, only with a key                               |
| **Cast and crew**    | TVmaze and Wikidata, and TMDB with a key            |
| **Genres**           | TVmaze and [Wikidata](https://www.wikidata.org/)    |

**Genres** also looks up shows from your [viewing history](/guide/for-you#viewing-history), without saying that you watched them.

To stop any of these, turn off the switch and press **Save settings**.

**Missing pictures** also looks up which show a new recording belongs to, and for that it can send TVmaze the date the episode aired. With it off, new series folders don't get the ID number that helps Plex tell apart two shows with the same name.

## Category labeller

[For you](/guide/for-you) sorts shows into categories, such as cooking or crime drama, and it works without this. If too many end up in the wrong place, you can pay a service called [TypeSafe](https://typesafe.ai/) to sort them more accurately.

A full week of Australian TV is about 1,300 shows and costs about US$0.20. After that you mostly pay only for new ones. Freetvarr stops at US$0.50 a day, and TypeSafe is prepaid, so it can't run up a bill unless you turn on automatic top-ups there. Prices are from November 2026, so check [the current ones](https://docs.typesafe.ai/models).

1. Sign up at the [TypeSafe console](https://console.typesafe.ai/) and buy some credit under **Billing**.
2. Open [API keys](https://console.typesafe.ai/keys), create a key, and copy it.
3. In Freetvarr, paste it into **TypeSafe API key (optional)** under **CATEGORY LABELLER**.
4. Press **Save key**.

For each show in the guide, apart from films, Freetvarr sends TypeSafe the title, one description, one episode title, the genres, the channels it's on, and your country. It doesn't send anything about what you watch, record or hide.

Any category you [change yourself](/guide/for-you#change-categories) stays as you set it. To stop using the service, press **Remove key**.
