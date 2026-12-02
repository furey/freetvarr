import { formatHours } from './web/time-format.js'

const GB = 1e9
const HOUR_MS = 3600 * 1000
const DAY_MS = 24 * HOUR_MS

export const WEEK_MS = 7 * DAY_MS
export const SAMPLE_WINDOW_MS = 30 * DAY_MS
export const HD_BYTES_PER_HOUR = 3 * GB
export const SD_BYTES_PER_HOUR = 3.5 * GB
export const MIN_PLAUSIBLE_BYTES_PER_HOUR = 0.5 * GB
export const MAX_PLAUSIBLE_BYTES_PER_HOUR = 15 * GB
export const MIN_CHANNEL_SAMPLES = 2
export const MIN_LIBRARY_SAMPLES = 3
export const AD_CUT_ORIGINAL_SHARE = 0.8

export const estimateRates = (samples = []) => {
  const plausible = samples
    .map((sample) => ({ key: channelKey(sample), rate: rateOf(sample) }))
    .filter(({ rate }) => rate >= MIN_PLAUSIBLE_BYTES_PER_HOUR && rate <= MAX_PLAUSIBLE_BYTES_PER_HOUR)
  const byChannel = new Map()
  for (const [key, rates] of groupRates(plausible)) {
    if (rates.length >= MIN_CHANNEL_SAMPLES) byChannel.set(key, median(rates))
  }
  const library = plausible.length >= MIN_LIBRARY_SAMPLES ? median(plausible.map((p) => p.rate)) : null
  return { byChannel, library }
}

export const rateFor = ({ rates, channelId, channelName }) =>
  rates.byChannel.get(channelKey({ channelId, channelName }))
  ?? rates.library
  ?? defaultRateFor(channelName)

export const typicalRate = (rates) => rates.library ?? HD_BYTES_PER_HOUR

export const defaultRateFor = (channelName) => (/\bHD\b|HD$/i.test(String(channelName || ''))
  ? HD_BYTES_PER_HOUR
  : SD_BYTES_PER_HOUR)

export const roundHoursDown = (hours) => {
  if (!(hours > 0)) return 0
  const step = hours < 10 ? 1 : hours < 100 ? 5 : hours < 1000 ? 10 : 100
  return Math.floor(hours / step) * step
}

export const roomLine = ({ freeBytes, bytesPerHour }) => {
  const hours = roundHoursDown(freeBytes / bytesPerHour)
  return hours < 1
    ? 'Room for less than an hour of\u00a0recording.'
    : `Room for about ${formatHours(hours)} of\u00a0recording.`
}

export const weekNeed = ({ upcoming = [], rates, now, layout = {}, removesAfterImport = () => false, cutsAds = () => false }) => {
  const sized = upcoming
    .filter((entry) => isPlannedWithin({ entry, now }))
    .map((entry) => ({ hours: remainingHours({ entry, now }), entry }))
    .map(({ hours, entry }) => ({ hours, bytes: hours * rateFor({ rates, ...entry }), removed: removesAfterImport(entry), cut: cutsAds(entry) }))
  const kept = sized.filter((s) => !s.removed)
  const removed = sized.filter((s) => s.removed)
  const peak = Math.max(0, ...removed.map((s) => s.bytes))
  const copiesKept = copiesOnRecordingsDisk({ layout, removed: false })
  const copiesRemoved = copiesOnRecordingsDisk({ layout, removed: true })
  const bytes = sum(kept.map((s) => s.bytes)) * copiesKept
    + sum(removed.map((s) => s.bytes)) * copiesRemoved
    + (sharesNoData(layout) ? 0 : peak)
    + (layout.sameDisk ? sum(sized.filter((s) => s.cut).map((s) => s.bytes)) * AD_CUT_ORIGINAL_SHARE : 0)
  return { bytes, hours: sum(sized.map((s) => s.hours)), count: sized.length }
}

export const copiesOnRecordingsDisk = ({ layout = {}, removed }) => {
  if (!layout.sameDisk) return removed ? 0 : 1
  if (sharesNoData(layout)) return 1
  return removed ? 1 : 2
}

const sharesNoData = ({ sameDisk, hardlinks, remux }) => Boolean(sameDisk && hardlinks && !remux)

const isPlannedWithin = ({ entry, now }) => entry.enabled !== false
  && !entry.duplicateOfStart
  && entry.paddedEndDate > now
  && entry.paddedStartDate < now + WEEK_MS

const remainingHours = ({ entry, now }) =>
  Math.max(0, entry.paddedEndDate - Math.max(entry.paddedStartDate, now)) / HOUR_MS

const rateOf = ({ size, durationS }) => (size > 0 && durationS > 0 ? (size * 3600) / durationS : 0)

const channelKey = ({ channelId, channelName }) => channelId || String(channelName || '').toLowerCase()

const groupRates = (items) => items.reduce((groups, { key, rate }) =>
  groups.set(key, [...(groups.get(key) || []), rate]), new Map())

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

const sum = (values) => values.reduce((total, value) => total + value, 0)
