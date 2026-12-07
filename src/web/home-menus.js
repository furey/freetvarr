import { canRecordSeriesOf, recordWordingOf } from './record-wording.js'
import { movieKindRowOf } from './movie-choice.js'
import { artworkStamps, showImageUrlOf } from './artwork-stamps.js'
import { dislikeLabelsOf, programmeKindOfItem } from './for-you.js'
import { CHANGE_CATEGORIES } from './category-override.js'
import { goToLabelOf } from './title-kind.js'

export const PROGRAMME_INFO = { key: 'programme-info', label: 'Programme info', icon: 'info' }
export const goToShowItemOf = (kind = null) => ({ key: 'show', label: goToLabelOf(kind), icon: 'show' })

export const onNowMenuOf = ({ channelName = '', seriesLink = false, kind = null, oneOffConfirmed = false, movieChoice = null, dislike = null }) => [
  [
    { key: 'watch-live', label: 'Watch live', icon: 'play', detail: channelName },
    { key: 'record-episode', label: recordWordingOf({ kind }).menuLabel, icon: 'record', detail: 'From now' },
    canRecordSeriesOf({ series_link: seriesLink, kind, one_off_confirmed: oneOffConfirmed }) && { key: 'record-series', label: 'Record series', icon: 'series' },
  ],
  [PROGRAMME_INFO, movieKindRowOf(movieChoice)],
  dislikeGroupOf(dislike),
].map(compact).filter((group) => group.length)

export const dislikeGroupOf = (dislike) => {
  if (!dislike?.title) return []
  const labels = dislikeLabelsOf({ kind: programmeKindOfItem(dislike), category: dislike.category?.key ? dislike.category : null })
  return [
    { key: 'not-interested', label: labels.show, icon: 'hide' },
    labels.category && { key: 'hide-category', label: labels.category, icon: 'hide' },
    programmeKindOfItem(dislike) !== 'movie' && CHANGE_CATEGORIES,
  ]
}

export const dislikeSlotCountOf = ({ title, programmeKind = null }) =>
  dislikeGroupOf({ title, programmeKind, category: reservedCategoryOf(programmeKind) }).filter(Boolean).length

const reservedCategoryOf = (programmeKind) => (programmeKind === 'movie' ? null : { key: 'reserved', title: 'Reserved' })

export const recordingNowMenuOf = ({ channelName = '', canStartOver = false, kind = null }) => [
  [
    canStartOver && { key: 'from-start', label: 'Watch from the start', icon: 'restart' },
    { key: 'watch-live', label: 'Watch live', icon: 'play', detail: channelName },
  ],
  [PROGRAMME_INFO, goToShowItemOf(kind)],
].map(compact).filter((group) => group.length)

export const scheduledMenuOf = ({ hasRule = false, kind = null }) => [
  [PROGRAMME_INFO, goToShowItemOf(kind), hasRule && { key: 'options', label: 'Recording options', icon: 'options' }],
  [{ key: 'skip', label: recordWordingOf({ kind, hasRule }).skipLabel, icon: 'skip', danger: true }],
].map(compact)

export const guideMatchMenuOf = ({ when = '', seriesLink = false, kind = null, oneOffConfirmed = false, movieChoice = null }) => [
  [
    { key: 'record-episode', label: recordWordingOf({ kind }).menuLabel, icon: 'record', detail: when },
    canRecordSeriesOf({ series_link: seriesLink, kind, one_off_confirmed: oneOffConfirmed }) && { key: 'record-series', label: 'Record series', icon: 'series' },
  ],
  [PROGRAMME_INFO, movieKindRowOf(movieChoice)],
].map(compact)

export const withLeadItem = ({ groups, item }) => {
  if (!item) return groups
  const existing = groups.flat().find((entry) => entry.key === item.key)
  const rest = groups.map((group) => group.filter((entry) => entry.key !== item.key)).filter((group) => group.length)
  return [[existing || item, ...(rest[0] || [])], ...rest.slice(1)]
}

export const slideLeadItemOf = (secondary) => {
  if (!secondary) return null
  if (secondary.href) return { key: 'secondary-link', label: secondary.label, icon: 'check-list' }
  const key = SECONDARY_MENU_KEYS[secondary.action]
  return key ? { key, label: secondary.label, icon: 'info' } : null
}

export const withGoToShow = (groups, kind = null) => groups.map((group) => group.flatMap((item) => (item.key === 'episode-info' ? [item, goToShowItemOf(kind)] : [item])))

export const programmeOfRecording = (recording) => ({
  program_id: recording.programId ?? null,
  title: recording.title,
  episode_title: recording.episodeTitle || null,
  start: recording.start,
  end: recording.stop,
  channelId: recording.channelId,
})

export const showArtOf = (title) => artworkStamps.stampUrl(showImageUrlOf({ title, width: 384 }))

export const programmeArtOf = (program) => (program.has_image && program.program_id != null
  ? `/api/epg/image/${encodeURIComponent(program.program_id)}?w=384`
  : showArtOf(program.title))

export const skippedTextOf = (title, kind = null) => recordWordingOf({ kind }).skippedText(title)

export const dislikeItemOfSlide = (slide) => (slide?.type === 'on-now' && slide.source?.program
  ? {
      title: slide.source.program.title,
      start: slide.source.program.start ?? null,
      channelId: slide.source.channel?.id ?? null,
      programmeKind: slide.source.program.kind ?? null,
      category: slide.source.category ?? null,
    }
  : null)

const SECONDARY_MENU_KEYS = { 'watch-live': 'watch-live', record: 'record-episode', guide: 'programme-info' }

const compact = (group) => group.filter(Boolean)
