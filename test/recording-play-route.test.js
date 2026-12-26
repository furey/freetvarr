import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import express from 'express'

const tmpDir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-play-route-')))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { createPlaySourceFinder, isPartialCopy, mountRecordingPlayRoute } = await import('../src/recording-play-route.js')

const PROBE = {
  format: { duration: '3600' },
  streams: [
    { index: 0, codec_type: 'video', codec_name: 'h264', height: 1080 },
    { index: 1, codec_type: 'audio', codec_name: 'aac', tags: { language: 'eng' } },
  ],
}
const LOCAL = path.join(tmpDir, 'rec.ts')
const BOX_URL = 'http://127.0.0.1:1/box.ts'
const rows = {
  'box-only': { recording_id: 'box-only', status: 'not_imported', size: 4000, title: 'The Block' },
  'half-copied': { recording_id: 'half-copied', status: 'skipped', size: 4000, title: 'The Block' },
  imported: { recording_id: 'imported', status: 'done', file_path: LOCAL, size: 4000, title: 'The Block' },
}

const state = { onBox: true, local: {}, started: [], kept: [], closed: 0, boxChecks: 0, failStart: false }

const findSource = createPlaySourceFinder({
  resolveLocalFile: async (row) => state.local[row.recording_id] ?? null,
  isBox: async () => {
    state.boxChecks += 1
    return state.onBox
  },
  openBox: async () => ({ url: BOX_URL, close: () => { state.closed += 1 } }),
})

let server
let base

before(async () => {
  await fs.writeFile(LOCAL, Buffer.alloc(1000))
  const app = express()
  app.use(express.json())
  mountRecordingPlayRoute({
    app,
    deps: {
      loadRow: async (id) => rows[id] ?? null,
      findSource,
      probeRemote: async (url, options) => {
        state.probedAs = options.inputFormat
        return PROBE
      },
      probeLocal: async () => PROBE,
      encoder: async () => ({ kind: 'software' }),
      releaseHeld: async () => {},
      startSession: async (options) => {
        if (state.failStart) throw new Error('no ffmpeg')
        state.started.push(options)
        return { id: `s${state.started.length}`, status: 'starting' }
      },
      labelOf: (row) => row.title,
      keepBoxSource: (entry) => state.kept.push(entry),
      closeBoxSource: () => {},
      adBreaksFor: async () => [{ start: 1, end: 2 }],
      view: (session) => ({ id: session.id }),
      onError: (res, err) => res.status(500).json({ error: err.message }),
    },
  })
  server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  base = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  server.close()
  await fs.rm(tmpDir, { recursive: true, force: true })
})

const play = async (id, body = { offset: 600 }) => {
  const res = await fetch(`${base}/api/recordings/${id}/play`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  return { status: res.status, body: await res.json() }
}

const reset = (changes = {}) => Object.assign(state, { onBox: true, local: {}, started: [], kept: [], closed: 0, boxChecks: 0, failStart: false }, changes)

test('play route: a box recording with no local file plays from the box relay at the asked offset', async () => {
  reset()
  const { status, body } = await play('box-only')
  assert.equal(status, 200)
  assert.deepEqual([body.ok, body.source, body.adBreaks], [true, 'tvheadend', []])
  assert.deepEqual([state.started[0].file, state.started[0].offset, state.started[0].duration], [BOX_URL, 600, 3600])
  assert.deepEqual(state.kept.map((k) => k.sessionId), ['s1'])
  assert.deepEqual([state.probedAs, state.started[0].inputFormat], ['mpegts', 'mpegts'])
})

test('play route: on a box, a half-copied local file is passed over for the whole box file', async () => {
  reset({ local: { 'half-copied': LOCAL } })
  await play('half-copied')
  assert.equal(state.started[0].file, BOX_URL)
  await fs.writeFile(LOCAL, Buffer.alloc(4000))
  reset({ local: { 'half-copied': LOCAL } })
  await play('half-copied')
  assert.equal(state.started[0].file, LOCAL)
  await fs.writeFile(LOCAL, Buffer.alloc(1000))
})

test('play route: an imported library file plays locally without asking about a box', async () => {
  reset({ local: { imported: LOCAL } })
  const { body } = await play('imported')
  assert.deepEqual([state.started[0].file, state.boxChecks, body.adBreaks], [LOCAL, 0, [{ start: 1, end: 2 }]])
  assert.equal(state.started[0].inputFormat, null)
})

test('play route: without a box, a missing file is gone and a short local file still plays', async () => {
  reset({ onBox: false })
  assert.deepEqual(await play('box-only'), { status: 410, body: { error: 'The recording file is not on disk.', code: 'missing' } })
  reset({ onBox: false, local: { 'half-copied': LOCAL } })
  await play('half-copied')
  assert.equal(state.started[0].file, LOCAL)
})

test('play route: a failed start closes the box relay', async () => {
  reset({ failStart: true })
  assert.equal((await play('box-only')).status, 500)
  assert.deepEqual([state.closed, state.kept.length], [1, 0])
})

test('isPartialCopy: only an unimported file whose size differs from TVHeadend counts', async () => {
  const statOf = async () => ({ size: 1000 })
  assert.equal(await isPartialCopy({ row: rows['half-copied'], file: LOCAL, statOf }), true)
  assert.equal(await isPartialCopy({ row: rows.imported, file: LOCAL, statOf }), false)
  assert.equal(await isPartialCopy({ row: { ...rows['half-copied'], size: null }, file: LOCAL, statOf }), false)
  assert.equal(await isPartialCopy({ row: { ...rows['half-copied'], size: 1000 }, file: LOCAL, statOf }), false)
})
