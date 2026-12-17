import { test } from 'node:test'
import assert from 'node:assert/strict'

import { entriesToSkip, matchesPendingSkip, skipsAwaitingEntry, skipsHeldByEntries, splitPendingSkips } from '../src/pending-skips.js'

const START = Date.UTC(2026, 9, 28, 1, 0, 0)

const skip = { programId: '476702', channelId: 'nine', name: '1 Euro House', startDate: START, endDate: START + 3_600_000 }

const entry = (extra = {}) => ({
  uuid: 'u1',
  programId: '476702',
  channelId: 'nine',
  name: '1 Euro House',
  startDate: START,
  enabled: true,
  schedStatus: 'scheduled',
  autorecId: 'rule-1',
  ...extra,
})

test('matchesPendingSkip: matches on channel and start plus programme id or title', () => {
  assert.equal(matchesPendingSkip({ skip, entry: entry() }), true)
  assert.equal(matchesPendingSkip({ skip, entry: entry({ programId: '999' }) }), true)
  assert.equal(matchesPendingSkip({ skip, entry: entry({ name: 'Other' }) }), true)
  assert.equal(matchesPendingSkip({ skip, entry: entry({ programId: '999', name: 'Other' }) }), false)
  assert.equal(matchesPendingSkip({ skip, entry: entry({ channelId: 'seven' }) }), false)
  assert.equal(matchesPendingSkip({ skip, entry: entry({ programId: '999', startDate: START + 10 * 60_000 }) }), false)
})

test('matchesPendingSkip: the same event still matches after the guide moves its start', () => {
  assert.equal(matchesPendingSkip({ skip, entry: entry({ startDate: START + 15 * 60_000 }) }), true)
  assert.equal(matchesPendingSkip({ skip, entry: entry({ programId: '999', startDate: START + 60_000 }) }), true)
  assert.equal(matchesPendingSkip({ skip, entry: entry({ programId: '999', channelId: 'seven', startDate: START + 60_000 }) }), false)
})

test('splitPendingSkips: a skip holds the nearest airing of that title, not the next one', () => {
  const near = { ...entry({ programId: '1', startDate: START + 60_000 }), source: 'series' }
  const far = { ...entry({ programId: '2', startDate: START + 90_000 }), source: 'series' }
  const titleSkip = { ...skip, programId: 'gone' }
  const { skipped } = splitPendingSkips({ upcoming: [far, near], pendingSkips: [titleSkip] })
  assert.deepEqual(skipped.map((e) => e.programId), ['1'])
})

test('entriesToSkip: picks only enabled entries still waiting to record', () => {
  const entries = [
    entry(),
    entry({ uuid: 'u2', enabled: false }),
    entry({ uuid: 'u3', schedStatus: 'recording' }),
    entry({ uuid: 'u4', channelId: 'seven' }),
    entry({ uuid: 'u5', autorecId: null }),
  ]
  assert.deepEqual(entriesToSkip({ entries, pendingSkips: [skip] }).map(({ entry: e }) => e.uuid), ['u1'])
  assert.deepEqual(entriesToSkip({ entries, pendingSkips: [] }), [])
})

test('splitPendingSkips: moves a skipped expected episode out of upcoming', () => {
  const expected = entry({ source: 'series' })
  const timer = entry({ source: 'timer', programId: '1', channelId: 'ten', name: 'Big Brother' })
  const { upcoming, skipped } = splitPendingSkips({ upcoming: [timer, expected], pendingSkips: [skip] })
  assert.deepEqual(upcoming, [timer])
  assert.deepEqual(skipped, [{ ...expected, skipped: true }])
})

const episodeSkip = { ...skip, season: 2, episode: 9, episodeTitle: 'Thanksgiving' }

test('matchesPendingSkip: the same episode matches after the guide gives it a new id and moves it', () => {
  const moved = (extra) => entry({ programId: '999', startDate: START + 25 * 60_000, ...extra })
  assert.equal(matchesPendingSkip({ skip: episodeSkip, entry: moved({ season: 2, episode: 9 }) }), true)
  assert.equal(matchesPendingSkip({ skip: episodeSkip, entry: moved({ episodeTitle: 'thanksgiving' }) }), true)
  assert.equal(matchesPendingSkip({ skip: episodeSkip, entry: moved({ season: 2, episode: 10 }) }), false)
  assert.equal(matchesPendingSkip({ skip: episodeSkip, entry: moved({}) }), false)
  assert.equal(matchesPendingSkip({ skip: episodeSkip, entry: moved({ season: 2, episode: 9, channelId: 'seven' }) }), false)
  assert.equal(matchesPendingSkip({ skip: episodeSkip, entry: entry({ programId: '999', startDate: START + 13 * 3_600_000, season: 2, episode: 9 }) }), false)
})

test('skipsAwaitingEntry: drops skips that a disabled TVHeadend entry already holds', () => {
  const other = { ...skip, programId: '2', startDate: START + 7_200_000 }
  const entries = [entry({ enabled: false }), entry({ uuid: 'u2', programId: '2', startDate: START + 7_200_000 })]
  assert.deepEqual(skipsAwaitingEntry({ pendingSkips: [skip, other], entries }), [other])
})

test('entriesToSkip: a skip that a disabled entry holds leaves a later airing of the same episode alone', () => {
  const original = entry({ uuid: 'u1', enabled: false, season: 2, episode: 9 })
  const encore = entry({ uuid: 'u2', programId: '777', startDate: START + 3 * 3_600_000, season: 2, episode: 9 })
  const waiting = skipsAwaitingEntry({ pendingSkips: [episodeSkip], entries: [original, encore] })
  assert.deepEqual(entriesToSkip({ entries: [original, encore], pendingSkips: waiting }), [])
})

test('skipsHeldByEntries: a disabled entry holds only one skip, so a moved airing stays unheld', () => {
  const lateSkip = { ...episodeSkip, programId: 'late', startDate: START + 3 * 3_600_000 }
  const lateEntry = entry({ uuid: 'u-late', programId: 'late', startDate: START + 3 * 3_600_000, enabled: false, season: 2, episode: 9 })
  const held = skipsHeldByEntries({ pendingSkips: [episodeSkip, lateSkip], entries: [lateEntry] })
  assert.deepEqual(held.map(({ skip }) => skip.programId), ['late'])
})

test('matchesPendingSkip: episode numbers win over a shared episode address', () => {
  const uriSkip = { ...episodeSkip, episodeUri: 'crid://series/1' }
  const otherEpisode = entry({ programId: '999', startDate: START + 25 * 60_000, season: 2, episode: 10, episodeUri: 'crid://series/1' })
  assert.equal(matchesPendingSkip({ skip: uriSkip, entry: otherEpisode }), false)
})
