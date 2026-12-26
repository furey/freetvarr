import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import fs from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-redirect-'))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { fetchProgrammeImageOrThrow, openChannelStream, openDvrFile, tvhRead, tvhWrite, verifyLogin } = await import('../src/tvheadend.js')

const servers = []
const serve = async (handler) => {
  const server = http.createServer(handler).listen(0, '127.0.0.1')
  servers.push(server)
  await once(server, 'listening')
  return `http://127.0.0.1:${server.address().port}`
}

const targetRequests = []
let targetUrl
let frontUrl
let locationOf
let statusOfRedirect

before(async () => {
  targetUrl = await serve((req, res) => {
    targetRequests.push(`${req.method} ${req.url}`)
    if (req.url.includes('dvr/entry') && !req.headers.authorization) return res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="tvheadend"' }).end()
    res.setHeader('Content-Type', 'application/json')
    res.end('{"sw_version":"4.3"}')
  })
  frontUrl = await serve((req, res) => {
    if (req.url.endsWith('/login')) return res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="tvheadend"' }).end()
    res.writeHead(statusOfRedirect, { Location: locationOf(req.url) }).end()
  })
})

beforeEach(() => {
  targetRequests.length = 0
  locationOf = (url) => `${onOtherHost(targetUrl)}${url}`
  statusOfRedirect = 302
})

after(async () => {
  for (const server of servers) {
    server.closeAllConnections()
    server.close()
  }
  await fs.rm(tmpDir, { recursive: true, force: true })
})

const onOtherHost = (url) => url.replace('127.0.0.1', 'localhost')
const connAt = (url) => ({ url, username: '', password: '' })
const sayingToSave = (address) => ({ code: 'redirected', message: `The TVHeadend URL redirects to ${address}. Save ${address} as the TVHeadend URL.` })

test('TVHeadend calls: a redirect to another host is not followed, and the message names the address to save', async () => {
  const conn = connAt(frontUrl)
  const calls = {
    read: () => tvhRead('serverinfo', { limit: 1 }, conn),
    write: () => tvhWrite('channel/create', { name: 'x' }, conn),
    recording: () => openDvrFile({ uuid: 'rec-1', conn }),
    stream: () => openChannelStream({ channelId: 'nine', conn }),
  }
  for (const [name, call] of Object.entries(calls)) await assert.rejects(call(), sayingToSave(onOtherHost(targetUrl)), name)
  assert.equal((await verifyLogin({ url: frontUrl, username: 'admin', password: 'x' })).ok, false)
  assert.equal(await fetchProgrammeImageOrThrow({ source: 'imagecache/1', conn }), null)
  assert.deepEqual(targetRequests, [])
})

test('TVHeadend calls: a redirect on the same host is followed, and a write keeps its body or is refused', async () => {
  locationOf = (url) => `${targetUrl}${url}`
  const conn = connAt(frontUrl)
  for (const status of [301, 302, 307, 308]) {
    statusOfRedirect = status
    assert.deepEqual(await tvhRead('serverinfo', {}, conn), { sw_version: '4.3' })
  }
  assert.deepEqual(await tvhWrite('channel/create', { name: 'x' }, conn), { sw_version: '4.3' })
  assert.equal(targetRequests.at(-1), 'POST /api/channel/create')
  statusOfRedirect = 301
  await assert.rejects(tvhWrite('channel/create', { name: 'x' }, conn), sayingToSave(targetUrl))
  assert.equal(targetRequests.filter((line) => line.includes('channel/create')).length, 1)
})

test('TVHeadend redirects: http to https and a path prefix give the address behind the proxy', async () => {
  const cases = [
    ['', (url) => `https://tv.example.com${url}`, 'https://tv.example.com'],
    ['/tvheadend', (url) => `https://tv.example.com${url}`, 'https://tv.example.com/tvheadend'],
  ]
  for (const [prefix, location, address] of cases) {
    locationOf = location
    await assert.rejects(tvhRead('serverinfo', {}, connAt(`${frontUrl}${prefix}`)), sayingToSave(address))
  }
})

test('TVHeadend redirects: a sign-in page or a loop names no address to save', async () => {
  for (const location of ['https://auth.example.com/login?next=x', 'ftp://nas/api/serverinfo', '/api/serverinfo', 'http://[']) {
    locationOf = () => location
    await assert.rejects(tvhRead('serverinfo', {}, connAt(frontUrl)), (err) => err.code === 'redirected'
      && err.message.startsWith('The TVHeadend URL redirects to another page.'), location)
  }
})
