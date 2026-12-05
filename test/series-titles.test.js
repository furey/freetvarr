import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  NOTHING_IN_GUIDE,
  nextAiringFallbackOf,
  seriesTitleBannersOf,
  seriesTitleNoticeTextOf,
  seriesTitleWarningTextOf,
} from '../src/web/series-titles.js'

test('nextAiringFallbackOf: names the other title that has airings when the series has none', () => {
  const series = { guideUpcoming: 0, titleVariants: [{ title: 'Big Brother Australia', upcoming: 6, enabled: false }] }
  assert.equal(nextAiringFallbackOf(series), 'nothing under this title; “Big Brother Australia” has 6 airings')
  const one = { guideUpcoming: 0, titleVariants: [{ title: 'Big Brother Australia', upcoming: 1, enabled: false }] }
  assert.equal(nextAiringFallbackOf(one), 'nothing under this title; “Big Brother Australia” has 1 airing')
})

test('nextAiringFallbackOf: counts several other titles with airings', () => {
  const series = { guideUpcoming: 0, titleVariants: [
    { title: 'Big Brother Australia', upcoming: 2, enabled: false },
    { title: 'Big Brother 2027', upcoming: 1, enabled: false },
  ] }
  assert.equal(nextAiringFallbackOf(series), 'nothing under this title; 2 other titles have airings')
})

test('nextAiringFallbackOf: no other title with airings, or one already on, keeps the plain text', () => {
  assert.equal(nextAiringFallbackOf({ guideUpcoming: 0, titleVariants: [] }), NOTHING_IN_GUIDE)
  assert.equal(nextAiringFallbackOf({ guideUpcoming: 0, titleVariants: [{ title: 'Big Brother Australia', upcoming: 3, enabled: true }] }), NOTHING_IN_GUIDE)
  assert.equal(nextAiringFallbackOf({ guideUpcoming: 0, titleVariants: [{ title: 'Big Brother Australia', upcoming: 0, enabled: false }] }), NOTHING_IN_GUIDE)
})

test('seriesTitleNoticeTextOf: one notice names both titles; several notices give a count', () => {
  assert.equal(seriesTitleNoticeTextOf([]), '')
  assert.equal(
    seriesTitleNoticeTextOf([{ seriesTitle: 'Big Brother', title: 'Big Brother Australia' }]),
    '“Big Brother” now also records “Big Brother Australia”, the guide\'s new title for it. Turn it off in the series.',
  )
  assert.equal(
    seriesTitleNoticeTextOf([{ seriesTitle: 'A', title: 'A Australia' }, { seriesTitle: 'B', title: 'B 2027' }]),
    '2 series now also record a new title from the guide. Turn one off in the series.',
  )
})

test('seriesTitleWarningTextOf: one warning names the series, the other title, and the fix', () => {
  assert.equal(seriesTitleWarningTextOf([]), '')
  assert.equal(
    seriesTitleWarningTextOf([{ seriesTitle: 'Survivor', titles: ['Survivor Australia'] }]),
    '“Survivor” has nothing in the guide, but “Survivor Australia” does. Turn that title on in the series to record it.',
  )
  assert.equal(
    seriesTitleWarningTextOf([{ seriesTitle: 'Big Brother', titles: ['Big Brother Australia', 'Big Brother 2027'] }]),
    '“Big Brother” has nothing in the guide, but “Big Brother Australia” and “Big Brother 2027” do. Turn the right title on in the series to record it.',
  )
  assert.equal(
    seriesTitleWarningTextOf([{ seriesTitle: 'A', titles: ['A Australia'] }, { seriesTitle: 'B', titles: ['B 2027'] }]),
    '2 series have nothing in the guide, but other titles do. Turn the right title on in the series to record it.',
  )
})

test('seriesTitleBannersOf: a warning banner comes before a notice banner, and empty lists give none', () => {
  assert.deepEqual(seriesTitleBannersOf({ notices: [], warnings: [] }), [])
  const banners = seriesTitleBannersOf({
    notices: [{ seriesTitle: 'Big Brother', title: 'Big Brother Australia' }],
    warnings: [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'] }],
  })
  assert.deepEqual(banners.map((banner) => banner.kind), ['warnings', 'notices'])
})

test('nextAiringFallbackOf: a series with airings under its own titles keeps the plain text', () => {
  const series = { guideUpcoming: 2, titleVariants: [{ title: 'Big Brother Australia', upcoming: 6, enabled: false }] }
  assert.equal(nextAiringFallbackOf(series), NOTHING_IN_GUIDE)
})
