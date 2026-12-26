import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { EventEmitter, once } from 'node:events'
import { createReadStream } from 'node:fs'
import fs from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { promisify } from 'node:util'

const tmpDir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-relay-format-')))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { openBoxRecordingSource, relayFormatOf } = await import('../src/box-recording-source.js')
const { createPlaybackSessions, durationFrom, planForFile, playbackArgsFor, probeRecording } = await import('../src/playback.js')

const BOX_RELAY_FORMAT = relayFormatOf({ tvh_filename: '/recordings/The Block.ts' })
const execFileP = promisify(execFile)
const hasFfmpeg = await execFileP('ffmpeg', ['-version']).then(() => true, () => false)
const skip = hasFfmpeg ? false : 'ffmpeg is not installed'
const PLAN = { video: { index: 0, type: 'H264' }, audio: null, videoMode: 'copy', encoder: { kind: 'software' } }

const servers = []
const serve = async (handler) => {
  const server = http.createServer(handler).listen(0, '127.0.0.1')
  servers.push(server)
  await once(server, 'listening')
  return `http://127.0.0.1:${server.address().port}`
}

let samplePath
let targetUrl
const targetRequests = []

before(async () => {
  targetUrl = await serve((req, res) => {
    targetRequests.push(req.url)
    res.end()
  })
  if (!hasFfmpeg) return
  samplePath = path.join(tmpDir, 'sample.ts')
  await execFileP('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=160x90:rate=25',
    '-t', '10', '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '25', '-f', 'mpegts', samplePath,
  ])
})

after(async () => {
  for (const server of servers) {
    server.closeAllConnections()
    server.close()
  }
  await fs.rm(tmpDir, { recursive: true, force: true })
})

const playlist = () => `#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:6\n#EXTINF:6,\n${targetUrl}/secret.ts\n#EXT-X-ENDLIST\n`
const PLAYLIST_HEADERS = { 'content-type': 'application/vnd.apple.mpegurl', 'accept-ranges': 'bytes' }
const openPlaylist = async () => ({ status: 200, stream: Readable.from([playlist()]), headers: PLAYLIST_HEADERS })

const openFile = (file) => async ({ start }) => {
  const { size } = await fs.stat(file)
  return {
    status: start ? 206 : 200,
    stream: createReadStream(file, { start }),
    headers: { 'content-length': size - start, 'accept-ranges': 'bytes', ...(start && { 'content-range': `bytes ${start}-${size - 1}/${size}` }) },
  }
}

const readWithBoth = async ({ url, inputFormat }) => {
  targetRequests.length = 0
  const dir = await fs.mkdtemp(path.join(tmpDir, 'play-'))
  await probeRecording(url, { inputFormat }).catch(() => {})
  const probed = targetRequests.splice(0).length
  await execFileP('ffmpeg', playbackArgsFor({ plan: PLAN, file: url, dir, inputFormat }), { timeout: 20_000 }).catch(() => {})
  return { probed, played: targetRequests.length }
}

test('relay: a playlist from the box is always declared as MPEG-TS', async () => {
  const source = await openBoxRecordingSource({ uuid: 'rec-1', conn: {}, open: openPlaylist })
  try {
    for (const method of ['GET', 'HEAD']) assert.equal((await fetch(source.url, { method })).headers.get('content-type'), 'video/mp2t', method)
  } finally {
    source.close()
  }
})

test('ffprobe and ffmpeg: a playlist is followed without the format, and never with it', { skip }, async () => {
  const url = `${await serve((req, res) => res.writeHead(200, PLAYLIST_HEADERS).end(playlist()))}/box.m3u8`
  const free = await readWithBoth({ url, inputFormat: null })
  assert.ok(free.probed > 0 && free.played > 0, JSON.stringify(free))
  assert.deepEqual(await readWithBoth({ url, inputFormat: BOX_RELAY_FORMAT }), { probed: 0, played: 0 })
  const source = await openBoxRecordingSource({ uuid: 'rec-1', conn: {}, open: openPlaylist })
  try {
    assert.deepEqual(await readWithBoth({ url: source.url, inputFormat: BOX_RELAY_FORMAT }), { probed: 0, played: 0 })
  } finally {
    source.close()
  }
})

test('relay: a real recording still probes, plays, and seeks', { skip }, async () => {
  const source = await openBoxRecordingSource({ uuid: 'rec-1', conn: {}, open: openFile(samplePath) })
  try {
    const probe = await probeRecording(source.url, { inputFormat: BOX_RELAY_FORMAT })
    assert.ok(Math.abs(durationFrom(probe) - 10) < 0.5)
    const dir = await fs.mkdtemp(path.join(tmpDir, 'seek-'))
    const plan = planForFile({ probe, encoder: { kind: 'software' } })
    await execFileP('ffmpeg', playbackArgsFor({ plan, file: source.url, offset: 6, dir, inputFormat: BOX_RELAY_FORMAT }))
    const text = await fs.readFile(path.join(dir, 'play.m3u8'), 'utf8')
    const seconds = [...text.matchAll(/#EXTINF:([\d.]+)/g)].reduce((sum, [, length]) => sum + Number(length), 0)
    assert.ok(seconds > 3 && seconds < 5.5, `${seconds} s`)
  } finally {
    source.close()
  }
})

test('relay: a Matroska recording of a TVHeadend whose user is called apps still probes and plays', { skip }, async () => {
  const file = path.join(tmpDir, 'sample.mkv')
  await execFileP('ffmpeg', ['-loglevel', 'error', '-y', '-i', samplePath, '-c', 'copy', file])
  const source = await openBoxRecordingSource({ uuid: 'rec-1', conn: {}, open: openFile(file) })
  const inputFormat = relayFormatOf({ tvh_filename: '/recordings/The Block.mkv' })
  try {
    const probe = await probeRecording(source.url, { inputFormat })
    assert.ok(Math.abs(durationFrom(probe) - 10) < 0.5)
    const dir = await fs.mkdtemp(path.join(tmpDir, 'mkv-'))
    const plan = planForFile({ probe, encoder: { kind: 'software' } })
    await execFileP('ffmpeg', playbackArgsFor({ plan, file: source.url, dir, inputFormat }))
    assert.match(await fs.readFile(path.join(dir, 'play.m3u8'), 'utf8'), /seg0\.ts/)
  } finally {
    source.close()
  }
  assert.deepEqual([null, {}, { tvh_filename: null }, { tvh_filename: '/a/list.m3u8' }].map(relayFormatOf), Array(4).fill('mpegts'))
})

test('ffprobe: a recording with a damaged start is read, and one with nothing to read ends with a plain message', { skip }, async () => {
  const damaged = path.join(tmpDir, 'damaged.ts')
  await fs.writeFile(damaged, Buffer.concat([Buffer.alloc(5000, 7), await fs.readFile(samplePath)]))
  const garbage = path.join(tmpDir, 'garbage.ts')
  await fs.writeFile(garbage, Buffer.alloc(5000, 7))
  const readAs = async (file) => {
    const source = await openBoxRecordingSource({ uuid: 'rec-1', conn: {}, open: openFile(file) })
    try {
      return planForFile({ probe: await probeRecording(source.url, { inputFormat: BOX_RELAY_FORMAT }), encoder: { kind: 'software' } })
    } finally {
      source.close()
    }
  }
  assert.equal((await readAs(damaged)).video.type, 'H264')
  await assert.rejects(readAs(garbage), (err) => err.status === 422 && !/ffprobe|127\.0\.0\.1/.test(err.message))
  await assert.rejects(probeRecording(path.join(tmpDir, 'gone.ts')), { message: 'Freetvarr could not read this recording. The file may be damaged.', status: 422 })
})

test('sessions: a box recording keeps the format on every ffmpeg start, and a local file has none', async () => {
  const spawned = []
  const spawnProcess = (command, args) => {
    const child = Object.assign(new EventEmitter(), { stderr: new EventEmitter(), stdin: new EventEmitter(), kill: () => child.emit('exit', 0) })
    spawned.push({ args, child })
    return child
  }
  const sessions = createPlaybackSessions({ spawnProcess, rootDir: tmpDir, maxSessions: 5, removeDir: async () => {}, readText: async () => null })
  const formatBeforeInput = ({ args }) => args.slice(0, args.indexOf('-i')).slice(-2)
  const plan = { ...PLAN, teletext: { index: 1, page: '801' } }
  await sessions.start({ recordingId: 'a', file: 'http://127.0.0.1:1/x.ts', inputFormat: BOX_RELAY_FORMAT, plan })
  spawned[0].child.emit('exit', 1)
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal(spawned.length, 2)
  assert.deepEqual(spawned.map(formatBeforeInput), [['-f', 'mpegts'], ['-f', 'mpegts']])
  await sessions.start({ recordingId: 'b', file: '/media/b.mkv', plan: PLAN })
  assert.equal(spawned[2].args.slice(0, spawned[2].args.indexOf('-i')).includes('-f'), false)
})
