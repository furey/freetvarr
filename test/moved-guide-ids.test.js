import { test, before, after, afterEach } from 'node:test'
import assert from 'node:assert/strict'

import { dvrEntryOf, startAppWith, startFakeTvheadend } from './setup/app-server.js'
import { shownProgrammeFieldsOf } from '../src/web/programme-match.js'
import { programmeStateOf, scheduledByProgramIdOf, seriesLinkSetOf } from '../src/web/programme-state.js'

const RELOAD = 'This programme has changed in the TV guide. Reload the TV guide and try again.'
const NOTHING_SCHEDULED = 'TVHeadend has no scheduled recording for this programme. Reload the TV guide and try again.'
const MINUTE = 60
const nowS = Math.floor(Date.now() / 1000)

const eventOf = (channelUuid, eventId, title, startsIn, minutes, extra = {}) => ({
  eventId, title, channelUuid, start: Math.round(nowS + startsIn * MINUTE), stop: Math.round(nowS + (startsIn + minutes) * MINUTE), ...extra,
})

const guide = { events: [], channels: [] }
let lastId = 1000

const channelWith = (channel, ...programmes) => {
  const events = programmes.map((programme) => eventOf(channel, ++lastId, ...programme))
  guide.channels.push(channel)
  guide.events.push(...events)
  return { channel, events, pages: events.map(pageOf) }
}

const pageOf = (event) => ({
  program_id: event.eventId, channel_id: event.channelUuid, title: event.title, start: event.start * 1000, end: event.stop * 1000,
  series_no: event.seasonNumber ?? null, episode_no: event.episodeNumber ?? null, episode_uri: event.episodeUri ?? null,
  episode_title: event.subtitle ?? null, synopsis: event.description ?? null, series_link: `${event.channelUuid}|${event.title.toLowerCase()}`,
})

let tvh
let app
let nextApp

const tvheadendNowHas = ({ channel }, ...programmes) => {
  const events = programmes.map((programme) => eventOf(channel, ++lastId, ...programme))
  replaceEvents(channel, events)
  return events
}

const replaceEvents = (channel, events) => {
  tvh.events = [...tvh.events.filter((event) => event.channelUuid !== channel), ...events]
  tvh.calls = []
}

const bodyOf = (page) => ({ channel_id: page.channel_id ?? page.channelId, program_id: page.program_id ?? page.programId, ...shownProgrammeFieldsOf(page) })
const record = (page) => app.post('/api/epg/record', bodyOf(page))
const cancel = (page) => app.post('/api/epg/cancel', bodyOf(page))
const state = async () => (await app.get('/api/epg/state?fresh=1')).body
const created = () => tvh.calls.filter((call) => call.name === 'dvr/entry/create_by_event').map((call) => Number(call.form.event_id))
const uuids = () => tvh.entries.map((entry) => entry.uuid)
const ruleFor = (channel, title, uuid) => ({ uuid, enabled: true, title, name: title, channel, comment: 'freetvarr' })

const pageStateOf = ({ page, loaded }) => programmeStateOf({
  programme: page,
  scheduledByProgramId: scheduledByProgramIdOf(loaded.futureRecordings),
  repeatByProgramId: scheduledByProgramIdOf(loaded.repeatRecordings),
  activeRecordingSet: new Set(loaded.activeRecordingIds.map(String)),
  seriesLinks: seriesLinkSetOf(loaded.seriesTags),
})

const assertRefused = (result, message = RELOAD) => {
  assert.equal(result.status, 502)
  assert.equal(result.body.error, message)
}

const film = channelWith('film', ['The Long Film', -60, 120])
const cold = channelWith('unchanged', ['Late Show', 60, 30])
const twoReads = channelWith('two-reads', ['The Match', 60, 120])
const reused = channelWith('reused', ['The Long Film', 60, 120])
const sameTitleFar = channelWith('same-title-far', ['News', 60, 30])
const idOnly = channelWith('id-only', ['The Long Film', -5, 120], ['Late Show', 200, 30])
const idOnlyMoved = channelWith('id-only-moved', ['The Match', 60, 60])
const twice = channelWith('twice', ['The Long Film', -5, 120])
const hd = channelWith('gruen-hd', ['Gruen', -10, 60])
const sd = channelWith('gruen-sd', ['Gruen', -10, 60])
const plusOne = channelWith('gruen-plus-1', ['Gruen', 50, 60])
const shorts = channelWith('shorts', ['Bluey', -8, 7], ['Bluey', -1, 7])
const shortsById = channelWith('shorts-by-id', ['Bluey', -8, 7], ['Bluey', -1, 7])
const exactShift = channelWith('exact-shift',
  ['Bluey', 60, 7, { description: 'Bluey builds a fort.' }], ['Bluey', 67, 7, { description: 'Bingo loses a tooth.' }])
const details = channelWith('details', ['Alpha', 60, 30, { seasonNumber: 1, episodeNumber: 1 }],
  ['Beta', 100, 30, { episodeUri: 'crid://b/1' }], ['Gamma', 140, 30, { subtitle: 'The First' }], ['Delta', 180, 30, { description: 'A heist.' }])
const shifted = channelWith('shifted', ['The Match', 60, 120])
const farShift = channelWith('far-shift', ['The Match', 60, 120])
const dropped = channelWith('dropped', ['The Match', -5, 120])
const neighbour = channelWith('neighbour', ['Doctor', 60, 60], ['Doctor', 120, 60])
const vanished = channelWith('vanished', ['Doctor', 60, 60], ['Doctor', 120, 60])
const retitled = channelWith('retitled', ['News', -5, 30])
const sameIdRetitled = channelWith('same-id-retitled', ['News', -5, 30], ['Weather', 60, 30])
const keptId = channelWith('kept-id', ['Landline', -5, 30], ['Landline', 60, 30, { subtitle: 'Drought' }], ['Four Corners', 200, 30])
const reusedSlot = channelWith('reused-slot', ['News', 60, 30])
const renamed = channelWith('renamed', ['The Long Film', 60, 60], ['Vera', 180, 60])
const capitals = channelWith('capitals', ['The Long Film', -5, 120])
const ended = channelWith('ended', ['News', -30, 29])
const unread = channelWith('unread', ['One', 60, 30], ['Two', 100, 30], ['Three', 140, 30], ['Four', 180, 30])
const stops = channelWith('stops', ['The Long Film', -60, 120], ['News', 90, 30])
const wrongCancel = channelWith('wrong-cancel', ['Bluey', 30, 30], ['Bluey', 60, 30])
const shiftedCancel = channelWith('shifted-cancel', ['The Match', 60, 120])
const shiftedNeighbour = channelWith('shifted-neighbour', ['Doctor', 60, 60], ['Doctor', 120, 60])
const skipped = channelWith('skipped', ['Bull', 60, 60])
const noIds = channelWith('no-ids', ['Bull', 60, 60], ['Bones', 180, 60])
const expected = channelWith('expected', ['Castle', 60, 60])
const series = channelWith('series', ['Suits', -5, 60])
const marks = channelWith('marks', ['House', -5, 60], ['House', 90, 60])
const markReused = channelWith('mark-reused', ['Quiz', 60, 30], ['Cooking', 100, 30])
const pinnedChannel = channelWith('pinned', ['Sunrise', -5, 60])
const sheets = channelWith('sheets', ['The Match', 60, 120])
const wrongChannel = channelWith('wrong-channel', ['Rage', 60, 60])

before(async () => {
  tvh = await startFakeTvheadend()
  tvh.channels = guide.channels
  tvh.events = guide.events
  const start = async () => {
    const started = await startAppWith({ tvheadendUrl: tvh.url })
    await started.get('/api/epg/guide')
    return started
  }
  ;[app, nextApp] = await Promise.all([start(), start()])
})

afterEach(() => {
  assert.deepEqual(tvh.violations, [])
  tvh.entries = []
  tvh.autorecs = []
  tvh.fail = {}
})

const useNextAppForTheRateLimit = () => { [app, nextApp] = [nextApp, app] }

after(async () => {
  await app?.stop()
  await nextApp?.stop()
  tvh?.stop()
})

test('Record: a programme on now with a new id records under the new id, also when its start moved a little', async () => {
  const [event] = tvheadendNowHas(film, ['The Long Film', -59, 120])
  assert.equal((await record(film.pages[0])).body.uuid, `made-${event.eventId}`)
  assert.deepEqual(created(), [event.eventId])
})

test('Record: an id that still matches costs one read of its channel, also when the entry search needs the channel', async () => {
  tvh.calls = []
  await record(cold.pages[0])
  assert.deepEqual(created(), [cold.events[0].eventId])
  const channelReads = () => tvh.calls.filter((call) => call.name.startsWith('epg/') && (call.query.eventId || call.query.channel)).map((call) => call.query.channel)
  assert.deepEqual(channelReads(), ['unchanged'])
  const [event] = tvheadendNowHas(twoReads, ['The Match', 70, 120])
  tvh.entries = [dvrEntryOf('match', event, { enabled: false })]
  assert.equal((await record(twoReads.pages[0])).body.uuid, 'match')
  assert.deepEqual(channelReads(), ['two-reads'])
})

test('Record: an id that now belongs to another programme is never recorded', async () => {
  const old = reused.events[0].eventId
  const right = eventOf('reused', ++lastId, 'The Long Film', 60, 120)
  replaceEvents('reused', [eventOf('reused', old, 'Late News', 300, 30), right])
  await record(reused.pages[0])
  assert.deepEqual(created(), [right.eventId])
})

test('Record: the same id and title at another time is another airing', async () => {
  replaceEvents('same-title-far', [eventOf('same-title-far', sameTitleFar.events[0].eventId, 'News', 400, 30)])
  assertRefused(await record(sameTitleFar.pages[0]))
  assert.deepEqual(created(), [])
})

test('Record: the same id and title on another channel is another programme', async () => {
  tvh.events = [...tvh.events.filter((event) => event.channelUuid !== 'wrong-channel'),
    { ...wrongChannel.events[0], channelUuid: 'film' }]
  tvh.calls = []
  assertRefused(await record(wrongChannel.pages[0]))
  assert.deepEqual(created(), [])
})

test('Record: the server guide and an older client that sends only the id', async () => {
  const [event] = tvheadendNowHas(idOnly, ['The Long Film', -5, 120])
  await app.post('/api/epg/record', { channel_id: 'id-only', program_id: idOnly.events[0].eventId })
  assert.deepEqual(created(), [event.eventId])
  replaceEvents('id-only-moved', [eventOf('id-only-moved', idOnlyMoved.events[0].eventId, 'The Match', 300, 60)])
  await app.post('/api/epg/record', { channel_id: 'id-only-moved', program_id: idOnlyMoved.events[0].eventId })
  assert.deepEqual(created(), [idOnlyMoved.events[0].eventId])
})

test('Record: pressed twice across an id change, the programme records once', async () => {
  await record(twice.pages[0])
  const [event] = tvheadendNowHas(twice, ['The Long Film', -5, 120])
  for (const broadcast of [event.eventId, 0]) {
    tvh.entries[0].broadcast = broadcast
    assert.equal((await record(twice.pages[0])).body.uuid, `made-${twice.events[0].eventId}`)
  }
  assert.deepEqual(created(), [])
})

test('Record: a new id whose start moved finds the entry that is there already', async () => {
  const [event] = tvheadendNowHas(shifted, ['The Match', 70, 120])
  tvh.entries = [dvrEntryOf('match', event)]
  assert.equal((await record(shifted.pages[0])).body.uuid, 'match')
  assert.deepEqual(created(), [])
})

test('Record: twin and +1 channels keep to the channel on the screen', async () => {
  tvheadendNowHas(hd, ['Gruen', -10, 60])
  tvheadendNowHas(plusOne, ['Gruen', 50, 60])
  const [event] = tvheadendNowHas(sd, ['Gruen', -10, 60])
  await record(sd.pages[0])
  assert.deepEqual(created(), [event.eventId])
})

test('Record and Cancel: seven-minute episodes that moved five minutes are never mixed up', async () => {
  const [first] = tvheadendNowHas(shorts, ['Bluey', -3, 7], ['Bluey', 4, 7])
  assertRefused(await record(shorts.pages[1]))
  assert.deepEqual(created(), [])
  tvh.entries = [dvrEntryOf('first', first)]
  assertRefused(await cancel(shorts.pages[1]), NOTHING_SCHEDULED)
  assert.deepEqual(uuids(), ['first'])
})

test('Record and Cancel: seven-minute episodes that moved six minutes are never mixed up', async () => {
  const [first] = tvheadendNowHas(shortsById, ['Bluey', -2, 7], ['Bluey', 5, 7])
  assertRefused(await record(shortsById.pages[1]))
  tvh.entries = [dvrEntryOf('first', first)]
  assertRefused(await cancel(shortsById.pages[1]), NOTHING_SCHEDULED)
  assert.deepEqual(uuids(), ['first'])
})

test('Record and Cancel: after a shift of exactly one episode, the description tells them apart', async () => {
  const [first] = tvheadendNowHas(exactShift,
    ['Bluey', 67, 7, { description: 'Bluey builds a fort.' }], ['Bluey', 74, 7, { description: 'Bingo loses a tooth.' }])
  const { synopsis, ...pageWithoutDescription } = exactShift.pages[1]
  assert.ok(synopsis)
  for (const page of [exactShift.pages[1], pageWithoutDescription]) assertRefused(await record(page))
  tvh.entries = [dvrEntryOf('first', first)]
  assertRefused(await cancel(exactShift.pages[1]), NOTHING_SCHEDULED)
  assert.deepEqual([created(), uuids()], [[], ['first']])
})

test('Record: any known detail that differs refuses, at the same start', async () => {
  tvheadendNowHas(details, ['Alpha', 60, 30, { seasonNumber: 1, episodeNumber: 2 }], ['Beta', 100, 30, { episodeUri: 'crid://b/2' }],
    ['Gamma', 140, 30, { subtitle: 'The Second' }], ['Delta', 180, 30, { description: 'A wedding.' }])
  for (const page of details.pages) assertRefused(await record(page))
  assert.deepEqual(created(), [])
})

test('Record: a start that moved by over a quarter of the length is refused, also for a lone programme', async () => {
  tvheadendNowHas(farShift, ['The Match', 105, 120])
  assertRefused(await record(farShift.pages[0]))
  assert.deepEqual(created(), [])
})

test('Record: a recording that runs is found when TVHeadend no longer lists its programme', async () => {
  tvheadendNowHas(dropped)
  tvh.entries = [dvrEntryOf('running', dropped.events[0], { broadcast: 0 })]
  assert.equal((await record(dropped.pages[0])).body.uuid, 'running')
  assert.deepEqual(created(), [])
})

test('Record: a neighbour with the same title makes a moved start uncertain', async () => {
  tvheadendNowHas(neighbour, ['Doctor', 65, 60], ['Doctor', 125, 60])
  assertRefused(await record(neighbour.pages[1]))
  tvheadendNowHas(vanished, ['Doctor', 110, 60])
  assertRefused(await record(vanished.pages[1]))
  assert.deepEqual(created(), [])
})

test('Record: a new id with a new title is refused, also for a programme on now', async () => {
  tvheadendNowHas(retitled, ['Cricket', -60, 90])
  assertRefused(await record(retitled.pages[0]))
  assert.deepEqual([created(), uuids()], [[], []])
})

test('Record, mark, Stop and Cancel: the same id and start with a corrected title is the same programme', async () => {
  const [now, later] = sameIdRetitled.events
  const corrected = [{ ...now, title: 'News: Late Edition' }, { ...later, title: 'Weather Report', start: later.start + 9 }]
  replaceEvents('same-id-retitled', corrected)
  for (const page of sameIdRetitled.pages) assert.equal((await record(page)).status, 200)
  assert.deepEqual(created(), [now.eventId, later.eventId])
  const loaded = await state()
  assert.deepEqual(sameIdRetitled.pages.map((page) => pageStateOf({ page, loaded })), ['recording', 'scheduled'])
  for (const page of sameIdRetitled.pages) assert.equal((await cancel(page)).status, 200)
  assert.deepEqual(uuids(), [])
})

test('Record, mark and Cancel: a programme that keeps its id and moves by ten minutes is the same programme', async () => {
  const later = (event, minutes) => ({ ...event, start: event.start + minutes * MINUTE, stop: event.stop + minutes * MINUTE })
  const [now, next, repeat] = keptId.events
  replaceEvents('kept-id', [later(now, 4), later(next, 10), later(repeat, 30)])
  for (const page of keptId.pages.slice(0, 2)) assert.equal((await record(page)).status, 200)
  assert.deepEqual(created(), [now.eventId, next.eventId])
  tvh.entries = [dvrEntryOf('now', later(now, 4)), dvrEntryOf('next', later(next, 10)), dvrEntryOf('repeat', later(repeat, 30))]
  const loaded = await state()
  assert.deepEqual(keptId.pages.map((page) => pageStateOf({ page, loaded })), ['recording', 'scheduled', ''])
  assert.equal((await cancel(keptId.pages[1])).body.uuid, 'next')
  assertRefused(await cancel(keptId.pages[2]), NOTHING_SCHEDULED)
  tvh.entries = []
  tvh.calls = []
  assertRefused(await record(keptId.pages[2]))
  replaceEvents('kept-id', [{ ...later(next, 10), subtitle: 'Flood' }])
  assertRefused(await record(keptId.pages[1]))
  assert.deepEqual(created(), [])
})

test('Record: a reused id with another title and a start over 10 seconds away is refused', async () => {
  const [event] = reusedSlot.events
  replaceEvents('reused-slot', [{ ...event, title: 'Cricket', start: event.start + 11 }])
  assertRefused(await record(reusedSlot.pages[0]))
  assert.deepEqual(created(), [])
})

test('A recording renamed in TVHeadend keeps its mark, and Cancel and Skip find it from the guide', async () => {
  const [once, episode] = renamed.events
  tvh.autorecs = [ruleFor('renamed', 'Vera', 'rule-v')]
  tvh.entries = [
    dvrEntryOf('once', once, { disp_title: 'My film' }),
    dvrEntryOf('episode', episode, { disp_title: 'My episode', autorec: 'rule-v' }),
  ]
  const loaded = await state()
  assert.deepEqual(renamed.pages.map((page) => pageStateOf({ page, loaded })), ['scheduled', 'scheduled'])
  assert.equal((await cancel(renamed.pages[0])).body.uuid, 'once')
  assert.equal((await cancel(renamed.pages[1])).body.uuid, 'episode')
  assert.deepEqual(tvh.entries.map((entry) => [entry.uuid, entry.enabled]), [['episode', false]])
})

test('Record: only the capitals or outer spaces of the title changed', async () => {
  const [event] = tvheadendNowHas(capitals, ['THE LONG FILM ', -5, 120])
  await record(capitals.pages[0])
  assert.deepEqual(created(), [event.eventId])
})

test('Record: a programme that ended is refused, although TVHeadend still lists it under a new id', async () => {
  tvheadendNowHas(ended, ['News', -30, 29], ['News', -1, 30])
  assertRefused(await record(ended.pages[0]))
  assert.deepEqual(created(), [])
})

test('Record: goes by the id when TVHeadend cannot answer the check', async () => {
  tvh.calls = []
  for (const [i, failure] of [500, 403, 'hang'].entries()) {
    tvh.fail = { 'epg/events/grid': failure }
    const startedAt = Date.now()
    assert.equal((await record(unread.pages[i])).status, 200)
    assert.ok(Date.now() - startedAt < 6000)
  }
  tvh.fail = { 'epg/events/grid': 500 }
  tvh.entries = [dvrEntryOf('there', eventOf('unread', unread.events[3].eventId, 'Four', 260, 30))]
  assert.equal((await record(unread.pages[3])).body.uuid, 'there')
  assert.deepEqual(created(), unread.events.slice(0, 3).map((event) => event.eventId))
})

test('Stop and Cancel: find the recording under its new id, and only that one', async () => {
  const [filmNow, newsNow] = tvheadendNowHas(stops, ['The Long Film', -60, 120], ['News', 90, 30])
  tvh.entries = [dvrEntryOf('film', filmNow), dvrEntryOf('news', newsNow, { broadcast: 0 })]
  assert.equal((await cancel(stops.pages[0])).body.uuid, 'film')
  assert.deepEqual(uuids(), ['news'])
  assert.equal((await app.post('/api/epg/cancel', { program_id: stops.events[1].eventId })).body.uuid, 'news')
})

test('Cancel: a moved start works for a lone programme and is refused beside a namesake', async () => {
  const [match] = tvheadendNowHas(shiftedCancel, ['The Match', 70, 120])
  tvh.entries = [dvrEntryOf('match', match)]
  assert.equal((await cancel(shiftedCancel.pages[0])).body.uuid, 'match')
  const [first] = tvheadendNowHas(shiftedNeighbour, ['Doctor', 110, 60])
  tvh.entries = [dvrEntryOf('first', first)]
  assertRefused(await cancel(shiftedNeighbour.pages[1]), NOTHING_SCHEDULED)
  assert.deepEqual(uuids(), ['first'])
})

test('Cancel: never touches the neighbour with the same title, a reused id, or another airing', async () => {
  const [, second] = wrongCancel.events
  tvh.entries = [
    dvrEntryOf('first', eventOf('wrong-cancel', ++lastId, 'Bluey', 30, 30)),
    dvrEntryOf('reused', eventOf('wrong-cancel', second.eventId, 'Late News', 61, 30)),
    dvrEntryOf('far', eventOf('wrong-cancel', second.eventId, 'Bluey', 600, 30)),
  ]
  assertRefused(await cancel(wrongCancel.pages[1]), NOTHING_SCHEDULED)
  assert.deepEqual(uuids(), ['first', 'reused', 'far'])
})

test('Skip this episode, then Record again: both follow the new id', async () => {
  useNextAppForTheRateLimit()
  const [event] = tvheadendNowHas(skipped, ['Bull', 60, 60])
  tvh.autorecs = [ruleFor('skipped', 'Bull', 'rule-a')]
  tvh.entries = [dvrEntryOf('episode', event, { autorec: 'rule-a' })]
  assert.equal((await cancel(skipped.pages[0])).status, 200)
  assert.equal(tvh.entries[0].enabled, false)
  const loaded = await state()
  assert.deepEqual(loaded.skippedRecordings.map((entry) => entry.uuid), ['episode'])
  assert.equal((await record(loaded.skippedRecordings[0])).body.uuid, 'episode')
  assert.equal(tvh.entries[0].enabled, true)
  assert.deepEqual((await state()).futureRecordings.map((entry) => entry.uuid), ['episode'])
})

test('Skip this episode: an entry with no guide id stays skipped when TVHeadend makes it again, and no other entry is', async () => {
  tvh.autorecs = [ruleFor('no-ids', 'Bull', 'rule-b'), ruleFor('no-ids', 'Bones', 'rule-c')]
  const [bull, bones] = noIds.events
  const entries = (suffix) => [
    dvrEntryOf(`bones-${suffix}`, bones, { broadcast: 0, autorec: 'rule-c' }),
    dvrEntryOf(`bull-${suffix}`, bull, { broadcast: 0, autorec: 'rule-b' }),
  ]
  const enabledUuids = () => tvh.entries.filter((entry) => entry.enabled).map((entry) => entry.uuid)
  tvh.entries = entries(1)
  assert.equal((await cancel(noIds.pages[0])).status, 200)
  for (const suffix of [2, 3]) {
    await state()
    tvh.entries = entries(suffix)
    await state()
    assert.deepEqual(enabledUuids(), [`bones-${suffix}`])
  }
  assert.equal((await cancel(noIds.pages[1])).status, 200)
  for (const suffix of [4, 5]) {
    await state()
    tvh.entries = entries(suffix)
    await state()
    assert.deepEqual(enabledUuids(), [])
  }
})

test('Skip and Record again on an expected episode, from a page older than the server guide', async () => {
  tvh.autorecs = [ruleFor('expected', 'Castle', 'rule-d')]
  const page = { ...expected.pages[0], program_id: 7 }
  const listed = async () => (await state()).upcomingRecordings.map((entry) => entry.name)
  assert.deepEqual(await listed(), ['Castle'])
  assert.equal((await cancel(page)).body.pendingSkip, true)
  assert.deepEqual(await listed(), [])
  assert.equal((await record(page)).body.pendingSkipRemoved, true)
  assert.deepEqual(await listed(), ['Castle'])
  assert.deepEqual(uuids(), [])
})

test('Record series: an old id on the page finds the show, and another title is refused', async () => {
  const recordSeries = (page) => app.post('/api/epg/record-series', { ...bodyOf(page), series_link: page.series_link, add_show_rule: false })
  assertRefused(await recordSeries({ ...series.pages[0], title: 'Cricket' }))
  assert.equal(tvh.autorecs.length, 0)
  assert.equal((await recordSeries({ ...series.pages[0], program_id: 8 })).body.title, 'Suits')
  assert.equal(tvh.autorecs.length, 1)
})

test('Marks: the schedule, the recordings on now and the page agree after an id change', async () => {
  const [now, later] = marks.events
  tvh.autorecs = [ruleFor('marks', 'House', 'rule-e')]
  tvh.entries = [
    dvrEntryOf('now', { ...now, eventId: ++lastId }, { autorec: 'rule-e' }),
    dvrEntryOf('later', { ...later, eventId: ++lastId }, { autorec: 'rule-e' }),
  ]
  const loaded = await state()
  assert.deepEqual(loaded.upcomingRecordings.map((entry) => [entry.programId, entry.source]), [[now.eventId, 'timer'], [later.eventId, 'timer']])
  assert.deepEqual(loaded.repeatRecordings, [])
  assert.deepEqual(marks.pages.map((page) => pageStateOf({ page, loaded })), ['recording', 'scheduled'])
  assert.deepEqual(marks.pages.map((page) => pageStateOf({ page: { ...page, program_id: 9 }, loaded })), ['recording', 'scheduled'])
  assert.equal(pageStateOf({ page: { ...marks.pages[1], program_id: 9, channel_id: 'film' }, loaded: { ...loaded, seriesTags: [] } }), '')
  await untilRecordingNow(now.eventId)
})

const untilRecordingNow = async (programId) => {
  let active = []
  for (let i = 0; i < 25; i++) {
    active = (await app.get('/api/recording-now')).body.active
    if (active.some((recording) => recording.programId === programId)) return
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  assert.fail(`recording-now lists ${JSON.stringify(active.map((recording) => recording.programId))}, not ${programId}`)
}

test('Marks: a reused id does not mark another programme', async () => {
  const [quiz, cooking] = markReused.events
  tvh.entries = [dvrEntryOf('quiz', { ...quiz, eventId: cooking.eventId })]
  const loaded = await state()
  assert.deepEqual(markReused.pages.map((page) => pageStateOf({ page, loaded })), ['scheduled', ''])
  const raw = { ...loaded, futureRecordings: [{ ...loaded.futureRecordings[0], programId: cooking.eventId }] }
  assert.deepEqual(markReused.pages.map((page) => pageStateOf({ page, loaded: raw })), ['scheduled', ''])
  const farAway = { ...raw, futureRecordings: [{ ...raw.futureRecordings[0], name: 'Cooking' }] }
  assert.equal(pageStateOf({ page: { ...markReused.pages[1], start: 1, end: 2 }, loaded: farAway }), '')
})

test('Marks: the pinned channels on now carry the channel, so an older id finds its recording', async () => {
  const { body: all } = await app.get('/api/epg/now?all=1')
  assert.equal(all.entries.find((entry) => entry.channel.id === 'pinned').now.channel_id, 'pinned')
  const { trimmedNowOf } = await pinnedNow()
  tvh.entries = [dvrEntryOf('sunrise', { ...pinnedChannel.events[0], eventId: ++lastId })]
  assert.equal(pageStateOf({ page: { ...trimmedNowOf, program_id: 10 }, loaded: await state() }), 'recording')
})

const pinnedNow = async () => {
  await app.put('/api/epg/channel-prefs', { pinned_ids: ['pinned'] })
  const { body } = await app.get('/api/epg/now')
  return { trimmedNowOf: body.entries[0].now }
}

test('Programme sheet: a page with an older start opens its own programme', async () => {
  const page = { ...sheets.pages[0], start: sheets.pages[0].start - 5 * 60_000, end: sheets.pages[0].end - 5 * 60_000 }
  const query = new URLSearchParams({ channel: 'sheets', start: page.start, stop: page.end, title: page.title })
  assert.equal((await app.get(`/api/epg/programme?${query}`)).body.programme.program_id, sheets.events[0].eventId)
})
