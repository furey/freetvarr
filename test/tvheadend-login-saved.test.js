import { test } from 'node:test'
import assert from 'node:assert/strict'

import { startAppWith, startFakeTvheadend } from './setup/app-server.js'

const READS = ['/api/epg/state', '/api/recording-now']

const startWithLogin = async (t) => {
  const tvh = await startFakeTvheadend()
  t.after(() => tvh.stop())
  const app = await startAppWith({ tvheadendUrl: tvh.url })
  t.after(() => app.stop())
  const statuses = () => Promise.all(READS.map(async (route) => (await app.get(route)).status))
  return { tvh, app, statuses, login: { tvh_url: tvh.url, tvh_username: 'freetvarr', tvh_password: 'example' } }
}

test('recordings load straight after the owner saves a TVHeadend login that works', async (t) => {
  const { tvh, app, statuses, login } = await startWithLogin(t)
  for (const route of ['/api/settings', '/api/tvh-test']) {
    tvh.fail = { 'dvr/entry/grid_upcoming': 403 }
    await app.post('/api/settings', login)
    assert.deepEqual(await statuses(), [502, 502], route)
    tvh.fail = {}
    assert.equal((await app.get('/api/epg/state')).status, 502, `${route}: still held`)
    assert.equal((await app.post(route, login)).status, 200, route)
    assert.deepEqual(await statuses(), [200, 200], route)
  }
})

test('a connection test that saves nothing keeps the last recordings on the page', async (t) => {
  const { tvh, app, statuses, login } = await startWithLogin(t)
  const other = await startFakeTvheadend()
  t.after(() => other.stop())
  assert.deepEqual(await statuses(), [200, 200])
  tvh.fail = { 'dvr/entry/grid_upcoming': 503 }
  assert.equal((await app.post('/api/tvh-test', { ...login, tvh_url: other.url, persist: false })).status, 200)
  assert.equal((await app.get('/api/epg/state')).status, 200)
})
