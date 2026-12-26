import { normaliseTitle } from './simulcast.js'

export const airingOf = (item) => ({
  programId: item.program_id ?? item.programId ?? null,
  channelId: item.channel_id ?? item.channelId ?? null,
  title: item.title ?? item.name ?? '',
  start: numberOrNull(item.start ?? item.startDate),
  end: numberOrNull(item.end ?? item.stop ?? item.endDate),
  season: numberOrNull(item.series_no ?? item.season ?? item.seriesNo),
  episode: numberOrNull(item.episode_no ?? item.episode ?? item.episodeNo),
  episodeUri: item.episode_uri ?? item.episodeUri ?? null,
  episodeTitle: item.episode_title ?? item.episodeTitle ?? null,
  description: item.synopsis ?? item.description ?? null,
})

export const shownProgrammeFieldsOf = (item) => {
  const { title, start, end, season, episode, episodeUri, episodeTitle, description } = airingOf(item)
  return { title, start, stop: end, season, episode, episode_uri: episodeUri, episode_title: episodeTitle, synopsis: description }
}

export const programmeIn = ({ programId = null, shown = null, items = [], channelProgrammes = null }) => {
  const sameId = programId == null ? [] : items.filter((item) => isSameId({ programId, item }))
  if (!shown) return sameId[0] ?? null
  return sameId.find((item) => isShownUnderSameId({ shown, item }))
    ?? sameStartProgrammeOf({ shown, items })
    ?? (channelProgrammes && shiftedProgrammeOf({ shown, items, channelProgrammes }))
}

export const isShownUnderSameId = ({ shown, item }) => {
  const airing = airingOf(item)
  if (!isSameChannel(shown, airing)) return false
  return isSameStart(shown, airing)
    || (hasSameTitle(shown, airing) && (shown.isFromServerGuide || isMovedUnderSameId(shown, airing)))
}

const isMovedUnderSameId = (shown, airing) => {
  const overlap = overlapShareOf(shown, airing)
  return overlap > SHIFTED_OVERLAP_SHARE || (overlap > 0 && !hasOtherDetails(shown, airing))
}

export const hasSameTitle = (a, b) => normaliseTitle(a.title) !== '' && normaliseTitle(a.title) === normaliseTitle(b.title)

export const sameStartProgrammeOf = ({ shown, items = [] }) => items.find((item) => {
  const airing = airingOf(item)
  return isSameShow(shown, airing) && isSameStart(shown, airing) && !hasOtherDetails(shown, airing)
}) ?? null

export const isShiftedFrom = ({ shown, item }) => {
  const airing = airingOf(item)
  return isSameShow(shown, airing) && overlapShareOf(shown, airing) > SHIFTED_OVERLAP_SHARE && !hasOtherDetails(shown, airing)
}

export const descriptionsAgree = (a, b) => {
  const keyA = wordsKey(a)
  const keyB = wordsKey(b)
  if (!keyA || !keyB) return true
  return keyA.startsWith(keyB) || keyB.startsWith(keyA)
}

export const textKey = (text) => String(text ?? '').trim().toLowerCase()

const shiftedProgrammeOf = ({ shown, items, channelProgrammes }) => {
  const shifted = items.find((item) => isShiftedFrom({ shown, item }))
  if (!shifted) return null
  const current = airingOf(shifted)
  const isRival = (airing) => isSameShow(shown, airing)
    && touchesShownTime(shown, airing)
    && !isSameStart(current, airing)
    && (!isSameStart(shown, airing) || hasOtherDetails(shown, airing))
  return [...items, ...channelProgrammes].map(airingOf).some(isRival) ? null : shifted
}

const touchesShownTime = (shown, airing) => {
  const length = shown.end - shown.start
  return airing.start <= shown.end + length && airing.end >= shown.start - length
}

const hasOtherDetails = (a, b) => isKnownAndDifferent(numbersKey(a), numbersKey(b))
  || isKnownAndDifferent(textKey(a.episodeUri), textKey(b.episodeUri))
  || isKnownAndDifferent(textKey(a.episodeTitle), textKey(b.episodeTitle))
  || !descriptionsAgree(a.description, b.description)

const isKnownAndDifferent = (a, b) => Boolean(a && b) && a !== b

const numbersKey = ({ season, episode }) => (season == null || episode == null ? '' : `${season}x${episode}`)

const isSameId = ({ programId, item }) => {
  const id = item.program_id ?? item.programId
  return id != null && String(id) === String(programId)
}

const isSameShow = (a, b) => isSameChannel(a, b) && hasSameTitle(a, b)

const isSameChannel = (a, b) => String(a.channelId) === String(b.channelId)

const isSameStart = (a, b) => a.start != null && b.start != null && Math.abs(a.start - b.start) <= SAME_START_MS

const overlapShareOf = (a, b) => {
  const longer = Math.max(a.end - a.start, b.end - b.start)
  return longer > 0 ? (Math.min(a.end, b.end) - Math.max(a.start, b.start)) / longer : 0
}

const wordsKey = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

const numberOrNull = (value) => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value))

const SAME_START_MS = 10_000
const SHIFTED_OVERLAP_SHARE = 0.75
