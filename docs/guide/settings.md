---
title: Settings
description: >-
  Where to find each setting in Freetvarr, and what Reset deletes.
---

# Settings

The quickest way to a setting is **Search settings**, at the top of the Settings page. If you'd rather look it up, the links below go to the guide for each page.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/settings/storage">
  <img src="../img/screenshot-settings.png" alt="Settings, with the list of pages on the left and Media library open on the right" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

If a page has a **Save settings** button, your changes do nothing until you press it.

A dot on the Settings icon means [Health](/guide/doctor) has found a problem.

## About

| Page            | What's there                                                       |
| --------------- | ------------------------------------------------------------------ |
| About Freetvarr | Versions, licences, and where the programme information comes from |
| System diagram  | How your aerial, tuner, TVHeadend, Freetvarr and TV fit together   |

## Watching

| Page                                                  | What's there                                                                  |
| ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| [Playback](/guide/player#playback-settings)           | Start muted, play the next episode, and how many live streams can run at once |
| [Channels](/guide/tv-guide#favourites)                | Hide SD channels                                                              |
| [Guide](/guide/tv-guide#where-the-listings-come-from) | Where the TV listings come from                                               |
| [Film and TV info](/guide/film-tv-info)               | Pictures, ratings, cast, and wrongly labelled films                           |
| [For you](/guide/for-you#for-you-settings)            | Suggestions and viewing history                                               |
| [Watch on TV](/guide/tv-apps)                         | The login and addresses for apps on your TV                                   |

### What gets sent online {#look-up-online}

To find pictures, ratings, reviews, cast and genres, Freetvarr sends programme titles to [TVmaze](https://www.tvmaze.com/), [Wikidata](https://www.wikidata.org/) and Wikipedia, and to [TMDB](https://www.themoviedb.org/) if you've added a key for it. Each has its own switch under **LOOK UP ONLINE** in **Film and TV info**. Turn them all off and none of those titles are sent. The [category labeller](/guide/film-tv-info#category-labeller) is separate: it only sends titles to TypeSafe if you add a TypeSafe key.

Some other requests don't have your shows in them. Freetvarr downloads the TV guide, and a language model for [For you](/guide/for-you#suggestion-level). When you open **About Freetvarr**, your browser asks GitHub for the latest version. Chrome loads Google's Cast software if you use an `https` address. [Trailers](/guide/film-tv-info#trailer) play from YouTube, which can see the one you're watching.

### Guide

The **Guide** page chooses where your TV listings come from. It's explained in [Where the listings come from](/guide/tv-guide#where-the-listings-come-from).

## Recording

| Page                                                           | What's there                                                    |
| -------------------------------------------------------------- | --------------------------------------------------------------- |
| [Series rules](/guide/series)                                  | Every series you record, and its folder                         |
| [Title matches](/guide/series#title-matches)                   | Folders for recordings that aren't part of a series             |
| [Media library](/guide/configuration#the-two-recordings-paths) | Which recordings to import, and the folders they go to          |
| [Ad removal](/guide/ad-removal)                                | Find or cut the ads, and save as MKV                            |
| [Plex](/guide/plex)                                            | Your Plex server and libraries, and sharing what you've watched |
| [Sonarr and Radarr](/guide/sonarr-radarr)                      | Delete downloads through the app that made them                 |
| [Recording log](/guide/recordings#recording-log)               | Every finished recording and what happened to it                |

## System

| Page                                          | What's there                                                                       |
| --------------------------------------------- | ---------------------------------------------------------------------------------- |
| [Setup](/guide/getting-started#_2-run-setup)  | Change what you chose in setup, scan for channels again, or allow another hostname |
| [Health](/guide/doctor)                       | Problems, and how to fix them                                                      |
| [Activity](/guide/syncs)                      | What's running now, and past syncs                                                 |
| [Schedule](/guide/syncs#scheduled-and-manual) | Your time zone, and how often Freetvarr syncs                                      |
| [TVHeadend](/guide/tvheadend-by-hand)         | Its address and login, and a list of your tuners                                   |
| [Manage sign-in](/guide/sign-in)              | A password for Freetvarr, and an API key                                           |

## Reset Freetvarr {#reset}

A reset clears Freetvarr so you can start setup again from scratch. To change one part of it, use **Setup** instead.

> [!WARNING]<br>
> A reset can't be undone. It deletes:
>
> - Freetvarr's settings.
> - The list of your series and their folder settings.
> - The list of recordings, with what you've watched.
> - The sync history.
>
> Your video files stay on the disk, but Freetvarr no longer lists a recording unless TVHeadend still has its copy or Plex lists it.
>
> Any episodes TVHeadend still has are imported again. If you had cut the ads out of one, or saved it as MKV, you get a second copy with the ads in it. Originals kept after a cut (files that end in `.orig`) are no longer deleted after 7 days, so delete those yourself.

The recordings and settings in TVHeadend stay, and so do Freetvarr's sign-in password, its allowed hostnames, and the login it made for your TV apps. Your [viewing history](/guide/for-you#clear-your-history) and watchlist stay too, so clear the history first if you want it gone.

Your TMDB and TypeSafe keys are deleted. **Pause history** goes back to off, and the switches under [LOOK UP ONLINE](#look-up-online) go back to on.

1. Wait for any sync to finish.
2. Open Settings → DANGER ZONE → **Reset**.
3. Press **Reset Freetvarr**, then confirm.
