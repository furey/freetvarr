import axios from 'axios'

import { sameOrigin } from './url-binding.js'
import { FREETVBOX_PROBLEMS, FREETVBOX_WARNINGS, freetvboxTunersText } from './web/freetvbox-text.js'

export const createFreetvboxClient = ({
  get = axios.get,
  now = Date.now,
  port = BOX_APPS_PORT,
  seenStore = createSeenStore(),
  maxHosts = MAX_HOSTS,
} = {}) => {
  const versions = createLruMap(maxHosts)
  const entries = createLruMap(maxHosts)
  const proofs = createLruMap(maxHosts)
  const proof = (conn) => ({
    fresh: () => now() - (proofs.get(hostOf(conn.url)) ?? -Infinity) < REALM_PROOF_MS,
    note: () => proofs.set(hostOf(conn.url), now()),
  })
  const refresh = (conn) => {
    const key = keyOf(conn)
    const entry = entries.get(key) || { failures: 0, box: false }
    entry.pending ||= askBox({ get, conn, port, proof: proof(conn) })
      .then((result) => remember({ entry, result, at: now(), conn, seenStore }))
      .finally(() => { entry.pending = null })
    entries.set(key, entry)
    return entry.pending
  }
  const read = async (conn, { fresh = false, wait = false, current = false } = {}) => {
    if (!conn?.url) return ABSENT
    const entry = entries.get(keyOf(conn))
    if (fresh) return refresh(conn)
    if (!entry?.result) {
      const pending = refresh(conn)
      return wait ? pending : UNKNOWN
    }
    if (entry.expiresAt > now()) return entry.result
    const pending = refresh(conn)
    if (current && wait) return pending
    pending.catch(() => {})
    return entry.result
  }
  const knownBox = async (conn) => Boolean(entries.get(keyOf(conn))?.box) || seenStore.seen(originOf(conn.url))
  const isBox = async (conn, { wait = false } = {}) => {
    if (!conn?.url) return false
    if (isBoxLogin(conn) || await seenStore.seen(originOf(conn.url))) return true
    return (await read(conn, { wait })).box
  }
  const versionOf = async ({ conn, readVersion }) => {
    const key = keyOf(conn)
    const known = versions.get(key)
    if (known?.pending || known?.expiresAt > now()) return known.pending ?? known.version
    const pending = readVersion(conn)
      .then((version) => (typeof version === 'string' && version ? version : null), () => null)
      .then((version) => {
        versions.set(key, { version, expiresAt: now() + (version ? VERSION_CACHE_MS : VERSION_RETRY_MS) })
        return version
      })
    versions.set(key, { pending })
    return pending
  }
  const stateOf = async ({ conn, readVersion }) => {
    const origin = originOf(conn.url)
    if (await seenStore.seen(origin)) return BOX_STATES.box
    if (!isBoxLogin(conn)) {
      const [version] = await Promise.all([versionOf({ conn, readVersion }), read(conn, { wait: true })])
      if (!hasBoxVersion(version) && !entries.get(keyOf(conn))?.saysBox) return version ? BOX_STATES.plain : BOX_STATES.unknown
    }
    await seenStore.remember(origin)
    return BOX_STATES.box
  }
  const isKnownBox = async ({ conn, readVersion }) => {
    if (!conn?.url) return false
    stateOf({ conn, readVersion }).catch(() => null)
    if (isBoxLogin(conn) || await seenStore.seen(originOf(conn.url))) return true
    return Boolean(entries.get(keyOf(conn))?.box)
  }
  const reviewSaved = async ({ conn, readVersion }) => {
    const origin = originOf(conn.url)
    if (!(await seenStore.seen(origin)) || isBoxLogin(conn)) return
    versions.clear()
    const [version, answer] = await Promise.all([versionOf({ conn, readVersion }), read(conn, { fresh: true })])
    if (!version || hasBoxVersion(version) || !CLEARLY_NO_BOX.has(answer.state)) return
    await seenStore.forget(origin)
    entries.clear()
  }
  const lastGoodWithin = ({ conn, ms }) => {
    const lastGood = entries.get(keyOf(conn))?.lastGood
    return lastGood && now() - lastGood.at <= ms ? lastGood.reply : null
  }
  const boxReply = async ({ conn, keepMs, current = false }) => {
    if (!conn?.url) return { reply: null, known: false }
    const known = await knownBox(conn)
    const result = await read(conn, { wait: known, current })
    if (result.state === 'ok') return { reply: result.reply, known: true }
    return { reply: lastGoodWithin({ conn, ms: keepMs }), known: known || result.box === true }
  }
  return {
    read,
    isBox,
    stateOf,
    isKnownBox,
    reviewSaved,
    peek: (conn) => (conn?.url ? entries.peek(keyOf(conn))?.result ?? null : null),
    tuners: async (conn) => {
      const { reply, known } = await boxReply({ conn, keepMs: BOX_TUNERS_KEEP_MS, current: true })
      if (reply) return reply
      if (known) throw new FreetvboxUnavailableError()
      return null
    },
    services: async (conn) => (await boxReply({ conn, keepMs: BOX_SERVICES_KEEP_MS })).reply,
    forget: () => {
      entries.clear()
      proofs.clear()
      versions.clear()
    },
  }
}

export class FreetvboxUnavailableError extends Error {
  constructor() {
    super('The Freetvbox box did not say which tuners are in use.')
    this.name = 'FreetvboxUnavailableError'
    this.code = FREETVBOX_UNAVAILABLE
  }
}

export const FREETVBOX_UNAVAILABLE = 'freetvbox-unavailable'

export const createSeenStore = ({ load = loadSeenOrigins, save = saveSeenOrigins, isSaved = isSavedOrigin } = {}) => {
  const seenThisRun = new Set()
  let loaded = null
  const current = () => {
    loaded ||= load().then(originsIn).catch((err) => {
      loaded = null
      throw err
    })
    return loaded
  }
  const set = (origins) => {
    loaded = Promise.resolve(origins)
    return save([...origins].join(' ') || null).catch(() => {})
  }
  const remember = async (origin) => {
    seenThisRun.add(origin)
    if ((await current()).has(origin) || !(await isSaved(origin).catch(() => false))) return
    await set(new Set([...await current(), origin]))
  }
  const seen = async (origin) => {
    if ((await current()).has(origin)) return true
    if (!seenThisRun.has(origin)) return false
    await remember(origin)
    return true
  }
  const forget = async (origin) => {
    seenThisRun.delete(origin)
    if (!(await current()).has(origin)) return
    await set(new Set([...await current()].filter((known) => known !== origin)))
  }
  return { seen, remember, forget }
}

const originsIn = (text) => new Set(String(text || '').split(' ').filter(Boolean))

export const boxAppsUrlOf = ({ url, port = BOX_APPS_PORT }) => `http://${hostOf(url)}:${port}${BOX_APPS_PATH}`

export const classifyBoxReply = ({ status, data, headers = {} }) => {
  if (status === 200 && data?.product === BOX_PRODUCT) return { state: 'ok', box: true, reply: data }
  if (status === 401 && headers['www-authenticate'] === BOX_REALM) return { state: 'login-refused', box: true }
  if (status === 403 && data?.error === APPS_OFF_ERROR) return { state: 'apps-off', box: true, message: data.error }
  if (status === 403 && data?.error === NOT_HOME_ERROR) return { state: 'not-home', box: true, message: data.error }
  if (status === 503 && data?.error === LOGIN_CHANGING_ERROR) return { state: 'login-changing', box: true, message: data.error }
  if (status === 503) return { state: 'unavailable', box: String(data?.error || '').startsWith(NO_TV_SERVICE_ERROR) }
  if (isUnreadable({ status, data, headers })) return { state: 'unreadable', box: false }
  return ABSENT
}

const isUnreadable = ({ status, data, headers }) => status >= 500
  || (status === 200 && (data === null || typeof data !== 'object') && !String(headers['content-type'] || '').includes('text/html'))

export const boxRetryMs = (failures) => Math.min(BOX_RETRY_MAX_MS, BOX_RETRY_FIRST_MS * 2 ** Math.max(0, failures - 1))

export const boxProblemText = (result) => FREETVBOX_PROBLEMS[result?.state] ?? FREETVBOX_WARNINGS[result?.state] ?? null

export const filledFromLastGood = ({ reply, lastGood }) => {
  if (!lastGood) return reply
  const streamsByService = new Map(lastGood.services.filter((s) => s.streams?.length).map((s) => [s.uuid, s.streams]))
  return {
    ...reply,
    languages: reply.languages?.length ? reply.languages : lastGood.languages,
    services: reply.services.map((s) => (s.streams?.length || !streamsByService.has(s.uuid) ? s : { ...s, streams: streamsByService.get(s.uuid) })),
  }
}

export const freetvboxViewOf = (result) => ({
  box: result.box === true,
  state: result.state,
  tunerCount: result.reply?.tunerCount ?? null,
  problem: boxProblemText(result),
})

export const boxTunersText = (reply) => freetvboxTunersText(reply.tunerCount)

export const boxMuxNameOf = ({ reply, mux }) => (mux ? `${mux} in ${reply.network}` : null)

export const boxServicesOf = (reply) => {
  if (!servicesByReply.has(reply)) servicesByReply.set(reply, new Map(reply.services.map((s) => [s.uuid, serviceOf({ reply, service: s })])))
  return servicesByReply.get(reply)
}

export const isBoxNetworkService = ({ reply, service }) => (service.network
  ? service.network === reply.network
  : BOX_MUX_NAME.test(service.mux || ''))

export const boxInputsOf = (reply) => reply.tuners
  .filter((tuner) => tuner.state !== 'idle' && tuner.mux)
  .map((tuner) => ({
    uuid: null,
    input: boxTunerNameOf(tuner),
    iptv: true,
    boxTuner: true,
    network: reply.network,
    ...(tuner.state === 'tv' && { tv: true }),
    stream: boxMuxNameOf({ reply, mux: tuner.mux }),
    mux: boxMuxNameOf({ reply, mux: tuner.mux }),
    subs: tuner.holders.length,
    subscriptions: tuner.holders.length,
    signal: null,
    signalUnit: null,
    snr: null,
    snrUnit: null,
    bitsPerSecond: null,
    continuityErrors: 0,
    transportErrors: 0,
    uncorrectedBlocks: 0,
  }))

export const boxSubscriptionsOf = (reply) => reply.tuners.flatMap((tuner) => tuner.holders.map((holder, index) => ({
  id: `box-${tuner.tuner}-${index}`,
  kind: holder.kind,
  title: holderTitleOf(holder),
  channel: holder.channel || '',
  channelName: holder.channel || '',
  service: `${boxTunerNameOf(tuner)}/${reply.network}/${tuner.mux}/${holder.channel || holderTitleOf(holder)}`,
  client: '',
  state: '',
  errors: 0,
  bytesInPerSecond: null,
  startedAt: 0,
})))

export const boxStreamsOf = (streams = []) => streams.map((s) => ({
  pid: s.pid,
  type: s.type,
  language: s.language || '',
  audioType: s.audioType ?? null,
  height: s.height || null,
}))

export const readFreetvbox = (conn, options) => sharedClient().read(conn, options)

export const peekFreetvbox = (conn) => sharedClient().peek(conn)

export const readBoxTuners = (conn) => sharedClient().tuners(conn)

export const readBoxServices = (conn) => sharedClient().services(conn)

export const isFreetvbox = (conn, options) => sharedClient().isBox(conn, options)

export const freetvboxStateOf = (request) => sharedClient().stateOf(request)

export const isKnownFreetvboxAt = (request) => sharedClient().isKnownBox(request)

export const reviewSavedFreetvbox = (request) => sharedClient().reviewSaved(request)

export const BOX_STATES = { box: 'box', plain: 'plain', unknown: 'unknown' }

export const useFreetvboxClient = (client) => {
  shared = client
}

export const APPS_OFF_ERROR = 'Other apps are turned off on the box'

const NO_TV_SERVICE_ERROR = 'The TV service did not answer'

const NOT_HOME_ERROR = 'Ask from the home network'

const LOGIN_CHANGING_ERROR = 'The login for other apps is changing. Try again in a minute'

const askBox = async ({ get, conn, port, proof }) => {
  const mayLogIn = isBoxLogin(conn) && isPlainHttp(conn.url)
  const ask = (withLogin) => get(boxAppsUrlOf({ url: conn.url, port }), {
    ...(withLogin && { auth: { username: conn.username, password: conn.password || '' } }),
    timeout: BOX_TIMEOUT_MS,
    maxRedirects: 0,
    maxContentLength: BOX_MAX_BYTES,
    validateStatus: () => true,
  })
  try {
    if (mayLogIn && proof.fresh()) return classifyBoxReply(await ask(true))
    const first = classifyBoxReply(await ask(false))
    if (first.state !== 'login-refused' || !mayLogIn) return first
    proof.note()
    return classifyBoxReply(await ask(true))
  } catch (err) {
    return { state: FAILURE_STATES[err.code] ?? 'unreachable', box: false }
  }
}

const remember = ({ entry, result: answer, at, conn, seenStore }) => {
  const result = answer.state === 'ok' ? { ...answer, reply: filledFromLastGood({ reply: answer.reply, lastGood: entry.lastGood?.reply }) } : answer
  entry.saysBox = answer.box === true
  entry.box = entry.box || result.box
  entry.failures = result.state === 'ok' ? 0 : entry.failures + 1
  entry.result = { ...result, box: entry.box }
  if (result.state === 'ok') entry.lastGood = { reply: result.reply, at }
  entry.expiresAt = at + (result.state === 'ok' ? BOX_CACHE_MS : boxRetryMs(entry.failures))
  if (entry.saysBox) seenStore.remember(originOf(conn.url)).catch(() => null)
  return entry.result
}

const serviceOf = ({ reply, service }) => (isBoxNetworkService({ reply, service })
  ? boxServiceOf({ reply, service })
  : otherIptvServiceOf(service))

const boxServiceOf = ({ reply, service }) => ({
  muxId: boxMuxNameOf({ reply, mux: service.mux }),
  muxName: boxMuxNameOf({ reply, mux: service.mux }),
  ...serviceFactsOf(service),
  network: reply.network,
  streamLimit: reply.tunerCount,
  boxTuner: true,
  networkId: reply.network,
})

const otherIptvServiceOf = (service) => ({
  muxId: service.mux,
  muxName: service.network ? `${service.mux} in ${service.network}` : service.mux,
  ...serviceFactsOf(service),
  network: service.network || null,
  streamLimit: 0,
})

const serviceFactsOf = (service) => ({
  enabled: service.enabled !== false,
  serviceType: service.serviceType,
  sid: service.sid ?? null,
  iptv: true,
  hd: service.hd === true,
  radio: service.radio === true,
  onid: service.onid ?? null,
  tsid: service.tsid ?? null,
  streams: boxStreamsOf(service.streams),
})

const createLruMap = (limit) => {
  const map = new Map()
  return {
    get: (key) => {
      if (!map.has(key)) return undefined
      const value = map.get(key)
      map.delete(key)
      map.set(key, value)
      return value
    },
    peek: (key) => map.get(key),
    set: (key, value) => {
      map.delete(key)
      map.set(key, value)
      if (map.size > limit) map.delete(map.keys().next().value)
    },
    clear: () => map.clear(),
    size: () => map.size,
  }
}

const loadSeenOrigins = async () => (await import('./db.js')).getSetting(SEEN_ORIGIN_KEY)

const saveSeenOrigins = async (origins) => {
  const { deleteSetting, setSetting } = await import('./db.js')
  return origins ? setSetting(SEEN_ORIGIN_KEY, origins) : deleteSetting(SEEN_ORIGIN_KEY)
}

const isSavedOrigin = async (origin) => sameOrigin(origin, await (await import('./db.js')).getSetting('tvh_url'))

const hostOf = (url) => new URL(url).host.replace(/:\d+$/, '')

const hasBoxVersion = (version) => Boolean(version?.includes(BOX_VERSION_SIGN))

const isBoxLogin = (conn) => conn.username === BOX_LOGIN_NAME

const originOf = (url) => new URL(url).origin

const isPlainHttp = (url) => new URL(url).protocol === 'http:'

const boxTunerNameOf = (tuner) => `Tuner ${tuner.tuner}`

const holderTitleOf = (holder) => HOLDER_TITLES[holder.kind] || holder.title || holder.kind

const HOLDER_TITLES = { tv: 'TV', guide: 'epggrab' }

const servicesByReply = new WeakMap()

const sharedClient = () => {
  shared ||= createFreetvboxClient()
  return shared
}

let shared = null

const keyOf = (conn) => `${conn.url}|${conn.username || ''}|${conn.password || ''}`

const ABSENT = { state: 'absent', box: false }
const UNKNOWN = { state: 'unknown', box: false }
const FAILURE_STATES = { ECONNABORTED: 'timeout', ETIMEDOUT: 'timeout', ECONNREFUSED: 'refused' }
const CLEARLY_NO_BOX = new Set(['absent', 'refused'])
const BOX_REALM = 'Basic realm="Freetvbox"'
const BOX_MUX_NAME = /^\d+\.\d{3} MHz$/
const BOX_PRODUCT = 'freetvboxd'
const BOX_LOGIN_NAME = 'apps'
const BOX_VERSION_SIGN = '-freetvbox'
const VERSION_CACHE_MS = 60_000
const VERSION_RETRY_MS = 5000
const BOX_APPS_PORT = 9990
const BOX_APPS_PATH = '/apps/tuners'
const BOX_TIMEOUT_MS = 3000
const BOX_CACHE_MS = 2000
const BOX_RETRY_FIRST_MS = 5000
const BOX_RETRY_MAX_MS = 30_000
const BOX_TUNERS_KEEP_MS = 2 * 60 * 1000
const BOX_SERVICES_KEEP_MS = 10 * 60 * 1000
const BOX_MAX_BYTES = 4 * 1024 * 1024
const REALM_PROOF_MS = 60_000
const MAX_HOSTS = 16
const SEEN_ORIGIN_KEY = 'freetvbox_origin'
