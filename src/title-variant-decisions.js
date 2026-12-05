import { db } from './db.js'
import { showKeyOf } from './web/show-key.js'

export const OFF_BY_OWNER = 'off'
export const TURNED_ON_AUTOMATICALLY = 'auto'
export const NOTICE_DAYS = 14

export const decisionKeyOf = ({ seriesTitle, title }) => `${showKeyOf(seriesTitle)}|${titleKeyOf(title)}`

export const decisionOf = ({ decisions = new Map(), seriesTitle, title }) =>
  decisions.get(decisionKeyOf({ seriesTitle, title }))?.decision ?? null

export const loadTitleVariantDecisions = async ({ database = db } = {}) => new Map(
  (await database('series_title_variant_decisions').select('series_key', 'title_key', 'decision'))
    .map((row) => [`${row.series_key}|${row.title_key}`, { decision: row.decision }]),
)

export const recordOwnerTitleChoice = async ({ seriesTitle, title, enabled, database = db }) => {
  if (enabled) {
    await database('series_title_variant_decisions').where(keyColumnsOf({ seriesTitle, title })).delete()
    return
  }
  await saveDecision({ seriesTitle, title, decision: OFF_BY_OWNER, database })
}

export const recordAutomaticTitle = ({ seriesTitle, title, database = db }) => database.transaction(async (trx) => {
  const known = await trx('series_title_variant_decisions').where(keyColumnsOf({ seriesTitle, title })).first('decision')
  if (known?.decision === OFF_BY_OWNER) return false
  await saveDecision({ seriesTitle, title, decision: TURNED_ON_AUTOMATICALLY, database: trx })
  return true
})

export const withTitleLock = (task) => {
  const run = titleLock.then(task, task)
  titleLock = run.catch(() => {})
  return run
}

export const listTitleNotices = async ({ database = db, nowMs = Date.now() } = {}) => {
  const rows = await database('series_title_variant_decisions')
    .where({ decision: TURNED_ON_AUTOMATICALLY, notice_hidden: false })
    .orderBy('decided_at', 'desc')
    .select('series_title', 'title', 'decided_at')
  return rows
    .filter((row) => nowMs - parseDbTime(row.decided_at) < NOTICE_DAYS * DAY_MS)
    .map((row) => ({ seriesTitle: row.series_title, title: row.title }))
}

export const hideTitleNotices = ({ database = db } = {}) => database('series_title_variant_decisions')
  .where({ decision: TURNED_ON_AUTOMATICALLY })
  .update({ notice_hidden: true })

const saveDecision = ({ seriesTitle, title, decision, database }) => database('series_title_variant_decisions')
  .insert({
    ...keyColumnsOf({ seriesTitle, title }),
    series_title: seriesTitle,
    title,
    decision,
    notice_hidden: false,
    decided_at: new Date(),
  })
  .onConflict(['series_key', 'title_key'])
  .merge()

const keyColumnsOf = ({ seriesTitle, title }) => ({ series_key: showKeyOf(seriesTitle), title_key: titleKeyOf(title) })

const titleKeyOf = (title) => String(title ?? '').trim().toLowerCase()

const parseDbTime = (value) => {
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'number') return value
  const text = String(value || '')
  return Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text) ? `${text.replace(' ', 'T')}Z` : text)
}

let titleLock = Promise.resolve()

const DAY_MS = 24 * 60 * 60 * 1000
