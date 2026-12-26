import path from 'path'
import fs from 'fs/promises'

import { db } from './db.js'
import { getMediaRoot, isSyncBusy } from './sync.js'
import { runLibraryChange } from './library-busy.js'
import { addressedAppsOf, loadArrSettings } from './arr-store.js'
import { notifyPlexSectionRefresh } from './plex.js'
import { isAdJobRunning } from './commercials.js'
import { isReclassifying } from './library-reclassify.js'
import { isVideo } from './library-files.js'
import { identityFolderOf, showIdentityFor } from './show-identity.js'
import { channelNameOfShow, identityColumnsOf, storedIdentityOf } from './show-identity-store.js'

export const planFolderFix = async ({
  showId,
  database = db,
  mediaRootOf = getMediaRoot,
  identityFor = showIdentityFor,
  arrSettingsOf = loadArrSettings,
  fsApi = fs,
}) => {
  const show = await database('shows').where({ id: showId }).first()
  if (!show) return { state: 'not-found' }
  if (isKeptFolder(show)) return { state: 'kept', from: show.dest_folder }
  const identity = storedIdentityOf(show) ?? await lookedUpIdentityOf({ show, database, identityFor })
  const target = identityFolderOf(identity)
  if (!target) return { state: 'no-match', from: show.dest_folder }
  if (target === show.dest_folder) return { state: 'done', from: show.dest_folder, to: target, identity }
  const mediaRoot = await mediaRootOf()
  const paths = folderPathsOf({ mediaRoot, from: show.dest_folder, to: target })
  const [recordings, libraryItems, folderExists, targetExists] = await Promise.all([
    recordingsUnder({ database, folder: paths.from }),
    libraryItemsUnder({ database, folder: paths.from }),
    exists({ fsApi, filePath: paths.from }),
    exists({ fsApi, filePath: paths.to }),
  ])
  const otherVideos = folderExists ? await otherVideosIn({ fsApi, folder: paths.from, recordings }) : 0
  const { managed, unset } = managersIn({ libraryItems, settings: await arrSettingsOf() })
  return {
    state: managed ? 'managed' : targetExists ? 'target-exists' : 'ready',
    from: show.dest_folder,
    to: target,
    recordings: recordings.length,
    folderExists,
    otherVideos,
    manager: managed ? managerNameOf(managed.manager) : null,
    unsetManager: unset ? managerNameOf(unset.manager) : null,
    identity,
  }
}

export const renameShowFolder = async ({
  showId,
  to,
  identity = null,
  database = db,
  mediaRootOf = getMediaRoot,
  arrSettingsOf = loadArrSettings,
  fsApi = fs,
  refreshPlex = notifyPlexSectionRefresh,
  isSyncRunning = isSyncBusy,
  isRecordingBusy = isAdJobRunning,
  isSorting = isReclassifying,
}) => {
  const show = await database('shows').where({ id: showId }).first()
  if (!show) throw folderFixError('not-found', 'That series is no longer in Freetvarr.')
  if (!isPlainFolderName(to)) throw folderFixError('bad-name', 'The new folder name must be one folder inside the TV folder.')
  if (to === show.dest_folder) return { from: show.dest_folder, to, recordings: 0, moved: false, plex: null }
  const { recordings, moved } = await runLibraryChange(() => moveShowFolder({ show, showId, to, identity, database, mediaRootOf, arrSettingsOf, fsApi, isSyncRunning, isRecordingBusy, isSorting }))
  const plex = moved || recordings.length ? await Promise.resolve().then(refreshPlex).catch(() => null) : null
  return { from: show.dest_folder, to, recordings: recordings.length, moved, plex }
}

const moveShowFolder = async ({ show, showId, to, identity, database, mediaRootOf, arrSettingsOf, fsApi, isSyncRunning, isRecordingBusy, isSorting }) => {
  if (isSyncRunning()) throw folderFixError('busy', 'A sync is running. Try again when it finishes.')
  if (isSorting()) throw folderFixError('busy', 'Freetvarr is moving recordings into their library folders. Try again when it finishes.')
  const mediaRoot = await mediaRootOf()
  const paths = folderPathsOf({ mediaRoot, from: show.dest_folder, to })
  if (await exists({ fsApi, filePath: paths.to })) throw folderFixError('target-exists', `A folder called ${to} already exists.`)
  const [recordings, libraryItems, folderExists] = await Promise.all([
    recordingsUnder({ database, folder: paths.from }),
    libraryItemsUnder({ database, folder: paths.from }),
    exists({ fsApi, filePath: paths.from }),
  ])
  const { managed } = managersIn({ libraryItems, settings: await arrSettingsOf() })
  if (managed) throw managedFolderError(managerNameOf(managed.manager))
  if (recordings.some((row) => isRecordingBusy(row.recording_id))) {
    throw folderFixError('busy', 'Ad removal is running on one of these recordings. Try again when it finishes.')
  }
  let moved = false
  try {
    await database.transaction(async (trx) => {
      await trx('shows').where({ id: showId }).update({ dest_folder: to, ...(identity ? identityColumnsOf({ identity, state: show.identity_state || 'matched' }) : {}) })
      await trx('shows').where({ dest_folder: show.dest_folder }).update({ dest_folder: to })
      for (const row of recordings) {
        await trx('recordings').where({ recording_id: row.recording_id }).update(rebasedRecordingPaths({ row, paths }))
      }
      for (const row of libraryItems) {
        await trx('library_items').where({ rating_key: row.rating_key, part_id: row.part_id }).update({ file_path: rebased({ filePath: row.file_path, paths }) })
      }
      if (!folderExists) return
      await renameFolder({ fsApi, paths })
      moved = true
    })
  } catch (err) {
    if (moved) await fsApi.rename(paths.to, paths.from).catch(() => { err.message = `${err.message}; the folder is still at ${paths.to}` })
    throw err
  }
  return { recordings, moved }
}

export const keepShowFolder = async ({ showId, database = db }) => {
  const show = await database('shows').where({ id: showId }).first()
  if (!show) return null
  await database('shows').where({ id: showId }).update({ kept_folder: show.dest_folder })
  return { kept: show.dest_folder }
}

export const keptFolderPatchOf = ({ show, patch }) => (patch.dest_folder !== undefined && patch.dest_folder !== show?.dest_folder
  ? { kept_folder: patch.dest_folder }
  : {})

export const folderFixError = (code, message) => Object.assign(new Error(message), { code })

const lookedUpIdentityOf = async ({ show, database, identityFor }) => {
  if (UNPICKED_STATES.has(show.identity_state)) return null
  const match = await Promise.resolve()
    .then(async () => identityFor({ title: show.show_pattern, channelName: await channelNameOfShow({ showId: show.id, database }) }))
    .catch(() => null)
  return match?.state === 'choose' ? null : match?.identity ?? null
}

const otherVideosIn = async ({ fsApi, folder, recordings }) => {
  const recorded = new Set(recordings.map((row) => row.file_path))
  const files = await filesUnder({ fsApi, folder, depth: MAX_FOLDER_DEPTH }).catch(() => [])
  return files.filter((file) => isVideo(file) && !recorded.has(file)).length
}

const filesUnder = async ({ fsApi, folder, depth }) => {
  const entries = await fsApi.readdir(folder, { withFileTypes: true }).catch(() => [])
  const files = []
  for (const entry of entries) {
    const filePath = path.join(folder, entry.name)
    if (entry.isDirectory() && depth > 0) files.push(...await filesUnder({ fsApi, folder: filePath, depth: depth - 1 }))
    else if (entry.isFile()) files.push(filePath)
  }
  return files
}

const renameFolder = async ({ fsApi, paths }) => {
  try {
    await fsApi.rename(paths.from, paths.to)
  } catch (err) {
    if (err.code === 'EXDEV') throw folderFixError('cross-device', `${paths.from} is on a different drive from the TV folder, so Freetvarr cannot rename it.`)
    if (err.code === 'ENOTEMPTY' || err.code === 'EEXIST') throw folderFixError('target-exists', `A folder called ${path.basename(paths.to)} already exists.`)
    throw err
  }
}

const folderPathsOf = ({ mediaRoot, from, to }) => ({ from: path.join(mediaRoot, from), to: path.join(mediaRoot, to) })

const rebased = ({ filePath, paths }) => `${paths.to}${filePath.slice(paths.from.length)}`

const rebasedRecordingPaths = ({ row, paths }) => ({
  file_path: rebased({ filePath: row.file_path, paths }),
  ...(isUnder({ filePath: row.ad_backup_path, folder: paths.from }) ? { ad_backup_path: rebased({ filePath: row.ad_backup_path, paths }) } : {}),
})

const isUnder = ({ filePath, folder }) => Boolean(filePath) && filePath.startsWith(`${folder}${path.sep}`)

const recordingsUnder = async ({ database, folder }) => (await database('recordings').whereNotNull('file_path').select('recording_id', 'file_path', 'ad_backup_path'))
  .filter((row) => isUnder({ filePath: row.file_path, folder }))

const libraryItemsUnder = async ({ database, folder }) => (await database('library_items').whereNotNull('file_path').select('rating_key', 'part_id', 'file_path', 'manager'))
  .filter((row) => isUnder({ filePath: row.file_path, folder }))

const managedFolderError = (name) => folderFixError('managed', `${name} also saves episodes in this folder. Rename the series in ${name} instead, so ${name} keeps finding its files.`)

const isKeptFolder = (show) => Boolean(show.kept_folder) && show.kept_folder === show.dest_folder

const managersIn = ({ libraryItems, settings }) => {
  const addressed = addressedAppsOf(settings)
  const linked = libraryItems.filter((row) => row.manager)
  return {
    managed: linked.find((row) => addressed.includes(row.manager)),
    unset: linked.find((row) => !addressed.includes(row.manager)),
  }
}

const managerNameOf = (manager) => ({ sonarr: 'Sonarr', radarr: 'Radarr' }[manager] || 'Another app')

const isPlainFolderName = (name) => typeof name === 'string'
  && name.trim() === name
  && name !== ''
  && name !== '.'
  && name !== '..'
  && !/[\\/]/.test(name)

const MAX_FOLDER_DEPTH = 3
const UNPICKED_STATES = new Set(['choose', 'declined'])

const exists = ({ fsApi, filePath }) => fsApi.access(filePath).then(() => true, () => false)
