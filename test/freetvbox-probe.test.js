import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'

import { startAppWith, startFakeTvheadend } from './setup/app-server.js'
import { SETUP_WRITE_ROUTES } from '../src/freetvbox-setup.js'

let tvh
let app
let otherUrl

before(async () => {
  tvh = await startFakeTvheadend()
  otherUrl = tvh.url.replace('127.0.0.1', 'localhost')
  app = await startAppWith({ tvheadendUrl: tvh.url, boxPort: 'at-localhost' })
})

beforeEach(() => fs.writeFile(asksFile(), ''))

after(async () => {
  await app?.stop()
  tvh?.stop()
})

const asksFile = () => path.join(app.dir, 'box-asks.txt')
const boxAsks = async () => (await fs.readFile(asksFile(), 'utf8')).split('\n').filter((line) => line.includes('localhost'))
const allAsks = async () => (await fs.readFile(asksFile(), 'utf8')).split('\n').filter(Boolean)
const storedBoxes = () => app.database.prepare("select value from settings where key = 'freetvbox_origin'").get()?.value ?? null
const withoutToken = (method, route, body) => fetch(`${app.url}${route}`, {
  method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
})

test('a request without the CSRF token asks no box, on every route of the setup guard and on the probe', async () => {
  const routes = [...SETUP_WRITE_ROUTES, ['post', '/api/freetvbox'], ['post', '/api/tvh-bootstrap/status'], ['post', '/api/tvh-test']]
  for (const [method, route] of routes) {
    const res = await withoutToken(method.toUpperCase(), route, { url: otherUrl, tvh_url: otherUrl })
    assert.equal(res.status, 403, route)
    assert.deepEqual(await allAsks(), [], route)
  }
  assert.equal(storedBoxes(), null)
  assert.equal((await app.post('/api/tvh-bootstrap/apply', { url: otherUrl })).status, 409)
})

test('a GET asks only the saved address, whatever address it names', async () => {
  const { body } = await app.get(`/api/freetvbox?fresh=1&url=${encodeURIComponent(otherUrl)}`)
  assert.deepEqual([body.box, body.state], [false, 'refused'])
  assert.deepEqual(await allAsks(), ['http://127.0.0.1:9990/apps/tuners'])
  assert.equal(storedBoxes(), null)
})

test('a probe finds a box at another address, and only a save stores it', async () => {
  const { body } = await app.post('/api/freetvbox', { url: otherUrl })
  assert.deepEqual([body.box, body.state], [true, 'login-refused'])
  assert.equal((await app.post('/api/tvh-bootstrap/status', { url: otherUrl })).body.freetvbox, true)
  assert.equal((await app.post('/api/tvh-bootstrap/apply', { url: otherUrl })).status, 409)
  assert.equal((await app.post('/api/tvh-test', { tvh_url: otherUrl, persist: false })).body.freetvbox.box, true)
  assert.ok((await boxAsks()).length > 0)
  assert.equal(storedBoxes(), null)
  assert.equal((await app.post('/api/settings', { tvh_url: otherUrl })).status, 200)
  assert.equal(storedBoxes(), otherUrl)
})
