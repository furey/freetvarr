import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-title-decisions-'))
process.env.DB_PATH = path.join(tmpDir, 'state.db')

const { db } = await import('../src/db.js')
const {
  OFF_BY_OWNER,
  TURNED_ON_AUTOMATICALLY,
  decisionOf,
  hideTitleNotices,
  listTitleNotices,
  loadTitleVariantDecisions,
  recordAutomaticTitle,
  recordOwnerTitleChoice,
} = await import('../src/title-variant-decisions.js')

after(async () => {
  await db.destroy()
  await fs.rm(tmpDir, { recursive: true, force: true })
})

const MIGRATION = '0058_series_title_variant_decisions.js'

const hasTable = () => db.schema.hasTable('series_title_variant_decisions')

test('migration 0058: adds the decisions table, and rollback drops it', async () => {
  await db.migrate.latest()
  assert.equal(await hasTable(), true)
  const [done] = await db.migrate.list()
  assert.ok(done.some((migration) => migration.name === MIGRATION))
  await db.migrate.down({ name: MIGRATION })
  assert.equal(await hasTable(), false)
  await db.migrate.latest()
  assert.equal(await hasTable(), true)
})

test('decisions: an owner switch off is remembered, and a later switch on clears it', async () => {
  await db('series_title_variant_decisions').delete()
  await recordOwnerTitleChoice({ seriesTitle: 'Big Brother', title: 'Big Brother Australia', enabled: false })
  let decisions = await loadTitleVariantDecisions()
  assert.equal(decisionOf({ decisions, seriesTitle: 'Big Brother', title: 'big brother australia' }), OFF_BY_OWNER)
  await recordOwnerTitleChoice({ seriesTitle: 'Big Brother', title: 'Big Brother Australia', enabled: true })
  decisions = await loadTitleVariantDecisions()
  assert.equal(decisionOf({ decisions, seriesTitle: 'Big Brother', title: 'Big Brother Australia' }), null)
})

test('decisions: an automatic switch on gives a notice until hidden, and an owner switch off replaces it', async () => {
  await db('series_title_variant_decisions').delete()
  await recordAutomaticTitle({ seriesTitle: 'Big Brother', title: 'Big Brother Australia' })
  const decisions = await loadTitleVariantDecisions()
  assert.equal(decisionOf({ decisions, seriesTitle: 'Big Brother', title: 'Big Brother Australia' }), TURNED_ON_AUTOMATICALLY)
  assert.deepEqual(await listTitleNotices(), [{ seriesTitle: 'Big Brother', title: 'Big Brother Australia' }])
  await hideTitleNotices()
  assert.deepEqual(await listTitleNotices(), [])
  await recordAutomaticTitle({ seriesTitle: 'Survivor', title: 'Survivor Australia' })
  await recordOwnerTitleChoice({ seriesTitle: 'Survivor', title: 'Survivor Australia', enabled: false })
  assert.deepEqual(await listTitleNotices(), [])
  const later = await loadTitleVariantDecisions()
  assert.equal(decisionOf({ decisions: later, seriesTitle: 'Survivor', title: 'Survivor Australia' }), OFF_BY_OWNER)
})

test('decisions: a notice older than 14 days is not shown', async () => {
  await db('series_title_variant_decisions').delete()
  await recordAutomaticTitle({ seriesTitle: 'Big Brother', title: 'Big Brother Australia' })
  const later = Date.now() + 15 * 24 * 60 * 60 * 1000
  assert.deepEqual(await listTitleNotices({ nowMs: later }), [])
})

test('decisions: an automatic mark never replaces an owner switch off', async () => {
  await db('series_title_variant_decisions').delete()
  await recordOwnerTitleChoice({ seriesTitle: 'Big Brother', title: 'Big Brother Australia', enabled: false })
  assert.equal(await recordAutomaticTitle({ seriesTitle: 'Big Brother', title: 'Big Brother Australia' }), false)
  const decisions = await loadTitleVariantDecisions()
  assert.equal(decisionOf({ decisions, seriesTitle: 'Big Brother', title: 'Big Brother Australia' }), OFF_BY_OWNER)
})
