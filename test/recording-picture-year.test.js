import { test } from 'node:test'
import assert from 'node:assert/strict'

import { createArtResolver, canonicalKindOf } from '../src/art-resolver.js'
import { programmeHintsOf, recordingReleaseYearOf } from '../src/artwork-match.js'
import { createFallbackArtwork } from '../src/fallback-artwork.js'
import { createYearMatchedStage, originKeyOf, resaveYearMatchedRecordings } from '../src/year-matched-pictures.js'
import { imagePathOriginKeyOf, imagePathVersionOf, recordingImagePathOf, recordingImageUrlOf } from '../src/web/recording-image-url.js'

const DUNE_1984 = {
  title: 'Dune',
  synopsis: 'In the distant future, a man appears who may be the prophet that a long-suffering galaxy has been waiting for. (1984)',
}
const LYNCH_PICTURE = 'https://image.tmdb.org/t/p/original/lynch.jpg'
const GUIDE_ICON = 'https://img-store-prod.switch.tv/images/dune/p16645155_v_h8_ae.jpg'
const SAVED_RECORDING = 'recording:rec-1'
const OWNER_CHOICE = 'upload:dune-poster'
const DUNE_KEY = 'wide-v1:tmdb:movie:dune'
const FLAGGED = { sources: [LYNCH_PICTURE], reference: 'tmdb:movie:841|titles=shared-1984', expiresAt: 100_000 }
const WIDE = { width: 1280, height: 720 }

const memoryCache = () => {
  const rows = new Map()
  return {
    rows,
    read: async (key) => rows.get(key) || null,
    write: async ({ key, sources, reference, expiresAt }) => { rows.set(key, { sources, reference, expiresAt }) },
    remove: async (key) => { rows.delete(key) },
  }
}

const fallbackWith = ({ apiKey = 'k', lookUp = async () => null, onYearMatched } = {}) => {
  const cache = memoryCache()
  const artwork = createFallbackArtwork({
    lookUp,
    cache,
    isEnabled: async () => true,
    tmdbKey: async () => apiKey,
    hintsFor: async () => ({ ...programmeHintsOf([DUNE_1984]), kind: 'movie', isEpisode: false }),
    now: () => 1000,
    hitTtlMs: 100_000,
    missTtlMs: 10_000,
    staleBeforeMs: 0,
    isAllowed: async () => true,
    checkTitle: async () => { throw new Error('no title check expected') },
    ...(onYearMatched ? { onYearMatched } : {}),
  })
  return { artwork, cache }
}

const memoryStore = () => {
  const rows = new Map()
  return {
    read: async (key) => rows.get(key) ?? null,
    write: async (row) => { rows.set(row.resolution_key, row) },
    markDue: async () => [],
    stamped: async () => [],
  }
}

const resolverOver = ({ artwork, guideKind = 'movie', choice = null }) => createArtResolver({
  stages: {
    'year-matched': createYearMatchedStage({
      yearMatchedSourcesFor: (title, options) => artwork.yearMatchedSourcesFor(title, options),
      chosenOriginOf: async ({ withoutChoice }) => (withoutChoice ? null : choice),
      isFilmKind: (kind) => kind === 'movie',
    }),
    choice: async () => ({ sources: [choice].filter(Boolean) }),
    own: async ({ ownSource }) => ({ sources: [ownSource].filter(Boolean) }),
    episode: async ({ recordingId }) => ({ sources: [`recording:${recordingId}`] }),
    recording: async () => ({ sources: [SAVED_RECORDING] }),
    guide: async () => ({ sources: [GUIDE_ICON] }),
  },
  kindOf: async ({ hint }) => canonicalKindOf({ guideKind, hint }),
  loadImage: async (origin) => ({ body: Buffer.from(origin) }),
  sizeOf: async () => WIDE,
  store: memoryStore(),
  now: () => 5000,
  followUpDelaysMs: [],
})

const savedPicture = (resolver, extra = {}) => resolver.resolveRecordingPicture({
  title: 'Dune', kind: 'movie', eventId: '1353487', ownSource: GUIDE_ICON, releaseYear: 1984, ...extra,
})

const shownPicture = (resolver, extra = {}) => resolver.resolve({ title: 'Dune', recordingId: 'rec-1', releaseYear: 1984, ...extra })

test('a Dune (1984) recording saves and shows the TMDB 841 picture, not the guide icon', async () => {
  const { artwork, cache } = fallbackWith()
  cache.rows.set(DUNE_KEY, FLAGGED)
  const resolver = resolverOver({ artwork })
  const saved = await savedPicture(resolver)
  assert.deepEqual([saved.stage, saved.origin], ['year-matched', LYNCH_PICTURE])
  const shown = await shownPicture(resolver)
  assert.deepEqual([shown.stage, shown.origin], ['year-matched', LYNCH_PICTURE])
  const shelf = await resolver.resolve({ title: 'Dune', kind: 'movie' })
  assert.deepEqual([shelf.stage, shelf.origin], ['year-matched', LYNCH_PICTURE])
})

test('an owner artwork choice wins over the year-matched picture', async () => {
  const { artwork, cache } = fallbackWith()
  cache.rows.set(DUNE_KEY, FLAGGED)
  const resolver = resolverOver({ artwork, choice: OWNER_CHOICE })
  assert.equal((await savedPicture(resolver)).origin, GUIDE_ICON)
  assert.equal((await shownPicture(resolver)).origin, SAVED_RECORDING)
  assert.equal((await resolver.resolve({ title: 'Dune', kind: 'movie' })).origin, OWNER_CHOICE)
})

test('a series recording is unchanged', async () => {
  const { artwork, cache } = fallbackWith()
  cache.rows.set(DUNE_KEY, FLAGGED)
  const resolver = resolverOver({ artwork, guideKind: 'series' })
  const saved = await savedPicture(resolver, { kind: 'series' })
  assert.deepEqual([saved.stage, saved.origin], ['own', GUIDE_ICON])
  const shown = await shownPicture(resolver)
  assert.deepEqual([shown.stage, shown.origin], ['episode', SAVED_RECORDING])
})

test('with no TMDB key a film recording is unchanged', async () => {
  const { artwork, cache } = fallbackWith({ apiKey: null })
  cache.rows.set(DUNE_KEY, FLAGGED)
  const resolver = resolverOver({ artwork })
  assert.deepEqual((await savedPicture(resolver)).origin, GUIDE_ICON)
  assert.deepEqual((await shownPicture(resolver)).origin, SAVED_RECORDING)
})

test('a film recording with no year of its own keeps its saved picture', async () => {
  const { artwork, cache } = fallbackWith()
  cache.rows.set(DUNE_KEY, FLAGGED)
  const resolver = resolverOver({ artwork })
  assert.equal((await shownPicture(resolver, { releaseYear: null })).origin, SAVED_RECORDING)
  assert.equal((await savedPicture(resolver, { releaseYear: null })).origin, GUIDE_ICON)
})

test('a recording release year comes from its description, else from its film year', () => {
  assert.equal(recordingReleaseYearOf(DUNE_1984), 1984)
  assert.equal(recordingReleaseYearOf({ title: 'Dune', synopsis: 'A prophet on a desert planet.', year: 1984 }), 1984)
  assert.equal(recordingReleaseYearOf({ title: 'Bluey', synopsis: 'Keepy Uppy.', year: 2018, season: 1, episode: 4 }), null)
})

const resaveWith = ({ artwork, rows, choice = null, saves, downloads = [] }) => resaveYearMatchedRecordings({
  title: 'Dune',
  loadRows: async () => rows,
  yearMatchFor: (title, options) => artwork.yearMatchFor(title, options),
  hasOwnerChoice: async () => Boolean(choice),
  loadImage: async (origin) => {
    downloads.push(origin)
    return { body: Buffer.from(origin), contentType: 'image/jpeg' }
  },
  save: async ({ recordingId, image, originKey }) => { saves.push([recordingId, image.body.toString(), originKey]) },
})

const DUNE_ROWS = [
  { recording_id: 'rec-1', ...DUNE_1984 },
  { recording_id: 'rec-2', title: 'Dune', synopsis: 'Paul Atreides unites the Fremen. (2021)' },
  { recording_id: 'rec-3', title: 'Dune', synopsis: 'A prophet on a desert planet.' },
  { recording_id: 'rec-4', title: 'Dune', ...DUNE_1984, purged_at: 1 },
  { recording_id: 'rec-5', ...DUNE_1984, title: 'Dune Drifter' },
]

test('a recording saved before the flag gets the year-matched picture once the flag arrives', async () => {
  const saves = []
  const lookUp = async () => ({ sources: [LYNCH_PICTURE], reference: 'tmdb:movie:841|titles=shared-1984' })
  let arrived = null
  const { artwork } = fallbackWith({ lookUp, onYearMatched: () => { arrived = resaveWith({ artwork, rows: DUNE_ROWS, saves }) } })
  assert.deepEqual(await artwork.sourcesFor('Dune', { kind: 'movie' }), [LYNCH_PICTURE])
  assert.deepEqual(await arrived, ['rec-1'])
  assert.deepEqual(saves, [['rec-1', LYNCH_PICTURE, originKeyOf(LYNCH_PICTURE)]])
})

test('a flag never replaces saved recording pictures when the owner chose the artwork', async () => {
  const saves = []
  const { artwork, cache } = fallbackWith()
  cache.rows.set(DUNE_KEY, FLAGGED)
  assert.deepEqual(await resaveWith({ artwork, rows: DUNE_ROWS, choice: OWNER_CHOICE, saves }), [])
  assert.deepEqual(saves, [])
})

test('a flag downloads the TMDB picture once per title and skips recordings already saved from it', async () => {
  const saves = []
  const downloads = []
  const { artwork, cache } = fallbackWith()
  cache.rows.set(DUNE_KEY, FLAGGED)
  const rows = [
    { recording_id: 'rec-1', ...DUNE_1984, image_path: 'recordings/rec-1' },
    { recording_id: 'rec-6', ...DUNE_1984, image_path: null },
    { recording_id: 'rec-7', ...DUNE_1984, image_path: recordingImagePathOf({ recordingId: 'rec-7', version: '9-9', originKey: originKeyOf(LYNCH_PICTURE) }) },
  ]
  assert.deepEqual(await resaveWith({ artwork, rows, saves, downloads }), ['rec-1', 'rec-6'])
  assert.deepEqual(downloads, [LYNCH_PICTURE])
})

test('a recording picture path carries its file version and source, and the card URL carries the version', () => {
  const imagePath = recordingImagePathOf({ recordingId: 'rec-1', version: '1234-5678', originKey: 'abc' })
  assert.equal(imagePath, 'recordings/rec-1@1234-5678@abc')
  assert.equal(imagePathVersionOf(imagePath), '1234-5678')
  assert.equal(imagePathOriginKeyOf(imagePath), 'abc')
  assert.equal(recordingImageUrlOf({ recordingId: 'rec-1', imagePath, width: 384 }), '/api/recordings/rec-1/image?w=384&v=1234-5678')
  assert.equal(recordingImageUrlOf({ recordingId: 'rec-1', imagePath: 'recordings/rec-1', width: 384 }), '/api/recordings/rec-1/image?w=384')
  assert.equal(recordingImageUrlOf({ recordingId: 'rec 1', imagePath: 'recordings/rec 1' }), '/api/recordings/rec%201/image')
  assert.equal(imagePathOriginKeyOf('recordings/rec-1'), null)
})
