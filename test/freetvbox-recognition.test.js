import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-box-recognition-'))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { dvrEntryOf, startFakeTvheadend } = await import('./setup/app-server.js')
const { createFreetvboxClient, useFreetvboxClient } = await import('../src/freetvbox.js')
const { boxStateOf, cancelRecording, removeRecordings } = await import('../src/tvheadend.js')
const { db, deleteSetting, getSetting, setSetting } = await import('../src/db.js')
const IDLE = JSON.parse(await fs.readFile(new URL('./fixtures/freetvbox/apps-tuners-idle.json', import.meta.url), 'utf8'))

const answer = (status, data = '', headers = {}) => () => ({ status, data, headers })
const failing = (code) => () => { throw Object.assign(new Error(code), { code }) }

const PORT_SAYS_BOX = {
  box: answer(200, IDLE),
  '401 realm': answer(401, '', { 'www-authenticate': 'Basic realm="Freetvbox"' }),
  'apps off': answer(403, { error: 'Other apps are turned off on the box' }),
  '503 no TV service': answer(503, { error: 'The TV service did not answer. Try again in a minute' }),
}
const PORT_SAYS_NOTHING = {
  '503 other': answer(503, 'busy'),
  timeout: failing('ECONNABORTED'),
  refused: failing('ECONNREFUSED'),
  404: answer(404, 'Not found'),
  500: answer(500, 'oops'),
  garbage: answer(200, '<html>hello</html>'),
  '401 other': answer(401, '', { 'www-authenticate': 'Basic realm="NAS"' }),
  '403 other': answer(403, { error: 'Forbidden' }),
}
const VERSIONS = { freetvbox: '4.3-2400~g1a2b3c4-freetvbox', plain: '4.3-2400', unreadable: null }

const stateFor = ({ saysBox, version, user, wasBox }) => {
  if (wasBox || user === 'apps' || saysBox || version === 'freetvbox') return 'box'
  return version === 'plain' ? 'plain' : 'unknown'
}

const BOX_WAY = {
  cancel: ['idnode/save one off', 'idnode/delete one'],
  stop: ['dvr/entry/stop one'],
}
const EXPECTED = {
  box: { ...BOX_WAY, remove: [], refusal: 'Delete this recording on the Freetvbox.' },
  unknown: { ...BOX_WAY, remove: [], refusal: 'TVHeadend did not answer, so nothing was deleted. Try again.' },
  plain: {
    cancel: ['dvr/entry/cancel one', 'dvr/entry/remove one'],
    stop: ['dvr/entry/stop one', 'dvr/entry/remove one'],
    remove: ['idnode/save one', 'dvr/entry/prevrec/set one', 'dvr/entry/remove one'],
    refusal: null,
  },
}

let tvh

before(async () => {
  await db.migrate.latest()
  tvh = await startFakeTvheadend()
  await setSetting('tvh_url', tvh.url)
})

after(async () => {
  tvh.stop()
  await db.destroy()
  await fs.rm(tmpDir, { recursive: true, force: true })
})

const nowS = Math.floor(Date.now() / 1000)
const eventOf = (startsIn) => ({ eventId: 5, title: 'News', channelUuid: 'nine', start: nowS + startsIn, stop: nowS + startsIn + 3600 })
const ACTIONS = {
  cancel: () => {
    tvh.entries = [dvrEntryOf('one', eventOf(3600))]
    return cancelRecording({ programId: 5 })
  },
  stop: () => {
    tvh.entries = [dvrEntryOf('one', eventOf(-60), { create: nowS - 60 })]
    return cancelRecording({ programId: 5 })
  },
  remove: () => {
    tvh.entries = []
    tvh.finished = [{ uuid: 'one', sched_status: 'completed' }]
    return removeRecordings({ recordingIds: ['one'] })
  },
}

const writesOf = () => tvh.calls.filter((call) => call.form.uuid || call.form.node).map(({ name, form }) => {
  const node = form.node ? JSON.parse(form.node) : form
  return `${name} ${node.uuid}${node.enabled === false ? ' off' : ''}`
})

const newProcess = (reply) => useFreetvboxClient(createFreetvboxClient({ get: async () => reply() }))

const useVersion = (version) => {
  tvh.version = VERSIONS[version]
  tvh.fail = version === 'unreadable' ? { serverinfo: 500 } : {}
}

const checkActions = async ({ state, label }) => {
  for (const [action, act] of Object.entries(ACTIONS)) {
    tvh.calls = []
    const refusal = await act().then(() => null, (err) => err.message)
    assert.deepEqual(writesOf(), EXPECTED[state][action], `${label}: ${action}`)
    if (action === 'remove') assert.equal(refusal, EXPECTED[state].refusal, label)
    else assert.equal(refusal, null, label)
  }
}

for (const [port, reply] of [...Object.entries(PORT_SAYS_BOX), ...Object.entries(PORT_SAYS_NOTHING)]) {
  test(`recognition, port 9990 answers ${port}: each version and user, new, after a restart, and for a remembered box`, async () => {
    for (const version of Object.keys(VERSIONS)) {
      for (const user of ['apps', 'freetvarr']) {
        for (const wasBox of [false, true]) {
          const label = `${port}, ${version}, ${user}, ${wasBox ? 'remembered' : 'new'}`
          await setSetting('tvh_username', user)
          if (wasBox) await setSetting('freetvbox_origin', tvh.url)
          else await deleteSetting('freetvbox_origin')
          useVersion(version)
          newProcess(reply)
          const state = stateFor({ saysBox: port in PORT_SAYS_BOX, version, user, wasBox })
          await checkActions({ state, label })
          await new Promise((resolve) => setImmediate(resolve))
          assert.equal((await getSetting('freetvbox_origin')) ?? null, state === 'box' ? tvh.url : null, label)
          newProcess(reply)
          await checkActions({ state, label: `${label}, restarted` })
        }
      }
    }
  })
}

const conn = () => ({ url: tvh.url, username: 'freetvarr', password: '' })

test('seen once as a box, then half an hour of odd answers and a plain version: it never gets one of the four calls', async () => {
  for (const user of ['apps', 'freetvarr']) {
    for (const [port, odd] of Object.entries(PORT_SAYS_NOTHING)) {
      let clock = Date.now()
      let reply = PORT_SAYS_BOX.box
      const options = { now: () => clock, get: async () => reply() }
      await deleteSetting('freetvbox_origin')
      await setSetting('tvh_username', user)
      useFreetvboxClient(createFreetvboxClient(options))
      useVersion('plain')
      assert.equal(await boxStateOf({ ...conn(), username: user }), 'box')
      reply = odd
      for (const minutes of [1, 30]) {
        clock += minutes * 60_000
        await checkActions({ state: 'box', label: `${port}, ${user}, ${minutes} minutes later` })
      }
      useFreetvboxClient(createFreetvboxClient(options))
      await checkActions({ state: 'box', label: `${port}, ${user}, after a restart` })
    }
  }
})

test('the version is read once a minute, and never for the login of the box', async () => {
  let clock = Date.now()
  await deleteSetting('freetvbox_origin')
  useFreetvboxClient(createFreetvboxClient({ now: () => clock, get: async () => PORT_SAYS_NOTHING.refused() }))
  useVersion('plain')
  tvh.calls = []
  const reads = () => tvh.calls.filter((call) => call.name === 'serverinfo').length
  await Promise.all([1, 2, 3].map(() => boxStateOf(conn())))
  clock += 59_000
  await boxStateOf(conn())
  assert.equal(reads(), 1)
  clock += 1001
  await boxStateOf(conn())
  assert.equal(reads(), 2)
  await boxStateOf({ ...conn(), username: 'apps' })
  assert.equal(reads(), 2)
  await deleteSetting('freetvbox_origin')
})

test('a removal that began on a plain TVHeadend is not left half done when the answer changes', async () => {
  let clock = Date.now()
  await deleteSetting('freetvbox_origin')
  await setSetting('tvh_username', 'freetvarr')
  useFreetvboxClient(createFreetvboxClient({ now: () => clock, get: async () => PORT_SAYS_NOTHING.refused() }))
  useVersion('plain')
  tvh.onSave = () => {
    clock += 120_000
    useVersion('unreadable')
  }
  tvh.finished = [{ uuid: 'one', sched_status: 'completed' }]
  tvh.calls = []
  await removeRecordings({ recordingIds: ['one'] })
  tvh.onSave = null
  assert.deepEqual(writesOf(), EXPECTED.plain.remove)
})
