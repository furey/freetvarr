import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-box-guard-'))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { startFakeTvheadend, dvrEntryOf } = await import('./setup/app-server.js')
const { createFreetvboxClient, useFreetvboxClient } = await import('../src/freetvbox.js')
const { listRecentlyEnded, tvhWrite } = await import('../src/tvheadend.js')
const { autorecMatchFieldsOf, autorecMayMatch } = await import('../src/autorec-match.js')
const { stopConfirmOf, stopRecordingOutcome } = await import('../src/web/stop-recording.js')
const { deleteConfirmOf, deleteOutcomeOf } = await import('../src/web/delete-copy.js')
const { areAllOnlyOnBox, episodeMenuOf, showMenuOf } = await import('../src/web/library-menus.js')
const { db, setSetting } = await import('../src/db.js')

const MINUTE = 60_000
let tvh
let conn

const boxAnswering = (reply) => useFreetvboxClient(createFreetvboxClient({ get: async () => reply() }))
const refused = () => { throw Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }) }
const timedOut = () => { throw Object.assign(new Error('timeout'), { code: 'ECONNABORTED' }) }
const absent = () => ({ status: 404, data: '', headers: {} })

before(async () => {
  await db.migrate.latest()
  tvh = await startFakeTvheadend()
  conn = { url: tvh.url, username: '', password: '' }
  await setSetting('tvh_url', tvh.url)
})

beforeEach(async () => {
  tvh.calls = []
  tvh.fail = {}
  await setSetting('freetvbox_origin', '')
})

after(async () => {
  tvh.stop()
  await db.destroy()
  await fs.rm(tmpDir, { recursive: true, force: true })
})

test('the guard refuses all four calls on a box, and when nobody can tell', async () => {
  for (const [version, code] of [['4.3-2400-freetvbox', 'freetvbox-keeps'], [null, 'no-answer']]) {
    tvh.fail = version ? {} : { serverinfo: 500 }
    tvh.version = version
    await setSetting('freetvbox_origin', '')
    boxAnswering(refused)
    for (const name of ['dvr/entry/cancel', 'dvr/entry/remove', 'dvr/entry/prevrec/set', 'idnode/delete']) {
      await assert.rejects(tvhWrite(name, { uuid: 'x' }, conn), { code })
    }
  }
  assert.deepEqual([...new Set(tvh.calls.map((call) => call.name))], ['serverinfo'])
})

test('any other TVHeadend gets them, whatever its port 9990 does', async () => {
  tvh.version = '4.3-2400'
  for (const reply of [absent, refused, timedOut]) {
    boxAnswering(reply)
    await tvhWrite('idnode/delete', { uuid: 'x' }, conn)
  }
  assert.deepEqual(tvh.calls.filter((call) => call.name === 'idnode/delete').length, 3)
})

test('listRecentlyEnded: a cancelled entry that passed its time is not a failed recording, but one that others turned off is', async () => {
  const event = { eventId: 1, title: 'News', channelUuid: 'nine', start: 1, stop: 2 }
  tvh.failed = [dvrEntryOf('ours', event, { enabled: false }), dvrEntryOf('clash', event, { enabled: false }), dvrEntryOf('failed', event)]
  await setSetting('freetvbox_cancelled_entries', JSON.stringify([{ uuid: 'ours', keepUntil: Date.now() + 60_000 }]))
  assert.deepEqual((await listRecentlyEnded(conn)).map((entry) => entry.uuid), ['clash', 'failed'])
})

test('autorecMayMatch: only a certain mismatch is a no', () => {
  const may = (raw, { title = 'Vera', channelId = 'nine' } = {}) => autorecMayMatch({
    autorec: { enabled: raw.enabled, channelId: raw.channel ?? '', match: autorecMatchFieldsOf(raw) }, titles: [title, 'Vera'], channelId,
  })
  assert.equal(may({ title: 'Bull' }), false)
  assert.equal(may({ title: 'Vera', enabled: false }), false)
  assert.equal(may({ title: 'Vera', channel: 'ten' }), false)
  assert.equal(may({ title: 'Vera' }, { title: 'Renamed' }), true)
  for (const doubt of [{ title: '' }, { title: 'Bull', fulltext: true }, { title: 'Bull', mergetext: true }, { title: '(a+)+$' }, { title: '[' }, { title: 'Vera', weekdays: [] }]) {
    assert.equal(may(doubt), true, JSON.stringify(doubt))
  }
})

test('stop texts: on a Freetvbox everything recorded stays, with no word about deleting or repeats', () => {
  const outcome = (recordedMs) => stopRecordingOutcome({ recordedMs, onFreetvbox: true })
  assert.equal(outcome(3 * MINUTE), 'Stops the recording. The 3 minutes recorded so far stay on the box.')
  assert.equal(outcome(MINUTE), 'Stops the recording. The 1 minute recorded so far stays on the box.')
  assert.equal(outcome(20_000), 'Stops the recording. What it recorded so far stays on the box.')
  const copy = stopConfirmOf({ recordedMs: 3 * MINUTE, seriesChannelLabel: 'on Nine', onFreetvbox: true })
  assert.deepEqual([copy.goLabel, copy.danger, copy.note, copy.deleted], ['Stop recording', false, undefined, undefined])
  assert.deepEqual(copy.stays.map((line) => [line.title, line.detail]), [
    ['The 3 minutes recorded so far', 'They stay on the box'], ['The series recording', 'The next episode still records on Nine'],
  ])
})

const show = { title: 'Landline', kind: 'show' }
const episode = (recordingId, extra = {}) => ({ recordingId, title: 'Landline', season: 1, episode: 1, status: 'done', filePath: '/media/a.ts', source: 'freetvarr', ...extra })

test('delete texts: the recording stays on the Freetvbox', () => {
  const item = { recordingId: 'a', title: 'Landline', season: 1, episode: 1, bytes: 1e9 }
  const confirm = (extra, variant = 'episode') => deleteConfirmOf({ variant, show, preview: { items: [item], count: 1, bytes: 1e9, ...extra }, episodes: [episode('a')], totalCount: 1 })
  const onBox = confirm({ onFreetvbox: true, onlyOnBoxCount: 0 })
  assert.ok(!JSON.stringify(onBox).includes('TVHeadend'))
  assert.deepEqual(onBox.stays[0], { title: 'Its recording on the Freetvbox', detail: 'Delete it on the box' })
  assert.equal(confirm({ onFreetvbox: true, onlyOnBoxCount: 2 }, 'all').stays[0].title, '3 recordings on the Freetvbox')
  assert.ok(confirm({}).deleted.some((line) => line.title === 'Its recording in TVHeadend'))
  const missing = { items: [{ ...item, missing: true }] }
  assert.equal(confirm({ ...missing, onFreetvbox: true }).missingNote, 'E1 is already missing from your library. Someone may have moved or deleted it.')
  assert.equal(confirm(missing).missingNote, 'E1 is already missing from your library. Someone may have moved or deleted it. Freetvarr deletes only its TVHeadend recording.')
  assert.equal(deleteOutcomeOf({ body: { results: [{ ok: true, tvh: 'kept_on_box' }] } }).detail, 'The Freetvbox keeps its recording')
})

test('menus: Delete is off with a reason for what is only on the Freetvbox', () => {
  const boxOnly = episode('b', { status: 'not_imported', filePath: null })
  const deleteOf = (groups) => groups.flat().find((entry) => entry.key.startsWith('delete-'))
  const forEpisode = (target, onFreetvbox) => deleteOf(episodeMenuOf({ episode: target, onFreetvbox }))
  assert.deepEqual([forEpisode(boxOnly, true).disabled, forEpisode(boxOnly, true).detail], [true, 'Delete this recording on the Freetvbox.'])
  assert.equal(forEpisode(boxOnly, false).disabled, undefined)
  assert.equal(forEpisode(episode('a'), true).disabled, undefined)
  const showWith = (episodes) => ({ ...show, key: 'landline', counts: { total: episodes.length }, seasons: [{ season: 1, episodes }] })
  const all = (episodes) => deleteOf(showMenuOf({ show: showWith(episodes), onFreetvbox: true }))
  assert.equal(all([episode('a'), boxOnly]).detail, '1')
  assert.deepEqual([all([boxOnly, episode('c', { filePath: null })]).disabled, all([boxOnly, episode('c', { filePath: null })]).detail], [true, 'Delete these recordings on the Freetvbox.'])
  assert.deepEqual([[boxOnly], [boxOnly, episode('a')], []].map(areAllOnlyOnBox), [true, false, false])
})
