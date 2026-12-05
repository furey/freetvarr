import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  checkSeriesTitleVariants,
  hideTitleWarnings,
  homeWarningsOf,
  titleVariantPlanOf,
  warningsToKeepOf,
} from '../src/auto-title-variants.js'
import { OFF_BY_OWNER, decisionKeyOf } from '../src/title-variant-decisions.js'
import { joinSeries } from '../src/series.js'

const NOW = Date.UTC(2026, 11, 5, 8, 0)
const DAY_MS = 24 * 60 * 60 * 1000

const seriesNamed = (title, overrides = {}) => ({
  title,
  recording: true,
  titleVariantsEditable: true,
  guideUpcoming: 0,
  autorecs: [{ id: `rule-${title}`, seriesLinkId: `ten|${title.toLowerCase()}` }],
  titleVariants: [{ title: `${title} Australia`, upcoming: 6, enabled: false }],
  ...overrides,
})

const recordedDaysAgo = (title, days) => ({ autorecId: `rule-${title}`, endDate: NOW - days * DAY_MS })

const offByOwner = (seriesTitle, title) => new Map([[decisionKeyOf({ seriesTitle, title }), { decision: OFF_BY_OWNER }]])

const planFor = ({ series, recentRecordings = [recordedDaysAgo(series.title, 3)], decisions = new Map() }) =>
  titleVariantPlanOf({ series: [series], recentRecordings, decisions, nowMs: NOW, country: 'au' })

test('plan: a recording series with no own airings and one strict other title turns that title on', () => {
  const plan = planFor({ series: seriesNamed('Big Brother') })
  assert.deepEqual(plan, {
    turnOn: [{ seriesTitle: 'Big Brother', seriesLinkIds: ['ten|big brother'], title: 'Big Brother Australia' }],
    warnings: [],
  })
})

test('plan: own airings in the guide leave the series alone', () => {
  assert.deepEqual(planFor({ series: seriesNamed('Big Brother', { guideUpcoming: 2 }) }), { turnOn: [], warnings: [] })
})

test('plan: a series with no recording in the last 14 days gets a warning, not a switch on', () => {
  const series = seriesNamed('Survivor')
  const plan = planFor({ series, recentRecordings: [recordedDaysAgo('Survivor', 20)] })
  assert.deepEqual(plan, { turnOn: [], warnings: [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'] }] })
})

test('plan: a recording from another rule does not count as recent', () => {
  const plan = planFor({ series: seriesNamed('Survivor'), recentRecordings: [recordedDaysAgo('Big Brother', 1)] })
  assert.equal(plan.turnOn.length, 0)
  assert.equal(plan.warnings.length, 1)
})

test('plan: two other titles with airings give a warning naming both', () => {
  const series = seriesNamed('Big Brother', {
    titleVariants: [
      { title: 'Big Brother Australia', upcoming: 2, enabled: false },
      { title: 'Big Brother 2027', upcoming: 1, enabled: false },
    ],
  })
  assert.deepEqual(planFor({ series }), {
    turnOn: [],
    warnings: [{ seriesTitle: 'Big Brother', titles: ['Big Brother Australia', 'Big Brother 2027'] }],
  })
})

test('plan: a title offered only by the guide-wide candidate list is not turned on automatically', () => {
  const series = seriesNamed('The Bachelor', { titleVariants: [{ title: 'Bachelor', upcoming: 3, enabled: false }] })
  assert.deepEqual(planFor({ series }), { turnOn: [], warnings: [{ seriesTitle: 'The Bachelor', titles: ['Bachelor'] }] })
})

test('plan: a title the owner turned off is never turned on again, and gives no warning', () => {
  const series = seriesNamed('Big Brother')
  assert.deepEqual(planFor({ series, decisions: offByOwner('Big Brother', 'Big Brother Australia') }), { turnOn: [], warnings: [] })
})

test('plan: a paused series or a rule changed in TVHeadend is left alone', () => {
  assert.deepEqual(planFor({ series: seriesNamed('Big Brother', { recording: false }) }), { turnOn: [], warnings: [] })
  assert.deepEqual(planFor({ series: seriesNamed('Big Brother', { titleVariantsEditable: false }) }), { turnOn: [], warnings: [] })
})

test('plan: an other title with no airings, or one already on, gives nothing', () => {
  const quiet = seriesNamed('Big Brother', { titleVariants: [{ title: 'Big Brother Australia', upcoming: 0, enabled: false }] })
  assert.deepEqual(planFor({ series: quiet }), { turnOn: [], warnings: [] })
  const on = seriesNamed('Big Brother', { titleVariants: [{ title: 'Big Brother Australia', upcoming: 4, enabled: true }] })
  assert.deepEqual(planFor({ series: on }), { turnOn: [], warnings: [] })
})

const runCheck = async ({ series, recentRecordings = [], decisions = new Map(), turnOnTitle, previousWarnings = [] }) => {
  const calls = { turnedOn: [], automatic: [], warnings: null, logs: [] }
  const result = await checkSeriesTitleVariants({
    loadSeries: async () => ({ series, error: null }),
    loadRecordings: async () => recentRecordings,
    loadDecisions: async () => decisions,
    turnOnTitle: turnOnTitle ?? (async (args) => calls.turnedOn.push(args)),
    recordAutomatic: async (args) => calls.automatic.push(args),
    loadWarnings: async () => previousWarnings,
    saveWarnings: async (warnings) => { calls.warnings = warnings },
    log: { log: (line) => calls.logs.push(line), warn: (line) => calls.logs.push(line) },
    nowMs: NOW,
    country: 'au',
  })
  return { result, calls }
}

test('check: turns the title on through the series switch, remembers it as automatic, and logs one line', async () => {
  const { calls } = await runCheck({ series: [seriesNamed('Big Brother')], recentRecordings: [recordedDaysAgo('Big Brother', 2)] })
  assert.deepEqual(calls.turnedOn, [{ seriesLinkIds: ['ten|big brother'], variant: 'Big Brother Australia', enabled: true }])
  assert.deepEqual(calls.automatic, [{ seriesTitle: 'Big Brother', title: 'Big Brother Australia' }])
  assert.deepEqual(calls.warnings, [])
  assert.equal(calls.logs.length, 1)
  assert.match(calls.logs[0], /^\[rules\] series "Big Brother" now also records "Big Brother Australia"/)
})

test('check: Survivor with no recent recording while Survivor Australia airs is saved as a warning, not turned on', async () => {
  const { calls } = await runCheck({ series: [seriesNamed('Survivor')], recentRecordings: [recordedDaysAgo('Survivor', 30)] })
  assert.deepEqual(calls.turnedOn, [])
  assert.deepEqual(calls.warnings, [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'], firstSeenAt: NOW, hidden: false }])
})

test('check: an owner switch off is never undone', async () => {
  const { calls } = await runCheck({
    series: [seriesNamed('Big Brother')],
    recentRecordings: [recordedDaysAgo('Big Brother', 1)],
    decisions: offByOwner('Big Brother', 'Big Brother Australia'),
  })
  assert.deepEqual(calls.turnedOn, [])
  assert.deepEqual(calls.automatic, [])
})

test('check: a failed switch on is logged and not remembered as automatic', async () => {
  const { calls } = await runCheck({
    series: [seriesNamed('Big Brother')],
    recentRecordings: [recordedDaysAgo('Big Brother', 1)],
    turnOnTitle: async () => { throw new Error('title-not-editable') },
  })
  assert.deepEqual(calls.automatic, [])
  assert.match(calls.logs[0], /could not turn on/)
})

test('check: a series list that failed to load changes nothing', async () => {
  let saved = false
  const result = await checkSeriesTitleVariants({
    loadSeries: async () => ({ series: [], error: 'TVHeadend is not answering' }),
    saveWarnings: async () => { saved = true },
  })
  assert.equal(result, null)
  assert.equal(saved, false)
})

const guideAiring = ({ title, hours }) => ({ channelId: 'ten', title, start: NOW + hours * 3600_000, end: NOW + (hours + 1) * 3600_000 })

const bigBrotherRule = (overrides = {}) => ({
  id: 'rule-Big Brother',
  seriesLinkId: 'ten|big brother',
  name: 'Big Brother',
  channelId: 'ten',
  enabled: true,
  titleVariants: [],
  titleEditable: true,
  ...overrides,
})

const seriesFromGuide = ({ airings, rule = bigBrotherRule() }) =>
  joinSeries({ seriesTags: [rule], airings, nowMs: NOW }).series

test('plan with joinSeries: a renamed guide turns the new title on, and once on, the next check does nothing', () => {
  const renamed = [guideAiring({ title: 'Big Brother Australia', hours: 3 }), guideAiring({ title: 'Big Brother Australia', hours: 27 })]
  const before = titleVariantPlanOf({ series: seriesFromGuide({ airings: renamed }), recentRecordings: [recordedDaysAgo('Big Brother', 2)], nowMs: NOW, country: 'au' })
  assert.deepEqual(before.turnOn.map((change) => change.title), ['Big Brother Australia'])
  const after = titleVariantPlanOf({
    series: seriesFromGuide({ airings: renamed, rule: bigBrotherRule({ titleVariants: ['Big Brother Australia'] }) }),
    recentRecordings: [recordedDaysAgo('Big Brother', 2)],
    nowMs: NOW,
    country: 'au',
  })
  assert.deepEqual(after, { turnOn: [], warnings: [] })
})

test('plan with joinSeries: a "Big Brother: Live" airing still counts as the series\' own title', () => {
  const airings = [guideAiring({ title: 'Big Brother: Live', hours: 3 }), guideAiring({ title: 'Big Brother Australia', hours: 27 })]
  const plan = titleVariantPlanOf({ series: seriesFromGuide({ airings }), recentRecordings: [recordedDaysAgo('Big Brother', 2)], nowMs: NOW, country: 'au' })
  assert.deepEqual(plan, { turnOn: [], warnings: [] })
})

test('check: a warning seen before keeps its first-seen time and its hidden state', async () => {
  const earlier = NOW - 3 * DAY_MS
  const { calls } = await runCheck({
    series: [seriesNamed('Survivor')],
    previousWarnings: [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'], firstSeenAt: earlier, hidden: true }],
  })
  assert.deepEqual(calls.warnings, [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'], firstSeenAt: earlier, hidden: true }])
})

test('warningsToKeepOf: a warning with a changed title list starts again, shown', () => {
  const previous = [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'], firstSeenAt: NOW - DAY_MS, hidden: true }]
  const kept = warningsToKeepOf({ warnings: [{ seriesTitle: 'Survivor', titles: ['Survivor Australia', 'Survivor 2027'] }], previous, nowMs: NOW })
  assert.deepEqual(kept, [{ seriesTitle: 'Survivor', titles: ['Survivor Australia', 'Survivor 2027'], firstSeenAt: NOW, hidden: false }])
})

test('homeWarningsOf: Home shows a warning until it is hidden or 14 days old', () => {
  const warning = (overrides) => ({ seriesTitle: 'Survivor', titles: ['Survivor Australia'], firstSeenAt: NOW - DAY_MS, hidden: false, ...overrides })
  assert.deepEqual(homeWarningsOf({ warnings: [warning()], nowMs: NOW }), [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'] }])
  assert.deepEqual(homeWarningsOf({ warnings: [warning({ hidden: true })], nowMs: NOW }), [])
  assert.deepEqual(homeWarningsOf({ warnings: [warning({ firstSeenAt: NOW - 15 * DAY_MS })], nowMs: NOW }), [])
})

test('hideTitleWarnings: marks every stored warning hidden', async () => {
  const saved = []
  await hideTitleWarnings({
    read: async () => [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'], firstSeenAt: NOW, hidden: false }],
    save: async (key, value) => saved.push([key, JSON.parse(value)]),
  })
  assert.deepEqual(saved, [['series_title_warnings', [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'], firstSeenAt: NOW, hidden: true }]]])
})
