import assert from 'node:assert/strict'
import test from 'node:test'

import { recheckManagers } from '../src/delete-manager-check.js'

const lookupOf = (byPath, checked = ['sonarr']) => ({
  managerOf: async ({ filePath }) => ({ found: byPath[filePath] ?? null, checked }),
})

const SONARR_ENTRY = { manager: 'sonarr', path: '/tv/A/x.mkv', fileId: 9, itemId: null, seriesId: 3 }

test('recheckManagers: a live Sonarr answer replaces a stale link, and an unlinked file goes back to the disk', async () => {
  const checked = await recheckManagers({
    targets: [{ recordingId: 'plex-1', filePath: '/media/A/x.mkv', manager: null }, { recordingId: 'plex-2', filePath: '/media/B/y.mkv', manager: 'sonarr', managerFileId: 5 }],
    recordingRows: [],
    lookup: lookupOf({ '/media/A/x.mkv': SONARR_ENTRY }),
    kindOfTarget: () => 'episode',
    kindOfRow: () => 'tv',
  })
  assert.deepEqual(checked.targets.map((target) => [target.recordingId, target.manager, target.managerFileId]), [['plex-1', 'sonarr', 9], ['plex-2', null, null]])
  assert.equal(checked.blocked, null)
})

test('recheckManagers: keeps the stored link for an app that is not connected', async () => {
  const checked = await recheckManagers({
    targets: [{ recordingId: 'plex-1', filePath: '/media/A/x.mkv', manager: 'radarr', managerFileId: 5 }],
    recordingRows: [],
    lookup: lookupOf({}, []),
    kindOfTarget: () => 'movie',
    kindOfRow: () => null,
    addressedApps: ['radarr'],
  })
  assert.equal(checked.targets[0].manager, 'radarr')
})

test('recheckManagers: a stored link to an app with no saved address no longer stops the delete', async () => {
  const target = { recordingId: 'plex-1', filePath: '/media/A/x.mkv', manager: 'sonarr', managerFileId: 5, managerSeriesId: 3 }
  const checked = await recheckManagers({
    targets: [target], recordingRows: [], lookup: lookupOf({}, []), kindOfTarget: () => 'movie', kindOfRow: () => null, addressedApps: ['radarr'],
  })
  assert.equal(checked.targets[0].manager, null)
  assert.equal(checked.targets[0].managerSeriesId, null)
  assert.deepEqual(checked.targets[0].uncheckedApps, ['sonarr', 'radarr'])
  assert.equal(target.manager, 'sonarr')
})

test('recheckManagers: a recording Sonarr manages becomes a Sonarr target; one still recording is left to the recording delete', async () => {
  const checked = await recheckManagers({
    targets: [],
    recordingRows: [{ recording_id: 'r1', file_path: '/media/A/x.mkv' }, { recording_id: 'live', file_path: '/media/A/x.mkv' }, { recording_id: 'r2', file_path: '/media/B/z.ts' }],
    lookup: lookupOf({ '/media/A/x.mkv': SONARR_ENTRY }),
    kindOfTarget: () => null,
    kindOfRow: () => 'tv',
    activeIds: new Set(['live']),
  })
  assert.deepEqual(checked.targets.map((target) => [target.recordingId, target.manager, target.recording]), [['r1', 'sonarr', true]])
  assert.deepEqual([...checked.managedRecordingIds], ['r1'])
})

test('recheckManagers: an unreachable app blocks the delete with a plain reason', async () => {
  const checked = await recheckManagers({
    targets: [{ recordingId: 'plex-1', filePath: '/media/A/x.mkv' }],
    recordingRows: [],
    lookup: { managerOf: async () => { throw Object.assign(new Error('Sonarr did not answer (ECONNREFUSED)'), { app: 'sonarr' }) } },
    kindOfTarget: () => 'episode',
    kindOfRow: () => null,
  })
  assert.match(checked.blocked, /nothing was deleted/)
  assert.match(checked.blocked, /Sonarr/)
  assert.match(checked.blocked, /ECONNREFUSED/)
})

test('recheckManagers: names the apps it could not ask about an unlinked file', async () => {
  const uncheckedFor = async ({ kind, checked }) => (await recheckManagers({
    targets: [{ recordingId: 'plex-1', filePath: '/media/A/x.mkv', manager: null }],
    recordingRows: [],
    lookup: lookupOf({}, checked),
    kindOfTarget: () => kind,
    kindOfRow: () => null,
  })).targets[0].uncheckedApps
  assert.deepEqual(await uncheckedFor({ kind: 'episode', checked: [] }), ['sonarr'])
  assert.deepEqual(await uncheckedFor({ kind: 'movie', checked: [] }), ['radarr'])
  assert.deepEqual(await uncheckedFor({ kind: 'episode', checked: ['sonarr'] }), [])
  assert.deepEqual(await uncheckedFor({ kind: null, checked: ['radarr'] }), ['sonarr'])
})
