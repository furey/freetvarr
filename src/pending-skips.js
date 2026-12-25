import { db } from './db.js'
import { SIMULCAST_START_TOLERANCE_MS } from './web/simulcast.js'

export const listPendingSkips = async ({ nowMs = Date.now() } = {}) => {
  await db('pending_skips').where('end_ms', '<=', nowMs).delete()
  return (await db('pending_skips')).map(pendingSkipOfRow)
}

export const hasPendingSkips = async ({ nowMs = Date.now() } = {}) =>
  Boolean(await db('pending_skips').where('end_ms', '>', nowMs).first())

export const addPendingSkip = async (entry) => entry.programId != null
  && db('pending_skips').insert(rowOfEntry(entry)).onConflict('program_id').merge()

export const removePendingSkip = async (programId) =>
  (await db('pending_skips').where({ program_id: String(programId) }).delete()) > 0

export const removePendingSkipsFor = async ({ programId, entry = null, entries = [], nowMs = Date.now() }) => {
  const pendingSkips = await listPendingSkips({ nowMs })
  const heldByEntry = new Set(skipsHeldByEntries({ pendingSkips, entries })
    .filter((held) => entry && held.entry.uuid != null && held.entry.uuid === entry.uuid)
    .map(({ skip }) => skip))
  const ids = pendingSkips
    .filter((skip) => String(skip.programId) === String(programId)
      || heldByEntry.has(skip)
      || (entry && (isSameEvent({ skip, entry }) || isSameSlot({ skip, entry }))))
    .map((skip) => String(skip.programId))
  if (ids.length > 0) await db('pending_skips').whereIn('program_id', ids).delete()
  return ids
}

export const rekeyPendingSkip = ({ skip, entry }) => db.transaction(async (trx) => {
  await trx('pending_skips').where({ program_id: String(skip.programId) }).delete()
  await trx('pending_skips').insert(rowOfEntry({ ...entry, programId: entry.programId ?? skip.programId, ...episodeOf(skip), ...withoutBlanks(episodeOf(entry)) }))
    .onConflict('program_id').merge()
})

export const skipsAwaitingEntry = ({ pendingSkips = [], entries = [] }) => {
  const held = new Set(skipsHeldByEntries({ pendingSkips, entries }).map(({ skip }) => skip))
  return pendingSkips.filter((skip) => !held.has(skip))
}

export const skipsHeldByEntries = ({ pendingSkips = [], entries = [] }) => {
  const disabled = entries.filter((entry) => entry.enabled === false)
  const byEvent = pendingSkips
    .map((skip) => ({ skip, entry: disabled.find((e) => isSameEvent({ skip, entry: e })) }))
    .filter(({ entry }) => entry)
  const taken = new Set(byEvent.map(({ entry }) => entry))
  const heldSkips = new Set(byEvent.map(({ skip }) => skip))
  const byAiring = []
  for (const skip of pendingSkips.filter((s) => !heldSkips.has(s))) {
    const entry = nearestAiringOf({ skip, entries: disabled.filter((e) => !taken.has(e)) })
    if (!entry) continue
    taken.add(entry)
    byAiring.push({ skip, entry })
  }
  return [...byEvent, ...byAiring]
}

export const isStaleSkip = ({ skip, entry }) =>
  (entry.programId != null && String(skip.programId) !== String(entry.programId))
  || Number(skip.startDate) !== Number(entry.startDate)
  || Number(skip.endDate) !== Number(entry.endDate)

export const matchesPendingSkip = ({ skip, entry }) =>
  isSameEvent({ skip, entry }) || isSameAiring({ skip, entry })

export const splitPendingSkips = ({ upcoming = [], pendingSkips = [] }) => {
  const series = upcoming.filter((entry) => entry.source === 'series')
  const held = skipsByEntry({ entries: series, pendingSkips })
  const kept = []
  const skipped = []
  for (const entry of upcoming) {
    if (held.has(entry)) skipped.push({ ...entry, skipped: true })
    else kept.push(entry)
  }
  return { upcoming: kept, skipped }
}

export const entriesToSkip = ({ entries = [], pendingSkips = [] }) => {
  const waiting = entries.filter((entry) => entry.enabled !== false && entry.schedStatus === 'scheduled' && entry.autorecId)
  const held = skipsByEntry({ entries: waiting, pendingSkips })
  return waiting.filter((entry) => held.has(entry)).map((entry) => ({ entry, skip: held.get(entry) }))
}

const skipsByEntry = ({ entries, pendingSkips }) => {
  const held = new Map()
  for (const skip of pendingSkips) {
    const entry = entries.find((e) => isSameEvent({ skip, entry: e })) || nearestAiringOf({ skip, entries })
    if (entry) held.set(entry, skip)
  }
  return held
}

const nearestAiringOf = ({ skip, entries }) => entries
  .filter((entry) => isSameAiring({ skip, entry }))
  .sort((a, b) => startGap({ skip, entry: a }) - startGap({ skip, entry: b }))[0] || null

const isSameEvent = ({ skip, entry }) =>
  entry.programId != null
  && String(skip.channelId) === String(entry.channelId)
  && String(skip.programId) === String(entry.programId)

const isSameSlot = ({ skip, entry }) =>
  String(skip.channelId) === String(entry.channelId)
  && titleKey(skip.name) === titleKey(entry.name)
  && startGap({ skip, entry }) <= SIMULCAST_START_TOLERANCE_MS

const isSameAiring = ({ skip, entry }) =>
  String(skip.channelId) === String(entry.channelId)
  && titleKey(skip.name) === titleKey(entry.name)
  && startGap({ skip, entry }) <= (isSameEpisode({ skip, entry }) ? MOVED_EPISODE_WINDOW_MS : SIMULCAST_START_TOLERANCE_MS)

const MOVED_EPISODE_WINDOW_MS = 12 * 60 * 60 * 1000

const isSameEpisode = ({ skip, entry }) => {
  const a = episodeOf(skip)
  const b = episodeOf(entry)
  if (hasNumbers(a) && hasNumbers(b)) return a.season === b.season && a.episode === b.episode
  if (a.episodeUri && b.episodeUri) return a.episodeUri === b.episodeUri
  return Boolean(a.episodeTitle) && titleKey(a.episodeTitle) === titleKey(b.episodeTitle)
}

const hasNumbers = ({ season, episode }) => season != null && episode != null

const episodeOf = (item) => ({
  season: numberOrNull(item?.season),
  episode: numberOrNull(item?.episode ?? item?.episodeNo),
  episodeTitle: item?.episodeTitle || null,
  episodeUri: item?.episodeUri || null,
})

const withoutBlanks = (fields) => Object.fromEntries(Object.entries(fields).filter(([, value]) => value != null))

const numberOrNull = (value) => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value))

const startGap = ({ skip, entry }) => Math.abs(Number(skip.startDate) - Number(entry.startDate))

const titleKey = (title) => String(title ?? '').trim().toLowerCase()

const rowOfEntry = (entry) => ({
  program_id: String(entry.programId),
  channel_id: String(entry.channelId),
  title: String(entry.name ?? ''),
  start_ms: Number(entry.startDate),
  end_ms: Number(entry.endDate),
  created_at: Date.now(),
  season: numberOrNull(entry.season),
  episode: numberOrNull(entry.episode ?? entry.episodeNo),
  episode_title: entry.episodeTitle || null,
  episode_uri: entry.episodeUri || null,
})

const pendingSkipOfRow = (row) => ({
  programId: row.program_id,
  channelId: row.channel_id,
  name: row.title,
  startDate: Number(row.start_ms),
  endDate: Number(row.end_ms),
  season: numberOrNull(row.season),
  episode: numberOrNull(row.episode),
  episodeTitle: row.episode_title || null,
  episodeUri: row.episode_uri || null,
})
