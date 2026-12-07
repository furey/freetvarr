import path from 'path'

import { db } from './db.js'
import { looksLikeFilm } from './film-rule.js'
import { getMoviesRoot } from './library-roots.js'
import { MOVIE, ONE_OFF_KIND } from './programme-kind.js'
import { AUTO_ORIGIN } from './show-origin.js'
import { showKeyOf } from './web/show-key.js'

export const regroupTitleVariants = async ({ database = db, moviesRoot = null } = {}) => {
  const { groups, foundTitles } = await variantGroupsOf(database)
  const root = moviesRoot ?? await getMoviesRoot()
  await storeSeriesTitles({ database, titles: foundTitles })
  forgetCachedGroups()
  const rows = await database('recordings')
    .where((query) => query.whereNull('show_title_override').orWhere('show_title_override_auto', true))
    .select(GROUPING_COLUMNS)
  let changed = 0
  for (const row of rows) {
    const grouped = await groupRecordingByVariant({ database, row, groups, moviesRoot: root })
    if (grouped !== row) changed++
  }
  return changed
}

export const regroupTitleVariantsQuietly = (options) => regroupTitleVariants(options)
  .catch((err) => {
    console.warn(`[library] other titles not grouped with their series yet: ${err.message}`)
    return 0
  })

export const groupRecordingByVariant = async ({ database = db, row, groups, moviesRoot = '' }) => {
  if (!row || !groups || isManualOverride(row)) return row
  const patch = groupPatchOf({ row, groups, moviesRoot })
  if (!patch) return row
  await database('recordings').where({ recording_id: row.recording_id }).update(patch)
  return { ...row, ...patch }
}

export const loadVariantGroups = async ({ database = db } = {}) => (await variantGroupsOf(database)).groups

export const cachedVariantGroups = async ({ nowMs = Date.now() } = {}) => {
  if (cachedGroups && cachedGroups.expiresAt > nowMs) return cachedGroups.promise
  const promise = loadVariantGroups()
  cachedGroups = { promise, expiresAt: nowMs + GROUPS_CACHE_MS }
  promise.catch(() => forgetCachedGroups())
  return promise
}

export const forgetCachedGroups = () => { cachedGroups = null }

const variantGroupsOf = async (database) => {
  const [variants, keptApartKeys, folderKeys] = await Promise.all([
    database('series_title_variants').orderBy([{ column: 'series_key' }, { column: 'id' }]).select('series_key', 'title', 'series_title'),
    loadKeptApartKeys(database),
    loadOwnFolderKeys(database),
  ])
  const seriesKeys = new Set(variants.map((variant) => variant.series_key))
  const { titles, foundTitles } = await seriesTitlesOf({ database, variants })
  const groups = new Map()
  for (const variant of variants) {
    const key = showKeyOf(variant.title)
    const seriesTitle = titles.get(variant.series_key)
    if (!seriesTitle || groups.has(key) || seriesKeys.has(key) || keptApartKeys.has(key) || folderKeys.has(key)) continue
    groups.set(key, seriesTitle)
  }
  return { groups, foundTitles }
}

export const groupedTitleOf = ({ title, groups = new Map() }) => groups.get(showKeyOf(title)) ?? null

export const withVariantGroup = ({ row, groups = new Map() }) => {
  if (row.show_title_override != null || isFilmRow({ row, moviesRoot: '' })) return row
  const seriesTitle = groupedTitleOf({ title: row.title, groups })
  return seriesTitle ? { ...row, show_title_override: seriesTitle, show_title_override_auto: true } : row
}

export const isManualOverride = (row) => row.show_title_override != null && !row.show_title_override_auto

const groupPatchOf = ({ row, groups, moviesRoot }) => {
  const target = isFilmRow({ row, moviesRoot }) ? null : groupedTitleOf({ title: row.title, groups })
  const current = row.show_title_override_auto ? row.show_title_override : null
  if (target === current) return null
  return { show_title_override: target, show_title_override_auto: target != null }
}

const isFilmRow = ({ row, moviesRoot }) => isInsideMoviesRoot({ filePath: row.file_path, moviesRoot }) || looksLikeFilm({
  genres: genresOf(row.genres_json),
  season: row.season ?? null,
  episode: row.episode ?? null,
  start: 0,
  end: Number(row.duration_s) * 1000,
})

const isInsideMoviesRoot = ({ filePath, moviesRoot }) => {
  if (!filePath || !moviesRoot) return false
  const relative = path.relative(path.resolve(moviesRoot), path.resolve(filePath))
  return Boolean(relative) && !relative.startsWith('..') && !path.isAbsolute(relative)
}

const genresOf = (json) => {
  try {
    const genres = JSON.parse(json || '[]')
    return Array.isArray(genres) ? genres.map(Number) : []
  } catch {
    return []
  }
}

const seriesTitlesOf = async ({ database, variants }) => {
  const titles = new Map()
  for (const variant of variants) {
    if (variant.series_title && !titles.has(variant.series_key)) titles.set(variant.series_key, variant.series_title)
  }
  const missing = new Set(variants.map((variant) => variant.series_key).filter((key) => !titles.has(key)))
  const foundTitles = new Map()
  if (!missing.size) return { titles, foundTitles }
  for (const title of await fallbackSeriesTitles(database)) {
    const key = showKeyOf(title)
    if (missing.has(key) && !foundTitles.has(key)) foundTitles.set(key, title)
  }
  return { titles: new Map([...titles, ...foundTitles]), foundTitles }
}

const storeSeriesTitles = async ({ database, titles }) => {
  for (const [key, title] of titles) {
    await database('series_title_variants').where({ series_key: key }).whereNull('series_title').update({ series_title: title })
  }
}

const fallbackSeriesTitles = async (database) => {
  const [patterns, decided, recorded] = await Promise.all([
    database('shows').pluck('show_pattern').catch(() => []),
    database('series_title_variant_decisions').pluck('series_title').catch(() => []),
    database('recordings').whereNull('show_title_override').orderBy('aired_at', 'desc').pluck('title').catch(() => []),
  ])
  return [...patterns, ...decided, ...recorded].map((title) => String(title ?? '').trim()).filter(Boolean)
}

const loadKeptApartKeys = async (database) => new Set(
  await database('programme_kind_overrides').whereIn('kind', [MOVIE, ONE_OFF_KIND]).pluck('show_key'),
)

const loadOwnFolderKeys = async (database) => new Set(
  (await database('shows').whereNot({ origin: AUTO_ORIGIN }).orWhereNull('origin').pluck('show_pattern')).map(showKeyOf),
)

let cachedGroups = null
const GROUPS_CACHE_MS = 5_000

const GROUPING_COLUMNS = [
  'recording_id', 'title', 'show_title_override', 'show_title_override_auto', 'file_path', 'season', 'episode', 'duration_s', 'genres_json',
]
