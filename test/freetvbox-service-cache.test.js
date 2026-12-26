import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { readFileSync } from 'node:fs'

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-box-cache-'))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { listServiceMuxes } = await import('../src/tvheadend.js')

const BOX = JSON.parse(readFileSync(new URL('./fixtures/tvh/freetvbox.json', import.meta.url), 'utf8'))
const tvh = { networkGridFails: true, serviceGridReads: 0 }

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://tvh')
  res.setHeader('Content-Type', 'application/json')
  if (pathname === '/api/mpegts/network/grid' && tvh.networkGridFails) {
    res.statusCode = 500
    return res.end('{}')
  }
  if (pathname === '/api/mpegts/service/grid') tvh.serviceGridReads += 1
  const replies = {
    '/api/mpegts/service/grid': BOX['service-grid'],
    '/api/mpegts/mux/grid': BOX['mux-grid'],
    '/api/mpegts/network/grid': BOX['network-grid'],
  }
  res.end(JSON.stringify(replies[pathname] || {}))
})

const conn = () => ({ url: `http://127.0.0.1:${server.address().port}`, username: '', password: '' })

before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)))

after(async () => {
  server.close()
  await fs.rm(tmpDir, { recursive: true, force: true })
})

test('listServiceMuxes: a failed network grid is not cached, and box muxes keep 4 tuners meanwhile', async () => {
  const partial = await listServiceMuxes(conn())
  assert.equal(partial.get('svc10hd').streamLimit, 4)
  await listServiceMuxes(conn())
  assert.equal(tvh.serviceGridReads, 2)
  tvh.networkGridFails = false
  await listServiceMuxes(conn())
  await listServiceMuxes(conn())
  assert.equal(tvh.serviceGridReads, 3)
})
