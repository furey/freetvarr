export const YOUTUBE_EMBED_ORIGIN = 'https://www.youtube-nocookie.com'
export const YOUTUBE_IFRAME_API_URL = 'https://www.youtube.com/iframe_api'
export const UNPLAYABLE_CODES = [2, 5, 100, 101, 150, 153]
export const TRAILER_REFERRER_POLICY = 'strict-origin-when-cross-origin'

export const shownTrailerOf = ({ trailers, failedIds = new Set() }) => (Array.isArray(trailers) ? trailers : [])
  .find((trailer) => isVideoId(trailer?.videoId) && !failedIds.has(trailer.videoId)) || null

export const trailerOfferedOf = ({ trailers, failedIds, onTv }) => !onTv && Boolean(shownTrailerOf({ trailers, failedIds }))

export const isOnTvOf = ({ cast, live, playback }) => Boolean(cast?.connected
  || live?.casting || live?.airplay || live?.playingOnTv
  || playback?.casting || playback?.airplay || playback?.playingOnTv)

export const trailerEmbedUrlOf = ({ videoId, origin, autoplay = false }) => {
  const params = new URLSearchParams({
    playsinline: '1',
    rel: '0',
    enablejsapi: '1',
    origin: String(origin || ''),
    ...(autoplay ? { autoplay: '1' } : {}),
  })
  return `${YOUTUBE_EMBED_ORIGIN}/embed/${encodeURIComponent(videoId)}?${params}`
}

export const youtubeWatchUrlOf = (videoId) => `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`

export const trailerHeadingOf = ({ title, year }) => {
  const name = String(title || '').trim()
  const shownYear = Number.isInteger(Number(year)) && Number(year) > 1800 ? ` (${Number(year)})` : ''
  return `${name}${shownYear} · Trailer`
}

export const isUnplayableCode = (code) => UNPLAYABLE_CODES.includes(Number(code))

export const isVideoId = (value) => /^[A-Za-z0-9_-]{11}$/.test(String(value ?? ''))

export const PAGE_ERROR_CODE = 153

export const PAGE_ERROR_TEXT = "Trailers can't play here right now."

export const CANT_PLAY_TEXT = "This trailer can't play here. YouTube only allows it on its own site."
