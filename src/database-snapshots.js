import fs from 'node:fs/promises'
import path from 'node:path'
import Database from 'better-sqlite3'

export const migrateWithSnapshot = async ({
  dbPath,
  migrationsDir,
  appVersion,
  migrate,
  log = console.log,
  warn = console.warn,
  now = () => new Date(),
  statfs = fs.statfs,
}) => {
  const plan = await pendingMigrationsOf({ dbPath, migrationsDir }).catch((err) => {
    warn(`${LOG_PREFIX} could not read the applied database changes, so no snapshot was taken: ${err.message}`)
    return NOTHING_PENDING
  })
  if (!plan.pending.length) return migrate()
  const onCopy = ({ bytes, toPath }) => log(`${LOG_PREFIX} copying the database (${formatBytes(bytes)}) to ${path.relative(path.dirname(dbPath), toPath)}`)
  const snapshot = await takeSnapshot({ dbPath, fromId: plan.lastApplied, toVersion: appVersion, at: now(), statfs, onCopy })
    .catch((error) => ({ status: 'failed', error }))
  reportSnapshot({ snapshot, pending: plan.pending, log, warn })
  try {
    await migrate()
  } catch (err) {
    if (snapshot.path) restoreHintOf({ dbPath, snapshotPath: snapshot.path }).forEach((line) => warn(line))
    throw err
  }
  await pruneSnapshots({ dbPath }).catch((err) => warn(`${LOG_PREFIX} could not remove old database snapshots: ${err.message}`))
}

export const pendingMigrationsOf = async ({ dbPath, migrationsDir }) => {
  const applied = appliedMigrationsOf(dbPath)
  if (!applied.length) return NOTHING_PENDING
  const done = new Set(applied)
  const pending = (await migrationFilesOf(migrationsDir)).filter((name) => !done.has(name))
  return { lastApplied: migrationIdOf(applied.toSorted().at(-1)), pending }
}

export const takeSnapshot = async ({ dbPath, fromId, toVersion, at = new Date(), statfs = fs.statfs, onCopy = () => {} }) => {
  const key = snapshotKeyOf({ fromId, toVersion })
  const [newest] = await listSnapshots({ dbPath })
  if (isReusable({ snapshot: newest, key, at })) return { status: 'reused', path: newest.path }
  const room = await roomForSnapshot({ dbPath, statfs })
  if (!room.enough) return { status: 'no-room', ...room }
  const finalPath = path.join(snapshotFolderOf(dbPath), `${path.basename(dbPath)}.${key}-${stampOf(at)}`)
  const partialPath = `${finalPath}${PARTIAL_SUFFIX}`
  try {
    await fs.mkdir(snapshotFolderOf(dbPath), { recursive: true, mode: OWNER_ONLY_FOLDER })
    onCopy({ bytes: room.databaseBytes, toPath: finalPath })
    await backUpOnline({ dbPath, toPath: partialPath })
    await fs.chmod(partialPath, OWNER_READ_WRITE)
    await fs.rename(partialPath, finalPath)
    return { status: 'taken', path: finalPath }
  } catch (err) {
    await fs.rm(partialPath, { force: true }).catch(() => {})
    return { status: 'failed', error: err }
  }
}

export const pruneSnapshots = async ({ dbPath, keep = KEEP_SNAPSHOTS }) => {
  const extra = (await listSnapshots({ dbPath })).slice(keep).map((snapshot) => snapshot.path)
  const unfinished = await unfinishedCopiesOf(dbPath)
  await Promise.all([...extra, ...unfinished].map((file) => fs.rm(file, { force: true })))
  return [...extra, ...unfinished].map((file) => path.basename(file))
}

export const listSnapshots = async ({ dbPath }) => {
  const folder = snapshotFolderOf(dbPath)
  const files = await fs.readdir(folder).catch((err) => {
    if (err.code === 'ENOENT') return []
    throw err
  })
  return files
    .map((file) => parseSnapshotName({ dbPath, file }))
    .filter(Boolean)
    .map((snapshot) => ({ ...snapshot, path: path.join(folder, snapshot.file) }))
    .sort((a, b) => b.stamp.localeCompare(a.stamp))
}

export const latestSnapshotOf = async ({ dbPath }) => {
  const [latest] = await listSnapshots({ dbPath })
  if (!latest) return null
  const { size } = await fs.stat(latest.path)
  return { ...latest, size }
}

export const restoreHintOf = ({ dbPath, snapshotPath }) => {
  const folder = path.dirname(dbPath)
  const name = path.basename(dbPath)
  const relative = path.relative(folder, snapshotPath)
  return [
    `${LOG_PREFIX} the database update failed. A copy of the database from before it is ${snapshotPath}.`,
    `${LOG_PREFIX} to go back: stop Freetvarr, then run these in the folder mounted at ${folder}:`,
    `${LOG_PREFIX}   mv ${name} ${name}.before-restore`,
    `${LOG_PREFIX}   if [ -e ${name}-wal ]; then mv ${name}-wal ${name}.before-restore-wal; fi`,
    `${LOG_PREFIX}   rm -f ${name}-shm`,
    `${LOG_PREFIX}   cp ${relative} ${name}`,
    `${LOG_PREFIX} then set the Freetvarr image to the version you had before (ghcr.io/furey/freetvarr:<version>) and start it.`,
  ]
}

export const snapshotFolderOf = (dbPath) => path.join(path.dirname(dbPath), SNAPSHOT_FOLDER)

export const parseSnapshotName = ({ dbPath, file }) => {
  const match = snapshotPatternOf(path.basename(dbPath)).exec(file)
  if (!match) return null
  const [, fromId, toVersion, stamp] = match
  return { file, fromId, toVersion, stamp, key: snapshotKeyOf({ fromId, toVersion }), takenAt: dateOfStamp(stamp) }
}

const reportSnapshot = ({ snapshot, pending, log, warn }) => {
  const changes = `${pending.length} database change${pending.length === 1 ? '' : 's'}`
  if (snapshot.status === 'taken') return log(`${LOG_PREFIX} saved a copy of the database to ${snapshot.path} before ${changes}.`)
  if (snapshot.status === 'reused') return log(`${LOG_PREFIX} kept the copy of the database at ${snapshot.path} from an earlier try of ${changes}.`)
  if (snapshot.status === 'no-room') {
    return warn(`${LOG_PREFIX} WARNING: no copy of the database before ${changes}: ${formatBytes(snapshot.free)} free, ${formatBytes(snapshot.needed)} needed. Freetvarr updates the database without a copy.`)
  }
  warn(`${LOG_PREFIX} WARNING: no copy of the database before ${changes}: ${snapshot.error.message}. Freetvarr updates the database without a copy.`)
}

const isReusable = ({ snapshot, key, at }) => Boolean(snapshot)
  && snapshot.key === key
  && at.getTime() - snapshot.takenAt.getTime() < REUSE_WINDOW_MS

const unfinishedCopiesOf = async (dbPath) => {
  const folder = snapshotFolderOf(dbPath)
  const files = await fs.readdir(folder).catch((err) => {
    if (err.code === 'ENOENT') return []
    throw err
  })
  return files
    .filter((file) => file.endsWith(PARTIAL_SUFFIX))
    .filter((file) => parseSnapshotName({ dbPath, file: file.slice(0, -PARTIAL_SUFFIX.length) }))
    .map((file) => path.join(folder, file))
}

const appliedMigrationsOf = (dbPath) => {
  let connection
  try {
    connection = new Database(dbPath, { fileMustExist: true })
  } catch (err) {
    if (err.code === 'SQLITE_CANTOPEN') return []
    throw err
  }
  try {
    const table = connection.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'knex_migrations'").get()
    if (!table) return []
    return connection.prepare('SELECT name FROM knex_migrations ORDER BY id').pluck().all()
  } finally {
    connection.close()
  }
}

const migrationFilesOf = async (migrationsDir) => (await fs.readdir(migrationsDir))
  .filter((name) => MIGRATION_FILE.test(name))
  .sort()

const migrationIdOf = (name) => name.match(/^\d+/)?.[0] ?? name.replace(MIGRATION_FILE, '')

const roomForSnapshot = async ({ dbPath, statfs }) => {
  const sizes = await Promise.all(['', '-wal'].map((suffix) => fileSizeOf(`${dbPath}${suffix}`)))
  const databaseBytes = sizes.reduce((sum, size) => sum + size, 0)
  const needed = databaseBytes + SNAPSHOT_MARGIN_BYTES
  const stats = await statfs(path.dirname(dbPath))
  const free = stats.bavail * stats.bsize
  return { enough: free >= needed, free, needed, databaseBytes }
}

const fileSizeOf = async (file) => {
  try {
    return (await fs.stat(file)).size
  } catch (err) {
    if (err.code === 'ENOENT') return 0
    throw err
  }
}

const backUpOnline = async ({ dbPath, toPath }) => {
  const connection = new Database(dbPath, { fileMustExist: true })
  try {
    await connection.backup(toPath)
  } finally {
    connection.close()
  }
}

const snapshotKeyOf = ({ fromId, toVersion }) => `pre-${fromId}-to-${toVersion}`

const snapshotPatternOf = (base) => new RegExp(`^${escapeRegExp(base)}\\.pre-([0-9A-Za-z_]+)-to-([0-9A-Za-z.+-]+?)-(\\d{8}-\\d{6}Z)$`)

const stampOf = (at) => at.toISOString().replace(/[-:]/g, '').replace('T', '-').replace(/\.\d+/, '')

const dateOfStamp = (stamp) => {
  const [, y, mo, d, h, mi, s] = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})Z$/.exec(stamp)
  return new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}Z`)
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const formatBytes = (bytes) => `${Math.ceil(bytes / MEGABYTE)} MB`

const NOTHING_PENDING = { lastApplied: null, pending: [] }
const LOG_PREFIX = '[entrypoint]'
const SNAPSHOT_FOLDER = 'backups'
const PARTIAL_SUFFIX = '.partial'
const KEEP_SNAPSHOTS = 3
const REUSE_WINDOW_MS = 6 * 60 * 60 * 1000
const MEGABYTE = 1024 * 1024
const SNAPSHOT_MARGIN_BYTES = 100 * MEGABYTE
const MIGRATION_FILE = /\.js$/
const OWNER_ONLY_FOLDER = 0o700
const OWNER_READ_WRITE = 0o600
