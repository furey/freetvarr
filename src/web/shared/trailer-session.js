import { computed, reactive } from '/vendor/vue.esm-browser.prod.js'
import { api } from '/shared/api.js'
import { cast } from '/shared/cast-session.js'
import { live, playback } from '/shared/player-shared.js'
import { liveVideo } from '/shared/live-session.js'
import { playVideo } from '/shared/playback-session.js'
import { PAGE_ERROR_CODE, isOnTvOf, shownTrailerOf, trailerHeadingOf, trailerOfferedOf } from '/trailer-display.js'

export const trailerPlayer = reactive({ open: false, videoId: '', heading: '', failed: false, pageError: false, autoplay: false })

export const failedTrailerIds = reactive(new Set())

export const trailerOnTv = computed(() => isOnTvOf({ cast, live, playback }))

export const trailerOf = (trailers) => (trailerOfferedOf({ trailers, failedIds: failedTrailerIds, onTv: trailerOnTv.value })
  ? shownTrailerOf({ trailers, failedIds: failedTrailerIds })
  : null)

export const openTrailer = ({ trailers, title, year = null }) => {
  const trailer = trailerOf(trailers)
  if (!trailer) return
  pauseOtherPlayers()
  Object.assign(trailerPlayer, {
    open: true,
    videoId: trailer.videoId,
    heading: trailerHeadingOf({ title, year }),
    failed: false,
    pageError: false,
    autoplay: true,
  })
}

export const closeTrailer = () => {
  if (!trailerPlayer.open) return
  Object.assign(trailerPlayer, { open: false, videoId: '', failed: false, pageError: false, autoplay: false })
  resumeOtherPlayers()
}

export const reportUnplayable = ({ videoId, code }) => {
  trailerPlayer.failed = true
  if (Number(code) === PAGE_ERROR_CODE) {
    trailerPlayer.pageError = true
    return
  }
  failedTrailerIds.add(videoId)
  api('POST', '/api/trailers/unplayable', { video_id: videoId, code: Number(code) }).catch(() => {})
}

const pausedByTrailer = new Set()

const pauseOtherPlayers = () => {
  for (const video of [liveVideo, playVideo]) {
    if (!video || video.paused || live.casting || playback.casting) continue
    video.pause()
    pausedByTrailer.add(video)
  }
}

const resumeOtherPlayers = () => {
  if (trailerOnTv.value) return pausedByTrailer.clear()
  for (const video of pausedByTrailer) {
    if (video.isConnected && video.paused) video.play()?.catch(() => {})
  }
  pausedByTrailer.clear()
}
