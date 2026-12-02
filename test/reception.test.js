import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const tmpDir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-reception-')))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { startSync, getActiveSyncId } = await import('../src/sync.js')
const { db } = await import('../src/db.js')
const { episodeOf } = await import('../src/library.js')
const { receptionCheck } = await import('../src/doctor.js')
const { episodeInfoOf } = await import('../src/web/library-menus.js')
const { hasReceptionProblems, RECEPTION_DOC_URL } = await import('../src/web/reception.js')

const RECORDINGS_ROOT = path.join(tmpDir, 'recordings')
const MEDIA_ROOT = path.join(tmpDir, 'tv')
const ONEOFF_ROOT = path.join(tmpDir, 'one-offs')
const HOUR_S = 3600
const START_S = 1_792_744_200

const tvh = { finished: [] }

const finishedEntry = ({ uuid, dataErrors }) => ({
  uuid,
  disp_title: 'Gardening Australia',
  disp_subtitle: '',
  episode_disp: '',
  channel: 'ch-2',
  channelname: 'ABC TV',
  start: START_S,
  stop: START_S + HOUR_S,
  start_real: START_S - 120,
  stop_real: START_S + HOUR_S + 600,
  sched_status: 'completed',
  status: 'Completed OK',
  genre: [],
  filename: `/recordings/${uuid}.ts`,
  filesize: 5,
  data_errors: dataErrors,
})

let server

before(async () => {
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    const bodies = { '/api/dvr/entry/grid_finished': { entries: tvh.finished } }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(bodies[url.pathname] || { entries: [] }))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  await db.migrate.latest()
  await db('settings').insert([
    { key: 'tvh_url', value: `http://127.0.0.1:${server.address().port}` },
    { key: 'recordings_root', value: RECORDINGS_ROOT },
    { key: 'tvh_recordings_path', value: '/recordings' },
    { key: 'media_root', value: MEDIA_ROOT },
    { key: 'oneoff_root', value: ONEOFF_ROOT },
  ])
  await Promise.all([RECORDINGS_ROOT, MEDIA_ROOT, ONEOFF_ROOT].map((folder) => fs.mkdir(folder, { recursive: true })))
})

after(async () => {
  await db.destroy()
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
  await fs.rm(tmpDir, { recursive: true, force: true })
})

beforeEach(async () => {
  tvh.finished = []
  await db('recordings').delete()
})

const runSync = async () => {
  const identityFor = async () => ({ state: 'none', identity: null, candidates: [] })
  const { syncId } = await startSync({ trigger: 'manual', identityFor })
  while (getActiveSyncId() === syncId) await new Promise((resolve) => setTimeout(resolve, 10))
}

const storedRowOf = (uuid) => db('recordings').where({ recording_id: uuid }).first()

const minutes = (count) => count * 60

test('hasReceptionProblems: flags the damaged recordings from a real TVHeadend, not the everyday background', () => {
  assert.equal(hasReceptionProblems({ dataErrors: 774, recordedS: minutes(82) }), true)
  assert.equal(hasReceptionProblems({ dataErrors: 383, recordedS: minutes(72) }), true)
  assert.equal(hasReceptionProblems({ dataErrors: 181, recordedS: minutes(81) }), true)
  assert.equal(hasReceptionProblems({ dataErrors: 90, recordedS: minutes(81) }), false)
  assert.equal(hasReceptionProblems({ dataErrors: 97, recordedS: minutes(182) }), false)
  assert.equal(hasReceptionProblems({ dataErrors: 30, recordedS: minutes(82) }), false)
})

test('hasReceptionProblems: divides by the padded length when known, else the scheduled length', () => {
  assert.equal(hasReceptionProblems({ dataErrors: 110, recordedS: minutes(72), durationS: minutes(60) }), false)
  assert.equal(hasReceptionProblems({ dataErrors: 110, durationS: minutes(60) }), true)
})

test('hasReceptionProblems: a short recording needs the minimum count as well as the rate', () => {
  assert.equal(hasReceptionProblems({ dataErrors: 99, recordedS: minutes(10) }), false)
  assert.equal(hasReceptionProblems({ dataErrors: 100, recordedS: minutes(10) }), true)
})

test('hasReceptionProblems: a long recording needs the rate as well as the count', () => {
  assert.equal(hasReceptionProblems({ dataErrors: 250, recordedS: minutes(180) }), false)
  assert.equal(hasReceptionProblems({ dataErrors: 300, recordedS: minutes(180) }), true)
})

test('hasReceptionProblems: unknown counts never flag; an unknown length counts as one hour', () => {
  assert.equal(hasReceptionProblems({ dataErrors: null, recordedS: minutes(60) }), false)
  assert.equal(hasReceptionProblems({ dataErrors: undefined, recordedS: minutes(60) }), false)
  assert.equal(hasReceptionProblems({ dataErrors: 150 }), true)
  assert.equal(hasReceptionProblems({ dataErrors: 99 }), false)
})

test('sync: stores the data error count and the padded length of each finished recording, and updates the count', async () => {
  tvh.finished.push(finishedEntry({ uuid: 'bad-1', dataErrors: 774 }), finishedEntry({ uuid: 'clean-1', dataErrors: 0 }))
  await runSync()
  const bad = await storedRowOf('bad-1')
  assert.equal(bad.data_errors, 774)
  assert.equal(bad.recorded_s, HOUR_S + 720)
  assert.equal(bad.duration_s, HOUR_S)
  assert.equal((await storedRowOf('clean-1')).data_errors, 0)
  tvh.finished = [finishedEntry({ uuid: 'bad-1', dataErrors: 780 })]
  await runSync()
  assert.equal((await storedRowOf('bad-1')).data_errors, 780)
})

test('episodeOf: marks a recording with reception problems, never a clean or unknown one', () => {
  const row = { recording_id: 'r1', title: 'Gardening Australia', status: 'done', duration_s: HOUR_S, recorded_s: HOUR_S + 720 }
  assert.equal(episodeOf({ row: { ...row, data_errors: 400 } }).receptionProblems, true)
  assert.equal(episodeOf({ row: { ...row, data_errors: 30 } }).receptionProblems, false)
  assert.equal(episodeOf({ row: { ...row, data_errors: null } }).receptionProblems, false)
})

test('episodeInfoOf: the Info sheet gets one reception line with the aerial help link, only when flagged', () => {
  const episode = { recordingId: 'r1', title: 'Gardening Australia', season: 1, episode: 2, durationS: HOUR_S }
  const flagged = episodeInfoOf({ episode: { ...episode, receptionProblems: true }, showTitle: 'Gardening Australia', timeZone: 'UTC' })
  assert.equal(flagged.reception.text, 'Reception problems during this recording.')
  assert.equal(flagged.reception.url, RECEPTION_DOC_URL)
  assert.equal(episodeInfoOf({ episode: { ...episode, receptionProblems: false }, showTitle: 'Gardening Australia', timeZone: 'UTC' }).reception, null)
  assert.equal(episodeInfoOf({ episode: { ...episode, receptionProblems: true, source: 'plex' }, showTitle: 'Gardening Australia', timeZone: 'UTC' }).reception, null)
})

const SYDNEY = 'Australia/Sydney'
const sydneyEvening = (day, hour = 19) => Date.parse(`2026-11-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00+11:00`)
const bad = ({ channel, airedAt }) => ({ channel_name: channel, aired_at: airedAt, data_errors: 400, recorded_s: HOUR_S })
const clean = ({ channel, airedAt }) => ({ channel_name: channel, aired_at: airedAt, data_errors: 30, recorded_s: HOUR_S })

test('receptionCheck: one stormy evening with several damaged recordings stays hidden', () => {
  const rows = [19, 20, 21].map((hour) => bad({ channel: 'ABC TV', airedAt: sydneyEvening(10, hour) }))
  assert.equal(receptionCheck({ rows, timeZone: SYDNEY }).status, 'hidden')
  assert.equal(receptionCheck({ rows: [], timeZone: SYDNEY }).status, 'hidden')
})

test('receptionCheck: counts local days, so a UTC date change in one Sydney evening is still one day', () => {
  const rows = [bad({ channel: 'ABC TV', airedAt: sydneyEvening(10, 10) }), bad({ channel: 'ABC TV', airedAt: sydneyEvening(10, 12) })]
  assert.equal(receptionCheck({ rows, timeZone: SYDNEY }).status, 'hidden')
  assert.equal(receptionCheck({ rows, timeZone: 'UTC' }).status, 'warn')
})

test('receptionCheck: warns per channel with damaged recordings on 2 or more days, worded for one or several channels', () => {
  const one = receptionCheck({
    rows: [bad({ channel: 'ABC TV', airedAt: sydneyEvening(10) }), bad({ channel: 'ABC TV', airedAt: sydneyEvening(12) }), clean({ channel: 'SBS', airedAt: sydneyEvening(12) })],
    timeZone: SYDNEY,
  })
  assert.equal(one.status, 'warn')
  assert.equal(one.detail, 'ABC TV: reception problems on 2 of the last 7 days.')
  assert.match(one.fix, /that channel/)
  const several = receptionCheck({
    rows: [10, 11, 12].map((day) => bad({ channel: 'SBS', airedAt: sydneyEvening(day) }))
      .concat([10, 12].map((day) => bad({ channel: 'ABC TV', airedAt: sydneyEvening(day) }))),
    timeZone: SYDNEY,
  })
  assert.equal(several.detail, 'SBS: reception problems on 3 of the last 7 days. ABC TV: reception problems on 2 of the last 7 days.')
  assert.match(several.fix, /those channels/)
})
