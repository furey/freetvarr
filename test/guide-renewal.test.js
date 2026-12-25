import { test } from 'node:test'
import assert from 'node:assert/strict'

import { startAppWith, startFakeTvheadend } from './setup/app-server.js'

const nowS = Math.floor(Date.now() / 1000)
const eventOf = (eventId, title) => ({ eventId, title, channelUuid: 'nine', start: nowS + 3600, stop: nowS + 7200 })
const bodyOf = ({ eventId, title, start, stop }) => ({ channel_id: 'nine', program_id: eventId, title, start: start * 1000, stop: stop * 1000 })
const fullReads = (tvh) => tvh.calls.filter((call) => call.name === 'epg/events/grid' && !call.query.channel).length

const appWithGuide = async (t, event) => {
  const tvh = await startFakeTvheadend()
  tvh.channels = ['nine']
  tvh.events = [event]
  t.after(() => tvh.stop())
  const app = await startAppWith({ tvheadendUrl: tvh.url })
  t.after(() => app.stop())
  await app.get('/api/epg/guide')
  tvh.calls = []
  const listed = async () => (await app.get('/api/epg/guide')).body.programs?.nine?.map((programme) => programme.title)
  return { app, tvh, listed }
}

test('a refused Record loads the guide again, once a minute, and the next press works', async (t) => {
  const old = eventOf(1, 'News')
  const { app, tvh, listed } = await appWithGuide(t, old)
  const current = eventOf(2, 'Cricket')
  tvh.events = [current]
  const refusals = await Promise.all([1, 2, 3].map(() => app.post('/api/epg/record', bodyOf(old))))
  assert.deepEqual(refusals.map((result) => result.status), [502, 502, 502])
  assert.deepEqual(await listed(), ['Cricket'])
  for (let i = 0; i < 4; i++) await app.post('/api/epg/record', bodyOf(old))
  assert.deepEqual(await listed(), ['Cricket'])
  assert.equal(fullReads(tvh), 1)
  assert.equal((await app.post('/api/epg/record', bodyOf(current))).body.uuid, 'made-2')
})

test('a refused Cancel loads the guide again', async (t) => {
  const old = eventOf(1, 'News')
  const { app, tvh, listed } = await appWithGuide(t, old)
  tvh.events = [eventOf(2, 'Cricket')]
  assert.equal((await app.post('/api/epg/cancel', bodyOf(old))).status, 502)
  assert.deepEqual(await listed(), ['Cricket'])
})

test('a refused Record series loads the guide again', async (t) => {
  const old = eventOf(1, 'News')
  const { app, tvh, listed } = await appWithGuide(t, old)
  tvh.events = [eventOf(2, 'Cricket')]
  const page = { ...bodyOf(old), title: 'Tennis', series_link: 'nine|tennis' }
  assert.equal((await app.post('/api/epg/record-series', page)).status, 502)
  assert.deepEqual(await listed(), ['Cricket'])
})

test('when that load fails, the guide keeps its saved copy', async (t) => {
  const old = eventOf(1, 'News')
  const { app, tvh, listed } = await appWithGuide(t, old)
  tvh.events = [eventOf(2, 'Cricket')]
  tvh.fail = { 'channel/grid': 500 }
  assert.equal((await app.post('/api/epg/record', bodyOf(old))).status, 502)
  assert.deepEqual(await listed(), ['News'])
  assert.deepEqual(await listed(), ['News'])
})

test('Record again finds a stored skip after the guide moved the episode', async (t) => {
  const old = eventOf(1, 'Castle')
  const { app, tvh, listed } = await appWithGuide(t, old)
  tvh.autorecs = [{ uuid: 'rule', enabled: true, title: 'Castle', name: 'Castle', channel: 'nine', comment: 'freetvarr' }]
  await app.get('/api/epg/state?fresh=1')
  assert.equal((await app.post('/api/epg/cancel', bodyOf(old))).body.pendingSkip, true)
  const moved = { ...old, eventId: 2, start: old.start + 300, stop: old.stop + 300 }
  tvh.events = [moved]
  await app.post('/api/epg/record', bodyOf(eventOf(9, 'Tennis')))
  assert.deepEqual(await listed(), ['Castle'])
  assert.equal((await app.post('/api/epg/record', bodyOf(moved))).body.pendingSkipRemoved, true)
  assert.deepEqual(tvh.entries, [])
})

test('while TVHeadend hangs, every reader gets the saved copy within the same two seconds, and later the new one', async (t) => {
  const old = eventOf(1, 'News')
  const { app, tvh, listed } = await appWithGuide(t, old)
  tvh.events = [eventOf(2, 'Cricket')]
  tvh.fail = { 'channel/grid': 'hang' }
  const refusedAt = Date.now()
  await app.post('/api/epg/record', bodyOf(old))
  const routes = ['/api/epg/guide', '/api/epg/now?all=1', '/api/epg/now', '/api/epg/search?q=news', `/api/epg/programme?channel=nine&start=${old.start * 1000}`]
  const answers = await Promise.all([...routes, ...routes].map((route) => app.get(route)))
  const waitedMs = Date.now() - refusedAt
  assert.ok(waitedMs > 1500 && waitedMs < 3500, `waited ${waitedMs} ms`)
  assert.deepEqual([...new Set(answers.map((answer) => answer.status))], [200])
  assert.equal(answers[4].body.programme.title, 'News')
  const readAt = Date.now()
  assert.deepEqual(await listed(), ['News'])
  assert.ok(Date.now() - readAt < 500)
  tvh.fail = {}
  tvh.release()
  for (let i = 0; i < 50 && (await listed())[0] !== 'Cricket'; i++) await new Promise((resolve) => setTimeout(resolve, 50))
  assert.deepEqual(await listed(), ['Cricket'])
})
