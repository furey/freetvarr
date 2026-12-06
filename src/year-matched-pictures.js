import { recordingReleaseYearOf } from './artwork-match.js'
import { showTitleKey } from './show-artwork.js'

export const createYearMatchedStage = ({ yearMatchedSourcesFor, chosenOriginOf, isFilmKind }) => async ({
  title,
  kind,
  shape = null,
  withoutChoice = false,
  releaseYear = null,
  eventId = null,
  recordingId = null,
}) => {
  if (!isFilmKind(kind)) return NO_ARTWORK
  if (await Promise.resolve().then(() => chosenOriginOf({ title, shape, withoutChoice })).catch(() => null)) return NO_ARTWORK
  const isAiring = eventId != null || recordingId != null
  const sources = await Promise.resolve().then(() => yearMatchedSourcesFor(title, { kind, releaseYear, isAiring })).catch(() => [])
  return { sources, pending: false }
}

export const resaveYearMatchedRecordings = async ({ title, loadRows, yearMatchFor, hasOwnerChoice, loadImage, save }) => {
  const key = showTitleKey(title)
  if (!key || await hasOwnerChoice(title)) return []
  const saved = []
  for (const row of await loadRows()) {
    if (row.purged_at || showTitleKey(row.show_title_override ?? row.title) !== key) continue
    const image = await yearMatchedImageOf({ title, row, yearMatchFor, loadImage })
    if (!image) continue
    await save({ recordingId: row.recording_id, image })
    saved.push(row.recording_id)
  }
  return saved
}

const yearMatchedImageOf = async ({ title, row, yearMatchFor, loadImage }) => {
  const releaseYear = recordingReleaseYearOf(row)
  if (!releaseYear) return null
  const { sources = [] } = await yearMatchFor(title, { kind: FILM_KIND, releaseYear, isAiring: true }).catch(() => NO_MATCH)
  for (const origin of sources) {
    const image = await loadImage(origin).catch(() => null)
    if (image?.body) return image
  }
  return null
}

const FILM_KIND = 'movie'
const NO_MATCH = { sources: [] }
const NO_ARTWORK = { sources: [], pending: false }
