import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-trailers-'))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { db } = await import('../src/db.js')
const { knownTrailerVideo, trailerCacheOf } = await import('../src/programme-trailers.js')

after(async () => {
  await db.destroy()
  await fs.rm(tmpDir, { recursive: true, force: true })
})

const MIGRATION = '0059_programme_trailers.js'

const hasTable = () => db.schema.hasTable('programme_trailers')

test('migration 0059: adds the trailer cache table, and rollback drops it', async () => {
  await db.migrate.latest()
  assert.equal(await hasTable(), true)
  await db.migrate.down({ name: MIGRATION })
  assert.equal(await hasTable(), false)
  await db.migrate.latest()
  assert.equal(await hasTable(), true)
})

test('the trailer cache round-trips rows, and a known video must match a stored candidate exactly', async () => {
  await db.migrate.latest()
  const cache = trailerCacheOf('programme_trailers')
  await cache.write({ key: 'tmdb:movie:949', found: { candidates: [{ videoId: 'abc_def-123', title: 'Trailer', official: true }] }, expiresAt: 5 })
  await cache.write({ key: 'tmdb:movie:950', found: null, expiresAt: 9, missReason: 'no-trailer' })
  assert.deepEqual(await cache.read('tmdb:movie:950'), { found: null, expiresAt: 9, missReason: 'no-trailer' })
  assert.equal(await knownTrailerVideo('abc_def-123'), true)
  assert.equal(await knownTrailerVideo('abcXdef-123'), false)
  assert.equal(await knownTrailerVideo('zzzzzzzzzzz'), false)
})
