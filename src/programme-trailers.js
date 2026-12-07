import { db } from './db.js'
import { createHostLimiter } from './outbound-http.js'
import { artworkClient, TMDB_API } from './fallback-artwork.js'
import { tmdbAuthOf } from './artwork-match.js'

export const createProgrammeTrailers = ({
  client = artworkClient,
  cache = trailerCacheOf('programme_trailers'),
  now = Date.now,
  hitTtlMs = TRAILER_HIT_TTL_MS,
  missTtlMs = TRAILER_MISS_TTL_MS,
  failureBackoffMs = TRAILER_FAILURE_BACKOFF_MS,
  limiter = createHostLimiter({ concurrency: TRAILER_CONCURRENCY, maxQueue: TRAILER_MAX_QUEUE }),
  waitMs = 0,
} = {}) => {
  const inflight = new Map()
  const failedUntil = new Map()

  const recentlyFailed = (key) => {
    const until = failedUntil.get(key)
    if (until === undefined) return false
    if (until > now()) return true
    failedUntil.delete(key)
    return false
  }

  const noteFailure = ({ key, error }) => {
    if (error?.code === 'queue-full') return
    failedUntil.delete(key)
    failedUntil.set(key, now() + failureBackoffMs)
    while (failedUntil.size > MAX_FAILED_KEYS) failedUntil.delete(failedUntil.keys().next().value)
  }

  const fetchCandidates = async ({ subject, apiKey }) => {
    const auth = tmdbAuthOf(apiKey)
    const answer = await client.getJson({
      url: `${TMDB_API}/${subject.type}/${encodeURIComponent(subject.id)}/videos`,
      params: { ...auth.params, include_video_language: videoLanguagesOf(subject.originalLanguage) },
      headers: auth.headers,
    })
    return trailerCandidatesOf({ videos: answer?.results, type: subject.type, originalLanguage: subject.originalLanguage })
  }

  const startLookup = ({ key, subject, apiKey, isBackground }) => {
    if (inflight.has(key)) return inflight.get(key)
    const pending = limiter.run(() => fetchCandidates({ subject, apiKey }), { isBackground, id: key })
      .then(async (candidates) => {
        const found = candidates.length ? { candidates } : null
        const expiresAt = now() + (found ? hitTtlMs : missTtlMs)
        await cache.write({ key, found, expiresAt, missReason: found ? null : 'no-trailer' }).catch(() => {})
        return found
      })
      .catch((error) => {
        noteFailure({ key, error })
        return null
      })
      .finally(() => inflight.delete(key))
    inflight.set(key, pending)
    return pending
  }

  const playableOf = async (found) => {
    const candidates = found?.candidates || []
    const blocked = await Promise.all(candidates.map((candidate) => isBlocked(candidate.videoId)))
    return candidates.filter((_, index) => !blocked[index]).slice(0, MAX_SHOWN_TRAILERS)
  }

  const isBlocked = async (videoId) => {
    const row = await cache.read(unplayableKeyOf(videoId)).catch(() => null)
    return Boolean(row) && row.expiresAt > now()
  }

  const warm = async ({ subject, apiKey }) => {
    if (!apiKey || !isTrailerSubject(subject)) return
    const key = trailerCacheKeyOf(subject)
    const cached = await cache.read(key).catch(() => null)
    if ((cached && cached.expiresAt > now()) || recentlyFailed(key)) return
    await startLookup({ key, subject, apiKey, isBackground: true })
  }

  const trailersFor = async ({ subject, apiKey, wait = true, waitMs: requestWaitMs = waitMs }) => {
    if (!apiKey || !isTrailerSubject(subject)) return NO_TRAILERS
    const key = trailerCacheKeyOf(subject)
    const cached = await cache.read(key).catch(() => null)
    if (cached && cached.expiresAt > now()) return readyOf(await playableOf(cached.found))
    if (recentlyFailed(key)) return readyOf(await playableOf(cached?.found))
    const lookup = startLookup({ key, subject, apiKey, isBackground: !wait })
    if (cached) return readyOf(await playableOf(cached.found))
    if (!wait || !(requestWaitMs > 0)) return PENDING_TRAILERS
    const settled = await settledWithin({ promise: lookup, ms: requestWaitMs })
    if (!settled.done) return PENDING_TRAILERS
    return readyOf(await playableOf(settled.value))
  }

  const markUnplayable = async ({ videoId, code }) => {
    const ttlMs = unplayableTtlOf(code)
    if (!isVideoId(videoId) || !ttlMs) return false
    await cache.write({ key: unplayableKeyOf(videoId), found: null, expiresAt: now() + ttlMs, missReason: `error-${code}` })
    return true
  }

  return { trailersFor, warm, markUnplayable }
}

export const trailerCandidatesOf = ({ videos = [], type, originalLanguage = null }) => {
  const languages = new Set(['en', originalLanguage].filter(Boolean))
  const newestFirst = type === 'movie'
  return (Array.isArray(videos) ? videos : [])
    .filter((video) => video?.site === 'YouTube' && isVideoId(video.key) && TYPE_RANKS[video.type] !== undefined)
    .filter((video) => !video.iso_639_1 || languages.has(video.iso_639_1))
    .map((video) => ({
      videoId: video.key,
      title: String(video.name || '').trim().slice(0, MAX_TITLE_LENGTH),
      official: video.official === true,
      typeRank: TYPE_RANKS[video.type],
      languageRank: video.iso_639_1 ? 0 : 1,
      publishedMs: Date.parse(video.published_at) || 0,
    }))
    .sort((a, b) => a.typeRank - b.typeRank
      || Number(b.official) - Number(a.official)
      || a.languageRank - b.languageRank
      || (newestFirst ? b.publishedMs - a.publishedMs : a.publishedMs - b.publishedMs))
    .filter((candidate, index, all) => all.findIndex((other) => other.videoId === candidate.videoId) === index)
    .slice(0, MAX_CANDIDATES)
    .map(({ videoId, title, official }) => ({ videoId, title, official }))
}

export const libraryTrailerProgrammesOf = (shows = []) => (Array.isArray(shows) ? shows : [])
  .filter((show) => show?.title && !show.trailers?.length)
  .map((show) => ({ title: show.title, kind: show.kind === 'movie' ? 'movie' : null, year: show.year ?? null }))

export const videoLanguagesOf = (originalLanguage) => [...new Set([languageCodeOf(originalLanguage), 'en'].filter(Boolean)), 'null'].join(',')

export const trailerCacheKeyOf = ({ type, id }) => `tmdb:${type}:${id}`

export const unplayableKeyOf = (videoId) => `unplayable:${videoId}`

export const isVideoId = (value) => VIDEO_ID.test(String(value ?? ''))

export const unplayableTtlOf = (code) => UNPLAYABLE_TTLS_MS[Number(code)] ?? 0

export const isTrailerSubject = (subject) => (subject?.type === 'movie' || subject?.type === 'tv') && /^\d+$/.test(String(subject.id ?? ''))

export const trailerCacheOf = (table) => ({
  read: async (key) => {
    const row = await db(table).where({ lookup_key: key }).first()
    return row ? { found: JSON.parse(row.found_json), expiresAt: Number(row.expires_at), missReason: row.miss_reason ?? null } : null
  },
  write: ({ key, found, expiresAt, missReason = null }) => db(table)
    .insert({ lookup_key: key, found_json: JSON.stringify(found), expires_at: expiresAt, miss_reason: missReason })
    .onConflict('lookup_key')
    .merge(),
})

export const knownTrailerVideo = async (videoId, { database = db } = {}) => {
  if (!isVideoId(videoId)) return false
  const rows = await database('programme_trailers')
    .where('lookup_key', 'like', 'tmdb:%')
    .where('found_json', 'like', `%${videoId}%`)
    .select('found_json')
  return rows.some((row) => candidatesOfJson(row.found_json).some((candidate) => candidate?.videoId === videoId))
}

const candidatesOfJson = (text) => {
  try {
    return JSON.parse(text)?.candidates || []
  } catch {
    return []
  }
}

const languageCodeOf = (value) => (/^[a-z]{2}$/.test(String(value || '')) ? String(value) : null)

const readyOf = (trailers) => ({ status: 'ready', trailers })

const settledWithin = ({ promise, ms }) => new Promise((resolve) => {
  const timer = setTimeout(() => resolve({ done: false }), ms)
  promise.then((value) => {
    clearTimeout(timer)
    resolve({ done: true, value })
  })
})

const DAY_MS = 24 * 60 * 60 * 1000
export const TRAILER_HIT_TTL_MS = 7 * DAY_MS
export const TRAILER_MISS_TTL_MS = 14 * DAY_MS
export const TRAILER_FAILURE_BACKOFF_MS = 10 * 60 * 1000
export const NO_TRAILERS = { status: 'ready', trailers: [] }
const PENDING_TRAILERS = { status: 'pending', trailers: [] }
const TRAILER_CONCURRENCY = 2
const TRAILER_MAX_QUEUE = 100
const MAX_FAILED_KEYS = 2000
const MAX_CANDIDATES = 6
const MAX_SHOWN_TRAILERS = 4
const MAX_TITLE_LENGTH = 200
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/
const TYPE_RANKS = { Trailer: 0, Teaser: 1 }
const UNPLAYABLE_TTLS_MS = { 2: DAY_MS, 5: DAY_MS, 100: 14 * DAY_MS, 101: 14 * DAY_MS, 150: 14 * DAY_MS }
