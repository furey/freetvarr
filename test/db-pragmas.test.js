import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { inspect } from 'node:util'

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-pragmas-'))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { db, setSetting } = await import('../src/db.js')

after(async () => {
  await db.destroy()
  await fs.rm(tmpDir, { recursive: true, force: true })
})

const pragmaOf = async (name) => Object.values((await db.raw(`PRAGMA ${name}`))[0])[0]

test('the state database writes through a WAL journal so commits skip the per-write fsync', async () => {
  assert.equal(await pragmaOf('journal_mode'), 'wal')
})

test('the state database syncs at checkpoints, not on every commit', async () => {
  assert.equal(await pragmaOf('synchronous'), 1)
})

test('a failed settings write keeps the value out of the error', async () => {
  await db.schema.createTable('settings', (table) => {
    table.string('key').primary()
    table.text('value')
  })
  await db.raw('PRAGMA query_only = ON')
  const failure = await setSetting('tvh_password', 'HUNTER2-SECRET').then(() => null, (err) => err)
  await db.raw('PRAGMA query_only = OFF')
  assert.match(failure.message, /insert into .settings.*readonly/)
  assert.equal(inspect(failure, { depth: null, showHidden: true }).includes('HUNTER2-SECRET'), false)
})
