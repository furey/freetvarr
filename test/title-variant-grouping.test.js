import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const tmpDir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-variant-grouping-')))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { db } = await import('../src/db.js')
const { saveTitleVariants } = await import('../src/title-variants.js')
const { groupRecordingByVariant, loadVariantGroups, regroupTitleVariants } = await import('../src/title-variant-grouping.js')
const { getLibraryShow, getLibraryShows, moveRecordingsToShow, scheduledByShowKey } = await import('../src/library.js')

const BIG_BROTHER = 'Big Brother'
const AUSTRALIA = 'Big Brother Australia'
const MOVIES_ROOT = '/media/movies'

const recording = (id, overrides = {}) => ({
  recording_id: id,
  title: BIG_BROTHER,
  status: 'done',
  season: 1,
  episode: Number(id.replace(/\D/g, '')) || 1,
  aired_at: Date.UTC(2026, 10, 1) + (Number(id.replace(/\D/g, '')) || 0) * 86_400_000,
  ...overrides,
})

const libraryDeps = {
  loadSeries: async () => ({ series: [] }),
  loadRecordingNow: async () => [],
  loadFinishing: async () => [],
  loadMoviesRoot: async () => MOVIES_ROOT,
  loadChoiceStamps: async () => new Map(),
  loadOverrides: async () => new Map(),
  loadScheduled: async () => ({ upcoming: [], activeProgramIds: [] }),
  loadFolders: async () => [],
  loadEvidence: async () => new Map(),
  loadItems: async () => [],
  loadGroups: () => loadVariantGroups(),
}

const shelf = async (deps = {}) => (await getLibraryShows({ ...libraryDeps, ...deps })).shows
  .map((show) => `${show.key}:${show.counts.total}`).sort()

const seriesPage = (key) => getLibraryShow({
  ...libraryDeps,
  key,
  loadSeriesTags: async () => [],
  refreshStates: async (rows) => rows,
})

const turnOn = (titles) => saveTitleVariants({ title: BIG_BROTHER, variants: titles })

const regroup = () => regroupTitleVariants({ moviesRoot: MOVIES_ROOT })

const overridesOf = async () => Object.fromEntries((await db('recordings').orderBy('recording_id')
  .select('recording_id', 'show_title_override', 'show_title_override_auto'))
  .map((row) => [row.recording_id, row.show_title_override ? `${row.show_title_override}${row.show_title_override_auto ? ' (auto)' : ''}` : null]))

before(async () => {
  await db.migrate.latest()
})

beforeEach(async () => {
  await db('recordings').del()
  await db('series_title_variants').del()
  await db('programme_kind_overrides').del()
  await db('shows').del()
  await db('recordings').insert([
    recording('e33'),
    recording('e35', { title: AUSTRALIA }),
    recording('e36', { title: AUSTRALIA }),
  ])
})

after(async () => {
  await db.destroy()
  await fs.rm(tmpDir, { recursive: true, force: true })
})

test('without other titles, each title stays its own show', async () => {
  assert.equal(await regroup(), 0)
  assert.deepEqual(await shelf(), ['big-brother-australia:2', 'big-brother:1'])
  assert.deepEqual(await overridesOf(), { e33: null, e35: null, e36: null })
})

test('recordings under an other title that is turned on join the series on the shelf and the series page', async () => {
  await turnOn([AUSTRALIA])
  assert.equal(await regroup(), 2)
  assert.deepEqual(await shelf(), ['big-brother:3'])
  const page = await seriesPage('big-brother')
  assert.equal(page.title, BIG_BROTHER)
  assert.deepEqual(page.seasons.flatMap((season) => season.episodes.map((episode) => episode.recordingId)).sort(), ['e33', 'e35', 'e36'])
  assert.equal((await seriesPage('big-brother-australia')).key, 'big-brother')
  assert.equal(await regroup(), 0)
})

test('turning the other title off puts the grouped recordings back and stops grouping new ones', async () => {
  await turnOn([AUSTRALIA])
  await regroup()
  await turnOn([])
  await regroup()
  assert.deepEqual(await overridesOf(), { e33: null, e35: null, e36: null })
  await db('recordings').insert(recording('e37', { title: AUSTRALIA }))
  const row = await db('recordings').where({ recording_id: 'e37' }).first()
  const grouped = await groupRecordingByVariant({ row, groups: await loadVariantGroups(), moviesRoot: MOVIES_ROOT })
  assert.equal(grouped.show_title_override, null)
  assert.deepEqual(await shelf(), ['big-brother-australia:3', 'big-brother:1'])
})

test('a new recording under a turned-on other title joins the series as sync saves it', async () => {
  await turnOn([AUSTRALIA])
  await db('recordings').insert(recording('e37', { title: AUSTRALIA }))
  const row = await db('recordings').where({ recording_id: 'e37' }).first()
  const grouped = await groupRecordingByVariant({ row, groups: await loadVariantGroups(), moviesRoot: MOVIES_ROOT })
  assert.equal(grouped.show_title_override, BIG_BROTHER)
  assert.equal((await overridesOf()).e37, 'Big Brother (auto)')
})

test('a manual merge wins over the other title, and turning the title off keeps it', async () => {
  await moveRecordingsToShow({ ids: ['e35'], title: 'Big Brother Specials', loadInProgressIds: async () => new Set() })
  await moveRecordingsToShow({ ids: ['e36'], title: BIG_BROTHER, loadInProgressIds: async () => new Set() })
  await turnOn([AUSTRALIA])
  await regroup()
  assert.deepEqual(await overridesOf(), { e33: null, e35: 'Big Brother Specials', e36: BIG_BROTHER })
  await turnOn([])
  await regroup()
  assert.deepEqual(await overridesOf(), { e33: null, e35: 'Big Brother Specials', e36: BIG_BROTHER })
})

test('moving a grouped recording back to its own title keeps it apart, and undo groups it again', async () => {
  await turnOn([AUSTRALIA])
  await regroup()
  const result = await moveRecordingsToShow({ ids: ['e35'], title: AUSTRALIA, loadInProgressIds: async () => new Set() })
  assert.deepEqual(result.previous, [{ id: 'e35', title: BIG_BROTHER, automatic: true }])
  await regroup()
  assert.deepEqual(await shelf(), ['big-brother-australia:1', 'big-brother:2'])
  await moveRecordingsToShow({ ids: ['e35'], title: BIG_BROTHER, automatic: true, loadInProgressIds: async () => new Set() })
  await turnOn([])
  await regroup()
  assert.equal((await overridesOf()).e35, null)
})

test('a title that is not turned on for the series is ignored', async () => {
  await saveTitleVariants({ title: 'Survivor', variants: ['Survivor Australia'] })
  await regroup()
  assert.deepEqual(await overridesOf(), { e33: null, e35: null, e36: null })
})

test('a film never joins a series, in the movies folder or by its guide facts', async () => {
  await turnOn([AUSTRALIA])
  await db('recordings').insert([
    recording('f1', { title: AUSTRALIA, season: null, episode: null, file_path: path.join(MOVIES_ROOT, 'Big Brother Australia (2026).ts') }),
    recording('f2', { title: AUSTRALIA, season: null, episode: null, duration_s: 6000, genres_json: JSON.stringify([16]) }),
  ])
  await regroup()
  const overrides = await overridesOf()
  assert.equal(overrides.f1, null)
  assert.equal(overrides.f2, null)
  assert.equal(overrides.e35, 'Big Brother (auto)')
})

for (const kind of ['movie', 'one-off']) {
  test(`a title marked as ${kind} never joins a series`, async () => {
    await turnOn([AUSTRALIA])
    await db('programme_kind_overrides').insert({ show_key: 'big-brother-australia', kind, updated_at: 1 })
    await regroup()
    assert.deepEqual(await overridesOf(), { e33: null, e35: null, e36: null })
  })
}

test('a title with its own folder that you set up never joins a series', async () => {
  await turnOn([AUSTRALIA])
  await db('shows').insert({ show_pattern: AUSTRALIA, dest_folder: AUSTRALIA, enabled: true, origin: 'user' })
  await regroup()
  assert.deepEqual(await overridesOf(), { e33: null, e35: null, e36: null })
})

test('a title that is itself a series with other titles never joins another series', async () => {
  await turnOn([AUSTRALIA])
  await saveTitleVariants({ title: AUSTRALIA, variants: ['Big Brother Australia 2026'] })
  await regroup()
  assert.deepEqual(await overridesOf(), { e33: null, e35: null, e36: null })
})

test('a title on for two series joins the series whose key sorts first, whatever the order it was turned on', async () => {
  await saveTitleVariants({ title: 'Big Brother', variants: ['BB Australia'] })
  await saveTitleVariants({ title: 'Big Brother AU', variants: ['BB Australia'] })
  await db('recordings').insert(recording('e40', { title: 'BB Australia' }))
  await regroup()
  assert.equal((await overridesOf()).e40, 'Big Brother (auto)')
  await db('series_title_variants').del()
  await saveTitleVariants({ title: 'Big Brother AU', variants: ['BB Australia'] })
  await saveTitleVariants({ title: 'Big Brother', variants: ['BB Australia'] })
  await regroup()
  assert.equal((await overridesOf()).e40, 'Big Brother (auto)')
})

test('when the other titles cannot be read, grouped recordings keep their marks', async () => {
  await turnOn([AUSTRALIA])
  await regroup()
  const row = await db('recordings').where({ recording_id: 'e35' }).first()
  assert.equal(await groupRecordingByVariant({ row, groups: null }), row)
  const broken = (table) => (table === 'series_title_variants' ? { orderBy: () => ({ select: async () => { throw new Error('locked') } }) } : db(table))
  await assert.rejects(regroupTitleVariants({ database: broken, moviesRoot: MOVIES_ROOT }), /locked/)
  assert.equal((await overridesOf()).e35, 'Big Brother (auto)')
})

test('undoing the database change clears only the automatic groupings', async () => {
  await turnOn([AUSTRALIA])
  await regroup()
  await moveRecordingsToShow({ ids: ['e33'], title: 'Big Brother Specials', loadInProgressIds: async () => new Set() })
  const migration = await import('../migrations/0060_title_variant_grouping.js')
  await migration.down(db)
  const rows = await db('recordings').orderBy('recording_id').select('recording_id', 'show_title_override')
  assert.deepEqual(rows.map((row) => row.show_title_override), ['Big Brother Specials', null, null])
  await migration.up(db)
})

test('an other title saved before the series name was stored takes the name from the library', async () => {
  await db('series_title_variants').insert({ series_key: 'big-brother', title: AUSTRALIA })
  await regroup()
  assert.equal((await overridesOf()).e35, 'Big Brother (auto)')
  assert.deepEqual(await db('series_title_variants').pluck('series_title'), [BIG_BROTHER])
})

test('a recording in progress and a scheduled airing under the other title show with the series', async () => {
  await turnOn([AUSTRALIA])
  const groups = await loadVariantGroups()
  const live = { dvrUuid: 'dvr-37', title: AUSTRALIA, start: Date.UTC(2026, 11, 7), stop: Date.UTC(2026, 11, 7, 1) }
  assert.deepEqual(await shelf({ loadRecordingNow: async () => [live] }), ['big-brother-australia:2', 'big-brother:2'])
  const shows = (await getLibraryShows({ ...libraryDeps, loadRecordingNow: async () => [live] })).shows
  assert.equal(shows.find((show) => show.key === 'big-brother').recordingNow, true)
  const nowMs = Date.UTC(2026, 11, 7)
  const upcoming = [{ programId: 9, name: AUSTRALIA, seriesLinkId: 'derived-link', startDate: nowMs + 3_600_000, endDate: nowMs + 7_200_000 }]
  assert.deepEqual([...scheduledByShowKey({ upcoming, groups, nowMs }).keys()], ['big-brother'])
  assert.deepEqual([...scheduledByShowKey({ upcoming, nowMs }).keys()], ['big-brother-australia'])
})

test('a film recording now under the other title stays apart from the series', async () => {
  await turnOn([AUSTRALIA])
  await regroup()
  const film = { dvrUuid: 'dvr-film', title: AUSTRALIA, genres: [16], start: Date.UTC(2026, 11, 7), stop: Date.UTC(2026, 11, 7, 2) }
  const shows = (await getLibraryShows({ ...libraryDeps, loadRecordingNow: async () => [film] })).shows
  assert.deepEqual(shows.map((show) => `${show.key}:${show.counts.total}`).sort(), ['big-brother-australia:1', 'big-brother:3'])
  assert.equal(shows.find((show) => show.key === 'big-brother').kind, 'show')
})
