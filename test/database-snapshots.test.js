import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'

import {
  latestSnapshotOf,
  listSnapshots,
  migrateWithSnapshot,
  pendingMigrationsOf,
  pruneSnapshots,
} from '../src/database-snapshots.js'

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-snapshots-'))

after(() => fs.rm(root, { recursive: true, force: true }))

const plentyOfRoom = async () => ({ bavail: 1e12 / 4096, bsize: 4096 })
const noRoom = async () => ({ bavail: 10, bsize: 4096 })

const setUp = async ({ applied = ['0001_a.js', '0002_b.js'], files = ['0001_a.js', '0002_b.js', '0003_c.js'] } = {}) => {
  const dir = await fs.mkdtemp(path.join(root, 'case-'))
  const migrationsDir = path.join(dir, 'migrations')
  await fs.mkdir(migrationsDir)
  await Promise.all(files.map((name) => fs.writeFile(path.join(migrationsDir, name), '')))
  const dbPath = path.join(dir, 'state.db')
  const connection = new Database(dbPath)
  connection.pragma('journal_mode = WAL')
  connection.exec('CREATE TABLE knex_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, batch INTEGER, migration_time DATETIME)')
  connection.exec('CREATE TABLE marker (value TEXT)')
  connection.prepare("INSERT INTO marker VALUES ('before')").run()
  for (const name of applied) connection.prepare('INSERT INTO knex_migrations (name, batch) VALUES (?, 1)').run(name)
  connection.close()
  return { dir, dbPath, migrationsDir }
}

const quietRun = async (options) => {
  const logs = []
  const warnings = []
  let migrated = 0
  const migrate = options.migrate ?? (async () => {})
  const outcome = await migrateWithSnapshot({
    appVersion: '3.6.0',
    statfs: plentyOfRoom,
    log: (line) => logs.push(line),
    warn: (line) => warnings.push(line),
    ...options,
    migrate: async () => {
      migrated += 1
      await migrate()
    },
  }).then(() => null, (err) => err)
  return { logs, warnings, error: outcome, migrated }
}

const writeSnapshotFile = (dir, name) => fs.writeFile(path.join(dir, 'backups', name), 'x')

test('pending: lists files not yet applied and names the last applied change', async () => {
  const { dbPath, migrationsDir } = await setUp()
  assert.deepEqual(await pendingMigrationsOf({ dbPath, migrationsDir }), { lastApplied: '0002', pending: ['0003_c.js'] })
})

test('pending: nothing is pending when every file is applied, or when the database is new or missing', async () => {
  const current = await setUp({ applied: ['0001_a.js'], files: ['0001_a.js'] })
  assert.deepEqual((await pendingMigrationsOf(current)).pending, [])
  const fresh = await setUp({ applied: [] })
  assert.deepEqual((await pendingMigrationsOf(fresh)).pending, [])
  const missing = { dbPath: path.join(fresh.dir, 'absent.db'), migrationsDir: fresh.migrationsDir }
  assert.deepEqual((await pendingMigrationsOf(missing)).pending, [])
  await assert.rejects(fs.stat(missing.dbPath), { code: 'ENOENT' })
})

test('no pending changes: migrates with no snapshot', async () => {
  const { dir, dbPath, migrationsDir } = await setUp({ applied: ['0001_a.js'], files: ['0001_a.js'] })
  const run = await quietRun({ dbPath, migrationsDir })
  assert.equal(run.error, null)
  assert.equal(run.migrated, 1)
  await assert.rejects(fs.stat(path.join(dir, 'backups')), { code: 'ENOENT' })
})

test('pending changes: takes a readable owner-only snapshot of the database before migrating', async () => {
  const { dbPath, migrationsDir } = await setUp()
  let seenBeforeMigrate = null
  const run = await quietRun({
    dbPath,
    migrationsDir,
    now: () => new Date('2026-12-02T07:05:01Z'),
    migrate: async () => { seenBeforeMigrate = await listSnapshots({ dbPath }) },
  })
  assert.equal(run.error, null)
  assert.equal(seenBeforeMigrate.length, 1)
  const [snapshot] = seenBeforeMigrate
  assert.equal(snapshot.file, 'state.db.pre-0002-to-3.6.0-20261202-070501Z')
  assert.equal((await fs.stat(snapshot.path)).mode & 0o777, 0o600)
  const copy = new Database(snapshot.path, { readonly: true })
  assert.equal(copy.prepare('SELECT value FROM marker').pluck().get(), 'before')
  copy.close()
  assert.match(run.logs[0], /^\[entrypoint\] copying the database \(\d+ MB\) to backups\/state\.db\.pre-0002-to-3\.6\.0-20261202-070501Z$/)
  assert.match(run.logs.join('\n'), /saved a copy of the database to .*state\.db\.pre-0002-to-3\.6\.0-20261202-070501Z before 1 database change\./)
  assert.equal((await latestSnapshotOf({ dbPath })).file, snapshot.file)
})

test('retention: keeps the newest 3 automatic snapshots and ignores other files', async () => {
  const { dir, dbPath, migrationsDir } = await setUp()
  await fs.mkdir(path.join(dir, 'backups'))
  const older = [
    'state.db.pre-0001-to-3.3.0-20260101-000000Z',
    'state.db.pre-0001-to-3.4.0-20260201-000000Z',
    'state.db.pre-0002-to-3.5.0-20260301-000000Z',
  ]
  const others = ['state.db.bak-2026-11-01', 'notes.txt', 'other.db.pre-0001-to-3.3.0-20250101-000000Z']
  await Promise.all([...older, ...others].map((name) => writeSnapshotFile(dir, name)))
  await fs.writeFile(path.join(dir, 'state.db.bak-2026-11-01'), 'owner copy')
  const run = await quietRun({ dbPath, migrationsDir, now: () => new Date('2026-12-02T07:05:01Z') })
  assert.equal(run.error, null)
  const left = (await fs.readdir(path.join(dir, 'backups'))).sort()
  assert.deepEqual(left, [
    ...others,
    'state.db.pre-0001-to-3.4.0-20260201-000000Z',
    'state.db.pre-0002-to-3.5.0-20260301-000000Z',
    'state.db.pre-0002-to-3.6.0-20261202-070501Z',
  ].sort())
  assert.equal(await fs.readFile(path.join(dir, 'state.db.bak-2026-11-01'), 'utf8'), 'owner copy')
  assert.deepEqual(await pruneSnapshots({ dbPath }), [])
})

test('disk space: with too little room it warns, takes no snapshot, and still migrates', async () => {
  const { dir, dbPath, migrationsDir } = await setUp()
  const run = await quietRun({ dbPath, migrationsDir, statfs: noRoom })
  assert.equal(run.error, null)
  assert.equal(run.migrated, 1)
  assert.match(run.warnings.join('\n'), /WARNING: no copy of the database before 1 database change: 1 MB free, \d+ MB needed/)
  assert.deepEqual(await listSnapshots({ dbPath }), [])
  await assert.rejects(fs.stat(path.join(dir, 'backups')), { code: 'ENOENT' })
})

test('snapshot failure: warns, leaves no partial file, and still migrates', async () => {
  const { dir, dbPath, migrationsDir } = await setUp()
  await fs.writeFile(path.join(dir, 'backups'), 'a file where the folder should be')
  const run = await quietRun({ dbPath, migrationsDir })
  assert.equal(run.error, null)
  assert.equal(run.migrated, 1)
  assert.match(run.warnings.join('\n'), /WARNING: no copy of the database before 1 database change/)
})

test('migration failure: logs the restore commands for the snapshot, rethrows, and prunes nothing', async () => {
  const { dir, dbPath, migrationsDir } = await setUp()
  await fs.mkdir(path.join(dir, 'backups'))
  const older = ['state.db.pre-0001-to-3.3.0-20260101-000000Z', 'state.db.pre-0001-to-3.4.0-20260201-000000Z', 'state.db.pre-0002-to-3.5.0-20260301-000000Z']
  await Promise.all(older.map((name) => writeSnapshotFile(dir, name)))
  const run = await quietRun({
    dbPath,
    migrationsDir,
    now: () => new Date('2026-12-02T07:05:01Z'),
    migrate: async () => { throw new Error('no such column: kind') },
  })
  assert.equal(run.error.message, 'no such column: kind')
  const hint = run.warnings.join('\n')
  assert.match(hint, /database update failed/)
  assert.match(hint, /cp backups\/state\.db\.pre-0002-to-3\.6\.0-20261202-070501Z state\.db/)
  assert.match(hint, /mv state\.db state\.db\.before-restore/)
  assert.match(hint, /if \[ -e state\.db-wal \]; then mv state\.db-wal state\.db\.before-restore-wal; fi/)
  assert.match(hint, /rm -f state\.db-shm/)
  assert.equal((await listSnapshots({ dbPath })).length, 4)
})

test('restart after a failed migration: reuses the snapshot from the first try instead of taking another', async () => {
  const { dbPath, migrationsDir } = await setUp()
  const failing = async () => { throw new Error('boom') }
  await quietRun({ dbPath, migrationsDir, now: () => new Date('2026-12-02T07:05:01Z'), migrate: failing })
  const second = await quietRun({ dbPath, migrationsDir, now: () => new Date('2026-12-02T07:06:01Z'), migrate: failing })
  const snapshots = await listSnapshots({ dbPath })
  assert.deepEqual(snapshots.map((snapshot) => snapshot.file), ['state.db.pre-0002-to-3.6.0-20261202-070501Z'])
  assert.match(second.logs.join('\n'), /kept the copy of the database at .*20261202-070501Z from an earlier try/)
  assert.match(second.warnings.join('\n'), /cp backups\/state\.db\.pre-0002-to-3\.6\.0-20261202-070501Z state\.db/)
})

test('restart reuse: a same-key snapshot older than 6 hours is not reused', async () => {
  const { dbPath, migrationsDir } = await setUp()
  const failing = async () => { throw new Error('boom') }
  await quietRun({ dbPath, migrationsDir, now: () => new Date('2026-12-02T07:05:01Z'), migrate: failing })
  const later = await quietRun({ dbPath, migrationsDir, now: () => new Date('2026-12-20T09:00:00Z'), migrate: failing })
  assert.match(later.warnings.join('\n'), /cp backups\/state\.db\.pre-0002-to-3\.6\.0-20261220-090000Z state\.db/)
  assert.equal((await listSnapshots({ dbPath })).length, 2)
})

test('restart reuse: a same-key snapshot that is not the newest is not reused', async () => {
  const { dir, dbPath, migrationsDir } = await setUp()
  await fs.mkdir(path.join(dir, 'backups'))
  await writeSnapshotFile(dir, 'state.db.pre-0002-to-3.6.0-20261202-070000Z')
  await writeSnapshotFile(dir, 'state.db.pre-0001-to-3.7.0-20261202-080000Z')
  const run = await quietRun({ dbPath, migrationsDir, now: () => new Date('2026-12-02T09:00:00Z') })
  assert.equal(run.error, null)
  assert.match(run.logs.join('\n'), /saved a copy of the database to .*20261202-090000Z/)
})

test('retention: removes unfinished .partial copies of automatic snapshots only', async () => {
  const { dir, dbPath, migrationsDir } = await setUp()
  await fs.mkdir(path.join(dir, 'backups'))
  await writeSnapshotFile(dir, 'state.db.pre-0001-to-3.5.0-20261101-000000Z.partial')
  await writeSnapshotFile(dir, 'notes.partial')
  const run = await quietRun({ dbPath, migrationsDir, now: () => new Date('2026-12-02T07:05:01Z') })
  assert.equal(run.error, null)
  assert.deepEqual((await fs.readdir(path.join(dir, 'backups'))).sort(), ['notes.partial', 'state.db.pre-0002-to-3.6.0-20261202-070501Z'])
})
