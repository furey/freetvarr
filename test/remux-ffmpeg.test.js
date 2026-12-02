import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const tmpDir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-remux-ffmpeg-')))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { db } = await import('../src/db.js')
const { remuxAfterAdChange, remuxFile, remuxRecording, resetInterruptedRemuxes } = await import('../src/remux.js')
const { cutBreaks } = await import('../src/commercials.js')
const { planForFile, playbackArgsFor } = await import('../src/playback.js')

const execFileP = promisify(execFile)
const hasFfmpeg = await execFileP('ffmpeg', ['-version']).then(() => true, () => false)
const skip = hasFfmpeg ? false : 'ffmpeg is not installed'

const PAGE_801_EXTRADATA = '\n00000000: 1001                                     ..\n'

const CAPTIONS_FIXTURE = [
  '1', '00:00:01,000 --> 1193:07:24,000', 'First caption', '',
  '2', '00:00:02,500 --> 1193:07:24,000', 'Second caption', '',
  '3', '00:00:09,000 --> 1193:07:24,000', 'Last caption', '',
].join('\n')

let samplePath

before(async () => {
  await db.migrate.latest()
  if (!hasFfmpeg) return
  samplePath = path.join(tmpDir, 'sample.ts')
  await execFileP('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', 'testsrc=size=160x90:rate=25',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
    '-t', '10', '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '25', '-c:a', 'ac3',
    '-f', 'mpegts', samplePath,
  ])
})

after(async () => {
  await db.destroy()
  await fs.rm(tmpDir, { recursive: true, force: true })
})

const realTools = () => ({
  ffmpeg: (args) => execFileP('ffmpeg', args),
  probe: async (file) => JSON.parse((await execFileP('ffprobe', [
    '-v', 'error', '-show_streams', '-show_chapters', '-show_format', '-of', 'json', file,
  ])).stdout),
})

const toolsWithTeletext = () => {
  const tools = realTools()
  return {
    ffmpeg: async (args) => {
      if (!args.includes('-txt_format')) return tools.ffmpeg(args)
      await fs.writeFile(args.at(-1), CAPTIONS_FIXTURE)
    },
    probe: async (file) => {
      const probe = await tools.probe(file)
      if (file !== samplePath) return probe
      return { ...probe, streams: [...probe.streams, { index: 9, codec_type: 'subtitle', codec_name: 'dvb_teletext', extradata: PAGE_801_EXTRADATA, tags: { language: 'eng' } }] }
    },
  }
}

const probeOf = (file) => realTools().probe(file)

test('remuxFile: copies h264 and ac3 into an MKV with Programme and Advertisement chapters', { skip }, async () => {
  const outPath = path.join(tmpDir, 'chapters.mkv')
  const result = await remuxFile({ sourcePath: samplePath, outPath, breaks: [{ start: 3, end: 5 }], tools: realTools() })
  assert.equal(result.status, 'done')
  const probe = await probeOf(outPath)
  assert.deepEqual(probe.streams.map((s) => s.codec_name), ['h264', 'ac3'])
  assert.deepEqual(probe.chapters.map((c) => c.tags.title), ['Programme', 'Advertisement', 'Programme'])
  assert.equal(Number(probe.chapters[1].start_time), 3)
  assert.equal(await fs.access(`${outPath}.part`).then(() => true, () => false), false)
})

test('remuxFile: muxes fixed teletext captions as a subrip track with its language', { skip }, async () => {
  const outPath = path.join(tmpDir, 'captions.mkv')
  const result = await remuxFile({ sourcePath: samplePath, outPath, tools: toolsWithTeletext() })
  assert.equal(result.status, 'done')
  assert.equal(result.captions, true)
  const probe = await probeOf(outPath)
  const captions = probe.streams.find((s) => s.codec_type === 'subtitle')
  assert.equal(captions.codec_name, 'subrip')
  assert.equal(captions.tags.language, 'eng')
  const { stdout } = await execFileP('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', outPath, '-map', '0:s:0', '-f', 'srt', '-'])
  assert.match(stdout, /00:00:01,000 --> 00:00:02,500\nFirst caption/)
  assert.match(stdout, /00:00:09,000 --> 00:00:10,0\d\d\nLast caption/)
})

test('remuxRecording: replaces the library .ts with the .mkv and records it', { skip }, async () => {
  const folder = path.join(tmpDir, 'Show', 'Season 1')
  await fs.mkdir(folder, { recursive: true })
  const filePath = path.join(folder, 'Show - S01E01.ts')
  await fs.copyFile(samplePath, filePath)
  await db('recordings').insert({ recording_id: 'rec-mkv', title: 'Show', status: 'done', file_path: filePath })
  const result = await remuxRecording({ recordingId: 'rec-mkv', tools: realTools() })
  assert.equal(result.status, 'done')
  const row = await db('recordings').where({ recording_id: 'rec-mkv' }).first()
  assert.equal(row.file_path, path.join(folder, 'Show - S01E01.mkv'))
  assert.equal(row.remux_status, 'done')
  assert.ok(row.remuxed_at)
  assert.equal(row.size, (await fs.stat(row.file_path)).size)
  assert.equal(await fs.access(filePath).then(() => true, () => false), false)
})

test('remuxRecording: a failed check keeps the .ts and records the failure', { skip }, async () => {
  const folder = path.join(tmpDir, 'Broken', 'Season 1')
  await fs.mkdir(folder, { recursive: true })
  const filePath = path.join(folder, 'Broken - S01E01.ts')
  await fs.copyFile(samplePath, filePath)
  await db('recordings').insert({ recording_id: 'rec-broken', title: 'Broken', status: 'done', file_path: filePath })
  const tools = realTools()
  const shortProbe = async (file) => {
    const probe = await tools.probe(file)
    return file.endsWith('.part') ? { ...probe, format: { ...probe.format, duration: '4' } } : probe
  }
  const result = await remuxRecording({ recordingId: 'rec-broken', tools: { ...tools, probe: shortProbe } })
  assert.equal(result.status, 'failed')
  const row = await db('recordings').where({ recording_id: 'rec-broken' }).first()
  assert.equal(row.file_path, filePath)
  assert.equal(row.remux_status, 'failed')
  assert.ok(await fs.access(filePath).then(() => true, () => false))
  assert.deepEqual((await fs.readdir(folder)).sort(), ['Broken - S01E01.ts'])
})

test('cutBreaks: cuts an MKV into an MKV and keeps its caption track', { skip }, async () => {
  const sourcePath = path.join(tmpDir, 'to-cut.mkv')
  await remuxFile({ sourcePath: samplePath, outPath: sourcePath, tools: toolsWithTeletext() })
  const workdir = path.join(tmpDir, 'cut-work')
  await fs.mkdir(workdir, { recursive: true })
  const outPath = await cutBreaks({ filePath: sourcePath, workdir, breaks: [{ start: 3, end: 5 }], recordingId: 'rec-cut' })
  assert.equal(path.extname(outPath), '.mkv')
  const probe = await probeOf(outPath)
  assert.deepEqual(probe.streams.map((s) => s.codec_name), ['h264', 'ac3', 'subrip'])
  assert.equal(probe.chapters.length, 0)
  assert.ok(Math.abs(Number(probe.format.duration) - 8) <= 1.5, `cut is ${probe.format.duration}s`)
})

test('planForFile: the player reads captions from the text track of an MKV', { skip }, async () => {
  const sourcePath = path.join(tmpDir, 'player.mkv')
  await remuxFile({ sourcePath: samplePath, outPath: sourcePath, tools: toolsWithTeletext() })
  const plan = planForFile({ probe: await probeOf(sourcePath) })
  assert.deepEqual(plan.teletext, { index: 2, page: null, textTrack: true })
  const withoutTeletextDecoder = planForFile({ probe: await probeOf(sourcePath), encoder: { captions: false } })
  assert.deepEqual(withoutTeletextDecoder.teletext, { index: 2, page: null, textTrack: true })
  const args = playbackArgsFor({ plan, file: sourcePath, dir: tmpDir })
  assert.ok(!args.includes('-txt_page'))
  assert.deepEqual(args.slice(args.indexOf('-c:s'), args.indexOf('-c:s') + 2), ['-c:s', 'webvtt'])
})

test('remuxRecording: a manual Detect scan on an MKV rewrites its chapters in place and keeps the captions', { skip }, async () => {
  const folder = path.join(tmpDir, 'Detect', 'Season 1')
  await fs.mkdir(folder, { recursive: true })
  const filePath = path.join(folder, 'Detect - S01E01.mkv')
  await remuxFile({ sourcePath: samplePath, outPath: filePath, tools: toolsWithTeletext() })
  await db('recordings').insert({
    recording_id: 'rec-detect', title: 'Detect', status: 'done', file_path: filePath, remuxed_at: '2026-12-01 10:00:00',
    ad_status: 'detected', ad_breaks_json: JSON.stringify([{ start: 4, end: 6 }]),
  })
  const result = await remuxAfterAdChange({ recordingId: 'rec-detect', tools: realTools() })
  assert.equal(result.status, 'done')
  const probe = await probeOf(filePath)
  assert.deepEqual(probe.chapters.map((c) => c.tags.title), ['Programme', 'Advertisement', 'Programme'])
  assert.deepEqual(probe.streams.map((s) => s.codec_name), ['h264', 'ac3', 'subrip'])
  assert.equal((await db('recordings').where({ recording_id: 'rec-detect' }).first()).file_path, filePath)
  assert.deepEqual(await fs.readdir(folder), ['Detect - S01E01.mkv'])
})

test('remuxAfterAdChange: saves a .ts again only when it was saved as MKV before and the setting is on', async () => {
  const runs = []
  const tools = { probe: async (file) => { runs.push(file); throw new Error('stop here') }, ffmpeg: async () => {} }
  const insert = (recordingId, fields) => db('recordings').insert({ recording_id: recordingId, title: 'T', status: 'done', ...fields })
  await insert('rec-never', { file_path: path.join(tmpDir, 'never.ts') })
  await insert('rec-before', { file_path: path.join(tmpDir, 'before.ts'), remuxed_at: '2026-12-01 10:00:00' })
  await insert('rec-already', { file_path: path.join(tmpDir, 'already.mkv'), remuxed_at: '2026-12-01 10:00:00' })
  await insert('rec-native', { file_path: path.join(tmpDir, 'native.mkv') })
  assert.equal(await remuxAfterAdChange({ recordingId: 'rec-native', tools }), null)
  await db('settings').insert({ key: 'remux_mkv_enabled', value: 'false' }).onConflict('key').merge()
  assert.equal(await remuxAfterAdChange({ recordingId: 'rec-never', tools }), null)
  assert.equal(await remuxAfterAdChange({ recordingId: 'rec-before', tools }), null)
  assert.equal((await remuxAfterAdChange({ recordingId: 'rec-already', tools })).status, 'failed')
  await db('settings').where({ key: 'remux_mkv_enabled' }).update({ value: 'true' })
  assert.equal(await remuxAfterAdChange({ recordingId: 'rec-never', tools }), null)
  assert.equal((await remuxAfterAdChange({ recordingId: 'rec-before', tools })).status, 'failed')
  assert.equal(await remuxAfterAdChange({ recordingId: 'rec-native', tools }), null)
  assert.deepEqual(runs.map((file) => path.basename(file)), ['already.mkv', 'before.ts'])
})

test('resetInterruptedRemuxes: finishes a restore that renamed x.ts.orig to x.ts but stopped before the row was updated', async () => {
  const folder = path.join(tmpDir, 'HalfRestore')
  await fs.mkdir(folder, { recursive: true })
  const tsFile = path.join(folder, 'x.ts')
  const mkvFile = path.join(folder, 'x.mkv')
  await fs.writeFile(tsFile, 'original with ads')
  await fs.writeFile(mkvFile, 'cut mkv')
  await db('recordings').insert({
    recording_id: 'half-restore', title: 'X', status: 'done', file_path: mkvFile, remux_status: 'done',
    remuxed_at: '2026-12-01 10:00:00', ad_status: 'cut', ad_backup_path: `${tsFile}.orig`, ad_backup_saved_at: '2026-12-01 10:00:00',
  })
  await resetInterruptedRemuxes()
  assert.deepEqual(await fs.readdir(folder), ['x.ts'])
  assert.equal(await fs.readFile(tsFile, 'utf8'), 'original with ads')
  const row = await db('recordings').where({ recording_id: 'half-restore' }).first()
  assert.equal(row.file_path, tsFile)
  assert.equal(row.ad_backup_path, null)
  assert.equal(row.ad_status, null)
})

const teletextCase = async ({ name, extradata, captionsOnPage }) => {
  const folder = path.join(tmpDir, name, 'Season 1')
  await fs.mkdir(folder, { recursive: true })
  const filePath = path.join(folder, `${name} - S01E01.ts`)
  await fs.copyFile(samplePath, filePath)
  await db('recordings').insert({ recording_id: `rec-${name}`, title: name, status: 'done', file_path: filePath })
  const pagesRead = []
  const tools = {
    ffmpeg: async (args) => {
      if (!args.includes('-txt_format')) return realTools().ffmpeg(args)
      const page = args[args.indexOf('-txt_page') + 1]
      pagesRead.push(page)
      await fs.writeFile(args.at(-1), captionsOnPage[page] ?? '')
    },
    probe: async (file) => {
      const probe = await realTools().probe(file)
      if (file !== filePath) return probe
      return { ...probe, streams: [...probe.streams, { index: 9, codec_type: 'subtitle', codec_name: 'dvb_teletext', extradata, tags: {} }] }
    },
  }
  const result = await remuxRecording({ recordingId: `rec-${name}`, tools })
  const row = await db('recordings').where({ recording_id: `rec-${name}` }).first()
  return { result, row, pagesRead, files: await fs.readdir(folder) }
}

test('remuxRecording: captions only on another subtitle page fail and keep the .ts', { skip }, async () => {
  const { result, row, pagesRead, files } = await teletextCase({ name: 'AdCaptions', extradata: PAGE_801_EXTRADATA, captionsOnPage: { subtitle: CAPTIONS_FIXTURE } })
  assert.equal(result.status, 'failed')
  assert.match(result.reason, /captions could not be read from teletext page 801/)
  assert.deepEqual(pagesRead, ['801', 'subtitle'])
  assert.deepEqual(files, ['AdCaptions - S01E01.ts'])
  assert.match(row.file_path, /\.ts$/)
})

test('remuxRecording: a programme with no captions on any page saves the MKV without a caption track', { skip }, async () => {
  const { result, row } = await teletextCase({ name: 'Uncaptioned', extradata: PAGE_801_EXTRADATA, captionsOnPage: {} })
  assert.equal(result.status, 'done')
  assert.equal(result.captions, false)
  assert.equal(result.captionsNote, 'no captions in this recording')
  assert.deepEqual((await probeOf(row.file_path)).streams.map((s) => s.codec_name), ['h264', 'ac3'])
})

test('remuxRecording: teletext with no subtitle page signalled saves the MKV without captions', { skip }, async () => {
  const { result, pagesRead } = await teletextCase({ name: 'NoPage', extradata: undefined, captionsOnPage: { 801: CAPTIONS_FIXTURE } })
  assert.equal(result.status, 'done')
  assert.equal(result.captionsNote, 'no caption page in this recording')
  assert.deepEqual(pagesRead, [])
})

test('resetInterruptedRemuxes: points a done row back at its .ts when a restore stopped before the row was updated', async () => {
  const folder = path.join(tmpDir, 'Restore')
  await fs.mkdir(folder, { recursive: true })
  await fs.writeFile(path.join(folder, 'r.ts'), 'original')
  await db('recordings').insert({ recording_id: 'restore-r', title: 'R', status: 'done', file_path: path.join(folder, 'r.mkv'), remux_status: 'done' })
  await resetInterruptedRemuxes()
  assert.deepEqual(await fs.readdir(folder), ['r.ts'])
  const row = await db('recordings').where({ recording_id: 'restore-r' }).first()
  assert.equal(row.file_path, path.join(folder, 'r.ts'))
  assert.equal(row.remux_status, null)
})

test('resetInterruptedRemuxes: never deletes a file under the TVHeadend recordings folder, and cleans an in-place .part', async () => {
  const folder = path.join(tmpDir, 'Protected')
  await fs.mkdir(folder, { recursive: true })
  for (const name of ['p.mkv', 'p.ts', 'q.mkv', 'q.mkv.part']) await fs.writeFile(path.join(folder, name), name)
  await db('recordings').insert([
    { recording_id: 'protected-p', title: 'P', status: 'done', file_path: path.join(folder, 'p.mkv'), remux_status: 'done' },
    { recording_id: 'protected-q', title: 'Q', status: 'done', file_path: path.join(folder, 'q.mkv'), remux_status: 'done' },
  ])
  await resetInterruptedRemuxes({ protectedRoots: [folder] })
  assert.deepEqual((await fs.readdir(folder)).sort(), ['p.mkv', 'p.ts', 'q.mkv', 'q.mkv.part'])
  await resetInterruptedRemuxes()
  assert.deepEqual((await fs.readdir(folder)).sort(), ['p.mkv', 'q.mkv'])
})

test('resetInterruptedRemuxes: removes an unadopted MKV and a stray library .ts, never a file a recording owns', async () => {
  const folder = path.join(tmpDir, 'Startup')
  await fs.mkdir(folder, { recursive: true })
  const file = (name) => path.join(folder, name)
  for (const name of ['a.ts', 'a.mkv', 'a.mkv.part', 'b.mkv', 'b.ts', 'c.mkv', 'c.ts']) await fs.writeFile(file(name), name)
  await db('recordings').insert([
    { recording_id: 'start-a', title: 'A', status: 'done', file_path: file('a.ts'), remux_status: 'running' },
    { recording_id: 'start-b', title: 'B', status: 'done', file_path: file('b.mkv'), remux_status: 'done' },
    { recording_id: 'start-c', title: 'C', status: 'done', file_path: file('c.mkv'), remux_status: 'done' },
    { recording_id: 'start-c-ts', title: 'C', status: 'done', file_path: file('c.ts') },
  ])
  await resetInterruptedRemuxes()
  assert.deepEqual((await fs.readdir(folder)).sort(), ['a.ts', 'b.mkv', 'c.mkv', 'c.ts'])
  assert.equal((await db('recordings').where({ recording_id: 'start-a' }).first()).remux_status, 'failed')
})
