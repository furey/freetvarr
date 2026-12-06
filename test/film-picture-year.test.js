import { test } from 'node:test'
import assert from 'node:assert/strict'

import { createArtResolver, canonicalKindOf } from '../src/art-resolver.js'
import {
  airingReleaseYearOf,
  matchEvidenceOf,
  programmeHintsOf,
  sameTitleFilmCheckOf,
  sharedTitleYearOf,
  tmdbSearchOf,
} from '../src/artwork-match.js'
import { runAsBackgroundWork } from '../src/background-work.js'
import { createArtworkLookup, createFallbackArtwork } from '../src/fallback-artwork.js'
import { tmdbReferenceOf } from '../src/programme-ratings.js'

const DUNE_1984 = {
  title: 'Dune',
  synopsis: 'In the distant future, a man appears who may be the prophet that a long-suffering galaxy has been waiting for. (1984)',
}
const LYNCH = { id: 841, title: 'Dune', release_date: '1984-12-14', vote_count: 3650 }
const VILLENEUVE = { id: 438631, title: 'Dune', release_date: '2021-09-15', vote_count: 13000 }
const LYNCH_PICTURE = 'https://image.tmdb.org/t/p/original/lynch.jpg'
const VILLENEUVE_PICTURE = 'https://image.tmdb.org/t/p/original/villeneuve.jpg'
const GUIDE_ICON = 'https://img-store-prod.switch.tv/images/dune/p16645155_v_h8_ae.jpg'
const WIDE = { width: 1280, height: 720 }

const filmHintsOf = (programmes) => ({ ...programmeHintsOf(programmes), kind: 'movie', isEpisode: false })

const fakeClient = (routes) => {
  const calls = []
  return {
    calls,
    getJson: async ({ url, params }) => {
      const path = new URL(url).pathname
      calls.push({ path, params })
      return routes(path, params) ?? {}
    },
  }
}

const duneClient = ({ plainSearchFails = false } = {}) => fakeClient((path, params) => {
  if (path === '/3/search/movie' && params.year === 1984) return { results: [VILLENEUVE, LYNCH] }
  if (path === '/3/search/movie' && params.year == null) {
    if (plainSearchFails) throw new Error('TMDB timed out')
    return { results: [VILLENEUVE, LYNCH, { id: 9, title: 'Dune Drifter', release_date: '2020-01-01' }] }
  }
  if (path === '/3/movie/841') return { ...LYNCH, backdrop_path: '/lynch.jpg', overview: 'The spice must flow.' }
  if (path === '/3/movie/438631') return { ...VILLENEUVE, backdrop_path: '/villeneuve.jpg', overview: 'Paul Atreides.' }
  return null
})

const memoryCache = () => {
  const rows = new Map()
  return {
    rows,
    read: async (key) => rows.get(key) || null,
    write: async ({ key, sources, reference, expiresAt }) => { rows.set(key, { sources, reference, expiresAt }) },
    remove: async (key) => { rows.delete(key) },
  }
}

const DUNE_KEY = 'wide-v1:tmdb:movie:dune'

const fallbackWith = ({
  hints = filmHintsOf([DUNE_1984]),
  apiKey = 'k',
  lookUp = async () => null,
  checkTitle = async () => { throw new Error('no title check expected') },
  allowed = true,
  cache = memoryCache(),
  onYearMatched,
} = {}) => ({
  cache,
  artwork: createFallbackArtwork({
    lookUp,
    cache,
    isEnabled: async () => true,
    tmdbKey: async () => apiKey,
    hintsFor: async () => hints,
    now: () => 1000,
    hitTtlMs: 100_000,
    missTtlMs: 10_000,
    staleBeforeMs: 0,
    isAllowed: async () => allowed,
    checkTitle,
    ...(onYearMatched ? { onYearMatched } : {}),
  }),
})

const flagged = (reference = 'tmdb:movie:841|titles=shared-1984') => ({ sources: [LYNCH_PICTURE], reference, expiresAt: 100_000 })

const memoryStore = () => {
  const rows = new Map()
  return {
    rows,
    read: async (key) => rows.get(key) ?? null,
    write: async (row) => { rows.set(row.resolution_key, row) },
    markDue: async () => [],
    stamped: async () => [],
  }
}

const resolverOver = ({ artwork, store = memoryStore() }) => createArtResolver({
  stages: {
    'year-matched': async ({ title, kind, releaseYear = null, eventId = null }) => ({
      sources: await artwork.yearMatchedSourcesFor(title, { kind, releaseYear, isAiring: eventId != null }),
    }),
    own: async ({ ownSource }) => ({ sources: [ownSource].filter(Boolean) }),
    guide: async () => ({ sources: [GUIDE_ICON] }),
  },
  kindOf: async ({ hint }) => canonicalKindOf({ guideKind: 'movie', hint }),
  loadImage: async (origin) => ({ body: Buffer.from(origin) }),
  sizeOf: async () => WIDE,
  store,
  now: () => 5000,
  followUpDelaysMs: [],
})

const airing = ({ releaseYear = 1984 } = {}) => ({ title: 'Dune', kind: 'movie', eventId: '1353487', ownSource: GUIDE_ICON, releaseYear })

test('a dated film search still picks the TMDB film whose release year matches, not the same-titled remake', async () => {
  const hints = filmHintsOf([DUNE_1984])
  assert.deepEqual(hints.releaseYears, [1984])
  assert.equal(tmdbSearchOf({ title: 'Dune', hints }).params.year, 1984)
  assert.deepEqual(matchEvidenceOf({ hints, candidateYear: 2021, text: '' }), { accepted: false, reason: 'year' })
  const client = duneClient()
  const found = await createArtworkLookup({ client })({ title: 'Dune', kind: 'movie', hints, apiKey: 'k' })
  assert.deepEqual(found.sources, [LYNCH_PICTURE])
  assert.equal(found.reference, 'tmdb:movie:841|titles=shared-1984')
  assert.deepEqual(tmdbReferenceOf(found.reference), { type: 'movie', id: '841' })
})

test('the same-title check flags a title only when another film years apart has at least 100 TMDB votes, and only for the year-matched film', () => {
  const check = (results, filmId, releaseYear = 1984) => sameTitleFilmCheckOf({ results, title: 'Dune', filmId, releaseYear })
  assert.equal(check([VILLENEUVE, LYNCH], 841), 'shared-1984')
  assert.equal(check([VILLENEUVE, LYNCH], 438631), 'shared-unmatched-1984')
  assert.equal(check([LYNCH], 841), 'unique-1984')
  assert.equal(check([LYNCH, { id: 2, title: 'Dune', release_date: '1985-03-01', vote_count: 5000 }], 841), 'unique-1984')
  assert.equal(check([LYNCH, { ...VILLENEUVE, vote_count: 12 }], 841), 'unique-1984')
  assert.equal(check([LYNCH, { ...VILLENEUVE, vote_count: 99 }], 841), 'unique-1984')
  assert.equal(check([LYNCH, { ...VILLENEUVE, vote_count: 100 }], 841), 'shared-1984')
  assert.equal(check([{ ...LYNCH, vote_count: 3 }, VILLENEUVE], 841), 'shared-1984')
  assert.equal(sharedTitleYearOf('tmdb:movie:841|titles=shared-1984'), 1984)
  assert.equal(sharedTitleYearOf('tmdb:movie:841|titles=unique-1984'), null)
  assert.equal(sharedTitleYearOf('tmdb:movie:841|titles=shared-unmatched-1984'), null)
  assert.equal(sharedTitleYearOf('tmdb:movie:841'), null)
})

test('a failed same-title check keeps the picture, sets no flag, and asks for a quick retry', async () => {
  const found = await createArtworkLookup({ client: duneClient({ plainSearchFails: true }) })({
    title: 'Dune', kind: 'movie', hints: filmHintsOf([DUNE_1984]), apiKey: 'k',
  })
  assert.deepEqual(found.sources, [LYNCH_PICTURE])
  assert.equal(found.reference, 'tmdb:movie:841|titles=check-failed')
  assert.equal(found.retrySoon, true)
})

test('an undated film gets no same-title check and no extra search', async () => {
  const client = fakeClient((path) => {
    if (path === '/3/search/movie') return { results: [LYNCH] }
    if (path === '/3/movie/841') {
      return { ...LYNCH, backdrop_path: '/lynch.jpg', overview: 'In the distant future a prophet appears to a long-suffering galaxy that has been waiting.' }
    }
    return null
  })
  const hints = filmHintsOf([{ title: 'Dune', synopsis: 'In the distant future, a man appears who may be the prophet that a long-suffering galaxy has been waiting for.' }])
  assert.deepEqual(hints.releaseYears, [])
  const found = await createArtworkLookup({ client })({ title: 'Dune', kind: 'movie', hints, apiKey: 'k' })
  assert.equal(found.reference, 'tmdb:movie:841')
  assert.equal(client.calls.filter((call) => call.path === '/3/search/movie').length, 1)
})

test('an airing release year comes from its own description, or from a description in the episode title', () => {
  assert.equal(airingReleaseYearOf(DUNE_1984), 1984)
  const sevenStyle = '(2021) Paul Atreides leads nomadic tribes in a battle to control the desert planet Arrakis.'
  assert.equal(airingReleaseYearOf({ title: 'Dune', synopsis: '', episode_title: sevenStyle }), 2021)
  assert.equal(airingReleaseYearOf({ title: 'Dune', episode_title: 'Part (2021)' }), null)
  assert.equal(airingReleaseYearOf({ title: 'Dune', synopsis: 'A prophet appears on a desert planet.' }), null)
  assert.equal(airingReleaseYearOf({ title: 'Dune', synopsis: 'Remade (1984) and again (2021).' }), null)
})

test('the Dune (1984) airing with a shared-title flag serves the TMDB 841 picture ahead of the guide icon', async () => {
  const { artwork, cache } = fallbackWith()
  cache.rows.set(DUNE_KEY, flagged())
  const found = await resolverOver({ artwork }).resolve(airing())
  assert.deepEqual([found.stage, found.origin], ['year-matched', LYNCH_PICTURE])
})

test('two Dune airings years apart each keep the right picture', async () => {
  const { artwork, cache } = fallbackWith()
  cache.rows.set(DUNE_KEY, flagged())
  const resolver = resolverOver({ artwork })
  assert.equal((await resolver.resolve(airing({ releaseYear: 1984 }))).origin, LYNCH_PICTURE)
  assert.equal((await resolver.resolve({ ...airing({ releaseYear: 2021 }), eventId: '2' })).origin, GUIDE_ICON)
})

test('an undated airing keeps its guide picture even when another airing of the title carries the flagged year', async () => {
  const { artwork, cache } = fallbackWith()
  cache.rows.set(DUNE_KEY, flagged())
  const found = await resolverOver({ artwork }).resolve(airing({ releaseYear: null }))
  assert.deepEqual([found.stage, found.origin], ['own', GUIDE_ICON])
  assert.equal((await artwork.yearMatchFor('Dune', { kind: 'movie', isAiring: true })).needsLookup, false)
})

test('a dated film whose title is not shared keeps its guide picture', async () => {
  const { artwork, cache } = fallbackWith()
  cache.rows.set(DUNE_KEY, flagged('tmdb:movie:841|titles=unique-1984'))
  const found = await resolverOver({ artwork }).resolve(airing())
  assert.deepEqual([found.stage, found.origin], ['own', GUIDE_ICON])
})

test('a film with no year keeps its guide picture and is never queued for the check', async () => {
  let lookups = 0
  const undated = filmHintsOf([{ title: 'Dune', synopsis: 'A prophet appears on a desert planet.' }])
  const { artwork, cache } = fallbackWith({ hints: undated, lookUp: async () => { lookups += 1; return null } })
  cache.rows.set(DUNE_KEY, flagged())
  const found = await runAsBackgroundWork({}, () => resolverOver({ artwork }).resolve(airing({ releaseYear: null })))
  assert.deepEqual([found.stage, found.origin], ['own', GUIDE_ICON])
  assert.deepEqual(await artwork.yearMatchFor('Dune', { kind: 'movie' }), { sources: [], needsLookup: false, settings: null, hasValue: false })
  assert.equal(lookups, 0)
})

test('with no cached TMDB picture yet the guide icon shows at once; only background work queues the lookup', async () => {
  const matched = []
  let lookups = 0
  const lookUp = async () => { lookups += 1; return { sources: [LYNCH_PICTURE], reference: 'tmdb:movie:841|titles=shared-1984' } }
  const { artwork, cache } = fallbackWith({ lookUp, onYearMatched: (title) => matched.push(title) })
  assert.equal((await artwork.yearMatchFor('Dune', { kind: 'movie', releaseYear: 1984 })).needsLookup, true)
  const viewed = await resolverOver({ artwork }).resolve(airing())
  assert.deepEqual([viewed.stage, viewed.origin, viewed.pending, viewed.provisional], ['own', GUIDE_ICON, false, undefined])
  assert.equal(lookups, 0)
  const warmed = await runAsBackgroundWork({}, () => resolverOver({ artwork }).resolve({ ...airing(), eventId: '2' }))
  assert.equal(warmed.origin, GUIDE_ICON)
  await new Promise((resolve) => setImmediate(resolve))
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(lookups, 1)
  assert.equal(cache.rows.get(DUNE_KEY).reference, 'tmdb:movie:841|titles=shared-1984')
  assert.deepEqual(matched, ['Dune'])
  assert.equal((await artwork.yearMatchFor('Dune', { kind: 'movie', releaseYear: 1984 })).needsLookup, false)
  assert.equal((await resolverOver({ artwork }).resolve({ ...airing(), eventId: '3' })).origin, LYNCH_PICTURE)
})

test('with no TMDB key nothing changes: no year match and no lookup', async () => {
  let lookups = 0
  const { artwork, cache } = fallbackWith({ apiKey: null, lookUp: async () => { lookups += 1; return null } })
  cache.rows.set(DUNE_KEY, flagged())
  const found = await runAsBackgroundWork({}, () => resolverOver({ artwork }).resolve(airing()))
  assert.deepEqual([found.stage, found.origin], ['own', GUIDE_ICON])
  assert.equal(lookups, 0)
})

test('a film hit saved before the same-title check is due again, and a stored title answer re-resolves when the flag arrives', async () => {
  const { artwork, cache } = fallbackWith()
  cache.rows.set(DUNE_KEY, flagged('tmdb:movie:841'))
  assert.equal((await artwork.yearMatchFor('Dune', { kind: 'movie' })).needsLookup, true)
  const store = memoryStore()
  const first = await resolverOver({ artwork, store }).resolve({ title: 'Dune', kind: 'movie' })
  assert.deepEqual([first.stage, first.origin], ['guide', GUIDE_ICON])
  cache.rows.set(DUNE_KEY, flagged())
  const second = await resolverOver({ artwork, store }).resolve({ title: 'Dune', kind: 'movie' })
  assert.deepEqual([second.stage, second.origin], ['year-matched', LYNCH_PICTURE])
})

test('the ratings reader still finds the TMDB id behind a checked reference', () => {
  assert.deepEqual(tmdbReferenceOf('tmdb:movie:841|titles=shared-1984'), { type: 'movie', id: '841' })
  assert.deepEqual(tmdbReferenceOf('tmdb:tv:990'), { type: 'tv', id: '990' })
  assert.deepEqual(tmdbReferenceOf('tmdb-retry:tmdb:movie:841|titles=check-failed'), { type: 'movie', id: '841' })
  assert.equal(tmdbReferenceOf('tmdb:movie:8410x'), null)
  assert.equal(tmdbReferenceOf('wikidata:Q1'), null)
})

const settle = async () => {
  for (let turn = 0; turn < 5; turn += 1) await new Promise((resolve) => setTimeout(resolve, 5))
}

const VILLENEUVE_ROW = { sources: [VILLENEUVE_PICTURE], reference: 'tmdb:movie:438631|titles=shared-2021', expiresAt: 100_000 }

test('a title checked for 2021 is looked up again when the guide now dates it 1984, and the 1984 airing gets the Lynch picture', async () => {
  let lookups = 0
  const lookUp = async ({ hints }) => {
    lookups += 1
    assert.deepEqual(hints.releaseYears, [1984])
    return { sources: [LYNCH_PICTURE], reference: 'tmdb:movie:841|titles=shared-1984' }
  }
  const { artwork, cache } = fallbackWith({ lookUp })
  cache.rows.set(DUNE_KEY, VILLENEUVE_ROW)
  const before = await artwork.yearMatchFor('Dune', { kind: 'movie', releaseYear: 1984, isAiring: true })
  assert.deepEqual([before.sources, before.needsLookup, before.work], [[], true, 'full-lookup'])
  const warmed = await runAsBackgroundWork({}, () => resolverOver({ artwork }).resolve(airing()))
  assert.equal(warmed.origin, GUIDE_ICON)
  await settle()
  assert.equal(lookups, 1)
  assert.equal((await resolverOver({ artwork }).resolve({ ...airing(), eventId: '9' })).origin, LYNCH_PICTURE)
})

test('a title checked for the year the guide still gives is not looked up again', async () => {
  const { artwork, cache } = fallbackWith({ hints: filmHintsOf([{ ...DUNE_1984, synopsis: DUNE_1984.synopsis.replace('1984', '1985') }]) })
  cache.rows.set(DUNE_KEY, flagged())
  assert.equal((await artwork.yearMatchFor('Dune', { kind: 'movie' })).needsLookup, false)
})

test('a film hit saved before the check gets a check-only upgrade that keeps its picture and expiry', async () => {
  const checks = []
  const matched = []
  let lookups = 0
  const { artwork, cache } = fallbackWith({
    lookUp: async () => { lookups += 1; return null },
    checkTitle: async (request) => { checks.push(request); return 'shared-1984' },
    onYearMatched: (title) => matched.push(title),
  })
  cache.rows.set(DUNE_KEY, { sources: [LYNCH_PICTURE], reference: 'tmdb:movie:841', expiresAt: 100_500 })
  assert.equal((await artwork.yearMatchFor('Dune', { kind: 'movie' })).work, 'title-check')
  await runAsBackgroundWork({}, () => artwork.yearMatchedSourcesFor('Dune', { kind: 'movie', releaseYear: 1984, isAiring: true }))
  await settle()
  assert.equal(lookups, 0)
  assert.deepEqual(checks.map(({ title, filmId, releaseYear, apiKey }) => [title, filmId, releaseYear, apiKey]), [['Dune', '841', 1984, 'k']])
  assert.deepEqual(cache.rows.get(DUNE_KEY), { sources: [LYNCH_PICTURE], reference: 'tmdb:movie:841|titles=shared-1984', expiresAt: 100_500 })
  assert.deepEqual(matched, ['Dune'])
})

test('a viewed legacy film hit is served at once while its check-only upgrade runs, with no full lookup', async () => {
  let lookups = 0
  let checks = 0
  const { artwork, cache } = fallbackWith({
    lookUp: async () => { lookups += 1; return null },
    checkTitle: async () => { checks += 1; return 'unique-1984' },
  })
  cache.rows.set(DUNE_KEY, { sources: [LYNCH_PICTURE], reference: 'tmdb:movie:841', expiresAt: 100_500 })
  assert.deepEqual(await artwork.artworkFor('Dune', { kind: 'movie' }), { sources: [LYNCH_PICTURE], pending: false, settled: true })
  await settle()
  assert.deepEqual([lookups, checks], [0, 1])
  assert.equal(cache.rows.get(DUNE_KEY).reference, 'tmdb:movie:841|titles=unique-1984')
})

test('a failed check-only upgrade keeps the hit as it was and backs off', async () => {
  let checks = 0
  const { artwork, cache } = fallbackWith({ checkTitle: async () => { checks += 1; throw new Error('TMDB timed out') } })
  const legacy = { sources: [LYNCH_PICTURE], reference: 'tmdb:movie:841', expiresAt: 100_500 }
  cache.rows.set(DUNE_KEY, legacy)
  await runAsBackgroundWork({}, () => artwork.yearMatchedSourcesFor('Dune', { kind: 'movie' }))
  await settle()
  assert.deepEqual(cache.rows.get(DUNE_KEY), legacy)
  assert.equal((await artwork.yearMatchFor('Dune', { kind: 'movie' })).needsLookup, false)
  await runAsBackgroundWork({}, () => artwork.yearMatchedSourcesFor('Dune', { kind: 'movie' }))
  await settle()
  assert.equal(checks, 1)
})

test('the lookup budget gates the check-only upgrade', async () => {
  let checks = 0
  const { artwork, cache } = fallbackWith({ allowed: false, checkTitle: async () => { checks += 1; return 'unique-1984' } })
  cache.rows.set(DUNE_KEY, { sources: [LYNCH_PICTURE], reference: 'tmdb:movie:841', expiresAt: 100_500 })
  await runAsBackgroundWork({}, () => artwork.yearMatchedSourcesFor('Dune', { kind: 'movie' }))
  await settle()
  assert.equal(checks, 0)
})

test('a check-only upgrade that finds the old hit is the wrong-year film runs a full lookup instead of saving the check', async () => {
  let lookups = 0
  const lookUp = async ({ hints }) => {
    lookups += 1
    assert.deepEqual(hints.releaseYears, [1984])
    return { sources: [LYNCH_PICTURE], reference: 'tmdb:movie:841|titles=shared-1984' }
  }
  const { artwork, cache } = fallbackWith({ lookUp, checkTitle: async () => 'shared-unmatched-1984' })
  cache.rows.set(DUNE_KEY, { sources: [VILLENEUVE_PICTURE], reference: 'tmdb:movie:438631', expiresAt: 100_500 })
  await runAsBackgroundWork({}, () => artwork.yearMatchedSourcesFor('Dune', { kind: 'movie', releaseYear: 1984, isAiring: true }))
  await settle()
  assert.equal(lookups, 1)
  assert.equal(cache.rows.get(DUNE_KEY).reference, 'tmdb:movie:841|titles=shared-1984')
  assert.deepEqual(cache.rows.get(DUNE_KEY).sources, [LYNCH_PICTURE])
})

test('a check-only upgrade does not overwrite a row a full lookup saved while the check ran', async () => {
  const newer = { sources: [LYNCH_PICTURE], reference: 'tmdb:movie:841|titles=shared-1984', expiresAt: 100_900 }
  const cache = memoryCache()
  const { artwork } = fallbackWith({
    cache,
    checkTitle: async () => {
      cache.rows.set(DUNE_KEY, newer)
      return 'unique-1984'
    },
  })
  cache.rows.set(DUNE_KEY, { sources: [LYNCH_PICTURE], reference: 'tmdb:movie:841', expiresAt: 100_500 })
  await runAsBackgroundWork({}, () => artwork.yearMatchedSourcesFor('Dune', { kind: 'movie' }))
  await settle()
  assert.deepEqual(cache.rows.get(DUNE_KEY), newer)
})
