import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  checkSeriesTitleVariants,
  checkSeriesTitleVariantsQuietly,
  healthWarningsOf,
  hideTitleWarnings,
  homeWarningsOf,
  isEncoreTitle,
  titleVariantPlanOf,
  warningsToKeepOf,
} from '../src/auto-title-variants.js'
import { OFF_BY_OWNER, decisionKeyOf } from '../src/title-variant-decisions.js'
import { joinSeries } from '../src/series.js'

process.env.TZ = 'Australia/Sydney'

const local = (text) => new Date(text).getTime()
const NOW = local('2026-12-05T08:00:00')
const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const TEN_HD = 'ten-hd'
const SEVEN = 'seven'
const ABC = 'abc'

const seriesNamed = (title, { channelId = TEN_HD, variants = [`${title} Australia`], ...overrides } = {}) => ({
  title,
  recording: true,
  titleVariantsEditable: true,
  guideUpcoming: 0,
  autorecs: [{ id: `rule-${title}`, seriesLinkId: `${channelId}|${title.toLowerCase()}`, channelId }],
  titleVariants: variants.map((variant) => ({ title: variant, upcoming: 2, enabled: false })),
  ...overrides,
})

const recorded = ({ title, at, channelId = TEN_HD }) => {
  const startDate = local(at)
  return { autorecId: `rule-${title}`, channelId, startDate, endDate: startDate + HOUR_MS }
}

const airs = ({ title, at, channelId = TEN_HD }) => {
  const start = local(at)
  return { title, channelId, start, end: start + HOUR_MS }
}

const BIG_BROTHER_RECORDINGS = [
  recorded({ title: 'Big Brother', at: '2026-11-29T19:00:00' }),
  recorded({ title: 'Big Brother', at: '2026-11-30T19:30:00' }),
  recorded({ title: 'Big Brother', at: '2026-12-01T19:30:00' }),
  recorded({ title: 'Big Brother', at: '2026-12-02T19:30:00' }),
  recorded({ title: 'Big Brother', at: '2026-12-03T19:30:00' }),
]

const BIG_BROTHER_AUSTRALIA = [
  airs({ title: 'Big Brother Australia', at: '2026-12-06T19:00:00' }),
  airs({ title: 'Big Brother Australia', at: '2026-12-07T19:30:00' }),
  airs({ title: 'Big Brother Australia', at: '2026-12-07T10:00:00' }),
  airs({ title: 'Big Brother Australia', at: '2026-12-08T11:30:00' }),
]

const offByOwner = (seriesTitle, title) => new Map([[decisionKeyOf({ seriesTitle, title }), { decision: OFF_BY_OWNER }]])

const planFor = ({ series, recentRecordings = BIG_BROTHER_RECORDINGS, airings = BIG_BROTHER_AUSTRALIA, decisions = new Map() }) =>
  titleVariantPlanOf({ series: [series], recentRecordings, airings, decisions, nowMs: NOW, country: 'au' })

const NOTHING = { turnOn: [], warnings: [] }

test('must fire: Big Brother (19:30 weekdays, 19:00 Sundays on 10 HD) turns on Big Brother Australia (Sun 19:00, Mon 19:30)', () => {
  assert.deepEqual(planFor({ series: seriesNamed('Big Brother') }), {
    turnOn: [{ seriesTitle: 'Big Brother', seriesLinkIds: ['ten-hd|big brother'], title: 'Big Brother Australia' }],
    warnings: [],
  })
})

test('must not fire: The Chase recorded at 17:00 and The Chase Australia at 16:00 on the same channel gives a warning', () => {
  const plan = planFor({
    series: seriesNamed('The Chase', { channelId: SEVEN }),
    recentRecordings: [recorded({ title: 'The Chase', at: '2026-12-03T17:00:00', channelId: SEVEN })],
    airings: [airs({ title: 'The Chase Australia', at: '2026-12-07T16:00:00', channelId: SEVEN })],
  })
  assert.deepEqual(plan, { turnOn: [], warnings: [{ seriesTitle: 'The Chase', titles: ['The Chase Australia'] }] })
})

test('must not fire: a Survivor finale then Survivor Australia reruns in another slot gives a warning', () => {
  const plan = planFor({
    series: seriesNamed('Survivor'),
    recentRecordings: [recorded({ title: 'Survivor', at: '2026-11-30T19:30:00' })],
    airings: [airs({ title: 'Survivor Australia', at: '2026-12-07T13:00:00' }), airs({ title: 'Survivor Australia', at: '2026-12-08T13:00:00' })],
  })
  assert.deepEqual(plan, { turnOn: [], warnings: [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'] }] })
})

test('must not fire: an Encore title in the same slot gives a warning', () => {
  const plan = planFor({
    series: seriesNamed('Gruen', { channelId: ABC, variants: ['Gruen Encore'] }),
    recentRecordings: [recorded({ title: 'Gruen', at: '2026-12-02T20:30:00', channelId: ABC })],
    airings: [airs({ title: 'Gruen Encore', at: '2026-12-09T20:30:00', channelId: ABC })],
  })
  assert.deepEqual(plan, { turnOn: [], warnings: [{ seriesTitle: 'Gruen', titles: ['Gruen Encore'] }] })
  assert.equal(isEncoreTitle({ title: 'Gruen', candidate: 'Gruen Encore' }), true)
  assert.equal(isEncoreTitle({ title: 'Big Brother', candidate: 'Big Brother Australia' }), false)
})

test('must not fire: the same slot on another channel gives a warning', () => {
  const airings = [airs({ title: 'Big Brother Australia', at: '2026-12-07T19:30:00', channelId: SEVEN })]
  assert.equal(planFor({ series: seriesNamed('Big Brother'), airings }).turnOn.length, 0)
})

test('must not fire: no recording in the last 14 days gives a warning', () => {
  const recentRecordings = [recorded({ title: 'Big Brother', at: '2026-11-10T19:30:00' })]
  const plan = planFor({ series: seriesNamed('Big Brother'), recentRecordings })
  assert.deepEqual(plan, { turnOn: [], warnings: [{ seriesTitle: 'Big Brother', titles: ['Big Brother Australia'] }] })
})

test('must not fire: two other titles with airings give a warning naming both', () => {
  const series = seriesNamed('Big Brother', { variants: ['Big Brother Australia', 'Big Brother 2027'] })
  assert.deepEqual(planFor({ series }), {
    turnOn: [],
    warnings: [{ seriesTitle: 'Big Brother', titles: ['Big Brother Australia', 'Big Brother 2027'] }],
  })
})

test('must not fire: a title offered only by the guide-wide candidate list gives a warning', () => {
  const series = seriesNamed('The Bachelor', { variants: ['Bachelor'] })
  const airings = [airs({ title: 'Bachelor', at: '2026-12-07T19:30:00' })]
  const recentRecordings = [recorded({ title: 'The Bachelor', at: '2026-12-01T19:30:00' })]
  assert.deepEqual(planFor({ series, airings, recentRecordings }), { turnOn: [], warnings: [{ seriesTitle: 'The Bachelor', titles: ['Bachelor'] }] })
})

test('plan: own airings, a title the owner turned off, a paused series, or a hand-edited rule give nothing', () => {
  assert.deepEqual(planFor({ series: seriesNamed('Big Brother', { guideUpcoming: 2 }) }), NOTHING)
  assert.deepEqual(planFor({ series: seriesNamed('Big Brother'), decisions: offByOwner('Big Brother', 'Big Brother Australia') }), NOTHING)
  assert.deepEqual(planFor({ series: seriesNamed('Big Brother', { recording: false }) }), NOTHING)
  assert.deepEqual(planFor({ series: seriesNamed('Big Brother', { titleVariantsEditable: false }) }), NOTHING)
})

const bigBrotherRule = (overrides = {}) => ({
  id: 'rule-Big Brother',
  seriesLinkId: 'ten-hd|big brother',
  name: 'Big Brother',
  channelId: TEN_HD,
  enabled: true,
  titleVariants: [],
  titleEditable: true,
  ...overrides,
})

const seriesFromGuide = ({ airings, rule = bigBrotherRule() }) => joinSeries({ seriesTags: [rule], airings, nowMs: NOW }).series

test('plan with joinSeries: the renamed guide turns the new title on, and once on, the next check does nothing', () => {
  const before = titleVariantPlanOf({ series: seriesFromGuide({ airings: BIG_BROTHER_AUSTRALIA }), recentRecordings: BIG_BROTHER_RECORDINGS, airings: BIG_BROTHER_AUSTRALIA, nowMs: NOW, country: 'au' })
  assert.deepEqual(before.turnOn.map((change) => change.title), ['Big Brother Australia'])
  const after = titleVariantPlanOf({
    series: seriesFromGuide({ airings: BIG_BROTHER_AUSTRALIA, rule: bigBrotherRule({ titleVariants: ['Big Brother Australia'] }) }),
    recentRecordings: BIG_BROTHER_RECORDINGS,
    airings: BIG_BROTHER_AUSTRALIA,
    nowMs: NOW,
    country: 'au',
  })
  assert.deepEqual(after, NOTHING)
})

test('plan with joinSeries: a "Big Brother: Live" airing still counts as the series\' own title', () => {
  const airings = [airs({ title: 'Big Brother: Live', at: '2026-12-06T19:00:00' }), ...BIG_BROTHER_AUSTRALIA]
  const plan = titleVariantPlanOf({ series: seriesFromGuide({ airings }), recentRecordings: BIG_BROTHER_RECORDINGS, airings, nowMs: NOW, country: 'au' })
  assert.deepEqual(plan, NOTHING)
})

const runCheck = ({ series, recentRecordings = BIG_BROTHER_RECORDINGS, airings = BIG_BROTHER_AUSTRALIA, decisions = [new Map()], turnOnTitle, previousWarnings = [], ...overrides }) => {
  const calls = { turnedOn: [], automatic: [], warnings: null, logs: [], decisionReads: 0 }
  const result = checkSeriesTitleVariants({
    loadAirings: async () => airings,
    loadSeries: async () => ({ series, error: null }),
    loadRecordings: async () => recentRecordings,
    loadDecisions: async () => decisions[Math.min(calls.decisionReads++, decisions.length - 1)],
    turnOnTitle: turnOnTitle ?? (async (args) => calls.turnedOn.push(args)),
    loadRules: async () => [],
    recordAutomatic: async (args) => calls.automatic.push(args),
    loadWarnings: async () => previousWarnings,
    saveWarnings: async (warnings) => { calls.warnings = warnings },
    lock: (task) => task(),
    log: { log: (line) => calls.logs.push(line), warn: (line) => calls.logs.push(line) },
    nowMs: NOW,
    country: 'au',
    ...overrides,
  })
  return result.then((value) => ({ result: value, calls }))
}

test('check: turns the title on through the series switch, remembers it as automatic, and logs one line', async () => {
  const { calls } = await runCheck({ series: [seriesNamed('Big Brother')] })
  assert.deepEqual(calls.turnedOn, [{ seriesLinkIds: ['ten-hd|big brother'], variant: 'Big Brother Australia', enabled: true }])
  assert.deepEqual(calls.automatic, [{ seriesTitle: 'Big Brother', title: 'Big Brother Australia' }])
  assert.deepEqual(calls.warnings, [])
  assert.equal(calls.logs.length, 1)
  assert.match(calls.logs[0], /^\[rules\] series "Big Brother" now also records "Big Brother Australia"/)
})

test('check: Survivor with no recent recording while Survivor Australia airs is saved as a warning, not turned on', async () => {
  const { calls } = await runCheck({ series: [seriesNamed('Survivor')], recentRecordings: [] })
  assert.deepEqual(calls.turnedOn, [])
  assert.deepEqual(calls.warnings, [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'], firstSeenAt: NOW, lastSeenAt: NOW, hidden: false, active: true }])
})

test('check: an owner switch off is never undone, also when it comes in after the plan', async () => {
  const before = await runCheck({ series: [seriesNamed('Big Brother')], decisions: [offByOwner('Big Brother', 'Big Brother Australia')] })
  assert.deepEqual(before.calls.turnedOn, [])
  const racing = await runCheck({ series: [seriesNamed('Big Brother')], decisions: [new Map(), offByOwner('Big Brother', 'Big Brother Australia')] })
  assert.deepEqual(racing.calls.turnedOn, [])
  assert.deepEqual(racing.calls.automatic, [])
})

test('check: a failed switch on is logged, not remembered, and saved as a warning', async () => {
  const { calls } = await runCheck({
    series: [seriesNamed('Big Brother')],
    turnOnTitle: async () => { throw new Error('title-not-editable') },
  })
  assert.deepEqual(calls.automatic, [])
  assert.match(calls.logs[0], /could not turn on/)
  assert.deepEqual(calls.warnings.map(({ seriesTitle, titles }) => ({ seriesTitle, titles })), [{ seriesTitle: 'Big Brother', titles: ['Big Brother Australia'] }])
})

test('check: when the series, the recordings, or the guide fail to load, nothing changes', async () => {
  for (const overrides of [
    { loadSeries: async () => ({ series: [], error: 'TVHeadend is not answering' }) },
    { loadRecordings: async () => { throw new Error('no TVHeadend') } },
    { loadAirings: async () => { throw new Error('no guide') } },
  ]) {
    const { result, calls } = await runCheck({ series: [seriesNamed('Big Brother')], ...overrides })
    assert.equal(result, null)
    assert.deepEqual(calls.turnedOn, [])
    assert.equal(calls.warnings, null)
  }
})

test('check: a warning seen before keeps its first-seen time and its hidden state', async () => {
  const earlier = NOW - 3 * DAY_MS
  const { calls } = await runCheck({
    series: [seriesNamed('Survivor')],
    recentRecordings: [],
    previousWarnings: [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'], firstSeenAt: earlier, lastSeenAt: earlier, hidden: true, active: true }],
  })
  assert.deepEqual(calls.warnings, [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'], firstSeenAt: earlier, lastSeenAt: NOW, hidden: true, active: true }])
})

test('warningsToKeepOf: a dropped warning is kept inactive for 14 days, and shows again when it comes back', () => {
  const hidden = { seriesTitle: 'Survivor', titles: ['Survivor Australia'], firstSeenAt: NOW - 2 * DAY_MS, lastSeenAt: NOW - DAY_MS, hidden: true, active: true }
  const kept = warningsToKeepOf({ warnings: [], previous: [hidden], nowMs: NOW })
  assert.deepEqual(kept, [{ ...hidden, active: false }])
  const [back] = warningsToKeepOf({ warnings: [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'] }], previous: kept, nowMs: NOW })
  assert.deepEqual(back, { seriesTitle: 'Survivor', titles: ['Survivor Australia'], firstSeenAt: NOW, lastSeenAt: NOW, hidden: false, active: true })
  assert.deepEqual(warningsToKeepOf({ warnings: [], previous: [{ ...hidden, lastSeenAt: NOW - 15 * DAY_MS }], nowMs: NOW }), [])
})

test('warningsToKeepOf: a warning with a changed title list starts again, shown', () => {
  const previous = [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'], firstSeenAt: NOW - DAY_MS, lastSeenAt: NOW - DAY_MS, hidden: true, active: true }]
  const [changed] = warningsToKeepOf({ warnings: [{ seriesTitle: 'Survivor', titles: ['Survivor Australia', 'Survivor 2027'] }], previous, nowMs: NOW })
  assert.deepEqual(changed, { seriesTitle: 'Survivor', titles: ['Survivor Australia', 'Survivor 2027'], firstSeenAt: NOW, lastSeenAt: NOW, hidden: false, active: true })
})

test('homeWarningsOf and healthWarningsOf: only active warnings the owner did not close, Home for 14 days', () => {
  const warning = (overrides) => ({ seriesTitle: 'Survivor', titles: ['Survivor Australia'], firstSeenAt: NOW - DAY_MS, hidden: false, active: true, ...overrides })
  const shown = [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'] }]
  assert.deepEqual(homeWarningsOf({ warnings: [warning()], nowMs: NOW }), shown)
  assert.deepEqual(homeWarningsOf({ warnings: [warning({ hidden: true })], nowMs: NOW }), [])
  assert.deepEqual(homeWarningsOf({ warnings: [warning({ active: false })], nowMs: NOW }), [])
  assert.deepEqual(homeWarningsOf({ warnings: [warning({ firstSeenAt: NOW - 15 * DAY_MS })], nowMs: NOW }), [])
  assert.deepEqual(healthWarningsOf([warning({ firstSeenAt: NOW - 30 * DAY_MS })]), shown)
  assert.deepEqual(healthWarningsOf([warning({ hidden: true }), warning({ active: false })]), [])
})

const storedWarning = (seriesTitle, titles, overrides = {}) => ({ seriesTitle, titles, firstSeenAt: NOW, hidden: false, active: true, ...overrides })

const hideWith = async ({ stored, shown }) => {
  const saved = []
  const choices = []
  await hideTitleWarnings({
    shown,
    read: async () => stored,
    save: async (key, value) => saved.push([key, JSON.parse(value)]),
    recordChoice: async (choice) => choices.push(choice),
    lock: (task) => task(),
  })
  return { saved, choices }
}

test('hideTitleWarnings: turns off and hides only the warnings Home showed', async () => {
  const survivor = storedWarning('Survivor', ['Survivor Australia'])
  const chase = storedWarning('The Chase', ['The Chase Australia'])
  const { saved, choices } = await hideWith({ stored: [survivor, chase], shown: [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'] }] })
  assert.deepEqual(choices, [{ seriesTitle: 'Survivor', title: 'Survivor Australia', enabled: false }])
  assert.deepEqual(saved, [['series_title_warnings', [{ ...survivor, hidden: true }, chase]]])
})

test('hideTitleWarnings: an inactive warning, a changed title list, or nothing shown changes nothing', async () => {
  const inactive = await hideWith({ stored: [storedWarning('Survivor', ['Survivor Australia'], { active: false })], shown: [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'] }] })
  assert.deepEqual(inactive, { saved: [], choices: [] })
  const changed = await hideWith({ stored: [storedWarning('Survivor', ['Survivor Australia', 'Survivor 2027'])], shown: [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'] }] })
  assert.deepEqual(changed, { saved: [], choices: [] })
  const none = await hideWith({ stored: [storedWarning('Survivor', ['Survivor Australia'])], shown: [] })
  assert.deepEqual(none, { saved: [], choices: [] })
})

test('check: a title already on every rule of the series is not turned on or marked automatic', async () => {
  const { calls } = await runCheck({
    series: [seriesNamed('Big Brother')],
    loadRules: async () => [{ titleVariants: ['Big Brother Australia'] }, { titleVariants: ['big brother australia'] }],
  })
  assert.deepEqual(calls.turnedOn, [])
  assert.deepEqual(calls.automatic, [])
})

test('check: a title on only some rules is still turned on', async () => {
  const { calls } = await runCheck({
    series: [seriesNamed('Big Brother')],
    loadRules: async () => [{ titleVariants: ['Big Brother Australia'] }, { titleVariants: [] }],
  })
  assert.equal(calls.turnedOn.length, 1)
})

test('checkSeriesTitleVariantsQuietly: a check asked for during a run runs once more after it, with the latest guide', async () => {
  const runs = []
  let release
  const held = new Promise((resolve) => { release = resolve })
  const depsFor = (name, wait) => ({
    loadAirings: async () => {
      runs.push(name)
      if (wait) await held
      return []
    },
    loadSeries: async () => ({ series: [], error: null }),
    loadRecordings: async () => [],
    loadDecisions: async () => new Map(),
    loadWarnings: async () => [],
    saveWarnings: async () => {},
  })
  const first = checkSeriesTitleVariantsQuietly(depsFor('first', true))
  checkSeriesTitleVariantsQuietly(depsFor('second'))
  checkSeriesTitleVariantsQuietly(depsFor('latest'))
  release()
  await first
  await new Promise((resolve) => setImmediate(resolve))
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(runs, ['first', 'latest'])
})
