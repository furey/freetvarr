import os from 'os'
import path from 'path'
import fs from 'fs/promises'
import { execFile } from 'child_process'
import { promisify } from 'util'

import { db, getSetting } from './db.js'
import { currentJob, joinJob } from './activity.js'
import { loadRecordingSubject } from './activity-subject.js'
import { subtitlePageOfExtradata } from './teletext-page.js'

export const isRemuxEnabled = async () => (await getSetting('remux_mkv_enabled')) === 'true'

export const isRemuxRunning = (recordingId) => remuxesInFlight.has(recordingId)

export const remuxRecording = async ({ recordingId, tools = defaultRemuxTools() }) => {
  if (remuxesInFlight.has(recordingId)) return { status: 'busy' }
  remuxesInFlight.add(recordingId)
  try {
    const joined = JOINED_KINDS.includes(currentJob()?.run.kind)
    const subject = joined ? null : await loadRecordingSubject(recordingId)
    return await joinJob(
      { kinds: JOINED_KINDS, kind: 'ads', title: subject?.title ? `Save as MKV · ${subject.title}` : 'Save as MKV', ref: { recordingId }, subject },
      async (job) => {
        job.step('Save as MKV')
        const result = await remuxStoredRecording({ recordingId, tools })
        noteRemuxResult({ job, result, joined })
        return result
      },
    )
  } finally {
    remuxesInFlight.delete(recordingId)
  }
}

export const remuxAfterAdChange = async ({ recordingId, tools }) => {
  const row = await db('recordings').where({ recording_id: recordingId }).first()
  if (!row?.file_path) return null
  if (isMkvPath(row.file_path) && row.remuxed_at) return remuxRecording({ recordingId, tools })
  if (row.remuxed_at && await isRemuxEnabled()) return remuxRecording({ recordingId, tools })
  return null
}

export const resetInterruptedRemuxes = async ({ protectedRoots = [] } = {}) => {
  const rows = await db('recordings').whereNotNull('file_path')
    .where((q) => q.whereIn('remux_status', ['running', 'done']).orWhere('file_path', 'like', '%.mkv'))
    .select('recording_id', 'file_path', 'remux_status', 'ad_backup_path')
  const keep = await keptPathsOf({ protectedRoots })
  for (const row of rows) {
    if (await isInterruptedRestore(row)) {
      await finishInterruptedRestore(row)
      continue
    }
    if (await isMissingMkvWithTs(row)) {
      await db('recordings').where({ recording_id: row.recording_id }).update({ file_path: tsPathOf(row.file_path), remux_status: null })
      continue
    }
    for (const leftover of await remuxLeftoversOf({ row, isKept: keep })) {
      await fs.rm(leftover, { force: true }).catch(() => {})
    }
  }
  return db('recordings').where({ remux_status: 'running' }).update({ remux_status: 'failed' })
}

export const remuxLeftoversOf = async ({ row, isKept }) => {
  if (!(await pathExists(row.file_path))) return []
  const leftovers = []
  for (const candidate of leftoverCandidatesOf(row)) {
    if (await pathExists(candidate) && !(await isKept(candidate))) leftovers.push(candidate)
  }
  return leftovers
}

const leftoverCandidatesOf = (row) => {
  if (isMkvPath(row.file_path)) {
    const part = [`${row.file_path}${PART_SUFFIX}`]
    return row.remux_status === 'done' ? [...part, tsPathOf(row.file_path)] : part
  }
  if (row.remux_status === 'running') return [`${mkvPathOf(row.file_path)}${PART_SUFFIX}`, mkvPathOf(row.file_path)]
  return []
}

const isInterruptedRestore = async (row) => Boolean(row.ad_backup_path)
  && isMkvPath(row.file_path)
  && !(await pathExists(row.ad_backup_path))
  && await pathExists(withoutOrigSuffix(row.ad_backup_path))

const finishInterruptedRestore = async (row) => {
  const restoredPath = withoutOrigSuffix(row.ad_backup_path)
  const { size } = await fs.stat(restoredPath)
  await db('recordings').where({ recording_id: row.recording_id }).update({
    file_path: restoredPath,
    size,
    remux_status: null,
    ad_status: null,
    ad_breaks_json: null,
    ad_backup_path: null,
    ad_backup_saved_at: null,
    ad_backup_uncut: null,
  })
  const otherOwners = await db('recordings').where({ file_path: row.file_path }).whereNot({ recording_id: row.recording_id }).pluck('recording_id')
  if (otherOwners.length === 0) await fs.rm(row.file_path, { force: true }).catch(() => {})
}

const withoutOrigSuffix = (backupPath) =>
  (backupPath.endsWith(ORIG_SUFFIX) ? backupPath.slice(0, -ORIG_SUFFIX.length) : backupPath)

const isMissingMkvWithTs = async (row) => row.remux_status === 'done'
  && isMkvPath(row.file_path)
  && !(await pathExists(row.file_path))
  && await pathExists(tsPathOf(row.file_path))

const keptPathsOf = async ({ protectedRoots }) => {
  const rows = await db('recordings').select('file_path', 'ad_backup_path', 'tvh_filename')
  const owned = new Set()
  for (const row of rows) {
    const restoreTarget = row.ad_backup_path ? withoutOrigSuffix(row.ad_backup_path) : null
    for (const file of [row.file_path, row.ad_backup_path, restoreTarget, row.tvh_filename].filter(Boolean)) {
      const identity = await fileIdentityOf(file)
      if (identity) owned.add(identity)
    }
  }
  const tvheadendPaths = new Set(rows.map((row) => row.tvh_filename).filter(Boolean))
  const roots = (await Promise.all(protectedRoots.filter(Boolean).map((root) => fs.realpath(root).catch(() => null)))).filter(Boolean)
  return async (candidate) => {
    const real = await fs.realpath(candidate).catch(() => null)
    if (!real || tvheadendPaths.has(candidate) || tvheadendPaths.has(real)) return true
    if (roots.some((root) => real === root || real.startsWith(`${root}${path.sep}`))) return true
    return owned.has(await fileIdentityOf(candidate))
  }
}

const fileIdentityOf = async (file) => {
  const stat = await fs.stat(file).catch(() => null)
  return stat ? `${stat.dev}:${stat.ino}` : null
}

export const tsPathOf = (filePath) =>
  path.join(path.dirname(filePath), `${path.basename(filePath, path.extname(filePath))}.ts`)

export const mkvPathOf = (filePath) =>
  path.join(path.dirname(filePath), `${path.basename(filePath, path.extname(filePath))}.mkv`)

export const isMkvPath = (filePath) => path.extname(filePath || '').toLowerCase() === '.mkv'

export const remuxPlanOf = (streams = []) => {
  const unsupported = streams.find(isUnsupportedMedia)
  if (unsupported) return { unsupported: `${unsupported.codec_type} format ${unsupported.codec_name || 'unknown'} does not fit in MKV` }
  if (!streams.some((stream) => stream.codec_type === 'video')) return { unsupported: 'the recording has no video' }
  const teletext = streams.find((stream) => stream.codec_name === TELETEXT_CODEC) ?? null
  return {
    copied: streams.filter(isCopiedStream).map((stream) => stream.index),
    teletext: teletext
      ? { index: teletext.index, language: teletext.tags?.language || null, page: subtitlePageOfExtradata(teletext.extradata) }
      : null,
  }
}

export const remuxArgsOf = ({ sourcePath, captionsPath = null, captionsLanguage = null, chaptersPath = null, plan, outPath }) => {
  const chaptersInput = captionsPath ? 2 : 1
  return [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
    '-i', sourcePath,
    ...(captionsPath ? ['-i', captionsPath] : []),
    ...(chaptersPath ? ['-f', 'ffmetadata', '-i', chaptersPath] : []),
    ...plan.copied.flatMap((index) => ['-map', `0:${index}`]),
    ...(captionsPath ? ['-map', '1:0'] : []),
    '-map_chapters', chaptersPath ? String(chaptersInput) : '-1',
    '-c', 'copy',
    ...(captionsPath && captionsLanguage ? [`-metadata:s:${plan.copied.length}`, `language=${captionsLanguage}`] : []),
    '-max_muxing_queue_size', '4096',
    '-f', 'matroska',
    outPath,
  ]
}

export const captionsExtractArgsOf = ({ sourcePath, teletext, page, outPath }) => [
  '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
  '-txt_format', 'text',
  '-txt_page', String(page),
  '-i', sourcePath,
  '-map', `0:${teletext.index}`,
  '-c:s', 'srt',
  '-f', 'srt',
  outPath,
]

export const fixCaptionEndTimes = (srt, { longestCueSeconds = LONGEST_CUE_SECONDS, duration = Infinity } = {}) => {
  const cues = parseSrt(srt)
  const fixed = cues
    .map((cue, at) => ({
      ...cue,
      end: Math.min(
        cue.start + longestCueSeconds,
        cues[at + 1]?.start ?? Infinity,
        cue.end > cue.start ? cue.end : Infinity,
        duration,
      ),
    }))
    .filter((cue) => cue.end > cue.start)
  return formatSrt(fixed)
}

export const parseSrt = (srt) => String(srt || '')
  .replace(/\r\n/g, '\n')
  .split(/\n{2,}/)
  .map(cueOf)
  .filter(Boolean)
  .sort((a, b) => a.start - b.start)

export const formatSrt = (cues) => cues
  .map((cue, at) => `${at + 1}\n${srtTimeOf(cue.start)} --> ${srtTimeOf(cue.end)}\n${cue.text}\n`)
  .join('\n')

export const chaptersOf = ({ breaks = [], duration }) => {
  const adBreaks = mergedRangesOf({ ranges: breaks, duration })
  if (adBreaks.length === 0) return []
  const chapters = []
  let cursor = 0
  for (const { start, end } of adBreaks) {
    if (start > cursor) chapters.push({ start: cursor, end: start, title: PROGRAMME_CHAPTER })
    chapters.push({ start, end, title: ADVERT_CHAPTER })
    cursor = end
  }
  if (cursor < duration) chapters.push({ start: cursor, end: duration, title: PROGRAMME_CHAPTER })
  return chapters.filter(({ start, end }) => Math.round(end * 1000) > Math.round(start * 1000))
}

export const ffmetadataOf = (chapters) => [
  ';FFMETADATA1',
  ...chapters.flatMap(({ start, end, title }) => [
    '[CHAPTER]',
    'TIMEBASE=1/1000',
    `START=${Math.round(start * 1000)}`,
    `END=${Math.round(end * 1000)}`,
    `title=${escapeFfmetadata(title)}`,
  ]),
  '',
].join('\n')

export const escapeFfmetadata = (value) => String(value).replace(/[=;#\\\n]/g, (character) => `\\${character}`)

export const remuxVerificationError = ({ probe, expectedStreams, expectedChapters, sourceDuration }) => {
  const streams = probe?.streams?.length ?? 0
  if (streams !== expectedStreams) return `the MKV has ${streams} tracks, expected ${expectedStreams}`
  const chapters = probe?.chapters?.length ?? 0
  if (chapters !== expectedChapters) return `the MKV has ${chapters} chapters, expected ${expectedChapters}`
  const duration = Number(probe?.format?.duration)
  if (!Number.isFinite(duration) || duration <= 0) return 'the MKV has no duration'
  const drift = Math.abs(duration - sourceDuration)
  const tolerance = durationToleranceOf(sourceDuration)
  if (drift > tolerance) return `the MKV is ${drift.toFixed(1)}s longer or shorter than the recording`
  return null
}

export const retimedCaptionsOf = ({ srt, segments }) => {
  const cues = parseSrt(srt)
  const kept = []
  let offset = 0
  for (const segment of segments) {
    const inSegment = cues.filter((cue) => cue.start >= segment.start && cue.start < segment.end)
    for (const cue of inSegment) {
      kept.push({ ...cue, start: offset + cue.start - segment.start, end: offset + Math.min(cue.end, segment.end) - segment.start })
    }
    offset += segment.end - segment.start
  }
  return formatSrt(kept)
}

export const withCutCaptions = async ({ sourcePath, cutPath, segments, workdir, tools = defaultRemuxTools() }) => {
  const track = (await tools.probe(sourcePath)).streams.find((stream) => stream.codec_name === TEXT_CAPTION_CODEC)
  if (!track) return cutPath
  const sourceCaptionsPath = path.join(workdir, 'source-captions.srt')
  await tools.ffmpeg(textCaptionsExtractArgsOf({ sourcePath, index: track.index, outPath: sourceCaptionsPath }))
  const captions = retimedCaptionsOf({ srt: await fs.readFile(sourceCaptionsPath, 'utf8'), segments })
  if (!captions.trim()) return cutPath
  const captionsPath = path.join(workdir, 'cut-captions.srt')
  await fs.writeFile(captionsPath, captions)
  const outPath = path.join(workdir, 'captioned.mkv')
  const cutStreams = (await tools.probe(cutPath)).streams
  await tools.ffmpeg(remuxArgsOf({
    sourcePath: cutPath,
    captionsPath,
    captionsLanguage: track.tags?.language || null,
    plan: { copied: cutStreams.map((stream) => stream.index) },
    outPath,
  }))
  return outPath
}

const textCaptionsExtractArgsOf = ({ sourcePath, index, outPath }) => [
  '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
  '-i', sourcePath,
  '-map', `0:${index}`,
  '-f', 'srt',
  outPath,
]

export const durationToleranceOf =(seconds) => Math.max(MIN_DURATION_TOLERANCE_S, seconds * DURATION_TOLERANCE_SHARE)

export const remuxFile = async ({ sourcePath, outPath, breaks = [], tools = defaultRemuxTools() }) => {
  const probe = await tools.probe(sourcePath)
  const plan = remuxPlanOf(probe.streams)
  if (plan.unsupported) return { status: 'skipped', reason: plan.unsupported }
  const sourceDuration = Number(probe.format?.duration)
  if (!Number.isFinite(sourceDuration) || sourceDuration <= 0) throw new Error('could not read the recording length')
  const workdir = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-remux-'))
  const partPath = `${outPath}${PART_SUFFIX}`
  try {
    const captions = plan.teletext
      ? await extractCaptions({ sourcePath, teletext: plan.teletext, duration: sourceDuration, workdir, tools })
      : { path: null, note: null }
    const captionsPath = captions.path
    const chapters = chaptersOf({ breaks, duration: sourceDuration })
    const chaptersPath = chapters.length ? await writeChapters({ chapters, workdir }) : null
    await tools.ffmpeg(remuxArgsOf({
      sourcePath,
      captionsPath,
      captionsLanguage: plan.teletext?.language,
      chaptersPath,
      plan,
      outPath: partPath,
    }))
    const error = remuxVerificationError({
      probe: await tools.probe(partPath),
      expectedStreams: plan.copied.length + (captionsPath ? 1 : 0),
      expectedChapters: chapters.length,
      sourceDuration,
    })
    if (error) throw new Error(error)
    await fs.rename(partPath, outPath)
    return { status: 'done', captions: Boolean(captionsPath), captionsNote: captions.note, chapters: chapters.length }
  } finally {
    await fs.rm(partPath, { force: true }).catch(() => {})
    await fs.rm(workdir, { recursive: true, force: true }).catch(() => {})
  }
}

const remuxStoredRecording = async ({ recordingId, tools }) => {
  const row = await db('recordings').where({ recording_id: recordingId }).first()
  if (!row?.file_path) return { status: 'skipped', reason: 'the recording has no library file' }
  const sourcePath = row.file_path
  const outPath = mkvPathOf(sourcePath)
  if (outPath !== sourcePath && await pathExists(outPath)) {
    return failRemux({ recordingId, error: `${path.basename(outPath)} already exists in that folder` })
  }
  await db('recordings').where({ recording_id: recordingId }).update({ remux_status: 'running' })
  try {
    const result = await remuxFile({ sourcePath, outPath, breaks: chapterBreaksOf(row), tools })
    if (result.status === 'skipped') {
      await db('recordings').where({ recording_id: recordingId }).update({ remux_status: 'skipped' })
      return result
    }
    await adoptMkv({ row, sourcePath, outPath })
    return result
  } catch (err) {
    console.error(`[remux] ${path.basename(sourcePath)}: ${err.message}`)
    return failRemux({ recordingId, error: err.message })
  }
}

const adoptMkv = async ({ row, sourcePath, outPath }) => {
  const { size } = await fs.stat(outPath)
  const backupPath = await existingBackupOf(row)
  try {
    await db('recordings').where({ recording_id: row.recording_id }).update({
      file_path: outPath,
      size,
      remux_status: 'done',
      remuxed_at: new Date().toISOString(),
      ad_backup_path: backupPath,
    })
  } catch (err) {
    if (outPath !== sourcePath) await fs.rm(outPath, { force: true })
    throw err
  }
  if (outPath !== sourcePath) await fs.rm(sourcePath, { force: true })
}

const existingBackupOf = async (row) => {
  const backupPath = row.ad_backup_path || `${row.file_path}${ORIG_SUFFIX}`
  return (await pathExists(backupPath)) ? backupPath : null
}

const failRemux = async ({ recordingId, error }) => {
  await db('recordings').where({ recording_id: recordingId }).update({ remux_status: 'failed' })
    .catch((err) => console.error(`[remux] ${recordingId}: failed to record result: ${err.message}`))
  return { status: 'failed', reason: error }
}

const chapterBreaksOf = (row) => {
  if (row.ad_status !== 'detected' || !row.ad_breaks_json) return []
  try {
    return JSON.parse(row.ad_breaks_json)
  } catch {
    return []
  }
}

const noteRemuxResult = ({ job, result, joined }) => {
  const text = REMUX_RESULT_TEXT[result.status] ?? result.status
  job.log(result.reason ? `${text}: ${result.reason}` : `${text}${remuxDetailOf(result)}`, result.status === 'failed' ? 'warn' : 'info')
  if (joined) return
  job.outcome(text)
  if (result.status === 'failed') job.fail(result.reason || text)
}

const remuxDetailOf = ({ captions, captionsNote, chapters }) => [
  captions && ' · captions as text',
  captionsNote && ` · ${captionsNote}`,
  chapters && ` · ${chapters} chapters`,
].filter(Boolean).join('')

const extractCaptions = async ({ sourcePath, teletext, duration, workdir, tools }) => {
  if (!teletext.page) return { path: null, note: NO_CAPTION_PAGE }
  const signalled = await captionsFromPage({ sourcePath, teletext, page: teletext.page, duration, workdir, tools })
  if (signalled) return { path: await writeCaptions({ captions: signalled, workdir }), note: null }
  const anyPage = await captionsFromPage({ sourcePath, teletext, page: ANY_SUBTITLE_PAGE, duration, workdir, tools })
  if (anyPage) throw new Error(`the captions could not be read from teletext page ${teletext.page}`)
  return { path: null, note: NO_CAPTIONS }
}

const captionsFromPage = async ({ sourcePath, teletext, page, duration, workdir, tools }) => {
  const rawPath = path.join(workdir, `teletext-${page}.srt`)
  await tools.ffmpeg(captionsExtractArgsOf({ sourcePath, teletext, page, outPath: rawPath }))
  return fixCaptionEndTimes(await fs.readFile(rawPath, 'utf8').catch(() => ''), { duration }).trim()
}

const writeCaptions = async ({ captions, workdir }) => {
  const captionsPath = path.join(workdir, 'captions.srt')
  await fs.writeFile(captionsPath, `${captions}\n`)
  return captionsPath
}

const writeChapters = async ({ chapters, workdir }) => {
  const chaptersPath = path.join(workdir, 'chapters.txt')
  await fs.writeFile(chaptersPath, ffmetadataOf(chapters))
  return chaptersPath
}

const cueOf = (block) => {
  const lines = block.trim().split('\n')
  const timeAt = lines.findIndex((line) => SRT_TIMING.test(line))
  if (timeAt < 0) return null
  const [, from, to] = lines[timeAt].match(SRT_TIMING)
  const text = lines.slice(timeAt + 1).join('\n').trim()
  if (!text) return null
  return { start: secondsOfSrtTime(from), end: secondsOfSrtTime(to), text }
}

const secondsOfSrtTime = (time) => {
  const [hours, minutes, rest] = time.split(':')
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(rest.replace(',', '.'))
}

const srtTimeOf = (seconds) => {
  const totalMs = Math.round(seconds * 1000)
  const hours = Math.floor(totalMs / 3_600_000)
  const minutes = Math.floor(totalMs / 60_000) % 60
  const secs = Math.floor(totalMs / 1000) % 60
  const ms = totalMs % 1000
  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(secs, 2)},${pad(ms, 3)}`
}

const pad = (value, width) => String(value).padStart(width, '0')

const mergedRangesOf = ({ ranges, duration }) => ranges
  .map(({ start, end }) => ({ start: Math.max(0, Number(start)), end: Math.min(duration, Number(end)) }))
  .filter(({ start, end }) => Number.isFinite(start) && Number.isFinite(end) && end > start)
  .sort((a, b) => a.start - b.start)
  .reduce((merged, range) => {
    const last = merged.at(-1)
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end)
    else merged.push({ ...range })
    return merged
  }, [])

const isUnsupportedMedia = (stream) =>
  MEDIA_TYPES.includes(stream.codec_type) && !COPIED_MEDIA_CODECS.includes(stream.codec_name)

const isCopiedStream = (stream) => MEDIA_TYPES.includes(stream.codec_type)
  || (stream.codec_type === 'subtitle' && COPIED_SUBTITLE_CODECS.includes(stream.codec_name))

const runFfmpeg = (args) => execFileP('nice', ['-n', '10', 'ffmpeg', ...args], {
  timeout: FFMPEG_TIMEOUT_MS,
  maxBuffer: SPAWN_MAX_BUFFER,
})

const probeMedia = async (filePath) => {
  const { stdout } = await execFileP('ffprobe', [
    '-v', 'error', '-show_streams', '-show_data', '-show_chapters', '-show_format', '-of', 'json', filePath,
  ], { timeout: FFPROBE_TIMEOUT_MS, maxBuffer: SPAWN_MAX_BUFFER })
  return JSON.parse(stdout)
}

const defaultRemuxTools = () => ({ ffmpeg: runFfmpeg, probe: probeMedia })

const pathExists = (target) => fs.access(target).then(() => true).catch(() => false)

const execFileP = promisify(execFile)

const REMUX_RESULT_TEXT = {
  done: 'Saved as MKV',
  skipped: 'Kept as .ts',
  failed: 'MKV save failed, kept as .ts',
  busy: 'MKV save already running',
}

const JOINED_KINDS = ['import', 'ads']
const ANY_SUBTITLE_PAGE = 'subtitle'
const NO_CAPTION_PAGE = 'no caption page in this recording'
const NO_CAPTIONS = 'no captions in this recording'
const TELETEXT_CODEC = 'dvb_teletext'
const TEXT_CAPTION_CODEC = 'subrip'
const MEDIA_TYPES = ['video', 'audio']
const COPIED_MEDIA_CODECS = ['h264', 'mpeg2video', 'ac3', 'eac3', 'mp2', 'aac']
const COPIED_SUBTITLE_CODECS = ['dvb_subtitle', TEXT_CAPTION_CODEC]
const SRT_TIMING = /^(\d+:\d{2}:\d{2},\d{3})\s*-->\s*(\d+:\d{2}:\d{2},\d{3})/
const PROGRAMME_CHAPTER = 'Programme'
const ADVERT_CHAPTER = 'Advertisement'
const LONGEST_CUE_SECONDS = 6
const MIN_DURATION_TOLERANCE_S = 2
const DURATION_TOLERANCE_SHARE = 0.01
const PART_SUFFIX = '.part'
const ORIG_SUFFIX = '.orig'
const FFMPEG_TIMEOUT_MS = 30 * 60 * 1000
const FFPROBE_TIMEOUT_MS = 60_000
const SPAWN_MAX_BUFFER = 16 * 1024 * 1024

const remuxesInFlight = new Set()
