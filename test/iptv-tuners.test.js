import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'fs'

import {
  aerialCountedStatus,
  isIptvChannel,
  muxKindsOf,
  normaliseInput,
  serviceMuxesOf,
  withInputKinds,
} from '../src/tvheadend.js'
import { channelSourceOf, holdersByInput, tunerVerdict, upstreamReasonOf } from '../src/live-tv.js'
import { channelCosts, describeTuners } from '../src/tuner-status.js'
import { pickerTagOf } from '../src/web/tuner-status.js'
import { tunerRecordingsOf } from '../src/web/tuner-plan.js'
import { sourceTaggerFor } from '../src/epg.js'

const RECORDED = JSON.parse(readFileSync(new URL('./fixtures/tvh/iptv-streaming.json', import.meta.url), 'utf8'))
const AERIAL_INPUTS = JSON.parse(readFileSync(new URL('./fixtures/tvh/status-inputs.json', import.meta.url), 'utf8'))
const NOW = Date.UTC(2026, 11, 3, 10, 0)
const MIN = 60_000

const SERVICES = serviceMuxesOf({
  services: RECORDED['service-grid'].entries,
  muxKinds: muxKindsOf({ muxes: RECORDED['mux-grid'].entries, networks: RECORDED['network-grid'].entries }),
})
const AERIAL_SERVICE_ID = '141bb5bb144b67c6b821116e41acfeca'
const CUSTOM_ONE_SERVICE_ID = '52920308b8f777f89397a284a243ee30'
const CUSTOM_TWO_SERVICE_ID = '1ba2ed1a539a4d6f72db3fae8ff64550'
const AERIAL_MUX = '177.5MHz in Free-to-air'
const OTHER_AERIAL_MUX = '191.5MHz in Free-to-air'
const CUSTOM_ONE_MUX = 'list.m3u - Custom One in Custom IPTV'
const CUSTOM_TWO_MUX = 'list.m3u - Custom Two in Custom IPTV'
const CHANNELS = [
  { id: 'seven', name: '7', serviceIds: [AERIAL_SERVICE_ID] },
  { id: 'custom-one', name: 'Custom One', serviceIds: [CUSTOM_ONE_SERVICE_ID] },
  { id: 'custom-two', name: 'Custom Two', serviceIds: [CUSTOM_TWO_SERVICE_ID] },
]

const aerialInputsOn = (...muxes) => AERIAL_INPUTS.entries
  .slice(0, muxes.length)
  .map((raw, i) => ({ ...raw, stream: muxes[i] || undefined, subs: muxes[i] ? 1 : 0 }))

const iptvInputsOn = (...muxes) => RECORDED['status-inputs'].entries
  .slice(0, muxes.length)
  .map((raw, i) => ({ ...raw, stream: muxes[i] }))

const classified = (rawInputs) => withInputKinds({
  inputs: holdersByInput({
    inputs: rawInputs.map(normaliseInput),
    subscriptions: RECORDED['status-subscriptions'].entries.map((s) => ({ ...s, title: s.title || '', channel: s.channel || '' })),
  }),
  services: SERVICES,
})

const sourceOf = (channelId) => channelSourceOf({ channel: CHANNELS.find((c) => c.id === channelId), services: SERVICES })

test('muxKindsOf: marks the recorded IPTV muxes by iptv_url and keeps the DVB-T mux aerial', () => {
  assert.deepEqual(SERVICES.get(CUSTOM_ONE_SERVICE_ID), {
    muxId: 'ea1ab686a9ae99c7a9e8dee7ded8ec7a',
    muxName: CUSTOM_ONE_MUX,
    enabled: true,
    serviceType: 1,
    sid: 1,
    iptv: true,
    network: 'Custom IPTV',
    streamLimit: 2,
  })
  assert.equal(SERVICES.get(AERIAL_SERVICE_ID).iptv, false)
  assert.equal(SERVICES.get(AERIAL_SERVICE_ID).muxName, AERIAL_MUX)
})

test('muxKindsOf: an IPTV network with no stream limit reads as 0, and an unknown mux stays aerial', () => {
  const kinds = muxKindsOf({ muxes: RECORDED['mux-grid'].entries, networks: [] })
  assert.equal(kinds.get('ea1ab686a9ae99c7a9e8dee7ded8ec7a').streamLimit, 0)
  assert.deepEqual(serviceMuxesOf({ services: RECORDED['service-grid'].entries }).get(CUSTOM_ONE_SERVICE_ID).iptv, false)
})

test('withInputKinds: the recorded IPTV inputs are IPTV, the HDHomeRun inputs are aerial', () => {
  const inputs = classified([...aerialInputsOn(AERIAL_MUX, null), ...iptvInputsOn(CUSTOM_ONE_MUX, CUSTOM_TWO_MUX)])
  assert.deepEqual(inputs.map((i) => [i.input.replace(/ \(.*\)$/, ''), i.iptv]), [
    ['HDHomeRun DVB-T Tuner #0', false],
    ['HDHomeRun DVB-T Tuner #1', false],
    ['IPTV #1', true],
    ['IPTV #2', true],
  ])
})

test('withInputKinds: an input tuned to an IPTV mux is IPTV even when its name is not the TVHeadend default', () => {
  const [input] = withInputKinds({ inputs: [{ input: 'Custom input', mux: CUSTOM_ONE_MUX, iptv: false }], services: SERVICES })
  assert.equal(input.iptv, true)
})

test('isIptvChannel: follows the first service of the channel', () => {
  assert.equal(isIptvChannel({ serviceIds: [CUSTOM_TWO_SERVICE_ID], services: SERVICES }), true)
  assert.equal(isIptvChannel({ serviceIds: [AERIAL_SERVICE_ID], services: SERVICES }), false)
  assert.equal(isIptvChannel({ serviceIds: [], services: SERVICES }), false)
})

test('aerialCountedStatus: with no hardware tree count, counts only aerial inputs as tuners', () => {
  const inputs = [...aerialInputsOn(AERIAL_MUX, null), ...iptvInputsOn(CUSTOM_ONE_MUX, CUSTOM_TWO_MUX)].map(normaliseInput)
  assert.equal(aerialCountedStatus({ inputs, tunerCount: null, services: SERVICES }).tunerCount, 2)
  assert.equal(aerialCountedStatus({ inputs, tunerCount: 4, services: SERVICES }).tunerCount, 4)
})

test('tunerVerdict: an IPTV channel plays while every aerial tuner is busy', () => {
  const verdict = tunerVerdict({
    channelMux: CUSTOM_TWO_MUX,
    channelSource: sourceOf('custom-two'),
    inputs: classified([...aerialInputsOn(AERIAL_MUX, OTHER_AERIAL_MUX), ...iptvInputsOn(CUSTOM_ONE_MUX)]),
    tunerCount: 2,
    now: NOW,
  })
  assert.deepEqual(verdict, { ok: true, via: 'iptv', conflict: null })
})

test('tunerVerdict: an aerial channel takes a free aerial tuner while IPTV inputs are busy', () => {
  const inputs = classified([...aerialInputsOn(OTHER_AERIAL_MUX, null), ...iptvInputsOn(CUSTOM_ONE_MUX, CUSTOM_TWO_MUX)])
  for (const tunerCount of [2, undefined]) {
    const verdict = tunerVerdict({ channelMux: AERIAL_MUX, channelSource: sourceOf('seven'), inputs, tunerCount, now: NOW })
    assert.equal(verdict.ok, true)
    assert.equal(verdict.via, 'idle')
  }
})

test('tunerVerdict: an aerial channel is refused when every aerial tuner is busy, and only aerial tuners are named', () => {
  const verdict = tunerVerdict({
    channelMux: AERIAL_MUX,
    channelSource: sourceOf('seven'),
    inputs: classified([...aerialInputsOn('a in Free-to-air', 'b in Free-to-air'), ...iptvInputsOn(CUSTOM_ONE_MUX, CUSTOM_TWO_MUX)]),
    tunerCount: 2,
    now: NOW,
  })
  assert.equal(verdict.ok, false)
  assert.equal(verdict.code, 'no-tuner')
  assert.deepEqual(verdict.holders.map((h) => h.mux), ['a in Free-to-air', 'b in Free-to-air'])
})

test('tunerVerdict: mixed holders keep each subscription on its own input', () => {
  const inputs = classified([...aerialInputsOn(OTHER_AERIAL_MUX), ...iptvInputsOn(CUSTOM_ONE_MUX, CUSTOM_TWO_MUX)])
  assert.deepEqual(inputs.map((i) => [i.input.replace(/ \(.*\)$/, ''), i.holders]), [
    ['HDHomeRun DVB-T Tuner #0', []],
    ['IPTV #1', ['HTTP', 'epggrab']],
    ['IPTV #2', ['HTTP']],
  ])
  const iptv = tunerVerdict({ channelMux: CUSTOM_ONE_MUX, channelSource: sourceOf('custom-one'), inputs, tunerCount: 1, now: NOW })
  assert.deepEqual(iptv, { ok: true, via: 'iptv', conflict: null })
  const aerial = tunerVerdict({ channelMux: AERIAL_MUX, channelSource: sourceOf('seven'), inputs, tunerCount: 1, now: NOW })
  assert.equal(aerial.code, 'no-tuner')
  assert.deepEqual(aerial.holders.map((h) => h.mux), [OTHER_AERIAL_MUX])
})

test('tunerVerdict: an IPTV channel is refused when its network uses every stream TVHeadend allows', () => {
  const inputs = classified([...aerialInputsOn(null), ...iptvInputsOn(CUSTOM_ONE_MUX)])
  const atLimit = { ...sourceOf('custom-two'), streamLimit: 1 }
  const verdict = tunerVerdict({ channelMux: CUSTOM_TWO_MUX, channelSource: atLimit, inputs, tunerCount: 1, now: NOW })
  assert.equal(verdict.ok, false)
  assert.equal(verdict.code, 'no-iptv-stream')
  assert.deepEqual(verdict.holders.map((h) => h.tuner), ['IPTV #1'])
  const unlimited = { ...sourceOf('custom-two'), streamLimit: 0 }
  assert.equal(tunerVerdict({ channelMux: CUSTOM_TWO_MUX, channelSource: unlimited, inputs, tunerCount: 1, now: NOW }).ok, true)
})

test('tunerVerdict: an IPTV input left tuned for the guide grabber does not use up the stream limit', () => {
  const [lingering] = withInputKinds({
    inputs: holdersByInput({
      inputs: iptvInputsOn(CUSTOM_ONE_MUX).map((raw) => normaliseInput({ ...raw, subs: 1, weight: 4 })),
      subscriptions: RECORDED['status-subscriptions'].entries.filter((s) => s.title === 'epggrab').map((s) => ({ ...s, channel: '' })),
    }),
    services: SERVICES,
  })
  assert.deepEqual(lingering.holders, ['epggrab'])
  const atLimit = { ...sourceOf('custom-two'), streamLimit: 1 }
  assert.equal(tunerVerdict({ channelMux: CUSTOM_TWO_MUX, channelSource: atLimit, inputs: [lingering], now: NOW }).ok, true)
})

test('upstreamReasonOf: a dropped IPTV stream gets its own reason, an aerial one keeps no-source', () => {
  const dropped = { code: 'no-source' }
  assert.equal(upstreamReasonOf({ err: dropped, plan: { iptv: true } }), 'no-iptv-source')
  assert.equal(upstreamReasonOf({ err: dropped, plan: { iptv: false } }), 'no-source')
  assert.equal(upstreamReasonOf({ err: { code: 'auth' }, plan: { iptv: true } }), 'upstream')
})

test('tunerVerdict: a coming IPTV recording does not warn of an aerial tuner conflict', () => {
  const recordings = [
    { name: 'Custom show', mux: CUSTOM_ONE_MUX, iptv: true, start: NOW + 20 * MIN, end: NOW + 80 * MIN, running: false },
    { name: 'Running', mux: OTHER_AERIAL_MUX, iptv: false, start: NOW - 10 * MIN, end: NOW + 90 * MIN, running: true },
  ]
  const inputs = classified([...aerialInputsOn(OTHER_AERIAL_MUX, null)])
  const verdict = tunerVerdict({ channelMux: AERIAL_MUX, channelSource: sourceOf('seven'), inputs, tunerCount: 2, recordings, now: NOW })
  assert.equal(verdict.conflict, null)
  const aerialSoon = [...recordings, { name: 'The Block', mux: 'c in Free-to-air', iptv: false, start: NOW + 20 * MIN, end: NOW + 80 * MIN, running: false }]
  const clash = tunerVerdict({ channelMux: AERIAL_MUX, channelSource: sourceOf('seven'), inputs, tunerCount: 2, recordings: aerialSoon, now: NOW })
  assert.equal(clash.conflict?.title, 'The Block')
})

test('describeTuners: IPTV inputs are not shown as busy tuners', () => {
  const inputs = classified([...aerialInputsOn(OTHER_AERIAL_MUX, null), ...iptvInputsOn(CUSTOM_ONE_MUX, CUSTOM_TWO_MUX)])
  const report = describeTuners({ inputs, subscriptions: [], tunerCount: null })
  assert.equal(report.total, 1)
  assert.equal(report.inUse, 1)
})

test('channelCosts: IPTV channels need no tuner, and an aerial refusal keeps its reason', () => {
  const inputs = classified([...aerialInputsOn(OTHER_AERIAL_MUX), ...iptvInputsOn(CUSTOM_ONE_MUX)])
  const costs = channelCosts({ channels: CHANNELS, muxes: SERVICES, inputs, tunerCount: 1, now: NOW })
  assert.deepEqual(costs.map((c) => [c.channelId, c.cost, c.reason]), [
    ['seven', 'unavailable', 'no-tuner'],
    ['custom-one', 'no-tuner-needed', null],
    ['custom-two', 'no-tuner-needed', null],
  ])
  const status = { streams: { inUse: 0, max: 2 }, muxSharing: true }
  assert.equal(pickerTagOf({ channel: costs[1], status }).text, 'No tuner needed')
  assert.equal(pickerTagOf({ channel: { cost: 'unavailable', reason: 'no-iptv-stream' }, status }).text, 'Unavailable: all IPTV streams busy')
})

test('tunerRecordingsOf: IPTV recordings take no lane in the tuner plan', () => {
  const tag = sourceTaggerFor({ channels: [{ id: 'seven' }, { id: 'custom-one', iptv: true }] })
  const futureRecordings = [
    { programId: 1, name: 'News', channelId: 'seven', startDate: NOW, endDate: NOW + 30 * MIN },
    { programId: 2, name: 'Custom show', channelId: 'custom-one', startDate: NOW, endDate: NOW + 30 * MIN },
  ].map(tag)
  assert.deepEqual(tunerRecordingsOf({ futureRecordings }).map((r) => r.title), ['News'])
})
