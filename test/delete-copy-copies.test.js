import { test } from 'node:test'
import assert from 'node:assert/strict'

import { deleteConfirmOf, deleteOutcomeOf } from '../src/web/delete-copy.js'

const GB = 1e9
const show = { title: 'The Block', rule: { paused: false, channels: ['9HD'] } }
const item = (episode, overrides = {}) => ({ recordingId: `e${episode}`, title: 'The Block', episodeTitle: null, season: 22, episode, bytes: 4 * GB, missing: false, ...overrides })
const inTvh = (count) => Array.from({ length: count }, () => ({ deletedFromTvhAt: null }))
const textOf = (line) => [line.title, line.detail, line.path].filter(Boolean).join(' · ')
const sonarrCopy = (patch = {}) => ({ route: 'sonarr', manager: 'sonarr', filePath: '/tv/The Block/Season 22/E41.mkv', bytes: 2.2 * GB, sizeBytes: 2.2 * GB, hardlinked: false, missing: false, outside: false, covers: [], ...patch })

test('deleteConfirmOf: a Sonarr-only episode is deleted through Sonarr, which stops monitoring it', () => {
  const items = [item(34, { recording: false, source: 'plex', copies: [sonarrCopy({ bytes: 2.9 * GB, sizeBytes: 2.9 * GB })] })]
  const copy = deleteConfirmOf({ variant: 'episode', show, preview: { count: 1, bytes: 2.9 * GB, items, unmonitor: true, recycleBin: { sonarr: { on: true, days: 7 } }, sonarrSeries: [{ id: 5, monitored: true }] }, episodes: [{ source: 'plex', deletedFromTvhAt: 'x' }], totalCount: 10 })
  assert.equal(copy.title, 'Delete this episode?')
  assert.equal(copy.deleted.length, 2)
  assert.match(textOf(copy.deleted[0]), /2\.9 GB.*through Sonarr/)
  assert.match(textOf(copy.deleted[1]), /monitoring.*E34.*Sonarr stops/)
  assert.equal(copy.undoText, 'Sonarr keeps the file in its recycle bin for 7\u00a0days.')
  assert.deepEqual(copy.stays.at(-1), { title: 'The rest of The Block in Sonarr', detail: 'New episodes still download' })
  assert.equal(copy.confirmLabel, 'Delete episode')
})

test('deleteConfirmOf: a recording with a Sonarr copy offers Both, Recording, or the Sonarr copy', () => {
  const items = [item(41, { recording: true, bytes: 4.1 * GB, canChoose: true, otherManager: 'sonarr', copies: [sonarrCopy()] })]
  const copy = deleteConfirmOf({ variant: 'episode', show, preview: { count: 1, bytes: 6.3 * GB, items, unmonitor: true, recycleBin: { sonarr: { on: true, days: 7 } } }, episodes: [{ deletedFromTvhAt: null, filePath: '/tv/The Block - S22E41.ts' }], totalCount: 10 })
  assert.deepEqual(copy.chooser.map((option) => option.label), ['Both', 'Recording', 'Sonarr copy'])
  assert.equal(copy.deleted.length, 3)
  assert.match(textOf(copy.deleted[0]), /recording.*4\.1 GB.*The Block - S22E41\.ts/)
  assert.match(textOf(copy.deleted[1]), /TVHeadend/)
  assert.match(textOf(copy.deleted[2]), /Sonarr copy.*2\.2 GB.*through Sonarr.*stops monitoring E41/)
  assert.equal(copy.undoText, 'Sonarr keeps its copy in its recycle bin for 7\u00a0days. The recording cannot be undone.')
  assert.equal(copy.confirmLabel, 'Delete both')
  assert.equal(deleteConfirmOf({ variant: 'episode', show, preview: { count: 1, items }, episodes: [], choice: 'other' }).confirmLabel, 'Delete sonarr copy')
})

test('deleteConfirmOf: an unmanaged file names its path, a hard link frees no space, and a two-episode file says so', () => {
  const disk = { route: 'disk', manager: null, filePath: '/tv/The Block/Season 22/S22 E9.ts', bytes: 0, sizeBytes: 3.1 * GB, hardlinked: true, covers: [{ episode: 9 }, { episode: 10 }] }
  const copy = deleteConfirmOf({ variant: 'episode', show, preview: { count: 1, items: [item(9, { recording: false, copies: [disk] })], recycleBin: {} }, episodes: [], totalCount: 10 })
  assert.equal(copy.title, 'Delete this file?')
  assert.equal(copy.deleted.length, 1)
  assert.match(copy.deleted[0].detail, /3\.1 GB.*E9 and E10/)
  assert.equal(copy.deleted[0].path, '/tv/The Block/Season 22/S22 E9.ts')
  assert.match(copy.notes[0], /from the disk/)
  assert.match(copy.notes[0], /Plex.*next scan/)
  assert.match(copy.notes[1], /frees no space/)
  assert.equal(copy.undoText, "You can't undo this.")
  assert.equal(copy.confirmLabel, 'Delete file')
})

test('deleteConfirmOf: deleting a whole show counts files per source and offers removing the Sonarr series', () => {
  const items = [
    item(1, { copies: [] }),
    item(2, { recording: false, copies: [sonarrCopy({ filePath: '/a' })] }),
    item(3, { recording: false, copies: [sonarrCopy({ filePath: '/b' })] }),
    item(4, { recording: false, copies: [{ route: 'not-connected', manager: 'radarr', filePath: '/c' }] }),
  ]
  const copy = deleteConfirmOf({ variant: 'all', show, preview: { count: 4, items, unmonitor: true, sonarrSeries: [{ id: 5 }] }, episodes: inTvh(1), totalCount: 4, removeSeries: true })
  assert.equal(copy.offersRemoveSeries, true)
  assert.ok(copy.deleted.some((line) => line.title === '2 files from Sonarr'))
  assert.deepEqual(copy.deleted.at(-1), { title: 'The series in Sonarr', detail: 'Sonarr stops downloading new episodes' })
  assert.match(copy.notes.at(-1), /Radarr is not connected/)
})

test('deleteOutcomeOf: names the recycle bin when a copy went to it', () => {
  const outcome = deleteOutcomeOf({
    body: { results: [{ recordingId: 'e1', ok: true, copies: [{ route: 'sonarr', ok: true, recycled: true }] }], plex: {} },
    recycleBin: { sonarr: { on: true, days: 7 } },
  })
  assert.equal(outcome.detail, 'Sonarr keeps it in its recycle bin for 7\u00a0days')
})

test('deleteConfirmOf: a recording Sonarr adopted is one line, deleted through Sonarr, with a note that says why', () => {
  const adopted = sonarrCopy({ recording: true, filePath: '/tv/The Block/Season 22/The Block S22E01.ts', sizeBytes: 3 * GB })
  const items = [item(1, { recording: true, bytes: 0, copies: [adopted] })]
  const copy = deleteConfirmOf({ variant: 'episode', show, preview: { count: 1, bytes: 0, items, unmonitor: true, recycleBin: { sonarr: { on: false } } }, episodes: [{ deletedFromTvhAt: null, filePath: adopted.filePath }], totalCount: 10 })
  assert.equal(copy.deleted.length, 2)
  assert.match(textOf(copy.deleted[0]), /3 GB.*through Sonarr.*stops monitoring E1\b.*The Block S22E01\.ts/)
  assert.match(textOf(copy.deleted[1]), /TVHeadend/)
  assert.deepEqual(copy.notes, ['Sonarr manages this recording, so Freetvarr deletes it through Sonarr.'])
  assert.equal(copy.confirmLabel, 'Delete episode')
})

test('deleteConfirmOf: several recordings, some adopted by Sonarr, list the plain ones and the Sonarr ones apart', () => {
  const adopted = sonarrCopy({ recording: true, sizeBytes: 3 * GB })
  const items = [item(1, { recording: true, bytes: 4 * GB }), item(2, { recording: true, bytes: 0, copies: [adopted] })]
  const copy = deleteConfirmOf({ variant: 'selected', show, preview: { count: 2, items, unmonitor: true }, episodes: inTvh(2), totalCount: 10 })
  assert.deepEqual(copy.deleted.slice(0, 2), [
    { title: 'E1, 4 GB', detail: 'from your library and Plex' },
    { title: '1 recording', detail: '3 GB, deleted through Sonarr, which stops monitoring it', path: '' },
  ])
  assert.deepEqual(copy.notes, ['Sonarr manages this recording, so Freetvarr deletes it through Sonarr.'])
})

test('deleteConfirmOf: a recording Sonarr adopted goes to the recycle bin; only its TVHeadend recording cannot be undone', () => {
  const adopted = sonarrCopy({ recording: true, filePath: '/tv/The Block/Season 22/The Block S22E01.ts', sizeBytes: 3 * GB })
  const items = [item(1, { recording: true, bytes: 0, copies: [adopted] })]
  const preview = { count: 1, bytes: 0, items, unmonitor: true, recycleBin: { sonarr: { on: true, days: 7 } }, sonarrSeries: [{ id: 5, monitored: true }] }
  const inTvheadend = deleteConfirmOf({ variant: 'episode', show, preview, episodes: [{ deletedFromTvhAt: null, filePath: adopted.filePath }], totalCount: 10 })
  assert.equal(inTvheadend.undoText, 'Sonarr keeps the file in its recycle bin for 7\u00a0days. The TVHeadend recording cannot be undone.')
  const goneFromTvheadend = deleteConfirmOf({ variant: 'episode', show, preview, episodes: [{ deletedFromTvhAt: 'x', filePath: adopted.filePath }], totalCount: 10 })
  assert.equal(goneFromTvheadend.undoText, 'Sonarr keeps the file in its recycle bin for 7\u00a0days.')
})

test('deleteConfirmOf: the recycle bin names the copies it does not keep', () => {
  const disk = { route: 'disk', manager: null, filePath: '/tv/x.ts', sizeBytes: GB, covers: [] }
  const items = [item(2, { recording: false, copies: [sonarrCopy(), disk] })]
  const copy = deleteConfirmOf({ variant: 'episode', show, preview: { count: 1, items, recycleBin: { sonarr: { on: true, days: 7 } } }, episodes: [], totalCount: 10 })
  assert.equal(copy.undoText, 'Sonarr keeps the file in its recycle bin for 7\u00a0days. The other file cannot be undone.')
})

test('deleteConfirmOf: new episodes still download only while Sonarr monitors the series', () => {
  const items = [item(34, { recording: false, source: 'plex', copies: [sonarrCopy()] })]
  const staysWith = (sonarrSeries) => deleteConfirmOf({ variant: 'episode', show, preview: { count: 1, items, sonarrSeries }, episodes: [], totalCount: 10 }).stays.at(-1)
  assert.deepEqual(staysWith([{ id: 5, monitored: true }]), { title: 'The rest of The Block in Sonarr', detail: 'New episodes still download' })
  assert.deepEqual(staysWith([{ id: 5, monitored: false }]), { title: 'The rest of The Block in Sonarr', detail: 'Sonarr is not monitoring this series' })
  assert.deepEqual(staysWith([{ id: 5, monitored: null }]), { title: 'The rest of The Block in Sonarr' })
  assert.deepEqual(staysWith(undefined), { title: 'The rest of The Block in Sonarr' })
})

test('deleteConfirmOf: with Sonarr not connected, says the file goes for good and Sonarr may download it again', () => {
  const disk = { route: 'disk', manager: null, uncheckedApps: ['sonarr'], filePath: '/tv/x.mkv', sizeBytes: GB, covers: [] }
  const confirm = (patch) => deleteConfirmOf({ variant: 'episode', show, preview: { count: 1, items: [item(9, { recording: false, copies: [disk] })] }, episodes: [], totalCount: 10, ...patch })
  const single = confirm({})
  assert.deepEqual(single.notes, ['Freetvarr deletes this file from the disk for good. If it came from Sonarr, Sonarr may download it again. To prevent that, first connect Sonarr in Settings → RECORDING → Sonarr and Radarr. Plex removes it at its next scan.'])
  assert.equal(single.confirmLabel, 'Delete file')
  const copies = [{ ...disk, sizeBytes: 0 }, { ...disk, filePath: '/tv/y.mkv', sizeBytes: 0, uncheckedApps: ['sonarr', 'radarr'] }]
  const several = confirm({ variant: 'selected', preview: { count: 2, items: copies.map((copy, i) => item(i, { recording: false, copies: [copy] })) } })
  assert.match(several.notes[0], /^Freetvarr deletes 2 files from the disk for good\. If they came from Sonarr or Radarr, that app may download them again\./)
  assert.equal(JSON.stringify(several).includes('No app manages'), false)
})

test('deleteConfirmOf: a recording of Freetvarr has no warning about Sonarr', () => {
  const copy = deleteConfirmOf({ variant: 'episode', show, preview: { count: 1, items: [item(1, { recording: true, copies: [] })] }, episodes: inTvh(1), totalCount: 10 })
  assert.deepEqual(copy.notes, [])
})
