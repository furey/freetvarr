import { createHash } from 'node:crypto'

import { recordingReleaseYearOf } from './artwork-match.js'
import { showTitleKey } from './show-artwork.js'
import { imagePathOriginKeyOf } from './web/recording-image-url.js'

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
  const images = new Map()
  const imageOf = (origin) => {
    if (!images.has(origin)) images.set(origin, Promise.resolve().then(() => loadImage(origin)).catch(() => null))
    return images.get(origin)
  }
  const saved = []
  for (const row of await loadRows(title)) {
    if (row.purged_at || showTitleKey(row.show_title_override ?? row.title) !== key) continue
    const picture = await yearMatchedPictureOf({ title, row, yearMatchFor, imageOf })
    if (!picture || imagePathOriginKeyOf(row.image_path) === picture.originKey) continue
    await save({ recordingId: row.recording_id, ...picture })
    saved.push(row.recording_id)
  }
  return saved
}

export const originKeyOf = (origin) => createHash('sha256').update(String(origin)).digest('hex').slice(0, ORIGIN_KEY_LENGTH)

const yearMatchedPictureOf = async ({ title, row, yearMatchFor, imageOf }) => {
  const releaseYear = recordingReleaseYearOf(row)
  if (!releaseYear) return null
  const { sources = [] } = await yearMatchFor(title, { kind: FILM_KIND, releaseYear, isAiring: true }).catch(() => NO_MATCH)
  for (const origin of sources) {
    const image = await imageOf(origin)
    if (image?.body) return { image, origin, originKey: originKeyOf(origin) }
  }
  return null
}

const FILM_KIND = 'movie'
const NO_MATCH = { sources: [] }
const ORIGIN_KEY_LENGTH = 12
const NO_ARTWORK = { sources: [], pending: false }
