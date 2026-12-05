import { deleteSetting, getSetting, setSetting } from './db.js'
import { guideAiringsOf, onGuideLoaded, setSeriesTitleVariant } from './epg.js'
import { getSeries } from './series.js'
import { listRecordedAirings } from './tvheadend.js'
import { isTvheadendUnconfigured } from './tvheadend-unconfigured.js'
import { isVariantTitle } from './title-variants.js'
import { OFF_BY_OWNER, decisionOf, loadTitleVariantDecisions, recordAutomaticTitle } from './title-variant-decisions.js'
import { installCountry } from './title-countries.js'

export const RECENT_RECORDING_DAYS = 14
export const TITLE_WARNINGS_KEY = 'series_title_warnings'

export const titleVariantPlanOf = ({
  series = [],
  recentRecordings = [],
  decisions = new Map(),
  nowMs = Date.now(),
  country = installCountry(),
}) => {
  const turnOn = []
  const warnings = []
  for (const one of series) {
    const verdict = verdictOf({ series: one, recentRecordings, decisions, nowMs, country })
    if (verdict?.turnOn) turnOn.push(verdict.turnOn)
    if (verdict?.warning) warnings.push(verdict.warning)
  }
  return { turnOn, warnings }
}

export const checkSeriesTitleVariants = async ({
  guide = null,
  loadSeries = seriesWithGuide,
  loadRecordings = listRecordedAirings,
  loadDecisions = loadTitleVariantDecisions,
  turnOnTitle = setSeriesTitleVariant,
  recordAutomatic = recordAutomaticTitle,
  saveWarnings = saveTitleWarnings,
  log = console,
  nowMs = Date.now(),
  country = installCountry(),
} = {}) => {
  const { series, error } = await loadSeries(guide)
  if (error) return null
  const [recentRecordings, decisions] = await Promise.all([
    loadRecordings().catch(() => []),
    loadDecisions(),
  ])
  const plan = titleVariantPlanOf({ series, recentRecordings, decisions, nowMs, country })
  const turnedOn = []
  for (const change of plan.turnOn) {
    const saved = await turnOnTitle({ seriesLinkIds: change.seriesLinkIds, variant: change.title, enabled: true })
      .then(() => true, (err) => {
        log.warn(`[rules] could not turn on the other title "${change.title}" for series "${change.seriesTitle}": ${err.message}`)
        return false
      })
    if (!saved) continue
    await recordAutomatic({ seriesTitle: change.seriesTitle, title: change.title })
      .catch((err) => log.warn(`[rules] could not save that "${change.title}" was turned on automatically for "${change.seriesTitle}": ${err.message}`))
    log.log(`[rules] series "${change.seriesTitle}" now also records "${change.title}": the guide lists nothing under "${change.seriesTitle}" on its channels`)
    turnedOn.push(change)
  }
  await saveWarnings(plan.warnings)
  return { turnedOn, warnings: plan.warnings }
}

export const checkSeriesTitleVariantsQuietly = (deps = {}) => {
  if (running) return running
  running = checkSeriesTitleVariants(deps)
    .catch((err) => {
      if (!isTvheadendUnconfigured(err)) console.warn(`[rules] other titles not checked: ${err.message}`)
      return null
    })
    .finally(() => { running = null })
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

const seriesWithGuide = (guide) => getSeries(guide
  ? { loadAirings: async () => guideAiringsOf(guide), loadChannels: async () => guide.channels }
  : {})

const saveTitleWarnings = async (warnings) => {
  if (!warnings.length) return deleteSetting(TITLE_WARNINGS_KEY)
  return setSetting(TITLE_WARNINGS_KEY, JSON.stringify(warnings))
}

const verdictOf = ({ series, recentRecordings, decisions, nowMs, country }) => {
  if (!series.recording || !series.titleVariantsEditable || series.guideUpcoming > 0) return null
  const offered = (series.titleVariants || []).filter((variant) => !variant.enabled && variant.upcoming > 0)
  if (!offered.length) return null
  const isOffByOwner = (variant) => decisionOf({ decisions, seriesTitle: series.title, title: variant.title }) === OFF_BY_OWNER
  const [only] = offered
  const canTurnOn = offered.length === 1
    && isVariantTitle({ title: series.title, candidate: only.title, country })
    && !isOffByOwner(only)
    && recordedRecently({ series, recentRecordings, nowMs })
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

const recordedRecently = ({ series, recentRecordings, nowMs }) => {
  const autorecIds = new Set(series.autorecs.map((autorec) => String(autorec.id)))
  const since = nowMs - RECENT_RECORDING_DAYS * DAY_MS
  return recentRecordings.some((entry) => entry.autorecId != null
    && autorecIds.has(String(entry.autorecId))
    && entry.endDate > since
    && entry.endDate <= nowMs)
}

let running = null

const DAY_MS = 24 * 60 * 60 * 1000
