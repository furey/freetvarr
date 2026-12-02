import { reactive } from '/vendor/vue.esm-browser.prod.js'
import { castSupportOf, loadCastSdk } from '/cast-target.js'

export const cast = reactive({
  support: 'none',
  available: false,
  connected: false,
  device: '',
  paused: false,
  buffering: false,
  currentTime: 0,
  duration: 0,
  finished: false,
})

export const onCastConnection = (listener) => {
  connectionListeners.add(listener)
  return () => connectionListeners.delete(listener)
}

export const prepareCast = () => {
  if (prepared) return
  prepared = true
  cast.support = castSupportOf({
    hasChrome: Boolean(window.chrome),
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    secure: window.isSecureContext,
  })
  if (cast.support !== 'sdk') return
  whenIdle(() => loadCastSdk().then(setUpCast).catch((err) => {
    console.warn(`[cast] ${err.message}`)
    cast.support = 'none'
  }))
}

const whenIdle = (run) => (window.requestIdleCallback
  ? window.requestIdleCallback(run, { timeout: CAST_IDLE_TIMEOUT_MS })
  : setTimeout(run, CAST_IDLE_TIMEOUT_MS))

const CAST_IDLE_TIMEOUT_MS = 3_000

export const requestCast = () => framework?.CastContext.getInstance().requestSession().catch(() => {})


export const stopCasting = () => framework?.CastContext.getInstance().endCurrentSession(true)

export const castLoad = (media) => {
  const session = framework?.CastContext.getInstance().getCurrentSession()
  if (!session) return Promise.reject(new Error('No Cast device is connected.'))
  cast.finished = false
  return session.loadMedia(loadRequestOf(media))
}

export const castTogglePause = () => controller?.playOrPause()

export const castSeek = (time) => {
  if (!player || !controller) return
  player.currentTime = time
  controller.seek()
}

export const castStopMedia = () => controller?.stop()

export const castProducedEnd = () => {
  const range = framework?.CastContext.getInstance().getCurrentSession()?.getMediaSession()?.liveSeekableRange
  if (Number.isFinite(range?.end)) return range.end
  return Number.isFinite(cast.duration) && cast.duration > 0 ? cast.duration : cast.currentTime
}

let prepared = false
let framework = null
let player = null
let controller = null
const connectionListeners = new Set()

const setUpCast = (castFramework) => {
  framework = castFramework
  const context = framework.CastContext.getInstance()
  context.setOptions({
    receiverApplicationId: window.chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID,
    autoJoinPolicy: window.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED,
  })
  const syncAvailability = () => {
    cast.available = context.getCastState() !== framework.CastState.NO_DEVICES_AVAILABLE
  }
  context.addEventListener(framework.CastContextEventType.CAST_STATE_CHANGED, syncAvailability)
  syncAvailability()
  player = new framework.RemotePlayer()
  controller = new framework.RemotePlayerController(player)
  controller.addEventListener(framework.RemotePlayerEventType.ANY_CHANGE, () => syncPlayer(context))
  controller.addEventListener(framework.RemotePlayerEventType.IS_CONNECTED_CHANGED, () => syncConnection(context))
  syncConnection(context)
}

const syncConnection = (context) => {
  const connected = Boolean(player?.isConnected)
  cast.device = connected ? context.getCurrentSession()?.getCastDevice()?.friendlyName ?? '' : ''
  if (cast.connected === connected) return
  cast.connected = connected
  for (const listener of connectionListeners) listener(connected)
}

const syncPlayer = (context) => {
  cast.paused = Boolean(player.isPaused)
  cast.buffering = player.playerState === 'BUFFERING'
  cast.currentTime = Number(player.currentTime) || 0
  cast.duration = Number(player.duration) || 0
  const idleReason = context.getCurrentSession()?.getMediaSession()?.idleReason
  if (player.playerState === 'IDLE' && idleReason === 'FINISHED') cast.finished = true
}

const loadRequestOf = (media) => {
  const { chrome } = window
  const info = new chrome.cast.media.MediaInfo(media.contentId, media.contentType)
  info.contentUrl = media.contentUrl
  info.streamType = media.streamType
  info.hlsSegmentFormat = media.hlsSegmentFormat
  info.hlsVideoSegmentFormat = media.hlsVideoSegmentFormat
  info.metadata = new chrome.cast.media.GenericMediaMetadata()
  info.metadata.title = media.title
  info.metadata.subtitle = media.subtitle
  const request = new chrome.cast.media.LoadRequest(info)
  request.autoplay = true
  if (media.startTime != null) request.currentTime = media.startTime
  return request
}
