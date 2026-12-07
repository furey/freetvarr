---
title: TV guide
description: >-
  A 7-day programme guide in the browser: schedule and cancel recordings,
  record a series, and keep a watchlist of shows.
---

# TV guide

<!-- markdownlint-disable-next-line MD033 -->
<YouTubeVideo id="8CAIgknGnho" title="Record free-to-air TV from the Freetvarr TV guide" duration="2:35" />

The TV guide is a 7-day programme guide. Press a programme to record it, cancel it, record a whole [series](/guide/series), or add a show to your [watchlist](#watchlist) for when it airs. Freetvarr imports each recording into your library after [TVHeadend](https://tvheadend.org) records it.

The TV guide shows only the listings you loaded into TVHeadend. An [XMLTV](https://wiki.xmltv.org/) guide feed (a standard TV guide data file from a guide service) usually gives you seven days with episode numbers; [step 6](/guide/tvheadend-by-hand#_6-load-the-xmltv-guide) sets one up. Without one, you get what the broadcast carries: about a day, with little detail.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/guide">
  <img src="../img/screenshot-guide.png" alt="The TV guide" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

## The grid

Channels run down the page and time runs across. The TV guide opens at the current half hour.

- The **day chips** switch between today and the next six days. **Now** and **Tonight** jump within the day.
- **Zoom** has three levels, **S**, **M**, and **L**, that change the time scale. In a narrower window, **Zoom** shows **−** and **+** instead. **Images** shows a programme picture on each cell that is wide enough. Each browser remembers both.
- The **search** button searches all 7 days on the grid. It finds a show by nickname, initials, or a close spelling too, as [Search](/guide/home#search) does. Scheduled, Series, and For you results come first, in that order, as in Search. Each result shows its state when there is one, such as `Recording now`, `One-off recording scheduled`, `Recorded`, or `On watchlist`. When nothing matches, **Add to watchlist** lists the show for later. See [Watchlist](#watchlist).
- The **Channels** button opens the channel settings (see [Favourites](#favourites)).
- The `N scheduled` chip opens [Scheduled](/guide/recordings#scheduled). On a phone it shows only the number.
- A dot on a cell marks a scheduled recording, and a ring marks a recording now. A programme on your watchlist has its own dot; the legend names it **On watchlist**. On a tablet or computer the legend sits above the grid, on the right; on a phone it sits under the grid. Past programmes are dimmed, and programmes on air have a lighter cell.
- A line marks the current time.
- When favourites scroll out of view, a chip such as `↑ 3 favourites` appears. Press it to scroll back to the top.
- On the seventh day, a `Guide ends` label with the date marks where the guide stops.
- At zoom **L**, a movie has a `Movie` tag beside its start time when the cell is wide enough.
- Programmes that ended earlier today stay in the grid. TVHeadend drops a programme once it ends, but Freetvarr keeps its own copy.
- Hover over a programme, or tab to it, to see its full title, times, and synopsis.
- The **Filter** box narrows the grid to channels whose name contains what you type, or whose number starts with it. On a tablet or computer it sits beside **CHANNELS** above the grid, and the top corner of the grid shows how many channels match. On a phone it sits at the top of the channel column. Press **×** in the box, or the **×** in the count, to clear it. Type `film`, `movie`, `series`, or `one-off` to see only channels with that kind of programme on now or next; the list under the box also offers **Channels named** to match the word in channel names instead.
- Drag the edge of the channel column to make it wider or narrower. At its narrowest the column shows only the stars and channel logos. Each browser remembers the width.
- A dimmed channel with `OFF AIR` beside its name is not broadcasting right now: TVHeadend has switched off every service for it. The note clears by itself once TVHeadend sees the channel again, after a channel scan.
- Each channel in the channel settings shows `HD` or `SD` before its name, read from the TV service type that TVHeadend reports. Where TVHeadend reports no type, a name with `HD` in it (such as `9GemHD Sydney`) counts as HD. **Hide SD simulcasts** (see [Favourites](#favourites)) uses it to pair an SD channel with its HD twin. The pairing ignores spaces, punctuation, `HD`, and the word Channel, so `ABC TV` pairs with `ABCTV` and `Channel 9 Sydney` with `9HD Sydney`.
- While **Hide SD simulcasts** and **Hide SD channels** are both off, each channel logo shows a small `HD` or `SD` tag: in the grid, on Live TV, in the player, in the Multiview channel list, and on Home. While either setting is on, the tags are gone.

## After midnight

Each day's grid runs to 3am the next morning, so a late film stays on the same page. Programmes after midnight are dimmed, but they work like any other. While midnight is in view, a button with the next day's date opens that day at the same time of night.

## Recording a programme

Press a programme's cell to open its programme sheet. The top of the sheet shows the programme image, the title, a line with the season, episode number, and episode title, a line with the channel and time, and the synopsis. On a phone the sheet slides up from the bottom. On a wide screen it opens as a dialog. To close it, press the X on the image, press `Esc`, press outside it, or swipe it down on a phone. The image comes from the XMLTV guide feed (a TV guide fed only by the broadcast has none); see [Missing pictures](#missing-pictures) for what Freetvarr shows when the feed has no image.

Press **More info**, under the synopsis, for the programme's cast, crew, and details: the network or studio, the year it first aired or came out, its genres, its length, and its language. Freetvarr looks these up only when you press **More info**, and the section is closed each time you open a sheet. A row with no value is left out. When the lookup finds nothing, or [Cast and crew](#cast-and-crew) is off, the section shows the genre from the guide, or says that it found nothing.

While **Show For you** is on, the sheet also has **Hide this show** (**Hide this movie** for a movie) and, for a show with a category, **Hide** with its category, such as **Hide crime drama shows**. They do the same as the For you menu items; see [For you](/guide/for-you#the-for-you-page).

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/guide">
  <img src="../img/screenshot-programme.png" alt="The programme sheet of an upcoming Vera episode, with its image, title, episode and airing lines, synopsis, and More info, then a Recording card that holds This episode and Every episode, Start early, Finish late, and Advanced, then the Record button and the Hide this show item" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

Under **More info**, one card holds the recording settings. A switch at the top of the card picks what to do. One line under it says what **Record** does. The buttons come after the card, and the menu items (such as **Show in TV guide**) come last.

- **This episode** with **Record** schedules the single airing. For a movie the switch reads **This movie**, and for a programme that is not part of a series it reads **This showing**. **Start early** and **Finish late** pad the recording, 2 minutes before and 10 minutes after by default, because free-to-air broadcasts often run late.
- **Every episode** with **Record series** creates a series recording. A movie does not offer it. A confirmed one-off does not offer it either: a programme that you moved to One-offs, whose files are in the one-off folder, or that the TV guide lists as sport or news. A programme that is a one-off only because it airs fewer than 3 times in the week still offers it. **Keep** sets how many episodes to keep. **Any channel** records the show on whichever channel airs it. See [How a series recording works](/guide/series#how-a-series-recording-works).
- **Advanced**, the last row of the card, holds **Add to library**. It decides what Freetvarr does with the recording. With the switch off, the recording stays in TVHeadend only. With it on, **Record series** also creates the [series folder](/guide/series), so the episodes go to the TV library (the folder that holds your TV shows). The note under the switch says where the file goes: the series folder when one matches, or the movies folder for a film. Otherwise the import decides: an episode with a real season number, or a show recorded on more than one day, goes to the TV library in a show folder of its own, even without a series recording, and anything else goes to the one-off folder. See [Library](/guide/recordings#library). The default is in Settings → RECORDING → Media library. To change a folder later, open [Series rules](/guide/series).
- **Watch live** shows under **Record** when the programme is on air.
- **Watch from the start** shows when TVHeadend is recording the programme. It plays the recording from its first minute while it keeps recording. The line under it says the time it plays from.
- **Show in TV guide** shows when you open the sheet outside the TV guide. It opens the TV guide at that channel and time.
- A scheduled programme shows its status and **Cancel recording** in the card instead. For an episode of a series recording, the button reads **Skip this episode**: TVHeadend keeps the episode disabled, so the series recording does not schedule it again. To turn it back on, open the episode later and press **Record**.
- A programme that is recording now shows **Stop recording**. After `5` minutes or more, the part recorded so far stays and imports to your library; before `5` minutes, Freetvarr deletes it. The sheet says which applies, and a dialog asks you to confirm before the recording stops (**Stop recording**, or **Stop and delete** before `5` minutes).
- A programme with a series recording also shows **Cancel series**. See [Cancel a series recording](/guide/series#cancel-a-series-recording).

Many networks show the same programme on an SD channel and an HD channel, such as 7 Sydney and 7HD Sydney. If you press **Record** or **Record series** on the SD channel and the TV guide has the same programme at the same time on an HD channel, Freetvarr asks whether to record the HD channel instead. Your padding, episodes-to-keep, and **Add to library** choices carry over.

The same sheet opens from [Home](/guide/home), [For you](/guide/for-you), [Live TV](/guide/live-tv), [Search](/guide/home#search), and the [player](/guide/live-tv#record-from-the-player). It opens over the page you are on, and closing it leaves you there.

Freetvarr decides from the guide whether a programme is a movie, part of a series, or a one-off:

- **Movie**: it runs `75` minutes or more and has no season number, episode number, or episode title, and it airs no more than `4` times in the next 7 days. A programme the guide lists as a movie counts even when it airs more often. A long documentary special counts as a movie too. News and sport never count, unless the movie lookups for [For you](/guide/for-you) know the title as a film.
- **Series**: it has a season number, an episode number, or an episode title, or it airs `3` or more times in the next 7 days (a programme that meets the movie rule is a movie first), or [TVmaze](https://www.tvmaze.com) (a free online TV database) knows it as a TV show. A show with a series recording always counts as a series.
- **One-off**: anything else, such as a sports final or a short special.

When Freetvarr gets it wrong, the programme sheet has a link to correct it. A programme with no season, episode, or episode title that Freetvarr counts as a movie shows **Not a movie**. A programme of `75` minutes or more that is not news or sport, has no season, episode, or episode title, and that Freetvarr does not count as a movie, shows **This is a movie**. The same choice is in the **⋯** menus on Home and For you. The correction applies to every airing with that title. Settings → WATCHING → Film and TV info lists your corrections under **Movie corrections**, each with **Undo**.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/guide">
  <img src="../img/screenshot-programme-movie.png" alt="The programme sheet of The Last Samurai, with its image, title, airing line, synopsis, and More info, then a Recording card that holds Start early, Finish late, and Advanced, then the Record button and the Not a movie and Hide this film items" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

[Scheduled](/guide/recordings#scheduled) lists what will record: the recordings TVHeadend has scheduled, plus the episodes your series recordings will catch over the next 7 days. [Series rules](/guide/series) lists the series recordings themselves.

## Watchlist

**Add to watchlist** lists a show under **WATCHLIST** in [Scheduled](/guide/recordings#scheduled) when nothing in the next 7 days matches its title. Each time a programme with the same title is in the TV guide, the list shows when it next airs, with a number badge for new airings. Nothing records unless you turn on **Record when it appears**.

To add a show to your watchlist:

1. Search for the title in [Search](/guide/home#search) or in the search of the TV guide.
2. When nothing in the TV guide matches, press **Add “title” to watchlist** at the end of the results.
3. Check the title, and change it if you need to.
4. To record the show as soon as it is in the TV guide, turn on **Record when it appears**.
5. With the switch on, set **Start early** and **Finish late**. They start at `2m` and `10m`, the same as for **This episode** and **Every episode**.
6. Press the button. It reads **Add to watchlist** with the switch off, and **Record when it appears** with the switch on.

Freetvarr matches by title. Case, accents, and punctuation do not matter, so `Gogglebox` also matches `GOGGLEBOX`. A different title does not match: a watchlist entry for `Utopia` does not catch `Utopia: The Series`.

**Record when it appears** sets an any-channel series recording the first time the show is in the TV guide, with the padding you set. Freetvarr checks the TV guide every 15 minutes. To take a show off your watchlist, open **Scheduled**, then **WATCHLIST**, and press **Remove from watchlist**.

Freetvarr sends no push message or email; the list in Scheduled is your notice.

## Favourites

Press the star next to a channel to make it a favourite. Favourites sit at the top of the grid and of [Live TV](/guide/live-tv).

To reorder them on a tablet or computer:

1. Press **Edit order** at the right of the **Favourites** heading. In a narrow channel column it is an icon with two arrows.
2. Drag a favourite by its handle (three lines) to its new place. With the keyboard, tab to a handle, press Space, move it with the arrow keys, then press Space again.
3. Press **Done**, or press Esc.

**Edit order** shows when you have two or more favourites and the filter box is empty. On a phone, **Edit order** opens a list to reorder instead. You can also reorder favourites in the channel settings (the **Channels** button, below), or on the [Live TV](/guide/live-tv#in-freetvarr) page.

In Australia, the channel scan in setup starts you with five favourites: the HD channels of ABC, Seven, Nine, 10, and SBS, or the SD channel where a network has no HD channel. Setup does this only when you have no favourites, and only once. Remove or reorder them like any other favourite.

The **Channels** button (sliders) at the top right, next to search, opens the channel settings. Live TV has the same button in the same place. On a phone, the settings come first and the list follows. The settings are:

- **Favourites, shown first in this order**: remove a favourite, or press **Edit order** to reorder them.
- **Sort other channels by**: channel number or name.
- **Hide SD simulcasts**: hides an SD channel when its HD twin is in the lineup. SD-only channels stay.
- **Hide SD channels**: shows only HD channels. SD-only channels (for example 7flix) are hidden too. It applies to the grid, search, Live TV, and the channel list. Favourites are never hidden. While it is on, **Hide SD simulcasts** is on and locked, because it hides the same channels.
- **All channels**: turn a channel off to hide it. Favourites are always shown.
- **Listings**: fix the shows of a channel that has the wrong ones, or none. See [Channel listings](#channel-listings).

Press **Save** to apply the changes. Press **Cancel** to close without saving.

**Hide SD simulcasts** and **Hide SD channels** are also on the **Channels** page in [Settings](/guide/settings#watching). That page saves each change at once, and both places show the same setting.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/guide">
  <img src="../img/screenshot-channels.png" alt="The channel settings" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

## Channel listings

Each channel's shows come from one channel in the TV guide you set up, such as the Sydney guide chosen in the **Guide** step of the [setup](/guide/getting-started#_2-run-setup). Setup links each channel to a guide channel for you. If a channel shows the wrong shows, or none, pick a different guide channel for it:

1. In the TV guide, press **Channels** above the grid.
2. Press the pencil next to the channel (**Change guide source**). The row shows the current guide channel in a box you can type in.
3. Type part of the guide channel's name to find it (`7` finds Seven and 7two), then pick the one that matches. Guide channels with no shows in the guide are at the end of the list, marked `(no shows in this guide)`, and you cannot pick them. The arrow keys and `Enter` also work, and `Esc` closes the list. Press the tick (**Use this guide source**, or `Enter` with the list closed). Press the cross (**Keep the current guide source**, or `Esc`) to keep the current pick.
4. Press **Save** to save the new listings.

Each row shows the name of its guide channel, or `No listings`. A row you changed is marked until you press **Save**. Opening another channel's pencil drops an unconfirmed pick.

Pick **No listings** to remove a channel's shows. The channel's shows go at once. Two channels can use the same guide channel, such as `SBS ONE` and `SBS ONE HD`.

Freetvarr saves the pick in TVHeadend, removes the channel's old shows, and asks TVHeadend to load the TV guide again. The channel stays empty while TVHeadend downloads the guide. In the channel's row, after the current time, the TV guide shows `Loading the new listings. This can take a couple of minutes.` When the new shows are in TVHeadend, the TV guide shows them and the note goes.

Freetvarr also turns off TVHeadend's **Auto EPG channel** setting (EPG: electronic programme guide) for a channel you change. TVHeadend then does not add a guide channel to it again by name or number.

Shows that already ended stay in the TV guide under their old listings. A scheduled recording on the channel stays at its time, but no longer matches a guide programme.

If the pencils are missing, the TV guide is not set up yet. Open Settings → SYSTEM → Setup and press **Guide**.

A [series recording](/guide/series#how-a-series-recording-works) matches on title and channel. When you fix a channel's listings, that channel gets different programmes, so its series recordings can catch different episodes. Check [Scheduled](/guide/recordings#scheduled) after the change.

If saving the listings fails, the dialog says so on its own line. Your favourites and hidden channels are still saved.

## On a phone

The TV guide works in a phone browser, with **Now** and **Tonight** over the grid; the **S**, **M**, and **L** size buttons sit with the filters. To run it full-screen, [add Freetvarr to your Home Screen](/guide/getting-started#_4-save-it-as-an-app). In that Home Screen app, pull down from the top of a page to refresh it (see [Pull to refresh](/guide/syncs#pull-to-refresh)).

## Live TV page

The Live TV page lists every channel with what is on now and next, favourites first. See [Live TV](/guide/live-tv).

## Missing pictures

Some programmes in a guide feed have no image, or an image link that no longer works. Freetvarr then looks for a picture in this order:

1. Another airing of the same programme in the guide.
2. The show's background or poster in your [Plex](https://www.plex.tv) TV or movies library, matched by title.
3. The show's picture on TVmaze, matched by exact title.
4. With a [TMDB key](#tmdb-key), the film or show's backdrop or poster on [TMDB](https://www.themoviedb.org).
5. The lead picture of the film or show's English Wikipedia article.
6. A frame from a recording of the show: a still from about a quarter of the way into the newest recording. For a one-off, this step comes before the online steps.

For steps 4 and 5, Freetvarr finds the film or show on [Wikidata](https://www.wikidata.org) by exact title, then checks the match before it uses a picture: a year in the synopsis must match the release year, a cast list in the synopsis must name someone in the article, and otherwise names and words from the synopsis must appear in the article. A programme with no synopsis gets no picture from these steps. An episode never matches a film.

### Episode frames

Freetvarr takes a frame with [ffmpeg](https://ffmpeg.org/), which comes with the Docker image. It skips the padding at the start and end of the recording, and tries up to three points in the programme until it finds a frame that is not black, white, or a flat slate. It makes one frame at a time, at low priority, and deletes a frame when its recording is gone. An install without ffmpeg shows no frames.

Freetvarr keeps frames out of ad breaks. When [Ad removal](/guide/ad-removal) has scanned a recording, the frame comes from the middle of the longest part of the programme, at least 20 seconds from any ad break. For a series, Freetvarr uses the newest episode with an ad scan, then older episodes. While an ad scan is still to come, Freetvarr waits for it before it takes the frame. When a later scan finds that a frame came from an ad break, Freetvarr takes a new frame.

Without an ad scan, Freetvarr takes no frame from a recording, so the title shows its title card. The exceptions have no ads: a recording from an Australian ABC channel (ABC TV, ABC Kids/ABC Family, ABC Entertains, ABC NEWS), and a download in your Plex library, such as one from Sonarr or Radarr. To get frames for a series on another channel, turn on Ad removal for it.

A frame can show a moment from inside an episode, such as a contestant or who wins. To choose when Freetvarr uses frames, go to Settings → WATCHING → Film and TV info and, under **STILLS FROM RECORDINGS**, set **Use stills**:

- **Off**: no frames anywhere. A title or episode with no other picture shows its title card.
- **When nothing else** (the default): a frame only when no other picture is found. An episode shows the series picture first.
- **Before series picture**: an episode with no picture of its own shows its frame before the series picture.

While Freetvarr looks, the programme sheet shows a title card: the programme's name on a coloured background. The title card stays when no step finds a picture. A grid cell shows only its text until a step finds a picture, then the picture appears beside the text. With **Images** off, the grid does not ask for these pictures.

A lookup sends the programme title to TVmaze, Wikidata, and Wikipedia, and to TMDB when you add a key. Freetvarr keeps each answer for 30 days, or 7 days when there is no match. After 30 days, Freetvarr keeps showing the old answer while it asks again, for up to 6 months. When a service does not answer, Freetvarr keeps the answer it has, waits 10 minutes before it asks about that title again, and stops asking a service that keeps failing for up to 30 minutes. To turn the lookups off, go to Settings → WATCHING → Film and TV info and turn off **Missing pictures**.

### TMDB key

A free TMDB API key adds film and TV posters and backdrops, which are often sharper than the Wikipedia picture. It also adds film ratings and a line from a TMDB review on the programme sheet; see [Ratings and reviews](#ratings-and-reviews). To add one:

1. Sign up at [themoviedb.org](https://www.themoviedb.org/signup).
2. Open [TMDB API settings](https://www.themoviedb.org/settings/api) and request a free developer key. TMDB asks about your "application". You are using Freetvarr at home, so answer for that:

| Field               | What to enter                                                                |
| ------------------- | ---------------------------------------------------------------------------- |
| Application Name    | `Freetvarr (personal)`                                                       |
| Application URL     | `https://github.com/furey/freetvarr`                                         |
| Type of Use         | **Personal** or **Other**, whichever the list offers                         |
| Application Summary | `Personal use: posters and backdrops for my own Freetvarr TV guide at home.` |

   TMDB also asks for your name, email address, phone number, and street address before it shows the key.
3. TMDB shows two values: an **API Key** (32 letters and numbers) and an **API Read Access Token** (a much longer one). Either works in Freetvarr. Copy the **API Key**; it is shorter to paste.
4. In Freetvarr, go to Settings → WATCHING → Film and TV info and paste it into **TMDB API key (optional)** under **TMDB KEY**.
5. Press **Test key**, then **Save key**.

The key stays on the Freetvarr server; the browser never receives it. **Remove key** deletes it, and Freetvarr then makes no requests to TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB. Some show ratings and cast lists come from TVmaze.

## Ratings and reviews

The programme sheet can show a score, a classification, and a review line for a programme. Each loads after the sheet opens, so the sheet never waits for it.

- **Classification**: a badge such as `G`, `PG`, `M`, `MA15+`, or `R18+` on the bottom-right of the picture. It shows for every programme that has a classification. See [Classification](#classification).
- **Score**: a star and a score out of `10` on the bottom-left of the picture. Press the score to see the source (TMDB users with the number of votes, or TVmaze users) and a link that opens the programme on that site in a new tab. Press outside the card or `Esc` to close it.
- **Review line**: one sentence from a TMDB review, below the synopsis, with a **Read N reviews** link to the reviews on TMDB. Freetvarr picks a sentence that judges the programme and skips ones that give away the plot. It shows no reviewer name.

Scores and reviews appear only after you open a programme or a show. They never appear on the TV guide, Home, Live TV, or the Recordings library. The [For you](/guide/for-you) page shows a score on each **Top rated movies this week** card.

Only films and scripted, animated, documentary, and miniseries shows get a score or a review line. Reality, game shows, talk, news, sport, variety, panel shows, and lifestyle programmes never do. When no source gives a show's type, Freetvarr uses the guide genre: film and drama count; game show, news, and sport do not.

Films come from TMDB, which needs a [TMDB key](#tmdb-key). With a TMDB key, series come from TMDB first. Freetvarr uses a TMDB series only when the synopsis matches it, or when it comes from your country and its network matches a channel in your guide. When TMDB has no such match, or fewer than `50` votes for it, the score comes from TVmaze, which needs no key. Without a TMDB key, series scores come from TVmaze. Freetvarr matches a title with the same checks as [Missing pictures](#missing-pictures), and shows nothing when it is not sure of the match. A score from TMDB with fewer than `50` votes is hidden.

Freetvarr keeps each answer for 30 days, or 7 days when there is no match, and keeps showing an old answer while a service is down. When the site of a link does not answer, the score card shows no link. To turn these off, go to Settings → WATCHING → Film and TV info and turn off **Ratings** or **Reviews**. The **Cast and crew** switch is separate; see [Cast and crew](#cast-and-crew). **Reviews** is switched off and unavailable until you add a TMDB key. Each lookup sends the programme title to TVmaze or TMDB.

### Classification

A classification is the age label of a programme: `G`, `PG`, `M`, `MA15+`, `R18+`, `P`, `C`, or `AV15+`. It shows in these places:

- **Programme sheet**: on the picture, for any programme that has a label. When the broadcaster sends consumer advice, tap the badge (or point at it on a computer) to see it, such as `Language, violence`.
- **Show page**: in the header of a recorded show, with the label of the latest episode ([Recordings](/guide/recordings#show-pages)).
- **Live player**: when you tune in to a channel, and when a new programme starts on it, the label shows over the picture for 5 seconds. The label also shows in the programme info panel ([Live TV](/guide/live-tv#programme-info)). It does not show in the miniplayer or in Multiview.
- **Lists**: no list shows a label. TV guide cells, Live TV rows, and cards on Home, For you, and Recordings stay plain; open a programme or show to see its label.

Freetvarr reads each label from the XMLTV guide feed as it loads the feed. When the feed has no label for a programme, Freetvarr uses the age rating that TVHeadend holds for it, but only when that rating is `MA15+` or `R18+`. A programme with neither source has no label.

A recording keeps the label it had when it was recorded or imported. A recording made before Freetvarr `2.0.0` has no label. Its show page then shows the label of the show's next scheduled airing, or none.

### Cast and crew

The page of a recorded show lists its cast and crew; see [Recordings](/guide/recordings#about-and-cast-and-crew). **More info** in the [programme sheet](#recording-a-programme) and the [Info sheet](/guide/recordings#episode-menu) shows the same cast and crew. Freetvarr looks them up by the show title, so reality and game show hosts appear too.

- **Films with a TMDB key**: the cast with photos, the crew, and the details, from TMDB.
- **Films without a key**: the cast names, the characters, the crew, and the details, from [Wikidata](https://www.wikidata.org). Wikidata has no photos, so each person shows their initials, and a name links to the person's Wikipedia article. When two films share a title, Freetvarr uses the year or the cast named in the guide to pick one. When neither picks one film, the section shows no cast.
- **Series with a TMDB key**: the cast of the current season, the creators, and the executive producers, from TMDB, when TMDB has a confident match with a cast list (the same checks as [Ratings and reviews](#ratings-and-reviews)). Otherwise the cast and crew come from TVmaze.
- **Series without a key**: the cast and crew come from TVmaze.

Freetvarr keeps a copy of each photo on the server, so photos still show when TVmaze or TMDB is down. A name links to the person's TMDB, TVmaze, or Wikipedia page; when that site does not answer, the name has no link.

Each lookup sends the show title to TVmaze, TMDB, or Wikidata. To turn it off, go to Settings → WATCHING → Film and TV info and turn off **Cast and crew**. Freetvarr keeps each answer for 30 days, or 7 days when there is no match, and keeps showing an old answer while a service is down.

### Trailer

A film or a scripted series can have a trailer. The **Trailer** button is on the picture of the programme sheet, next to the score, and on the page of a recorded film or show. It needs a [TMDB key](#tmdb-key). Without a key, Freetvarr shows no trailer.

Freetvarr asks TMDB for the trailers of the exact film or show that it matched for [Ratings and reviews](#ratings-and-reviews). It never searches by title. It picks an official trailer in English or the original language before a teaser. For a film, it picks the newest trailer. For a series, it picks the oldest trailer, so a trailer for a later season does not give away the plot. When there is no trailer, there is no button.

The trailer plays from [YouTube](https://www.youtube.com) in the YouTube player, with the YouTube controls. **Open in YouTube** opens the same trailer on YouTube, or in the YouTube app on a phone. Some trailers can play only on YouTube itself. For these, Freetvarr shows a message and **Open in YouTube** in place of the player. When the programme has another trailer, **Trailer** then plays that one. A trailer pauses the Miniplayer, and the Miniplayer continues when the trailer closes.

There is no trailer in the [Apple TV app](/guide/tv-apps), or while a programme plays on a TV through Chromecast or AirPlay. Freetvarr keeps each trailer answer for 7 days, or 14 days when there is no trailer. The **Ratings** and **Reviews** switches also control trailers: when both are off, Freetvarr shows no trailer.

## Caching

Freetvarr keeps a copy of the TV guide for an hour and the recording state for 45 seconds, to limit the requests to TVHeadend. The TV guide fetches them again every 5 minutes while it is open, and when you come back to it after 1 minute or more. If TVHeadend stops answering, the TV guide shows its cached copy with the note `Showing the saved guide. TVHeadend did not answer, so Freetvarr tries again shortly.`, and updates when TVHeadend is back.
