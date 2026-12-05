import { getSetting, setSetting } from './db.js'
import { guideAiringsOf, listGuideAirings, onGuideLoaded, setSeriesTitleVariant } from './epg.js'
import { getSeries } from './series.js'
import { listRecordedAirings, listSeriesRules } from './tvheadend.js'
import { isTvheadendUnconfigured } from './tvheadend-unconfigured.js'
import { isVariantTitle } from './title-variants.js'
import {
  NOTICE_DAYS,
  OFF_BY_OWNER,
  decisionOf,
  loadTitleVariantDecisions,
  recordAutomaticTitle,
  recordOwnerTitleChoice,
  withTitleLock,
} from './title-variant-decisions.js'
import { installCountry } from './title-countries.js'

export const RECENT_RECORDING_DAYS = 14
export const SLOT_WINDOW_MINUTES = 60
export const TITLE_WARNINGS_KEY = 'series_title_warnings'

export const titleVariantPlanOf = ({
  series = [],
  recentRecordings = [],
  airings = [],
  decisions = new Map(),
  nowMs = Date.now(),
  country = installCountry(),
}) => {
  const turnOn = []
  const warnings = []
  for (const one of series) {
    const verdict = verdictOf({ series: one, recentRecordings, airings, decisions, nowMs, country })
    if (verdict?.turnOn) turnOn.push(verdict.turnOn)
    if (verdict?.warning) warnings.push(verdict.warning)
  }
  return { turnOn, warnings }
}

export const checkSeriesTitleVariants = async ({
  guide = null,
  loadAirings = () => (guide ? guideAiringsOf(guide) : listGuideAirings()),
  loadSeries = seriesWithAirings,
  loadRecordings = listRecordedAirings,
  loadDecisions = loadTitleVariantDecisions,
  turnOnTitle = setSeriesTitleVariant,
  loadRules = listSeriesRules,
  recordAutomatic = recordAutomaticTitle,
  loadWarnings = readTitleWarnings,
  saveWarnings = saveTitleWarnings,
  lock = withTitleLock,
  log = console,
  nowMs = Date.now(),
  country = installCountry(),
} = {}) => {
  const airings = await Promise.resolve().then(loadAirings).catch(() => null)
  if (!airings) return null
  const { series, error } = await loadSeries({ airings, guide })
  if (error) return null
  const recentRecordings = await Promise.resolve().then(loadRecordings).catch(() => null)
  if (!recentRecordings) return null
  const plan = titleVariantPlanOf({ series, recentRecordings, airings, decisions: await loadDecisions(), nowMs, country })
  const turnedOn = []
  const warnings = [...plan.warnings]
  for (const change of plan.turnOn) {
    const outcome = await lock(() => turnOnUnlessOff({ change, loadDecisions, loadRules, turnOnTitle, recordAutomatic, log }))
    if (outcome === TURNED_ON) turnedOn.push(change)
    if (outcome === FAILED) warnings.push({ seriesTitle: change.seriesTitle, titles: [change.title] })
  }
  await saveWarnings(warningsToKeepOf({ warnings, previous: await loadWarnings(), nowMs }))
  return { turnedOn, warnings }
}

export const checkSeriesTitleVariantsQuietly = (deps = {}) => {
  if (running) {
    pendingDeps = deps
    return running
  }
  running = checkSeriesTitleVariants(deps)
    .catch((err) => {
      if (!isTvheadendUnconfigured(err)) console.warn(`[rules] other titles not checked: ${err.message}`)
      return null
    })
    .finally(() => {
      running = null
      const next = pendingDeps
      pendingDeps = null
      if (next) checkSeriesTitleVariantsQuietly(next)
    })
  return running
}

export const watchSeriesTitleVariants = ({ onLoaded = onGuideLoaded } = {}) =>
  onLoaded((guide) => checkSeriesTitleVariantsQuietly({ guide }))

export const readTitleWarnings = async () => {
  try {
    const list = JSON.parse((await getSetting(TITLE_WARNINGS_KEY)) || '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export const readHealthWarnings = async ({ read = readTitleWarnings } = {}) => healthWarningsOf(await read())

export const healthWarningsOf = (warnings = []) => warnings
  .filter((warning) => warning.active !== false && !warning.hidden)
  .map(({ seriesTitle, titles }) => ({ seriesTitle, titles }))

export const warningsToKeepOf = ({ warnings = [], previous = [], nowMs = Date.now() }) => {
  const current = warnings.map((warning) => {
    const known = previous.find((old) => isSameWarning(old, warning))
    if (!known || known.active === false) return { ...warning, firstSeenAt: nowMs, lastSeenAt: nowMs, hidden: false, active: true }
    return { ...warning, firstSeenAt: known.firstSeenAt, lastSeenAt: nowMs, hidden: Boolean(known.hidden), active: true }
  })
  const dropped = previous
    .filter((old) => !warnings.some((warning) => isSameWarning(old, warning)))
    .filter((old) => nowMs - (old.lastSeenAt ?? old.firstSeenAt) < NOTICE_DAYS * DAY_MS)
    .map((old) => ({ ...old, active: false }))
  return [...current, ...dropped]
}

export const homeWarningsOf = ({ warnings = [], nowMs = Date.now() }) => warnings
  .filter((warning) => warning.active !== false && !warning.hidden && nowMs - warning.firstSeenAt < NOTICE_DAYS * DAY_MS)
  .map(({ seriesTitle, titles }) => ({ seriesTitle, titles }))

export const listHomeWarnings = async ({ nowMs = Date.now(), read = readTitleWarnings } = {}) =>
  homeWarningsOf({ warnings: await read(), nowMs })

export const hideTitleWarnings = async ({
  shown = [],
  read = readTitleWarnings,
  save = setSetting,
  recordChoice = recordOwnerTitleChoice,
  lock = withTitleLock,
} = {}) => lock(async () => {
  const warnings = await read()
  const closed = warnings.filter((warning) => warning.active !== false && shown.some((one) => isSameWarning(one, warning)))
  if (!closed.length) return
  for (const warning of closed) {
    for (const title of warning.titles) await recordChoice({ seriesTitle: warning.seriesTitle, title, enabled: false })
  }
  await save(TITLE_WARNINGS_KEY, JSON.stringify(warnings.map((warning) => (closed.includes(warning) ? { ...warning, hidden: true } : warning))))
})

export const isEncoreTitle = ({ title, candidate }) => {
  const series = String(title ?? '').trim().toLowerCase()
  const other = String(candidate ?? '').trim().toLowerCase()
  const extra = other.startsWith(`${series} `) ? other.slice(series.length + 1) : series.slice(other.length + 1)
  return extra === 'encore'
}

export const keepsTheSlot = ({ series, title, airings = [], recentRecordings = [], nowMs = Date.now() }) => {
  const recordings = recentSeriesRecordingsOf({ series, recentRecordings, nowMs })
  const key = title.toLowerCase()
  return airings
    .filter((airing) => String(airing.title ?? '').trim().toLowerCase() === key && airing.end > nowMs)
    .some((airing) => recordings.some((recording) => String(recording.channelId) === String(airing.channelId)
      && minutesApart(minuteOfDay(recording.startDate), minuteOfDay(airing.start)) < SLOT_WINDOW_MINUTES))
}

const turnOnUnlessOff = async ({ change, loadDecisions, loadRules, turnOnTitle, recordAutomatic, log }) => {
  const decisions = await loadDecisions()
  if (decisionOf({ decisions, seriesTitle: change.seriesTitle, title: change.title }) === OFF_BY_OWNER) return SKIPPED
  if (await isOnEveryRule({ change, loadRules })) return SKIPPED
  const saved = await turnOnTitle({ seriesLinkIds: change.seriesLinkIds, variant: change.title, enabled: true })
    .then(() => true, (err) => {
      log.warn(`[rules] could not turn on the other title "${change.title}" for series "${change.seriesTitle}": ${err.message}`)
      return false
    })
  if (!saved) return FAILED
  await recordAutomatic({ seriesTitle: change.seriesTitle, title: change.title })
    .catch((err) => log.warn(`[rules] could not save that "${change.title}" was turned on automatically for "${change.seriesTitle}": ${err.message}`))
  log.log(`[rules] series "${change.seriesTitle}" now also records "${change.title}": the guide lists nothing under "${change.seriesTitle}" on its channels`)
  return TURNED_ON
}

const isOnEveryRule = async ({ change, loadRules }) => {
  const rules = await loadRules({ seriesLinkIds: change.seriesLinkIds }).catch(() => [])
  const key = change.title.toLowerCase()
  return rules.length > 0 && rules.every((rule) => (rule.titleVariants || []).some((title) => title.toLowerCase() === key))
}

const isSameWarning = (a, b) => a?.seriesTitle === b?.seriesTitle
  && Array.isArray(a?.titles) && Array.isArray(b?.titles)
  && a.titles.join('|') === b.titles.join('|')

const seriesWithAirings = ({ airings, guide }) => getSeries({
  loadAirings: async () => airings,
  ...(guide ? { loadChannels: async () => guide.channels } : {}),
})

const saveTitleWarnings = (warnings) => setSetting(TITLE_WARNINGS_KEY, JSON.stringify(warnings))

const verdictOf = ({ series, recentRecordings, airings, decisions, nowMs, country }) => {
  if (!series.recording || !series.titleVariantsEditable || series.guideUpcoming > 0) return null
  const offered = (series.titleVariants || []).filter((variant) => !variant.enabled && variant.upcoming > 0)
  if (!offered.length) return null
  const isOffByOwner = (variant) => decisionOf({ decisions, seriesTitle: series.title, title: variant.title }) === OFF_BY_OWNER
  const [only] = offered
  const canTurnOn = offered.length === 1
    && isVariantTitle({ title: series.title, candidate: only.title, country })
    && !isEncoreTitle({ title: series.title, candidate: only.title })
    && !isOffByOwner(only)
    && keepsTheSlot({ series, title: only.title, airings, recentRecordings, nowMs })
  if (canTurnOn) {
    return {
      turnOn: {
        seriesTitle: series.title,
        seriesLinkIds: series.autorecs.map((autorec) => autorec.seriesLinkId),
        title: only.title,
      },
    }
  }
  const open = offered.filter((variant) => !isOffByOwner(variant))
  if (!open.length) return null
  return { warning: { seriesTitle: series.title, titles: open.map((variant) => variant.title) } }
}

const recentSeriesRecordingsOf = ({ series, recentRecordings, nowMs }) => {
  const autorecIds = new Set(series.autorecs.map((autorec) => String(autorec.id)))
  const since = nowMs - RECENT_RECORDING_DAYS * DAY_MS
  return recentRecordings.filter((entry) => entry.autorecId != null
    && autorecIds.has(String(entry.autorecId))
    && entry.endDate > since
    && entry.endDate <= nowMs)
}

const minuteOfDay = (ms) => {
  const at = new Date(ms)
  return at.getHours() * 60 + at.getMinutes()
}

const minutesApart = (a, b) => {
  const gap = Math.abs(a - b)
  return Math.min(gap, MINUTES_PER_DAY - gap)
}

let running = null
let pendingDeps = null

const TURNED_ON = 'turned-on'
const FAILED = 'failed'
const SKIPPED = 'skipped'
const DAY_MS = 24 * 60 * 60 * 1000
const MINUTES_PER_DAY = 24 * 60
