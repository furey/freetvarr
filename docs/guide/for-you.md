---
title: For you
description: >-
  Suggestions from the next week of the TV guide, made on your own computer from
  what you record and watch. How they work, how to tune them, and the
  For you settings.
---

# For you

**For you** suggests programmes from the next 7 days of the TV guide, based on what you record and watch. Freetvarr works out the suggestions on the computer that runs it. Your viewing history never leaves that computer.

Suggestions show in these places:

- The **For you** row on [Home](/guide/home#rows).
- A **For you** slide in the [highlights](/guide/home#highlights) on Home.
- The **For you** page. Press **See all**, the row title, or the last tile of the row on Home to open it. On a tablet or computer, **For you** in the rail (the menu down the left side; see [Navigation](/guide/home#navigation)) opens it too.

## The For you page

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/for-you">
  <img src="../img/screenshot-for-you.png" alt="The For you page, with suggestions and their reasons above the Cooking, Reality, and Home and property category rows" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

The page groups its suggestions under these headings, in this order, and leaves out any heading with nothing in it. Each heading shows up to 12 cards. A show appears under the first heading that fits it only.

- **Ready to watch**: one card for each show with recordings you have not watched yet. The card shows the oldest of those episodes. A recording counts as watched when you finish it in Freetvarr, or when [Plex](https://www.plex.tv) marks it watched.
- **Finish what you started**: shows you watched 1 to 3 episodes of in the last 60 days, with another episode this week. A watched recording that you deleted still counts as watched. The row leaves out a show whose series recording you stopped in the last 90 days, unless you recorded it again after that. It also leaves out a repeat from an older season than the newest one you watched or recorded, and an episode you already watched, when the guide gives season and episode numbers. Freetvarr compares seasons only when both are numbered the same way: a library that numbers seasons by year, such as `2024`, is not compared with a guide that numbers them `36`.
- **Coming up this week for you**, sorted by air time. Like **Finish what you started**, it leaves out a repeat from an older season and an episode you already watched.
- One seasonal row in the days around an occasion, such as **Christmas** or **Anzac Day**. See [Seasonal rows](#seasonal-rows).
- **New seasons and returning**.
- **Movies worth recording tonight**: films that start between 5pm and 3am, ranked by how well they fit what you watch and, with a [TMDB key](/guide/tv-guide#tmdb-key), by their user score on [TMDB](https://www.themoviedb.org) (The Movie Database, an online film database).
- **You might like**.
- Up to three category rows and one sport row, such as **Cooking**, **Home and property**, or **AFL**. See [Category rows](#category-rows).
- **Top rated series this week**: drama, comedy, animation, and documentary series in the next 7 days with a user score of 7 or more out of 10 on [TVmaze](https://www.tvmaze.com), a free online database of TV shows. A show must be popular enough on TVmaze for the score to count, and Freetvarr must be sure it found the right show: when two shows share a title, such as the US and UK versions of *Ghosts*, it shows no score. It needs no key. With **Ratings** or **Genres** off, the row is left out. Each card shows its TVmaze score, and the **TVmaze** link beside the heading opens TVmaze.
- **Top rated movies this week**: up to 10 films from the next 7 days with the best user scores on TMDB, weighted by the number of votes, so a film with a few high votes does not beat a film with thousands. It needs a [TMDB key](/guide/tv-guide#tmdb-key) and leaves out films you have watched or marked **Fewer like this**. Each card shows its TMDB score.
- **Movies for you**.
- **Premieres and movies this week**.

A suggestion you have already scheduled carries a `Recording` badge and goes to the end of its row. A programme on now carries a `LIVE` badge.

Press a card to act on it. What happens depends on the suggestion:

- **Ready to watch**: plays the episode. If the file does not play, it opens the [show page](/guide/recordings#show-pages).
- On now: plays the channel live.
- Already scheduled: opens the [show page](/guide/recordings#show-pages).
- A new season or a returning show: opens the [programme sheet](/guide/tv-guide#recording-a-programme) with **Every episode** picked.
- A premiere or a new show: opens the programme sheet with **Every episode** picked, or **This episode** for a movie.
- Anything else: opens the programme sheet with **This episode** picked (**This movie** for a movie, **This showing** for a one-off).

Press **⋯** on a card (or hold the card on a touch screen) for more choices:

- **Play**, **Watch live**, **Record this episode**, **Record series**, **Go to show**, and **Programme info**, where they apply. For a movie, the menu reads **Record this movie** and **Go to movie**, and has no **Record series**. For a one-off programme it reads **Record**, and a [confirmed one-off](/guide/tv-guide#recording-a-programme) has no **Record series**.
- **More like this**: tells Freetvarr that you like the show, so shows like it count for more.
- **Fewer like this**: lowers the show and the shows like it, by kind of show and by how close their descriptions are. The show is not hidden. The effect is strongest at first and halves every 60 days. A message says `You'll see fewer shows like this`; press **Undo** on it, or press **Fewer like this** again on the same card, to take it back.
- **Hide from Finish what you started**: on **Finish what you started** cards only. It takes the show out of that row until you watch an episode of it again. Only a real watch counts: at least a quarter of an episode. A short look does not bring the show back, and neither does anything you watch while **Pause history** is on. The show stays in the other rows, and Freetvarr does not count this as a dislike. A message says `This show is hidden from Finish what you started until you watch an episode`; press **Undo** on it to take it back.
- **Hide this show** (**Hide this movie** for a movie): hides it from For you and the Home highlights for 90 days.
- **Hide** with the kind of show, such as **Hide cooking shows** or **Hide Christmas shows**: on cards with a category only. It does the same as **Hide** in the row menu; see [Category rows](#category-rows) and [Seasonal rows](#seasonal-rows).
- **Not a movie** or **This is a movie**: corrects how Freetvarr lists the programme. See [TV guide](/guide/tv-guide#recording-a-programme).
- **Why this?**: lists the reasons for the suggestion, such as a genre you watched or a channel you often watch at that time.

The reason under a card names how you came to the show:

| Reason                                               | What it means                                                                                                                                                         |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Because you watched** a show                       | You watched at least `10` minutes, or a quarter, of an episode. Watching most of an episode counts most.                                                              |
| **Because you recorded** a show                      | You recorded it, or asked Freetvarr to record it.                                                                                                                     |
| **More like** a show                                 | You pressed **More like this** on it.                                                                                                                                 |
| **Because you like** a genre                         | Most of what you watched and recorded is in that genre.                                                                                                               |
| **Similar to** a show                                | Its description is close to a show you watched or recorded. The card names a show only when the match is strong, and only a film for a film or a series for a series. |
| **Like shows you watch** or **Like films you watch** | Its description is close to what you watch, but not close enough to name one show, and no other reason applies.                                                       |

Only time you spend watching counts: the Freetvarr page is on screen and the picture plays, with or without sound. A hidden tab or a paused picture does not count. In [Multiview](/guide/player#multiview) with more than one picture, a picture counts only when it has the sound or shows captions. Time on a live channel counts towards each programme by the minutes you watched of it. Opening a programme's details counts a little towards a show, but never gives a reason on its own.

## Category rows

A category row collects programmes of one kind that you record and watch a lot, such as cooking shows or police shows. Each show gets one format, such as **Reality** or **Drama**, up to two topics, such as **Cooking** or **Travel**, and the country it comes from. For example, a renovation competition is under **Reality** and **Home and property**. The country is stored for later releases and makes no row yet.

Freetvarr takes each label from the first source that has one, in this order:

1. Your own choice, from [Change categories](#change-categories).
2. With a TypeSafe key, the [category labeller](#category-labeller). When its result for a show has any category, Freetvarr uses the whole result: the format, the topics, the sport, and the country. When the result has none, the steps below decide. It is off without a key.
3. Without a TypeSafe key, in Australia and New Zealand only, a list of known free-to-air shows that comes with Freetvarr. It names the categories of about 600 shows that air in those countries. It is rebuilt before each minor release.
4. Genres from [TVmaze](https://www.tvmaze.com) and [Wikidata](https://www.wikidata.org). Freetvarr looks these up in the background. The lookups need no account or key. A lookup leaves out broadcast words at the start of a title, such as `Live:` or `New:`.
5. Words in the title, every guide category of the programme, and the genre code the channel sends. A sport that the guide category names comes before a sport word in the title.
6. At the Standard and Plus [suggestion levels](#suggestion-level), a match of the show's description to each topic. This gives a topic only, never a format, a sport, **Fishing**, or **Shopping**.

**Documentaries** needs a strong source: the known-shows list, a Wikidata documentary genre, or a guide category or genre code that says documentary. A TVmaze type of documentary alone is not enough. The category labeller can choose **Documentaries** by itself.

These are the categories:

- Formats, scripted: **Comedy**, **Drama**, **Crime drama**, **Soap operas**, and **Sci-fi and fantasy**.
- Formats, unscripted: **Reality**, **Quiz and game shows**, **Documentaries**, **Lifestyle**, **Talk shows**, and **Panel shows**. **Lifestyle** is for magazine shows that mix home, food, travel, or health, such as Better Homes and Gardens; a show about one subject, such as a cooking show, takes that topic only.
- Topics, in A to Z order: **Antiques**, **Business and money**, **Cooking**, **Dating**, **Engineering and machines**, **Entertainment news**, **Fishing**, **Gardening**, **Health**, **History**, **Home and property**, a row about life in your country (such as **Life in Australia** or **Life in the United Kingdom**), **Medical**, **Military and war**, **Motoring**, **Music and arts**, **Mystery and paranormal**, **Nature and animals**, **Police and rescue**, **Politics and current affairs**, **Science and technology**, **Travel**, and **True crime**. **Life in Australia** is for shows about Australian life and people, not for every show made in Australia. Freetvarr finds the country from the time zone in Settings → SYSTEM → **Schedule**.
- Sport: one row per sport, named by the sport, not by a league, in A to Z order: **American football**, **Australian rules**, **Baseball**, **Basketball**, **Combat sports** (with UFC and boxing), **Cricket**, **Cycling**, **Football (soccer)**, **Golf**, **Greyhound racing**, **Horse racing** (with harness racing), **Ice hockey**, **Motorsport**, **Netball**, **Rodeo** (with bull riding and campdrafting), **Rugby league**, **Rugby union**, **Surfing**, **Swimming** (with diving), and **Tennis**. Football is **Football (soccer)** in Australia, **Soccer** in the United States and Canada, and **Football** elsewhere. Leagues, competitions, and shows about a sport go in its row, so the NRL, the NRLW, and State of Origin are all **Rugby league**. A sport show goes in a sport row only when its title, its channel name, or its guide category names the sport. A sport show that names no sport, such as a general sports panel show, goes in no sport row.

When you watch more than one sport a lot, they share one row, **Sport this week**. News, kids' programmes, shopping, and religious programmes never get a row. Award nights, song contests, and concerts are shows under **Music and arts**, not films.

A category row shows when at least 4% of what you recorded and watched in the last few months is in that category, from at least three shows (one is enough for a sport), and at least four other programmes in that category air in the next 7 days. Recent viewing counts most. Recording an episode counts more than watching it. Watching counts more than opening its details. Each episode counts once, however many times it airs, and one show alone cannot make a category (except a sport). News bulletins do not count towards the share.

A category row leaves out the shows you already record or watch, as these show under the headings above it. A show appears in one row only. A category row is left out when most of its programmes are already under earlier headings. The sport row lists each match: live and upcoming matches first, then shows about the sport, such as magazine and panel shows, and replays, highlights, and classic matches last. It shows up to three airings of one title.

Press **⋯** beside the title of a category row or the sport row for these choices:

- **More** and the category, such as **More Cooking**: makes the category count half as much again towards its row. Press **Undo** on the message to take it back.
- **Hide** with the kind of show, such as **Hide cooking shows**: hides the row and those shows for 90 days. The message says `Cooking shows are hidden for 90 days`. After that, the category counts as before. Press **Undo** on the message to bring the row back, with any **More** you chose before. Pressing **More** later also brings the row back.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/for-you">
  <img src="../img/screenshot-for-you-row-menu.png" alt="The menu of the Cooking category row, with More Cooking and Hide cooking shows" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

On a card in a category row, **Hide** names that row's category, the same as the row menu. Elsewhere, such as on the Home hero and in the programme details, **Hide** names one category of the show: the sport, else the main topic, else the format. A show is left out of the category rows and the Home hero when any of its categories is hidden.

To turn a category off before it ever shows, or to turn a hidden category back on, open **Categories** in the [For you settings](#for-you-settings).

At the Basic [suggestion level](#suggestion-level), Freetvarr files shows by their titles and genres only, so you can get fewer category rows.

## Change categories

When Freetvarr files a show under the wrong categories, choose your own. Press **⋯** on a card in For you or on the Home hero, or **⋯** on the show page, and choose **Change categories**. Films have no categories, so the item does not show for a film.

<!-- markdownlint-disable MD033 -->
<div class="phone-frames">
  <BrowserFrame phone label="freetvarr.lan/#/guide">
    <img src="../img/screenshot-change-categories.png" alt="The Change categories sheet on a phone, with Lifestyle chosen under Format and Cooking turned on under Topics" width="780" height="1688" loading="lazy">
  </BrowserFrame>
</div>
<!-- markdownlint-enable MD033 -->

The sheet has these parts:

- **Format**: one format, in the groups **Scripted**, **Unscripted**, and **Other**. **Other** has **News**, **Kids**, **Sport**, and **None**. News and Kids make no row. A show that Freetvarr files under a sport, such as **Rugby league**, has the format **Sport**.
- **Topics**: up to two topics. When two are on, turning on a third turns off the one you turned on first.
- **Sport**: shows in place of **Topics** when the format is **Sport**. Choose one sport, such as **Cricket**; **Other sport** is last. The show then goes in that sport's row. Choose another format to take the show out of the sport rows; **Topics** comes back.
- **Origin**: the country the show comes from, and where Freetvarr found it, such as `Made in Australia (TVmaze)`. You cannot change it here.

Press **Save** to keep your choice. Your choice comes before every automatic source, and For you builds its rows again with it. The country still comes from the automatic sources. To go back to the categories Freetvarr chose, open the sheet again and press **Use automatic categories**.

## Category labeller

The category labeller is optional. With a TypeSafe key, Freetvarr uses [Jev](https://docs.typesafe.ai/introduction), a classification model from [TypeSafe](https://typesafe.ai), for more accurate show categories. Without a TypeSafe key, nothing changes: Freetvarr sends nothing to TypeSafe, and the categories come from the sources in [Category rows](#category-rows).

With a key, Freetvarr sends every show in the TV guide to Jev, except films and the shows whose categories you changed yourself. A Jev result can have any format, up to two topics, a sport, and the country the show comes from. With a key, Freetvarr does not use the known-shows list. Its own sources fill in only when a Jev result has no category, or before a show has a result. Your own choice in [Change categories](#change-categories) comes first. Freetvarr uses the sport in a Jev result only at a high probability; below it, the sport comes from the title, the channel, or the guide category, else the show goes under **Other sport**. A fishing show stays under **Fishing**.

Freetvarr sends shows after each guide load and after the nightly update. It sends each show once and keeps the result. It sends the show again when a new Freetvarr version changes the categories or the questions, when your country changes, and 30 days after a result with no category. Version `2.35.0` sends every show once, because it now keeps the probability of each label. It spends at most US$0.50 a day on TypeSafe, which covers about `3,500` shows, so the first run labels the whole guide in one go (about `1,300` shows, or about US$0.20, in a typical Australian guide week). The day runs from midnight to midnight in the server's time zone. When the day's limit is reached, it goes on after midnight.

For each show, Freetvarr sends:

- The title.
- One guide description, cut to `300` characters.
- One episode title.
- The guide genres and the genre code the channel sends.
- The names of the channels that show it.
- Your country, from the time zone.

Nothing about what you watch, record, or hide leaves Freetvarr. Freetvarr never sends viewing history, recordings, the Watchlist, or details of TVHeadend or Plex.

To add a key:

1. Sign up at the [TypeSafe console](https://console.typesafe.ai).
2. Open [API keys](https://console.typesafe.ai/keys) in the console and create a key. Copy it.
3. In Freetvarr, go to Settings → WATCHING → Film and TV info and paste it into **TypeSafe API key (optional)** under **CATEGORY LABELLER**.
4. Press **Save key**. Freetvarr checks the key with TypeSafe before it saves it. **Test key** checks a saved key again.

Under the key, Freetvarr shows how many shows have a Jev result, and why the last run stopped when it stopped early. Press **Remove key** to stop the labeller. Jev's labels stop counting at once; Freetvarr keeps them, so they count again if you add a key later.

TypeSafe bills the cost to your TypeSafe account, by the amount of text sent. TypeSafe is prepaid: you buy credit under **Billing** in the TypeSafe console, and you can turn on automatic recharge there to top up the credit when it runs low. In November 2026, with the `jev-1.13.0` model at US$0.042 per million tokens of text sent, a test on `419` Australian guide titles cost about US$0.014 for each `100` titles. Check the [TypeSafe models page](https://docs.typesafe.ai/models) for the current price.

When TypeSafe does not answer, Freetvarr tries again a few times, then waits `6` hours before it asks about that show again. After three failures in a row, it stops until the next run. When TypeSafe asks it to slow down, it asks about fewer shows at once and waits a few seconds (up to a minute), then speeds up again after a quiet minute. When TypeSafe asks it to slow down again and again within a few minutes, it waits an hour. When the TypeSafe account is out of credit, Freetvarr stops asking and tries one show again once a day; saving the key again tries at once, and categories from the other sources carry on meanwhile. When TypeSafe does not accept the key, Freetvarr stops asking, and [Health](/guide/doctor#guide-labeller) and the settings page say so. Pages, the guide, and For you never wait for the labeller.

## Seasonal rows

A seasonal row collects the programmes about an occasion in the days around it, such as Christmas specials in December. It does not depend on what you record and watch, so a new household gets it too. For you shows one seasonal row at most, under **Coming up this week for you**.

The occasions depend on the country of the time zone in Settings → SYSTEM → **Schedule**. With no known country, you get the occasions for all countries only.

The table lists the occasions in date order for Australia. Settings → WATCHING → For you → **Categories** lists them in date order for this year in your country, so some rows move: Father's Day comes in June in the United Kingdom and the United States, and in September in Australia and New Zealand.

| Occasion            | Countries                                                         | The row shows                                                                                                                 |
| ------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Waitangi Day**    | New Zealand                                                       | From 3 days before to 6 February                                                                                              |
| **Lunar New Year**  | All                                                               | From 5 days before to the day after                                                                                           |
| **Eid al-Fitr**     | All                                                               | From 5 days before to the second day of Eid                                                                                   |
| **Easter**          | All                                                               | From Palm Sunday to Easter Monday                                                                                             |
| **Anzac Day**       | Australia and New Zealand                                         | From 22 to 25 April                                                                                                           |
| **Mother's Day**    | Australia, New Zealand, the United Kingdom, and the United States | From 3 days before to the day. In the United Kingdom, the day is Mothering Sunday, three weeks before Easter Sunday           |
| **Fourth of July**  | The United States                                                 | From 1 to 4 July                                                                                                              |
| **NAIDOC Week**     | Australia                                                         | From the first Sunday in July to the next Sunday                                                                              |
| **Matariki**        | New Zealand                                                       | From 7 days before to the public holiday                                                                                      |
| **Father's Day**    | Australia, New Zealand, the United Kingdom, and the United States | From 3 days before to the day: the first Sunday in September in Australia and New Zealand, the third Sunday in June elsewhere |
| **Halloween**       | Australia, New Zealand, the United Kingdom, and the United States | From 24 to 31 October                                                                                                         |
| **Diwali**          | All                                                               | From 5 days before to the day after                                                                                           |
| **Bonfire Night**   | The United Kingdom                                                | From 1 to 5 November                                                                                                          |
| **Remembrance Day** | Australia, New Zealand, and the United Kingdom                    | From 3 days before to 11 November. In the United Kingdom, the day is Remembrance Sunday, the second Sunday in November        |
| **Thanksgiving**    | The United States                                                 | From 7 days before to the fourth Thursday in November                                                                         |
| **Hanukkah**        | All                                                               | From the evening before the first day, through the 8 days                                                                     |
| **Christmas**       | All                                                               | From 1 to 26 December                                                                                                         |
| **New Year's Eve**  | All                                                               | From 27 December to 1 January                                                                                                 |

Freetvarr works out most dates itself. The dates of Lunar New Year, Eid al-Fitr, Hanukkah, Diwali, and Matariki come from a table for 2026 to 2040.

Freetvarr checks each airing on its own, so a Christmas episode of a series counts and the other episodes do not. An airing counts when its title or episode title names the occasion, such as `Christmas` or `Santa`. An airing also counts when its description names the occasion with two different words, such as `Diwali` and `Deepavali`. The words `festival of lights` count as a second word for Diwali or Hanukkah, never on their own. At the Standard and Plus [suggestion levels](#suggestion-level), a description match must also be close in meaning to a short description of the occasion.

These never count:

- Programmes on shopping channels.
- Sport.
- News programmes whose description names the occasion.
- `Christmas in June`, `Christmas in July`, and `Easter Island`.
- Kids' programmes, for **Anzac Day**, **NAIDOC Week**, and **Remembrance Day** only.

The row needs at least four programmes from at least three shows, all on or before the last day of the row. It shows up to two airings of one show. It leaves out the shows in the rows above it, and the rows below it leave out its shows. When two occasions overlap, such as Hanukkah and Christmas, the row is for the occasion with the nearest date. If that occasion has too few programmes, the row is for the other.

Press **⋯** beside the title of a seasonal row for **Hide** with the occasion, such as **Hide Christmas shows**. The row then stays hidden until the next time the occasion comes round, and the message says `Christmas shows are hidden until next Christmas`. Press **Undo** on the message to bring the row back.

To turn an occasion off, or to turn a hidden occasion back on, open **Categories** in the [For you settings](#for-you-settings) and use the **Seasonal** group.

## Getting started

Freetvarr needs to know about at least five shows before it makes personal suggestions. A show counts once you have recorded it, watched at least `10` minutes of an episode, asked to record it, or pressed **More like this** on it. Until then:

- The Home row is called **New this week**, and lists premieres and films from the TV guide.
- The For you page asks you to **Pick a few shows you like** from this week's TV guide. This is optional. Press the posters you like, then **Done**. Press **Skip** to hide the question for a week.

## How it works

Freetvarr scores each programme in the next 7 days of the TV guide against what you have recorded and watched. It looks at:

- The genres of the shows you like. Freetvarr looks up the genres of each show on TVmaze and on [Wikidata](https://www.wikidata.org), a free online database.
- The channels and times of day you usually watch.
- Shows you watched part of and gave up on, which drop down the list.
- New seasons, returning shows, and premieres.
- At the Standard and Plus levels, what the programme descriptions say, compared with the descriptions of shows you like. See [Suggestion level](#suggestion-level).

Freetvarr updates the genres, the TVmaze series scores, and the description data once a night, between 2am and 6am, and soon after it starts if the last update is more than a day and a half old. The first start with no series scores saved also updates the series scores after a minute.

## For you settings

Open Settings → WATCHING → **For you**, or press the settings button at the top of the For you page.

<!-- markdownlint-disable MD033 -->
<BrowserFrame label="http://freetvarr.lan/#/settings/for-you">
  <img src="../img/screenshot-for-you-categories.png" alt="The Categories sheet in the For you settings, with a switch for each format under the Scripted and Unscripted headings" width="2560" height="1872" loading="lazy">
</BrowserFrame>
<!-- markdownlint-enable MD033 -->

| Setting                         | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Show For you**                | Turns For you on or off on Home, in the highlights, and on the For you page. On by default.                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Animate the For you icon**    | Plays a short sparkle animation on the For you icon in the menu once each time Freetvarr opens. On by default.                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Films in other languages**    | **All**, **A few** (the default: up to 2 in each row and 1 highlight), or **None** of the suggested films first made in a language other than English.                                                                                                                                                                                                                                                                                                                                                               |
| **Categories**                  | Lists every category in the groups **Formats** (under **Scripted** and **Unscripted**), **Topics** and **Sport** (each in A to Z order), and **Seasonal** (the occasions of your country, in date order through the year), each with a switch, on by default. The count shows how many are on. Turn one off to stop its row; its shows also stop counting towards the rows. A hidden category or occasion shows as off; turn it on to bring the row back.                                                            |
| **Hidden shows and categories** | Lists the categories you hid, such as **Fishing shows**, in the same order as **Categories**, then the shows you hid, newest first. Home and For you leave them out. Press **Show again** to get suggestions for them again. A show you marked **Fewer like this** before version `2.25.0` stays here until you press **Show again**. A show you hid from **Finish what you started** shows here as `The Block · Finish what you started`; only that row leaves it out, and **Show again** puts it back in that row. |
| **SUGGESTION LEVEL**            | **Auto**, **Basic**, **Standard**, or **Plus**. See [Suggestion level](#suggestion-level).                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Pause history**               | Stops Freetvarr noting what you watch, until you turn it off. **More like this**, **Fewer like this**, and **Hide** still count.                                                                                                                                                                                                                                                                                                                                                                                     |
| **Clear viewing history**       | Deletes your viewing history, including **More like this**, **Fewer like this**, and your hidden shows. Suggestions start again from new.                                                                                                                                                                                                                                                                                                                                                                            |

**Genres**, in Settings → WATCHING → **Film and TV info**, sends show titles to TVmaze and Wikidata to look up their genres, and, with **Ratings** on, asks TVmaze for the scores of the series it found. Nothing else is sent. It is on by default, and **Save settings** keeps a change. The same lookups also teach [search](/guide/home#search) other titles for your shows.

## Suggestion level

The suggestion level decides how much of the processor For you uses:

- **Basic** compares genres, channels, times, and the words in programme descriptions. It suits even a low-powered computer.
- **Standard** adds a small language model (a program that reads text for its meaning) that runs on your computer and compares what descriptions mean as well as their words, so matches are better. Freetvarr picks it when the nightly work takes under about five minutes.
- **Plus** uses a larger language model. It is slower, so Freetvarr picks it only when the nightly work with it takes under about two minutes.

**Auto**, the default, picks the level from a short test of your computer. The setting shows the result, such as `Standard, detected on this box`, and the reason, such as how many seconds a day the work would take. A computer with less than `400MB` of free memory stays at Basic. Press **Check again** to run the test again, for example after a hardware change. To choose a level yourself, press **Basic**, **Standard**, or **Plus**.

The first time it uses Standard or Plus, Freetvarr downloads the language model from [Hugging Face](https://huggingface.co) into its config folder (`${CONFIG_PATH}/freetvarr/models` on the host; `CONFIG_PATH` is set in the `.env`, see [Configuration](/guide/configuration#compose-environment)). After that it works offline.

## Viewing history

Freetvarr notes what you watch and record so For you can learn from it: live channels you watch, recordings you play, programmes whose details you open, recordings and series you schedule or cancel, and your **More like this**, **Fewer like this**, and **Hide** choices. The history stays on the computer that runs Freetvarr, in its database. **Pause history** and **Clear viewing history** in Settings → WATCHING → **For you** control it. **Pause history** still keeps your **More like this**, **Fewer like this**, and **Hide** choices. Freetvarr keeps cards it showed you for 30 days and everything else for up to two years.

Your viewing history never leaves that computer: the lookups send TVmaze and Wikidata show titles only, and Freetvarr has no tracking or analytics.
