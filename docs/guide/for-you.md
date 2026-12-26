---
title: For you
description: >-
  Suggestions from the week's TV guide, worked out on your own computer. How to
  improve them, hide what you don't want, and what Freetvarr sends online.
---

# For you

For you goes through the next 7 days of the TV guide and picks out things you might like, based on what you record and watch. It's all worked out on the computer that runs Freetvarr.

The suggestions are on [Home](/guide/home), in the **For you** row. Press **See all** for the full page. On a tablet or computer there's also a **For you** button on the left, once Freetvarr has something to go on.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/for-you">
  <img src="../img/screenshot-for-you.png" alt="Part of the For you page: suggestions with the reason under each, then rows for Cooking, Reality, and Home and property" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

## Your first suggestions

Freetvarr needs five shows to work with. A show counts once you've recorded it, or watched at least 10 minutes of it. Until then the Home row is called **New this week**, with premieres and films from the guide.

To get there faster, open the For you page and find **Pick a few shows you like**. Press the ones you like, then **Done**.

## What's on the page {#the-for-you-page}

<a id="category-rows"></a>

The page starts with shows you already know. **Ready to watch** is what you've recorded and not seen yet, **Finish what you started** has more episodes of a show you've begun, and **Coming up from your shows** is the week ahead. **New seasons and returns** has shows that are coming back after a break.

Below those are new things to try. **You might like** is the general list, and there are rows for the kinds of show you watch most, such as **Cooking** or **Rugby league**. For films, look at **Movies worth recording tonight** and **Movies this week**. Around Christmas, Easter, Anzac Day and other occasions in your country, there's a row for the specials.

**Top rated series this week** uses scores from [TVmaze](https://www.tvmaze.com/), a TV database. **Top rated movies this week** needs a free [TMDB key](/guide/film-tv-info#tmdb-key).

You won't see every row every week. An empty one is left out.

## Better suggestions

Press **⋯** on a suggestion, or press and hold it on a phone:

- **More like this** brings up more shows of that sort.
- **Fewer like this** moves the show and others like it down the list, without hiding them. It wears off over a few months.
- **Why this?** tells you what the suggestion is based on.

### Hide what you don't want {#hide-what-you-dont-want}

In the same menu, **Hide this show** takes a show out of For you and the top of Home for 90 days. You can also hide a whole category, with **Hide cooking shows** for example. If you hide an occasion, such as Christmas, it's gone until next year.

To bring something back, go to Settings → WATCHING → For you → **Hidden shows and categories** and press **Show again**.

### Wrong categories {#change-categories}

If a show turns up in the wrong row:

1. Press **⋯** on the show and choose **Change categories**.
2. Pick a **Format**, then up to two **Topics**. For sport, pick the sport.
3. Press **Save**.

<!-- markdownlint-disable MD033 -->
<div class="phone-frames">
  <BrowserFrame phone label="freetvarr.lan/#/guide">
    <img src="../img/screenshot-change-categories.png" alt="Change categories on a phone, with Lifestyle chosen as the format and Cooking turned on as a topic" width="780" height="1688" loading="lazy">
  </BrowserFrame>
</div>
<!-- markdownlint-enable MD033 -->

To undo it, choose **Use automatic categories** in the same place. Films don't have categories, so you can't change theirs.

<a id="category-labeller"></a>

If a lot of shows are in the wrong rows, there's an optional paid service that sorts them more accurately: the [category labeller](/guide/film-tv-info#category-labeller).

## Settings {#for-you-settings}

These are in Settings → WATCHING → For you.

| Setting                      | What it's for                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------------- |
| **Show For you**             | Turns For you on or off everywhere.                                                      |
| **Films in other languages** | **All**, **A few** or **None** of the films first made in a language other than English. |
| **Categories**               | Turn off a kind of show, or an occasion, that you never want a row for.                  |
| **Pause history**            | Freetvarr stops noting what you watch until you turn it off.                             |

### Suggestion level

Leave this on **Auto**. Freetvarr tests your computer and picks the highest level it can run comfortably.

**Basic** compares genres, channels, times and the words in the programme descriptions. **Standard** and **Plus** also use a small language model that runs on your computer and matches descriptions by meaning, so they tend to do better. Freetvarr downloads the model from [Hugging Face](https://huggingface.co/) and keeps it in its config folder. The first download is part of the test, so it can happen on any level. It sends nothing about you or your shows, and it doesn't happen while **Show For you** is off.

With less than 400MB of memory free, **Auto** stays on Basic. If you've added memory since, press **Check again**.

## Viewing history

Freetvarr notes the live channels and recordings you watch, the programmes you open, what you set to record or cancel, and what you like or hide. It keeps this for up to two years in its own database on your computer. There's no tracking or analytics, and the history is never sent to an online service.

Show titles are, though, and some of them come from your history. To find genres, Freetvarr looks up titles on TVmaze and [Wikidata](https://www.wikidata.org/), and that's on unless you turn it off. The titles include shows you've recorded, watched or opened, along with everything in the week's TV guide. Only the titles are sent, with nothing to say which ones you watched or when.

To stop it, go to Settings → WATCHING → Film and TV info, turn off **Genres**, and press **Save settings**. You'll get rougher suggestions, no top rated series row, and fewer alternative titles in search.

The other switches on that page look up titles too:

- **Missing pictures**, **Ratings** and **Cast and crew** are also on from the start. Between them they ask TVmaze, Wikidata and Wikipedia, and [TMDB](https://www.themoviedb.org/) if you've added a key. They look up titles from the guide and from your recordings, [sometimes with the year or another detail](/guide/film-tv-info#what-gets-sent).
- **Reviews** asks TMDB, and only works with a key.
- The category labeller is off unless you add a key for it. It sends [details of the shows in the guide](/guide/film-tv-info#category-labeller) to a company called TypeSafe, but nothing about what you watch or record.

If you turn off every switch under **LOOK UP ONLINE** and don't use the category labeller, Freetvarr doesn't send show titles to any of these services. Freetvarr still downloads the TV guide and its pictures, but it asks for a region, a channel and a time, not for the shows you like.

If you use [Plex](/guide/plex#watched-state), Freetvarr also tells your own Plex server what you've watched and where you stopped. That's **Back to Plex** in Settings → RECORDING → Plex.

### Clear your history

> [!WARNING]<br>
> **Clear viewing history** also deletes your **More like this** and **Fewer like this** choices, and everything you've hidden. You can't undo it.

To start again, press **Clear** beside **Clear viewing history** in Settings → WATCHING → For you. Your recordings aren't touched.
