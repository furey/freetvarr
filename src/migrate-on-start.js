import fs from 'node:fs/promises'
import knexFactory from 'knex'
import knexConfig from '../knexfile.js'
import { migrateWithSnapshot } from './database-snapshots.js'

const { version: appVersion } = JSON.parse(await fs.readFile(new URL('../package.json', import.meta.url), 'utf8'))
const database = knexFactory(knexConfig)

const migrateToLatest = async () => {
  const [batch, names] = await database.migrate.latest()
  const outcome = names.length ? `batch ${batch} ran ${names.length} database change${names.length === 1 ? '' : 's'}` : 'database is up to date'
  console.log(`[entrypoint] ${outcome}.`)
}

try {
  await migrateWithSnapshot({
    dbPath: knexConfig.connection.filename,
    migrationsDir: knexConfig.migrations.directory,
    appVersion,
    migrate: migrateToLatest,
  })
} catch (err) {
  console.error(`[entrypoint] database update failed: ${err.stack ?? err.message}`)
  process.exitCode = 1
} finally {
  await database.destroy()
}
