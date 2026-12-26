import { db, getSetting } from './db.js'
import {
  forgetPastAirings,
  resolveConnection,
  listActiveRecordings,
  listRecentlyEnded,
  listInputs,
  listSubscriptions,
  loadRecording,
  isKnownFreetvbox,
} from './tvheadend.js'
import { getActiveSyncId, libraryDecision, matchShow } from './sync.js'
import { snapshotProgress } from './progress.js'

export const getRecordingNow = async ({ nowMs = Date.now() } = {}) => {
  if (cache && cache.expiresAt > nowMs) return cache.value
  if (failure && failure.retryAt > nowMs) return lastGoodOr(failure.err)
  if (inflight) return inflight
  inflight = loadRecordingNow(nowMs)
    .then((value) => {
      cache = { value, expiresAt: nowMs + CACHE_MS }
      failure = null
      return value
    })
    .catch((err) => {
      if (!isConfigurationError(err)) failure = nextFailure({ err, nowMs })
      return lastGoodOr(err)
    })
    .finally(() => { inflight = null })
  return inflight
}

const lastGoodOr = (err) => {
  if (cache) return { ...cache.value, stale: true }
  throw err
}

const nextFailure = ({ err, nowMs }) => {
  const count = (failure?.count ?? 0) + 1
  return { err, count, retryAt: nowMs + Math.min(FAILURE_MAX_BACKOFF_MS, FAILURE_BACKOFF_MS * 2 ** (count - 1)) }
}

const isConfigurationError = (err) => err?.stage === 'config'

export const invalidateRecordingNow = () => {
  cache = null
  failure = null
}

export const onRecordingFinished = (listener) => {
  finishedListeners.add(listener)
  return () => finishedListeners.delete(listener)
}

export const useShownRecordings = (shownRecordingsOf) => {
  shownRecordings = shownRecordingsOf
}

export const recordingImageSource = (eventId) => {
  for (const { recording } of tracked.values()) {
    const ids = [recording.programId, recording.uuid].filter((id) => id != null).map(String)
    if (ids.includes(String(eventId))) return recording.image
  }
  return null
}

export const recordingPhase = ({ start, stop, nowMs }) => {
  if (nowMs < start) return 'pre-roll'
  if (nowMs >= stop) return 'post-roll'
  return 'programme'
}

export const inputForRecording = ({ recording, inputs = [], subscriptions = [] }) => {
  const subscription = subscriptions.find((s) =>
    s.channelName === recording.channelName && s.title.endsWith(recording.name))
    || subscriptions.find((s) => s.channelName === recording.channelName)
    || null
  const input = subscription
    ? inputs.find((i) => i.input && subscription.service.startsWith(`${i.input}/`)) || null
    : null
  return { subscription, input }
}

export const describeActiveRecording = ({ recording, inputs, subscriptions, nowMs }) => {
  const { subscription, input } = inputForRecording({ recording, inputs, subscriptions })
  return {
    ...cardBasics(recording),
    dvrUuid: recording.uuid,
    canPlayFromStart: !isRecordingFailure(recording),
    recordingStartedAt: recording.recordingSince ?? recording.startPadded ?? null,
    start: recording.startDate,
    stop: recording.endDate,
    startPadded: recording.startPadded,
    stopPadded: recording.stopPadded,
    phase: recordingPhase({ start: recording.startDate, stop: recording.endDate, nowMs }),
    failed: isRecordingFailure(recording),
    statusText: recording.statusText,
    filesize: recording.filesize,
    errors: recording.errors,
    dataErrors: recording.dataErrors,
    bitsPerSecond: subscription?.bytesInPerSecond != null ? subscription.bytesInPerSecond * 8 : null,
    signal: input?.signal ?? null,
    signalUnit: input?.signalUnit ?? null,
    snr: input?.snr ?? null,
    snrUnit: input?.snrUnit ?? null,
    continuityErrors: input?.continuityErrors ?? 0,
    transportErrors: input?.transportErrors ?? 0,
    uncorrectedBlocks: input?.uncorrectedBlocks ?? 0,
    tuner: input?.input || null,
  }
}

export const recordingOutcome = (recording) => {
  if (!recording) return { failed: false, statusText: '', removed: recording === null }
  return {
    failed: isRecordingFailure(recording),
    statusText: recording.statusText,
    warning: isMarkedForRerecord(recording) ? rerecordDetail(recording) : null,
  }
}

export const describeJourney = ({
  outcome,
  row = null,
  show = null,
  libraryChoice = null,
  importUnmatched = true,
  adRemovalOn = false,
  progress = null,
  activeSyncId = null,
  importSync = null,
}) => {
  if (outcome.failed) {
    return {
      settled: true,
      steps: [step({ key: 'recorded', label: 'Recorded', state: 'failed', detail: outcome.statusText })],
    }
  }
  const recorded = outcome.warning
    ? step({ key: 'recorded', label: 'Recorded', state: 'warn', detail: outcome.warning })
    : step({ key: 'recorded', label: 'Recorded', state: 'done' })
  const importing = importingStep({ row, show, libraryChoice, importUnmatched, progress, activeSyncId })
  if (importing.state === 'skipped' || importing.state === 'failed') {
    return { settled: true, steps: [recorded, importing] }
  }
  const ads = adsApply({ show, adRemovalOn }) ? adsStep({ row, show, progress, activeSyncId }) : null
  const plex = plexStep({ row, show, ads, activeSyncId, importSync })
  return {
    settled: !IN_PROGRESS_STATES.includes(plex.state),
    steps: [recorded, importing, ads, plex].filter(Boolean),
  }
}

export const isRecordingFailure = (recording) =>
  (recording.errorCode ?? 0) !== 0 || /error/i.test(recording.schedStatus || '')

export const isMarkedForRerecord = (recording) => /rerecord/i.test(recording.schedStatus || '')

const rerecordDetail = (recording) =>
  `${recording.dataErrors ?? 0} data errors · TVHeadend will re-record the next airing`

const loadRecordingNow = async (nowMs) => {
  const conn = await resolveConnection()
  const onFreetvbox = await isKnownFreetvbox(conn).catch(() => false)
  const active = shownRecordings(await listActiveRecordings(conn))
  const [inputs, subscriptions] = active.length
    ? await Promise.all([
      listInputs(conn).catch(() => []),
      listSubscriptions(conn).catch(() => []),
    ])
    : [[], []]
  if (!bootstrapped) {
    await trackRecentlyEnded({ conn, nowMs })
    bootstrapped = true
  }
  trackActive({ active, nowMs })
  await resolveOutcomes(conn)
  const importContext = active.length || hasEnded() ? await loadImportContext() : null
  const { journeys, finishing } = await describeEnded({ nowMs, importContext })
  return {
    active: active.map((recording) => ({
      ...describeActiveRecording({ recording, inputs, subscriptions, nowMs }),
      libraryHold: libraryHoldOf({ recording, ...importContext }),
      seriesFolderId: seriesFolderIdOf({ recording, shows: importContext?.shows }),
    })),
    journeys,
    finishing,
    ...(onFreetvbox ? { onFreetvbox } : {}),
    fetchedAt: nowMs,
  }
}

export const libraryHoldOf = ({ recording, existing = null, shows = [], importUnmatched = true }) => {
  const decision = libraryDecision({
    existing,
    libraryChoice: recording.libraryChoice ?? null,
    show: matchShow(shows, recording.name || '') || null,
    importUnmatched,
  })
  return decision.action === 'hold' ? decision.reason : null
}

export const seriesFolderIdOf = ({ recording, shows = [] }) => matchShow(shows, recording.name || '')?.id ?? null

export const finishingOf = ({ entry, libraryHold = null, seriesFolderId = null }) => ({
  ...cardBasics(entry.recording),
  start: entry.recording.startDate,
  stop: entry.recording.endDate,
  stopPadded: entry.recording.stopPadded,
  recordingStartedAt: entry.recording.recordingSince ?? entry.recording.startPadded ?? null,
  endedAt: entry.endedAt,
  libraryHold,
  seriesFolderId,
})

export const isAwaitingRow = ({ entry, row, nowMs }) => !row
  && !entry.outcome?.failed
  && !entry.outcome?.removed
  && nowMs - entry.endedAt <= JOURNEY_MAX_AGE_MS

const hasEnded = () => [...tracked.values()].some((t) => t.endedAt != null)

const loadImportContext = async () => {
  const [shows, importUnmatchedSetting, adRemovalSetting] = await Promise.all([
    db('shows').where({ enabled: true }),
    getSetting('import_unmatched'),
    getSetting('ad_removal_enabled'),
  ])
  return { shows, importUnmatched: importUnmatchedSetting !== 'false', adRemovalOn: adRemovalSetting === 'true' }
}

const trackActive = ({ active, nowMs }) => {
  const activeIds = new Set(active.map((r) => r.uuid))
  for (const recording of active) {
    tracked.set(recording.uuid, { recording, endedAt: null, outcome: null, settledAt: null })
  }
  for (const entry of tracked.values()) {
    if (!activeIds.has(entry.recording.uuid) && entry.endedAt == null) entry.endedAt = nowMs
  }
}

const trackRecentlyEnded = async ({ conn, nowMs }) => {
  const ended = await listRecentlyEnded(conn).catch(() => [])
  for (const recording of ended) {
    if (nowMs - recording.stopPadded > BOOTSTRAP_WINDOW_MS || tracked.has(recording.uuid)) continue
    tracked.set(recording.uuid, {
      recording,
      endedAt: recording.stopPadded,
      outcome: recordingOutcome(recording),
      settledAt: null,
      endedWhileStopped: true,
    })
  }
}

const resolveOutcomes = async (conn) => {
  const pending = [...tracked.values()].filter((t) => t.endedAt != null && !t.outcome)
  await Promise.all(pending.map(async (entry) => {
    const latest = await loadRecording({ uuid: entry.recording.uuid, conn }).catch(() => undefined)
    if (latest === undefined) return
    if (latest && /^recording/.test(latest.schedStatus)) return
    if (latest) entry.recording = { ...entry.recording, ...latest, image: entry.recording.image }
    entry.outcome = recordingOutcome(latest)
    forgetPastAirings()
    if (!entry.outcome.removed) announceFinished(entry.recording)
  }))
}

const announceFinished = (recording) => finishedListeners.forEach((listener) => {
  try {
    listener(recording)
  } catch (err) {
    console.warn(`[recording-now] finish listener failed: ${err.message}`)
  }
})

const announceEndedWhileStopped = ({ entry, awaitingRow }) => {
  if (!entry.endedWhileStopped || !finishedListeners.size) return
  entry.endedWhileStopped = false
  if (awaitingRow) announceFinished(entry.recording)
}

const describeEnded = async ({ nowMs, importContext }) => {
  const ended = [...tracked.values()].filter((t) => t.endedAt != null)
  if (!ended.length) return { journeys: [], finishing: [] }
  const { shows, importUnmatched, adRemovalOn } = importContext
  const rows = await db('recordings').whereIn('recording_id', ended.map((t) => t.recording.uuid))
  const rowById = new Map(rows.map((r) => [r.recording_id, r]))
  const progress = snapshotProgress(ended.map((t) => t.recording.uuid))
  const activeSyncId = getActiveSyncId()
  const journeys = []
  const finishing = []
  for (const entry of ended) {
    const row = rowById.get(entry.recording.uuid) || null
    const show = (row?.show_id && shows.find((s) => s.id === row.show_id))
      || matchShow(shows, entry.recording.name || '')
      || null
    if (entry.outcome?.removed) {
      tracked.delete(entry.recording.uuid)
      continue
    }
    const awaitingRow = isAwaitingRow({ entry, row, nowMs })
    announceEndedWhileStopped({ entry, awaitingRow })
    if (awaitingRow) {
      finishing.push(finishingOf({
        entry,
        libraryHold: libraryHoldOf({ recording: entry.recording, shows, importUnmatched }),
        seriesFolderId: seriesFolderIdOf({ recording: entry.recording, shows }),
      }))
    }
    if (!entry.outcome) continue
    const journey = describeJourney({
      outcome: entry.outcome,
      row,
      show,
      libraryChoice: entry.recording.libraryChoice ?? null,
      importUnmatched,
      adRemovalOn,
      progress: progress[entry.recording.uuid] || null,
      activeSyncId,
      importSync: row?.imported_at ? await findImportSync(row.imported_at) : null,
    })
    if (journey.settled && entry.settledAt == null) entry.settledAt = nowMs
    if (isExpired({ entry, nowMs })) {
      if (!awaitingRow) tracked.delete(entry.recording.uuid)
      continue
    }
    journeys.push({
      ...cardBasics(entry.recording),
      stopPadded: entry.recording.stopPadded,
      filesize: entry.recording.filesize,
      failed: entry.outcome.failed,
      statusText: entry.outcome.statusText,
      endedAt: entry.endedAt,
      steps: journey.steps,
      settled: journey.settled,
      expiresAt: entry.settledAt != null ? entry.settledAt + JOURNEY_LINGER_MS : null,
    })
  }
  return { journeys, finishing }
}

const findImportSync = async (importedAt) => {
  const sync = await db('syncs')
    .whereNotIn('status', ['running', 'stopped'])
    .whereRaw('datetime(finished_at) >= datetime(?)', [importedAt])
    .orderBy('finished_at', 'asc')
    .first()
  return sync ? { ...sync, summary: parseJson(sync.summary_json) } : null
}

const isExpired = ({ entry, nowMs }) =>
  (entry.settledAt != null && nowMs - entry.settledAt > JOURNEY_LINGER_MS)
  || nowMs - entry.endedAt > JOURNEY_MAX_AGE_MS

const cardBasics = (recording) => ({
  uuid: recording.uuid,
  programId: recording.programId,
  autorecId: recording.autorecId ?? null,
  recordingSince: recording.recordingSince ?? null,
  hasImage: Boolean(recording.image),
  title: recording.name,
  episodeTitle: recording.episodeTitle,
  season: recording.season,
  episode: recording.episode,
  channelId: recording.channelId,
  channelName: recording.channelName,
  genres: recording.genres || [],
})

const importingStep = ({ row, show, libraryChoice, importUnmatched, progress, activeSyncId }) => {
  const base = { key: 'importing', label: 'Importing' }
  const decision = libraryDecision({ existing: row, libraryChoice, show, importUnmatched })
  if (decision.action === 'hold') {
    return step({ ...base, label: 'Not imported', state: 'skipped', detail: decision.reason })
  }
  if (row?.status === 'not_imported' && row.error) return step({ ...base, label: 'Not imported', state: 'skipped', detail: row.error })
  if (!row || ['pending', 'not_imported'].includes(row.status)) {
    return step({ ...base, state: 'pending', detail: activeSyncId ? 'Sync running' : 'Waiting for the next sync' })
  }
  if (row.status === 'importing') {
    const percent = progress?.phase === 'importing' ? progress.percent : null
    return step({ ...base, state: 'active', percent, detail: progress?.etaLabel || null })
  }
  if (row.status === 'done') return step({ ...base, state: 'done' })
  if (row.status === 'skipped') return step({ ...base, label: 'Not imported', state: 'skipped', detail: row.error || null })
  return step({ ...base, label: 'Import failed', state: 'failed', detail: row.error || row.status })
}

const adsApply = ({ show, adRemovalOn }) => adRemovalOn && show && show.ad_removal !== 'off'

const adsStep = ({ row, show, progress, activeSyncId }) => {
  const base = { key: 'ads', label: show.ad_removal === 'cut' ? 'Cutting ads' : 'Finding ads' }
  if (row?.status !== 'done') return step({ ...base, state: 'pending' })
  if (row.ad_status === 'scanning') {
    const scanning = progress?.phase === 'scanning'
    return step({
      ...base,
      state: 'active',
      percent: scanning ? progress.percent : null,
      detail: scanning ? 'comskip' : progress?.phase || null,
    })
  }
  if (AD_DONE_STATUSES.includes(row.ad_status)) {
    return step({ ...base, state: 'done', detail: AD_STATUS_DETAILS[row.ad_status] })
  }
  if (AD_FAILED_STATUSES.includes(row.ad_status)) return step({ ...base, state: 'warn', detail: 'Ad scan failed' })
  return step({ ...base, state: activeSyncId ? 'pending' : 'skipped' })
}

const plexStep = ({ row, show, ads, activeSyncId, importSync }) => {
  const base = { key: 'plex', label: 'In Plex' }
  const upstreamBusy = row?.status !== 'done' || ads?.state === 'pending' || ads?.state === 'active'
  if (upstreamBusy) return step({ ...base, state: 'pending' })
  if (!importSync) return step({ ...base, state: activeSyncId ? 'active' : 'pending', detail: 'Refreshing Plex' })
  const summary = importSync.summary || {}
  const plex = show ? summary.plex : (summary.plexMovies ?? summary.plexOneOffs)
  if (plex?.triggered) return step({ ...base, state: 'done' })
  if (plex?.skipped) return step({ ...base, state: 'skipped', detail: plex.reason || 'Plex refresh skipped' })
  return step({ ...base, state: 'warn', detail: plex?.error || 'Plex refresh did not run' })
}

const step = ({ key, label, state, detail = null, percent = null }) => ({ key, label, state, detail, percent })

const parseJson = (text) => {
  try { return JSON.parse(text || 'null') } catch { return null }
}

const tracked = new Map()
const finishedListeners = new Set()
let shownRecordings = (recordings) => recordings
let bootstrapped = false
let cache = null
let failure = null
let inflight = null

const CACHE_MS = 4000
const FAILURE_BACKOFF_MS = 5000
const FAILURE_MAX_BACKOFF_MS = 60_000
const JOURNEY_LINGER_MS = 10 * 60 * 1000
const JOURNEY_MAX_AGE_MS = 12 * 60 * 60 * 1000
const BOOTSTRAP_WINDOW_MS = 60 * 60 * 1000
const IN_PROGRESS_STATES = ['pending', 'active']
const AD_DONE_STATUSES = ['cut', 'no_breaks', 'detected']
const AD_FAILED_STATUSES = ['cut_failed', 'detect_failed']
const AD_STATUS_DETAILS = { cut: 'Ads cut', no_breaks: 'No ads found', detected: 'Ads marked' }
