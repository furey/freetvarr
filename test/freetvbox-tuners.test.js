import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'fs'

import {
  aerialCountedStatus,
  boxTunerNetworksOf,
  isBoxTunerChannel,
  muxKindsOf,
  normaliseInput,
  serviceMuxesOf,
  withBoxTunerPool,
} from '../src/tvheadend.js'
import { channelSourceOf, holdersByInput, tunerVerdict, upstreamReasonOf } from '../src/live-tv.js'
import { busyBoxTuners, channelCosts, describeTuners, recordingsForConflicts, tunerUseOf } from '../src/tuner-status.js'
import { tunerRecordingsOf } from '../src/web/tuner-plan.js'
import { sourceTaggerFor } from '../src/epg.js'

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/tvh/${name}.json`, import.meta.url), 'utf8'))
const BOX = fixture('freetvbox')
const CUSTOM = fixture('iptv-streaming')
const AERIAL_INPUTS = fixture('status-inputs')
const NOW = Date.UTC(2026, 11, 17, 10, 0)
const MIN = 60_000

const BOX_SERVICES = serviceMuxesOf({
  services: BOX['service-grid'].entries,
  muxKinds: muxKindsOf({ muxes: BOX['mux-grid'].entries, networks: BOX['network-grid'].entries }),
})
const MIXED_SERVICES = serviceMuxesOf({
  services: [...BOX['service-grid'].entries, ...CUSTOM['service-grid'].entries],
  muxKinds: muxKindsOf({
    muxes: [...BOX['mux-grid'].entries, ...CUSTOM['mux-grid'].entries],
    networks: [...BOX['network-grid'].entries, ...CUSTOM['network-grid'].entries],
  }),
})
const AERIAL_SERVICE_ID = '141bb5bb144b67c6b821116e41acfeca'
const CUSTOM_ONE_SERVICE_ID = '52920308b8f777f89397a284a243ee30'
const AERIAL_MUX = '177.5MHz in Free-to-air'
const CHANNELS = [
  { id: 'seven', name: '7 Sydney', serviceIds: ['svc7sydney'] },
  { id: 'seven-two', name: '7two Sydney', serviceIds: ['svc7twosydney'] },
  { id: 'sbs', name: 'SBS ONE HD', serviceIds: ['svcsbsonehd'] },
  { id: 'nine', name: '9HD Sydney', serviceIds: ['svc9hdsydney'] },
  { id: 'ten', name: '10 HD', serviceIds: ['svc10hd'] },
  { id: 'abc', name: 'ABC TV', serviceIds: ['a6bcec2a4a00293298c7aaf4e6be4112'] },
  { id: 'aerial-seven', name: '7', serviceIds: [AERIAL_SERVICE_ID] },
  { id: 'custom-one', name: 'Custom One', serviceIds: [CUSTOM_ONE_SERVICE_ID] },
]

const channel = (id) => CHANNELS.find((c) => c.id === id)
const subscriptionsOf = (state) => BOX[`status-subscriptions-${state}`].entries
  .map((s) => ({ ...s, title: s.title || '', channel: s.channel || '', client: s.client || '' }))
const rawInputsOf = (state) => BOX[`status-inputs-${state}`].entries.map(normaliseInput)
const boxStatus = ({ state, services = BOX_SERVICES, extraInputs = [], tunerCount = null }) =>
  aerialCountedStatus({ inputs: [...extraInputs, ...rawInputsOf(state)], tunerCount, services })
const muxOf = ({ id, services = BOX_SERVICES }) => services.get(channel(id).serviceIds[0]).muxName
const verdictFor = ({ id, status, subscriptions, services = BOX_SERVICES, recordings = [] }) => tunerVerdict({
  channelMux: muxOf({ id, services }),
  channelSource: channelSourceOf({ channel: channel(id), services }),
  inputs: holdersByInput({ inputs: status.inputs, subscriptions }),
  tunerCount: status.aerialTunerCount,
  recordings,
  now: NOW,
})
const guideGrabOn = (inputs) => inputs.map((i, index) => ({
  id: 100 + index,
  title: 'epggrab',
  channel: '',
  client: '',
  service: `${i.input}/Freetvbox/${i.mux.replace(/ in Freetvbox$/, '')}/Raw PID Subscription`,
}))
const aerialInputsOn = (...muxes) => AERIAL_INPUTS.entries
  .map((raw, i) => normaliseInput({ ...raw, stream: muxes[i] || undefined, subs: muxes[i] ? 1 : 0 }))

test('muxKindsOf: marks Freetvbox muxes by their local mux address, keeping them IPTV', () => {
  assert.deepEqual(BOX_SERVICES.get('svc7sydney'), {
    muxId: 'c0nstructed177500000000000000000a',
    muxName: '177.500 MHz in Freetvbox',
    enabled: true,
    serviceType: 1,
    sid: 1360,
    iptv: true,
    network: 'Freetvbox',
    streamLimit: 4,
    boxTuner: true,
    networkId: 'fac30bca44789d4adc75247c9d6069ef',
  })
  const renamed = muxKindsOf({
    muxes: BOX['mux-grid'].entries.map((m) => ({ ...m, network: 'Lounge box' })),
    networks: BOX['network-grid'].entries.map((n) => ({ ...n, networkname: 'Lounge box' })),
  })
  assert.equal(renamed.get('c0nstructed177500000000000000000a').boxTuner, true)
  assert.equal(isBoxTunerChannel({ serviceIds: ['svc10hd'], services: BOX_SERVICES }), true)
})

test('muxKindsOf: other IPTV muxes and aerial muxes carry no box marker', () => {
  assert.equal(Object.hasOwn(MIXED_SERVICES.get(CUSTOM_ONE_SERVICE_ID), 'boxTuner'), false)
  assert.equal(Object.hasOwn(MIXED_SERVICES.get(AERIAL_SERVICE_ID), 'boxTuner'), false)
  assert.equal(isBoxTunerChannel({ serviceIds: [CUSTOM_ONE_SERVICE_ID], services: MIXED_SERVICES }), false)
})

test('idle box: no input rows, but 4 tuners and none in use', () => {
  const status = boxStatus({ state: 'idle' })
  assert.deepEqual(
    [status.tunerCount, status.aerialTunerCount, status.boxTunerCount, status.inputs.length],
    [4, 0, 4, 0],
  )
  const panel = describeTuners({ inputs: status.inputs, subscriptions: [], tunerCount: status.tunerCount })
  assert.deepEqual([panel.total, panel.inUse, panel.free], [4, 0, 4])
  assert.equal(withBoxTunerPool({ tunerCount: null, inputs: [], services: BOX_SERVICES }), 4)
  assert.equal(verdictFor({ id: 'ten', status, subscriptions: [] }).via, 'idle')
})

test('withBoxTunerPool: counts each box network once and leaves aerial-only counts alone', () => {
  const twoBoxServices = new Map([...BOX_SERVICES, ['copy', { ...BOX_SERVICES.get('svc10hd') }]])
  assert.equal(withBoxTunerPool({ tunerCount: 2, services: twoBoxServices }), 6)
  assert.equal(withBoxTunerPool({ tunerCount: null, services: new Map() }), null)
  assert.equal(withBoxTunerPool({ tunerCount: 2, services: new Map() }), 2)
})

test('one live stream: the row is a box tuner watching 7 Sydney, and its mux is shared', () => {
  const status = boxStatus({ state: 'one-live' })
  const subscriptions = subscriptionsOf('one-live')
  assert.deepEqual([status.inputs[0].iptv, status.inputs[0].boxTuner, status.inputs[0].network], [true, true, 'Freetvbox'])
  const panel = describeTuners({ inputs: status.inputs, subscriptions, tunerCount: status.tunerCount })
  assert.deepEqual([panel.total, panel.inUse, panel.free], [4, 1, 3])
  assert.equal(panel.tuners[0].label, 'Watching 7 Sydney')
  assert.equal(verdictFor({ id: 'seven-two', status, subscriptions }).via, 'shared')
  assert.equal(verdictFor({ id: 'nine', status, subscriptions }).via, 'idle')
})

test('four streams: each row names its own holder although input names repeat', () => {
  const status = boxStatus({ state: 'four-streams' })
  const subscriptions = subscriptionsOf('four-streams')
  const panel = describeTuners({ inputs: status.inputs, subscriptions, tunerCount: status.tunerCount })
  assert.deepEqual(panel.tuners.map((t) => [t.name, t.label]), [
    ['IPTV #1', 'Watching 7 Sydney'],
    ['IPTV #1', 'Recording FTVR-sample-A'],
    ['IPTV #2', 'Watching ABCTV HD'],
    ['IPTV #2', 'Recording FTVR-sample-B'],
  ])
  assert.deepEqual([panel.total, panel.inUse, panel.recording, panel.free], [4, 4, 2, 0])
  assert.deepEqual(holdersByInput({ inputs: status.inputs, subscriptions }).map((i) => i.holders), [
    ['HTTP'], ['DVR: FTVR-sample-A'], ['HTTP'], ['DVR: FTVR-sample-B'],
  ])
})

test('holdersByInput: repeated input names without a network part keep the plain prefix match', () => {
  const inputs = [{ input: 'Tuner A', mux: '177.5MHz', stream: '177.5MHz' }, { input: 'Tuner A', mux: '191.5MHz', stream: '191.5MHz' }]
  const subscriptions = [{ title: 'HTTP', service: 'Tuner A/177.5MHz/Nine' }]
  assert.deepEqual(holdersByInput({ inputs, subscriptions }).map((i) => i.holders), [['HTTP'], ['HTTP']])
})

test('four streams: a fifth channel on a new mux is refused, one on a busy mux shares', () => {
  const status = boxStatus({ state: 'four-streams' })
  const subscriptions = subscriptionsOf('four-streams')
  const refused = verdictFor({ id: 'ten', status, subscriptions })
  assert.equal(refused.ok, false)
  assert.equal(refused.code, 'no-tuner')
  assert.equal(refused.holders.length, 4)
  assert.deepEqual(verdictFor({ id: 'seven-two', status, subscriptions }), { ok: true, via: 'shared', conflict: null })
  const costs = channelCosts({
    channels: CHANNELS.slice(0, 5),
    muxes: BOX_SERVICES,
    inputs: holdersByInput({ inputs: status.inputs, subscriptions }),
    subscriptions,
    tunerCount: status.aerialTunerCount,
    now: NOW,
  })
  const byId = Object.fromEntries(costs.map((c) => [c.channelId, c]))
  assert.deepEqual([byId['seven-two'].cost, byId['seven-two'].sharesWith], ['no-extra-tuner', '7 Sydney'])
  assert.deepEqual([byId.nine.cost, byId.nine.sharesWith], ['no-extra-tuner', '9HD Sydney'])
  assert.deepEqual([byId.ten.cost, byId.ten.reason], ['unavailable', 'no-tuner'])
})

test('same mux: two channels on 177.5 MHz hold one box tuner', () => {
  const status = boxStatus({ state: 'same-mux' })
  const subscriptions = subscriptionsOf('same-mux')
  const panel = describeTuners({ inputs: status.inputs, subscriptions, tunerCount: status.tunerCount })
  assert.deepEqual([panel.total, panel.inUse, panel.free], [4, 1, 3])
  assert.equal(verdictFor({ id: 'seven', status, subscriptions }).via, 'shared')
  assert.equal(verdictFor({ id: 'ten', status, subscriptions }).via, 'idle')
})

test('guide grabbing: rows held only by epggrab are not busy box tuners', () => {
  const status = boxStatus({ state: 'four-streams' })
  const allGrab = guideGrabOn(status.inputs)
  assert.equal(verdictFor({ id: 'ten', status, subscriptions: allGrab }).via, 'idle')
  assert.equal(busyBoxTuners({ inputs: status.inputs, subscriptions: allGrab }).length, 0)
  const panel = describeTuners({ inputs: status.inputs, subscriptions: allGrab, tunerCount: status.tunerCount })
  assert.deepEqual([panel.inUse, panel.free], [0, 4])
  const oneGrab = [...subscriptionsOf('four-streams').filter((s) => !s.service.includes('184.500 MHz')), ...guideGrabOn([status.inputs[3]])]
  assert.equal(verdictFor({ id: 'ten', status, subscriptions: oneGrab }).via, 'idle')
  const busy = describeTuners({ inputs: status.inputs, subscriptions: oneGrab, tunerCount: status.tunerCount })
  assert.deepEqual([busy.inUse, busy.free], [3, 1])
})

test('box recordings: a fifth mux recording soon is a conflict; aerial recordings are not counted', () => {
  const status = boxStatus({ state: 'idle' })
  const soon = (channelId) => ({ name: `Show on ${channelId}`, channelId, startDate: NOW + 10 * MIN, endDate: NOW + 70 * MIN })
  const boxRecordings = recordingsForConflicts(['seven', 'sbs', 'nine', 'abc'].map(soon))
  const costs = (recordings) => Object.fromEntries(channelCosts({
    channels: CHANNELS.slice(0, 6), muxes: BOX_SERVICES, inputs: status.inputs, tunerCount: 0, recordings, now: NOW,
  }).map((c) => [c.channelId, c]))
  assert.equal(costs(boxRecordings).ten.conflict.title, 'Show on seven')
  assert.equal(costs(boxRecordings).seven.conflict, null)
  const aerialOnly = recordingsForConflicts(['aerial-seven', 'aerial-seven'].map(soon))
  assert.equal(costs(aerialOnly).ten.conflict, null)
})

test('mixed HDHomeRun and box: the pools stay separate', () => {
  const busyAerial = aerialInputsOn(AERIAL_MUX.replace('177.5', '191.5'), AERIAL_MUX.replace('177.5', '219.5'))
  const boxIdle = aerialCountedStatus({ inputs: busyAerial, tunerCount: 2, services: MIXED_SERVICES })
  assert.deepEqual([boxIdle.tunerCount, boxIdle.aerialTunerCount, boxIdle.boxTunerCount], [6, 2, 4])
  const aerialRefused = verdictFor({ id: 'aerial-seven', status: boxIdle, subscriptions: [], services: MIXED_SERVICES })
  assert.equal(aerialRefused.code, 'no-tuner')
  assert.equal(aerialRefused.holders.length, 2)
  assert.equal(verdictFor({ id: 'ten', status: boxIdle, subscriptions: [], services: MIXED_SERVICES }).via, 'idle')
  const boxFull = boxStatus({ state: 'four-streams', services: MIXED_SERVICES, extraInputs: aerialInputsOn(), tunerCount: 2 })
  const subscriptions = subscriptionsOf('four-streams')
  assert.equal(verdictFor({ id: 'aerial-seven', status: boxFull, subscriptions, services: MIXED_SERVICES }).via, 'idle')
  assert.equal(verdictFor({ id: 'ten', status: boxFull, subscriptions, services: MIXED_SERVICES }).code, 'no-tuner')
  const panel = describeTuners({ inputs: boxFull.inputs, subscriptions, tunerCount: boxFull.tunerCount })
  assert.deepEqual([panel.total, panel.inUse, panel.free], [6, 4, 2])
})

test('generic IPTV: no box marker, no box pool, and the custom-channel wording stays', () => {
  const source = channelSourceOf({ channel: channel('custom-one'), services: MIXED_SERVICES })
  assert.equal(Object.hasOwn(source, 'boxTuner'), false)
  const custom = aerialCountedStatus({ inputs: CUSTOM['status-inputs'].entries.map(normaliseInput), tunerCount: 2, services: MIXED_SERVICES })
  assert.equal(custom.inputs.some((i) => i.boxTuner), false)
  assert.equal(upstreamReasonOf({ err: { code: 'no-source' }, plan: { iptv: true } }), 'no-iptv-source')
  assert.equal(upstreamReasonOf({ err: { code: 'no-source' }, plan: { iptv: true, boxTuner: true } }), 'no-source')
})

test('scheduled timeline: box recordings take a lane, other IPTV recordings do not', () => {
  const tag = sourceTaggerFor({ channels: [{ id: 'ten', iptv: true, boxTuner: true }, { id: 'custom-one', iptv: true }] })
  const futureRecordings = [
    { programId: 1, name: '10 News', channelId: 'ten', startDate: NOW, endDate: NOW + 30 * MIN },
    { programId: 2, name: 'Custom', channelId: 'custom-one', startDate: NOW, endDate: NOW + 30 * MIN },
  ].map(tag)
  assert.deepEqual(tunerRecordingsOf({ futureRecordings }).map((r) => r.title), ['10 News'])
})

test('boxTunerNetworksOf: names each box network with its stream limit', () => {
  assert.deepEqual(boxTunerNetworksOf({ muxes: BOX['mux-grid'].entries, networks: BOX['network-grid'].entries }), [
    { name: 'Freetvbox', tuners: 4 },
  ])
  assert.deepEqual(boxTunerNetworksOf({ muxes: CUSTOM['mux-grid'].entries, networks: CUSTOM['network-grid'].entries }), [])
})

test('box limit: a missing or zero max_streams falls back to 4 box tuners, and a fifth mux is still refused', () => {
  for (const networks of [[], BOX['network-grid'].entries.map((n) => ({ ...n, max_streams: 0 }))]) {
    const services = serviceMuxesOf({ services: BOX['service-grid'].entries, muxKinds: muxKindsOf({ muxes: BOX['mux-grid'].entries, networks }) })
    const status = boxStatus({ state: 'four-streams', services })
    assert.deepEqual([status.boxTunerCount, status.tunerCount], [4, 4])
    assert.equal(verdictFor({ id: 'ten', status, subscriptions: subscriptionsOf('four-streams'), services }).code, 'no-tuner')
    assert.deepEqual(boxTunerNetworksOf({ muxes: BOX['mux-grid'].entries, networks }), [{ name: 'Freetvbox', tuners: 4 }])
  }
  const custom = muxKindsOf({ muxes: CUSTOM['mux-grid'].entries, networks: [] })
  assert.equal([...custom.values()].find((k) => k.iptv).streamLimit, 0)
})

test('tunerUseOf: reads subscriptions only when a box pool exists', async () => {
  let reads = 0
  const readSubscriptions = async () => {
    reads += 1
    return subscriptionsOf('four-streams')
  }
  const aerial = aerialCountedStatus({ inputs: aerialInputsOn(AERIAL_MUX), tunerCount: 2, services: new Map() })
  assert.deepEqual(await tunerUseOf({ status: aerial, readSubscriptions }), { inUse: 1, total: 2 })
  assert.equal(reads, 0)
  assert.deepEqual(await tunerUseOf({ status: boxStatus({ state: 'four-streams' }), readSubscriptions }), { inUse: 4, total: 4 })
  assert.equal(reads, 1)
})
