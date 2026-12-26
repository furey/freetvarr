import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { readFileSync } from 'node:fs'
import express from 'express'

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-box-apps-'))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const {
  boxAppsUrlOf, boxInputsOf, boxRetryMs, boxServicesOf, boxSubscriptionsOf, classifyBoxReply, createFreetvboxClient,
  createSeenStore, FreetvboxUnavailableError, freetvboxViewOf, readFreetvbox, useFreetvboxClient,
} = await import('../src/freetvbox.js')
const {
  aerialCountedStatus, getChannelServiceInfo, getDefaultLanguages, getTunerStatus, isHdChannel, isRadioChannel,
  listChannelTriplets, listChannels, listSubscriptions,
} = await import('../src/tvheadend.js')
const { channelSourceOf, holdersByInput, tunerVerdict } = await import('../src/live-tv.js')
const { describeTuners, tunerUseOf } = await import('../src/tuner-status.js')
const {
  FREETVBOX_SETUP_ERROR, SETUP_WRITE_ROUTES, freetvboxSetupStatus, guardedWrite, mountSetupWriteGuard, setupConnectionOf, unlessFreetvbox,
} = await import('../src/freetvbox-setup.js')
const {
  FREETVBOX_CHANNELS_TEXT, FREETVBOX_GUIDE_TEXT, FREETVBOX_LOGIN_HINT, FREETVBOX_PROBLEMS, FREETVBOX_TV_LOGIN_TEXT, freetvboxStatusText, isHandledByBox,
} = await import('../src/web/freetvbox-text.js')
const { runDoctor, freetvboxCheck } = await import('../src/doctor.js')

const sample = (name) => JSON.parse(readFileSync(new URL(`./fixtures/freetvbox/apps-tuners-${name}.json`, import.meta.url), 'utf8'))
const IDLE = sample('idle')
const ONE_LIVE = sample('one-live')
const TV_HOLDING = sample('tv-holding')
const ALL_BUSY = sample('all-busy')
const NOW = Date.UTC(2026, 11, 17, 10, 0)

const SERVICE = {
  seven: 'c1a7e0b25d3f4a6e9b8c7d6e5f4a3b21',
  sevenHd: 'c1a7e0b25d3f4a6e9b8c7d6e5f4a3b22',
  sevenTwo: 'c1a7e0b25d3f4a6e9b8c7d6e5f4a3b23',
  sbs: 'd2b8f1c36e4a5b7fac9d8e7f6a5b4c31',
  nine: 'e3c9a2d47f5b6c8abd0e9f8a7b6c5d41',
  ten: 'f4dab3e58a6c7d9bce1f0a9b8c7d6e51',
  abc: 'a6bcec2a4a00293298c7aaf4e6be4112',
  abcNews: '9bfd8412369ab0fb26c7c2c54828b74a',
  radio: '1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f',
}

const channelOn = (id) => ({ id, name: id, serviceIds: [SERVICE[id]] })

const boxView = (reply) => {
  const services = boxServicesOf(reply)
  const status = aerialCountedStatus({ inputs: boxInputsOf(reply), tunerCount: 0, services })
  const subscriptions = boxSubscriptionsOf(reply)
  const inputs = holdersByInput({ inputs: status.inputs, subscriptions })
  const verdictFor = (id) => tunerVerdict({
    channelMux: services.get(SERVICE[id]).muxName,
    channelSource: channelSourceOf({ channel: channelOn(id), services }),
    inputs,
    tunerCount: status.aerialTunerCount,
    now: NOW,
  })
  const panel = describeTuners({ inputs: status.inputs, subscriptions, tunerCount: status.tunerCount })
  return { services, status, subscriptions, inputs, verdictFor, panel }
}

const withGuideGrab = (reply) => ({
  ...reply,
  tuners: reply.tuners.map((tuner) => (tuner.tuner === 3
    ? { ...tuner, state: 'tvheadend', mux: '219.500 MHz', frequency: 219500000, holders: [{ kind: 'guide', title: 'epggrab', channel: null, channelUuid: null, weight: 4 }] }
    : tuner)),
})

test('samples: no private LAN address', () => {
  for (const reply of [IDLE, ONE_LIVE, TV_HOLDING, ALL_BUSY]) {
    assert.doesNotMatch(JSON.stringify(reply), /\b(192\.168|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01]))\b/)
  }
})

test('classifyBoxReply: 200 freetvboxd is a box; 401 and 403 are told apart', () => {
  assert.deepEqual(classifyBoxReply({ status: 200, data: IDLE }), { state: 'ok', box: true, reply: IDLE })
  assert.equal(classifyBoxReply({ status: 200, data: { product: 'other' } }).state, 'absent')
  assert.deepEqual(
    classifyBoxReply({ status: 401, data: {}, headers: { 'www-authenticate': 'Basic realm="Freetvbox"' } }),
    { state: 'login-refused', box: true },
  )
  assert.equal(classifyBoxReply({ status: 401, data: {}, headers: {} }).box, false)
  assert.equal(classifyBoxReply({ status: 403, data: { error: 'Other apps are turned off on the box' } }).state, 'apps-off')
  assert.equal(classifyBoxReply({ status: 403, data: { error: 'Ask from the home network' } }).state, 'not-home')
  assert.deepEqual(classifyBoxReply({ status: 403, data: { error: 'Forbidden' } }), { state: 'absent', box: false })
  assert.equal(classifyBoxReply({ status: 404, data: '' }).state, 'absent')
})

test('boxAppsUrlOf: the TVHeadend host on port 9990', () => {
  assert.equal(boxAppsUrlOf({ url: 'http://192.168.1.20:9981' }), 'http://192.168.1.20:9990/apps/tuners')
  assert.equal(boxAppsUrlOf({ url: 'http://nas:9981/tvh' }), 'http://nas:9990/apps/tuners')
})

const challenge = { status: 401, data: {}, headers: { 'www-authenticate': 'Basic realm="Freetvbox"' } }
const memoryStore = (origin = null, isSaved = async () => true) => {
  const state = { origin }
  return { state, store: createSeenStore({ load: async () => state.origin, save: async (value) => { state.origin = value }, isSaved }) }
}
const settle = () => new Promise(setImmediate)
const BOX_CONN = { url: 'http://192.168.1.20:9981', username: 'apps', password: 'secret' }
const okFor = (reply) => (url, options) => (options.auth ? { status: 200, data: reply, headers: {} } : challenge)

test('client: the login goes only after the Freetvbox challenge, with a 3 s timeout and a 60 s realm proof', async () => {
  const calls = []
  let clock = NOW
  const client = createFreetvboxClient({
    now: () => clock,
    seenStore: memoryStore().store,
    get: async (url, options) => {
      calls.push({ url, options })
      return okFor(IDLE)(url, options)
    },
  })
  assert.equal((await client.read(BOX_CONN, { wait: true })).reply, IDLE)
  assert.deepEqual(calls.map((c) => c.options.auth), [undefined, { username: 'apps', password: 'secret' }])
  assert.equal(calls[0].url, 'http://192.168.1.20:9990/apps/tuners')
  assert.equal(calls[0].options.timeout, 3000)
  clock += 1999
  await client.tuners(BOX_CONN)
  assert.equal(calls.length, 2)
  clock += 1
  await client.tuners(BOX_CONN)
  await settle()
  assert.deepEqual(calls.slice(2).map((c) => Boolean(c.options.auth)), [true])
  clock += 60_000
  await client.tuners(BOX_CONN)
  await settle()
  assert.deepEqual(calls.slice(3).map((c) => Boolean(c.options.auth)), [false, true])
})

test('client: the realm must match exactly, and an https TVHeadend never sends the login', async () => {
  const calls = []
  const get = async (url, options) => {
    calls.push(options.auth)
    return { status: 401, data: {}, headers: { 'www-authenticate': 'Basic realm="freetvbox box"' } }
  }
  const client = createFreetvboxClient({ get, seenStore: memoryStore().store })
  assert.equal((await client.read({ url: 'http://nas:9981', username: 'freetvarr', password: 'x' }, { wait: true })).box, false)
  const secure = createFreetvboxClient({ get: async (url, options) => { calls.push(options.auth); return challenge }, seenStore: memoryStore().store })
  assert.equal((await secure.read({ url: 'https://192.168.1.20:9981', username: 'apps', password: 'x' }, { wait: true })).state, 'login-refused')
  assert.deepEqual(calls, [undefined, undefined])
})

test('client: only the login of the box goes to port 9990, and any other login still finds the box', async () => {
  for (const username of ['admin', 'freetvarr', 'Apps', 'apps2', '', undefined]) {
    const calls = []
    const client = createFreetvboxClient({
      seenStore: memoryStore().store,
      get: async (url, options) => {
        calls.push(options.auth)
        return okFor(IDLE)(url, options)
      },
    })
    const conn = { ...BOX_CONN, username }
    for (const fresh of [false, true]) {
      const result = await client.read(conn, { wait: true, fresh })
      assert.deepEqual([result.state, result.box], ['login-refused', true], String(username))
      assert.match(freetvboxStatusText(freetvboxViewOf(result)), /Enter the username “apps” and the password that the box shows/)
    }
    assert.deepEqual(calls, [undefined, undefined], String(username))
  }
})

test('client: the switch-off and login-changing answers mean a box, with or without a login sent', async () => {
  const answers = { 'apps-off': [403, 'Other apps are turned off on the box'], 'login-changing': [503, 'The login for other apps is changing. Try again in a minute'] }
  for (const [state, [status, error]] of Object.entries(answers)) {
    for (const username of ['apps', 'admin']) {
      for (const challenges of [true, false]) {
        const client = createFreetvboxClient({
          seenStore: memoryStore().store,
          get: async (url, options) => (challenges && username === 'apps' && !options.auth ? challenge : { status, data: { error }, headers: {} }),
        })
        const result = await client.read({ ...BOX_CONN, username }, { wait: true })
        assert.deepEqual([result.state, result.box], [state, true], username)
      }
    }
  }
})

test('client: a box at an address that is not saved is stored only once the owner saves it', async () => {
  let isSaved = false
  const { state, store } = memoryStore(null, async () => isSaved)
  let reply = async () => challenge
  const client = createFreetvboxClient({ seenStore: store, get: () => reply() })
  const request = { conn: { ...BOX_CONN, username: 'freetvarr' }, readVersion: async () => '4.3-2400' }
  await client.read(request.conn, { fresh: true })
  assert.equal(await client.stateOf(request), 'box')
  await settle()
  assert.equal(state.origin, null)
  reply = async () => ({ status: 503, data: 'busy', headers: {} })
  assert.equal(await client.stateOf(request), 'box')
  isSaved = true
  await client.reviewSaved(request)
  assert.equal(state.origin, 'http://192.168.1.20:9981')
  assert.equal(await client.stateOf(request), 'box')
})

test('client: a host that is not a box never gets the login', async () => {
  const calls = []
  const client = createFreetvboxClient({
    seenStore: memoryStore().store,
    get: async (url, options) => {
      calls.push(options.auth)
      return { status: 404, data: 'Not found', headers: {} }
    },
  })
  assert.equal(await client.isBox({ url: 'http://192.168.1.10:9981', username: 'freetvarr', password: 'secret' }, { wait: true }), false)
  assert.deepEqual(calls, [undefined])
})

test('client: an unknown host is not a box and the first read does not wait for the probe', async () => {
  const client = createFreetvboxClient({ seenStore: memoryStore().store, get: () => new Promise(() => {}) })
  assert.deepEqual(await client.read(BOX_CONN), { state: 'unknown', box: false })
  assert.equal(await client.isBox({ ...BOX_CONN, username: 'freetvarr' }), false)
  assert.equal(await client.tuners(BOX_CONN), null)
})

test('client: the switch-off answer comes before any login; failures back off to 30 s', async () => {
  const replies = [{ status: 403, data: { error: 'Other apps are turned off on the box' }, headers: {} }, challenge, challenge]
  let clock = NOW
  let calls = 0
  const client = createFreetvboxClient({
    now: () => clock,
    seenStore: memoryStore().store,
    get: async () => {
      calls += 1
      if (calls > replies.length) throw Object.assign(new Error('timeout'), { code: 'ECONNABORTED' })
      return replies[calls - 1]
    },
  })
  const off = await client.read(BOX_CONN, { wait: true })
  assert.deepEqual([off.state, off.box, calls], ['apps-off', true, 1])
  clock += 4999
  assert.equal((await client.read(BOX_CONN)).state, 'apps-off')
  assert.equal(calls, 1)
  clock += 1
  assert.equal((await client.read(BOX_CONN)).state, 'apps-off')
  await settle()
  assert.equal((await client.read(BOX_CONN)).state, 'login-refused')
  assert.equal(calls, 3)
  clock += 10_000
  await client.read(BOX_CONN)
  await settle()
  const timedOut = await client.read(BOX_CONN)
  assert.deepEqual([timedOut.state, timedOut.box], ['timeout', true])
  assert.deepEqual([1, 2, 3, 4, 5, 9].map(boxRetryMs), [5000, 10_000, 20_000, 30_000, 30_000, 30_000])
})

test('client: an expired box reply is served at once for services and refreshed behind', async () => {
  let clock = NOW
  let reply = ONE_LIVE
  let calls = 0
  const client = createFreetvboxClient({
    now: () => clock,
    seenStore: memoryStore().store,
    get: async (url, options) => {
      calls += 1
      return okFor(reply)(url, options)
    },
  })
  await client.read(BOX_CONN, { wait: true })
  reply = IDLE
  clock += 2000
  assert.deepEqual(await client.services(BOX_CONN), ONE_LIVE)
  await settle()
  assert.deepEqual(await client.services(BOX_CONN), IDLE)
  assert.equal(calls, 3)
})

test('client: a known box keeps its last tuners for 2 minutes, then says they are unknown', async () => {
  let clock = NOW
  let up = true
  const client = createFreetvboxClient({
    now: () => clock,
    seenStore: memoryStore().store,
    get: async (url, options) => {
      if (!up) throw Object.assign(new Error('timeout'), { code: 'ECONNABORTED' })
      return okFor(TV_HOLDING)(url, options)
    },
  })
  await client.read(BOX_CONN, { wait: true })
  up = false
  clock += 60_000
  await client.read(BOX_CONN)
  await settle()
  assert.equal(await client.tuners(BOX_CONN), TV_HOLDING)
  assert.equal(await client.services(BOX_CONN), TV_HOLDING)
  clock += 60_001
  await assert.rejects(client.tuners(BOX_CONN), (err) => err instanceof FreetvboxUnavailableError)
  assert.equal(await client.services(BOX_CONN), TV_HOLDING)
})

test('client: a login change on the box is temporary; a plain 503 still has no box marker', async () => {
  const changing = { status: 503, data: { error: 'The login for other apps is changing. Try again in a minute' }, headers: {} }
  assert.deepEqual(classifyBoxReply(changing), { state: 'login-changing', box: true, message: changing.data.error })
  assert.deepEqual(classifyBoxReply({ status: 503, data: { error: 'TVHeadend did not answer' }, headers: {} }), { state: 'unavailable', box: false })
  assert.deepEqual(classifyBoxReply({ status: 503, data: { error: 'The TV service did not answer. Try again in a minute' }, headers: {} }), { state: 'unavailable', box: true })
  let clock = NOW
  let reply = null
  let calls = 0
  const client = createFreetvboxClient({
    now: () => clock,
    seenStore: memoryStore().store,
    get: async (url, options) => {
      calls += 1
      return reply || okFor(TV_HOLDING)(url, options)
    },
  })
  await client.read(BOX_CONN, { wait: true })
  reply = changing
  clock += 2000
  await client.read(BOX_CONN)
  await settle()
  const result = await client.read(BOX_CONN)
  assert.deepEqual([result.state, result.box], ['login-changing', true])
  assert.equal(await client.isBox(BOX_CONN), true)
  assert.equal(await client.tuners(BOX_CONN), TV_HOLDING)
  const before = calls
  clock += 4999
  await client.read(BOX_CONN)
  assert.equal(calls, before)
  clock += 1
  await client.read(BOX_CONN)
  await settle()
  assert.equal(calls, before + 1)
  clock += 2 * 60 * 1000
  await assert.rejects(client.tuners(BOX_CONN), (err) => err.code === 'freetvbox-unavailable')
  assert.deepEqual(freetvboxCheck({ state: 'login-changing', box: true }), {
    status: 'warn', detail: 'The login for other apps is changing on the box.', fix: 'Try again in a minute.',
  })
  assert.equal(freetvboxCheck({ state: 'unavailable', box: true }).status, 'warn')
  assert.equal(freetvboxCheck({ state: 'unavailable', box: true }).detail, 'The box did not say which tuners are in use.')
})

test('client: early empty streams and languages never replace last good ones', async () => {
  const emptied = {
    ...TV_HOLDING,
    languages: [],
    services: TV_HOLDING.services.map((s) => (s.uuid === SERVICE.abc ? { ...s, streams: [] } : s)),
  }
  let clock = NOW
  let reply = emptied
  const client = createFreetvboxClient({ now: () => clock, seenStore: memoryStore().store, get: async (url, options) => okFor(reply)(url, options) })
  const first = (await client.read(BOX_CONN, { wait: true })).reply
  assert.deepEqual([first.languages, first.services.find((s) => s.uuid === SERVICE.abc).streams], [[], []])
  reply = TV_HOLDING
  clock += 2000
  await client.read(BOX_CONN, { fresh: true })
  reply = emptied
  clock += 2000
  const kept = (await client.read(BOX_CONN, { fresh: true })).reply
  assert.deepEqual(kept.languages, ['eng'])
  assert.equal(kept.services.find((s) => s.uuid === SERVICE.abc).streams.length, 5)
  assert.equal(boxServicesOf(kept).get(SERVICE.abc).streams.length, 5)
})

test('client: a box seen before is still a box after a restart, whatever its port and version say later', async () => {
  const { state, store } = memoryStore()
  const first = createFreetvboxClient({ seenStore: store, get: okFor(IDLE) })
  await first.read(BOX_CONN, { wait: true })
  await settle()
  assert.equal(state.origin, 'http://192.168.1.20:9981')
  const restarted = createFreetvboxClient({ seenStore: store, get: async () => ({ status: 503, data: {}, headers: {} }) })
  assert.equal(await restarted.isBox(BOX_CONN), true)
  assert.equal(await restarted.isBox(BOX_CONN, { wait: true }), true)
  await assert.rejects(restarted.tuners(BOX_CONN), (err) => err.code === 'freetvbox-unavailable')
  assert.equal(await restarted.isBox({ ...BOX_CONN, url: 'http://192.168.1.30:9981', username: 'freetvarr' }, { wait: true }), false)
  const refused = createFreetvboxClient({ seenStore: store, get: async () => { throw Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }) } })
  assert.equal(await refused.isBox(BOX_CONN, { wait: true }), true)
  const replaced = createFreetvboxClient({ seenStore: store, get: async () => ({ status: 404, data: 'Not found', headers: {} }) })
  const otherLogin = { ...BOX_CONN, username: 'freetvarr' }
  assert.equal(await replaced.isBox(otherLogin, { wait: true }), true)
  assert.equal(await replaced.stateOf({ conn: otherLogin, readVersion: async () => '4.3-2400' }), 'box')
  assert.equal(state.origin, 'http://192.168.1.20:9981')
})

test('client: the owner saves the settings, and only a fresh plain answer from everything forgets the box', async () => {
  const failing = (code) => async () => { throw Object.assign(new Error(code), { code }) }
  const answering = (status, data = '', headers = {}) => async () => ({ status, data, headers })
  const other = { ...BOX_CONN, username: 'freetvarr' }
  const plain = async () => '4.3-2400'
  const cases = [
    ['refused', failing('ECONNREFUSED'), other, plain, true],
    ['404', answering(404), other, plain, true],
    ['another login', answering(401, '', { 'www-authenticate': 'Basic realm="NAS"' }), other, plain, true],
    ['another JSON', answering(200, { product: 'other' }), other, plain, true],
    ['a web page', answering(200, '<html></html>', { 'content-type': 'text/html' }), other, plain, true],
    ['timeout', failing('ECONNABORTED'), other, plain, false],
    ['no route', failing('EHOSTUNREACH'), other, plain, false],
    ['503', answering(503, 'busy'), other, plain, false],
    ['500', answering(500, 'oops'), other, plain, false],
    ['cut short', answering(200, '{"product":"free'), other, plain, false],
    ['apps off', answering(403, { error: 'Other apps are turned off on the box' }), other, plain, false],
    ['the box login', failing('ECONNREFUSED'), BOX_CONN, plain, false],
    ['box version', failing('ECONNREFUSED'), other, async () => '4.3-2400-freetvbox', false],
    ['no version', failing('ECONNREFUSED'), other, async () => { throw new Error('timeout') }, false],
  ]
  for (const [label, get, conn, readVersion, forgets] of cases) {
    const { state, store } = memoryStore('http://192.168.1.20:9981 http://192.168.1.99:9981')
    const client = createFreetvboxClient({ seenStore: store, get })
    await client.reviewSaved({ conn, readVersion })
    await settle()
    assert.equal(state.origin, forgets ? 'http://192.168.1.99:9981' : 'http://192.168.1.20:9981 http://192.168.1.99:9981', label)
    assert.equal(await client.stateOf({ conn, readVersion }), forgets ? 'plain' : 'box', label)
    assert.equal(await client.stateOf({ conn: { ...other, url: 'http://192.168.1.99:9981' }, readVersion }), 'box', label)
  }
})

test('client: reads never wait for port 9990 or the version, and learn the answer from the check behind them', async () => {
  const { store } = memoryStore()
  let answer
  const client = createFreetvboxClient({ seenStore: store, get: () => new Promise(() => {}) })
  const request = { conn: { url: 'http://192.168.1.20:9981', username: 'freetvarr' }, readVersion: () => new Promise((resolve) => { answer = resolve }) }
  assert.equal(await client.isKnownBox(request), false)
  const quick = createFreetvboxClient({ seenStore: store, get: async () => ({ status: 404, data: '', headers: {} }) })
  assert.equal(await quick.isKnownBox(request), false)
  answer('4.3-2400-freetvbox')
  await settle()
  await settle()
  assert.equal(await quick.isKnownBox(request), true)
  assert.equal(await client.isKnownBox({ ...request, conn: BOX_CONN }), true)
})

test('client: remembers at most 16 hosts', async () => {
  const client = createFreetvboxClient({ seenStore: memoryStore().store, get: async () => ({ status: 404, data: '', headers: {} }) })
  for (let i = 1; i <= 17; i++) await client.read({ url: `http://192.168.1.${i}:9981` }, { wait: true })
  assert.equal(client.peek({ url: 'http://192.168.1.1:9981' }), null)
  assert.equal(client.peek({ url: 'http://192.168.1.17:9981' }).state, 'absent')
})

test('client: a closed port means no box', async () => {
  const client = createFreetvboxClient({ seenStore: memoryStore().store, get: async () => { throw Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }) } })
  const result = await client.read({ url: 'http://192.168.1.20:9981' }, { wait: true })
  assert.deepEqual(result, { state: 'refused', box: false })
  assert.equal(await client.isBox({ url: 'http://192.168.1.20:9981' }), false)
  assert.equal(freetvboxViewOf(result).problem, null)
})

test('idle box: 4 tuners, none in use', async () => {
  const { status, panel, verdictFor } = boxView(IDLE)
  assert.deepEqual([status.tunerCount, status.aerialTunerCount, status.boxTunerCount, status.inputs.length], [4, 0, 4, 0])
  assert.deepEqual([panel.total, panel.inUse, panel.free], [4, 0, 4])
  assert.deepEqual(await tunerUseOf({ status, readSubscriptions: async () => [] }), { inUse: 0, total: 4 })
  assert.equal(verdictFor('ten').via, 'idle')
})

test('one live stream: tuner 1 watches 7 Sydney and 7two shares its mux', () => {
  const { panel, verdictFor } = boxView(ONE_LIVE)
  assert.deepEqual([panel.total, panel.inUse, panel.free], [4, 1, 3])
  assert.deepEqual(panel.tuners[0], { name: 'Tuner 1', inUseBy: 'live', label: 'Watching 7 Sydney' })
  assert.equal(verdictFor('sevenTwo').via, 'shared')
  assert.equal(verdictFor('nine').via, 'idle')
})

test('TV holding a tuner: busy, its mux not shareable, and the recording on 9HD is named', () => {
  const { panel, verdictFor, inputs } = boxView(TV_HOLDING)
  assert.deepEqual([panel.total, panel.inUse, panel.recording, panel.free], [4, 2, 1, 2])
  assert.deepEqual(panel.tuners.slice(0, 2), [
    { name: 'Tuner 1', inUseBy: 'tv', label: 'Watching on the TV' },
    { name: 'Tuner 2', inUseBy: 'recording', label: 'Recording Bull' },
  ])
  assert.equal(inputs[0].tv, true)
  assert.equal(verdictFor('abc').via, 'idle')
  assert.equal(verdictFor('abcNews').via, 'idle')
  assert.equal(verdictFor('nine').via, 'shared')
})

test('all busy: a new mux is refused, the TV mux is refused, and a busy TVHeadend mux shares', () => {
  const { panel, verdictFor } = boxView(ALL_BUSY)
  assert.deepEqual([panel.inUse, panel.free, panel.recording], [4, 0, 2])
  const refused = verdictFor('ten')
  assert.deepEqual([refused.ok, refused.code, refused.holders.length], [false, 'no-tuner', 4])
  assert.deepEqual(refused.holders[0], { tuner: 'Tuner 1', mux: '226.500 MHz in Freetvbox', holders: ['TV'] })
  assert.equal(verdictFor('abc').code, 'no-tuner')
  assert.equal(verdictFor('sevenTwo').via, 'shared')
  assert.equal(verdictFor('sbs').via, 'shared')
})

test('guide grabbing: a tuner held only by the guide is free', () => {
  const { panel, verdictFor, subscriptions } = boxView(withGuideGrab(TV_HOLDING))
  assert.ok(subscriptions.some((s) => s.title === 'epggrab'))
  assert.deepEqual([panel.inUse, panel.free], [2, 2])
  assert.equal(verdictFor('ten').via, 'shared')
  const full = boxView(withGuideGrab({ ...ALL_BUSY, tuners: ALL_BUSY.tuners.map((t) => (t.tuner === 3 ? { ...t, holders: [] } : t)) }))
  assert.deepEqual([full.panel.inUse, full.panel.free], [3, 1])
  assert.equal(full.verdictFor('nine').via, 'idle')
})

test('services: each keeps its own DVB ids, and only box-network services are box tuners', () => {
  const reply = {
    ...TV_HOLDING,
    services: [
      ...TV_HOLDING.services.map((s) => (s.uuid === SERVICE.abcNews ? { ...s, onid: null, tsid: null } : s)),
      { ...TV_HOLDING.services[0], uuid: 'custom', mux: 'Custom One', network: 'My IPTV' },
      { ...TV_HOLDING.services[0], uuid: 'named', mux: 'Studio feed', network: null },
    ],
  }
  const services = boxServicesOf(reply)
  assert.deepEqual([services.get(SERVICE.abc).onid, services.get(SERVICE.abc).tsid], [4112, 545])
  assert.equal(services.get(SERVICE.abcNews).onid, null)
  assert.deepEqual(services.get('custom'), { ...services.get('custom'), muxName: 'Custom One in My IPTV', iptv: true, streamLimit: 0 })
  assert.equal(Object.hasOwn(services.get('custom'), 'boxTuner'), false)
  assert.equal(Object.hasOwn(services.get('named'), 'boxTuner'), false)
  assert.equal(channelSourceOf({ channel: { serviceIds: ['custom'] }, services }).boxTuner, undefined)
})

test('services: the My IPTV service on 199.500 MHz keeps generic IPTV handling', () => {
  const services = boxServicesOf(IDLE)
  const custom = [...IDLE.services].find((s) => s.network === 'My IPTV')
  const service = services.get(custom.uuid)
  assert.deepEqual([service.muxName, service.iptv, service.streamLimit, service.network], ['199.500 MHz in My IPTV', true, 0, 'My IPTV'])
  assert.equal(Object.hasOwn(service, 'boxTuner'), false)
  const source = channelSourceOf({ channel: { serviceIds: [custom.uuid] }, services })
  assert.deepEqual([source.iptv, Object.hasOwn(source, 'boxTuner')], [true, false])
  const unknown = boxServicesOf({ ...IDLE, services: IDLE.services.map((s) => ({ ...s, network: null })) })
  assert.equal(unknown.get(custom.uuid).boxTuner, true)
})

test('services: HD and radio come from the box flags', () => {
  const services = boxServicesOf(TV_HOLDING)
  const hd = (id, name = id) => isHdChannel({ name, serviceIds: [SERVICE[id]], services })
  assert.deepEqual([hd('seven'), hd('sevenHd'), hd('abcNews'), hd('radio')], [false, true, true, false])
  assert.equal(hd('seven', '7 HD'), false)
  assert.equal(isRadioChannel({ serviceIds: [SERVICE.radio], services }), true)
  assert.equal(isRadioChannel({ serviceIds: [SERVICE.seven], services }), false)
  assert.deepEqual(services.get(SERVICE.seven), {
    ...services.get(SERVICE.seven),
    muxName: '177.500 MHz in Freetvbox',
    iptv: true,
    boxTuner: true,
    streamLimit: 4,
    onid: 4115,
    tsid: 1282,
    sid: 1360,
  })
})

const forbidden = new Set([
  '/api/status/inputs', '/api/status/subscriptions', '/api/hardware/tree', '/api/mpegts/service/grid',
  '/api/mpegts/mux/grid', '/api/mpegts/network/grid', '/api/service/streams', '/api/config/load',
])
const tvhRequests = []
const tvh = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://tvh')
  tvhRequests.push(pathname)
  res.setHeader('Content-Type', 'application/json')
  if (forbidden.has(pathname)) {
    res.statusCode = 403
    return res.end('{}')
  }
  if (pathname === '/api/channel/grid') {
    return res.end(JSON.stringify({ entries: Object.entries(SERVICE).map(([name, uuid], i) => ({ uuid: `ch-${name}`, name, number: i + 1, services: [uuid] })) }))
  }
  res.end(JSON.stringify({ entries: [] }))
})
let boxReply = TV_HOLDING
const box = http.createServer((req, res) => {
  const ok = req.headers.authorization === `Basic ${Buffer.from('apps:secret').toString('base64')}`
  res.setHeader('Content-Type', 'application/json')
  if (req.method !== 'GET') {
    res.writeHead(405, { Allow: 'GET' })
    return res.end('{}')
  }
  if (!boxReply) {
    res.statusCode = 403
    return res.end(JSON.stringify({ error: 'Other apps are turned off on the box' }))
  }
  if (!ok) {
    res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Freetvbox"' })
    return res.end(JSON.stringify({ error: 'Sign in with the login for other apps' }))
  }
  res.end(JSON.stringify(boxReply))
})
const conn = (password = 'secret') => ({ url: `http://127.0.0.1:${tvh.address().port}`, username: 'apps', password })

before(async () => {
  await new Promise((resolve) => tvh.listen(0, '127.0.0.1', resolve))
  await new Promise((resolve) => box.listen(0, '127.0.0.1', resolve))
  useFreetvboxClient(createFreetvboxClient({ port: box.address().port, seenStore: memoryStore().store }))
})

after(async () => {
  tvh.close()
  box.close()
  await fs.rm(tmpDir, { recursive: true, force: true })
})

test('box start: empty languages are not cached, so the filled list shows up on the next read', async () => {
  boxReply = { ...TV_HOLDING, languages: [] }
  await readFreetvbox(conn(), { fresh: true })
  assert.deepEqual(await getDefaultLanguages(conn()), [])
  boxReply = TV_HOLDING
  await readFreetvbox(conn(), { fresh: true })
  assert.deepEqual(await getDefaultLanguages(conn()), ['eng'])
})

test('box reads: tuners, holders, tracks, languages, and triplets come from the box, not admin grids', async () => {
  tvhRequests.length = 0
  boxReply = TV_HOLDING
  assert.equal((await readFreetvbox(conn(), { fresh: true })).state, 'ok')
  const status = await getTunerStatus(conn())
  assert.deepEqual([status.tunerCount, status.boxTunerCount, status.inputs.length], [4, 4, 2])
  assert.deepEqual((await listSubscriptions(conn())).map((s) => s.title), ['TV', 'DVR: Bull'])
  const info = await getChannelServiceInfo({ serviceId: SERVICE.abc, conn: conn() })
  assert.deepEqual(info.streams.map((s) => [s.pid, s.type, s.language, s.audioType]), [
    [512, 'MPEG2VIDEO', '', null], [650, 'MPEG2AUDIO', 'eng', 0], [651, 'MPEG2AUDIO', 'aus', 3], [576, 'TELETEXT', '', null], [8993, 'TEXTSUB', 'eng', null],
  ])
  assert.equal(info.streams[0].height, 576)
  assert.deepEqual(await getDefaultLanguages(conn()), ['eng'])
  const triplets = await listChannelTriplets({ channels: [{ id: 'abc', serviceIds: [SERVICE.abc] }, { id: 'news', serviceIds: [SERVICE.abcNews] }], conn: conn() })
  assert.deepEqual(triplets.get('abc'), ['1010:0221:0221', '1010::0221'])
  assert.deepEqual(triplets.get('news'), ['1010:0221:0220', '1010::0220'])
  const channels = await listChannels(conn())
  const byName = Object.fromEntries(channels.map((c) => [c.name, c]))
  assert.deepEqual([byName.sevenHd.hd, byName.seven.hd, byName.radio.radio, byName.ten.boxTuner], [true, false, true, true])
  assert.deepEqual(tvhRequests.filter((p) => forbidden.has(p)), [])
})

test('box turned off: tuner status is unavailable, never all free', async () => {
  boxReply = null
  const result = await readFreetvbox(conn('wrong'), { fresh: true })
  assert.deepEqual([result.state, result.box], ['apps-off', true])
  await assert.rejects(getTunerStatus(conn('wrong')), (err) => err.code === 'freetvbox-unavailable')
  assert.deepEqual(await listSubscriptions(conn('wrong')).catch((err) => err.code), 'freetvbox-unavailable')
  boxReply = TV_HOLDING
})

test('setup writes: refused on a box at the route and at the TVHeadend client', async () => {
  const isBox = async (c) => c?.url === 'http://box:9981'
  const writes = []
  const write = guardedWrite({ write: async (p) => writes.push(p), isBox, resolveConnection: async () => ({ url: 'http://box:9981' }) })
  await assert.rejects(write('mpegts/network/create', {}), (err) => err.code === 'freetvbox' && err.message === FREETVBOX_SETUP_ERROR)
  await write('access/entry/create', {}, { url: 'http://nas:9981' })
  assert.deepEqual(writes, ['access/entry/create'])

  const app = express()
  app.use(express.json())
  let stored = 'http://box:9981'
  const connectionOf = setupConnectionOf({
    resolveConnection: async ({ url } = {}) => ({ url: url ?? stored }),
    bootstrapUrlOf: async (raw) => raw ?? stored,
  })
  mountSetupWriteGuard({ app, csrfProtection: (req, res, next) => next(), isBox, connectionOf })
  for (const [method, route] of SETUP_WRITE_ROUTES) app[method](route, (req, res) => res.json({ ok: true, ran: true }))
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  const call = (method, route, body) => fetch(`http://127.0.0.1:${server.address().port}${route}`, {
    method: method.toUpperCase(),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  })
  try {
    for (const [method, route] of SETUP_WRITE_ROUTES) {
      const res = await call(method, route)
      assert.equal(res.status, 409, route)
      assert.deepEqual(await res.json(), { ok: false, code: 'freetvbox', error: FREETVBOX_SETUP_ERROR })
    }
    assert.equal((await call('post', '/api/tvh-guide/apply', { url: 'http://nas:9981/epg.xml' })).status, 409)
    assert.equal((await call('post', '/api/tvh-bootstrap/apply', { url: 'http://nas:9981' })).status, 200)
    stored = 'http://nas:9981'
    assert.equal((await (await call('post', '/api/tvh-setup/apply')).json()).ran, true)
    assert.equal((await call('post', '/api/tvh-bootstrap/apply', { url: 'http://box:9981' })).status, 409)
  } finally {
    server.close()
  }
  let recovered = false
  await unlessFreetvbox({ isBox, resolveConnection: async () => ({ url: 'http://box:9981' }), run: () => { recovered = true } })
  assert.equal(recovered, false)
  await unlessFreetvbox({ isBox, resolveConnection: async () => ({ url: 'http://nas:9981' }), run: () => { recovered = true } })
  assert.equal(recovered, true)
  assert.ok(SETUP_WRITE_ROUTES.some(([method, route]) => method === 'delete' && route === '/api/tv-login'))
})

test('wizard: the Channels and Guide steps show that Freetvbox handles them', () => {
  const status = freetvboxSetupStatus({ channels: 11 })
  assert.equal(isHandledByBox(status.suggestion), true)
  assert.deepEqual([status.channels, status.suggestion.channels, status.suggestion.linked, status.suggestion.feeds], [11, 11, 11, []])
  assert.equal(isHandledByBox({ state: 'ready' }), false)
  assert.equal(FREETVBOX_CHANNELS_TEXT, 'Freetvbox sets up the channels on the box.')
  assert.equal(FREETVBOX_GUIDE_TEXT, 'Freetvbox sets up the guide on the box.')
  assert.equal(freetvboxStatusText({ box: true, tunerCount: 4, problem: null }), 'Freetvbox box: 4 tuners.')
  assert.equal(
    freetvboxStatusText({ box: true, tunerCount: null, problem: FREETVBOX_PROBLEMS['apps-off'] }),
    'Other apps are turned off on the box. On the box, turn on Let other apps use recordings under Settings → Recordings → Share recordings and live TV.',
  )
})

const doctorDeps = (freetvbox) => ({
  settings: async () => ({}),
  connection: async () => ({ url: 'http://127.0.0.1:9', username: 'apps', password: 'secret' }),
  tvhRead: async (p) => {
    if (p === 'serverinfo') return { sw_version: '4.3-2400', api_version: 19 }
    if (p === 'channel/grid') return { total: 11, entries: [{ uuid: 'c' }] }
    const err = new Error('TVHeadend rejected the credentials (HTTP 403).')
    err.status = 403
    err.code = 'auth'
    throw err
  },
  walkTuners: async () => null,
  freetvbox: async () => freetvbox,
})

test('Doctor on a box: one box check; rights, open access, tuners, and guide sources are left out', async () => {
  const byId = (report) => Object.fromEntries(report.checks.map((c) => [c.id, c]))
  const ok = byId(await runDoctor({ deps: doctorDeps({ state: 'ok', box: true, reply: IDLE }), timeoutMs: 2000 }))
  assert.deepEqual([ok['tvh.box'].status, ok['tvh.box'].detail], ['pass', 'Freetvbox box: 4 tuners.'])
  for (const id of ['tvh.rights', 'tvh.open', 'tvh.tuners', 'guide.sources']) assert.equal(ok[id], undefined, id)
  const refused = byId(await runDoctor({ deps: doctorDeps({ state: 'login-refused', box: true }), timeoutMs: 2000 }))['tvh.box']
  assert.equal(refused.doc, 'guide/freetvbox#health-checks')
  assert.deepEqual([refused.status, refused.detail], ['fail', 'The box needs its own login for other apps.'])
  const off = byId(await runDoctor({ deps: doctorDeps({ state: 'apps-off', box: true }), timeoutMs: 2000 }))['tvh.box']
  assert.deepEqual([off.status, off.detail, off.fix], ['fail', 'Other apps are turned off on the box.', 'On the box, turn on Let other apps use recordings under Settings → Recordings → Share recordings and live TV.'])
  assert.deepEqual(freetvboxCheck({ state: 'absent', box: false }), { status: 'hidden' })
  assert.equal(freetvboxCheck({ state: 'ok', box: true, reply: { ...IDLE, tunerCount: 2 } }).detail, 'Freetvbox box: 2 tuners.')
  assert.equal(
    FREETVBOX_PROBLEMS['login-refused'].fix,
    'Enter the username “apps” and the password that the box shows. On the TV, it’s in Settings → Recordings → Share recordings and live TV → Let other apps use recordings. In the web app, it’s in Settings → Recordings.',
  )
  assert.match(FREETVBOX_LOGIN_HINT, /In the web app, it’s in Settings → Recordings\.$/)
  assert.match(FREETVBOX_TV_LOGIN_TEXT, /In the web app, it’s in Settings → Recordings\.$/)
})

test('client: a tuner read after a quiet spell waits for the box, so a full box is never reported idle', async () => {
  let clock = NOW
  let reply = IDLE
  const client = createFreetvboxClient({
    now: () => clock,
    seenStore: memoryStore().store,
    get: async (url, options) => okFor(reply)(url, options),
  })
  assert.equal((await client.read(BOX_CONN, { wait: true })).reply, IDLE)
  reply = ALL_BUSY
  clock += 10_000
  assert.deepEqual(await client.tuners(BOX_CONN), ALL_BUSY)
})
