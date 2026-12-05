import { test } from 'node:test'
import assert from 'node:assert/strict'

import { NOTHING_IN_GUIDE, nextAiringFallbackOf, seriesTitleNoticeTextOf } from '../src/web/series-titles.js'

test('nextAiringFallbackOf: names the other title that has airings when the series has none', () => {
  const series = { titleVariants: [{ title: 'Big Brother Australia', upcoming: 6, enabled: false }] }
  assert.equal(nextAiringFallbackOf(series), 'nothing under this title; "Big Brother Australia" has 6 airings')
  const one = { titleVariants: [{ title: 'Big Brother Australia', upcoming: 1, enabled: false }] }
  assert.equal(nextAiringFallbackOf(one), 'nothing under this title; "Big Brother Australia" has 1 airing')
})

test('nextAiringFallbackOf: counts several other titles with airings', () => {
  const series = { titleVariants: [
    { title: 'Big Brother Australia', upcoming: 2, enabled: false },
    { title: 'Big Brother 2027', upcoming: 1, enabled: false },
  ] }
  assert.equal(nextAiringFallbackOf(series), 'nothing under this title; 2 other titles have airings')
})

test('nextAiringFallbackOf: no other title with airings, or one already on, keeps the plain text', () => {
  assert.equal(nextAiringFallbackOf({ titleVariants: [] }), NOTHING_IN_GUIDE)
  assert.equal(nextAiringFallbackOf({ titleVariants: [{ title: 'Big Brother Australia', upcoming: 3, enabled: true }] }), NOTHING_IN_GUIDE)
  assert.equal(nextAiringFallbackOf({ titleVariants: [{ title: 'Big Brother Australia', upcoming: 0, enabled: false }] }), NOTHING_IN_GUIDE)
})

test('seriesTitleNoticeTextOf: one notice names both titles; several notices give a count', () => {
  assert.equal(seriesTitleNoticeTextOf([]), '')
  assert.equal(
    seriesTitleNoticeTextOf([{ seriesTitle: 'Big Brother', title: 'Big Brother Australia' }]),
    '"Big Brother" now also records "Big Brother Australia", the guide\'s new title for it. Turn it off in the series.',
  )
  assert.equal(
    seriesTitleNoticeTextOf([{ seriesTitle: 'A', title: 'A Australia' }, { seriesTitle: 'B', title: 'B 2027' }]),
    '2 series now also record a new title from the guide. Turn one off in the series.',
  )
})
