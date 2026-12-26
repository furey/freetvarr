import { test } from 'node:test'
import assert from 'node:assert/strict'

import { startAppWith, startFakeTvheadend } from './setup/app-server.js'

const ROUTES = [
  ['PUT', '/api/events/settings'],
  ['POST', '/api/epg/cancel'],
  ['POST', '/api/live'],
  ['POST', '/api/library/delete'],
  ['POST', '/api/tvh-test'],
  ['POST', '/api/tvh-bootstrap/apply'],
  ['PUT', '/api/sign-in/password'],
  ['POST', '/api/recordings/none/play'],
  ['POST', '/api/watchlist'],
  ['POST', '/api/guide-sources/mode'],
]
const FLOOD = 70

test('requests without a CSRF token use up none of the owner\'s request limit', async (t) => {
  const tvh = await startFakeTvheadend()
  t.after(() => tvh.stop())
  const app = await startAppWith({ tvheadendUrl: tvh.url })
  t.after(() => app.stop())
  for (const [method, route] of ROUTES) {
    const statuses = new Set()
    for (let sent = 0; sent < FLOOD; sent += 1) statuses.add(await app.sendWithoutToken(method, route))
    assert.deepEqual([...statuses], [403], route)
    const own = await (method === 'PUT' ? app.put : app.post)(route, {})
    assert.ok(![403, 429].includes(own.status), `${route} gave ${own.status}`)
  }
})
