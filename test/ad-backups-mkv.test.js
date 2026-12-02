import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const tmpDir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-ad-backups-mkv-')))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { db } = await import('../src/db.js')
const {
  adBackupPathOf,
  containerExtOf,
  movedBackupPathOf,
  processRecordingAds,
  pruneCutOriginals,
  recoverInterruptedCuts,
  restoreOriginal,
  restoreTargetOf,
} = await import('../src/commercials.js')
const { deletionTargets } = await import('../src/library-delete.js')

const ORIGINAL = 'intro|AD|part one'
const RECORDING_ID = 'rec-mkv'
let folder
let tsPath
let mkvPath

before(async () => {
  await db.migrate.latest()
})

after(async () => {
  await db.destroy()
  await fs.rm(tmpDir, { recursive: true, force: true })
})

beforeEach(async () => {
  folder = path.join(tmpDir, `tv-${Date.now()}-${Math.random().toString(16).slice(2)}`, 'The Block', 'Season 22')
  await fs.mkdir(folder, { recursive: true })
  tsPath = path.join(folder, 'The Block - S22E35.ts')
  mkvPath = path.join(folder, 'The Block - S22E35.mkv')
  await db('recordings').delete()
})

const read = (file) => fs.readFile(file, 'utf8')
const exists = (file) => fs.access(file).then(() => true, () => false)
const row = () => db('recordings').where({ recording_id: RECORDING_ID }).first()

const cutThenSaveAsMkv = async () => {
  await fs.writeFile(`${tsPath}.orig`, ORIGINAL)
  await fs.writeFile(mkvPath, 'intro|part one (mkv)')
  await db('recordings').insert({
    recording_id: RECORDING_ID,
    title: 'The Block',
    status: 'done',
    file_path: mkvPath,
    ad_status: 'cut',
    ad_breaks_json: JSON.stringify([{ start: 10, end: 20 }]),
    ad_cut_at: '2026-12-01 10:00:00',
    ad_backup_saved_at: '2026-12-01 10:00:00',
    ad_backup_uncut: true,
    ad_backup_path: `${tsPath}.orig`,
    remux_status: 'done',
    remuxed_at: '2026-12-01 10:05:00',
  })
}

test('adBackupPathOf: uses the stored backup path, or the file path plus .orig for older rows', () => {
  assert.equal(adBackupPathOf({ file_path: '/tv/a.mkv', ad_backup_path: '/tv/a.ts.orig' }), '/tv/a.ts.orig')
  assert.equal(adBackupPathOf({ file_path: '/tv/a.ts', ad_backup_path: null }), '/tv/a.ts.orig')
  assert.equal(restoreTargetOf('/tv/a.ts.orig'), '/tv/a.ts')
  assert.equal(movedBackupPathOf({ backupPath: '/tv/a.ts.orig', to: '/films/b.mkv' }), '/films/b.ts.orig')
})

test('restoreOriginal on an MKV puts the .ts back under its own name and deletes the cut MKV', async () => {
  await cutThenSaveAsMkv()
  const result = await restoreOriginal({ recordingId: RECORDING_ID, filePath: mkvPath })
  assert.equal(result.restored, true)
  assert.equal(result.filePath, tsPath)
  assert.equal(await read(tsPath), ORIGINAL)
  assert.equal(await exists(mkvPath), false)
  assert.equal(await exists(`${tsPath}.orig`), false)
  const after = await row()
  assert.equal(after.file_path, tsPath)
  assert.equal(after.ad_backup_path, null)
  assert.equal(after.ad_backup_saved_at, null)
  assert.equal(after.remux_status, null)
  assert.ok(after.remuxed_at)
})

test('pruneCutOriginals deletes the stored .ts.orig of an MKV recording', async () => {
  await cutThenSaveAsMkv()
  await pruneCutOriginals({ nowMs: Date.parse('2027-01-01T00:00:00Z') })
  assert.equal(await exists(`${tsPath}.orig`), false)
  assert.equal(await read(mkvPath), 'intro|part one (mkv)')
  assert.equal((await row()).ad_backup_path, null)
})

test('recoverInterruptedCuts puts the .ts back when the MKV is gone mid-cut', async () => {
  await cutThenSaveAsMkv()
  await fs.rm(mkvPath)
  await db('recordings').where({ recording_id: RECORDING_ID }).update({ ad_status: 'scanning' })
  await recoverInterruptedCuts()
  assert.equal(await read(tsPath), ORIGINAL)
  assert.equal((await row()).file_path, tsPath)
})

test('a new cut of an MKV recording cuts the .ts backup, saves the result as MKV, and keeps the backup', async () => {
  await cutThenSaveAsMkv()
  const converted = []
  const tools = {
    detect: async () => [{ start: 10, end: 20 }],
    cut: async ({ filePath: source, workdir }) => {
      const outPath = path.join(workdir, `out${path.extname(source)}`)
      await fs.writeFile(outPath, (await read(source)).replace('|AD|', '|'))
      return outPath
    },
    convert: async ({ sourcePath, outPath }) => {
      converted.push(path.extname(sourcePath))
      await fs.writeFile(outPath, `${await read(sourcePath)} (mkv)`)
      return { status: 'done' }
    },
  }
  const result = await processRecordingAds({ filePath: mkvPath, mode: 'cut', recordingId: RECORDING_ID, tools })
  assert.equal(result.status, 'cut')
  assert.deepEqual(converted, ['.ts'])
  assert.equal(await read(mkvPath), 'intro|part one (mkv)')
  assert.equal(await read(`${tsPath}.orig`), ORIGINAL)
  assert.equal(await exists(`${mkvPath}.orig`), false)
  assert.equal((await row()).ad_backup_path, `${tsPath}.orig`)
})

test('the first cut of an MKV stores its .mkv.orig backup path', async () => {
  await fs.writeFile(mkvPath, ORIGINAL)
  await db('recordings').insert({ recording_id: RECORDING_ID, title: 'The Block', status: 'done', file_path: mkvPath })
  const tools = {
    detect: async () => [{ start: 10, end: 20 }],
    cut: async ({ workdir }) => {
      const outPath = path.join(workdir, 'out.mkv')
      await fs.writeFile(outPath, 'cut')
      return outPath
    },
  }
  await processRecordingAds({ filePath: mkvPath, mode: 'cut', recordingId: RECORDING_ID, tools })
  assert.equal(await read(`${mkvPath}.orig`), ORIGINAL)
  assert.equal((await row()).ad_backup_path, `${mkvPath}.orig`)
})

test('deletionTargets: deletes the stored backup of an MKV recording', () => {
  const roots = { tv: path.dirname(path.dirname(folder)) }
  const targets = deletionTargets({ file_path: mkvPath, ad_backup_path: `${tsPath}.orig` }, roots)
  assert.deepEqual(targets.sidecars, [mkvPath.replace(/\.mkv$/, '.edl'), `${tsPath}.orig`])
})

test('restoreOriginal refuses when another recording owns the file name of the original', async () => {
  await cutThenSaveAsMkv()
  await fs.writeFile(tsPath, 'another recording')
  await db('recordings').insert({ recording_id: 'rec-other', title: 'The Block', status: 'done', file_path: tsPath })
  const result = await restoreOriginal({ recordingId: RECORDING_ID, filePath: mkvPath })
  assert.equal(result.error, 'taken')
  assert.equal(await read(tsPath), 'another recording')
  assert.equal(await read(`${tsPath}.orig`), ORIGINAL)
  assert.equal(await read(mkvPath), 'intro|part one (mkv)')
  assert.equal((await row()).file_path, mkvPath)
})

test('containerExtOf: a .ts.orig backup is cut as a .ts', () => {
  assert.equal(containerExtOf('/tv/a.ts.orig'), '.ts')
  assert.equal(containerExtOf('/tv/a.mkv'), '.mkv')
  assert.equal(containerExtOf('/tmp/work/original.ts'), '.ts')
})
