import crypto from 'node:crypto'
import { Worker } from 'node:worker_threads'

import { db, getSetting, setSetting } from './db.js'
import { getChannelPrefs, getGuideSnapshot, getRecordingState, onGuideLoaded } from './epg.js'
import { createClassificationLookup, createClassificationStore, guideCategoriesOf } from './classification-labels.js'
import { pickableShowsOf } from './for-you-pickable.js'
import {
  SETTINGS,
  currentEmbedder,
  currentTier,
  forYouEnabledFrom,
  loadVectors,
  probeIfStale,
  runEmbeddings,
  vectorsVersion,
} from './for-you-engine.js'
import { createGenreEnrichment, loadTitleGenres, yearOf } from './genre-enrichment.js'
import { createDisplayKinds } from './display-kind.js'
import { createEndedHistory } from './guide-history.js'
import { rememberKnownAsFromTvmaze, rememberKnownAsFromWikidata } from './search-aliases.js'
import { showKeyOf } from './web/show-key.js'
import { showTitleKey } from './show-artwork.js'
import { FILM_RATINGS_PREFIX, filmFactsByKeyOf, filmFactsForTitlesOf, otherLanguageChoiceFrom, tvmazeIdOf } from './top-rated.js'
import { createSeriesRatings, loadSeriesRatings, seriesRatingStamp, warmSeriesRatingsIfEmpty } from './series-ratings.js'
import { hiddenRowsOf, hiddenShowsOf, profileOf } from './for-you-profile.js'
import { SECTION_TITLES } from './for-you.js'
import { SPORT_ROW_KEY, SPORT_ROW_TITLE, CATEGORY_KINDS, createCategoryIndex, hiddenCategoriesOf, categoryChoicesOf, categoryMuteKeyOf, categorySettingsOf } from './for-you-categories.js'
import { hiddenOccasionsOf, isSeasonalKey, occasionOf, seasonalSettingsOf } from './for-you-occasions.js'
import { currentTimeZone } from './time-zone.js'
import { hasEpisodeDetails } from './episode-details.js'
import { countryForTimeZone } from './zone-countries.js'
import { eventRowOf } from './user-events.js'
import { flushUserEvents } from './user-events-log.js'
import { measureJob } from './event-loop-lag.js'
import { currentJob } from './activity.js'
import { createLabeller, labelledStampOf } from './labeller.js'
import { labellerCatalogueOf } from './labeller-catalogue.js'
import { labellerTitlesOf } from './labeller-titles.js'

const SAVED_RESULT_SETTING = 'for_you_saved_result'
const SAVED_RESULT_MAX_AGE_MS = 24 * 60 * 60 * 1000
export const SCORING_VERSION = 16

export const isForYouEnabled = async () => forYouEnabledFrom(await getSetting(SETTINGS.enabled))

export const getForYou = async ({ nowMs = Date.now() } = {}) => {
  await flushUserEvents().catch(() => {})
  const result = await forYouCache.get({ nowMs })
  tasteStore.note(result)
  return result
}

export const createTasteStore = ({ readHidden, peek = () => null }) => {
  let last = null
  const note = (result) => {
    if (result?.taste) last = result.taste
  }
  const current = async () => withHiddenNow({
    taste: last ?? peek()?.taste ?? null,
    hidden: await readHidden().catch(() => null),
  })
  return { note, current }
}

export const withHiddenNow = ({ taste, hidden }) => ({
  ...(taste ?? { titles: null, showAffinity: {}, categoryShares: {} }),
  hiddenShows: hidden ? [...new Set(hidden.shows)] : taste?.hiddenShows ?? [],
  hiddenCategories: hidden ? [...new Set(hidden.categories)] : taste?.hiddenCategories ?? [],
})

export const getCurrentTaste = () => tasteStore.current()

export const hiddenKeysOf = async ({ nowMs = Date.now() } = {}) => {
  const [hidden, off] = await Promise.all([getHiddenShows({ nowMs }), categoriesOffSetting()])
  return {
    shows: hidden.filter((entry) => !entry.category).map((entry) => entry.seriesKey),
    categories: [...hidden.filter((entry) => entry.category).map((entry) => entry.categoryKey), ...off],
  }
}

export const cachedForYouIds = () => forYouIdsOf(forYouCache.peek())

export const forYouIdsOf = (result) => new Set([result?.topPick, ...(result?.sections || []).flatMap((section) => section.items)]
  .filter(Boolean)
  .map((item) => String(item.id)))

export const warmForYou = async ({ nowMs = Date.now() } = {}) => {
  if (!(await isForYouEnabled())) return null
  return forYouCache.warm({ nowMs })
}

export const onForYouResult = (listener) => {
  forYouResultListeners.add(listener)
  return () => forYouResultListeners.delete(listener)
}

export const createForYouCache = ({ loadSnapshot, compute, onRefreshError = logRefreshError, store = null, onResult = () => {} }) => {
  let cached = null
  let computing = null
  let generation = 0
  let restored = false

  const restore = async () => {
    if (restored || !store) return
    restored = true
    const saved = await store.load().catch(() => null)
    if (saved && !cached) cached = { signature: null, result: saved }
  }

  let announced = null

  const announce = ({ result, fingerprint }) => {
    if (fingerprint === announced) return
    announced = fingerprint
    Promise.resolve().then(() => onResult(result)).catch(() => {})
  }

  const save = (result) => {
    if (!store) return
    store.save(result).catch(() => {})
  }

  const computeFor = ({ snapshot, signature, nowMs }) => {
    if (computing?.signature === signature && computing.generation === generation) return computing.promise
    const startedIn = generation
    const promise = compute({ snapshot, nowMs })
      .then((result) => {
        if (startedIn !== generation) return result
        cached = { signature, result }
        const fingerprint = resultFingerprintOf(result)
        save(result)
        announce({ result, fingerprint })
        return result
      })
      .finally(() => {
        if (computing?.promise === promise) computing = null
      })
    computing = { signature, generation, promise }
    return promise
  }

  let refreshing = null
  const refreshInBackground = ({ nowMs }) => {
    refreshing ??= loadSnapshot({ nowMs })
      .then((snapshot) => computeFor({ snapshot, signature: forYouSignatureOf({ stamps: snapshot.stamps, nowMs }), nowMs }))
      .catch(onRefreshError)
      .finally(() => { refreshing = null })
    return refreshing
  }

  const get = async ({ nowMs }) => {
    await restore()
    if (cached && cached.signature === null) {
      refreshInBackground({ nowMs })
      return cached.result
    }
    const snapshot = await loadSnapshot({ nowMs })
    const signature = forYouSignatureOf({ stamps: snapshot.stamps, nowMs })
    if (cached?.signature === signature) return cached.result
    if (!cached) return computeFor({ snapshot, signature, nowMs })
    if (!computing) computeFor({ snapshot, signature, nowMs }).catch(onRefreshError)
    return cached.result
  }

  const warm = async ({ nowMs }) => {
    await restore()
    if (cached || computing?.generation === generation) return null
    return refreshInBackground({ nowMs })
  }

  const peek = () => cached?.result ?? null

  const forget = () => {
    cached = null
    generation += 1
  }

  return { get, warm, peek, forget }
}

export const resultFingerprintOf = (result) => {
  if (!result) return null
  const { computeMs, explanations, ...shown } = result
  return hashOf(JSON.stringify(shown))
}

export const titleAliasesOf = (tags) => {
  const aliases = new Map()
  for (const tag of tags) {
    const mainKey = showKeyOf(tag.name)
    for (const variant of tag.titleVariants || []) {
      const variantKey = showKeyOf(variant)
      if (variantKey !== mainKey && !aliases.has(variantKey)) aliases.set(variantKey, mainKey)
    }
  }
  return aliases
}

export const forYouSignatureOf = ({ stamps, nowMs }) => JSON.stringify({ ...stamps, bucket: Math.floor(nowMs / BUCKET_MS) })

export const snapshotStampsOf = ({ guide, state, watchlist, events, recordings, guideGenres, embedderId, vectors, pinned, tier, filmRatings = null, seriesRatings = null, otherLanguageFilms = 'few', channelPrefs = null, timeZone = currentZone(), categoriesOff = [], labels = 0 }) => {
  const autorecs = (state?.seriesTags || []).map(({ seriesLinkId, channelId, enabled, match }) => ({ seriesLinkId, channelId, enabled, match }))
  const enabledTags = (state?.seriesTags || []).filter((tag) => tag.enabled !== false)
  const titleAliases = titleAliasesOf(enabledTags)
  const ruleKeys = new Set([
    ...enabledTags.map((tag) => showKeyOf(tag.name)),
    ...titleAliases.keys(),
    ...watchlist.filter((row) => row.mode === 'record').map((row) => showKeyOf(row.title)),
  ])
  const scheduledProgramIds = new Set([
    ...(state?.futureRecordings || []).map((recording) => String(recording.programId)),
    ...(state?.skippedProgramIds || []).map(String),
    ...(state?.repeatRecordings || []).map((recording) => String(recording.programId)),
  ])
  return {
    ruleKeys,
    titleAliases,
    scheduledProgramIds,
    autorecs,
    channelPrefs,
    stamps: {
      guide: guideVersionOf(guide),
      scheduled: hashOf([...scheduledProgramIds].sort().join(',')),
      rules: hashOf([...ruleKeys].sort().join(',')),
      autorecs: hashOf(JSON.stringify(autorecs)),
      channels: hashOf(JSON.stringify(channelPrefs)),
      lastEventId: Number(events?.lastId) || 0,
      events: Number(events?.count) || 0,
      recordings: recordingStampOf(recordings),
      guideGenres: Number(guideGenres?.count) || 0,
      vectors: `${embedderId}|${vectors}`,
      pinned: pinned.join(','),
      tier,
      filmRatings: `${Number(filmRatings?.count) || 0}:${Number(filmRatings?.latest) || 0}`,
      seriesRatings: `${Number(seriesRatings?.count) || 0}:${Number(seriesRatings?.latest) || 0}`,
      otherLanguageFilms,
      timeZone,
      categoriesOff: [...categoriesOff].sort().join(','),
      labels: String(labels ?? 0),
      scoring: SCORING_VERSION,
    },
  }
}

export const guideVersionOf = (guide) => {
  if (!guide) return null
  if (!guideVersions.has(guide)) {
    guideVersions.set(guide, hashOf(JSON.stringify([guide.channels || [], guide.programsByChannel || {}])))
  }
  return guideVersions.get(guide)
}

export const getPickable = async ({ nowMs = Date.now() } = {}) => {
  const [guide, genresByKey] = await Promise.all([getGuideSnapshot(), loadTitleGenres()])
  return pickableShowsOf({
    programmes: Object.values(guide.programsByChannel || {}).flat(),
    genresByKey,
    pinnedChannelIds: await pinnedChannelIds(),
    nowMs,
  })
}

export const titlesForKeys = async (keys) => {
  const guide = await getGuideSnapshot().catch(() => null)
  const titles = new Map()
  for (const programme of Object.values(guide?.programsByChannel || {}).flat()) {
    const key = showKeyOf(programme.title)
    if (keys.includes(key) && !titles.has(key)) titles.set(key, programme.title)
  }
  return titles
}

export const forgetForYouCache = () => forYouCache.forget()

export const categoryKnownKeys = async ({ nowMs = Date.now() } = {}) => {
  const [guide, history, events] = await Promise.all([
    getGuideSnapshot().catch(() => null),
    endedHistory.read({ nowMs }).catch(() => []),
    db('user_events').whereNotNull('series_key').distinct('series_key').catch(() => []),
  ])
  return knownKeysOf({
    programmes: Object.values(guide?.programsByChannel || {}).flat(),
    history: history.map((json) => JSON.parse(json)),
    seriesKeys: events.map((row) => row.series_key),
  })
}

export const knownKeysOf = ({ programmes = [], history = [], seriesKeys = [] }) => new Set([
  ...[...programmes, ...history].map((programme) => showKeyOf(programme.title)),
  ...seriesKeys.filter(Boolean),
])

export const getHiddenShows = async ({ nowMs = Date.now() } = {}) => {
  await flushUserEvents().catch(() => {})
  const [events, categoryEvents, rowEvents, recordings] = await Promise.all([
    db('user_events').whereIn('kind', HIDING_KINDS).orderBy('ts'),
    db('user_events').whereIn('kind', [...CATEGORY_KINDS]).orderBy('ts'),
    db('user_events').whereIn('kind', ROW_HIDING_KINDS).orderBy('ts'),
    db('recordings').select(...RECORDING_COLUMNS),
  ])
  const { mutes } = categoryChoicesOf(categoryEvents)
  const categories = hiddenCategoriesOf({ index: currentCategoryIndex(), mutes, nowMs })
  const occasions = hiddenOccasionsOf({ ...installPlace(), mutes, nowMs })
  const shows = hiddenShowsOf({ profile: profileOf({ events, nowMs }), nowMs }).sort((a, b) => b.hiddenAt - a.hiddenAt)
  const rows = rowEvents.some((event) => event.kind === 'row_hidden')
    ? hiddenRowsOf({ profile: profileOf({ events: rowEvents, recordings, nowMs }), rowTitles: SECTION_TITLES })
    : []
  return [...categories, ...occasions, ...shows, ...rows]
}

export const getCategorySettings = async ({ nowMs = Date.now() } = {}) => {
  await flushUserEvents().catch(() => {})
  const [events, off] = await Promise.all([db('user_events').whereIn('kind', [...CATEGORY_KINDS]).orderBy('ts'), categoriesOffSetting()])
  const { mutes } = categoryChoicesOf(events)
  return [
    ...categorySettingsOf({ index: currentCategoryIndex(), mutes, off: new Set(off), nowMs }),
    ...seasonalSettingsOf({ ...installPlace(), mutes, off: new Set(off), nowMs }),
  ]
}

export const setCategoryOn = async ({ key, on, nowMs = Date.now() }) => {
  const index = currentCategoryIndex()
  if (!isCategoryKey({ index, key, sportRow: false })) return { error: 'That category is not in the catalogue' }
  const off = new Set(await categoriesOffSetting())
  if (on) off.delete(key)
  else off.add(key)
  await setSetting(SETTINGS.categoriesOff, JSON.stringify([...off].sort()))
  const sport = index.groups.get(key)?.row === 'sport'
  if (on) await insertUnmutes({ index, keys: sport ? [key, SPORT_ROW_KEY] : [key], nowMs, source: 'settings' })
  forgetForYouCache()
  return { categories: await getCategorySettings({ nowMs }) }
}

const categoriesOffSetting = async () => {
  try {
    const keys = JSON.parse((await getSetting(SETTINGS.categoriesOff)) || '[]')
    return Array.isArray(keys) ? keys.map(String) : []
  } catch {
    return []
  }
}

const currentCategoryIndex = () => createCategoryIndex({ country: countryForTimeZone(currentTimeZone()) })

const installPlace = () => ({ country: countryForTimeZone(currentTimeZone()), timeZone: currentTimeZone() })

export const unhideShow = async ({ seriesKey, nowMs = Date.now() }) => {
  await flushUserEvents().catch(() => {})
  const latest = await db('user_events').whereIn('kind', HIDING_CHOICES).where({ series_key: seriesKey }).orderBy('ts', 'desc').first()
  const latestThumb = await db('user_events').whereIn('kind', THUMB_KINDS).where({ series_key: seriesKey }).orderBy('ts', 'desc').orderBy('id', 'desc').first()
  const kinds = latestThumb?.kind === 'thumb_down' ? ['not_interested_undo', 'thumb_clear'] : ['not_interested_undo']
  const ts = Math.max(nowMs, (latest?.ts ?? 0) + 1)
  await db('user_events').insert(kinds.map((kind) => eventRowOf({
    event: { kind, series_key: seriesKey, title: latest?.title ?? null, source: 'for-you', ts },
    nowMs,
  })))
  forgetForYouCache()
  return { ok: true, wasHidden: Boolean(latest) }
}

export const unmuteCategory = async ({ key, nowMs = Date.now() }) => {
  const index = currentCategoryIndex()
  if (!isCategoryKey({ index, key })) return { error: 'That category is not in the catalogue' }
  await flushUserEvents().catch(() => {})
  await insertUnmutes({ index, keys: [key], nowMs, source: 'for-you' })
  forgetForYouCache()
  return { ok: true }
}

const isCategoryKey = ({ index, key, sportRow = true }) => (index.groups.has(key) && (sportRow || index.groups.get(key).row !== 'none'))
  || (sportRow && key === SPORT_ROW_KEY)
  || (isSeasonalKey(key) && Boolean(occasionOf({ key, country: index.country })))

const insertUnmutes = ({ index, keys, nowMs, source }) => db('user_events').insert(keys.map((key) => eventRowOf({
  event: { kind: 'category_unmuted', series_key: categoryMuteKeyOf(key), title: index.groups.get(key)?.title ?? occasionOf({ key, country: index.country })?.title ?? SPORT_ROW_TITLE, source, ts: nowMs },
  nowMs,
})))

export const startForYou = ({ version, delayMs = STARTUP_DELAY_MS, warmDelayMs = WARM_DELAY_MS, ratingsDelayMs = RATINGS_WARM_DELAY_MS }) => {
  onGuideLoaded(() => warmForYou().catch((err) => console.warn(`[for-you] guide warm-up failed: ${err.message}`)))
  onGuideLoaded(() => labelAfterGuideLoad().catch((err) => console.warn(`[for-you] category labelling failed: ${err.message}`)))
  const warm = setTimeout(() => {
    isForYouEnabled()
      .then((enabled) => enabled && getForYou())
      .catch((err) => console.warn(`[for-you] warm-up failed: ${err.message}`))
  }, warmDelayMs)
  warm.unref?.()
  const timer = setTimeout(() => {
    afterStartup({ version }).catch((err) => console.warn(`[for-you] startup check failed: ${err.message}`))
  }, delayMs)
  timer.unref?.()
  const ratings = setTimeout(() => {
    warmSeriesRatings().catch((err) => console.warn(`[for-you] series scores warm-up failed: ${err.message}`))
  }, ratingsDelayMs)
  ratings.unref?.()
}

const labelAfterGuideLoad = async () => {
  if (!(await isForYouEnabled())) return { skipped: true }
  return labelGuideTitles()
}

export const warmSeriesRatings = async ({ nowMs = Date.now() } = {}) => {
  if (!(await isForYouEnabled())) return { skipped: true }
  return warmSeriesRatingsIfEmpty({ refresh: () => refreshSeriesRatings({ nowMs }) })
}

export const runForYouUpkeep = async ({ nowMs = Date.now(), force = false } = {}) => {
  if (upkeeping) return upkeeping
  if (!(await isForYouEnabled())) return { skipped: true }
  const last = Number(await getSetting(SETTINGS.upkeep)) || 0
  if (!force && !isUpkeepDue({ last, nowMs })) return { skipped: true }
  upkeeping = upkeepNow({ nowMs }).finally(() => { upkeeping = null })
  return upkeeping
}

export const isUpkeepDue = ({ last, nowMs, nightStart = NIGHT_START, nightEnd = NIGHT_END }) => {
  if (!last) return true
  if (nowMs - last > OVERDUE_MS) return true
  const hour = new Date(nowMs).getHours()
  const sameDay = new Date(last).toDateString() === new Date(nowMs).toDateString()
  return hour >= nightStart && hour < nightEnd && !sameDay
}

export const enrichGenres = async ({ nowMs = Date.now() } = {}) => {
  const [guide, recordings, events, pinned, recordsByKey] = await Promise.all([
    getGuideSnapshot(),
    db('recordings').select('title'),
    db('user_events').whereNotNull('title').distinct('title'),
    pinnedChannelIds(),
    loadTitleGenres().catch(() => new Map()),
  ])
  const pinnedSet = new Set(pinned)
  const programmes = Object.values(guide?.programsByChannel || {}).flat().filter((programme) => programme.end > nowMs)
  const kindOf = createDisplayKinds({ programmes, recordsByKey })
  const titles = [
    ...recordings.map((row) => ({ title: row.title, priority: 3 })),
    ...events.map((row) => ({ title: row.title, priority: 3 })),
    ...programmes.map((programme) => ({
      title: programme.title,
      movie: kindOf(programme) === 'movie',
      episodes: hasEpisodeDetails(programme),
      year: yearOf(programme),
      priority: (pinnedSet.has(String(programme.channel_id)) ? 1 : 0) + (isPrimeTime(programme.start) ? 1 : 0),
    })),
  ]
  return genreEnrichment.run({ titles })
}

export const labelGuideTitles = async ({ nowMs = Date.now() } = {}) => {
  if (!(await labeller.ready())) return { skipped: true }
  const [guide, recordsByKey, guideGenres] = await Promise.all([
    getGuideSnapshot(),
    loadTitleGenres().catch(() => new Map()),
    guideGenresOf({ nowMs }),
  ])
  const programmes = Object.values(guide?.programsByChannel || {}).flat().filter((programme) => programme.end > nowMs)
  const index = currentCategoryIndex()
  const titles = labellerTitlesOf({
    programmes,
    channels: guide?.channels || [],
    records: recordsByKey,
    guideGenres,
    index,
    kindOf: createDisplayKinds({ programmes, recordsByKey }),
  })
  return labeller.run({ titles, catalogue: labellerCatalogueOf(index) })
}

export const refreshSeriesRatings = async ({ nowMs = Date.now() } = {}) => {
  const [guide, recordsByKey] = await Promise.all([getGuideSnapshot(), loadTitleGenres().catch(() => new Map())])
  const titles = Object.values(guide?.programsByChannel || {}).flat()
    .filter((programme) => programme.end > nowMs && programme.start < nowMs + GUIDE_WINDOW_MS)
    .filter((programme) => tvmazeIdOf(recordsByKey.get(showKeyOf(programme.title))))
    .map((programme) => programme.title)
  return seriesRatingLookups.run({ titles })
}

const afterStartup = async ({ version }) => {
  if (!(await isForYouEnabled())) return
  await probeIfStale({ version })
  runForYouUpkeep({ force: true }).catch((err) => console.warn(`[for-you] upkeep failed: ${err.message}`))
}

const upkeepNow = async ({ nowMs }) => {
  await setSetting(SETTINGS.upkeep, String(nowMs))
  const embeddings = await runEmbeddings({ nowMs }).catch((err) => ({ ok: false, error: err.message }))
  const genres = await enrichGenres({ nowMs }).catch((err) => ({ error: err.message }))
  const labels = await labelGuideTitles({ nowMs }).catch((err) => ({ error: err.message }))
  const ratings = await refreshSeriesRatings({ nowMs }).catch((err) => ({ error: err.message }))
  return { embeddings, genres, labels, ratings }
}

const loadSnapshot = async () => {
  const [guide, state, watchlist, events, recordings, guideGenres, tier, embedder, pinned, filmRatings, seriesRatings, otherLanguageFilms, channelPrefs, categoriesOff, labels] = await Promise.all([
    getGuideSnapshot(),
    getRecordingState().catch(() => null),
    db('watchlist').select('title', 'mode'),
    db('user_events').first(db.raw('count(*) as count'), db.raw('max(id) as lastId')),
    db('recordings').first(...RECORDING_STAMP_COLUMNS.map((column) => db.raw(column))),
    db('title_genres').first(db.raw('count(*) as count')).catch(() => null),
    currentTier(),
    currentEmbedder(),
    pinnedChannelIds(),
    filmRatingRows().first(db.raw('count(*) as count'), db.raw('max(expires_at) as latest')).catch(() => null),
    seriesRatingStamp(),
    currentOtherLanguageFilms(),
    getChannelPrefs().catch(() => null),
    categoriesOffSetting(),
    labelledStampOf().catch(() => '0'),
  ])
  const vectors = vectorsVersion()
  return {
    guide,
    embedder,
    pinned,
    tier: tier.tier,
    vectors,
    otherLanguageFilms,
    categoriesOff,
    ...snapshotStampsOf({ guide, state, watchlist, events, recordings, guideGenres, embedderId: embedder?.id, vectors, pinned, tier: tier.tier, filmRatings, seriesRatings, otherLanguageFilms, channelPrefs, categoriesOff, labels }),
  }
}

const computeForYou = async ({ snapshot, nowMs }) => {
  const job = currentJob()
  job?.step('Read history and recordings')
  const [events, recordings, genresByKey, history, vectorsByHash, filmRatings, seriesRatings, guideGenres] = await Promise.all([
    db('user_events').orderBy('id'),
    db('recordings').select(...RECORDING_COLUMNS),
    loadTitleGenres(),
    endedHistory.read({ nowMs }).catch(() => []),
    snapshot.embedder ? loadVectors(snapshot.embedder.id) : null,
    filmRatingRows().select('lookup_key', 'found_json').catch(() => []),
    loadSeriesRatings(),
    guideGenresOf({ nowMs }),
  ])
  const guide = {
    programmes: Object.values(snapshot.guide.programsByChannel || {}).flat(),
    channels: snapshot.guide.channels || [],
  }
  const request = {
    guideVersion: snapshot.stamps.guide,
    vectorsKey: `${snapshot.embedder?.id}|${snapshot.vectors}`,
    inputs: {
      nowMs,
      limit: CACHED_LIMIT,
      history,
      events,
      recordings,
      scheduledProgramIds: snapshot.scheduledProgramIds,
      ruleKeys: snapshot.ruleKeys,
      titleAliases: snapshot.titleAliases,
      autorecs: snapshot.autorecs,
      channelPrefs: snapshot.channelPrefs,
      genresByKey,
      pinnedChannelIds: snapshot.pinned,
      tier: snapshot.tier,
      filmFacts: filmFactsForTitlesOf({
        titles: new Set(guide.programmes.map((programme) => programme.title)),
        factsByKey: filmFactsByKeyOf(filmRatings),
        keyOf: showTitleKey,
      }),
      otherLanguageFilms: snapshot.otherLanguageFilms,
      seriesRatings,
      guideGenres,
      categoriesOff: snapshot.categoriesOff ?? [],
    },
  }
  job?.step('Score programmes').fact('Programmes', guide.programmes.length).fact('Events', events.length)
  const started = Date.now()
  const built = await forYouWorker.build({ guide, vectorsByHash, request })
    .catch((err) => (err.code === WORKER_TIMED_OUT ? Promise.reject(err) : forYouWorker.build({ guide, vectorsByHash, request })))
  job?.step('Add classifications')
  const result = await withClassifications({ result: built.result, programmes: guide.programmes, channels: guide.channels })
  result.computeMs = Date.now() - started
  return withLazyExplanations({ result, explanationsJson: built.explanationsJson })
}

export const createForYouWorker = ({ url, timeoutMs, createWorker = (workerUrl) => new Worker(workerUrl), zoneOf = currentZone } = {}) => {
  const pending = new Map()
  let worker = null
  let startedZone = null
  let sent = {}
  let nextId = 0

  const settle = ({ id, error, ...reply }) => {
    const waiter = pending.get(id)
    pending.delete(id)
    clearTimeout(waiter?.timer)
    if (!pending.size) worker?.unref()
    if (error) sent = {}
    if (error) waiter?.reject(new Error(error))
    else waiter?.resolve(reply)
  }

  const stop = (err) => {
    worker = null
    sent = {}
    for (const waiter of pending.values()) {
      clearTimeout(waiter.timer)
      waiter.reject(err)
    }
    pending.clear()
  }

  const restart = (err = new Error('For you worker restarted')) => {
    const old = worker
    stop(err)
    old?.terminate()?.catch?.(() => {})
  }

  const timedOut = (id) => {
    if (!pending.has(id)) return
    restart(Object.assign(new Error('For you worker timed out'), { code: WORKER_TIMED_OUT }))
  }

  const start = () => {
    const started = createWorker(url ?? WORKER_URL)
    startedZone = zoneOf()
    started.on('message', settle)
    started.on('error', stop)
    started.on('exit', () => {
      if (worker === started) stop(new Error('For you worker stopped'))
    })
    worker = started
    sent = {}
    return started
  }

  const build = async ({ guide, vectorsByHash, request }) => {
    if (worker && startedZone !== zoneOf()) restart()
    const target = worker ?? start()
    const message = {
      ...request,
      ...(sent.guideVersion !== request.guideVersion && { guide }),
      ...(sent.vectorsKey !== request.vectorsKey && { vectorsByHash }),
    }
    sent = { guideVersion: request.guideVersion, vectorsKey: request.vectorsKey }
    const id = ++nextId
    target.ref()
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => timedOut(id), timeoutMs ?? WORKER_TIMEOUT_MS)
      pending.set(id, { resolve, reject, timer })
      target.postMessage({ id, request: message })
    })
  }

  const close = () => worker?.terminate()

  return { build, close, restart }
}

export const createSavedResultStore = ({ read = getSetting, write = setSetting, now = Date.now, maxAgeMs = SAVED_RESULT_MAX_AGE_MS, scoring = SCORING_VERSION } = {}) => ({
  load: async () => {
    const saved = JSON.parse((await read(SAVED_RESULT_SETTING)) || 'null')
    if (!saved?.result || !(now() - saved.savedAt < maxAgeMs) || saved.scoring !== scoring) return null
    return withLazyExplanations({ result: saved.result, explanationsJson: saved.explanationsJson || '[]' })
  },
  save: (result) => write(SAVED_RESULT_SETTING, JSON.stringify({
    savedAt: now(),
    scoring,
    result,
    explanationsJson: JSON.stringify([...(result.explanations || new Map())]),
  })),
})

const withLazyExplanations = ({ result, explanationsJson }) => {
  let explanations = null
  return Object.defineProperty(result, 'explanations', {
    get: () => {
      explanations ??= new Map(JSON.parse(explanationsJson))
      return explanations
    },
  })
}

const hashOf = (text) => crypto.createHash('sha1').update(text).digest('hex')

const logRefreshError = (err) => console.warn(`[for-you] refresh failed: ${err.message}`)

export const withClassifications = async ({ result, programmes, channels = [], store = classificationStore }) => {
  const items = [result.topPick, ...result.sections.flatMap((section) => section.items)].filter(Boolean)
  const wanted = new Set(items.map((item) => item.programmeKey))
  const ratingByKey = new Map(programmes
    .map((programme) => [`${programme.channel_id}:${programme.start}`, programme.rating])
    .filter(([key]) => wanted.has(key)))
  const sourceOf = (item) => ({ title: item.title, start: item.start, channelId: item.channelId, rating: ratingByKey.get(item.programmeKey) })
  const classificationOf = await createClassificationLookup({ programmes: items.map(sourceOf), store, channels })
  const classified = (item) => item && { ...item, classification: classificationOf(sourceOf(item)) }
  return {
    ...result,
    topPick: classified(result.topPick),
    sections: result.sections.map((section) => ({ ...section, items: section.items.map(classified) })),
  }
}

export const currentOtherLanguageFilms = async () => otherLanguageChoiceFrom(await getSetting(SETTINGS.otherLanguageFilms).catch(() => null))

export const guideGenresOf = async ({ nowMs, database = db }) => {
  const rows = await database('programme_categories')
    .where('start_ms', '>', nowMs - GUIDE_CATEGORY_LOOKBACK_MS)
    .distinct('title_key', 'category')
    .catch(() => [])
  const byTitle = new Map()
  for (const row of rows) {
    if (!byTitle.has(row.title_key)) byTitle.set(row.title_key, [])
    for (const category of guideCategoriesOf(row.category)) if (!byTitle.get(row.title_key).includes(category)) byTitle.get(row.title_key).push(category)
  }
  return byTitle
}

const filmRatingRows = () => db('programme_ratings').where('lookup_key', 'like', `${FILM_RATINGS_PREFIX}%`).whereNot('found_json', 'null')

const recordingStampOf = (recordings) => RECORDING_STAMP_FIELDS.map((field) => recordings?.[field] ?? '').join(':')

const pinnedChannelIds = async () => {
  try {
    const ids = JSON.parse((await getSetting('epg_pinned_channels')) || '[]')
    return Array.isArray(ids) ? ids.map(String) : []
  } catch {
    return []
  }
}

const currentZone = () => process.env.TZ ?? ''

const isPrimeTime = (ms) => {
  const hour = new Date(Number(ms)).getHours()
  return hour >= 18 && hour < 22
}

let upkeeping = null
const endedHistory = createEndedHistory()
const guideVersions = new WeakMap()
const forYouWorker = createForYouWorker()
const forYouResultListeners = new Set()
const forYouCache = createForYouCache({
  loadSnapshot,
  compute: (args) => measureJob('for-you-compute', () => computeForYou(args), { kind: 'for-you' }),
  store: createSavedResultStore(),
  onResult: (result) => forYouResultListeners.forEach((listener) => listener(result)),
})
const classificationStore = createClassificationStore()
const genreEnrichment = createGenreEnrichment({
  onTvmazeShow: rememberKnownAsFromTvmaze,
  onFilm: rememberKnownAsFromWikidata,
  country: () => countryForTimeZone(currentTimeZone()),
})
const seriesRatingLookups = createSeriesRatings()
const labeller = createLabeller()

const CACHED_LIMIT = 20
const WORKER_URL = new URL('./for-you-worker.js', import.meta.url)
const WORKER_TIMEOUT_MS = 60 * 1000
const WORKER_TIMED_OUT = 'worker-timed-out'
const RECORDING_STAMP_FIELDS = ['count', 'watched', 'imported', 'watchedAt', 'aired', 'purged']
const RECORDING_STAMP_COLUMNS = [
  'count(*) as count',
  'count(watched_at) as watched',
  'max(imported_at) as imported',
  'max(watched_at) as watchedAt',
  'max(aired_at) as aired',
  'count(purged_at) as purged',
]
const RECORDING_COLUMNS = [
  'recording_id', 'title', 'show_title_override', 'season', 'episode', 'episode_title', 'aired_at', 'imported_at', 'played_at', 'watched_at',
  'playback_position_s', 'duration_s', 'channel_id', 'synopsis', 'status', 'image_path', 'purged_at', 'library_state',
]
const GUIDE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000
const GUIDE_CATEGORY_LOOKBACK_MS = 14 * 24 * 60 * 60 * 1000
const HIDING_KINDS = ['not_interested', 'not_interested_undo', 'thumb_up', 'thumb_down', 'thumb_clear']
const HIDING_CHOICES = ['not_interested', 'thumb_down']
const ROW_HIDING_KINDS = ['row_hidden', 'row_hidden_undo', 'watch_end', 'recording_deleted']
const THUMB_KINDS = ['thumb_up', 'thumb_down', 'thumb_clear']
const BUCKET_MS = 5 * 60 * 1000
const STARTUP_DELAY_MS = 20 * 1000
const WARM_DELAY_MS = 3 * 1000
const RATINGS_WARM_DELAY_MS = 60 * 1000
const NIGHT_START = 2
const NIGHT_END = 6
const OVERDUE_MS = 36 * 60 * 60 * 1000

const tasteStore = createTasteStore({ readHidden: () => hiddenKeysOf(), peek: () => forYouCache.peek() })

forYouResultListeners.add((result) => tasteStore.note(result))
