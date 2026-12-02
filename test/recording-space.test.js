import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  HD_BYTES_PER_HOUR,
  SD_BYTES_PER_HOUR,
  estimateRates,
  rateFor,
  roomLine,
  roundHoursDown,
  weekNeed,
} from '../src/recording-space.js'

const GB = 1e9
const HOUR = 3600 * 1000
const NOW = Date.parse('2026-12-02T09:00:00Z')

const sample = (channelId, gbPerHour, hours = 1) => ({ channelId, channelName: channelId, size: gbPerHour * hours * GB, durationS: hours * 3600 })

const entry = ({ name = 'News', startH = 1, hours = 1, channelId = 'ch-a', ...rest } = {}) => ({
  name,
  channelId,
  channelName: channelId,
  paddedStartDate: NOW + startH * HOUR,
  paddedEndDate: NOW + (startH + hours) * HOUR,
  enabled: true,
  duplicateOfStart: null,
  ...rest,
})

const flatRates = { byChannel: new Map(), library: 2 * GB }

test('estimateRates: measures each channel as the median size per hour', () => {
  const rates = estimateRates([sample('ch-a', 2), sample('ch-a', 2.4), sample('ch-a', 2.2, 2), sample('ch-b', 3.2), sample('ch-b', 3.4)])
  assert.equal(Math.round(rates.byChannel.get('ch-a') / 1e6), 2200)
  assert.equal(Math.round(rates.byChannel.get('ch-b') / 1e6), 3300)
})

test('estimateRates: ignores implausible files and channels with one sample', () => {
  const rates = estimateRates([sample('ch-a', 0.04), sample('ch-a', 2), sample('ch-b', 3), sample('ch-c', 2.5)])
  assert.equal(rates.byChannel.size, 0)
  assert.equal(Math.round(rates.library / 1e6), 2500)
})

test('rateFor: falls back from channel to library to an HD or SD default', () => {
  const measured = estimateRates([sample('ch-a', 2), sample('ch-a', 2), sample('ch-b', 4)])
  assert.equal(rateFor({ rates: measured, channelId: 'ch-a' }), 2 * GB)
  assert.equal(rateFor({ rates: measured, channelId: 'ch-z' }), 2 * GB)
  const empty = estimateRates([])
  assert.equal(rateFor({ rates: empty, channelName: 'Channel 9 HD' }), HD_BYTES_PER_HOUR)
  assert.equal(rateFor({ rates: empty, channelName: 'Channel 7' }), SD_BYTES_PER_HOUR)
})

test('roundHoursDown: rounds down to steps that grow with the hours', () => {
  assert.deepEqual([0.4, 7.9, 47, 342, 4567].map(roundHoursDown), [0, 7, 45, 340, 4500])
})

test('roomLine: says how many hours of recording fit', () => {
  assert.equal(roomLine({ freeBytes: 500 * GB, bytesPerHour: 2 * GB }), 'Room for about 250 hrs of\u00a0recording.')
  assert.equal(roomLine({ freeBytes: 1 * GB, bytesPerHour: 2 * GB }), 'Room for less than an hour of\u00a0recording.')
})

test('weekNeed: counts padded time for the next 7 days only', () => {
  const upcoming = [
    entry({ hours: 1.5 }),
    entry({ startH: -0.5, hours: 1 }),
    entry({ startH: 8 * 24 }),
    entry({ enabled: false }),
    entry({ duplicateOfStart: NOW }),
  ]
  const need = weekNeed({ upcoming, rates: flatRates, now: NOW, layout: { sameDisk: true, hardlinks: true } })
  assert.equal(need.count, 2)
  assert.equal(need.hours, 2)
  assert.equal(need.bytes, 4 * GB)
})

test('weekNeed: hardlinks on one disk share data, so removal frees nothing', () => {
  const upcoming = [entry({ hours: 2 }), entry({ name: 'Quiz', hours: 1 })]
  const removesAfterImport = (e) => e.name === 'Quiz'
  const need = weekNeed({ upcoming, rates: flatRates, now: NOW, layout: { sameDisk: true, hardlinks: true }, removesAfterImport })
  assert.equal(need.bytes, 6 * GB)
})

test('weekNeed: copies or remux on one disk double until the TVHeadend copy goes', () => {
  const upcoming = [entry({ hours: 2 }), entry({ name: 'Quiz', hours: 1 })]
  const removesAfterImport = (e) => e.name === 'Quiz'
  const copied = weekNeed({ upcoming, rates: flatRates, now: NOW, layout: { sameDisk: true, hardlinks: false }, removesAfterImport })
  assert.equal(copied.bytes, (8 + 2 + 2) * GB)
  const remuxed = weekNeed({ upcoming, rates: flatRates, now: NOW, layout: { sameDisk: true, hardlinks: true, remux: true } })
  assert.equal(remuxed.bytes, 12 * GB)
})

test('weekNeed: a separate library disk keeps only the TVHeadend copy on the recordings disk', () => {
  const upcoming = [entry({ hours: 2 }), entry({ name: 'Quiz', hours: 3 }), entry({ name: 'Quiz', hours: 1 })]
  const removesAfterImport = (e) => e.name === 'Quiz'
  const need = weekNeed({ upcoming, rates: flatRates, now: NOW, layout: { sameDisk: false }, removesAfterImport })
  assert.equal(need.bytes, (4 + 6) * GB)
})

test('weekNeed: an ad cut keeps the original for the retention days on the library disk', () => {
  const upcoming = [entry({ hours: 2 }), entry({ name: 'Quiz', hours: 1 })]
  const cutsAds = (e) => e.name === 'Quiz'
  const shared = weekNeed({ upcoming, rates: flatRates, now: NOW, layout: { sameDisk: true, hardlinks: true }, cutsAds })
  assert.equal(Math.round(shared.bytes / 1e8), 76)
  const apart = weekNeed({ upcoming, rates: flatRates, now: NOW, layout: { sameDisk: false }, cutsAds })
  assert.equal(apart.bytes, 6 * GB)
})
