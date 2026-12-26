import { ref, shallowRef, computed, onMounted, onUnmounted, watch } from '/vendor/vue.esm-browser.prod.js'
import { api, loadedBuild } from '/shared/api.js'
import { artFallbackStyle } from '/art-fallback.js'
import { ForYouOverlays, ForYouRows } from '/components/for-you-parts.js'
import { HomeHeroCarousel } from '/components/home-hero-carousel.js'
import { useLibraryActions } from '/components/library-actions.js'
import { openCategories } from '/components/categories-sheet.js'
import { ActionConfirm, DeleteConfirm, LibraryInfoSheet, LibraryMenuSheet, useLibraryToast } from '/components/library-menus.js'
import { MenuCard } from '/components/menu-card.js'
import { RecordingOptionsSheet } from '/components/recording-options-sheet.js'
import { HOME_HERO_URL, MOVIES_URL, currentCandidateTestOf, heroClockMsOf, heroSlidesOf, heroRecordingIdsOf, heroProgramIdsOf } from '/home-hero.js'
import {
  continueWatchingUrl,
  newRecordingsUrl,
  favouriteOnNowOf,
  tonightOf,
  tonightMetaOf,
  newCardMetaOf,
  onNowMetaOf,
  greetingFor,
  hasNothingRecorded,
  showHrefOf,
  splitClock,
} from '/home-feed.js'
import { FOR_YOU_HREF, FOR_YOU_URL, feedbackOf, homeRowOf, isScheduled, scheduledKeysOf, suggestionCountOf } from '/for-you.js'
import {
  dislikeItemOfSlide,
  guideMatchMenuOf,
  onNowMenuOf,
  programmeArtOf,
  programmeOfRecording,
  recordingNowMenuOf,
  scheduledMenuOf,
  showArtOf,
  skippedTextOf,
  slideLeadItemOf,
  withGoToShow,
  withLeadItem,
} from '/home-menus.js'
import { episodeById, episodeHeading, episodeMetaOf, recordingRowOf } from '/show-page.js'
import { shownProgrammeFieldsOf } from '/programme-match.js'
import { showKeyOf } from '/show-key.js'
import { changeProgrammeKind } from '/shared/programme-kind-session.js'
import { forYouHiddenKeys, sendFeedback, sendShown, useForYouActions } from '/shared/for-you-session.js'
import { warmImageFocus } from '/shared/image-focus.js'
import { episodePictureOf } from '/shared/artwork-stamps.js'
import { loadNowAll } from '/shared/channel-twins.js'
import { browserStorage } from '/shared/storage.js'
import { freshHomeOf, readHomeCache, writeHomeCache } from '/home-cache.js'
import { usePlaceholderTiming } from '/shared/placeholder-timing.js'
import { playRecording } from '/shared/playback-session.js'
import { watchLive, watchRecordingFromStart, liveChannelOf } from '/shared/live-session.js'
import { playback } from '/shared/player-shared.js'
import { recordingChangeTick, refreshAfterRecordingChange } from '/shared/recording-now.js'
import { useProgrammeSheet } from '/shared/programme-sheet-store.js'
import { now, tz, fmtClockTz } from '/shared/time.js'
import { toast } from '/shared/toast.js'

const FOCUS_WARM_ROW_ITEMS = 4
const HERO_REFRESH_MS = 60_000
const HERO_REBUILD_WAIT_MS = 5_000
const HERO_BUILDING_RETRY_MS = 3_000
const HOME_BUILD = loadedBuild || 'dev'

const EMPTY_HOME = {
  inProgress: [],
  newRecordings: [],
  nowEntries: [],
  upcoming: [],
  activeProgramIds: [],
  shows: [],
  watchlist: [],
  movies: [],
  forYouPayload: null,
  hero: { candidates: [] },
}

const HOME_REQUESTS = [
  { load: () => api('GET', continueWatchingUrl), pick: (r) => ({ inProgress: r.episodes ?? [] }) },
  { load: () => api('GET', newRecordingsUrl), pick: (r) => ({ newRecordings: r.episodes ?? [] }) },
  { load: loadNowAll, pick: (r) => ({ nowEntries: r.entries ?? [] }) },
  {
    load: () => api('GET', '/api/epg/state'),
    pick: (r) => ({ upcoming: r.upcomingRecordings ?? [], activeProgramIds: r.activeRecordingIds ?? [] }),
  },
  { load: () => api('GET', '/api/library/shows'), pick: (r) => ({ shows: r.shows ?? [] }) },
  { load: () => api('GET', '/api/watchlist'), pick: (r) => ({ watchlist: r.items ?? [] }) },
  { load: () => api('GET', MOVIES_URL), pick: (r) => ({ movies: r.episodes ?? [] }) },
  { load: () => api('GET', FOR_YOU_URL), pick: (r) => ({ forYouPayload: r ?? null }) },
]

const homeStore = shallowRef(null)
let latestLoadId = 0

const cachedHome = (nowMs) => {
  const home = homeStore.value ?? readHomeCache({ storage: browserStorage(), build: HOME_BUILD, nowMs })
  return home && freshHomeOf({ home, nowMs })
}

const keepHome = (home) => {
  homeStore.value = home
  writeHomeCache({ storage: browserStorage(), build: HOME_BUILD, home })
}

const fetchHome = async (previous) => {
  const [parts, hero] = await Promise.all([
    Promise.all(HOME_REQUESTS.map(({ load, pick }) => load().then(pick).catch(() => ({})))),
    fetchHero(),
  ])
  return {
    home: Object.assign({ ...(previous ?? EMPTY_HOME) }, ...parts, hero.part),
    heroBuilding: heroIsBuilding(hero.snapshot),
  }
}

const heroPartOf = (snapshot) => (snapshot && Array.isArray(snapshot.candidates) && !snapshot.building
  ? { hero: snapshot }
  : {})

const heroIsBuilding = (snapshot) => Boolean(snapshot?.building)

const fetchHero = async () => {
  const snapshot = await api('GET', HOME_HERO_URL).catch(() => null)
  return { snapshot, part: heroPartOf(snapshot) }
}

const heroSlidesFor = ({ home, nowMs }) => heroSlidesOf({
  candidates: home.hero?.candidates ?? [],
  isCurrent: currentCandidateTestOf({
    inProgress: home.inProgress,
    newEpisodes: home.newRecordings,
    movies: home.movies,
    upcoming: home.upcoming,
    activeProgramIds: home.activeProgramIds,
    hiddenKeys: forYouHiddenKeys.value,
  }),
  nowMs,
  timeZone: tz.value,
})

const countText = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`

const rowFocusWarmUrlsOf = (row) => row.slice(0, FOCUS_WARM_ROW_ITEMS).map((recording) => recording.image).filter(Boolean)

export const HomeView = {
  components: { ActionConfirm, DeleteConfirm, ForYouOverlays, ForYouRows, HomeHeroCarousel, LibraryInfoSheet, LibraryMenuSheet, MenuCard, RecordingOptionsSheet },
  template: `
    <div v-page-reveal :class="['ui-page', 'home-page', { 'is-placeholder-hidden': placeholderHidden }]">
      <page-header :title="greeting" subtitle="Here's what's happening." subtitle-short="" brand health-alert><template #below><guide-notice /><series-title-notice /></template></page-header>
      <template v-if="!settled">
        <section class="hero-carousel home-skeleton-hero" aria-hidden="true">
          <div class="hero-carousel-viewport">
            <div class="hero-carousel-stage">
              <div class="ui-hero hero-slide is-active">
                <div class="ui-hero-body hero-slide-body">
                  <div class="ui-hero-kicker"><span class="ui-skeleton is-text is-raised" style="--skeleton-w: 8em"></span></div>
                  <div class="ui-hero-title hero-slide-title"><span class="ui-skeleton is-text is-raised" style="--skeleton-w: 5.5em"></span></div>
                  <div class="ui-hero-meta"><span class="ui-skeleton is-text is-raised" style="--skeleton-w: 16em"></span></div>
                  <div class="ui-progress hero-slide-progress"></div>
                  <div class="ui-hero-actions hero-slide-actions">
                    <span class="ui-button ui-button-primary ui-skeleton is-raised home-skeleton-play"></span>
                    <span class="ui-button ui-button-secondary hero-slide-more ui-skeleton is-raised"></span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="hero-carousel-controls">
            <div class="hero-carousel-dots">
              <span v-for="n in 5" :key="n" :class="['hero-carousel-dot', { 'is-on': n === 1 }]"><i></i></span>
            </div>
          </div>
        </section>
        <section class="ui-section home-skeleton-row" aria-hidden="true">
          <div class="ui-row-header">
            <h2 class="ui-section-title"><span class="ui-skeleton is-text" style="--skeleton-w: 8em"></span></h2>
          </div>
          <div class="ui-scroller">
            <div v-for="n in 5" :key="n" class="ui-card menu-card">
              <span class="menu-card-hit">
                <span class="ui-card-art ui-skeleton"></span>
                <span class="ui-card-title"><span class="ui-skeleton is-text" style="--skeleton-w: 7em"></span></span>
                <span class="ui-card-meta"><span class="ui-skeleton is-text" style="--skeleton-w: 12em"></span></span>
              </span>
            </div>
          </div>
        </section>
      </template>
      <template v-else>
        <home-hero-carousel v-if="heroSlides.length" :slides="heroSlides" @action="runSlideAction" @menu="openSlideMenu" @open="openSlide" />

        <section v-if="newRecordingsRow.length" class="ui-section" aria-labelledby="home-new-title">
          <div class="ui-row-header">
            <h2 id="home-new-title" class="ui-section-title"><a href="#/recordings" class="ui-row-title-link">New recordings<chevron-glyph class="ui-row-chevron" /></a></h2>
            <a href="#/recordings" class="ui-row-link" tabindex="-1" aria-hidden="true">See all</a>
          </div>
          <div class="ui-scroller">
            <menu-card v-for="r in newRecordingsRow" :key="r.recordingId" class="ui-card" :href="showHref(r)"
              :label="newCardLabel(r)" :more-label="'More for ' + r.title" @menu="openEpisodeMenu(r)">
              <span class="ui-card-art ui-art-fallback" :style="fallbackStyleOf(r.title)">
                <programme-image :source="episodePictureOf(r)" :title="r.title" variant="info" />
                <span class="ui-art-badge ui-new-badge">NEW</span>
              </span>
              <span class="ui-card-title">{{ r.title }}</span>
              <span class="ui-card-meta">{{ newCardMeta(r) }}</span>
            </menu-card>
            <row-end-tile href="#/recordings" shape="card" :count-text="libraryCountText" />
          </div>
        </section>

        <section v-if="nothingRecorded" class="ui-empty" aria-label="Nothing recorded yet">
          <h2 class="ui-empty-title">Nothing recorded yet</h2>
          <p class="ui-empty-text">Find a show in the TV guide and record it. New recordings show up here.</p>
          <a href="#/guide" class="ui-button ui-button-primary">Find a show in the TV guide</a>
        </section>

        <section v-if="forYouRow" ref="forYouSection" class="ui-section home-for-you" aria-labelledby="home-for-you-title">
          <div class="ui-row-header">
            <h2 id="home-for-you-title" class="ui-section-title"><a :href="forYouHref" class="ui-row-title-link">{{ forYouRow.title }}<chevron-glyph class="ui-row-chevron" /></a></h2>
            <a :href="forYouHref" class="ui-row-link" tabindex="-1" aria-hidden="true">See all</a>
          </div>
          <for-you-rows :rows="[{ shape: 'card', items: forYouRow.items }]" :ctl="forYou" with-lead :end-href="forYouHref" :end-count-text="forYouCountText" />
        </section>

        <section v-if="onNow.length" class="ui-section" aria-labelledby="home-on-now-title">
          <div class="ui-row-header">
            <h2 id="home-on-now-title" class="ui-section-title"><a href="#/live" class="ui-row-title-link">On now<chevron-glyph class="ui-row-chevron" /></a></h2>
            <a href="#/live" class="ui-row-link" tabindex="-1" aria-hidden="true">Live TV</a>
          </div>
          <div class="ui-scroller">
            <menu-card v-for="item in onNow" :key="item.channel.id" class="ui-card home-on-now-card"
              :label="'Watch ' + item.channel.name + ' live, ' + item.program.title + ' on now'"
              :more-label="'More for ' + item.program.title" @open="watchChannel(item)" @menu="openOnNowMenu(item)">
              <span class="ui-card-art ui-art-fallback" :style="fallbackStyleOf(item.program.title)">
                <programme-image :event-id="item.program.has_image ? item.program.program_id : null"
                  :channel-id="item.channel.id" :has-logo="item.channel.hasLogo"
                  :title="item.program.title" variant="info" />
                <span class="ui-art-bar ui-progress is-live" role="progressbar" :aria-label="'Progress of ' + item.program.title"
                  :aria-valuenow="item.percent" aria-valuemin="0" aria-valuemax="100">
                  <span class="ui-progress-fill" :style="{ width: item.percent + '%' }"></span>
                </span>
              </span>
              <span class="home-on-now-text">
                <span class="home-on-now-logo"><channel-logo :channel-id="item.channel.id" :has-logo="item.channel.hasLogo" /><channel-twin-tag :channel-id="item.channel.id" /></span>
                <span class="home-on-now-lines">
                  <span class="ui-card-title">{{ item.program.title }}</span>
                  <span class="ui-card-meta">{{ onNowMetaOf({ item }) }}</span>
                </span>
              </span>
            </menu-card>
          </div>
        </section>

        <section v-if="tonight.length" class="ui-section" aria-labelledby="home-tonight-title">
          <div class="ui-row-header">
            <h2 id="home-tonight-title" class="ui-section-title"><a href="#/recordings/scheduled" class="ui-row-title-link">Recording tonight<chevron-glyph class="ui-row-chevron" /></a></h2>
            <a href="#/recordings/scheduled" class="ui-row-link" tabindex="-1" aria-hidden="true">Scheduled</a>
          </div>
          <ul class="home-tonight">
            <li v-for="item in tonight" :key="item.programId">
              <menu-card class="home-tonight-entry" href="#/recordings/scheduled" :more-label="'More for ' + item.name"
                @menu="openTonightMenu(item)">
                <span class="home-tonight-item">
                  <span class="home-tonight-time">
                    <span class="home-tonight-clock ui-tabular">{{ clockOf(item).time }}</span>
                    <span class="home-tonight-period">{{ clockOf(item).period }}</span>
                  </span>
                  <span class="home-tonight-text">
                    <span class="home-tonight-title">{{ item.name }}</span>
                    <span class="ui-meta">{{ tonightMeta(item) }}</span>
                  </span>
                </span>
              </menu-card>
            </li>
          </ul>
        </section>
      </template>
      <recording-options-sheet v-if="optionsShow" :open="optionsOpen" :show="optionsShow" @close="optionsOpen = false"
        @changed="load" @stopped="onOptionsStopped" @flash="showFlash" />
      <for-you-overlays :ctl="forYou" />
      <library-menu-sheet :open="Boolean(homeMenu)" :title="homeMenu?.title || ''" :subtitle="homeMenu?.subtitle || ''"
        :art-src="homeMenu?.art || ''" :groups="homeMenu?.groups || []" @close="homeMenu = null" @choose="chooseHomeAction" />
      <library-menu-sheet :open="Boolean(menuEpisode)" :title="menuEpisode ? episodeHeading(menuEpisode) : ''"
        :subtitle="episodeMenuSubtitle" :art-src="menuEpisode?.image || ''" :fallback-src="menuEpisode ? showArtOf(menuEpisode.title) : ''" :art-title="menuEpisode?.title || ''" :groups="episodeGroups" :busy="libraryBusy"
        :pending-key="libraryPendingKey" @close="closeEpisodeMenu" @choose="chooseEpisodeAction" />
      <library-info-sheet :open="Boolean(episodeInfo)" :info="episodeInfo" @close="closeEpisodeInfo" />
      <delete-confirm :request="deleteRequest" @cancel="cancelDelete" @done="onDeleted" />
      <action-confirm :request="actionRequest" @cancel="cancelAction" @done="onActionDone" />
    </div>
  `,
  setup() {
    homeStore.value = cachedHome(Date.now())
    const home = computed(() => homeStore.value ?? EMPTY_HOME)
    const newRecordings = computed(() => home.value.newRecordings)
    const shows = computed(() => home.value.shows)
    const nothingRecorded = computed(() => hasNothingRecorded(home.value))
    const forYouPayload = computed(() => home.value.forYouPayload)
    const nowEntries = computed(() => home.value.nowEntries)
    const upcoming = computed(() => home.value.upcoming)
    const activeProgramIds = computed(() => home.value.activeProgramIds)
    const loaded = computed(() => Boolean(homeStore.value))
    const placeholder = usePlaceholderTiming(computed(() => !loaded.value))
    const settled = computed(() => loaded.value && !placeholder.holding.value)
    const placeholderHidden = computed(() => !settled.value && !placeholder.showing.value)
    const optionsShow = ref(null)
    const optionsOpen = ref(false)

    const nowMs = computed(() => now.value.getTime())
    const greeting = computed(() => greetingFor({ nowMs: nowMs.value, timeZone: tz.value }))
    const onNow = computed(() => favouriteOnNowOf({ entries: nowEntries.value, nowMs: nowMs.value }))

    const scheduledKeys = computed(() => scheduledKeysOf(upcoming.value))
    const forYouRow = computed(() => homeRowOf({
      payload: forYouPayload.value,
      scheduledKeys: scheduledKeys.value,
      hiddenKeys: forYouHiddenKeys.value,
    }))
    const libraryCountText = computed(() => countText(shows.value.reduce((sum, show) => sum + (show.counts?.total ?? 0), 0), 'recording'))
    const forYouCountText = computed(() => countText(suggestionCountOf({
      payload: forYouPayload.value,
      scheduledKeys: scheduledKeys.value,
      hiddenKeys: forYouHiddenKeys.value,
    }), 'suggestion'))
    const heroClockMs = computed(() => heroClockMsOf({ candidates: home.value.hero?.candidates, nowMs: nowMs.value }))
    const heroSlides = computed(() => heroSlidesFor({ home: home.value, nowMs: heroClockMs.value }))
    const forYouSlide = computed(() => heroSlides.value.find((slide) => slide.type === 'for-you') ?? null)
    const heroRecordingIds = computed(() => heroRecordingIdsOf(heroSlides.value))
    const heroProgramIds = computed(() => heroProgramIdsOf(heroSlides.value))
    const newRecordingsRow = computed(() => newRecordings.value.filter((r) => !heroRecordingIds.value.has(r.recordingId)))
    const focusWarmUrls = computed(() => rowFocusWarmUrlsOf(newRecordingsRow.value).join('\n'))
    watch(focusWarmUrls, (joined) => { if (joined) warmImageFocus(joined.split('\n')) }, { immediate: true })
    const tonight = computed(() => tonightOf({
      upcoming: upcoming.value.filter((u) => !heroProgramIds.value.has(String(u.programId))),
      activeProgramIds: activeProgramIds.value,
      nowMs: nowMs.value,
      timeZone: tz.value,
    }))

    let heroTimer = null
    let heroRefreshTimer = null

    let unmounted = false

    const scheduleHeroRefresh = (ms) => {
      clearTimeout(heroTimer)
      if (unmounted) return
      heroTimer = setTimeout(refreshHero, ms)
    }

    const refreshHero = async () => {
      if (unmounted) return
      const loadId = latestLoadId
      const { snapshot, part } = await fetchHero()
      if (unmounted || loadId !== latestLoadId || !homeStore.value) return
      if (part.hero) keepHome({ ...homeStore.value, ...part })
      if (heroIsBuilding(snapshot)) scheduleHeroRefresh(HERO_BUILDING_RETRY_MS)
    }

    const load = async () => {
      const loadId = ++latestLoadId
      const { home: fresh, heroBuilding } = await fetchHome(homeStore.value)
      if (loadId !== latestLoadId) return
      keepHome(fresh)
      scheduleHeroRefresh(heroBuilding ? HERO_BUILDING_RETRY_MS : HERO_REBUILD_WAIT_MS)
    }

    const refreshHeroWhenVisible = () => { if (!document.hidden) refreshHero() }

    onMounted(() => {
      load()
      heroRefreshTimer = setInterval(refreshHeroWhenVisible, HERO_REFRESH_MS)
    })
    onUnmounted(() => {
      unmounted = true
      clearTimeout(heroTimer)
      clearInterval(heroRefreshTimer)
    })
    watch(recordingChangeTick, load)
    const stopWatchingPlayer = watch(() => playback.open, (open, wasOpen) => { if (wasOpen && !open) load() })
    onUnmounted(stopWatchingPlayer)

    const openRecordingOptions = async (showKey) => {
      try {
        optionsShow.value = await api('GET', `/api/library/shows/${encodeURIComponent(showKey)}`)
        optionsOpen.value = true
      } catch {
        window.location.hash = '#/recordings/scheduled'
      }
    }

    const onOptionsStopped = () => {
      optionsOpen.value = false
      load()
    }

    const { openProgramme, openUpcoming } = useProgrammeSheet()

    const openSlideProgramme = ({ target }, focus = '') => openProgramme({
      channelId: target.channel.id,
      channelHint: target.channel,
      programme: target.program,
      focus,
      dayOffset: target.dayOffset,
    })

    const SLIDE_ACTIONS = {
      play: ({ target }) => playRecording(recordingRowOf(target.episode)),
      'watch-live': (slide) => watchLive({ channel: slide.target.channel, nowTitle: slide.title }),
      'from-start': ({ target, title }) => watchRecordingFromStart({
        channel: target.channel,
        recording: target.recording,
        nowTitle: title,
      }),
      record: (slide) => openSlideProgramme(slide),
      'record-series': (slide) => openSlideProgramme(slide, 'series'),
      guide: (slide) => openSlideProgramme(slide),
      upcoming: ({ target }) => openUpcoming(target.upcoming),
      options: ({ target }) => openRecordingOptions(target.showKey),
      'programme-info': ({ target }) => openProgramme({
        channelId: target.recording.channelId,
        channelHint: target.channel,
        programme: programmeOfRecording(target.recording),
      }),
    }

    const homeMenu = ref(null)

    const chooseHomeAction = (key) => {
      const action = homeMenu.value?.actions[key]
      homeMenu.value = null
      action?.()
    }

    const goToShow = (showKey) => { window.location.hash = showHrefOf({ showKey }) }

    const skipUpcoming = async (upcoming) => {
      try {
        await api('POST', '/api/epg/cancel', {
          channel_id: upcoming.channelId,
          program_id: upcoming.programId,
          ...shownProgrammeFieldsOf(upcoming),
        })
        toast({ text: skippedTextOf(upcoming.name, hasRuleFor(showKeyOf(upcoming.name)) ? 'series' : upcoming.kind) })
        refreshAfterRecordingChange()
      } catch (err) {
        toast({ text: 'Could not skip that recording', detail: err.message, kind: 'error' })
      }
    }

    const hasRuleFor = (showKey) => shows.value.some((show) => show.key === showKey && show.rule)

    const libraryKindOf = (showKey) => shows.value.find((show) => show.key === showKey)?.kind ?? null

    const changeKindOf = (program) => changeProgrammeKind({ showKey: showKeyOf(program.title), title: program.title, kind: program.movieChoice })

    const scheduledMenu = ({ upcoming, subtitle }) => {
      const showKey = showKeyOf(upcoming.name)
      return {
        title: upcoming.name,
        subtitle,
        art: showArtOf(upcoming.name),
        groups: scheduledMenuOf({ hasRule: hasRuleFor(showKey), kind: upcoming.kind }),
        actions: {
          'programme-info': () => openUpcoming(upcoming),
          show: () => goToShow(showKey),
          options: () => openRecordingOptions(showKey),
          skip: () => skipUpcoming(upcoming),
        },
      }
    }

    const SLIDE_MENUS = {
      'on-now': (slide) => ({
        groups: onNowMenuOf({ channelName: slide.target.channel.name, seriesLink: Boolean(slide.target.program.series_link), kind: slide.target.program.kind, oneOffConfirmed: Boolean(slide.target.program.one_off_confirmed), movieChoice: slide.target.program.movieChoice, dislike: dislikeItemOfSlide(slide) }),
        actions: {
          'watch-live': () => SLIDE_ACTIONS['watch-live'](slide),
          'record-episode': () => openSlideProgramme(slide, 'episode'),
          'record-series': () => openSlideProgramme(slide, 'series'),
          'programme-info': () => openSlideProgramme(slide),
          'movie-kind': () => changeKindOf(slide.target.program),
          'not-interested': () => forYou.choose('not-interested', dislikeItemOfSlide(slide)),
          'hide-category': () => forYou.choose('hide-category', dislikeItemOfSlide(slide)),
          'change-categories': () => openCategories(slide.target.program.title),
        },
      }),
      recording: (slide) => {
        const { recording } = slide.target
        return {
          groups: recordingNowMenuOf({ channelName: recording.channelName, canStartOver: slide.primary.action === 'from-start', kind: recording.kind ?? libraryKindOf(showKeyOf(recording.title)) }),
          actions: {
            'from-start': () => SLIDE_ACTIONS['from-start'](slide),
            'watch-live': () => SLIDE_ACTIONS['watch-live'](slide),
            'programme-info': () => SLIDE_ACTIONS['programme-info'](slide),
            show: () => goToShow(showKeyOf(recording.title)),
          },
        }
      },
      upcoming: (slide) => scheduledMenu({ upcoming: slide.target.upcoming, subtitle: slide.metaShort }),
      watchlist: (slide) => ({
        groups: guideMatchMenuOf({ seriesLink: Boolean(slide.target.program.series_link), kind: slide.target.program.kind, oneOffConfirmed: Boolean(slide.target.program.one_off_confirmed), movieChoice: slide.target.program.movieChoice }),
        actions: {
          'record-episode': () => openSlideProgramme(slide, 'episode'),
          'record-series': () => openSlideProgramme(slide, 'series'),
          'programme-info': () => openSlideProgramme(slide),
          'movie-kind': () => changeKindOf(slide.target.program),
        },
      }),
    }

    const openSlideMenu = (slide) => {
      if (slide.type === 'for-you' || slide.type === 'top-rated') return forYou.openMenu(slide.target.item)
      if (slide.recordingId) return openEpisodeMenu({ showKey: slide.showKey, recordingId: slide.recordingId })
      const menu = SLIDE_MENUS[slide.type]?.(slide)
      if (!menu) return
      homeMenu.value = {
        title: slide.title,
        subtitle: slide.metaShort,
        art: slide.art.image,
        groups: withLeadItem({ groups: menu.groups, item: slideLeadItemOf(slide.secondary) }),
        actions: { 'secondary-link': () => { window.location.hash = slide.secondary.href }, ...menu.actions },
      }
    }

    const openOnNow = (item, focus = '') => openProgramme({
      channelId: item.channel.id,
      channelHint: item.channel,
      programme: { ...item.program, channelId: item.channel.id },
      focus,
    })

    const openOnNowMenu = (item) => {
      homeMenu.value = {
        title: item.program.title,
        subtitle: onNowMetaOf({ item }),
        art: programmeArtOf(item.program),
        groups: onNowMenuOf({ channelName: item.channel.name, seriesLink: Boolean(item.program.series_link), kind: item.program.kind, oneOffConfirmed: Boolean(item.program.one_off_confirmed), movieChoice: item.program.movieChoice }),
        actions: {
          'watch-live': () => watchChannel(item),
          'record-episode': () => openOnNow(item, 'episode'),
          'record-series': () => openOnNow(item, 'series'),
          'programme-info': () => openOnNow(item),
          'movie-kind': () => changeKindOf(item.program),
        },
      }
    }

    const openTonightMenu = (item) => {
      const clock = clockOf(item)
      homeMenu.value = scheduledMenu({ upcoming: item, subtitle: [`${clock.time}${clock.period}`, tonightMetaOf(item)].filter(Boolean).join(' · ') })
    }

    const episodeShow = ref(null)
    const { showToast, showFlash } = useLibraryToast()
    const library = useLibraryActions({
      show: episodeShow,
      reload: load,
      showToast,
      openOptions: () => openRecordingOptions(episodeShow.value.key),
      selectTip: '',
    })
    const episodeGroups = computed(() => withGoToShow(library.episodeGroups.value, episodeShow.value?.kind))
    const episodeMenuSubtitle = computed(() => {
      const episode = library.menuEpisode.value
      return episode ? [episodeShow.value?.title, episodeMetaOf({ episode, timeZone: tz.value })].filter(Boolean).join(' · ') : ''
    })

    const openEpisodeMenu = async (episode) => {
      try {
        const show = await api('GET', `/api/library/shows/${encodeURIComponent(episode.showKey)}`)
        const found = episodeById({ show, recordingId: episode.recordingId })
        if (!found) return goToShow(episode.showKey)
        episodeShow.value = show
        library.openEpisodeMenu(found)
      } catch {
        goToShow(episode.showKey)
      }
    }

    const chooseEpisodeAction = (key) => {
      if (key !== 'show') return library.chooseEpisodeAction(key)
      library.closeMenus()
      goToShow(episodeShow.value.key)
    }

    const openSlide = (slide) => {
      if (slide.open.href) {
        window.location.hash = slide.open.href
        return
      }
      SLIDE_ACTIONS[slide.open.action]?.(slide)
    }

    const runSlideAction = ({ slide, action }) => {
      if (slide.type === 'for-you') sendFeedback(feedbackOf({ kind: 'suggestion_accepted', item: slide.target.item, source: 'carousel' }))
      SLIDE_ACTIONS[action]?.(slide)
    }

    const forYou = useForYouActions({
      source: 'home',
      isScheduled: (item) => isScheduled({ item, scheduledKeys: scheduledKeys.value }),
      onChanged: load,
    })

    let forYouShownSent = false
    const reportForYouShown = () => {
      if (forYouShownSent || !forYouRow.value) return
      forYouShownSent = true
      sendShown({ items: forYouRow.value.items, source: 'home' })
      if (forYouSlide.value) sendShown({ items: [forYouSlide.value.target.item], source: 'carousel' })
    }
    const forYouSection = ref(null)
    let forYouObserver = null
    watch(forYouSection, (el) => {
      forYouObserver?.disconnect()
      if (!el || forYouShownSent) return
      if (!('IntersectionObserver' in window)) return reportForYouShown()
      forYouObserver = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        forYouObserver.disconnect()
        reportForYouShown()
      }, { threshold: 0.25 })
      forYouObserver.observe(el)
    })
    onUnmounted(() => forYouObserver?.disconnect())

    const watchChannel = (item) => watchLive({
      channel: liveChannelOf(item.channel),
      nowTitle: item.program.title || '',
    })

    const showHref = (episode) => showHrefOf(episode)
    const newCardMeta = (episode) => newCardMetaOf({ episode, nowMs: nowMs.value, timeZone: tz.value })
    const newCardLabel = (episode) => `${episode.title}, new recording, ${newCardMeta(episode)}`
    const clockOf = (item) => splitClock(fmtClockTz(item.startDate))
    const fallbackStyleOf = (title) => artFallbackStyle(title)

    return {
      showArtOf,
      episodePictureOf, loaded, settled, placeholderHidden, greeting, heroSlides, runSlideAction, nothingRecorded, newRecordingsRow, onNow, tonight,
      optionsShow, optionsOpen, load, onOptionsStopped, showFlash, watchChannel, showHref, newCardMeta, newCardLabel,
      clockOf, fallbackStyleOf, onNowMetaOf, tonightMeta: tonightMetaOf,
      forYou, forYouRow, forYouSection, forYouHref: FOR_YOU_HREF, libraryCountText, forYouCountText,
      homeMenu, chooseHomeAction, openSlideMenu, openSlide, openOnNowMenu, openTonightMenu, openEpisodeMenu, chooseEpisodeAction,
      episodeGroups, episodeMenuSubtitle, episodeHeading,
      menuEpisode: library.menuEpisode, libraryBusy: library.busy, libraryPendingKey: library.pendingKey,
      closeEpisodeMenu: library.closeMenus, episodeInfo: library.info, closeEpisodeInfo: () => { library.info.value = null },
      deleteRequest: library.deleteRequest, cancelDelete: library.cancelDelete, onDeleted: library.onDeleted,
      actionRequest: library.actionRequest, cancelAction: library.cancelAction, onActionDone: library.onActionDone,
    }
  },
}
