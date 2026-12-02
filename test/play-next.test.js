import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PLAY_NEXT_KEY,
  UP_NEXT_COUNTDOWN_S,
  loadPlayNextAutomatically,
  savePlayNextAutomatically,
  nextEpisodeOf,
  upNextPlanOf,
  initialCountdown,
  countdownAfter,
  isCountdownDone,
  upNextEpisodeLineOf,
} from '../src/web/play-next.js'

const episodeOf = (recordingId, fields = {}) => ({ recordingId, playable: true, failed: false, watched: false, ...fields })

const seriesOf = (episodes, kind = 'show') => ({ kind, seasons: [{ season: null, episodes }] })

const memoryStorage = (initial = {}) => {
  const data = { ...initial }
  return { data, getItem: (key) => data[key] ?? null, setItem: (key, value) => { data[key] = value } }
}

test('nextEpisodeOf picks the next episode by season and episode, not list order', () => {
  const show = seriesOf([
    episodeOf('s2e1', { season: 2, episode: 1 }),
    episodeOf('s1e3', { season: 1, episode: 3 }),
    episodeOf('s1e2', { season: 1, episode: 2 }),
  ])
  assert.equal(nextEpisodeOf({ show, recordingId: 's1e2' }).recordingId, 's1e3')
  assert.equal(nextEpisodeOf({ show, recordingId: 's1e3' }).recordingId, 's2e1')
})

test('nextEpisodeOf orders unnumbered episodes by aired date', () => {
  const show = seriesOf([
    episodeOf('later', { airedAt: 3000 }),
    episodeOf('first', { airedAt: 1000 }),
    episodeOf('second', { airedAt: 2000 }),
  ])
  assert.equal(nextEpisodeOf({ show, recordingId: 'first' }).recordingId, 'second')
})

test('nextEpisodeOf skips watched, failed, unplayable, scheduled, and recording episodes', () => {
  const show = seriesOf([
    episodeOf('e1', { season: 1, episode: 1 }),
    episodeOf('e2', { season: 1, episode: 2, watched: true }),
    episodeOf('e3', { season: 1, episode: 3, failed: true }),
    episodeOf('e4', { season: 1, episode: 4, playable: false }),
    episodeOf('e5', { season: 1, episode: 5, scheduled: true }),
    episodeOf('e6', { season: 1, episode: 6, inProgress: { phase: 'recording' } }),
    episodeOf('e7', { season: 1, episode: 7 }),
  ])
  assert.equal(nextEpisodeOf({ show, recordingId: 'e1' }).recordingId, 'e7')
})

test('nextEpisodeOf skips a later repeat of the episode just finished', () => {
  const show = seriesOf([
    episodeOf('e1', { season: 1, episode: 1, airedAt: 1000 }),
    episodeOf('e1-repeat', { season: 1, episode: 1, airedAt: 5000 }),
    episodeOf('e2', { season: 1, episode: 2, airedAt: 2000 }),
  ])
  assert.equal(nextEpisodeOf({ show, recordingId: 'e1' }).recordingId, 'e2')
})

test('nextEpisodeOf skips an unnumbered repeat with the same title and description', () => {
  const show = seriesOf([
    episodeOf('first', { airedAt: 1000, episodeTitle: 'Pilot', synopsis: 'It begins.' }),
    episodeOf('repeat', { airedAt: 2000, episodeTitle: 'Pilot', synopsis: 'It begins.' }),
    episodeOf('second', { airedAt: 3000, episodeTitle: 'Part two', synopsis: 'It goes on.' }),
  ])
  assert.equal(nextEpisodeOf({ show, recordingId: 'first' }).recordingId, 'second')
})

test('nextEpisodeOf keeps unnumbered episodes that have no title or description', () => {
  const show = seriesOf([episodeOf('a', { airedAt: 1 }), episodeOf('b', { airedAt: 2 })])
  assert.equal(nextEpisodeOf({ show, recordingId: 'a' }).recordingId, 'b')
})

test('nextEpisodeOf returns null at the end of the series, never wrapping to earlier episodes', () => {
  const show = seriesOf([episodeOf('e1', { season: 1, episode: 1 }), episodeOf('e2', { season: 1, episode: 2 })])
  assert.equal(nextEpisodeOf({ show, recordingId: 'e2' }), null)
})

test('nextEpisodeOf returns null for films, one-offs, and unknown recordings', () => {
  const episodes = [episodeOf('a', { airedAt: 1 }), episodeOf('b', { airedAt: 2 })]
  assert.equal(nextEpisodeOf({ show: seriesOf(episodes, 'movie'), recordingId: 'a' }), null)
  assert.equal(nextEpisodeOf({ show: seriesOf(episodes, 'oneoff'), recordingId: 'a' }), null)
  assert.equal(nextEpisodeOf({ show: seriesOf(episodes), recordingId: 'missing' }), null)
  assert.equal(nextEpisodeOf({ show: null, recordingId: 'a' }), null)
})

const basePlan = {
  hasNext: true, remainingS: 15, finished: false, cancelled: false, mini: false,
  playingOnTv: false, infoOpen: false, autoPlay: true, paused: false,
}

test('upNextPlanOf shows and counts down in the last 20 seconds', () => {
  assert.deepEqual(upNextPlanOf(basePlan), { shown: true, counting: true })
  assert.deepEqual(upNextPlanOf({ ...basePlan, remainingS: 21 }), { shown: false, counting: false })
  assert.deepEqual(upNextPlanOf({ ...basePlan, remainingS: 40, finished: true, paused: true }), { shown: true, counting: true })
})

test('upNextPlanOf hides the card with no next episode, after cancel, in the Miniplayer, or with Info open', () => {
  for (const change of [{ hasNext: false }, { cancelled: true }, { mini: true }, { infoOpen: true }]) {
    assert.deepEqual(upNextPlanOf({ ...basePlan, ...change }), { shown: false, counting: false })
  }
})

test('upNextPlanOf offers the button without a countdown when auto-play is off, on a TV, or paused before the end', () => {
  for (const change of [{ autoPlay: false }, { playingOnTv: true }, { paused: true }]) {
    assert.deepEqual(upNextPlanOf({ ...basePlan, ...change }), { shown: true, counting: false })
  }
})

test('countdown follows a clock deadline, not the number of ticks', () => {
  let state = countdownAfter(initialCountdown, { type: 'start', nowMs: 1000 })
  state = countdownAfter(state, { type: 'tick', nowMs: 1000 + 3500 })
  assert.equal(state.leftS, 7)
  state = countdownAfter(state, { type: 'tick', nowMs: 1000 + 9200 })
  assert.equal(state.leftS, 1)
  assert.equal(isCountdownDone(state), false)
  state = countdownAfter(state, { type: 'tick', nowMs: 1000 + 30000 })
  assert.equal(state.leftS, 0)
  assert.equal(isCountdownDone(state), true)
})

test('hold keeps the seconds left and start resumes from them', () => {
  let state = countdownAfter(initialCountdown, { type: 'start', nowMs: 0 })
  state = countdownAfter(state, { type: 'hold', nowMs: 4200 })
  assert.equal(state.leftS, 6)
  assert.equal(countdownAfter(state, { type: 'tick', nowMs: 60000 }).leftS, 6)
  state = countdownAfter(state, { type: 'start', nowMs: 60000 })
  assert.equal(countdownAfter(state, { type: 'tick', nowMs: 62000 }).leftS, 4)
})

test('cancel stops the countdown and reset starts it again', () => {
  const started = countdownAfter(initialCountdown, { type: 'start', nowMs: 0 })
  const cancelled = countdownAfter(started, { type: 'cancel', nowMs: 1000 })
  assert.equal(countdownAfter(cancelled, { type: 'tick', nowMs: 60000 }).leftS, UP_NEXT_COUNTDOWN_S)
  assert.equal(isCountdownDone({ ...cancelled, leftS: 0 }), false)
  assert.deepEqual(countdownAfter(cancelled, { type: 'reset' }), initialCountdown)
})

test('the auto-play setting defaults on and saves per device', () => {
  const storage = memoryStorage()
  assert.equal(loadPlayNextAutomatically(storage), true)
  savePlayNextAutomatically(storage, false)
  assert.equal(storage.data[PLAY_NEXT_KEY], '0')
  assert.equal(loadPlayNextAutomatically(storage), false)
  assert.equal(loadPlayNextAutomatically({ getItem: () => { throw new Error('blocked') } }), true)
})

test('upNextEpisodeLineOf joins season, episode, and title', () => {
  assert.equal(upNextEpisodeLineOf({ season: 2, episode: 4, episodeTitle: 'The Return' }), 'S2 E4 · The Return')
  assert.equal(upNextEpisodeLineOf({ episode: 4 }), 'E4')
  assert.equal(upNextEpisodeLineOf({ episodeTitle: 'Pilot' }), 'Pilot')
})
