import { test, before, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-pending-skips-apply-'))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { db } = await import('../src/db.js')
const { withPendingSkipsApplied } = await import('../src/epg.js')
const { addPendingSkip, isStaleSkip, listPendingSkips, matchesPendingSkip, rekeyPendingSkip, removePendingSkipsFor } = await import('../src/pending-skips.js')

before(() => db.migrate.latest())

beforeEach(() => db('pending_skips').delete())

after(async () => {
  await db.destroy()
  await fs.rm(tmpDir, { recursive: true, force: true })
})

const START = Date.UTC(2026, 9, 28, 1, 0, 0)

const skipOf = (programId, startDate) => ({ programId, channelId: 'nine', name: `Show ${programId}`, startDate, endDate: startDate + 3_600_000 })

const entryOf = (uuid, skip) => ({
  uuid,
  programId: skip.programId,
  channelId: skip.channelId,
  name: skip.name,
  startDate: skip.startDate,
  enabled: true,
  schedStatus: 'scheduled',
  autorecId: 'rule-1',
})

test('withPendingSkipsApplied: one failed save keeps that skip and still applies the others', async () => {
  const failing = skipOf('1', START)
  const working = skipOf('2', START + 3_600_000)
  const state = { futureRecordings: [entryOf('u1', failing), entryOf('u2', working)], repeatRecordings: [] }
  const kept = []
  const reloaded = { futureRecordings: [], repeatRecordings: [], reloaded: true }
  const result = await withPendingSkipsApplied({
    state,
    pendingSkips: [failing, working],
    skipEntry: async ({ uuid }) => {
      if (uuid === 'u1') throw new Error('idnode/save failed')
    },
    keepSkip: async ({ skip }) => { kept.push(skip.programId) },
    reloadState: async () => reloaded,
  })
  assert.equal(result.state, reloaded)
  assert.deepEqual(result.pendingSkips, [failing])
  assert.deepEqual(kept, ['2'])
})

test('withPendingSkipsApplied: when every save fails, the loaded state comes back unchanged', async () => {
  const failing = skipOf('1', START)
  const state = { futureRecordings: [entryOf('u1', failing)], repeatRecordings: [] }
  const result = await withPendingSkipsApplied({
    state,
    pendingSkips: [failing],
    skipEntry: async () => { throw new Error('offline') },
    keepSkip: async () => assert.fail('a failed skip is not moved'),
    reloadState: async () => assert.fail('no reload when nothing changed'),
  })
  assert.equal(result.state, state)
  assert.deepEqual(result.pendingSkips, [failing])
})

const episodeSkipOf = (programId, startDate) => ({ ...skipOf(programId, startDate), name: 'Bull', season: 2, episode: 9, episodeTitle: 'Thanksgiving' })

test('withPendingSkipsApplied: re-skips an entry that TVHeadend re-created with a new id and a moved start', async () => {
  const skip = episodeSkipOf('old', START)
  const recreated = { ...entryOf('u-new', skip), programId: 'new', startDate: START + 10 * 60_000, season: 2, episode: 9 }
  const skipped = []
  const moved = []
  await withPendingSkipsApplied({
    state: { futureRecordings: [recreated], repeatRecordings: [] },
    pendingSkips: [skip],
    skipEntry: async ({ uuid }) => { skipped.push(uuid) },
    keepSkip: async ({ skip: s, entry }) => { moved.push([s.programId, entry.programId]) },
    reloadState: async () => ({ futureRecordings: [], repeatRecordings: [] }),
  })
  assert.deepEqual(skipped, ['u-new'])
  assert.deepEqual(moved, [['old', 'new']])
})

test('rekeyPendingSkip: moves the stored skip to the new entry and keeps its episode', async () => {
  const skip = episodeSkipOf('r-old', START)
  await addPendingSkip(skip)
  const entry = { programId: 'r-new', channelId: 'nine', name: 'Bull', startDate: START + 600_000, endDate: START + 4_200_000 }
  await rekeyPendingSkip({ skip, entry })
  const stored = (await listPendingSkips({ nowMs: START - 1 })).filter((s) => s.programId.startsWith('r-'))
  assert.deepEqual(stored.map((s) => [s.programId, s.startDate, s.endDate, s.season, s.episode, s.episodeTitle]), [
    ['r-new', START + 600_000, START + 4_200_000, 2, 9, 'Thanksgiving'],
  ])
})

test('removePendingSkipsFor: record again clears a skip stored under an older id', async () => {
  const skip = episodeSkipOf('x-old', START)
  await addPendingSkip(skip)
  const entry = { uuid: 'ux', programId: 'x-new', channelId: 'nine', name: 'Bull', startDate: START + 20 * 60_000, season: 2, episode: 9, enabled: false }
  assert.deepEqual(await removePendingSkipsFor({ programId: 'x-new', entry, entries: [entry], nowMs: START - 1 }), ['x-old'])
  const left = (await listPendingSkips({ nowMs: START - 1 })).filter((s) => s.programId.startsWith('x-'))
  assert.deepEqual(left, [])
  assert.deepEqual(await removePendingSkipsFor({ programId: 'x-new', entry, entries: [entry], nowMs: START - 1 }), [])
})

test('removePendingSkipsFor: record again on one airing keeps the skip of a later airing of the same episode', async () => {
  const early = episodeSkipOf('y-early', START)
  const late = episodeSkipOf('y-late', START + 3 * 3_600_000)
  await addPendingSkip(early)
  await addPendingSkip(late)
  const earlyEntry = { uuid: 'ye', programId: 'y-early', channelId: 'nine', name: 'Bull', startDate: START, season: 2, episode: 9, enabled: false }
  const lateEntry = { uuid: 'yl', programId: 'y-late', channelId: 'nine', name: 'Bull', startDate: START + 3 * 3_600_000, season: 2, episode: 9, enabled: false }
  assert.deepEqual(await removePendingSkipsFor({ programId: 'y-early', entry: earlyEntry, entries: [earlyEntry, lateEntry], nowMs: START - 1 }), ['y-early'])
  const guideEncore = { programId: 'y-other', channelId: 'nine', name: 'Bull', startDate: START + 3 * 3_600_000 + 30 * 60_000, season: 2, episode: 9 }
  assert.deepEqual(await removePendingSkipsFor({ programId: 'y-other', entry: guideEncore, nowMs: START - 1 }), [])
  const left = (await listPendingSkips({ nowMs: START - 1 })).filter((s) => s.programId.startsWith('y-'))
  assert.deepEqual(left.map((s) => s.programId), ['y-late'])
})

test('withPendingSkipsApplied: moves a held skip to its entry when the guide moved it in place', async () => {
  const skip = episodeSkipOf('h-old', START)
  const held = { ...entryOf('u-held', skip), programId: 'h-new', startDate: START + 15 * 60_000, endDate: START + 75 * 60_000, enabled: false, season: 2, episode: 9 }
  const moved = []
  await withPendingSkipsApplied({
    state: { futureRecordings: [], repeatRecordings: [], upcomingEntries: [held] },
    pendingSkips: [skip],
    skipEntry: async () => assert.fail('a held skip needs no new save'),
    keepSkip: async ({ skip: s, entry }) => { moved.push([s.programId, entry.programId]) },
    reloadState: async () => assert.fail('no reload when nothing was skipped'),
  })
  assert.deepEqual(moved, [['h-old', 'h-new']])
})

test('pending skips: a missing programme id is never stored, matched, or counted as a change', async () => {
  const skip = skipOf('n-1', START)
  const entry = { ...skip, programId: null }
  await addPendingSkip(entry)
  assert.deepEqual(await listPendingSkips({ nowMs: START - 1 }), [])
  assert.equal(isStaleSkip({ skip, entry }), false)
  assert.equal(matchesPendingSkip({ skip: { ...skip, programId: 'null', name: 'Another show' }, entry }), false)
  assert.equal(matchesPendingSkip({ skip, entry }), true)
})
