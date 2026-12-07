import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import helmet from 'helmet'

import {
  createProgrammeTrailers,
  libraryTrailerProgrammesOf,
  trailerCandidatesOf,
  unplayableTtlOf,
  videoLanguagesOf,
} from '../src/programme-trailers.js'
import { createProgrammeRatings, mayHaveTrailer, trailerSubjectOf } from '../src/programme-ratings.js'
import { createHostLimiter } from '../src/outbound-http.js'
import { withKnownTrailers } from '../src/library-routes.js'
import { contentSecurityDirectives, helmetOptions, YOUTUBE_EMBED_ORIGIN } from '../src/security-headers.js'
import {
  isOnTvOf,
  shownTrailerOf,
  trailerEmbedUrlOf,
  trailerHeadingOf,
  trailerOfferedOf,
  youtubeWatchUrlOf,
} from '../src/web/trailer-display.js'
import { shownTrailersOf } from '../src/web/ratings-display.js'

const memoryCache = () => {
  const rows = new Map()
  return {
    rows,
    read: async (key) => rows.get(key) || null,
    write: async ({ key, found, expiresAt, missReason = null }) => { rows.set(key, { found, expiresAt, missReason }) },
  }
}

const video = (overrides) => ({
  site: 'YouTube',
  type: 'Trailer',
  official: true,
  iso_639_1: 'en',
  published_at: '2020-01-01T00:00:00.000Z',
  name: 'Official Trailer',
  ...overrides,
})

const videosClient = (results) => {
  const calls = []
  return {
    calls,
    getJson: async ({ url, params }) => {
      calls.push({ path: url.replace(/^https:\/\/[^/]+\/3/, ''), params })
      if (results instanceof Error) throw results
      return { results }
    },
  }
}

const trailersWith = ({ results = [video({ key: 'AAAAAAAAAAA' })], clock = { ms: 1000 }, cache = memoryCache(), client = videosClient(results) } = {}) => ({
  trailers: createProgrammeTrailers({
    client,
    cache,
    now: () => clock.ms,
    hitTtlMs: 100,
    missTtlMs: 200,
    failureBackoffMs: 50,
    limiter: createHostLimiter({ concurrency: 1 }),
    waitMs: 500,
  }),
  client,
  cache,
  clock,
})

const FILM = { type: 'movie', id: '949', originalLanguage: 'en' }

test('trailer pick: Trailer before Teaser, official first, original language or English, film newest first', () => {
  const videos = [
    video({ key: 'teaser00001', type: 'Teaser', published_at: '2024-01-01' }),
    video({ key: 'unofficial1', official: false, published_at: '2024-01-01' }),
    video({ key: 'oldofficial', published_at: '2019-01-01' }),
    video({ key: 'newofficial', published_at: '2021-01-01' }),
    video({ key: 'japanese001', iso_639_1: 'ja', published_at: '2023-01-01' }),
    video({ key: 'german00001', iso_639_1: 'de', published_at: '2025-01-01' }),
    video({ key: 'featurette1', type: 'Featurette' }),
    video({ key: 'vimeo000001', site: 'Vimeo' }),
    video({ key: 'nolanguage1', iso_639_1: null, published_at: '2025-01-01' }),
  ]
  const film = trailerCandidatesOf({ videos, type: 'movie', originalLanguage: 'ja' }).map((candidate) => candidate.videoId)
  assert.deepEqual(film, ['japanese001', 'newofficial', 'oldofficial', 'nolanguage1', 'unofficial1', 'teaser00001'])
  const english = trailerCandidatesOf({ videos, type: 'movie', originalLanguage: 'en' }).map((candidate) => candidate.videoId)
  assert.ok(!english.includes('japanese001'))
  assert.ok(!english.includes('german00001'))
})

test('trailer pick: a series takes the oldest trailer so later seasons stay unspoiled', () => {
  const videos = [
    video({ key: 'season3trlr', published_at: '2023-05-01' }),
    video({ key: 'season1trlr', published_at: '2012-05-01' }),
  ]
  assert.deepEqual(trailerCandidatesOf({ videos, type: 'tv' }).map((candidate) => candidate.videoId), ['season1trlr', 'season3trlr'])
  assert.deepEqual(trailerCandidatesOf({ videos, type: 'movie' })[0], { videoId: 'season3trlr', title: 'Official Trailer', official: true })
})

test('trailer lookup asks TMDB videos for the exact id in the original language, English, and none', async () => {
  const { trailers, client } = trailersWith()
  const answer = await trailers.trailersFor({ subject: { type: 'tv', id: '61083', originalLanguage: 'fr' }, apiKey: 'k' })
  assert.deepEqual(answer, { status: 'ready', trailers: [{ videoId: 'AAAAAAAAAAA', title: 'Official Trailer', official: true }] })
  assert.equal(client.calls[0].path, '/tv/61083/videos')
  assert.equal(client.calls[0].params.include_video_language, 'fr,en,null')
  assert.equal(videoLanguagesOf(null), 'en,null')
})

test('trailer cache: hits last their TTL, misses keep longer, failures back off', async () => {
  const { trailers, client, cache, clock } = trailersWith()
  await trailers.trailersFor({ subject: FILM, apiKey: 'k' })
  assert.equal(cache.rows.get('tmdb:movie:949').expiresAt, 1100)
  await trailers.trailersFor({ subject: FILM, apiKey: 'k' })
  assert.equal(client.calls.length, 1)

  const empty = trailersWith({ results: [] })
  assert.deepEqual(await empty.trailers.trailersFor({ subject: FILM, apiKey: 'k' }), { status: 'ready', trailers: [] })
  assert.deepEqual(empty.cache.rows.get('tmdb:movie:949'), { found: null, expiresAt: 1200, missReason: 'no-trailer' })

  const failing = trailersWith({ results: new Error('down') })
  assert.deepEqual(await failing.trailers.trailersFor({ subject: FILM, apiKey: 'k' }), { status: 'ready', trailers: [] })
  await failing.trailers.trailersFor({ subject: FILM, apiKey: 'k' })
  assert.equal(failing.client.calls.length, 1)
  failing.clock.ms += 51
  await failing.trailers.trailersFor({ subject: FILM, apiKey: 'k' })
  assert.equal(failing.client.calls.length, 2)
})

test('trailer cache: an expired hit still answers while it refreshes', async () => {
  const { trailers, client, clock } = trailersWith()
  await trailers.trailersFor({ subject: FILM, apiKey: 'k' })
  clock.ms = 1200
  assert.equal((await trailers.trailersFor({ subject: FILM, apiKey: 'k' })).trailers.length, 1)
  await new Promise((resolve) => setTimeout(resolve, 5))
  assert.equal(client.calls.length, 2)
})

test('no TMDB key or no exact id means no trailers and no request', async () => {
  const { trailers, client } = trailersWith()
  assert.deepEqual(await trailers.trailersFor({ subject: FILM, apiKey: null }), { status: 'ready', trailers: [] })
  assert.deepEqual(await trailers.trailersFor({ subject: null, apiKey: 'k' }), { status: 'ready', trailers: [] })
  assert.equal(client.calls.length, 0)
})

test('an unplayable video is skipped next time, and page errors get no long entry', async () => {
  const results = [video({ key: 'firstchoice', published_at: '2022-01-01' }), video({ key: 'nextchoice1', published_at: '2020-01-01' })]
  const { trailers } = trailersWith({ results })
  assert.equal((await trailers.trailersFor({ subject: FILM, apiKey: 'k' })).trailers[0].videoId, 'firstchoice')
  assert.equal(await trailers.markUnplayable({ videoId: 'firstchoice', code: 150 }), true)
  assert.deepEqual((await trailers.trailersFor({ subject: FILM, apiKey: 'k' })).trailers.map((t) => t.videoId), ['nextchoice1'])
  assert.equal(await trailers.markUnplayable({ videoId: 'nextchoice1', code: 153 }), false)
  assert.equal(await trailers.markUnplayable({ videoId: 'bad id', code: 150 }), false)
  assert.ok(unplayableTtlOf(101) > unplayableTtlOf(5))
})

const ratingsWith = ({ found, missReason = null, kind = 'movie', apiKey = 'k', trailers, lookUp, ratingsOn = true }) => createProgrammeRatings({
  lookUp: lookUp || (async () => (found || { missReason })),
  cache: memoryCache(),
  ratingsEnabled: async () => ratingsOn,
  reviewsEnabled: async () => ratingsOn,
  tmdbKey: async () => apiKey,
  hintsFor: async () => ({ kind }),
  waitMs: 500,
  linkOf: (url) => url,
  staleBeforeMs: 0,
  isAllowed: async () => true,
  trailers,
})

const HEAT_FOUND = { score: 7.9, votes: 7400, source: 'tmdb', url: 'https://www.themoviedb.org/movie/949', reviews: null, originalLanguage: 'en', tmdbReference: 'tmdb:movie:949' }

test('the ratings answer carries the trailers of the exact TMDB film', async () => {
  const { trailers, client } = trailersWith()
  const ratings = ratingsWith({ found: HEAT_FOUND, trailers })
  const answer = await ratings.ratingsFor('Heat', { kind: 'movie' })
  assert.equal(answer.score, 7.9)
  assert.deepEqual(answer.trailers, [{ videoId: 'AAAAAAAAAAA', title: 'Official Trailer', official: true }])
  assert.equal(client.calls[0].path, '/movie/949/videos')
  assert.deepEqual(ratings.knownTrailersOf({ title: 'Heat', kind: 'movie' }), answer.trailers)
})

test('known trailers are kept per release year, so a remake never seeds the other film', async () => {
  const { trailers } = trailersWith()
  const ratings = ratingsWith({ found: HEAT_FOUND, trailers })
  await ratings.ratingsFor('Dune', { kind: 'movie', year: 2021 })
  assert.equal(ratings.knownTrailersOf({ title: 'Dune', kind: 'movie', year: 2021 }).length, 1)
  assert.equal(ratings.knownTrailersOf({ title: 'Dune', kind: 'movie', year: 1984 }), null)
  assert.equal(ratings.knownTrailersOf({ title: 'Dune', kind: 'movie' }), null)
})

test('a film the ratings could not match makes no trailer request', async () => {
  let asked = 0
  const trailers = { trailersFor: async ({ subject }) => { if (subject) asked += 1; return { status: 'ready', trailers: [] } } }
  const answer = await ratingsWith({ missReason: 'no-match', trailers })
    .ratingsFor('Dune', { kind: 'movie', year: 1984 })
  assert.deepEqual(answer.trailers, [])
  assert.equal(asked, 0)
})

test('a film with no score keeps its TMDB id, so the trailer still shows', async () => {
  const { trailers } = trailersWith()
  const ratings = ratingsWith({ missReason: 'no-score:tmdb:movie:77:fr', trailers })
  const answer = await ratings.ratingsFor('Obscure', { kind: 'movie' })
  assert.equal(answer.status, 'ready')
  assert.equal(answer.score, null)
  assert.equal(answer.trailers.length, 1)
})

test('a reality series or an unmatched series gets no trailer and no trailer request', async () => {
  let asked = 0
  const trailers = { trailersFor: async () => { asked += 1; return { status: 'ready', trailers: [{ videoId: 'AAAAAAAAAAA' }] } } }
  for (const missReason of ['not-story:Reality', 'no-match']) {
    const answer = await ratingsWith({ missReason, kind: null, trailers }).ratingsFor('MasterChef Australia')
    assert.equal(answer.status, 'none')
    assert.deepEqual(answer.trailers, [])
  }
  assert.equal(asked, 0)
  assert.equal(mayHaveTrailer({ kind: null, found: null, missReason: 'not-story:News' }), false)
  assert.equal(mayHaveTrailer({ kind: null, found: null, missReason: 'no-score:tmdb:tv:5' }), true)
})

test('a TVmaze-scored series without an exact TMDB id gets no trailer request', async () => {
  const { trailers, client } = trailersWith()
  const found = { score: 7.2, votes: null, source: 'tvmaze', url: 'https://www.tvmaze.com/shows/2994/utopia', reviews: null }
  const answer = await ratingsWith({ found, kind: null, trailers }).ratingsFor('Utopia')
  assert.deepEqual(answer.trailers, [])
  assert.equal(client.calls.length, 0)
})

test('trailerSubjectOf reads new records, old TMDB links, and no-score misses, and never crosses film and series', () => {
  assert.deepEqual(trailerSubjectOf({ found: HEAT_FOUND, kind: 'movie' }), { type: 'movie', id: '949', originalLanguage: 'en' })
  assert.deepEqual(trailerSubjectOf({ found: { url: 'https://www.themoviedb.org/tv/500' }, kind: null }), { type: 'tv', id: '500', originalLanguage: null })
  assert.deepEqual(trailerSubjectOf({ found: null, missReason: 'no-score:tmdb:tv:9:ja', kind: null }), { type: 'tv', id: '9', originalLanguage: 'ja' })
  assert.equal(trailerSubjectOf({ found: HEAT_FOUND, kind: null }), null)
  assert.equal(trailerSubjectOf({ found: { url: 'https://www.tvmaze.com/shows/1' }, kind: null }), null)
})

test('a slow trailer lookup never holds a ready score; the answer says the trailers are still coming', async () => {
  const trailers = { trailersFor: async () => ({ status: 'pending', trailers: [] }) }
  const answer = await ratingsWith({ found: HEAT_FOUND, trailers }).ratingsFor('Heat', { kind: 'movie' })
  assert.equal(answer.status, 'ready')
  assert.equal(answer.score, 7.9)
  assert.deepEqual(answer.trailers, [])
  assert.equal(answer.trailersPending, true)
  const nothingYet = await ratingsWith({ missReason: 'no-score:tmdb:movie:77', trailers }).ratingsFor('Obscure', { kind: 'movie' })
  assert.equal(nothingYet.status, 'pending')
})

test('ratings and trailers share one wait, so the trailer gets only the time the ratings left', async () => {
  const waits = []
  const trailers = { trailersFor: async ({ waitMs }) => { waits.push(waitMs); return { status: 'ready', trailers: [] } } }
  const lookUp = () => new Promise((resolve) => setTimeout(() => resolve(HEAT_FOUND), 120))
  await ratingsWith({ lookUp, trailers }).ratingsFor('Heat', { kind: 'movie' })
  assert.ok(waits[0] <= 500 - 100, `trailer wait ${waits[0]}`)
})

test('the trailer lookup starts as soon as the ratings lookup finds the TMDB id', async () => {
  const warmed = []
  const trailers = { trailersFor: async () => ({ status: 'pending', trailers: [] }), warm: async ({ subject }) => { warmed.push(subject) } }
  await ratingsWith({ found: HEAT_FOUND, trailers }).ratingsFor('Heat', { kind: 'movie' })
  assert.deepEqual(warmed, [{ type: 'movie', id: '949', originalLanguage: 'en' }])
})

test('warm fetches trailers for cached films with their year, and forget clears the known trailers', async () => {
  const { trailers, client } = trailersWith()
  const years = []
  const lookUp = async ({ year }) => { years.push(year); return HEAT_FOUND }
  const ratings = ratingsWith({ lookUp, trailers })
  await ratings.warm([{ title: 'Heat', kind: 'movie', year: 1995 }])
  assert.deepEqual(years, [1995])
  assert.equal(client.calls.filter((call) => call.path === '/movie/949/videos').length, 1)
  assert.equal(ratings.knownTrailersOf({ title: 'Heat', kind: 'movie', year: 1995 }).length, 1)
  await ratings.forget('Heat')
  assert.equal(ratings.knownTrailersOf({ title: 'Heat', kind: 'movie', year: 1995 }), null)
})

test('trailers are available only with a TMDB key and a ratings or reviews switch on', async () => {
  assert.equal(await ratingsWith({ found: HEAT_FOUND }).trailersAvailable(), true)
  assert.equal(await ratingsWith({ found: HEAT_FOUND, apiKey: null }).trailersAvailable(), false)
  assert.equal(await ratingsWith({ found: HEAT_FOUND, ratingsOn: false }).trailersAvailable(), false)
})

test('library programmes to warm: every titled show without a known trailer, films with their year', () => {
  const shows = [{ title: 'Heat', kind: 'movie', year: 1995 }, { title: 'Vera', kind: 'show' }, { title: 'Known', kind: 'movie', trailers: [{}] }, {}]
  assert.deepEqual(libraryTrailerProgrammesOf(shows), [{ title: 'Heat', kind: 'movie', year: 1995 }, { title: 'Vera', kind: null, year: null }])
})

test('the show page reads only cached answers and never waits on TMDB', async () => {
  const waits = []
  const trailers = { trailersFor: async ({ wait }) => { waits.push(wait); return { status: 'ready', trailers: [{ videoId: 'AAAAAAAAAAA' }] } } }
  const ratings = ratingsWith({ found: HEAT_FOUND, trailers })
  assert.deepEqual(await ratings.showTrailersFor('Heat', { kind: 'movie' }), [])
  await ratings.ratingsFor('Heat', { kind: 'movie' })
  assert.deepEqual(await ratings.showTrailersFor('Heat', { kind: 'movie' }), [{ videoId: 'AAAAAAAAAAA' }])
  assert.deepEqual(waits, [true, false])
})

test('library summaries carry trailers the server already knows', () => {
  const library = { shows: [{ title: 'Heat', kind: 'movie' }, { title: 'Vera', kind: 'show' }], stale: false }
  const known = ({ title }) => (title === 'Heat' ? [{ videoId: 'AAAAAAAAAAA' }] : null)
  const result = withKnownTrailers({ library, knownTrailersOfShow: known })
  assert.deepEqual(result.shows[0].trailers, [{ videoId: 'AAAAAAAAAAA' }])
  assert.equal('trailers' in result.shows[1], false)
  assert.equal(result.stale, false)
})

const headersOf = () => {
  const headers = {}
  const res = { setHeader: (name, value) => { headers[name.toLowerCase()] = value }, removeHeader: () => {} }
  helmet(helmetOptions)({ headers: {} }, res, () => {})
  return headers
}

test('page headers allow the youtube-nocookie embed and the IFrame API, and nothing else new', () => {
  const csp = headersOf()['content-security-policy']
  assert.match(csp, /frame-src https:\/\/www\.youtube-nocookie\.com(;|$)/)
  assert.match(csp, /script-src [^;]*https:\/\/www\.youtube\.com\/iframe_api/)
  assert.match(csp, /frame-ancestors 'none'/)
  assert.doesNotMatch(csp, /frame-src [^;]*\*/)
  assert.deepEqual(contentSecurityDirectives['frame-src'], [YOUTUBE_EMBED_ORIGIN])
  assert.equal(headersOf()['referrer-policy'], 'no-referrer')
})

test('the trailer iframe sends its origin as the referrer, so YouTube does not refuse it with error 153', () => {
  const player = readFileSync(new URL('../src/web/components/trailer-player.js', import.meta.url), 'utf8')
  const display = readFileSync(new URL('../src/web/trailer-display.js', import.meta.url), 'utf8')
  assert.match(player, /<iframe [^>]*:referrerpolicy="referrerPolicy" :src="embedUrl"/)
  assert.match(display, /TRAILER_REFERRER_POLICY = 'strict-origin-when-cross-origin'/)
  assert.doesNotMatch(player, /pl-centre|pl-scrub|pl-bottom/)
})

test('embed and watch links: nocookie, inline, no related videos, autoplay only when asked', () => {
  const url = new URL(trailerEmbedUrlOf({ videoId: 'AAAAAAAAAAA', origin: 'http://192.168.1.10:3000' }))
  assert.equal(url.origin, 'https://www.youtube-nocookie.com')
  assert.equal(url.pathname, '/embed/AAAAAAAAAAA')
  assert.equal(url.searchParams.get('playsinline'), '1')
  assert.equal(url.searchParams.get('rel'), '0')
  assert.equal(url.searchParams.get('enablejsapi'), '1')
  assert.equal(url.searchParams.get('origin'), 'http://192.168.1.10:3000')
  assert.equal(url.searchParams.get('autoplay'), null)
  assert.equal(new URL(trailerEmbedUrlOf({ videoId: 'AAAAAAAAAAA', origin: '', autoplay: true })).searchParams.get('autoplay'), '1')
  assert.equal(youtubeWatchUrlOf('AAAAAAAAAAA'), 'https://www.youtube.com/watch?v=AAAAAAAAAAA')
  assert.equal(trailerHeadingOf({ title: 'Dune', year: 1984 }), 'Dune (1984) · Trailer')
  assert.equal(trailerHeadingOf({ title: 'Vera', year: null }), 'Vera · Trailer')
})

test('the Trailer control hides with no trailer, after every trailer failed, and while casting or on AirPlay', () => {
  const trailers = [{ videoId: 'AAAAAAAAAAA' }, { videoId: 'BBBBBBBBBBB' }]
  assert.equal(trailerOfferedOf({ trailers: [], onTv: false }), false)
  assert.equal(trailerOfferedOf({ trailers: undefined, onTv: false }), false)
  assert.equal(trailerOfferedOf({ trailers, onTv: false }), true)
  assert.equal(trailerOfferedOf({ trailers, onTv: true }), false)
  assert.equal(shownTrailerOf({ trailers, failedIds: new Set(['AAAAAAAAAAA']) }).videoId, 'BBBBBBBBBBB')
  assert.equal(trailerOfferedOf({ trailers, failedIds: new Set(['AAAAAAAAAAA', 'BBBBBBBBBBB']), onTv: false }), false)
  assert.equal(isOnTvOf({ cast: { connected: false }, live: {}, playback: {} }), false)
  assert.equal(isOnTvOf({ cast: { connected: true }, live: {}, playback: {} }), true)
  assert.equal(isOnTvOf({ cast: {}, live: { airplay: true }, playback: { airplay: true } }), false)
  assert.equal(isOnTvOf({ cast: {}, live: { playingOnTv: true }, playback: {} }), true)
  assert.equal(isOnTvOf({ cast: {}, live: {}, playback: { playingOnTv: true } }), true)
  assert.deepEqual(shownTrailersOf({ status: 'pending', trailers }), [])
  assert.deepEqual(shownTrailersOf({ status: 'ready', trailers }), trailers)
})

test('views render the Trailer control only from a known trailer, with the trailer icon', () => {
  const show = readFileSync(new URL('../src/web/views/show-view.js', import.meta.url), 'utf8')
  const badges = readFileSync(new URL('../src/web/components/programme-ratings.js', import.meta.url), 'utf8')
  const sheet = readFileSync(new URL('../src/web/components/programme-sheet-host.js', import.meta.url), 'utf8')
  assert.equal((show.match(/<button v-if="heroTrailer" [^>]*show-trailer-button[^>]*><trailer-icon \/> Trailer<\/button>/g) || []).length, 2)
  assert.match(badges, /<button v-if="trailer" [^>]*programme-trailer-badge[^>]*\n[^<]*><trailer-icon \/><span>Trailer<\/span><\/button>/)
  assert.match(sheet, /:trailer="Boolean\(sheetTrailer\)"/)
  assert.match(badges, /<transition name="programme-score-loading" :css="!score && !trailer">/)
  assert.match(badges, /if \(!result\.trailersPending\) ratingsCache\.set/)
})

test('the player listens through the nocookie host, and error 153 keeps the video while showing a general message', () => {
  const player = readFileSync(new URL('../src/web/components/trailer-player.js', import.meta.url), 'utf8')
  const session = readFileSync(new URL('../src/web/shared/trailer-session.js', import.meta.url), 'utf8')
  assert.match(player, /new YT\.Player\(element, \{ host: YOUTUBE_EMBED_ORIGIN,/)
  assert.match(session, /if \(Number\(code\) === PAGE_ERROR_CODE\) \{\n    trailerPlayer\.pageError = true\n    return\n  \}\n  failedTrailerIds\.add/)
  assert.match(session, /if \(trailerOnTv\.value\) return pausedByTrailer\.clear\(\)/)
})
