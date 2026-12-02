import { allEpisodesOf, compareEpisodeOrder } from './library-menus.js'
import { isSeriesShow } from './show-page.js'

export const PLAY_NEXT_KEY = 'freetvarr.playNextAutomatically'
export const UP_NEXT_LEAD_S = 20
export const UP_NEXT_COUNTDOWN_S = 10

export const loadPlayNextAutomatically = (storage) => {
  try { return storage.getItem(PLAY_NEXT_KEY) !== '0' } catch { return true }
}

export const savePlayNextAutomatically = (storage, on) => {
  try { storage.setItem(PLAY_NEXT_KEY, on ? '1' : '0') } catch {}
}

export const nextEpisodeOf = ({ show, recordingId }) => {
  if (!isSeriesShow(show)) return null
  const episodes = allEpisodesOf(show)
  const current = episodes.find((episode) => episode.recordingId === recordingId)
  if (!current) return null
  return episodes
    .filter((episode) => isPlayableNext(episode) && !isSameEpisode(episode, current))
    .filter((episode) => compareEpisodeOrder(episode, current) > 0)
    .sort(compareEpisodeOrder)[0] || null
}

export const upNextPlanOf = ({ hasNext, remainingS, finished, cancelled, mini, playingOnTv, infoOpen, autoPlay, paused }) => {
  const inCredits = finished || (remainingS != null && remainingS <= UP_NEXT_LEAD_S)
  const shown = Boolean(hasNext && inCredits && !cancelled && !mini && !infoOpen)
  const counting = shown && autoPlay && !playingOnTv && (finished || !paused)
  return { shown, counting }
}

export const initialCountdown = { leftS: UP_NEXT_COUNTDOWN_S, deadlineMs: null, cancelled: false }

export const countdownAfter = (state, { type, nowMs = 0 }) => {
  if (type === 'reset') return initialCountdown
  if (state.cancelled) return state
  if (type === 'cancel') return { ...state, deadlineMs: null, cancelled: true }
  if (type === 'start') return { ...state, deadlineMs: nowMs + state.leftS * 1000 }
  if (type === 'hold') return { ...leftAt(state, nowMs), deadlineMs: null }
  if (type === 'tick') return leftAt(state, nowMs)
  return state
}

export const isCountdownDone = (state) => !state.cancelled && state.leftS === 0

export const upNextEpisodeLineOf = (episode) => {
  const number = [
    episode.season != null && `S${episode.season}`,
    episode.episode != null && `E${episode.episode}`,
  ].filter(Boolean).join(' ')
  return [number, episode.episodeTitle].filter(Boolean).join(' · ')
}

const leftAt = (state, nowMs) => (state.deadlineMs == null
  ? state
  : { ...state, leftS: Math.max(0, Math.ceil((state.deadlineMs - nowMs) / 1000)) })

const isNumbered = (episode) => episode.episode != null

const isSameEpisode = (episode, current) => {
  if (episode.recordingId === current.recordingId) return true
  if (isNumbered(episode) || isNumbered(current)) {
    return isNumbered(episode) && isNumbered(current)
      && (episode.season ?? null) === (current.season ?? null) && episode.episode === current.episode
  }
  const identity = (e) => [e.episodeTitle || '', e.synopsis || '']
  const [title, synopsis] = identity(episode)
  const [currentTitle, currentSynopsis] = identity(current)
  return Boolean(title || synopsis) && title === currentTitle && synopsis === currentSynopsis
}

const isPlayableNext = (episode) => episode.playable && !episode.failed && !episode.watched && !episode.inProgress
