import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'

const tmpDir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-box-recordings-')))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { forgetPastAirings } = await import('../src/tvheadend.js')
const { BOX_ONLY_ERROR, isCopySettled, isUnfinishedCopy, startSync, getActiveSyncId, usePlaybackCheck } = await import('../src/sync.js')
const { createFreetvboxClient, createSeenStore, useFreetvboxClient } = await import('../src/freetvbox.js')
const { isBoxStreamable, openBoxRecordingSource, rangeStartOf } = await import('../src/box-recording-source.js')
const { diagnoseRecordingError } = await import('../src/web/recording-error.js')
const { db } = await import('../src/db.js')

const IDLE = JSON.parse(await fs.readFile(new URL('./fixtures/freetvbox/apps-tuners-idle.json', import.meta.url), 'utf8'))
const RECORDINGS_ROOT = path.join(tmpDir, 'recordings')
const MEDIA_ROOT = path.join(tmpDir, 'media')
const tvh = { finished: [] }

const finishedEntry = (uuid, overrides = {}) => ({
  uuid,
  disp_title: 'The Block',
  disp_subtitle: 'Kids Room',
  episode_disp: 'Season 22.Episode 35',
  channel: 'ch-9hd',
  start: 1_790_760_660,
  stop: 1_790_765_000,
  sched_status: 'completed',
  status: 'Completed OK',
  filename: `/recordings/${uuid}.ts`,
  ...overrides,
})

let server

before(async () => {
  server = http.createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://x')
    const bodies = {
      '/api/dvr/entry/grid_finished': { entries: tvh.finished, total: tvh.finished.length },
      '/api/dvr/entry/grid_upcoming': { entries: [] },
      '/api/dvr/entry/grid_removed': { entries: [], total: 0 },
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(bodies[pathname] || {}))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  await db.migrate.latest()
  await db('settings').insert([
    { key: 'tvh_url', value: `http://127.0.0.1:${server.address().port}` },
    { key: 'recordings_root', value: RECORDINGS_ROOT },
    { key: 'tvh_recordings_path', value: '/recordings' },
    { key: 'media_root', value: MEDIA_ROOT },
  ])
  await db('shows').insert({ id: 1, show_pattern: 'The Block', dest_folder: 'The Block', enabled: true })
  await fs.mkdir(RECORDINGS_ROOT, { recursive: true })
  await fs.mkdir(MEDIA_ROOT, { recursive: true })
})

const useBox = (present) => useFreetvboxClient(createFreetvboxClient({
  seenStore: createSeenStore({ load: async () => null, save: async () => {} }),
  get: async () => (present ? { status: 200, data: IDLE, headers: {} } : { status: 404, data: '', headers: {} }),
}))

after(async () => {
  await db.destroy()
  await new Promise((resolve) => server.close(resolve))
  await fs.rm(tmpDir, { recursive: true, force: true })
})

beforeEach(async () => {
  tvh.finished = []
  forgetPastAirings()
  usePlaybackCheck(() => false)
  await db('recordings').delete()
  await db('syncs').delete()
  await fs.rm(RECORDINGS_ROOT, { recursive: true, force: true })
  await fs.mkdir(RECORDINGS_ROOT, { recursive: true })
})

const runSync = async () => {
  const { syncId } = await startSync({ trigger: 'manual' })
  while (getActiveSyncId() === syncId) await new Promise((resolve) => setTimeout(resolve, 10))
}

const rowOf = (uuid) => db('recordings').where({ recording_id: uuid }).first()

test('box: a finished recording with no local file waits as not imported, and still plays from the box', async () => {
  useBox(true)
  tvh.finished = [finishedEntry('rec-box', { filesize: 2048 })]
  await runSync()
  const row = await rowOf('rec-box')
  assert.deepEqual([row.status, row.error, row.file_path], ['not_imported', BOX_ONLY_ERROR, null])
  assert.equal(isBoxStreamable(row), true)
  const diagnosis = diagnoseRecordingError(row.error)
  assert.equal(diagnosis.title, 'On the Freetvbox box only')
  assert.match(diagnosis.meaning, /cannot add the recording to the library or remove its ad breaks/)
})

test('box: a copy that is still arriving is skipped until its size matches TVHeadend, then imported', async () => {
  useBox(true)
  const source = path.join(RECORDINGS_ROOT, 'rec-copy.ts')
  await fs.writeFile(source, Buffer.alloc(1000))
  tvh.finished = [finishedEntry('rec-copy', { filesize: 4000 })]
  await runSync()
  const waiting = await rowOf('rec-copy')
  assert.equal(waiting.status, 'skipped')
  assert.match(waiting.error, /^copy not finished: .+ has 1000 of 4000 bytes; the next sync tries again$/)
  assert.equal(diagnoseRecordingError(waiting.error).title, 'Copy not finished')
  await fs.writeFile(source, Buffer.alloc(4000))
  forgetPastAirings()
  await runSync()
  const done = await rowOf('rec-copy')
  assert.deepEqual([done.status, done.error], ['done', null])
})

test('box: a short copy that has not changed for 5 minutes is imported on the next sync, as partly imported', async () => {
  useBox(true)
  const source = path.join(RECORDINGS_ROOT, 'rec-trimmed.ts')
  await fs.writeFile(source, Buffer.alloc(1000))
  const old = new Date(Date.now() - 10 * 60 * 1000)
  await fs.utimes(source, old, old)
  tvh.finished = [finishedEntry('rec-trimmed', { filesize: 5_000_000 })]
  await runSync()
  assert.match((await rowOf('rec-trimmed')).error, /^copy not finished/)
  forgetPastAirings()
  await runSync()
  const row = await rowOf('rec-trimmed')
  assert.equal(row.status, 'partial')
  assert.doesNotMatch(String(row.error), /copy not finished/)
})

test('box: a copy that changed since the last sync is still waited for', async () => {
  useBox(true)
  const source = path.join(RECORDINGS_ROOT, 'rec-growing.ts')
  await fs.writeFile(source, Buffer.alloc(1000))
  tvh.finished = [finishedEntry('rec-growing', { filesize: 4000 })]
  await runSync()
  await fs.writeFile(source, Buffer.alloc(2000))
  forgetPastAirings()
  await runSync()
  assert.match((await rowOf('rec-growing')).error, /^copy not finished: .+ has 2000 of 4000 bytes/)
})

test('box: a partly imported recording whose box file has no local copy keeps its status and gets the box note', async () => {
  useBox(true)
  await db('recordings').insert({ recording_id: 'rec-part', status: 'partial', title: 'The Block', file_path: path.join(MEDIA_ROOT, 'gone.ts'), error: 'short' })
  tvh.finished = [finishedEntry('rec-part', { filesize: 2048 })]
  await runSync()
  const row = await rowOf('rec-part')
  assert.deepEqual([row.status, row.error], ['partial', BOX_ONLY_ERROR])
})

test('no box: a missing file is still skipped as not found, and a short file is not held back', async () => {
  useBox(false)
  tvh.finished = [finishedEntry('rec-plain', { filesize: 2048 }), finishedEntry('rec-short', { filesize: 4000 })]
  await fs.writeFile(path.join(RECORDINGS_ROOT, 'rec-short.ts'), Buffer.alloc(1000))
  await runSync()
  const missing = await rowOf('rec-plain')
  assert.equal(missing.status, 'skipped')
  assert.match(missing.error, /^file not found at .+; check the recordings mount$/)
  const short = await rowOf('rec-short')
  assert.doesNotMatch(String(short.error), /copy not finished/)
  assert.notEqual(short.status, 'skipped')
})

test('isUnfinishedCopy: only a known TVHeadend size that differs holds the file back', () => {
  assert.equal(isUnfinishedCopy({ size: 10, expected: 20 }), true)
  assert.equal(isUnfinishedCopy({ size: 30, expected: 20 }), true)
  assert.equal(isUnfinishedCopy({ size: 20, expected: 20 }), false)
  assert.equal(isUnfinishedCopy({ size: 20, expected: null }), false)
})

test('isCopySettled: same size and time as last sync, and untouched for 5 minutes', () => {
  const nowMs = Date.UTC(2026, 11, 18, 10, 0)
  const stat = { size: 1000, mtimeMs: nowMs - 6 * 60 * 1000 }
  assert.equal(isCopySettled({ stat, previous: { ...stat }, nowMs }), true)
  assert.equal(isCopySettled({ stat, previous: null, nowMs }), false)
  assert.equal(isCopySettled({ stat, previous: { ...stat, size: 900 }, nowMs }), false)
  assert.equal(isCopySettled({ stat: { ...stat, mtimeMs: nowMs - 60_000 }, previous: { size: 1000, mtimeMs: nowMs - 60_000 }, nowMs }), false)
})

test('isBoxStreamable: finished rows on TVHeadend only', () => {
  const row = { recording_id: 'r1', status: 'not_imported', deleted_from_tvh_at: null, purged_at: null }
  assert.equal(isBoxStreamable(row), true)
  assert.equal(isBoxStreamable({ ...row, status: 'skipped' }), true)
  assert.equal(isBoxStreamable({ ...row, status: 'pending' }), false)
  assert.equal(isBoxStreamable({ ...row, deleted_from_tvh_at: '2026-12-01' }), false)
  assert.equal(isBoxStreamable({ ...row, purged_at: '2026-12-01' }), false)
})

test('box recording source: relays byte ranges from /dvrfile on loopback, refuses other paths, and closes', async () => {
  const body = Buffer.from('0123456789')
  const opened = []
  const open = async ({ uuid, start }) => {
    opened.push({ uuid, start })
    const part = body.subarray(start)
    return {
      status: start ? 206 : 200,
      stream: Readable.from([part]),
      headers: {
        'content-type': 'video/mp2t',
        'content-length': String(part.length),
        ...(start && { 'content-range': `bytes ${start}-${body.length - 1}/${body.length}` }),
        'accept-ranges': 'bytes',
        'set-cookie': 'secret',
      },
    }
  }
  const source = await openBoxRecordingSource({ uuid: 'rec-1', conn: { url: 'http://192.168.1.20:9981' }, open })
  try {
    assert.match(source.url, /^http:\/\/127\.0\.0\.1:\d+\/[a-f0-9]{32}\.ts$/)
    const whole = await fetch(source.url)
    assert.deepEqual([whole.status, await whole.text()], [200, '0123456789'])
    const tail = await fetch(source.url, { headers: { Range: 'bytes=6-' } })
    assert.deepEqual([tail.status, tail.headers.get('content-range'), await tail.text()], [206, 'bytes 6-9/10', '6789'])
    assert.equal(tail.headers.get('set-cookie'), null)
    assert.equal((await fetch(source.url.replace(/[a-f0-9]{32}/, 'f'.repeat(32)))).status, 404)
    assert.deepEqual(opened, [{ uuid: 'rec-1', start: 0 }, { uuid: 'rec-1', start: 6 }])
  } finally {
    source.close()
  }
  await assert.rejects(fetch(source.url))
  assert.deepEqual([rangeStartOf('bytes=100-'), rangeStartOf('bytes=5-9'), rangeStartOf(undefined)], [100, 5, 0])
})

test('box recording source: a refused /dvrfile is a gateway error', async () => {
  const source = await openBoxRecordingSource({
    uuid: 'rec-1', conn: {}, open: async () => ({ status: 404, stream: Readable.from([]), headers: {} }),
  })
  try {
    assert.equal((await fetch(source.url)).status, 502)
  } finally {
    source.close()
  }
})
