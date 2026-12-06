import { createHash } from 'node:crypto'

import { db, getSetting } from './db.js'
import { showTitleKey, tvmazeLookupEnabled } from './show-artwork.js'
import { createOutboundClient, createHostLimiter } from './outbound-http.js'
import { isBackgroundWork, onlineLookupsAllowed } from './background-work.js'
import { currentTimeZone } from './time-zone.js'
import { lookupAllowed } from './lookup-gate.js'
import { countryForTimeZone } from './zone-countries.js'
import { externalIdsOf, hasExternalIds, idKeyedCacheKeyOf, tmdbIdOfExternalIds } from './external-ids.js'
import {
  articleCandidateIdsOf,
  artworkKindOf,
  cachedStateOf,
  candidateIdsOf,
  dominantFilmOf,
  entityQueryOf,
  entityRowsOf,
  hintsForKind,
  matchEvidenceOf,
  pageArtOf,
  rankEntities,
  readSizedCache,
  releaseYearFitsYear,
  sameTitleFilmCheckOf,
  checkedYearOf,
  sharedTitleYearOf,
  sharesAnyTerm,
  soleReleaseYearOf,
  sizedKeyOf,
  tmdbAirsOnGuideChannel,
  tmdbAuthOf,
  tmdbCandidatesOf,
  tmdbSearchOf,
  tmdbSourcesOf,
  tmdbTextOf,
  tmdbYearOf,
  tmdbFilmIdOf,
  titleCheckOf,
  titleCheckedReferenceOf,
  titleVariantsOf,
  FAILED_TITLE_CHECK,
  UNMATCHED_SHARED_TITLE_CHECK,
  TMDB_FIRST_SAVED_AFTER_MS,
  TMDB_IMAGE_LANGUAGES,
} from './artwork-match.js'

export const TMDB_KEY_SETTING = 'tmdb_api_key'

export const createFallbackArtwork = ({
  lookUp = createArtworkLookup(),
  cache = databaseCache,
  isEnabled = tvmazeLookupEnabled,
  tmdbKey = storedTmdbKey,
  hintsFor = async () => null,
  externalIdsFor = async () => null,
  now = Date.now,
  hitTtlMs = HIT_TTL_MS,
  missTtlMs = MISS_TTL_MS,
  tmdbRetryTtlMs = TMDB_RETRY_TTL_MS,
  failureBackoffMs = FAILURE_BACKOFF_MS,
  lookupLimiter = createHostLimiter({ concurrency: LOOKUP_CONCURRENCY, maxQueue: LOOKUP_MAX_QUEUE, reservedForUrgent: LOOKUP_RESERVED_FOR_VIEWS }),
  staleBeforeMs = TMDB_FIRST_SAVED_AFTER_MS,
  isAllowed = lookupAllowed,
  onYearMatched = () => {},
  checkTitle = createTitleCheck(),
} = {}) => {
  const inflight = new Map()
  const failedUntil = new Map()

  const recentlyFailed = (cacheKey) => {
    const until = failedUntil.get(cacheKey)
    if (until === undefined) return false
    if (until > now()) return true
    failedUntil.delete(cacheKey)
    return false
  }

  const noteFailure = ({ cacheKey, error }) => {
    if (error?.code === 'queue-full') return
    failedUntil.delete(cacheKey)
    failedUntil.set(cacheKey, now() + failureBackoffMs)
    while (failedUntil.size > MAX_FAILED_KEYS) failedUntil.delete(failedUntil.keys().next().value)
  }

  const mayStart = async ({ title, cacheKey }) => inflight.has(cacheKey) || isAllowed(title)

  const settingsFor = async ({ title, kind }) => {
    const key = showTitleKey(title)
    if (!key || !(await isEnabled())) return null
    const apiKey = await tmdbKey()
    const artworkKind = artworkKindOf(kind)
    const ids = apiKey ? await externalIdsOf({ externalIdsFor, title, kind: artworkKind }) : null
    const cacheKey = idKeyedCacheKeyOf({ cacheKey: cacheKeyOf({ mode: apiKey ? 'tmdb' : 'open', kind: artworkKind, key }), ids })
    return { key, apiKey, kind: artworkKind, ids, cacheKey }
  }

  const lookupHintsFor = async ({ title, kind }) => hintsForKind({
    hints: await Promise.resolve().then(() => hintsFor(title)).catch(() => null),
    kind,
  })

  const fingerprintFor = async ({ title, kind, ids, apiKey }) => evidenceFingerprintOf({
    kind,
    hints: await lookupHintsFor({ title, kind }),
    ids,
    apiKey,
  })

  const cachedStateFor = (cached) => cachedStateOf({
    cached,
    nowMs: now(),
    hitTtlMs: isRetryReference(cached?.reference) ? tmdbRetryTtlMs : hitTtlMs,
    hasValue: Boolean(cached?.sources?.length),
    staleBeforeMs,
  })

  const cachedSources = async ({ title, settings, retryMissesBefore = null }) => {
    const cached = await readSizedCache({ read: cache.read, key: settings.cacheKey })
    const hasValue = Boolean(cached?.sources?.length)
    const state = cachedStateFor(cached)
    if (state === 'missing') return NOT_CACHED
    if (!hasValue && isMissBefore({ cached, retryMissesBefore })) return NOT_CACHED
    if (!hasValue && !(await isCurrentMiss({ cached, title, settings }))) return NOT_CACHED
    const work = state === 'fresh' ? await titleWorkFor({ cached, title, settings }) : null
    if (work === TITLE_CHECK_WORK) startDueWork({ title, settings, cached, work })
    return { stale: state === 'stale' || work === FULL_LOOKUP_WORK, sources: cached.sources }
  }

  const titleWorkFor = async ({ cached, title, settings, hintedYear }) => {
    if (!settings.apiKey || !settings.kind || !cached?.sources?.length || !tmdbFilmIdOf(cached.reference)) return null
    const year = hintedYear === undefined ? soleReleaseYearOf(await lookupHintsFor({ title, kind: settings.kind })) : hintedYear
    return dueTitleWorkOf({ cached, hintedYear: year })
  }

  const startDueWork = async ({ title, settings, cached, work }) => {
    if (recentlyFailed(settings.cacheKey) || !onlineLookupsAllowed()) return
    if (work === TITLE_CHECK_WORK) {
      if (await mayStart({ title, cacheKey: titleCheckKeyOf(settings.cacheKey) })) startTitleCheck({ title, settings, cached })
      return
    }
    if (await mayStart({ title, cacheKey: settings.cacheKey })) startLookup({ title, ...settings, refreshingHit: Boolean(cached?.sources?.length) })
  }

  const startTitleCheck = ({ title, settings, cached }) => {
    const key = titleCheckKeyOf(settings.cacheKey)
    if (inflight.has(key)) return inflight.get(key)
    const pending = lookupLimiter.run(async () => {
      const hints = await lookupHintsFor({ title, kind: settings.kind })
      const releaseYear = soleReleaseYearOf(hints)
      if (!releaseYear) return null
      const filmId = tmdbFilmIdOf(cached.reference)
      const check = await checkTitle({ title, filmId, releaseYear, apiKey: settings.apiKey })
      return titleCheckedReferenceOf({ reference: `tmdb:movie:${filmId}`, check })
    }, { isBackground: isBackgroundWork(), id: key })
      .then(async (reference) => {
        if (!reference || !(await isRowUnchanged({ settings, cached }))) return
        if (isUnmatchedSharedCheck(reference)) return startDueWork({ title, settings, cached, work: FULL_LOOKUP_WORK })
        await cache.write({ key: sizedKeyOf(settings.cacheKey), sources: cached.sources, reference, expiresAt: cached.expiresAt }).catch(() => {})
        if (sharedTitleYearOf(reference)) await Promise.resolve().then(() => onYearMatched(title)).catch(() => {})
      })
      .catch((error) => noteFailure({ cacheKey: settings.cacheKey, error }))
      .finally(() => inflight.delete(key))
    inflight.set(key, pending)
    return pending
  }

  const isRowUnchanged = async ({ settings, cached }) => {
    const current = await readSizedCache({ read: cache.read, key: settings.cacheKey }).catch(() => null)
    return Boolean(current) && !current.superseded && current.reference === cached.reference
  }

  const yearMatchFor = async (title, { kind = null, releaseYear = null, isAiring = false } = {}) => {
    if (!artworkKindOf(kind) || (isAiring && !releaseYear)) return NO_YEAR_MATCH
    const hintedYear = soleReleaseYearOf(await lookupHintsFor({ title, kind }))
    const wanted = releaseYear ?? hintedYear
    if (!wanted) return NO_YEAR_MATCH
    const settings = await settingsFor({ title, kind }).catch(() => null)
    if (!settings?.apiKey) return NO_YEAR_MATCH
    const cached = await readSizedCache({ read: cache.read, key: settings.cacheKey })
    const state = cachedStateFor(cached)
    const matchedYear = state === 'missing' ? null : sharedTitleYearOf(cached.reference)
    const sources = releaseYearFitsYear({ year: matchedYear, wanted }) ? cached.sources : []
    const work = !hintedYear ? null : (state === 'fresh' ? await titleWorkFor({ cached, title, settings, hintedYear }) : FULL_LOOKUP_WORK)
    const needsLookup = Boolean(work) && !recentlyFailed(settings.cacheKey) && onlineLookupsAllowed()
    return { sources, needsLookup, work, settings, cached }
  }

  const yearMatchedSourcesFor = async (title, options = {}) => {
    const match = await yearMatchFor(title, options)
    if (match.needsLookup && isBackgroundWork()) await startDueWork({ title, ...match })
    return match.sources
  }

  const isMissBefore = ({ cached, retryMissesBefore }) => retryMissesBefore != null
    && Number(cached.expiresAt) - missTtlMs < retryMissesBefore

  const isCurrentMiss = async ({ cached, title, settings }) => {
    const miss = missOf(cached.reference)
    return Boolean(miss) && miss.fingerprint === await fingerprintFor({ title, ...settings })
  }

  const savedRowOf = ({ sources, found, fingerprint }) => {
    if (sources.length) return { sources, reference: referenceOf({ sources, found }), expiresAt: expiryOf({ sources, found }) }
    return { sources, reference: missReferenceOf({ fingerprint }), expiresAt: now() + missTtlMs }
  }

  const refreshStale = ({ cached, title, settings }) => {
    if (cached.stale && !recentlyFailed(settings.cacheKey) && onlineLookupsAllowed()) startLookup({ title, ...settings, refreshingHit: Boolean(cached.sources?.length) })
  }

  const expiryOf = ({ found }) => (found?.retrySoon ? now() + tmdbRetryTtlMs : now() + hitTtlMs)

  const referenceOf = ({ found }) => (found?.retrySoon ? `${TMDB_RETRY_REFERENCE}${found.reference || ''}` : found?.reference || null)

  const startLookup = ({ title, kind, apiKey, ids = null, cacheKey, refreshingHit = false }) => {
    const isBackground = isBackgroundWork()
    if (inflight.has(cacheKey)) {
      if (!isBackground) lookupLimiter.promote?.(cacheKey)
      return inflight.get(cacheKey)
    }
    const pending = lookupLimiter.run(async () => {
      const hints = await lookupHintsFor({ title, kind })
      return { hints, found: await lookUp({ title, kind, ids, hints, apiKey }) }
    }, { isBackground, id: cacheKey })
      .then(async ({ hints, found }) => {
        const sources = found?.sources || []
        if (!sources.length && refreshingHit && !hints && !hasExternalIds(ids)) throw new Error('refresh had no guide details')
        const fingerprint = evidenceFingerprintOf({ kind, hints, ids, apiKey })
        const row = savedRowOf({ sources, found, fingerprint })
        await cache.write({ key: sizedKeyOf(cacheKey), ...row }).catch(() => {})
        if (sharedTitleYearOf(row.reference)) await Promise.resolve().then(() => onYearMatched(title)).catch(() => {})
        return sources
      })
      .catch((error) => {
        noteFailure({ cacheKey, error })
        return []
      })
      .finally(() => inflight.delete(cacheKey))
    inflight.set(cacheKey, pending)
    return pending
  }

  const sourcesFor = async (title, { kind = null } = {}) => {
    const settings = await settingsFor({ title, kind })
    if (!settings) return []
    const cached = await cachedSources({ title, settings })
    refreshStale({ cached, title, settings })
    if (cached.sources) return cached.sources
    if (recentlyFailed(settings.cacheKey) || !onlineLookupsAllowed()) return []
    if (!(await mayStart({ title, cacheKey: settings.cacheKey }))) return []
    return startLookup({ title, ...settings })
  }

  const artworkFor = async (title, { kind = null, retryMissesBefore = null } = {}) => {
    const settings = await settingsFor({ title, kind })
    if (!settings) return LOOKUP_OFF
    const cached = await cachedSources({ title, settings, retryMissesBefore })
    refreshStale({ cached, title, settings })
    if (cached.sources) return { sources: cached.sources, pending: false, settled: true }
    if (recentlyFailed(settings.cacheKey)) return NO_ARTWORK
    if (!onlineLookupsAllowed()) return PENDING_ARTWORK
    if (!(await mayStart({ title, cacheKey: settings.cacheKey }))) return NO_ARTWORK
    startLookup({ title, ...settings })
    return PENDING_ARTWORK
  }

  const forget = async (title) => {
    const key = showTitleKey(title)
    if (!key) return
    for (const mode of ['open', 'tmdb']) {
      for (const kind of [null, artworkKindOf('movie')]) {
        const plainKey = cacheKeyOf({ mode, kind, key })
        const ids = await externalIdsOf({ externalIdsFor, title, kind })
        for (const cacheKey of new Set([plainKey, idKeyedCacheKeyOf({ cacheKey: plainKey, ids })])) {
          failedUntil.delete(cacheKey)
          await cache.remove?.(sizedKeyOf(cacheKey)).catch(() => {})
          await cache.remove?.(cacheKey).catch(() => {})
        }
      }
    }
  }

  const backlog = () => lookupLimiter.size?.() ?? { background: 0 }

  return { sourcesFor, artworkFor, yearMatchFor, yearMatchedSourcesFor, forget, backlog }
}

export const dueTitleWorkOf = ({ cached, hintedYear }) => {
  if (!hintedYear || cached?.superseded || !cached?.sources?.length || !tmdbFilmIdOf(cached.reference)) return null
  if (titleCheckOf(cached.reference) === null) return TITLE_CHECK_WORK
  return releaseYearFitsYear({ year: checkedYearOf(cached.reference), wanted: hintedYear }) ? null : FULL_LOOKUP_WORK
}

export const TITLE_CHECK_WORK = 'title-check'
export const FULL_LOOKUP_WORK = 'full-lookup'

const titleCheckKeyOf = (cacheKey) => `${cacheKey}|title-check`

const isUnmatchedSharedCheck = (reference) => String(titleCheckOf(reference) || '').startsWith(`${UNMATCHED_SHARED_TITLE_CHECK}-`)

export const createTitleCheck = ({ client = artworkClient } = {}) => async ({ title, filmId, releaseYear, apiKey }) => {
  const auth = tmdbAuthOf(apiKey)
  const query = titleVariantsOf(title).at(-1)
  const found = await client.getJson({
    url: `${TMDB_API}/search/movie`,
    params: { ...auth.params, query, include_adult: 'false', language: 'en-AU' },
    headers: auth.headers,
  })
  return sameTitleFilmCheckOf({ results: found?.results || [], title: query, filmId, releaseYear })
}

export const createArtworkLookup = ({
  client = artworkClient,
  countryCode = () => countryForTimeZone(currentTimeZone()),
} = {}) => {
  const sameTitleFilmCheck = createTitleCheck({ client })

  const candidatesFor = async (title) => {
    for (const variant of titleVariantsOf(title)) {
      const ids = await wikidataCandidates(variant)
      if (ids.length) return ids
    }
    return []
  }

  const wikidataCandidates = async (title) => {
    const search = await client.getJson({
      url: WIKIDATA_API,
      params: { action: 'wbsearchentities', search: title, language: 'en', uselang: 'en', type: 'item', limit: WIKIDATA_SEARCH_LIMIT, format: 'json' },
    })
    const fromLabels = candidateIdsOf({ results: search?.search, title })
    return fromLabels.length ? fromLabels : wikipediaCandidates(title)
  }

  const wikipediaCandidates = async (title) => {
    const found = await client.getJson({
      url: WIKIPEDIA_API,
      params: {
        action: 'query',
        format: 'json',
        formatversion: 2,
        redirects: 1,
        generator: 'search',
        gsrsearch: title,
        gsrlimit: WIKIPEDIA_SEARCH_LIMIT,
        gsrnamespace: 0,
        prop: 'pageprops',
        ppprop: 'wikibase_item',
      },
    })
    return articleCandidateIdsOf({ pages: found?.query?.pages, title })
  }

  const wikidataEntities = async (ids) => entityRowsOf(await client.getJson({
    url: WIKIDATA_SPARQL,
    params: { query: entityQueryOf(ids), format: 'json' },
    headers: { Accept: 'application/sparql-results+json' },
    timeoutMs: SPARQL_TIMEOUT_MS,
  }))

  const wikipediaPage = async (article) => pageArtOf(await client.getJson({
    url: WIKIPEDIA_API,
    params: {
      action: 'query',
      format: 'json',
      formatversion: 2,
      redirects: 1,
      titles: article,
      prop: 'pageimages|extracts',
      piprop: 'thumbnail|original',
      pithumbsize: WIKIPEDIA_THUMB_WIDTH,
      pilicense: 'any',
      explaintext: 1,
      exsectionformat: 'plain',
    },
  }))

  const verifiedWikipediaMatch = async ({ title, hints }) => {
    if (!hints) return null
    const ids = await candidatesFor(title)
    if (!ids.length) return null
    const ranked = rankEntities({ rows: await wikidataEntities(ids), hints, order: ids })
    for (const entity of ranked) {
      const page = await wikipediaPage(entity.article)
      if (page && matchEvidenceOf({ hints, candidateYear: entity.year, text: page.text }).accepted) return { entity, page }
    }
    return null
  }

  const tmdbGet = ({ apiKey, path, params = {} }) => {
    const auth = tmdbAuthOf(apiKey)
    return client.getJson({ url: `${TMDB_API}${path}`, params: { ...auth.params, ...params }, headers: auth.headers })
  }

  const tmdbDetails = async ({ apiKey, type, id, withCredits = false }) => tmdbGet({
    apiKey,
    path: `/${type}/${encodeURIComponent(id)}`,
    params: {
      language: 'en-AU',
      append_to_response: withCredits ? 'credits,images' : 'images',
      include_image_language: TMDB_IMAGE_LANGUAGES,
    },
  })

  const tmdbIdsOf = async ({ apiKey, entity }) => {
    if (entity.tmdbMovie) return { type: 'movie', id: entity.tmdbMovie }
    if (entity.tmdbTv) return { type: 'tv', id: entity.tmdbTv }
    if (!entity.imdb) return null
    const found = await tmdbGet({ apiKey, path: `/find/${encodeURIComponent(entity.imdb)}`, params: { external_source: 'imdb_id' } })
    const movie = found?.movie_results?.[0]
    const show = found?.tv_results?.[0]
    if (movie) return { type: 'movie', id: movie.id }
    return show ? { type: 'tv', id: show.id } : null
  }

  const tmdbForEntity = async ({ apiKey, entity }) => {
    const ids = await tmdbIdsOf({ apiKey, entity })
    if (!ids) return null
    const sources = tmdbSourcesOf(await tmdbDetails({ apiKey, ...ids }))
    return sources.length ? { sources, reference: `tmdb:${ids.type}:${ids.id}` } : null
  }

  const tmdbSearch = async ({ apiKey, title, hints }) => {
    if (!hints) return null
    for (const variant of titleVariantsOf(title)) {
      const found = await tmdbSearchFor({ apiKey, title: variant, hints })
      if (found) return found
    }
    return null
  }

  const tmdbSearchFor = async ({ apiKey, title, hints }) => {
    const search = tmdbSearchOf({ title, hints })
    const found = await tmdbGet({ apiKey, path: search.path, params: { ...search.params, include_adult: 'false', language: 'en-AU' } })
    const results = (found?.results || []).map((result) => ({ ...result, media_type: result.media_type || search.mediaType }))
    const unproven = []
    const country = countryCode()
    for (const result of tmdbCandidatesOf({ results, title, hints, country })) {
      const details = await tmdbDetails({ apiKey, type: result.media_type, id: result.id, withCredits: true })
      if (!details) continue
      const evidence = matchEvidenceOf({ hints, candidateYear: tmdbYearOf(details), text: tmdbTextOf(details) })
      const onGuideChannel = result.media_type === 'tv' && evidence.reason === 'no-evidence'
        && tmdbAirsOnGuideChannel({ details, hints, country })
      const sources = evidence.accepted || onGuideChannel ? tmdbSourcesOf(details) : []
      if (sources.length) return { sources, reference: `tmdb:${result.media_type}:${result.id}` }
      if (result.media_type === 'movie' && evidence.reason === 'no-evidence') unproven.push({ details, id: result.id })
    }
    if (hints.kind !== 'movie') return null
    const dominant = dominantFilmOf(unproven.map(({ details }) => details))
    if (!dominant || !sharesAnyTerm({ hints, text: tmdbTextOf(dominant) })) return null
    const sources = tmdbSourcesOf(dominant)
    return sources.length ? { sources, reference: `tmdb:movie:${dominant.id}` } : null
  }

  const tmdbForExternalIds = async ({ apiKey, ids, kind }) => {
    const type = artworkKindOf(kind) ? 'movie' : 'tv'
    const id = await tmdbIdOfExternalIds({
      ids,
      type,
      findTmdb: ({ source, id: externalId }) => tmdbGet({ apiKey, path: `/find/${encodeURIComponent(externalId)}`, params: { external_source: source } }),
    })
    if (id == null) return null
    const sources = tmdbSourcesOf(await tmdbDetails({ apiKey, type, id }))
    return sources.length ? { sources, reference: `tmdb:${type}:${id}` } : null
  }

  const withTitleCheck = async ({ found, title, hints, apiKey }) => {
    const filmId = tmdbFilmIdOf(found?.reference)
    const releaseYear = soleReleaseYearOf(hints)
    if (!apiKey || !filmId || !releaseYear || hints?.kind !== 'movie') return found
    const check = await sameTitleFilmCheck({ apiKey, title, filmId, releaseYear }).catch(() => FAILED_TITLE_CHECK)
    const reference = titleCheckedReferenceOf({ reference: found.reference, check })
    return check === FAILED_TITLE_CHECK ? { ...found, reference, retrySoon: true } : { ...found, reference }
  }

  const pictureFor = async ({ title, kind = null, hints, apiKey, ids = null }) => {
    if (apiKey && hasExternalIds(ids)) return tmdbForExternalIds({ apiKey, ids, kind })
    const attempt = await verifiedWikipediaMatch({ title, hints }).then((match) => ({ match }), (error) => ({ error }))
    if (attempt.error) {
      const fromSearch = apiKey ? await tmdbSearch({ apiKey, title, hints }).catch(() => null) : null
      if (fromSearch) return fromSearch
      throw attempt.error
    }
    const { match } = attempt
    const fromTmdb = match && apiKey
      ? await tmdbForEntity({ apiKey, entity: match.entity }).then((found) => ({ found }), (error) => ({ error }))
      : {}
    if (fromTmdb.found) return fromTmdb.found
    if (match?.page.image) {
      return { sources: [match.page.image], reference: `wikidata:${match.entity.id}`, ...(fromTmdb.error ? { retrySoon: true } : {}) }
    }
    if (!match && apiKey) return tmdbSearch({ apiKey, title, hints })
    return null
  }

  return async (request) => withTitleCheck({ ...request, found: await pictureFor(request) })
}

export const evidenceFingerprintOf = ({ kind = null, hints = null, ids = null, apiKey = null }) => createHash('sha256')
  .update(JSON.stringify([
    MISS_REFERENCE,
    artworkKindOf(kind),
    hints ? evidenceOfHints(hints) : null,
    hasExternalIds(ids) ? Object.entries(ids).filter(([, id]) => id != null).sort(([a], [b]) => a.localeCompare(b)) : null,
    Boolean(apiKey),
  ]))
  .digest('hex')
  .slice(0, FINGERPRINT_LENGTH)

export const missReferenceOf = ({ step = 0, fingerprint }) => `${MISS_REFERENCE}:${step}:${fingerprint}`

export const missOf = (reference) => {
  const text = String(reference || '')
  if (!text.startsWith(`${MISS_REFERENCE}:`)) return null
  const [step, fingerprint] = text.slice(MISS_REFERENCE.length + 1).split(':')
  return { step: Number.parseInt(step, 10) || 0, fingerprint: fingerprint || null }
}

const evidenceOfHints = (hints) => [
  sortedUniqueOf(hints.years),
  sortedUniqueOf(hints.releaseYears),
  sortedUniqueOf(hints.channelNames),
  Boolean(hints.isEpisode),
  Boolean(hints.inLibrary),
]

const sortedUniqueOf = (values = []) => [...new Set(values || [])].map(String).sort()

const isRetryReference = (reference) => String(reference || '').startsWith(TMDB_RETRY_REFERENCE)

export const validateTmdbKey = async ({ apiKey, client = artworkClient }) => {
  const auth = tmdbAuthOf(apiKey)
  if (!auth) return { ok: false, reason: 'empty' }
  client.resetHost(TMDB_API_HOST)
  try {
    const body = await client.getJson({
      url: `${TMDB_API}/configuration`,
      params: auth.params,
      headers: auth.headers,
      retries: 0,
    })
    return body?.images ? { ok: true } : { ok: false, reason: 'unexpected' }
  } catch (err) {
    return { ok: false, reason: err.status === 401 ? 'invalid' : 'unreachable' }
  }
}

export const isFallbackImageSource = (source) => artworkClient.isAllowedUrl(source)
  && IMAGE_HOSTS.has(new URL(source).hostname)

export const fetchFallbackImage = (source) => artworkClient.getImage({ url: source }).catch(() => null)

const cacheKeyOf = ({ mode, kind, key }) => (kind ? `${mode}:${kind}:${key}` : `${mode}:${key}`)

export const storedTmdbKey = async () => String((await getSetting(TMDB_KEY_SETTING)) || '').trim() || null

const databaseCache = {
  read: async (key) => {
    const row = await db('artwork_lookups').where({ lookup_key: key }).first()
    return row ? { sources: JSON.parse(row.sources_json), reference: row.reference, expiresAt: Number(row.expires_at) } : null
  },
  write: ({ key, sources, reference, expiresAt }) => db('artwork_lookups')
    .insert({ lookup_key: key, sources_json: JSON.stringify(sources), reference, expires_at: expiresAt })
    .onConflict('lookup_key')
    .merge(),
  remove: (key) => db('artwork_lookups').where({ lookup_key: key }).del(),
}

const WIKIDATA_API = 'https://www.wikidata.org/w/api.php'
const WIKIDATA_SPARQL = 'https://query.wikidata.org/sparql'
const WIKIPEDIA_API = 'https://en.wikipedia.org/w/api.php'
const TMDB_API_HOST = 'api.themoviedb.org'
export const TMDB_API = `https://${TMDB_API_HOST}/3`
const IMAGE_HOSTS = new Set(['upload.wikimedia.org', 'image.tmdb.org'])

export const artworkClient = createOutboundClient({
  hosts: {
    'www.wikidata.org': { concurrency: 2, gapMs: 200 },
    'query.wikidata.org': { concurrency: 1, gapMs: 1000 },
    'en.wikipedia.org': { concurrency: 2, gapMs: 200 },
    'upload.wikimedia.org': { concurrency: 2, gapMs: 250 },
    [TMDB_API_HOST]: { concurrency: 4, gapMs: 50 },
    'image.tmdb.org': { concurrency: 4, gapMs: 50 },
    'api.tvmaze.com': { concurrency: 1, gapMs: 500 },
    'static.tvmaze.com': { concurrency: 2, gapMs: 100 },
    'www.tvmaze.com': { concurrency: 1, gapMs: 1000 },
    'www.themoviedb.org': { concurrency: 1, gapMs: 1000 },
  },
})

const NOT_CACHED = { stale: false, sources: null }
const NO_YEAR_MATCH = { sources: [], needsLookup: false, settings: null, hasValue: false }
const NO_ARTWORK = { sources: [], pending: false }
const LOOKUP_OFF = { sources: [], pending: false, off: true }
const PENDING_ARTWORK = { sources: [], pending: true }
const HIT_TTL_MS = 30 * 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000
const MISS_TTL_MS = 7 * 24 * HOUR_MS
const FINGERPRINT_LENGTH = 16
const FAILURE_BACKOFF_MS = 10 * 60 * 1000
const TMDB_RETRY_TTL_MS = 6 * 60 * 60 * 1000
const TMDB_RETRY_REFERENCE = 'tmdb-retry:'
const MISS_REFERENCE = 'miss:guide-network-v2'
const LOOKUP_CONCURRENCY = 2
const LOOKUP_RESERVED_FOR_VIEWS = 1
const LOOKUP_MAX_QUEUE = 300
const MAX_FAILED_KEYS = 2000
const WIKIDATA_SEARCH_LIMIT = 10
const WIKIPEDIA_SEARCH_LIMIT = 5
const WIKIPEDIA_THUMB_WIDTH = 1920
const SPARQL_TIMEOUT_MS = 20000
