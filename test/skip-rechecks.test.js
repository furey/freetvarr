import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { dvrEntryOf, startAppWith, startFakeTvheadend } from './setup/app-server.js'

const NOW_S = Math.floor(Date.now() / 1000)
const EPISODE = {
  eventId: 1, title: 'Bull', channelUuid: 'nine', episodeUri: 'crid://example/bull-1',
  start: NOW_S + 3 * 3600, stop: NOW_S + 4 * 3600,
}
const RULE = { uuid: 'rule', enabled: true, title: '^Bull$', name: 'Bull', channel: 'nine', comment: 'freetvarr' }
const BODY = { channel_id: 'nine', program_id: 1, title: 'Bull', start: EPISODE.start * 1000, stop: EPISODE.stop * 1000 }
const WAIT_LIMIT_MS = 15_000

const bookedBy = (uuid) => dvrEntryOf(uuid, EPISODE, { autorec: 'rule' })

const startWithSeries = async (t) => {
  const tvh = await startFakeTvheadend()
  Object.assign(tvh, { channels: ['nine'], events: [EPISODE], autorecs: [RULE], entries: [bookedBy('first')] })
  t.after(() => tvh.stop())
  const app = await startAppWith({ tvheadendUrl: tvh.url, preloads: ['quick-skip-rechecks'] })
  t.after(() => app.stop())
  await app.get('/api/epg/guide')
  return { tvh, app }
}

const bookAgain = (tvh, uuid) => { tvh.entries = [bookedBy(uuid)] }

const untilOff = async (tvh) => {
  const deadline = Date.now() + WAIT_LIMIT_MS
  while (tvh.entries[0].enabled && Date.now() < deadline) await sleep(50)
  return !tvh.entries[0].enabled
}

test('a skipped episode that TVHeadend books again is off again soon, with no page open', async (t) => {
  const { tvh, app } = await startWithSeries(t)
  assert.equal((await app.post('/api/epg/cancel', BODY)).status, 200)
  assert.equal(tvh.entries[0].enabled, false)
  bookAgain(tvh, 'second')
  assert.ok(await untilOff(tvh))
  bookAgain(tvh, 'third')
  assert.ok(await untilOff(tvh))
})

test('a skip stays after the owner pauses and resumes the series', async (t) => {
  const { tvh, app } = await startWithSeries(t)
  assert.equal((await app.post('/api/epg/cancel', BODY)).status, 200)
  await sleep(4000)
  const seriesLinkIds = (await app.get('/api/epg/state?fresh=1')).body.seriesTags.map((tag) => tag.id)
  for (const paused of [true, false]) {
    assert.equal((await app.post('/api/epg/pause-series', { series_link_ids: seriesLinkIds, paused })).status, 200)
  }
  bookAgain(tvh, 'second')
  assert.ok(await untilOff(tvh))
  bookAgain(tvh, 'third')
  assert.ok(await untilOff(tvh))
})
