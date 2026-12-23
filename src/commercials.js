import path from 'path'
import fs from 'fs/promises'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { fileURLToPath } from 'url'

import { db, getSetting } from './db.js'
import { setProgress, clearProgress, formatEta } from './progress.js'
import { currentJob, joinJob } from './activity.js'
import { loadRecordingSubject } from './activity-subject.js'
import { isMkvPath, remuxAfterAdChange, remuxFile, withCutCaptions } from './remux.js'

export const processRecordingAds = async ({ filePath, mode, recordingId, tools = defaultTools() }) => {
  if (scansInFlight.has(recordingId)) return { status: 'busy', breaks: [], adSeconds: 0 }
  scansInFlight.add(recordingId)
  try {
    const subject = currentJob()?.run.kind === 'import' ? null : await loadRecordingSubject(recordingId)
    return await joinJob(
      { kinds: ['import'], kind: 'ads', title: subject?.title ? `Ad removal · ${subject.title}` : 'Ad removal', ref: { recordingId }, subject },
      async (job) => {
        const result = await scanRecordingAds({ filePath, mode, recordingId, tools })
        noteAdResult({ job, result })
        return result
      },
    )
  } finally {
    scansInFlight.delete(recordingId)
  }
}

const noteAdResult = ({ job, result }) => {
  const text = AD_RESULT_TEXT[result.status] ?? result.status
  job.log(`${text}${result.breaks.length ? ` · ${result.breaks.length} breaks` : ''}`)
  if (job.run.kind !== 'ads') return
  job.outcome(text)
  if (result.status.endsWith('_failed')) job.fail(text)
}

const AD_RESULT_TEXT = {
  cut: 'Ads cut',
  detected: 'Ads marked',
  no_breaks: 'No ads found',
  detect_failed: 'Ad scan failed',
  cut_failed: 'Ad cut failed',
}

const scanRecordingAds = async ({ filePath, mode, recordingId, tools }) => {
  const workdir = adWorkdir(filePath)
  let status = mode === 'cut' ? 'cut_failed' : 'detect_failed'
  let breaks = []
  let restored = false
  try {
    const before = await db('recordings').where({ recording_id: recordingId }).first()
    const backupPath = adBackupPathOf({ ...before, file_path: filePath })
    await db('recordings').where({ recording_id: recordingId }).update({ ad_status: 'scanning' })
    await fs.rm(workdir, { recursive: true, force: true })
    await fs.mkdir(workdir, { recursive: true })
    const sourcePath = await scanSourceOf({ filePath, backupPath, mode, workdir })
    breaks = await tools.detect({ filePath: sourcePath, workdir, recordingId })
    if (breaks.length === 0) {
      if (sourcePath !== filePath) {
        await putBackupBack({ filePath, backupPath, recordingId, before })
        restored = true
      }
      status = 'no_breaks'
    } else if (mode !== 'cut') {
      status = 'detected'
    } else {
      const cutPath = await tools.cut({ filePath: sourcePath, workdir, breaks, recordingId })
      const outPath = await matchingContainerOf({ cutPath, filePath, workdir, tools })
      const swapped = await swapInCut({ filePath, outPath, backupPath })
      const { size } = await fs.stat(filePath)
      const latest = await db('recordings').where({ recording_id: recordingId }).first('playback_position_s')
      await db('recordings').where({ recording_id: recordingId }).update(cutPatchOf({
        before: { ...before, playback_position_s: latest?.playback_position_s ?? null },
        backupCreated: swapped.backupCreated,
        backupPath: swapped.backupPath,
        size,
        now: new Date().toISOString(),
        breaks,
        fromBackup: sourcePath !== filePath,
      }))
      status = 'cut'
    }
  } catch (err) {
    console.error(`[ads] ${path.basename(filePath)}: ${err.message}`)
    currentJob()?.log(err.message, 'error')
  } finally {
    clearProgress(recordingId)
  }
  await fs.rm(workdir, { recursive: true, force: true }).catch(() => {})
  await fs.rmdir(path.dirname(workdir)).catch(() => {})
  await syncSkipMarkers({ filePath, status, breaks }).catch((err) => {
    console.error(`[ads] ${path.basename(filePath)}: failed to update skip markers: ${err.message}`)
  })
  await db('recordings').where({ recording_id: recordingId }).update({
    ad_status: status,
    ad_breaks_json: breaks.length ? JSON.stringify(breaks) : null,
    ad_processed_at: db.fn.now(),
  }).catch((err) => {
    console.error(`[ads] ${recordingId}: failed to record result: ${err.message}`)
  })
  notifyAdScanResult({ recordingId, filePath, status, breaks })
  return { status, breaks, adSeconds: totalBreakSeconds(breaks), restored }
}

export const onAdScanResult = (listener) => {
  adScanListeners.add(listener)
  return () => adScanListeners.delete(listener)
}

const notifyAdScanResult = (result) => {
  for (const listener of adScanListeners) {
    Promise.resolve().then(() => listener(result)).catch((err) => {
      console.error(`[ads] ${result.recordingId}: ad result listener failed: ${err.message}`)
    })
  }
}

export const isAdJobRunning = (recordingId) => scansInFlight.has(recordingId)

export const backupPathOf = (filePath) => `${filePath}${ORIG_SUFFIX}`

export const adBackupPathOf = (row) => row?.ad_backup_path || backupPathOf(row.file_path)

export const restoreTargetOf = (backupPath) =>
  (backupPath.endsWith(ORIG_SUFFIX) ? backupPath.slice(0, -ORIG_SUFFIX.length) : backupPath)

export const movedBackupPathOf = ({ backupPath, to }) => {
  const backupExt = path.extname(restoreTargetOf(backupPath))
  return path.join(path.dirname(to), `${path.basename(to, path.extname(to))}${backupExt}${ORIG_SUFFIX}`)
}

export const cutPatchOf = ({ before, backupCreated, backupPath = null, size, now, breaks = [], fromBackup = false }) => ({
  size,
  ad_cut_at: now,
  ...(backupCreated ? { ad_backup_saved_at: now, ad_backup_uncut: !before?.ad_cut_at, ad_backup_path: backupPath } : {}),
  ...positionPatchOf(before, (seconds) => cutTimeOf({
    seconds: fromBackup ? originalTimeOf({ seconds, breaks: lastCutBreaksOf(before) }) : seconds,
    breaks,
  })),
})

export const cutTimeOf = ({ seconds, breaks }) => {
  const removed = mergedBreaksOf(breaks)
    .filter(({ start }) => start < seconds)
    .reduce((sum, { start, end }) => sum + Math.min(seconds, end) - start, 0)
  return Math.max(0, Math.round(seconds - removed))
}

export const originalTimeOf = ({ seconds, breaks }) => Math.round(mergedBreaksOf(breaks)
  .reduce((time, { start, end }) => (start <= time ? time + end - start : time), seconds))

const positionPatchOf = (before, mapSeconds) => (before?.playback_position_s > 0
  ? { playback_position_s: mapSeconds(before.playback_position_s) }
  : {})

const lastCutBreaksOf = (before) => {
  if (before?.ad_status !== 'cut' || !before.ad_breaks_json) return []
  try {
    return JSON.parse(before.ad_breaks_json)
  } catch {
    return []
  }
}

export const swapInCut = async ({ filePath, outPath, backupPath = backupPathOf(filePath) }) => {
  if (await pathExists(backupPath)) {
    await fs.rename(outPath, filePath)
    return { backupCreated: false }
  }
  const newBackupPath = backupPathOf(filePath)
  await fs.rename(filePath, newBackupPath)
  try {
    await fs.rename(outPath, filePath)
  } catch (err) {
    await fs.rename(newBackupPath, filePath)
    throw err
  }
  return { backupCreated: true, backupPath: newBackupPath }
}

const matchingContainerOf = async ({ cutPath, filePath, workdir, tools }) => {
  if (!isMkvPath(filePath) || isMkvPath(cutPath)) return cutPath
  const outPath = path.join(workdir, 'out.mkv')
  const result = await tools.convert({ sourcePath: cutPath, outPath })
  if (result.status !== 'done') throw new Error(`could not save the cut as MKV: ${result.reason}`)
  return outPath
}

export const restoreOriginal = async ({ recordingId, filePath }) => {
  if (scansInFlight.has(recordingId)) return { error: 'busy' }
  const before = await db('recordings').where({ recording_id: recordingId }).first()
  const backupPath = adBackupPathOf({ ...before, file_path: filePath })
  if (!(await pathExists(backupPath))) return { error: 'gone' }
  if (await isTakenByAnother({ filePath: restoreTargetOf(backupPath), recordingId })) return { error: 'taken' }
  scansInFlight.add(recordingId)
  try {
    const size = await putBackupBack({ filePath, backupPath, recordingId, before })
    return { restored: true, uncut: Boolean(before?.ad_backup_uncut), size, filePath: restoreTargetOf(backupPath) }
  } finally {
    scansInFlight.delete(recordingId)
  }
}

const putBackupBack = async ({ filePath, backupPath, recordingId, before }) => {
  const restoredPath = restoreTargetOf(backupPath)
  if (await isTakenByAnother({ filePath: restoredPath, recordingId })) {
    throw new Error(`${path.basename(restoredPath)} belongs to another recording`)
  }
  await fs.rename(backupPath, restoredPath)
  const { size } = await fs.stat(restoredPath)
  await db('recordings').where({ recording_id: recordingId })
    .update(restorePatchOf({ before, size, filePath: restoredPath }))
  if (restoredPath !== filePath) await fs.rm(filePath, { force: true })
  await fs.rm(skipMarkerPath(filePath), { force: true })
  return size
}

const isTakenByAnother = async ({ filePath, recordingId }) => {
  if (!(await pathExists(filePath))) return false
  const owners = await db('recordings').where({ file_path: filePath }).whereNot({ recording_id: recordingId }).pluck('recording_id')
  return owners.length > 0
}

export const restorePatchOf = ({ before, size, filePath = null }) => ({
  size,
  ...(filePath && filePath !== before?.file_path ? { file_path: filePath, remux_status: null } : {}),
  ad_backup_path: null,
  ...positionPatchOf(before, (seconds) => originalTimeOf({ seconds, breaks: lastCutBreaksOf(before) })),
  ad_status: null,
  ad_breaks_json: null,
  ad_backup_saved_at: null,
  ad_backup_uncut: null,
  ...(before?.ad_backup_uncut ? { ad_cut_at: null } : {}),
})

export const backupKeptUntil = ({ savedAt, retentionDays }) => {
  const savedMs = Date.parse(sqliteUtc(savedAt))
  if (!Number.isFinite(savedMs)) return null
  return new Date(savedMs + retentionDays * DAY_MS).toISOString()
}

export const isBackupExpired = ({ savedAt, retentionDays, nowMs }) => {
  const keptUntil = backupKeptUntil({ savedAt, retentionDays })
  return keptUntil != null && Date.parse(keptUntil) <= nowMs
}

export const originalRetentionDays = async () => {
  const raw = await getSetting('ad_original_retention_days')
  const days = Number.parseInt(raw, 10)
  return Number.isInteger(days) && days > 0 ? days : DEFAULT_ORIG_RETENTION_DAYS
}

export const adScansRunning = () => scansInFlight.size

export const startManualAdScan = ({ filePath, mode, recordingId, onDone = () => {} }) => {
  if (scansInFlight.has(recordingId)) return false
  processRecordingAds({ filePath, mode, recordingId })
    .then(async (result) => ({ ...result, remux: await remuxAfterAdChange({ recordingId }) }))
    .then(onDone)
    .catch((err) => console.error(`[ads] ${recordingId}: ${err.message}`))
  return true
}

export const pruneCutOriginals = async ({ nowMs = Date.now() } = {}) => {
  const retentionDays = await originalRetentionDays()
  const rows = await db('recordings')
    .whereNotNull('ad_backup_saved_at')
    .whereNotNull('file_path')
    .select('recording_id', 'file_path', 'ad_backup_saved_at', 'ad_backup_path')
  const expired = rows.filter((row) => isBackupExpired({ savedAt: row.ad_backup_saved_at, retentionDays, nowMs }))
  for (const row of expired) {
    if (scansInFlight.has(row.recording_id)) continue
    await fs.unlink(adBackupPathOf(row)).catch(() => {})
    await db('recordings').where({ recording_id: row.recording_id })
      .update({ ad_backup_saved_at: null, ad_backup_uncut: null, ad_backup_path: null })
  }
  return expired.length
}

export const resetInterruptedScans = async () =>
  db('recordings').where({ ad_status: 'scanning' }).update({ ad_status: null, tvh_remove_pending_at: null })

export const recoverInterruptedCuts = async () => {
  const rows = await db('recordings').whereNotNull('file_path')
    .select('recording_id', 'file_path', 'ad_status', 'ad_processed_at', 'ad_cut_at', 'ad_backup_saved_at', 'ad_backup_uncut', 'ad_backup_path')
  for (const row of rows) {
    const backupPath = adBackupPathOf(row)
    const hasBackup = await pathExists(backupPath)
    const mainExists = await pathExists(row.file_path)
    if (hasBackup && !mainExists && INTERRUPTED_CUT_STATUSES.includes(row.ad_status)) {
      await putInterruptedBackupBack({ row, backupPath })
      continue
    }
    const patch = backupReconcilePatchOf({ row, hasBackup, mainExists, now: new Date().toISOString() })
    if (patch) await db('recordings').where({ recording_id: row.recording_id }).update(patch)
  }
}

const putInterruptedBackupBack = async ({ row, backupPath }) => {
  try {
    const restoredPath = restoreTargetOf(backupPath)
    await fs.rename(backupPath, restoredPath)
    await fs.rm(skipMarkerPath(row.file_path), { force: true })
    const { size } = await fs.stat(restoredPath)
    await db('recordings').where({ recording_id: row.recording_id })
      .update({ ...restorePatchOf({ before: row, size, filePath: restoredPath }), tvh_remove_pending_at: null })
  } catch (err) {
    console.error(`[ads] failed to restore ${backupPath}: ${err.message}`)
  }
}

export const backupReconcilePatchOf = ({ row, hasBackup, mainExists, now }) => {
  if (hasBackup && !row.ad_backup_saved_at) {
    const savedAt = row.ad_processed_at || now
    return { ad_backup_saved_at: savedAt, ad_backup_uncut: true, ad_cut_at: row.ad_cut_at || savedAt }
  }
  if (!hasBackup && mainExists && row.ad_backup_saved_at) return { ad_backup_saved_at: null, ad_backup_uncut: null }
  return null
}

export const comskipIniOverrideExists = async () => {
  try {
    await fs.access(CONFIG_COMSKIP_INI)
    return true
  } catch {
    return false
  }
}

export const parseEdl = (text) => {
  if (!text) return []
  return text.split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split(/\s+/).map(Number))
    .filter((cols) => cols.length >= 3 && cols.every(Number.isFinite))
    .filter(([, , action]) => action === 0 || action === 3)
    .map(([start, end, action]) => ({ start, end, action }))
    .filter(({ start, end }) => start >= 0 && end > start)
}

export const skipMarkerPath = (filePath) =>
  path.join(path.dirname(filePath), `${path.basename(filePath, path.extname(filePath))}.edl`)

export const formatSkipMarkers = (breaks) =>
  breaks
    .map(({ start, end }) => `${start.toFixed(2)}\t${end.toFixed(2)}\t${EDL_COMMERCIAL_BREAK}\n`)
    .join('')

export const syncSkipMarkers = async ({ filePath, status, breaks }) => {
  const markerPath = skipMarkerPath(filePath)
  if (status === 'detected') return fs.writeFile(markerPath, formatSkipMarkers(breaks))
  if (STALE_MARKER_STATUSES.includes(status)) return fs.rm(markerPath, { force: true })
}

const mergedBreaksOf = (breaks, duration = Infinity) => breaks
  .map(({ start, end }) => ({ start: Math.max(0, start), end: Math.min(duration, end) }))
  .filter(({ start, end }) => end > start)
  .sort((a, b) => a.start - b.start)
  .reduce((acc, b) => {
    const last = acc[acc.length - 1]
    if (last && b.start <= last.end) last.end = Math.max(last.end, b.end)
    else acc.push({ ...b })
    return acc
  }, [])

export const computeKeepSegments = ({ breaks, duration }) => {
  const merged = mergedBreaksOf(breaks, duration)
  const keep = []
  let cursor = 0
  for (const b of merged) {
    if (b.start > cursor) keep.push({ start: cursor, end: b.start })
    cursor = b.end
  }
  if (cursor < duration) keep.push({ start: cursor, end: duration })
  return keep
}

export const cutVerificationTolerance = (boundaryCount) => Math.max(5, 2 * boundaryCount)

export const comskipScanTimeout = ({ duration }) => {
  const scaled = Math.round(duration) * COMSKIP_TIMEOUT_PER_SECOND_MS
  return Math.min(MAX_COMSKIP_TIMEOUT_MS, Math.max(MIN_COMSKIP_TIMEOUT_MS, scaled))
}

export const expectedScanMs = ({ durationSeconds }) =>
  Math.floor(durationSeconds * SCAN_REALTIME_FACTOR * 1000)

export const computeScanPercent = ({ elapsedMs, expectedScanMs }) => {
  if (expectedScanMs <= 0) return null
  const percent = Math.round((elapsedMs / expectedScanMs) * 100)
  return Math.max(0, Math.min(99, percent))
}

export const resolveComskipIni = ({ configIniExists }) =>
  configIniExists ? CONFIG_COMSKIP_INI : DEFAULT_COMSKIP_INI

export const shouldQueueAutoDelete = ({ show, adResult, adRemovalEnabled, isNewImport = false }) => {
  const status = adResult?.status ?? null
  if (INTERRUPTED_CUT_STATUSES.includes(status)) return false
  if (show.ad_removal !== 'cut') return true
  if (status === null) return isNewImport && !adRemovalEnabled
  return status === 'cut' || status === 'no_breaks'
}

const detectBreaks = async ({ filePath, workdir, recordingId }) => {
  const ini = await prepareIni(workdir)
  const duration = await probeDuration(filePath).catch(() => 0)
  const timeout = comskipScanTimeout({ duration })
  const stopTicker = startScanTicker({ recordingId, durationSeconds: duration })
  try {
    const failure = await execFileP('nice', [
      '-n', '10', 'comskip', `--ini=${ini}`, `--output=${workdir}`, filePath,
    ], { timeout, maxBuffer: SPAWN_MAX_BUFFER }).then(() => null).catch((err) => err)
    const edlName = `${path.basename(filePath, path.extname(filePath))}.edl`
    const text = await fs.readFile(path.join(workdir, edlName), 'utf8').catch(() => null)
    if (text === null) throw new Error(comskipFailureReason({ failure, timeout }))
    return parseEdl(text).map(({ start, end }) => ({ start, end }))
  } finally {
    stopTicker()
  }
}

const startScanTicker = ({ recordingId, durationSeconds }) => {
  const startedAt = Date.now()
  const expected = expectedScanMs({ durationSeconds })
  const writeTick = () => {
    const elapsedMs = Date.now() - startedAt
    const percent = computeScanPercent({ elapsedMs, expectedScanMs: expected })
    const etaSeconds = expected > 0 ? Math.max(0, (expected - elapsedMs) / 1000) : null
    setProgress(recordingId, {
      phase: 'scanning',
      percent,
      etaSeconds,
      etaLabel: formatEta(etaSeconds),
      detail: percent == null ? `${Math.round(elapsedMs / 1000)}s elapsed` : null,
      startedAt,
    })
  }
  writeTick()
  const timer = setInterval(writeTick, SCAN_TICK_MS)
  return () => clearInterval(timer)
}

const prepareIni = async (workdir) => {
  const source = resolveComskipIni({ configIniExists: await comskipIniOverrideExists() })
  const base = await fs.readFile(source, 'utf8')
  const merged = path.join(workdir, 'comskip.ini')
  await fs.writeFile(merged, `${base}\noutput_edl=1\n`)
  return merged
}

const scanSourceOf = async ({ filePath, backupPath, mode, workdir }) => {
  if (mode !== 'cut' || !(await pathExists(backupPath))) return filePath
  const linkPath = path.join(workdir, `original${path.extname(restoreTargetOf(backupPath))}`)
  return fs.symlink(backupPath, linkPath).then(() => linkPath, () => backupPath)
}

export const cutBreaks = async ({ filePath, workdir, breaks, recordingId }) => {
  const duration = await probeDuration(filePath)
  const ext = containerExtOf(filePath)
  const isMkvSource = isMkvPath(`source${ext}`)
  const subtitleMap = isMkvSource ? await keptMkvSubtitleMapOf(filePath) : ['-map', '0:s?']
  const segments = computeKeepSegments({ breaks, duration })
  if (segments.length === 0) throw new Error('breaks cover the entire recording')
  const segFiles = []
  for (const [i, seg] of segments.entries()) {
    setProgress(recordingId, {
      phase: 'cutting',
      percent: null,
      etaSeconds: null,
      etaLabel: null,
      detail: `segment ${i + 1}/${segments.length}`,
    })
    const segFile = `seg-${i}${ext}`
    await execFileP('ffmpeg', [
      '-hide_banner', '-loglevel', 'error',
      '-ss', String(seg.start), '-to', String(seg.end),
      '-i', filePath, '-map', '0:v', '-map', '0:a', ...subtitleMap, '-map_chapters', '-1', '-c', 'copy',
      '-avoid_negative_ts', 'make_zero',
      path.join(workdir, segFile),
    ], { timeout: FFMPEG_TIMEOUT_MS, maxBuffer: SPAWN_MAX_BUFFER })
    segFiles.push(segFile)
  }
  const listPath = path.join(workdir, 'list.txt')
  await fs.writeFile(listPath, segFiles.map((f) => `file '${f}'`).join('\n'))
  const outPath = path.join(workdir, `out${ext}`)
  await execFileP('ffmpeg', [
    '-hide_banner', '-loglevel', 'error',
    '-f', 'concat', '-i', listPath,
    '-map', '0', '-c', 'copy', outPath,
  ], { cwd: workdir, timeout: FFMPEG_TIMEOUT_MS, maxBuffer: SPAWN_MAX_BUFFER })
  setProgress(recordingId, {
    phase: 'verifying',
    percent: null,
    etaSeconds: null,
    etaLabel: null,
    detail: null,
  })
  await verifyCut({ outPath, segments, boundaryCount: breaks.length * 2 })
  if (!isMkvSource) return outPath
  const probedSegments = await probedSegmentsOf({ segments, segFiles, workdir })
  return withCutCaptions({ sourcePath: filePath, cutPath: outPath, segments: probedSegments, workdir })
}

const probedSegmentsOf = async ({ segments, segFiles, workdir }) => {
  const probed = []
  for (const [i, segment] of segments.entries()) {
    const duration = await probeDuration(path.join(workdir, segFiles[i]))
    probed.push({ start: Math.max(0, segment.end - duration), end: segment.end })
  }
  return probed
}

export const containerExtOf = (filePath) => path.extname(restoreTargetOf(filePath)) || '.ts'

const keptMkvSubtitleMapOf = async (filePath) => {
  const { stdout } = await execFileP('ffprobe', [
    '-v', 'error', '-select_streams', 's', '-show_entries', 'stream=index,codec_name', '-of', 'json', filePath,
  ], { timeout: FFPROBE_TIMEOUT_MS })
  return (JSON.parse(stdout).streams || [])
    .filter((stream) => stream.codec_name !== TEXT_CAPTION_CODEC)
    .flatMap((stream) => ['-map', `0:${stream.index}`])
}

const verifyCut = async ({ outPath, segments, boundaryCount }) => {
  const stat = await fs.stat(outPath)
  if (stat.size === 0) throw new Error('cut output is empty')
  const outDuration = await probeDuration(outPath)
  const keepDuration = segments.reduce((sum, s) => sum + (s.end - s.start), 0)
  const tolerance = cutVerificationTolerance(boundaryCount)
  const drift = Math.abs(outDuration - keepDuration)
  if (drift > tolerance) {
    throw new Error(`cut duration drift ${drift.toFixed(1)}s exceeds tolerance ${tolerance}s`)
  }
}

const probeDuration = async (filePath) => {
  const { stdout } = await execFileP('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', filePath,
  ], { timeout: FFPROBE_TIMEOUT_MS })
  const duration = Number(stdout.trim())
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error(`ffprobe returned invalid duration for ${filePath}`)
  }
  return duration
}

const comskipFailureReason = ({ failure, timeout }) => {
  if (failure?.killed) return `comskip timed out after ${Math.round(timeout / 1000)}s`
  if (failure) return `comskip failed: ${failure.message.split('\n')[0]}`
  return 'comskip produced no EDL'
}

const totalBreakSeconds = (breaks) =>
  Math.round(breaks.reduce((sum, b) => sum + (b.end - b.start), 0))

const adWorkdir = (filePath) =>
  path.join(path.dirname(filePath), WORKDIR_NAME, path.basename(filePath))

const defaultTools = () => ({ detect: detectBreaks, cut: cutBreaks, convert: remuxFile })

const sqliteUtc = (value) => {
  if (value == null) return ''
  const text = String(value)
  return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text) ? `${text.replace(' ', 'T')}Z` : text
}

const pathExists = (target) => fs.access(target).then(() => true).catch(() => false)

const execFileP = promisify(execFile)

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CONFIG_COMSKIP_INI = path.join(
  path.dirname(process.env.DB_PATH || path.join(__dirname, '..', 'config', 'state.db')),
  'comskip.ini',
)
const DEFAULT_COMSKIP_INI = path.join(__dirname, '..', 'assets', 'comskip.ini')

const WORKDIR_NAME = '.freetvarr-adcut'
const TEXT_CAPTION_CODEC = 'subrip'
const ORIG_SUFFIX = '.orig'
const EDL_COMMERCIAL_BREAK = 3
const STALE_MARKER_STATUSES = ['cut', 'no_breaks']
const INTERRUPTED_CUT_STATUSES = ['scanning', 'cut_failed']
const DEFAULT_ORIG_RETENTION_DAYS = 7
const MIN_COMSKIP_TIMEOUT_MS = 60 * 60 * 1000
const MAX_COMSKIP_TIMEOUT_MS = 6 * 60 * 60 * 1000
const COMSKIP_TIMEOUT_PER_SECOND_MS = 1500
const SCAN_REALTIME_FACTOR = 0.5
const SCAN_TICK_MS = 1000
const FFMPEG_TIMEOUT_MS = 30 * 60 * 1000
const FFPROBE_TIMEOUT_MS = 60_000
const SPAWN_MAX_BUFFER = 16 * 1024 * 1024

const DAY_MS = 86_400_000

const scansInFlight = new Set()
const adScanListeners = new Set()
