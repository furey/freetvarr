import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const tmpDir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-remux-sync-')))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { forgetPastAirings } = await import('../src/tvheadend.js')
const { startSync, getActiveSyncId, usePlaybackCheck, hasRemuxedFile } = await import('../src/sync.js')
const { db } = await import('../src/db.js')
const { activity } = await import('../src/activity.js')

const execFileP = promisify(execFile)
const hasFfmpeg = await execFileP('ffmpeg', ['-version']).then(() => true, () => false)

const RECORDINGS_ROOT = path.join(tmpDir, 'recordings')
const MEDIA_ROOT = path.join(tmpDir, 'media')
const EPISODE_FOLDER = path.join(MEDIA_ROOT, 'The Block', 'Season 22')

const tvh = { finished: [], removePosts: [], plexRefreshes: [] }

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

const readForm = (req) => new Promise((resolve) => {
  let body = ''
  req.on('data', (chunk) => { body += chunk })
  req.on('end', () => resolve(Object.fromEntries(new URLSearchParams(body))))
})

const episodeFiles = async () => (await fs.readdir(EPISODE_FOLDER).catch(() => [])).sort()

let server

before(async () => {
  server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x')
    if (url.pathname.startsWith('/library/sections/')) {
      tvh.plexRefreshes.push(await episodeFiles())
      res.writeHead(200)
      return res.end()
    }
    const form = req.method === 'POST' ? await readForm(req) : {}
    if (url.pathname === '/api/dvr/entry/remove') tvh.removePosts.push(form.uuid)
    const bodies = {
      '/api/serverinfo': { sw_version: '4.3-2400' },
      '/api/dvr/entry/grid_finished': { entries: tvh.finished, total: tvh.finished.length },
      '/api/dvr/entry/grid_upcoming': { entries: [] },
      '/api/dvr/entry/grid_removed': { entries: [], total: 0 },
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(bodies[url.pathname] || {}))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  await db.migrate.latest()
  const address = `http://127.0.0.1:${server.address().port}`
  await db('settings').insert([
    { key: 'tvh_url', value: address },
    { key: 'recordings_root', value: RECORDINGS_ROOT },
    { key: 'tvh_recordings_path', value: '/recordings' },
    { key: 'media_root', value: MEDIA_ROOT },
    { key: 'plex_url', value: address },
    { key: 'plex_token', value: 'token' },
    { key: 'plex_tv_section_id', value: '7' },
    { key: 'remux_mkv_enabled', value: 'true' },
  ])
  await db('shows').insert({ id: 1, show_pattern: 'The Block', dest_folder: 'The Block', enabled: true, delete_after_import: true })
  await fs.mkdir(RECORDINGS_ROOT, { recursive: true })
  await fs.mkdir(MEDIA_ROOT, { recursive: true })
})

after(async () => {
  await db.destroy()
  await new Promise((resolve) => server.close(resolve))
  await fs.rm(tmpDir, { recursive: true, force: true })
})

beforeEach(async () => {
  tvh.finished = []
  tvh.removePosts = []
  tvh.plexRefreshes = []
  forgetPastAirings()
  usePlaybackCheck(() => false)
  await db('recordings').delete()
  await db('syncs').delete()
  await fs.rm(EPISODE_FOLDER, { recursive: true, force: true })
})

const runSync = async () => {
  const { syncId } = await startSync({ trigger: 'manual' })
  while (getActiveSyncId() === syncId) await new Promise((resolve) => setTimeout(resolve, 10))
  const row = await db('syncs').where({ id: syncId }).first()
  return JSON.parse(row.summary_json)
}

test('sync: a failed MKV save keeps the .ts in the library, so remove-after-import still runs', async () => {
  await fs.writeFile(path.join(RECORDINGS_ROOT, 'rec-bad.ts'), 'not a video')
  tvh.finished = [finishedEntry('rec-bad', { filesize: 11 })]
  const summary = await runSync()
  assert.equal(summary.imported, 1)
  assert.deepEqual(tvh.removePosts, ['rec-bad'])
  const row = await db('recordings').where({ recording_id: 'rec-bad' }).first()
  assert.equal(row.remux_status, 'failed')
  assert.match(row.file_path, /\.ts$/)
  assert.deepEqual(await episodeFiles(), [path.basename(row.file_path)])
  const run = activity.snapshot().recent.find((entry) => entry.kind === 'import' && entry.ref?.recordingId === 'rec-bad')
  assert.equal(run.outcome, 'Imported · MKV save failed')
})

test('sync: saves the MKV before Plex refreshes and before TVHeadend removes its copy', { skip: hasFfmpeg ? false : 'ffmpeg is not installed' }, async () => {
  const sourcePath = path.join(RECORDINGS_ROOT, 'rec-good.ts')
  await execFileP('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', 'testsrc=size=160x90:rate=25',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
    '-t', '5', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'ac3',
    '-f', 'mpegts', sourcePath,
  ])
  const { size } = await fs.stat(sourcePath)
  tvh.finished = [finishedEntry('rec-good', { filesize: size })]
  const summary = await runSync()
  assert.equal(summary.imported, 1)
  const row = await db('recordings').where({ recording_id: 'rec-good' }).first()
  assert.equal(row.remux_status, 'done')
  assert.match(row.file_path, /The Block - S22E35 - Kids Room\.mkv$/)
  assert.deepEqual(tvh.plexRefreshes, [['The Block - S22E35 - Kids Room.mkv']])
  assert.deepEqual(tvh.removePosts, ['rec-good'])
})

test('sync: an existing MKV for the recording blocks a second import of the .ts', async () => {
  await fs.mkdir(EPISODE_FOLDER, { recursive: true })
  const mkvPath = path.join(EPISODE_FOLDER, 'The Block - S22E35.mkv')
  await fs.writeFile(mkvPath, 'mkv')
  await fs.writeFile(path.join(RECORDINGS_ROOT, 'rec-again.ts'), 'mpeg-ts-ok')
  await db('recordings').insert({ recording_id: 'rec-again', title: 'The Block', status: 'pending', file_path: mkvPath, remux_status: 'done', show_id: 1 })
  tvh.finished = [finishedEntry('rec-again', { filesize: 10 })]
  await runSync()
  const row = await db('recordings').where({ recording_id: 'rec-again' }).first()
  assert.equal(row.status, 'done')
  assert.equal(row.file_path, mkvPath)
  assert.deepEqual(await episodeFiles(), ['The Block - S22E35.mkv'])
})

test('hasRemuxedFile: only a done remux with its .mkv on disk counts', async () => {
  const present = async () => ({ size: 1 })
  const missing = async () => null
  assert.equal(await hasRemuxedFile({ remux_status: 'done', file_path: '/tv/a.mkv' }, present), true)
  assert.equal(await hasRemuxedFile({ remux_status: 'done', file_path: '/tv/a.mkv' }, missing), false)
  assert.equal(await hasRemuxedFile({ remux_status: 'failed', file_path: '/tv/a.mkv' }, present), false)
  assert.equal(await hasRemuxedFile({ remux_status: 'done', file_path: '/tv/a.ts' }, present), false)
  assert.equal(await hasRemuxedFile(undefined, present), false)
})
