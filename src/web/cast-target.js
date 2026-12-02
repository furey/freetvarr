export const CAST_SDK_URL = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1'
export const HLS_CONTENT_TYPE = 'application/x-mpegurl'

export const castSupportOf = ({ hasChrome, userAgent = '', maxTouchPoints = 0, secure }) => {
  if (!hasChrome || isAppleMobile({ userAgent, maxTouchPoints })) return 'none'
  return secure ? 'sdk' : 'insecure'
}

export const castUrlOf = ({ origin, playlist }) => new URL(playlist, origin).href

export const castMediaOf = ({ url, live, title = '', subtitle = '', startTime = 0 }) => ({
  contentId: url,
  contentUrl: url,
  contentType: HLS_CONTENT_TYPE,
  streamType: live ? 'LIVE' : 'BUFFERED',
  hlsSegmentFormat: 'ts',
  hlsVideoSegmentFormat: 'mpeg2_ts',
  title,
  subtitle,
  startTime: live ? null : Math.max(0, Number(startTime) || 0),
})

export const castReachHintOf = (hostname) => {
  const host = String(hostname ?? '').toLowerCase().replace(/\.$/, '')
  if (isLoopbackHost(host)) return `${UNREACHABLE_TEXT} Open Freetvarr at its network address.`
  if (host.endsWith(`.${TAILSCALE_SUFFIX}`)) return `${UNREACHABLE_TEXT} Add the TV to Tailscale, or use an https address on your home network.`
  return ''
}

export const castSeekPlanOf = ({ target, offset, producedEnd }) => {
  const time = target - offset
  if (time >= 0 && Number.isFinite(producedEnd) && time <= producedEnd) return { kind: 'seek', time }
  return { kind: 'restart', offset: Math.max(0, Math.floor(target)) }
}

export const isCurrentCastLoad = ({ run, currentRun, casting }) => run === currentRun && Boolean(casting)

export const castDeviceLabelOf = (name) => String(name ?? '').trim() || 'Chromecast'

export const onTvScreenOf = ({ casting, device = '', detail = '', airplayHint = '', castHint = '' }) => (casting
  ? { icon: 'cast-icon', detail: detail || castDeviceLabelOf(device), hint: castHint, backLabel: 'Watch here' }
  : { icon: 'airplay-icon', detail: detail || 'AirPlay', hint: airplayHint, backLabel: 'Watch on iPhone' })

export const loadCastSdk = ({ win = window, doc = document, url = CAST_SDK_URL } = {}) => {
  sdkPromise ??= new Promise((resolve, reject) => {
    win.__onGCastApiAvailable = (isAvailable) => (isAvailable && win.cast?.framework
      ? resolve(win.cast.framework)
      : reject(new Error('Cast is not available in this browser.')))
    const script = doc.createElement('script')
    script.src = url
    script.async = true
    script.onerror = () => reject(new Error('The Cast library did not load.'))
    doc.head.append(script)
  })
  return sdkPromise
}

let sdkPromise = null

const isAppleMobile = ({ userAgent, maxTouchPoints }) =>
  /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)

const isLoopbackHost = (host) => host === 'localhost' || host.endsWith('.localhost') || host === '::1' || /^127(\.\d{1,3}){3}$/.test(host)

const UNREACHABLE_TEXT = "If your TV shows an error, it can't reach this address."
const TAILSCALE_SUFFIX = 'ts.net'
