import axios from 'axios'

import { FREETVBOX_PROBLEMS, freetvboxTunersText } from './web/freetvbox-text.js'

export const createFreetvboxClient = ({ get = axios.get, now = Date.now, port = BOX_APPS_PORT } = {}) => {
  const entries = new Map()
  const refresh = (conn) => {
    const key = keyOf(conn)
    const entry = entries.get(key) || { failures: 0, box: false }
    entry.pending ||= askBox({ get, conn, port, signIn: entry.box })
      .then((result) => remember({ entry, result, at: now() }))
      .finally(() => { entry.pending = null })
    entries.set(key, entry)
    return entry.pending
  }
  const read = async (conn, { fresh = false } = {}) => {
    if (!conn?.url) return ABSENT
    const entry = entries.get(keyOf(conn))
    if (!entry?.result || fresh) return refresh(conn)
    if (entry.expiresAt > now()) return entry.result
    if (entry.result.state === 'ok') return refresh(conn)
    refresh(conn).catch(() => {})
    return entry.result
  }
  return {
    read,
    tuners: async (conn) => {
      const result = await read(conn)
      return result.state === 'ok' ? result.reply : null
    },
    services: async (conn) => {
      const result = await read(conn)
      if (result.state === 'ok') return result.reply
      const lastGood = entries.get(keyOf(conn))?.lastGood
      return lastGood && now() - lastGood.at < BOX_SERVICES_KEEP_MS ? lastGood.reply : null
    },
    isBox: async (conn) => (await read(conn)).box === true,
    forget: () => entries.clear(),
  }
}

export const boxAppsUrlOf = ({ url, port = BOX_APPS_PORT }) => {
  const target = new URL(url)
  return `http://${target.host.replace(/:\d+$/, '')}:${port}${BOX_APPS_PATH}`
}

export const classifyBoxReply = ({ status, data, headers = {} }) => {
  if (status === 200 && data?.product === BOX_PRODUCT) return { state: 'ok', box: true, reply: data }
  if (status === 401 && /freetvbox/i.test(headers['www-authenticate'] || '')) return { state: 'login-refused', box: true }
  if (status === 403 && data?.error === APPS_OFF_ERROR) return { state: 'apps-off', box: true, message: data.error }
  if (status === 403 && data?.error === NOT_HOME_ERROR) return { state: 'not-home', box: true, message: data.error }
  if (status === 503) return { state: 'unavailable', box: false }
  return ABSENT
}

export const boxRetryMs = (failures) => Math.min(BOX_RETRY_MAX_MS, BOX_RETRY_FIRST_MS * 2 ** Math.max(0, failures - 1))

export const boxProblemText = (result) => FREETVBOX_PROBLEMS[result?.state] ?? null

export const freetvboxViewOf = (result) => ({
  box: result.box === true,
  state: result.state,
  tunerCount: result.reply?.tunerCount ?? null,
  problem: boxProblemText(result),
})

export const boxTunersText = (reply) => freetvboxTunersText(reply.tunerCount)

export const boxMuxNameOf = ({ reply, mux }) => (mux ? `${mux} in ${reply.network}` : null)

export const boxServicesOf = (reply) => {
  if (!servicesByReply.has(reply)) servicesByReply.set(reply, new Map(reply.services.map((s) => [s.uuid, boxServiceOf({ reply, service: s })])))
  return servicesByReply.get(reply)
}

export const boxMuxIdentitiesOf = (reply) =>
  new Map(reply.services.map((s) => [boxMuxNameOf({ reply, mux: s.mux }), { onid: s.onid, tsid: s.tsid }]))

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

export const readBoxTuners = (conn) => sharedClient().tuners(conn)

export const readBoxServices = (conn) => sharedClient().services(conn)

export const isFreetvbox = (conn) => sharedClient().isBox(conn)

export const useFreetvboxClient = (client) => {
  shared = client
}

export const APPS_OFF_ERROR = 'Other apps are turned off on the box'

const NOT_HOME_ERROR = 'Ask from the home network'

const askBox = async ({ get, conn, port, signIn }) => {
  try {
    const ask = (auth) => get(boxAppsUrlOf({ url: conn.url, port }), {
      ...(auth && { auth: { username: conn.username || '', password: conn.password || '' } }),
      timeout: BOX_TIMEOUT_MS,
      maxRedirects: 0,
      maxContentLength: BOX_MAX_BYTES,
      validateStatus: () => true,
    })
    const first = classifyBoxReply(await ask(signIn))
    if (signIn || first.state !== 'login-refused' || !conn.username) return first
    return classifyBoxReply(await ask(true))
  } catch (err) {
    return { state: err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT' ? 'timeout' : 'absent', box: false }
  }
}

const remember = ({ entry, result, at }) => {
  entry.box = entry.box || result.box
  entry.failures = result.state === 'ok' ? 0 : entry.failures + 1
  entry.result = { ...result, box: entry.box }
  if (result.state === 'ok') entry.lastGood = { reply: result.reply, at }
  entry.expiresAt = at + (result.state === 'ok' ? BOX_CACHE_MS : boxRetryMs(entry.failures))
  return entry.result
}

const boxServiceOf = ({ reply, service }) => ({
  muxId: boxMuxNameOf({ reply, mux: service.mux }),
  muxName: boxMuxNameOf({ reply, mux: service.mux }),
  enabled: service.enabled !== false,
  serviceType: service.serviceType,
  sid: service.sid ?? null,
  iptv: true,
  network: reply.network,
  streamLimit: reply.tunerCount,
  boxTuner: true,
  networkId: reply.network,
  hd: service.hd === true,
  radio: service.radio === true,
  onid: service.onid ?? null,
  tsid: service.tsid ?? null,
  streams: boxStreamsOf(service.streams),
})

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
const BOX_PRODUCT = 'freetvboxd'
const BOX_APPS_PORT = 9990
const BOX_APPS_PATH = '/apps/tuners'
const BOX_TIMEOUT_MS = 3000
const BOX_CACHE_MS = 2000
const BOX_RETRY_FIRST_MS = 5000
const BOX_RETRY_MAX_MS = 30_000
const BOX_SERVICES_KEEP_MS = 10 * 60 * 1000
const BOX_MAX_BYTES = 4 * 1024 * 1024
