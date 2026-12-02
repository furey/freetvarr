export const DEFAULT_SEEK_SECONDS = 10
export const POSITION_STATE_INTERVAL_MS = 5_000
export const ARTWORK_SIZE = '512x512'
const FALLBACK_ALBUM = 'Freetvarr'

export const recordingMetadataOf = ({ recording, artworkUrl = null, baseUrl }) => {
  if (!recording) return null
  const showTitle = recording.show_title_override || recording.title || ''
  const episodeTitle = recording.episode_title && recording.episode_title !== recording.title
    ? recording.episode_title
    : ''
  return metadataOf({
    title: episodeTitle || showTitle,
    artist: showTitle,
    album: recording.channel_name || FALLBACK_ALBUM,
    artworkUrl,
    baseUrl,
  })
}

export const liveMetadataOf = ({ programmeTitle = '', channelName = '', artworkUrl = null, baseUrl }) => {
  if (!programmeTitle && !channelName) return null
  return metadataOf({
    title: programmeTitle || channelName,
    artist: channelName,
    album: FALLBACK_ALBUM,
    artworkUrl,
    baseUrl,
  })
}

const metadataOf = ({ title, artist, album, artworkUrl, baseUrl }) => ({
  title,
  artist,
  album,
  artwork: artworkUrl ? [{ src: new URL(artworkUrl, baseUrl).href, sizes: ARTWORK_SIZE }] : [],
})

export const seekTargetOf = ({ position, duration, delta }) => {
  const target = Math.max(0, position + delta)
  return duration > 0 ? Math.min(target, duration) : target
}

export const positionStateOf = ({ duration, position, playbackRate = 1 }) => {
  if (!Number.isFinite(duration) || duration <= 0) return null
  if (!Number.isFinite(position)) return null
  return { duration, position: Math.min(Math.max(0, position), duration), playbackRate }
}

export const recordingActionsOf = ({ play, pause, stop, seekTo, position, duration }) => {
  const seekBy = (delta) => seekTo(seekTargetOf({ position: position(), duration: duration(), delta }))
  return {
    play,
    pause,
    stop,
    seekbackward: ({ seekOffset } = {}) => seekBy(-(seekOffset || DEFAULT_SEEK_SECONDS)),
    seekforward: ({ seekOffset } = {}) => seekBy(seekOffset || DEFAULT_SEEK_SECONDS),
    seekto: ({ seekTime } = {}) => {
      if (Number.isFinite(seekTime)) seekTo(seekTargetOf({ position: seekTime, duration: duration(), delta: 0 }))
    },
  }
}

export const liveActionsOf = ({ play, pause, stop }) => ({
  play,
  pause,
  stop,
  seekbackward: null,
  seekforward: null,
  seekto: null,
})

const ALL_ACTIONS = ['play', 'pause', 'stop', 'seekbackward', 'seekforward', 'seekto']

let currentOwner = null

export const createMediaSessionBinding = ({
  session = globalThis.navigator?.mediaSession,
  MetadataCtor = globalThis.MediaMetadata,
  nowMs = Date.now,
} = {}) => {
  let lastPositionAt = -Infinity
  const owner = Symbol('media-session-binding')
  const owns = () => currentOwner === owner

  const guarded = (call) => {
    try { call() } catch { return }
  }

  const setActions = (actions) => {
    for (const name of ALL_ACTIONS) guarded(() => session.setActionHandler(name, actions[name] || null))
  }

  const bind = ({ metadata, actions }) => {
    if (!session || !MetadataCtor || !metadata) return
    currentOwner = owner
    guarded(() => { session.metadata = new MetadataCtor(metadata) })
    setActions(actions)
  }

  const setPlaying = (playing) => {
    if (!session || !owns()) return
    guarded(() => { session.playbackState = playing ? 'playing' : 'paused' })
  }

  const updatePosition = (state, { force = false } = {}) => {
    if (!session?.setPositionState || !state || !owns()) return
    const at = nowMs()
    if (!force && at - lastPositionAt < POSITION_STATE_INTERVAL_MS) return
    lastPositionAt = at
    guarded(() => session.setPositionState(state))
  }

  const clear = () => {
    if (!session || !owns()) return
    currentOwner = null
    setActions({})
    lastPositionAt = -Infinity
    guarded(() => { session.metadata = null })
    guarded(() => { session.playbackState = 'none' })
    guarded(() => session.setPositionState?.())
  }

  return { bind, setPlaying, updatePosition, clear }
}
