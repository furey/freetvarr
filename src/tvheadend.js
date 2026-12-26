import os from 'os'
import axios from 'axios'

import { deleteSetting, getSetting, setSetting } from './db.js'
import { authorizationFor, createChallengeCache } from './http-auth.js'
import { keepsStoppedRecording, recordedMsOf } from './web/stop-recording.js'
import { isHdChannelName } from './web/simulcast.js'
import { airingOf, isShiftedFrom, isShownUnderSameId, programmeIn } from './web/programme-match.js'
import { TVHEADEND_UNCONFIGURED_CODE } from './tvheadend-unconfigured.js'
import { cleanGuideText } from './consumer-advice.js'
import { anchorAutorecTitle, anchoredTitlesOf, autorecMatchFieldsOf, autorecMayMatch, literalTitleOf, matchingAutorecOf } from './autorec-match.js'
import { earlierAiringOfEntry } from './repeat-match.js'
import { sameOrigin } from './url-binding.js'
import { sourceImageTypeOf } from './raster-type.js'
import { FREETVBOX_DELETE_TEXT } from './web/freetvbox-text.js'
import {
  boxInputsOf,
  boxServicesOf,
  boxSubscriptionsOf,
  freetvboxViewOf,
  FREETVBOX_UNAVAILABLE,
  BOX_STATES,
  freetvboxStateOf,
  isFreetvbox,
  isKnownFreetvboxAt,
  peekFreetvbox,
  readBoxServices,
  readBoxTuners,
  readFreetvbox,
  reviewSavedFreetvbox,
} from './freetvbox.js'
import { stripTrailingSlashes } from './trailing-slashes.js'

export class TvheadendError extends Error {
  constructor(message, { stage, status, code } = {}) {
    super(message)
    this.name = 'TvheadendError'
    this.stage = stage
    this.status = status
    this.code = code
  }
}

export const testConnection = async ({ url, username, password, persist = true } = {}) => {
  const conn = await resolveConnection({ url, username, password })
  const [info, box] = await Promise.all([apiGet('serverinfo', {}, conn), readFreetvbox(conn, { fresh: true })])
  const [channels, inputs, services] = await Promise.all([
    listChannels(conn),
    listInputs(conn).catch(() => []),
    listServiceMuxes(conn).catch(() => new Map()),
  ])
  const dropsPassword = persist && url !== undefined && !conn.password && Boolean(await getSetting('tvh_password'))
  if (persist) {
    if (url !== undefined) await setSetting('tvh_url', conn.url)
    if (username !== undefined) await setSetting('tvh_username', conn.username)
    if (password) await setSetting('tvh_password', conn.password)
    if (dropsPassword) await deleteSetting('tvh_password')
  }
  return {
    ok: true,
    ...(dropsPassword ? { cleared: ['tvh_password'] } : {}),
    version: info?.sw_version || '',
    apiVersion: info?.api_version ?? null,
    channels: channels.length,
    tuners: inputs.filter(isAerialInput).length + boxTunerPoolOf(services),
    ...(box.box && { freetvbox: freetvboxViewOf(box) }),
  }
}

export const getServerVersion = async (conn) => {
  const info = await apiGet('serverinfo', {}, conn)
  return info?.sw_version || ''
}

export const detectServers = async ({ hintAddresses = [], env = process.env } = {}) => {
  const envUrl = stripTrailingSlashes((env.TVH_URL || '').trim())
  if (envUrl) {
    return { ok: true, source: 'env', candidates: [{ url: envUrl, version: '', needsAuth: false, loopback: false }] }
  }
  const urls = rankCandidates({ interfaces: os.networkInterfaces(), hintAddresses })
  const probes = await Promise.all(urls.map(probeServer))
  const candidates = dropAliasDuplicates(preferLanOverLoopback(probes.filter(Boolean)))
  if (!candidates.length) {
    return {
      ok: false,
      source: 'probe',
      candidates: [],
      reason: 'No TVHeadend answered on port 9981 at any address of this host.',
    }
  }
  return { ok: true, source: 'probe', candidates }
}

export const rankCandidates = ({ interfaces = {}, hintAddresses = [], port = DEFAULT_PORT } = {}) => {
  const hints = hintAddresses.map(normaliseAddress).filter((a) => a && !isLoopback(a))
  const hostAddresses = Object.values(interfaces)
    .flat()
    .filter((i) => i && (i.family === 'IPv4' || i.family === 4) && !i.internal)
    .map((i) => i.address)
    .filter((a) => !isDockerBridge(a) && !isLinkLocal(a))
    .sort((a, b) => Number(isPrivate(b)) - Number(isPrivate(a)))
  const ordered = [
    ...hints,
    ...hostAddresses,
    'tvheadend',
    'host.docker.internal',
    '127.0.0.1',
  ]
  return [...new Set(ordered)].map((host) => `http://${host}:${port}`)
}

export const listChannels = async (conn) => {
  const [body, epgIconsByChannel, services] = await Promise.all([
    apiGet('channel/grid', { limit: 1000, sort: 'number', dir: 'ASC' }, conn),
    listEpgIconsByChannel(conn).catch(() => new Map()),
    listServiceMuxes(conn).catch(() => new Map()),
  ])
  return (body?.entries || [])
    .filter((c) => c.enabled !== false)
    .map((c) => ({
      id: c.uuid,
      epgId: c.uuid,
      number: channelNumber(c.number),
      name: c.name || '',
      description: '',
      hd: isHdChannel({ name: c.name, serviceIds: c.services || [], services }),
      recordable: true,
      logos: channelLogoSources({ channel: c, epgIcons: epgIconsByChannel.get(c.uuid) }),
      serviceIds: c.services || [],
      offAir: isOffAir({ serviceIds: c.services || [], services }),
      radio: isRadioChannel({ serviceIds: c.services || [], services }),
      iptv: isIptvChannel({ serviceIds: c.services || [], services }),
      boxTuner: isBoxTunerChannel({ serviceIds: c.services || [], services }),
    }))
}

export const isIptvChannel = ({ serviceIds = [], services = new Map() }) =>
  services.get(serviceIds[0])?.iptv === true

export const isBoxTunerChannel = ({ serviceIds = [], services = new Map() }) =>
  services.get(serviceIds[0])?.boxTuner === true

export const isRadioChannel = ({ serviceIds = [], services = new Map() }) => {
  const flagged = boxFlaggedServices({ serviceIds, services })
  if (flagged.length) return flagged.every((service) => service.radio)
  const types = serviceIds.map((id) => services.get(id)).filter(Boolean).map((service) => service.serviceType)
  return types.length > 0 && types.every((type) => RADIO_SERVICE_TYPES.has(type))
}

const RADIO_SERVICE_TYPES = new Set([0x02, 0x07, 0x0a])

const HD_SERVICE_TYPES = new Set([0x11, 0x19, 0x1f])
const SD_SERVICE_TYPES = new Set([0x01, 0x16])

export const isHdChannel = ({ name = '', serviceIds = [], services = new Map() }) => {
  const flagged = boxFlaggedServices({ serviceIds, services }).filter((service) => service.enabled !== false)
  if (flagged.length) return flagged.some((service) => service.hd)
  const types = serviceIds
    .map((id) => services.get(id))
    .filter((service) => service && service.enabled !== false)
    .map((service) => service.serviceType)
  if (types.some((type) => HD_SERVICE_TYPES.has(type))) return true
  if (types.some((type) => SD_SERVICE_TYPES.has(type))) return false
  return isHdChannelName(name)
}

const boxFlaggedServices = ({ serviceIds, services }) => serviceIds
  .map((id) => services.get(id))
  .filter((service) => service?.boxTuner && typeof service.hd === 'boolean')

export const isOffAir = ({ serviceIds = [], services }) =>
  serviceIds.length > 0 && serviceIds.every((id) => services.get(id)?.enabled === false)

export const indexEpgIconsByChannel = (epgChannels = []) => {
  const index = new Map()
  for (const e of epgChannels) {
    if (!e.icon) continue
    for (const channelId of e.channels || []) {
      index.set(channelId, [...(index.get(channelId) || []), e.icon])
    }
  }
  return index
}

export const channelLogoSources = ({ channel, epgIcons = [] }) =>
  [...new Set([channel.icon_public_url, ...epgIcons].filter(Boolean))]

export const listEvents = async ({ startMs, endMs, conn } = {}) => {
  const events = []
  const collectPage = (page) => collectEventsInWindow({ page, events, startMs, endMs })
  const readPage = (index) => readEventPage({ index, conn })
  const firstPage = await readPage(0)
  if (collectPage(firstPage.entries)) return events
  const pageCount = eventPageCount(firstPage.totalCount)
  for (let index = 1; index < pageCount; index += EVENT_PAGE_CONCURRENCY) {
    const indexes = pageIndexesFrom({ index, pageCount })
    const pages = await Promise.all(indexes.map(readPage))
    if (pages.some((page) => collectPage(page.entries))) return events
  }
  return events
}

export const listUpcoming = async (conn) => {
  const body = await apiGet('dvr/entry/grid_upcoming', { limit: 1000 }, conn)
  return (body?.entries || []).map(normaliseEntry)
}

export const listFinished = (conn) => allGridEntries('dvr/entry/grid_finished', conn)

export const listRemovedIds = async (conn, nowMs = Date.now()) => {
  const removed = pastAiringsCache?.url === conn.url && pastAiringsCache.expiresAt > nowMs
    ? pastAiringsCache.value.filter((e) => e.removed)
    : await cachedRemovedEntries(conn, nowMs)
  return removed.filter((e) => e.fileRemoved).map((e) => e.uuid)
}

const cachedRemovedEntries = async (conn, nowMs) => {
  if (removedCache?.url === conn.url && removedCache.expiresAt > nowMs) return removedCache.value
  const generation = pastAiringsGeneration
  const value = await allGridEntries('dvr/entry/grid_removed', conn)
  if (generation === pastAiringsGeneration) removedCache = { url: conn.url, value, expiresAt: nowMs + PAST_AIRINGS_TTL_MS }
  return value
}

export const listRecordedAirings = async ({ conn, nowMs = Date.now() } = {}) =>
  (await listPastAirings(conn || (await resolveConnection()), nowMs)).filter((entry) => !entry.failed)

export const forgetPastAirings = () => {
  pastAiringsGeneration++
  pastAiringsCache = null
  removedCache = null
}

const listPastAirings = async (conn, nowMs = Date.now()) => {
  if (pastAiringsCache?.url === conn.url && pastAiringsCache.expiresAt > nowMs) return pastAiringsCache.value
  const generation = pastAiringsGeneration
  const value = await loadPastAirings(conn)
  if (generation === pastAiringsGeneration) {
    pastAiringsCache = { url: conn.url, value, expiresAt: nowMs + PAST_AIRINGS_TTL_MS }
  }
  return value
}

const loadPastAirings = async (conn) => {
  const [finished, removed, failed] = await Promise.all(
    ['grid_finished', 'grid_removed', 'grid_failed'].map((grid) => allGridEntries(`dvr/entry/${grid}`, conn)),
  )
  return [
    ...finished,
    ...removed.map((entry) => ({ ...entry, removed: true })),
    ...failed.map((entry) => ({ ...entry, failed: true })),
  ]
}

const allGridEntries = async (path, conn) => {
  const entries = []
  for (let page = 0; page < MAX_PAST_AIRING_PAGES; page++) {
    const body = await apiGet(path, { limit: PAST_AIRINGS_PAGE_SIZE, start: entries.length }, conn)
    const batch = body?.entries || []
    entries.push(...batch.map(normaliseEntry))
    if (batch.length < PAST_AIRINGS_PAGE_SIZE || !(Number(body?.total) > entries.length)) break
  }
  return entries
}

let pastAiringsCache = null
let removedCache = null
let pastAiringsGeneration = 0

export const listAutorecs = async (conn) => {
  const body = await apiGet('dvr/autorec/grid', { limit: 1000 }, conn)
  return (body?.entries || []).map((a) => ({
    id: a.uuid,
    seriesLinkId: seriesKey({ channelId: a.channel, title: autorecTitleOf(a) }),
    name: autorecTitleOf(a) || a.name || '',
    channelId: a.channel || '',
    enabled: a.enabled !== false,
    leadTime: a.start_extra ?? 0,
    lagTime: a.stop_extra ?? 0,
    episodesToKeep: a.maxcount ?? 0,
    titleVariants: anchoredTitlesOf(a.title)?.titles.slice(1) ?? [],
    titleEditable: isTitleEditable(a),
    match: autorecMatchFieldsOf(a),
  }))
}

const isTitleEditable = (autorec) =>
  autorec.comment === CREATOR_TAG && !autorec.fulltext && !autorec.mergetext && Boolean(anchoredTitlesOf(autorec.title))

export const scheduleRecording = async ({
  programId,
  channelId = null,
  shown = null,
  guideProgrammes = [],
  leadTime,
  lagTime,
  addToLibrary = true,
  skippedUuid = null,
  earlierReading = null,
  nowMs = Date.now(),
} = {}) => {
  const conn = await resolveConnection()
  const entries = await listUpcoming(conn)
  const existing = enabledFirstEntryOf({ programId, shown, entries }) ?? entries.find((listed) => listed.uuid === skippedUuid)
  const configUuid = existing ? null : await defaultDvrConfig(conn)
  const { entry, eventId, current, events } = existing
    ? { entry: existing }
    : await recordTargetOf({ programId, channelId, shown, entries, guideProgrammes, earlierReading, conn, nowMs })
  const padding = paddingFieldsOf({ leadTime, lagTime })
  if (entry?.enabled) {
    const paddingSaved = Object.keys(padding).length === 0 || await savePadding({ uuid: entry.uuid, padding, conn })
    return { ok: true, uuid: entry.uuid, programId, ...(paddingSaved ? {} : { paddingSaved: false }) }
  }
  if (entry) {
    await apiPost('idnode/save', { node: JSON.stringify({ uuid: entry.uuid, enabled: true, ...padding }) }, conn)
    await forgetCancelledEntries([entry.uuid])
    return { ok: true, uuid: entry.uuid, programId }
  }
  const body = await apiPost('dvr/entry/create_by_event', {
    event_id: eventId,
    config_uuid: configUuid,
    comment: addToLibrary ? LIBRARY_TAGS.include : LIBRARY_TAGS.exclude,
  }, conn)
  const uuid = (Array.isArray(body?.uuid) ? body.uuid[0] : body?.uuid)
    || await bookedUuidOf({ eventId, shown: current ? airingOf(current) : shown, events, conn })
  if (!uuid) {
    throw new TvheadendError('TVHeadend did not return a recording uuid.', { stage: 'record', code: 'no-uuid' })
  }
  const paddingSaved = await savePadding({
    uuid,
    padding: paddingFieldsOf({ leadTime: leadTime ?? DEFAULT_LEAD_MINUTES, lagTime: lagTime ?? DEFAULT_LAG_MINUTES }),
    conn,
  })
  return { ok: true, uuid, programId, ...(paddingSaved ? {} : { paddingSaved: false }) }
}

const bookedUuidOf = async ({ eventId, shown, events, conn }) => {
  const items = (await listUpcoming(conn).catch(() => [])).filter((entry) => entry.enabled)
  return programmeIn({ programId: eventId, shown, items, channelProgrammes: events })?.uuid
}

const recordTargetOf = async ({ channelId, shown, earlierReading, conn, ...request }) => {
  const targetIn = (reading) => recordTargetIn({ ...request, shown, reading, conn })
  if (earlierReading) {
    const target = await targetIn(earlierReading)
    if (target.entry || !earlierReading.isRead) return target
  }
  const listedChannelId = shown?.channelId ?? channelId
  return targetIn(listedChannelId == null ? UNREAD_CHANNEL : await readChannelEvents({ channelId: listedChannelId, conn }))
}

const recordTargetIn = async ({ programId, shown, entries, guideProgrammes, reading, conn, nowMs }) => {
  const { isRead, events, error } = reading
  if (!isRead) {
    if (await needsBoxWay(conn)) throw error ?? programmeMovedError()
    return { entry: enabledFirstEntryOf({ programId, entries }), eventId: programId, events }
  }
  const current = currentProgrammeOf({ programId, shown, events, guideProgrammes, nowMs })
  if (!current) throw programmeMovedError()
  const eventId = current.program_id
  const entry = enabledFirstEntryOf({ programId: eventId, entries })
    ?? enabledFirstEntryOf({ shown: airingOf(current), entries, channelProgrammes: events })
  return { entry, eventId, current, events }
}

const programmeMovedError = () => new TvheadendError(PROGRAMME_MOVED_TEXT, { stage: 'record', code: PROGRAMME_MOVED_CODE })

const currentProgrammeOf = ({ programId, shown, events, guideProgrammes, nowMs }) => {
  const sameId = events.find((event) => String(event.program_id) === String(programId))
  if (sameId && (!shown || isShownUnderSameId({ shown, item: sameId }))) return sameId
  return shown && programmeIn({
    shown,
    items: events.filter((event) => event.end > nowMs),
    channelProgrammes: [...events, ...guideProgrammes],
  })
}

const enabledFirstEntryOf = ({ programId, shown, entries, channelProgrammes }) =>
  programmeIn({ programId, shown, items: entries.filter((entry) => entry.enabled), channelProgrammes })
  ?? programmeIn({ programId, shown, items: entries.filter((entry) => !entry.enabled), channelProgrammes })

const entryOfShown = async ({ programId, shown, entries, guideProgrammes, conn }) => {
  const entry = programmeIn({ programId, shown, items: entries })
  if (entry || !shown || !entries.some((item) => isShiftedFrom({ shown, item }))) return { entry, reading: null }
  const reading = await readChannelEvents({ channelId: shown.channelId, conn })
  const channelProgrammes = [...reading.events, ...guideProgrammes]
  return { entry: reading.isRead ? programmeIn({ shown, items: entries, channelProgrammes }) : null, reading }
}

const readChannelEvents = async ({ channelId, conn }) => {
  try {
    const signal = await needsBoxWay(conn) ? undefined : AbortSignal.timeout(CHANNEL_READ_LIMIT_MS)
    const body = await apiGet('epg/events/grid', { channel: channelId, limit: EVENT_PAGE_SIZE, sort: 'start', dir: 'ASC' }, conn, { signal })
    if (!Array.isArray(body?.entries)) {
      return { ...UNREAD_CHANNEL, error: new TvheadendError('TVHeadend did not return the guide of this channel.', { stage: 'record', code: 'no-guide' }) }
    }
    return { isRead: true, events: body.entries.map(normaliseEvent) }
  } catch (err) {
    console.warn(`[record] could not read the guide of channel ${channelId}: ${err.message}`)
    return { ...UNREAD_CHANNEL, error: err }
  }
}

const UNREAD_CHANNEL = { isRead: false, events: [] }

export const boxStateOf = (conn) => freetvboxStateOf({ conn, readVersion: readServerVersion })

export const isOnFreetvbox = async (conn) => (await boxStateOf(conn || (await resolveConnection()))) === BOX_STATES.box

export const isKnownFreetvbox = async (conn) =>
  isKnownFreetvboxAt({ conn: conn || (await resolveConnection()), readVersion: readServerVersion })

export const reviewSavedConnection = async (conn) =>
  reviewSavedFreetvbox({ conn: conn || (await resolveConnection()), readVersion: readServerVersion })

const readServerVersion = async (conn) =>
  (await apiGet('serverinfo', {}, conn, { signal: AbortSignal.timeout(SERVER_VERSION_LIMIT_MS) }))?.sw_version

const needsBoxWay = async (conn) => (await boxStateOf(conn)) !== BOX_STATES.plain

const paddingFieldsOf = ({ leadTime, lagTime }) => ({
  ...(leadTime != null ? { start_extra: leadTime } : {}),
  ...(lagTime != null ? { stop_extra: lagTime } : {}),
})

const savePadding = ({ uuid, padding, conn }) => apiPost('idnode/save', { node: JSON.stringify({ uuid, ...padding }) }, conn)
  .then(() => true, (err) => {
    console.warn(`[record] could not save the padding of ${uuid}: ${err.message}`)
    return false
  })

export const cancelRecording = async ({ programId, shown = null, guideProgrammes = [], nowMs = Date.now() } = {}) => {
  const conn = await resolveConnection()
  const entries = (await listUpcoming(conn)).filter((e) => e.enabled)
  const { entry } = await entryOfShown({ programId, shown, entries, guideProgrammes, conn })
  if (!entry) {
    throw new TvheadendError('TVHeadend has no scheduled recording for this programme. Reload the TV guide and try again.', { stage: 'cancel', code: 'not-found' })
  }
  const isBoxWay = await needsBoxWay(conn)
  const action = isBoxWay && isRunning(entry) ? 'stop' : cancelAction(entry)
  if (action === 'stop') return { ok: true, programId, ...(await stopRecordingEntry({ entry, nowMs, conn, isBoxWay })) }
  if (action === 'skip') {
    await apiPost('idnode/save', { node: JSON.stringify({ uuid: entry.uuid, enabled: false }) }, conn)
    return { ok: true, uuid: entry.uuid, programId, skippedEntry: entry }
  }
  if (isBoxWay) return { ok: true, programId, ...(await cancelScheduledOnBox({ entry, shown, nowMs, conn })) }
  await apiPost('dvr/entry/cancel', { uuid: entry.uuid }, conn, { isChecked: true })
  await apiPost('dvr/entry/remove', { uuid: entry.uuid }, conn, { isChecked: true }).catch(() => null)
  return { ok: true, uuid: entry.uuid, programId }
}

export const findSkippedEntry = async ({ programId, shown = null, guideProgrammes = [] }) => {
  const conn = await resolveConnection()
  const upcoming = await listUpcoming(conn)
  const { entry, reading } = await entryOfShown({ programId, shown, entries: upcoming.filter((e) => !e.enabled), guideProgrammes, conn })
  return { entry, upcoming, reading }
}

export const skipScheduledEntry = async ({ uuid, conn } = {}) => {
  const c = conn || (await resolveConnection())
  await apiPost('idnode/save', { node: JSON.stringify({ uuid, enabled: false }) }, c)
  return { ok: true, uuid }
}

export const stopRecordingEntry = async ({ entry, nowMs = Date.now(), conn, isBoxWay = null }) => {
  const recordedMs = recordedMsOf({ recordingSince: entry.recordingSince, nowMs })
  const kept = (isBoxWay ?? await needsBoxWay(conn)) || keepsStoppedRecording(recordedMs)
  await apiPost('dvr/entry/stop', { uuid: entry.uuid }, conn)
  if (kept) return { uuid: entry.uuid, kept, recordedMs }
  if (entry.autorecId) await removeKeepingHistory({ uuid: entry.uuid, rerecords: [], conn, isChecked: true })
  else await apiPost('dvr/entry/remove', { uuid: entry.uuid }, conn, { isChecked: true }).catch(() => null)
  return { uuid: entry.uuid, kept, recordedMs }
}

const cancelScheduledOnBox = async ({ entry, shown, nowMs, conn }) => {
  const { uuid } = entry
  const refusal = await skipScheduledEntry({ uuid, conn }).then(() => null, (err) => err)
  const autorecs = await listAutorecs(conn).catch(() => null)
  const upcoming = await listUpcoming(conn).catch(() => null)
  const left = upcoming?.find((e) => e.uuid === uuid)
  if (!left) {
    if (refusal) throw refusal
    return { uuid }
  }
  if (left.enabled) {
    throw isRunning(left)
      ? new TvheadendError(STARTED_TEXT, { stage: 'cancel', code: 'started' })
      : refusal ?? new TvheadendError('TVHeadend did not cancel the recording.', { stage: 'cancel', code: 'still-on' })
  }
  if (isRunning(left)) return { uuid, kept: true, recordedMs: recordedMsOf({ recordingSince: left.recordingSince, nowMs }) }
  const titles = [left.name, entry.name, shown?.title]
  const mayBeBookedAgain = Boolean(left.autorecId) || !autorecs
    || autorecs.some((autorec) => autorecMayMatch({ autorec, titles, channelId: left.channelId }))
  const isDeleted = !mayBeBookedAgain && await apiPost('idnode/delete', { uuid }, conn, { isChecked: true }).then(() => true, (err) => {
    console.warn(`[record] ${uuid} is off, but was not deleted: ${err.message}`)
    return false
  })
  if (!isDeleted) await rememberCancelledEntry({ uuid, endMs: left.endDate, nowMs })
  return { uuid }
}

const cancelledEntries = async () => {
  try {
    const entries = JSON.parse(await getSetting(CANCELLED_ENTRIES_SETTING) || '[]')
    return Array.isArray(entries) ? entries : []
  } catch {
    return []
  }
}

const rememberCancelledEntry = async ({ uuid, endMs, nowMs }) => {
  const others = (await cancelledEntries()).filter((entry) => entry.uuid !== uuid && entry.keepUntil > nowMs)
  await setSetting(CANCELLED_ENTRIES_SETTING, JSON.stringify([...others, { uuid, keepUntil: endMs + CANCELLED_ENTRY_KEEP_MS }]))
}

const forgetCancelledEntries = async (uuids) => {
  const entries = await cancelledEntries()
  const others = entries.filter((entry) => !uuids.includes(entry.uuid))
  if (others.length < entries.length) await setSetting(CANCELLED_ENTRIES_SETTING, JSON.stringify(others))
}

const cancelledUuids = async () => new Set((await cancelledEntries()).map((entry) => entry.uuid))

const hasMatchingRule = ({ entry, autorecs }) => Boolean(entry.autorecId) || Boolean(matchingAutorecOf({
  autorecs,
  programme: { title: entry.name, episode_title: entry.episodeTitle, synopsis: entry.description, start: entry.startDate, end: entry.endDate },
  channelId: entry.channelId,
}))

const isRunning = ({ schedStatus }) => String(schedStatus || '').startsWith('recording')

export const cancelAction = ({ schedStatus, autorecId }) => {
  if (schedStatus === 'recording') return 'stop'
  if (autorecId) return 'skip'
  return 'cancel'
}

export const enableSeriesTag = async ({
  seriesLink: requestedLink,
  channelId,
  title,
  anyChannel = false,
  leadTime = DEFAULT_LEAD_MINUTES,
  lagTime = DEFAULT_LAG_MINUTES,
  episodesToKeep = 0,
  paused = false,
  variants = [],
} = {}) => {
  const conn = await resolveConnection()
  const seriesLink = anyChannel ? seriesKey({ channelId: '', title }) : requestedLink
  const existing = (await listAutorecs(conn)).find((a) => a.seriesLinkId === seriesLink)
  if (existing) return { ok: true, uuid: existing.id, seriesLinkId: seriesLink, existed: true }
  const conf = newAutorecConfOf({
    title,
    channelId: anyChannel ? '' : channelId,
    leadTime,
    lagTime,
    episodesToKeep,
    paused,
    variants,
    configName: await defaultDvrConfig(conn),
  })
  const body = await apiPost('dvr/autorec/create', { conf: JSON.stringify(conf) }, conn)
  if (!body?.uuid) {
    throw new TvheadendError('TVHeadend did not return an autorec uuid.', { stage: 'series', code: 'no-uuid' })
  }
  return { ok: true, uuid: body.uuid, seriesLinkId: seriesLink }
}

export const disableSeriesTag = async ({ seriesLinkId, stopRecordingNow = false, nowMs = Date.now() } = {}) => {
  const conn = await resolveConnection()
  const autorec = (await listAutorecs(conn)).find((a) => a.seriesLinkId === seriesLinkId || a.id === seriesLinkId)
  if (!autorec) {
    throw new TvheadendError('No series recording matches.', { stage: 'series', code: 'not-found' })
  }
  const recordingNow = stopRecordingNow
    ? (await listUpcoming(conn)).filter((e) => e.autorecId === autorec.id && e.schedStatus === 'recording')
    : []
  await apiPost('idnode/delete', { uuid: autorec.id }, conn, { isChecked: true })
  const stopped = []
  const stopFailed = []
  for (const entry of recordingNow) {
    await stopRecordingEntry({ entry: { ...entry, autorecId: null }, nowMs, conn })
      .then((result) => stopped.push(result), (err) => {
        console.warn(`[series] could not stop ${entry.uuid} after cancelling ${autorec.name}: ${err.message}`)
        stopFailed.push(entry.uuid)
      })
  }
  return { ok: true, uuid: autorec.id, seriesLinkId: autorec.seriesLinkId, title: autorec.name, stopped, stopFailed }
}

export const setSeriesTagsEnabled = async ({ seriesLinkIds = [], enabled, conn } = {}) => ({
  ok: true,
  enabled,
  uuids: await saveMatchingSeriesTags({ seriesLinkIds, fields: { enabled }, conn }),
})

export const updateSeriesTags = async ({ seriesLinkIds = [], patch = {}, conn } = {}) => ({
  ok: true,
  uuids: await saveMatchingSeriesTags({ seriesLinkIds, fields: autorecFieldsOf(patch), conn }),
})

export const setSeriesTitleVariants = async ({ seriesLinkIds = [], variants = [], conn } = {}) => {
  const connection = conn || (await resolveConnection())
  const autorecs = await listSeriesRules({ seriesLinkIds, conn: connection })
  if (!autorecs.every((autorec) => autorec.titleEditable)) {
    throw new TvheadendError('This series recording was changed in TVHeadend, so Freetvarr leaves its title as it is.', { stage: 'series', code: 'title-not-editable' })
  }
  for (const autorec of autorecs) {
    await apiPost('idnode/save', { node: JSON.stringify({ uuid: autorec.id, title: anchorAutorecTitle(autorec.name, variants) }) }, connection)
  }
  return { ok: true, uuids: autorecs.map((a) => a.id), variants }
}

export const listSeriesRules = async ({ seriesLinkIds = [], conn } = {}) => {
  const connection = conn || (await resolveConnection())
  const wanted = new Set(seriesLinkIds.map(String))
  const autorecs = (await listAutorecs(connection))
    .filter((a) => wanted.has(String(a.seriesLinkId)) || wanted.has(String(a.id)))
  if (autorecs.length === 0) {
    throw new TvheadendError('No series recording matches.', { stage: 'series', code: 'not-found' })
  }
  return autorecs
}

const saveMatchingSeriesTags = async ({ seriesLinkIds, fields, conn }) => {
  const connection = conn || (await resolveConnection())
  const autorecs = await listSeriesRules({ seriesLinkIds, conn: connection })
  for (const autorec of autorecs) {
    await apiPost('idnode/save', { node: JSON.stringify({ uuid: autorec.id, ...fields }) }, connection)
  }
  return autorecs.map((a) => a.id)
}

export const newAutorecConfOf = ({ title, channelId, leadTime, lagTime, episodesToKeep, paused = false, variants = [], configName }) => ({
  enabled: !paused,
  name: title,
  title: anchorAutorecTitle(title, variants),
  fulltext: false,
  channel: channelId,
  start: 'Any',
  start_window: 'Any',
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  pri: 2,
  record: DUPLICATE_DETECTION_EPISODE_NUMBER,
  start_extra: leadTime,
  stop_extra: lagTime,
  maxcount: episodesToKeep,
  config_name: configName,
  comment: CREATOR_TAG,
})

const autorecTitleOf = (autorec) => (autorec.title ? literalTitleOf(autorec.title) ?? autorec.title : '')

export const autorecFieldsOf = ({ episodesToKeep, leadTime, lagTime } = {}) => ({
  ...(episodesToKeep != null ? { maxcount: episodesToKeep } : {}),
  ...(leadTime != null ? { start_extra: leadTime } : {}),
  ...(lagTime != null ? { stop_extra: lagTime } : {}),
})

export const removeRecordings = async ({ recordingIds, mayRemove = async () => true } = {}) => {
  const ids = (recordingIds || []).map(String).filter(Boolean)
  if (ids.length === 0) {
    throw new TvheadendError('No recordingIds provided.', { stage: 'remove', code: 'no-ids' })
  }
  const conn = await resolveConnection()
  await assertPlainFor({ conn, stage: 'remove' })
  const [finished, upcoming] = await Promise.all([listFinished(conn), listUpcoming(conn)])
  const known = new Set(finished.map((e) => e.uuid))
  const removed = []
  const unknown = []
  const failed = []
  const held = []
  for (const id of ids) {
    if (!known.has(id)) {
      unknown.push(id)
      continue
    }
    const rerecords = upcoming.filter((e) => e.parentId === id)
    try {
      if (!(await mayRemove(id))) {
        held.push(id)
        continue
      }
      await removeKeepingHistory({ uuid: id, rerecords, conn })
      removed.push(id)
    } catch (err) {
      console.warn(`[tvheadend] could not remove ${id}: ${err.message}`)
      failed.push({ id, error: err })
    }
  }
  if (removed.length === 0 && failed.length > 0) throw failed[0].error
  if (removed.length === 0 && held.length === 0) {
    throw new TvheadendError(
      `Recording(s) not in TVHeadend's finished list: ${unknown.join(', ')}.`,
      { stage: 'remove', code: 'not-found' },
    )
  }
  return { ok: true, removed, unknown, failed: failed.map((f) => f.id), ...(held.length ? { held } : {}) }
}

export const getState = async () => {
  const conn = await resolveConnection()
  const [cancelled, upcoming, autorecs, inputs, tuners, services] = await Promise.all([
    cancelledUuids(),
    listUpcoming(conn),
    listAutorecs(conn),
    listInputs(conn).catch(() => []),
    countTuners(conn).catch(() => null),
    listServiceMuxes(conn).catch(() => new Map()),
  ])
  const keyByAutorecId = new Map(autorecs.map((a) => [a.id, a.seriesLinkId]))
  const withSeriesLink = (e) => ({
    ...e,
    seriesLinkId: e.autorecId ? keyByAutorecId.get(e.autorecId) || null : null,
  })
  const pastAirings = needsPastAirings(upcoming) || autorecs.length > 0
    ? await listPastAirings(conn).catch(() => [])
    : []
  await forgetCancelledEntries(upcoming.filter((e) => e.enabled && cancelled.has(e.uuid)).map((e) => e.uuid))
  const { recordings, repeats } = splitRepeats({ upcoming, pastAirings })
  const futureRecordings = recordings.map(withSeriesLink)
  const repeatUuids = new Set(repeats.map((e) => e.uuid))
  const skipped = upcoming.filter((e) => !e.enabled && !repeatUuids.has(e.uuid) && (!cancelled.has(e.uuid) || hasMatchingRule({ entry: e, autorecs })))
  return {
    futureRecordings,
    repeatRecordings: repeats.map(withSeriesLink),
    repeatProgramIds: repeats.map((e) => String(e.programId)),
    skippedRecordings: skipped.map((e) => ({ ...withSeriesLink(e), skipped: true })),
    skippedProgramIds: upcoming.filter((e) => !e.enabled).map((e) => String(e.programId)),
    upcomingEntries: upcoming,
    pastAirings,
    seriesTags: autorecs,
    activeRecordingIds: futureRecordings
      .filter((e) => e.schedStatus === 'recording' && e.programId != null)
      .map((e) => e.programId),
    activeInputs: inputs,
    tunerCount: withBoxTunerPool({ tunerCount: tuners, inputs, services }),
  }
}

export const withBoxTunerPool = ({ tunerCount, inputs = [], services = new Map() }) => {
  const boxTunerCount = boxTunerPoolOf(services)
  if (!boxTunerCount) return tunerCount
  const aerialTunerCount = tunerCount ?? withInputKinds({ inputs, services }).filter(isAerialInput).length
  return aerialTunerCount + boxTunerCount
}

export const splitRepeats = ({ upcoming = [], pastAirings = [] }) => {
  const recordings = []
  const repeats = []
  for (const entry of upcoming.filter((e) => e.enabled)) {
    const repeatOf = entry.schedStatus === 'scheduled' && (entry.duplicateOfStart || entry.autorecId != null)
      ? repeatOriginalOf({ entry, upcoming, pastAirings })
      : null
    if (repeatOf) repeats.push({ ...entry, repeatOf })
    else recordings.push(entry)
  }
  for (const entry of upcoming.filter((e) => !e.enabled && !e.duplicateOfStart)) {
    const repeatOf = earlierAiringOfEntry({ entry, upcoming, pastAirings })
    if (repeatOf?.status === 'recorded') repeats.push({ ...entry, repeatOf })
  }
  return { recordings, repeats }
}

export const isRepeatToSkip = (entry) =>
  entry.enabled !== false && !entry.duplicateOfStart && entry.repeatOf?.status === 'recorded'

export const isRepeatAwaitingOriginal = (entry) =>
  entry.enabled !== false && !entry.duplicateOfStart && entry.repeatOf?.status !== 'recorded'

const repeatOriginalOf = ({ entry, upcoming, pastAirings }) => entry.duplicateOfStart
  ? originalAiringOf({ entry, upcoming, pastAirings })
  : earlierAiringOfEntry({ entry, upcoming, pastAirings })

const originalAiringOf = ({ entry, upcoming, pastAirings }) => {
  if (!entry.duplicateOfStart) return null
  const isOriginal = (e) => e.uuid !== entry.uuid && e.name === entry.name && e.startDate === entry.duplicateOfStart
  const pending = upcoming.find(isOriginal)
  if (pending) return pending.enabled ? airingSummaryOf({ entry: pending, status: pendingStatusOf(pending) }) : null
  const done = pastAirings.filter(isOriginal).find((e) => !e.failed)
  return done ? airingSummaryOf({ entry: done, status: 'recorded' }) : null
}

const pendingStatusOf = (entry) => (entry.schedStatus === 'recording' ? 'recording' : 'scheduled')

const airingSummaryOf = ({ entry, status }) => ({
  status,
  startDate: entry.startDate,
  channelName: entry.channelName,
  uuid: entry.uuid,
})

const needsPastAirings = (upcoming) => upcoming.some((e) => e.duplicateOfStart
  && !upcoming.some((other) => other.uuid !== e.uuid && other.startDate === e.duplicateOfStart))

export const getTunerStatus = async (conn) => {
  const c = conn || (await resolveConnection())
  const [inputs, tunerCount, services] = await Promise.all([
    listInputs(c).catch(quietOnBox({ conn: c, fallback: [] })),
    countTuners(c).catch(() => null),
    listServiceMuxes(c).catch(() => new Map()),
  ])
  return aerialCountedStatus({ inputs, tunerCount, services })
}

export const aerialCountedStatus = ({ inputs, tunerCount, services = new Map() }) => {
  const classified = withInputKinds({ inputs, services })
  const aerialTunerCount = tunerCount ?? classified.filter(isAerialInput).length
  const boxTunerCount = boxTunerPoolOf(services)
  return { inputs: classified, tunerCount: aerialTunerCount + boxTunerCount, aerialTunerCount, boxTunerCount }
}

export const withInputKinds = ({ inputs = [], services = new Map() }) => {
  const iptvMuxNames = new Set([...services.values()].filter((s) => s.iptv).map((s) => s.muxName))
  const boxNetworkByMux = new Map([...services.values()].filter((s) => s.boxTuner).map((s) => [s.muxName, s.network]))
  return inputs.map((i) => ({
    ...i,
    iptv: i.iptv || iptvMuxNames.has(i.mux),
    ...(boxNetworkByMux.has(i.mux) && { boxTuner: true, network: boxNetworkByMux.get(i.mux) }),
  }))
}

export const isAerialInput = (input) => !input.iptv

export const isBoxTunerInput = (input) => input.boxTuner === true

export const boxTunerPoolOf = (services = new Map()) => {
  const limits = new Map([...services.values()].filter((s) => s.boxTuner).map((s) => [s.networkId ?? s.network, s.streamLimit || 0]))
  return [...limits.values()].reduce((sum, limit) => sum + limit, 0)
}

export const boxTunerNetworksOf = ({ muxes = [], networks = [] }) => {
  const networkById = new Map(networks.map((n) => [n.uuid, n]))
  const boxMuxByNetwork = new Map(muxes.filter(isBoxTunerMux).map((m) => [m.network_uuid, m]))
  return [...boxMuxByNetwork].map(([networkId, mux]) => ({
    name: networkById.get(networkId)?.networkname || mux.network || '',
    tuners: boxTunerLimitOf(networkById.get(networkId)?.max_streams),
  }))
}

export const isIptvInputName = (name) => IPTV_INPUT_NAME.test(name || '')

export const isIptvMux = (mux) => Object.hasOwn(mux || {}, 'iptv_url')

export const isBoxTunerMux = (mux) => String(mux?.iptv_url || '').startsWith(BOX_TUNER_MUX_URL)

const BOX_TUNER_MUX_URL = 'http://127.0.0.1:9990/mux/'

export const listServiceMuxes = async (conn) => {
  const c = conn || (await resolveConnection())
  const box = await readBoxServices(c)
  if (box) return boxServicesOf(box)
  return listGridServiceMuxes(c)
}

const listGridServiceMuxes = async (conn) => {
  if (serviceMuxCache && serviceMuxCache.expiresAt > Date.now()) return serviceMuxCache.value
  serviceMuxPending ||= loadServiceMuxes(conn).finally(() => { serviceMuxPending = null })
  return serviceMuxPending
}

const loadServiceMuxes = async (conn) => {
  const [body, muxKinds] = await Promise.all([
    apiGet('mpegts/service/grid', { limit: 10000 }, conn),
    listMuxKinds(conn).catch(() => null),
  ])
  const value = serviceMuxesOf({ services: body?.entries, muxKinds: muxKinds?.kinds || new Map() })
  if (muxKinds?.complete) serviceMuxCache = { value, expiresAt: Date.now() + SERVICE_MUX_TTL_MS }
  return value
}

export const listChannelTriplets = async ({ channels = [], conn } = {}) => {
  const c = conn || (await resolveConnection())
  const [services, muxes] = await Promise.all([listServiceMuxes(c), listMuxIdentities(c)])
  return new Map(channels.map((channel) => [String(channel.id), [...new Set((channel.serviceIds || [])
    .map((id) => services.get(id))
    .filter((service) => service && service.enabled !== false)
    .map((service) => dvbTripletOf(serviceIdentityOf({ service, mux: muxes.get(service.muxId) })))
    .filter(Boolean)
    .flatMap(withServiceKey))]]))
}

const serviceIdentityOf = ({ service, mux }) => ({
  onid: service.onid ?? mux?.onid,
  tsid: service.tsid ?? mux?.tsid,
  sid: service.sid,
})

export const serviceKeyOf = (triplet) => {
  const [onid, , sid] = String(triplet).split(':')
  return `${onid}::${sid}`
}

const withServiceKey = (triplet) => [triplet, serviceKeyOf(triplet)]

export const dvbTripletOf = ({ onid, tsid, sid }) => {
  if ([onid, tsid, sid].some((part) => part == null || part === '')) return null
  const parts = [onid, tsid, sid].map(Number)
  if (!parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 0xffff)) return null
  return parts.map((part) => part.toString(16).padStart(4, '0')).join(':')
}

export const serviceMuxesOf = ({ services = [], muxKinds = new Map() }) =>
  new Map(services.map((s) => [s.uuid, {
    muxId: s.multiplex_uuid,
    muxName: muxDisplayName({ multiplex: s.multiplex, network: s.network }),
    enabled: s.enabled !== false,
    serviceType: s.dvb_servicetype,
    sid: s.sid ?? null,
    ...(muxKinds.get(s.multiplex_uuid) || AERIAL_MUX),
  }]))

export const muxKindsOf = ({ muxes = [], networks = [] }) => {
  const streamLimits = new Map(networks.map((n) => [n.uuid, Number(n.max_streams) || 0]))
  return new Map(muxes.map((m) => [m.uuid, isIptvMux(m)
    ? {
      iptv: true,
      network: m.network || null,
      streamLimit: isBoxTunerMux(m)
        ? boxTunerLimitOf(streamLimits.get(m.network_uuid))
        : streamLimits.get(m.network_uuid) ?? 0,
      ...(isBoxTunerMux(m) && { boxTuner: true, networkId: m.network_uuid ?? null }),
    }
    : AERIAL_MUX]))
}

export const boxTunerLimitOf = (maxStreams) => Number(maxStreams) > 0 ? Number(maxStreams) : BOX_DEFAULT_TUNERS

const BOX_DEFAULT_TUNERS = 4

const listMuxKinds = async (conn) => {
  const [muxes, networks] = await Promise.all([
    apiGet('mpegts/mux/grid', { limit: 10000 }, conn),
    apiGet('mpegts/network/grid', { limit: 1000 }, conn).catch(() => null),
  ])
  return { kinds: muxKindsOf({ muxes: muxes?.entries, networks: networks?.entries }), complete: networks !== null }
}

const AERIAL_MUX = { iptv: false }

const listMuxIdentities = async (conn) => {
  if (await readBoxServices(conn)) return new Map()
  const body = await apiGet('mpegts/mux/grid', { limit: 10000 }, conn)
  return new Map((body?.entries || []).map((m) => [m.uuid, { onid: m.onid, tsid: m.tsid }]))
}

export const muxDisplayName = ({ multiplex, network }) =>
  network ? `${multiplex} in ${network}` : multiplex

export const getChannelServiceInfo = async ({ serviceId, conn } = {}) => {
  const c = conn || (await resolveConnection())
  const [muxes, body] = await Promise.all([
    listServiceMuxes(c),
    peekFreetvbox(c)?.box ? null : apiGet('service/streams', { uuid: serviceId }, c).catch((failed) => ({ failed })),
  ])
  const boxStreams = muxes.get(serviceId)?.streams
  if (boxStreams) return { serviceId, ...muxes.get(serviceId), streams: boxStreams }
  if (!body || body.failed) throw body?.failed ?? new TvheadendError('TVHeadend did not list the streams.', { stage: 'service/streams' })
  return {
    serviceId,
    ...(muxes.get(serviceId) || { muxId: null, muxName: null }),
    streams: normaliseServiceStreams(body?.streams),
  }
}

export const normaliseServiceStreams = (streams = []) =>
  streams
    .filter((s) => s.index != null)
    .map((s) => ({
      pid: s.pid,
      type: s.type,
      language: s.language || '',
      audioType: s.audio_type ?? null,
      height: s.height || null,
    }))

export const getDefaultLanguages = async (conn) => {
  if (languagesCache) return languagesCache
  const c = conn || (await resolveConnection())
  const box = await readBoxServices(c)
  if (box) {
    if (box.languages?.length) languagesCache = box.languages
    return box.languages || []
  }
  const body = await apiGet('config/load', {}, c)
  const param = (body?.entries?.[0]?.params || []).find((p) => p.id === 'language')
  languagesCache = Array.isArray(param?.value) ? param.value : []
  return languagesCache
}

export const openChannelStream = async ({ channelId, signal, userAgent, weight = LIVE_STREAM_WEIGHT, conn } = {}) => {
  const c = conn || (await resolveConnection())
  const url = new URL(`${c.url}/stream/channel/${encodeURIComponent(channelId)}`)
  url.searchParams.set('profile', 'pass')
  url.searchParams.set('weight', String(weight))
  const res = await sendAuthenticated({
    method: 'get',
    url: url.toString(),
    responseType: 'stream',
    signal,
    timeout: 0,
    headers: { 'User-Agent': userAgent },
  }, c).catch((err) => { throw streamRequestError(err) })
  if (res.status === 200) return res.data
  res.data?.destroy?.()
  const code = streamFailureCode(res.status)
  throw new TvheadendError(`TVHeadend refused the stream (HTTP ${res.status}).`, {
    stage: 'stream', status: res.status, code,
  })
}

export const openDvrFile = async ({ uuid, start = 0, signal, conn } = {}) => {
  const c = conn || (await resolveConnection())
  const res = await sendAuthenticated({
    method: 'get',
    url: `${c.url}/dvrfile/${encodeURIComponent(uuid)}`,
    responseType: 'stream',
    signal,
    timeout: REQUEST_TIMEOUT_MS,
    headers: { Range: `bytes=${start}-` },
  }, c)
  return { status: res.status, stream: res.data, headers: res.headers }
}

export const streamRequestError = (err) => {
  if (err?.code !== 'ECONNRESET') return err
  return new TvheadendError('TVHeadend closed the stream before sending any video.', {
    stage: 'stream', code: 'no-source',
  })
}

const streamFailureCode = (status) => {
  if (status === 401 || status === 403) return 'auth'
  if (status === 503) return 'no-tuner'
  return 'http'
}

export const getChannelIcon = async ({ sources = [], conn } = {}) => {
  if (!sources.length) return null
  const c = conn || (await resolveConnection())
  for (const source of sources) {
    const image = await fetchImage({ source, conn: c }).catch(() => null)
    if (image) return image
  }
  return null
}

export const fetchProgrammeImage = (options) => fetchProgrammeImageOrThrow(options).catch(() => null)

export const fetchProgrammeImageOrThrow = async ({ source, conn } = {}) => {
  if (!source) return null
  const c = conn || (isAbsoluteUrl(source) ? null : await resolveConnection())
  return fetchImage({
    source,
    conn: c,
    timeout: PROGRAMME_IMAGE_TIMEOUT_MS,
    maxBytes: PROGRAMME_IMAGE_MAX_BYTES,
  })
}

export const getRecordingStorage = async () => {
  const conn = await resolveConnection()
  const body = await apiGet('dvr/config/grid', {}, conn)
  const entries = body?.entries || []
  const chosen = entries.find((c) => c.name === '') || entries[0]
  return chosen?.storage || ''
}

export const seriesKey = ({ channelId, title }) =>
  `${channelId}|${(title || '').trim().toLowerCase()}`

export const resolveConnection = async ({ url, username, password } = {}) => {
  const resolvedUrl = stripTrailingSlashes((url ?? (await getSetting('tvh_url')) ?? '').trim())
  if (!resolvedUrl) {
    throw new TvheadendError('TVHeadend URL is not configured.', { stage: 'config', code: TVHEADEND_UNCONFIGURED_CODE })
  }
  const resolvedUser = (username ?? (await getSetting('tvh_username')) ?? '').trim()
  const resolvedPass = password || (await storedPasswordFor(url)) || ''
  return { url: resolvedUrl, username: resolvedUser, password: resolvedPass }
}

const storedPasswordFor = async (url) => {
  if (url === undefined) return getSetting('tvh_password')
  const storedUrl = await getSetting('tvh_url')
  return sameOrigin(url, storedUrl) ? getSetting('tvh_password') : null
}

const removeKeepingHistory = async ({ uuid, rerecords, conn, isChecked = false }) => {
  if (!isChecked) await assertPlainFor({ conn, stage: 'remove' })
  const post = (path, form) => apiPost(path, form, conn, { isChecked: true })
  for (const rerecord of rerecords) await post('idnode/delete', { uuid: rerecord.uuid })
  await post('idnode/save', { node: JSON.stringify({ uuid, retention: RETAIN_FOREVER }) })
  await post('dvr/entry/prevrec/set', { uuid })
  await post('dvr/entry/remove', { uuid })
}

const assertPlainFor = async ({ conn, stage, text = FREETVBOX_DELETE_TEXT }) => {
  const state = await boxStateOf(conn)
  if (state === BOX_STATES.box) throw new TvheadendError(text, { stage, code: FREETVBOX_KEEPS_CODE })
  if (state === BOX_STATES.unknown) throw new TvheadendError(NO_ANSWER_TEXT, { stage, code: 'no-answer' })
}

export const normaliseEvent = (e) => {
  const guideText = cleanGuideText({ episodeTitle: e.subtitle, synopsis: e.description || e.summary })
  return {
    program_id: e.eventId,
    epg_program_id: e.eventId,
    channel_id: e.channelUuid,
    title: e.title || '',
    episode_title: guideText.episodeTitle,
    synopsis: guideText.synopsis,
    advice: guideText.advice,
    start: e.start * 1000,
    end: e.stop * 1000,
    series_no: e.seasonNumber ?? null,
    episode_no: e.episodeNumber ?? null,
    series_link: seriesKey({ channelId: e.channelUuid, title: e.title }),
    episode_uri: e.episodeUri || null,
    serieslink_uri: e.serieslinkUri || null,
    genre: (e.genre || [])[0] ?? null,
    rating: e.ageRating ? String(e.ageRating) : null,
    dvr_state: e.dvrState || null,
    dvr_uuid: e.dvrUuid || null,
    image: e.image || null,
  }
}

const normaliseEntry = (e) => {
  const { season, episode } = parseEpisodeDisp(e.episode_disp)
  const guideText = cleanGuideText({ episodeTitle: e.disp_subtitle, synopsis: e.disp_description || e.disp_summary })
  return {
    uuid: e.uuid,
    programId: e.broadcast || null,
    episodeUri: e.uri || null,
    name: e.disp_title || '',
    episodeTitle: guideText.episodeTitle,
    channelId: e.channel || '',
    channelName: e.channelname || null,
    startDate: e.start * 1000,
    endDate: e.stop * 1000,
    paddedStartDate: (e.start_real ?? e.start) * 1000,
    paddedEndDate: (e.stop_real ?? e.stop) * 1000,
    schedStatus: e.sched_status || '',
    statusText: e.status || '',
    autorecId: e.autorec || null,
    duplicateOfStart: e.duplicate > 0 ? e.duplicate * 1000 : null,
    recordingSince: recordingSinceOf(e),
    enabled: e.enabled !== false,
    parentId: e.parent || null,
    filename: e.filename || null,
    filesize: e.filesize ?? null,
    fileRemoved: Boolean(e.fileremoved),
    image: e.image || null,
    description: guideText.synopsis || null,
    advice: guideText.advice,
    genres: Array.isArray(e.genre) ? e.genre : [],
    year: e.copyright_year > 0 ? e.copyright_year : null,
    rating: e.age_rating ? String(e.age_rating) : null,
    ratingLabel: e.rating_label || null,
    libraryChoice: Object.keys(LIBRARY_TAGS).find((choice) => LIBRARY_TAGS[choice] === e.comment) || null,
    errors: e.errors ?? 0,
    dataErrors: e.data_errors ?? 0,
    season,
    episode,
    pendingDelete: false,
  }
}

const recordingSinceOf = (e) => {
  const started = Math.max(e.start_real ?? e.start ?? 0, e.create ?? 0)
  return started > 0 ? started * 1000 : null
}

const parseEpisodeDisp = (disp) => {
  const m = /Season\s+(\d+)\.?\s*(?:Episode\s+(\d+))?/i.exec(disp || '')
  const em = /Episode\s+(\d+)/i.exec(disp || '')
  return {
    season: m ? Number(m[1]) : null,
    episode: em ? Number(em[1]) : null,
  }
}

export const listInputs = async (conn) => {
  const c = conn || (await resolveConnection())
  const box = await readBoxTuners(c)
  if (box) return boxInputsOf(box)
  const body = await apiGet('status/inputs', {}, c)
  return (body?.entries || []).map(normaliseInput)
}

export const normaliseInput = (i) => ({
  uuid: i.uuid || null,
  input: i.input || '',
  iptv: isIptvInputName(i.input),
  stream: i.stream || '',
  mux: i.stream || null,
  subs: i.subs ?? 0,
  subscriptions: i.subs ?? 0,
  ...scaledReading({ value: i.signal, scale: i.signal_scale, key: 'signal', unit: 'dBm' }),
  ...scaledReading({ value: i.snr, scale: i.snr_scale, key: 'snr', unit: 'dB' }),
  bitsPerSecond: i.bps ?? null,
  continuityErrors: i.cc ?? 0,
  transportErrors: i.te ?? 0,
  uncorrectedBlocks: i.unc ?? 0,
})

const scaledReading = ({ value, scale, key, unit }) => {
  if (scale === SCALE_RELATIVE) {
    return { [key]: Math.round((value / RELATIVE_FULL_SCALE) * 100), [`${key}Unit`]: '%' }
  }
  if (scale === SCALE_DECIBEL) return { [key]: value / 1000, [`${key}Unit`]: unit }
  return { [key]: null, [`${key}Unit`]: null }
}

export const listSubscriptions = async (conn) => {
  const c = conn || (await resolveConnection())
  const box = await readBoxTuners(c)
  if (box) return boxSubscriptionsOf(box)
  const body = await apiGet('status/subscriptions', {}, c)
  return (body?.entries || []).map((s) => ({
    id: s.id,
    title: s.title || '',
    channel: s.channel || '',
    channelName: s.channel || '',
    service: s.service || '',
    client: s.client || '',
    state: s.state || '',
    errors: s.errors ?? 0,
    bytesInPerSecond: s.in ?? null,
    startedAt: (s.start ?? 0) * 1000,
  }))
}

export const listActiveRecordings = async (conn) => {
  const body = await apiGet('dvr/entry/grid_upcoming', { limit: 1000 }, conn)
  return (body?.entries || [])
    .filter((e) => String(e.sched_status || '').startsWith('recording'))
    .map(normaliseRecording)
}

export const listRecentlyEnded = async (conn) => {
  const params = { limit: RECENTLY_ENDED_LIMIT, sort: 'stop_real', dir: 'DESC' }
  const [finished, failed] = await Promise.all([
    apiGet('dvr/entry/grid_finished', params, conn),
    apiGet('dvr/entry/grid_failed', params, conn),
  ])
  const cancelled = await cancelledUuids()
  const failedEntries = (failed?.entries || []).filter((entry) => entry.enabled !== false || !cancelled.has(entry.uuid))
  return [...(finished?.entries || []), ...failedEntries].map(normaliseRecording)
}

export const loadRecording = async ({ uuid, conn }) => {
  const body = await apiGet('idnode/load', { uuid, grid: 1 }, conn)
  const raw = body?.entries?.[0]
  return raw?.uuid ? normaliseRecording(raw) : null
}

export const normaliseRecording = (e) => ({
  ...normaliseEntry(e),
  startPadded: (e.start_real ?? e.start) * 1000,
  stopPadded: (e.stop_real ?? e.stop) * 1000,
  errorCode: e.errorcode ?? 0,
})

const countTuners = async (conn) => {
  if (await isFreetvbox(conn)) return 0
  if (tunerCountCache && tunerCountCache.expiresAt > Date.now()) return tunerCountCache.value
  const value = await walkTuners(conn)
  tunerCountCache = { value, expiresAt: Date.now() + TUNER_COUNT_TTL_MS }
  return value
}

export const walkTuners = async (conn) => {
  const roots = await apiGet('hardware/tree', { uuid: 'root' }, conn)
  const count = await countLeafNodes(Array.isArray(roots) ? roots : [], conn)
  return count > 0 ? count : null
}

const countLeafNodes = async (nodes, conn) => {
  let count = 0
  for (const node of nodes) {
    if (node.leaf) {
      count += 1
      continue
    }
    const children = await apiGet('hardware/tree', { uuid: node.uuid }, conn)
    count += await countLeafNodes(Array.isArray(children) ? children : [], conn)
  }
  return count
}

let dvrConfigCache = null
let tunerCountCache = null
let serviceMuxCache = null
let serviceMuxPending = null
let languagesCache = null

const defaultDvrConfig = async (conn) => {
  if (dvrConfigCache) return dvrConfigCache
  const body = await apiGet('dvr/config/grid', {}, conn).catch(quietOnBox({ conn, fallback: null }))
  if (!body) return ''
  const entries = body?.entries || []
  const chosen = entries.find((c) => c.name === '') || entries[0]
  dvrConfigCache = chosen?.uuid || ''
  return dvrConfigCache
}

const listEpgIconsByChannel = async (conn) => {
  const body = await apiGet('epggrab/channel/grid', { limit: 10000 }, conn)
  return indexEpgIconsByChannel(body?.entries || [])
}

const fetchImage = async ({ source, conn, timeout = REQUEST_TIMEOUT_MS, maxBytes }) => {
  const limits = { timeout, ...(maxBytes ? { maxContentLength: maxBytes } : {}) }
  const res = isAbsoluteUrl(source)
    ? await fetchGuideImage({ source, limits })
    : await sendAuthenticated({
      method: 'get',
      url: `${conn.url}/${source.replace(/^\//, '')}`,
      responseType: 'arraybuffer',
      ...limits,
    }, conn).catch(noImageOnRedirect)
  if (res && isTransientStatus(res.status)) throw Object.assign(new Error(`image HTTP ${res.status}`), { code: IMAGE_UNAVAILABLE })
  if (!res || res.status >= 400) return null
  const body = Buffer.from(res.data)
  const contentType = sourceImageTypeOf(body)
  return contentType ? { body, contentType } : null
}

const isAbsoluteUrl = (source) => /^https?:\/\//i.test(source)

const isTransientStatus = (status) => status === 429 || status >= 500

const fetchGuideImage = ({ source, limits }) => {
  const origin = new URL(source)
  return axios.get(source, {
    responseType: 'arraybuffer',
    validateStatus: () => true,
    ...limits,
    maxRedirects: IMAGE_MAX_REDIRECTS,
    beforeRedirect: (options) => {
      if (options.hostname !== origin.hostname || (origin.protocol === 'https:' && options.protocol !== 'https:')) {
        throw Object.assign(new Error(`image redirect to ${options.protocol}//${options.hostname} refused`), { code: IMAGE_REDIRECT_REFUSED })
      }
    },
  }).catch(noImageOnRedirect)
}

const noImageOnRedirect = (err) => {
  if (isRefusedRedirect(err)) return null
  throw err
}

const isRefusedRedirect = (err) => err?.code === 'ERR_FR_TOO_MANY_REDIRECTS'
  || err?.code === REDIRECTED_CODE
  || [err, err?.cause, err?.cause?.cause].some((cause) => cause?.code === IMAGE_REDIRECT_REFUSED)

const channelNumber = (raw) => {
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : null
}

export const quietOnBox = ({ conn, fallback }) => async (err) => {
  if (err?.code === FREETVBOX_UNAVAILABLE) throw err
  if (conn && (await isFreetvbox(conn))) return fallback
  throw err
}

export const tvhRead = (path, params = {}, conn) => apiGet(path, params, conn)

export const tvhWrite = (path, form = {}, conn) => apiPost(path, form, conn)

export const verifyLogin = async ({ url, username, password }) => {
  const prompt = await axios.get(`${url}/login`, {
    timeout: REQUEST_TIMEOUT_MS,
    maxRedirects: 0,
    validateStatus: () => true,
  })
  const challenge = prompt.headers['www-authenticate']
  if (!challenge) return { ok: false, status: prompt.status }
  const target = apiUrl({ base: url, path: 'serverinfo' })
  const authorization = authorizationFor({
    challenge,
    method: 'get',
    uri: requestUri(target),
    username,
    password,
  })
  const res = await axios.get(target, {
    headers: { Authorization: authorization },
    timeout: REQUEST_TIMEOUT_MS,
    maxRedirects: 0,
    validateStatus: () => true,
  })
  return { ok: res.status === 200, status: res.status }
}

const readEventPage = async ({ index, conn }) => {
  const body = await apiGet('epg/events/grid', {
    start: index * EVENT_PAGE_SIZE,
    limit: EVENT_PAGE_SIZE,
    sort: 'start',
    dir: 'ASC',
  }, conn)
  return { entries: body?.entries || [], totalCount: body?.totalCount }
}

const collectEventsInWindow = ({ page, events, startMs, endMs }) => {
  for (const e of page) {
    if (e.stop * 1000 <= startMs) continue
    if (e.start * 1000 >= endMs) return true
    events.push(normaliseEvent(e))
  }
  return page.length < EVENT_PAGE_SIZE
}

const eventPageCount = (totalCount) => Number.isFinite(totalCount)
  ? Math.ceil(totalCount / EVENT_PAGE_SIZE)
  : Infinity

const pageIndexesFrom = ({ index, pageCount }) => Array.from(
  { length: Math.min(EVENT_PAGE_CONCURRENCY, pageCount - index) },
  (_, offset) => index + offset,
)

const apiGet = async (path, params, conn, { signal } = {}) => {
  const c = conn || (await resolveConnection())
  return request({ method: 'get', path, params, signal, conn: c })
}

const apiPost = async (path, form, conn, { isChecked = false } = {}) => {
  const c = conn || (await resolveConnection())
  if (!isChecked && BOX_GUARDED_PATHS.includes(path)) await assertPlainFor({ conn: c, stage: path, text: BOX_WRITE_REFUSED_TEXT })
  forgetPastAirings()
  try {
    return await request({ method: 'post', path, form, conn: c })
  } finally {
    forgetPastAirings()
  }
}

const request = async ({ method, path, params, form, signal, conn }) => {
  let res
  try {
    res = await sendAuthenticated({
      method,
      signal,
      url: apiUrl({ base: conn.url, path, params }),
      data: form ? new URLSearchParams(form).toString() : undefined,
      headers: form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {},
    }, conn)
  } catch (err) {
    if (err instanceof TvheadendError) throw err
    throw new TvheadendError(
      `TVHeadend request failed: ${err.code || err.message}`,
      { stage: path, code: err.code },
    )
  }
  if (res.status === 401 || res.status === 403) {
    throw new TvheadendError(
      conn.password
        ? `TVHeadend rejected the credentials (HTTP ${res.status}).`
        : `TVHeadend asked for a login (HTTP ${res.status}). Enter the TVHeadend password.`,
      { stage: path, status: res.status, code: 'auth' },
    )
  }
  if (res.status >= 400) {
    throw new TvheadendError(`TVHeadend HTTP ${res.status} on ${path}.`, { stage: path, status: res.status })
  }
  return res.data
}

const sendAuthenticated = async (config, conn) => {
  const send = async (headers) => {
    let refusal = null
    return axios({
      ...config,
      headers: { ...config.headers, ...headers },
      timeout: config.timeout ?? REQUEST_TIMEOUT_MS,
      maxRedirects: MAX_SAME_HOST_REDIRECTS,
      beforeRedirect: (options, { headers: { location } }) => {
        if (keepsRequest({ options, config })) return
        refusal = redirectError({ location, requested: config.url, base: conn.url })
        throw refusal
      },
      validateStatus: () => true,
    }).catch((err) => {
      throw refusal ?? (isFailedRedirect(err) ? redirectError({ requested: config.url, base: conn.url }) : err)
    })
  }
  const key = `${conn.url}|${conn.username}`
  const sign = (cached) => cached && authorizationFor({
    challenge: cached.challenge,
    nonceCount: cached.nonceCount,
    method: config.method,
    uri: requestUri(config.url),
    username: conn.username,
    password: conn.password,
  })
  const reused = conn.username ? sign(challenges.next(key)) : null
  const first = await send(reused ? { Authorization: reused } : {})
  if (first.status !== 401 || !conn.username) return first
  challenges.remember(key, first.headers['www-authenticate'])
  const authorization = sign(challenges.next(key))
  if (!authorization) return first
  first.data?.destroy?.()
  const second = await send({ Authorization: authorization })
  if (second.status === 401) challenges.forget(key)
  return second
}

const keepsRequest = ({ options, config }) => options.hostname === new URL(config.url).hostname.replace(/^\[|\]$/g, '')
  && options.method.toLowerCase() === config.method

const isFailedRedirect = (err) => String(err?.code || '').startsWith('ERR_FR_')

const redirectError = ({ location, requested, base }) => new TvheadendError(
  redirectTextOf(redirectedBaseOf({ location, requested, base })),
  { stage: 'redirect', code: REDIRECTED_CODE },
)

const redirectTextOf = (address) => (address
  ? `The TVHeadend URL redirects to ${address}. Save ${address} as the TVHeadend URL.`
  : 'The TVHeadend URL redirects to another page. Save the address where TVHeadend itself answers, like http://192.168.1.10:9981.')

const redirectedBaseOf = ({ location, requested, base }) => {
  if (!location || !URL.canParse(location, requested)) return null
  const target = new URL(location, requested)
  const suffix = new URL(requested).pathname.slice(new URL(base).pathname.replace(/\/$/, '').length)
  if (!/^https?:$/.test(target.protocol) || !target.pathname.endsWith(suffix)) return null
  const address = `${target.origin}${target.pathname.slice(0, -suffix.length)}`
  return address === stripTrailingSlashes(base) ? null : address
}

const REDIRECTED_CODE = 'redirected'

const MAX_SAME_HOST_REDIRECTS = 5

const challenges = createChallengeCache()

const apiUrl = ({ base, path, params = {} }) => {
  const url = new URL(`${base}/api/${path}`)
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, String(value))
  }
  return url.toString()
}

const requestUri = (url) => {
  const { pathname, search } = new URL(url)
  return `${pathname}${search}`
}

export const PROGRAMME_MOVED_CODE = 'programme-moved'
export const PROGRAMME_MOVED_TEXT = 'This programme has changed in the TV guide. Reload the TV guide and try again.'
const CREATOR_TAG = 'freetvarr'
const LIBRARY_TAGS = { include: 'freetvarr: add to library', exclude: 'freetvarr: not for the library' }
export const FREETVBOX_KEEPS_CODE = 'freetvbox-keeps'
const BOX_GUARDED_PATHS = ['dvr/entry/cancel', 'dvr/entry/remove', 'dvr/entry/prevrec/set', 'idnode/delete']
const CANCELLED_ENTRIES_SETTING = 'freetvbox_cancelled_entries'
const CANCELLED_ENTRY_KEEP_MS = 7 * 24 * 60 * 60 * 1000
const SERVER_VERSION_LIMIT_MS = 3000
const NO_ANSWER_TEXT = 'TVHeadend did not answer, so nothing was deleted. Try again.'
const BOX_WRITE_REFUSED_TEXT = 'Freetvarr does not send this change to a Freetvbox.'
const STARTED_TEXT = 'This recording has started, so it was not cancelled. Press Stop recording to end it.'
const CHANNEL_READ_LIMIT_MS = 3000
const EVENT_PAGE_SIZE = 2000
const EVENT_PAGE_CONCURRENCY = 4
const DEFAULT_PORT = 9981
const PROBE_TIMEOUT_MS = 1500

const probeServer = async (url) => {
  let res
  try {
    res = await axios.get(`${url}/api/serverinfo`, { timeout: PROBE_TIMEOUT_MS, maxRedirects: 0, validateStatus: () => true })
  } catch {
    return null
  }
  const loopback = isLoopback(new URL(url).hostname)
  if (res.status === 200 && res.data && typeof res.data === 'object' && 'sw_version' in res.data) {
    return { url, version: res.data.sw_version || '', needsAuth: false, loopback, fingerprint: JSON.stringify(res.data) }
  }
  const realm = String(res.headers['www-authenticate'] || '')
  if (res.status === 401 && /tvheadend/i.test(realm)) return { url, version: '', needsAuth: true, loopback }
  return null
}

const preferLanOverLoopback = (found) => {
  const lan = found.filter((c) => !c.loopback)
  return lan.length ? lan : found
}

const HOST_ALIASES = ['host.docker.internal', 'tvheadend', 'localhost']
const isHostAlias = (url) => HOST_ALIASES.includes(new URL(url).hostname)

export const dropAliasDuplicates = (found) => {
  const numericFingerprints = new Set(
    found.filter((c) => c.fingerprint && !isHostAlias(c.url)).map((c) => c.fingerprint),
  )
  const seenFingerprints = new Set()
  return found
    .filter((c) => !(c.fingerprint && isHostAlias(c.url) && numericFingerprints.has(c.fingerprint)))
    .filter((c) => {
      if (!c.fingerprint) return true
      if (seenFingerprints.has(c.fingerprint)) return false
      seenFingerprints.add(c.fingerprint)
      return true
    })
    .map(({ fingerprint, ...candidate }) => candidate)
}

const normaliseAddress = (address) => String(address || '').replace(/^::ffff:/, '').replace(/^\[(.*)\]$/, '$1').trim()
const isLoopback = (a) => a === '127.0.0.1' || a === '::1' || a === 'localhost'
const isLinkLocal = (a) => a.startsWith('169.254.')
const isDockerBridge = (a) => /^172\.(1[7-9]|2\d|3[01])\./.test(a)
const isPrivate = (a) =>
  a.startsWith('10.') || a.startsWith('192.168.') || /^172\.(1[6-9]|2\d|3[01])\./.test(a)

const REQUEST_TIMEOUT_MS = 15000
const SCALE_RELATIVE = 1
const SCALE_DECIBEL = 2
const RELATIVE_FULL_SCALE = 65535
const RECENTLY_ENDED_LIMIT = 5
const PAST_AIRINGS_TTL_MS = 10 * 60 * 1000
const PAST_AIRINGS_PAGE_SIZE = 5000
const MAX_PAST_AIRING_PAGES = 10
const PROGRAMME_IMAGE_TIMEOUT_MS = 5000
const PROGRAMME_IMAGE_MAX_BYTES = 4 * 1024 * 1024
const TUNER_COUNT_TTL_MS = 10 * 60 * 1000
const SERVICE_MUX_TTL_MS = 10 * 60 * 1000
const IPTV_INPUT_NAME = /^IPTV #\d+$/
const LIVE_STREAM_WEIGHT = 50
const DUPLICATE_DETECTION_EPISODE_NUMBER = 1
const RETAIN_FOREVER = 2147483647
const IMAGE_MAX_REDIRECTS = 3
const IMAGE_REDIRECT_REFUSED = 'image-redirect-refused'
const IMAGE_UNAVAILABLE = 'image-unavailable'
const DEFAULT_LEAD_MINUTES = 2
const DEFAULT_LAG_MINUTES = 10
