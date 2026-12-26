import { test, before, after, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'

import { dvrEntryOf, startAppWith, startFakeTvheadend } from './setup/app-server.js'

const RELOAD = 'This programme has changed in the TV guide. Reload the TV guide and try again.'
const DELETE_THERE = 'Delete this recording on the Freetvbox.'
const NOW_S = Math.floor(Date.now() / 1000)
const MINUTE = 60
const PAGE_LIMIT_MS = 5000
const AIRED = NOW_S - 5 * 3600

const eventOf = (eventId, title, startsIn, minutes = 60, channelUuid = 'nine') => ({
  eventId, title, channelUuid, start: NOW_S + startsIn * MINUTE, stop: NOW_S + (startsIn + minutes) * MINUTE,
})
const EVENTS = {
  film: eventOf(1, 'The Long Film', 60),
  news: eventOf(2, 'News', -5),
  bull: eventOf(3, 'Bull', 180),
  vera: eventOf(4, 'Vera', 300),
}
const bodyOf = ({ eventId, title, start, stop, channelUuid }) => ({
  channel_id: channelUuid, program_id: eventId, title, start: start * 1000, stop: stop * 1000,
})
const ruleOf = (uuid, title, extra = {}) => ({ uuid, enabled: true, title, name: title, channel: 'nine', comment: 'freetvarr', ...extra })
const finishedOf = (uuid, title) => ({
  uuid, disp_title: title, channel: 'nine', start: AIRED, stop: AIRED + 3600, sched_status: 'completed', status: 'Completed OK',
  filename: `/recordings/${uuid}.ts`, filesize: 5000,
})

const seedLibrary = async ({ database, dir }) => {
  database.prepare("insert into shows (id, show_pattern, dest_folder, enabled, delete_after_import) values (1, 'Landline', 'Landline', 1, 1)").run()
  const insert = database.prepare('insert into recordings (recording_id, title, status, file_path, show_id, tvh_filename) values (?, ?, ?, ?, ?, ?)')
  await fs.mkdir(path.join(dir, 'media', 'Old Show'))
  for (const name of ['kept', 'filed', 'other']) {
    const file = path.join(dir, 'media', 'Old Show', `${name}.ts`)
    await fs.writeFile(file, Buffer.alloc(5000))
    insert.run(name, 'Old Show', 'done', file, null, `/recordings/${name}.ts`)
  }
  insert.run('box-only', 'Old Show', 'not_imported', null, null, '/recordings/box-only.ts')
  const copy = path.join(dir, 'recordings', 'landline.ts')
  await fs.writeFile(copy, Buffer.alloc(5000))
  await fs.utimes(copy, AIRED + 3600, AIRED + 3600)
}

const startWith = async (isBox) => {
  const tvh = await startFakeTvheadend({ isBox })
  tvh.channels = ['nine', 'ten']
  tvh.events = Object.values(EVENTS)
  const app = await startAppWith({ tvheadendUrl: tvh.url, isBox, seed: seedLibrary })
  await app.get('/api/epg/guide')
  return { tvh, app }
}

const WRITES = ['dvr/', 'idnode/', 'channel/', 'access/', 'passwd/', 'mpegts/', 'config/', 'epggrab/']
const writesOf = (tvh) => tvh.calls
  .filter((call) => WRITES.some((prefix) => call.name.startsWith(prefix)) && Object.keys(call.form).length)
  .map(({ name, form }) => {
    if (!form.node) return [name, form.uuid ?? form.event_id ?? '']
    const { uuid, ...fields } = JSON.parse(form.node)
    return [name, uuid, fields]
  })

let box
let plain

before(async () => {
  [box, plain] = await Promise.all([startWith(true), startWith(false)])
})

afterEach(() => {
  for (const { tvh } of [box, plain]) {
    assert.deepEqual(tvh.violations, [])
    Object.assign(tvh, { entries: [], autorecs: [], finished: [], calls: [], fail: {}, events: Object.values(EVENTS), onSave: null, onRules: null, onCreate: null, stopped: null })
  }
})

after(async () => {
  for (const side of [box, plain]) {
    await side?.app.stop()
    side?.tvh.stop()
  }
})

const run = async ({ tvh, app }, act, { entries = [], autorecs = [], finished = [] } = {}) => {
  Object.assign(tvh, { entries: structuredClone(entries), autorecs: structuredClone(autorecs), finished: structuredClone(finished), calls: [] })
  const result = await act(app, tvh)
  return { ...result, writes: writesOf(tvh), left: tvh.entries.map((entry) => [entry.uuid, entry.enabled]) }
}

const cancel = (event) => (app) => app.post('/api/epg/cancel', bodyOf(event))
const record = (event) => (app) => app.post('/api/epg/record', bodyOf(event))
const off = ['idnode/save', 'one', { enabled: false }]

test('Record: both create the recording, with an id from the list of the channel', async () => {
  for (const side of [box, plain]) {
    const { status, writes } = await run(side, record(EVENTS.film))
    assert.equal(status, 200)
    assert.deepEqual(writes, [['dvr/entry/create_by_event', '1'], ['idnode/save', 'made-1', { start_extra: 2, stop_extra: 10 }]])
  }
})

test('Record: when the list of the channel cannot be read, a Freetvbox is refused and TVHeadend goes by the id', async () => {
  const act = (app, tvh) => {
    tvh.fail = { 'epg/events/grid': 500 }
    return record(EVENTS.film)(app)
  }
  const refused = await run(box, act)
  assert.deepEqual([refused.status, refused.body.error, refused.writes], [502, 'TVHeadend HTTP 500 on epg/events/grid.', []])
  assert.equal(box.tvh.calls.filter((call) => call.name === 'epg/events/grid' && call.query.channel).length, 1)
  assert.deepEqual((await run(plain, act)).writes[0], ['dvr/entry/create_by_event', '1'])
})

test('Record: a refusal reads the channel once, also when an entry that is off could be the programme', async () => {
  const movedBy = (seconds, eventId) => ({ ...EVENTS.film, eventId, start: EVENTS.film.start + seconds, stop: EVENTS.film.stop + seconds })
  for (const side of [box, plain]) {
    for (const failure of [null, 500]) {
      const result = await run(side, async (app, tvh) => {
        tvh.events = [movedBy(600, 93), { ...movedBy(-3600, 94) }]
        tvh.fail = failure ? { 'epg/events/grid': failure } : {}
        const answer = await record(EVENTS.film)(app)
        return { ...answer, reads: tvh.calls.filter((call) => call.name === 'epg/events/grid' && call.query.channel).length }
      }, { entries: [dvrEntryOf('one', movedBy(600, 0), { enabled: false })] })
      assert.equal(result.reads, 1)
      if (side === box || !failure) assert.equal(result.status, 502)
    }
  }
})

test('Record: a client that sends only ids records when the id is on the channel, and never with an id that is not', async () => {
  const send = (channel_id, program_id) => (app) => app.post('/api/epg/record', { channel_id, program_id })
  for (const side of [box, plain]) {
    assert.deepEqual((await run(side, send('nine', 1))).writes[0], ['dvr/entry/create_by_event', '1'])
    const unknown = await run(side, send('nine', 777))
    assert.deepEqual([unknown.body.error, unknown.writes], [RELOAD, []])
  }
})

test('Cancel: a Freetvbox turns the recording off, checks it, then deletes the entry', async () => {
  const entries = [dvrEntryOf('one', EVENTS.film)]
  const onBox = await run(box, cancel(EVENTS.film), { entries, autorecs: [ruleOf('other', 'Vera'), ruleOf('ten', 'The Long Film', { channel: 'ten' }), ruleOf('paused', 'The Long Film', { enabled: false })] })
  assert.deepEqual([onBox.status, onBox.writes, onBox.left], [200, [off, ['idnode/delete', 'one']], []])
  const onPlain = await run(plain, cancel(EVENTS.film), { entries })
  assert.deepEqual([onPlain.status, onPlain.writes], [200, [['dvr/entry/cancel', 'one'], ['dvr/entry/remove', 'one']]])
})

test('Cancel: an entry that a series rule can book again stays off on a Freetvbox, and Record turns it on', async () => {
  const rules = [
    [ruleOf('named', 'The Long Film')],
    [ruleOf('any-channel', '^The Long Film( ?[-:(].*)?$', { channel: '' })],
    [ruleOf('words', 'nothing', { fulltext: true })],
    [ruleOf('slow', '(a+)+$')],
    [ruleOf('no-title', '', { name: 'Everything' })],
  ]
  for (const autorecs of rules) {
    const { status, writes, left } = await run(box, cancel(EVENTS.film), { entries: [dvrEntryOf('one', EVENTS.film)], autorecs })
    assert.deepEqual([status, writes, left], [200, [off], [['one', false]]], autorecs[0].uuid)
  }
  const again = await run(box, record(EVENTS.film), { entries: [dvrEntryOf('one', EVENTS.film, { enabled: false })] })
  assert.deepEqual([again.writes, again.left], [[['idnode/save', 'one', { enabled: true }]], [['one', true]]])
})

test('Cancel: an entry with a rule list that cannot be read stays off on a Freetvbox', async () => {
  const { status, writes } = await run(box, (app, tvh) => {
    tvh.fail = { 'dvr/autorec/grid': 500 }
    return cancel(EVENTS.film)(app)
  }, { entries: [dvrEntryOf('one', EVENTS.film)] })
  assert.deepEqual([status, writes], [200, [off]])
})

test('Cancel: a cancelled one-off that is still on the box shows nowhere, and one that a rule covers shows as skipped', async () => {
  const shown = async (autorecs) => {
    const { body } = await run(box, (app) => app.get('/api/epg/state?fresh=1'), { entries: [dvrEntryOf('one', EVENTS.film, { enabled: false })], autorecs })
    const names = (list) => list.map((entry) => entry.name)
    return [names(body.futureRecordings), names(body.upcomingRecordings), names(body.skippedRecordings)]
  }
  const words = [ruleOf('words', 'nothing', { fulltext: true })]
  const turnedOnElsewhere = () => run(box, (app) => app.get('/api/epg/state?fresh=1'), { entries: [dvrEntryOf('one', EVENTS.film)] })
  await turnedOnElsewhere()
  assert.deepEqual(await shown(words), [[], [], ['The Long Film']], 'the box turned it off for a clash')
  await run(box, cancel(EVENTS.film), { entries: [dvrEntryOf('one', EVENTS.film)], autorecs: words })
  assert.deepEqual(await shown(words), [[], [], []])
  assert.deepEqual(await shown([ruleOf('named', 'The Long Film')]), [[], [], ['The Long Film']])
  await run(box, record(EVENTS.film), { entries: [dvrEntryOf('one', EVENTS.film, { enabled: false })] })
  assert.deepEqual(await shown(words), [[], [], ['The Long Film']], 'turned on again, then off by the box')
  const onPlain = await run(plain, (app) => app.get('/api/epg/state?fresh=1'), { entries: [dvrEntryOf('one', EVENTS.film, { enabled: false })] })
  assert.deepEqual(onPlain.body.skippedRecordings.map((entry) => entry.name), ['The Long Film'])
})

test('Cancel: a recording that starts meanwhile is never deleted on a Freetvbox', async () => {
  const starting = (change) => run(box, (app, tvh) => {
    tvh.onSave = () => Object.assign(tvh.entries[0], change)
    return cancel(EVENTS.film)(app)
  }, { entries: [dvrEntryOf('one', EVENTS.film)] })
  const ignored = await starting({ enabled: true, sched_status: 'recording' })
  assert.deepEqual([ignored.status, ignored.body.code, ignored.writes], [502, 'started', [off]])
  const stopped = await starting({ sched_status: 'recording' })
  assert.deepEqual([stopped.status, stopped.body.kept, stopped.writes], [200, true, [off]])
  const refused = await starting({ enabled: true })
  assert.deepEqual([refused.status, refused.writes, refused.left], [502, [off], [['one', true]]])
})

test('Cancel: an entry that somebody turns on while the rules are read is not deleted', async () => {
  const { status, writes, left } = await run(box, (app, tvh) => {
    tvh.onRules = () => { tvh.entries[0].enabled = true }
    return cancel(EVENTS.film)(app)
  }, { entries: [dvrEntryOf('one', EVENTS.film)] })
  assert.deepEqual([status, writes, left], [502, [off], [['one', true]]])
})

test('Cancel: an entry that is gone after the change is cancelled', async () => {
  const { status, writes } = await run(box, (app, tvh) => {
    tvh.onSave = () => { tvh.entries = [] }
    return cancel(EVENTS.film)(app)
  }, { entries: [dvrEntryOf('one', EVENTS.film)] })
  assert.deepEqual([status, writes], [200, [off]])
})

test('Skip this episode: both only turn the episode off', async () => {
  for (const side of [box, plain]) {
    const { writes, left } = await run(side, cancel(EVENTS.bull), { entries: [dvrEntryOf('one', EVENTS.bull, { autorec: 'rule' })], autorecs: [ruleOf('rule', 'Bull')] })
    assert.deepEqual([writes, left], [[off], [['one', false]]])
    await run(side, record(EVENTS.bull), { entries: [dvrEntryOf('one', EVENTS.bull, { autorec: 'rule', enabled: false })], autorecs: [ruleOf('rule', 'Bull')] })
  }
})

test('Stop: a Freetvbox keeps a short recording, also of a series and after a data error', async () => {
  const recent = { create: NOW_S - 60 }
  for (const extra of [recent, { ...recent, autorec: 'rule' }, { ...recent, sched_status: 'recordingError' }]) {
    const { body, writes } = await run(box, cancel(EVENTS.news), { entries: [dvrEntryOf('one', EVENTS.news, extra)] })
    assert.deepEqual([body.kept, writes], [true, [['dvr/entry/stop', 'one']]])
  }
  const once = await run(plain, cancel(EVENTS.news), { entries: [dvrEntryOf('one', EVENTS.news, recent)] })
  assert.deepEqual([once.body.kept, once.writes], [false, [['dvr/entry/stop', 'one'], ['dvr/entry/remove', 'one']]])
  const episode = await run(plain, cancel(EVENTS.news), { entries: [dvrEntryOf('one', EVENTS.news, { ...recent, autorec: 'rule' })] })
  assert.deepEqual(episode.writes.map(([name]) => name), ['dvr/entry/stop', 'idnode/save', 'dvr/entry/prevrec/set', 'dvr/entry/remove'])
})

test('Series: record, pause, and cancel with the episode on now', async () => {
  for (const side of [box, plain]) {
    const made = await run(side, (app) => app.post('/api/epg/record-series', { ...bodyOf(EVENTS.vera), series_link: 'nine|vera', add_show_rule: false }))
    assert.deepEqual(made.writes.map(([name]) => name), ['dvr/autorec/create'])
    const autorecs = [ruleOf('rule', 'News')]
    const paused = await run(side, (app) => app.post('/api/epg/pause-series', { series_link_ids: ['rule'], paused: true }), { autorecs })
    assert.deepEqual(paused.writes, [['idnode/save', 'rule', { enabled: false }]])
    const entries = [dvrEntryOf('one', EVENTS.news, { autorec: 'rule', create: NOW_S - 60 })]
    const cancelled = await run(side, (app) => app.post('/api/epg/cancel-series', { series_link_id: 'rule', stop_recording_now: true }), { autorecs, entries })
    const stop = [['idnode/delete', 'rule'], ['dvr/entry/stop', 'one']]
    assert.deepEqual(cancelled.writes, side === box ? stop : [...stop, ['dvr/entry/remove', 'one']])
    assert.equal(cancelled.body.stopped[0].kept, side === box)
  }
})

test('Remove from TVHeadend in the recording log: a Freetvbox refuses before it is asked anything', async () => {
  const remove = (id) => (app) => app.post(`/api/recordings/${id}/delete-from-tvh`, {})
  const finished = [finishedOf('kept', 'Old Show')]
  const refused = await run(box, remove('kept'), { finished })
  assert.deepEqual([refused.status, refused.body.error, refused.writes], [409, DELETE_THERE, []])
  assert.equal((await run(box, remove('box-only'), { finished })).body.error, DELETE_THERE)
  const removed = await run(plain, remove('kept'), { finished })
  assert.deepEqual([removed.status, removed.writes.at(-1)], [200, ['dvr/entry/remove', 'kept']])
})

test('Delete in Recordings: the library file goes, and the recording on a Freetvbox stays', async () => {
  const finished = [finishedOf('filed', 'Old Show')]
  const remove = async (app) => {
    const preview = await app.post('/api/library/delete/preview', { recording_ids: ['filed'] })
    const result = await app.post('/api/library/delete', { recording_ids: ['filed'], expected_count: 1 })
    return { ...result, preview: preview.body }
  }
  for (const [side, tvhResult, lastWrites] of [[box, 'kept_on_box', []], [plain, 'removed', [['dvr/entry/remove', 'filed']]]]) {
    const { status, body, preview, writes } = await run(side, remove, { finished })
    assert.deepEqual([status, body.results[0].library, body.results[0].tvh, Boolean(preview.onFreetvbox)], [200, 'deleted', tvhResult, side === box])
    assert.deepEqual(writes.slice(-1), lastWrites)
    await assert.rejects(fs.stat(path.join(side.app.dir, 'media', 'Old Show', 'filed.ts')), { code: 'ENOENT' })
    const row = side.app.database.prepare('select * from recordings where recording_id = ?').get('filed')
    assert.deepEqual([Boolean(row.deleted_from_tvh_at), Boolean(row.library_deleted_at)], [side === plain, true])
  }
})

test('Delete in Recordings: a recording that is only on the Freetvbox is refused, and left out of a larger delete', async () => {
  const alone = await run(box, (app) => app.post('/api/library/delete', { recording_ids: ['box-only'], expected_count: 0 }))
  assert.deepEqual([alone.status, alone.body.error, alone.writes], [409, DELETE_THERE, []])
  const both = await run(box, (app) => app.post('/api/library/delete/preview', { recording_ids: ['box-only', 'other'] }))
  assert.deepEqual([both.body.count, both.body.items.map((item) => item.recordingId), both.body.onlyOnBoxCount], [1, ['other'], 1])
  const onPlain = await run(plain, (app) => app.post('/api/library/delete/preview', { recording_ids: ['box-only', 'other'] }))
  assert.equal(onPlain.body.count, 2)
})

const syncOnce = async (app) => {
  const { body } = await app.post('/api/sync', {})
  for (let i = 0; i < 200; i++) {
    const sync = app.database.prepare('select * from syncs where id = ?').get(body.syncId)
    if (sync && sync.status !== 'running') return sync
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  throw new Error('the sync did not end')
}

test('Remove after import: every sync leaves the recording on a Freetvbox, with no error and no waiting mark', async () => {
  const finished = [finishedOf('landline', 'Landline')]
  const rowOf = ({ app }) => app.database.prepare("select * from recordings where recording_id = 'landline'").get()
  for (let i = 0; i < 2; i++) {
    const sync = await run(box, async (app) => syncOnce(app), { finished })
    assert.deepEqual([sync.status, sync.writes, JSON.parse(sync.summary_json).delete], ['ok', [], undefined])
    const row = rowOf(box)
    assert.deepEqual([row.status, row.tvh_remove_pending_at, row.deleted_from_tvh_at], ['done', null, null])
  }
  const sync = await run(plain, async (app) => syncOnce(app), { finished })
  assert.deepEqual([sync.status, sync.writes.at(-1)], ['ok', ['dvr/entry/remove', 'landline']])
  assert.ok(rowOf(plain).deleted_from_tvh_at)
})

test('Setup writes: a Freetvbox is refused before any write', async () => {
  for (const route of ['/api/tvh-bootstrap/apply', '/api/tv-login', '/api/tvh-setup/apply', '/api/tvh-guide/apply', '/api/tvh-guide/links']) {
    const { status, writes } = await run(box, (app) => app.post(route, {}))
    assert.deepEqual([status, writes], [409, []], route)
  }
})

test('recording-now: the page learns that it is on a Freetvbox', async () => {
  assert.equal((await box.app.get('/api/recording-now')).body.onFreetvbox, true)
  assert.equal((await plain.app.get('/api/recording-now')).body.onFreetvbox, undefined)
})

test('Record: the id comes from a list that is read last, right before the call', async () => {
  for (const side of [box, plain]) {
    await run(side, record(EVENTS.film))
    const names = side.tvh.calls.map((call) => call.name)
    const createdAt = names.indexOf('dvr/entry/create_by_event')
    assert.deepEqual([names[createdAt - 1], side.tvh.calls[createdAt - 1].query.channel], ['epg/events/grid', 'nine'])
  }
})

test('Record: an answer without a uuid counts as booked only when the schedule has the same airing', async () => {
  const padding = (uuid) => ['idnode/save', uuid, { start_extra: 2, stop_extra: 10 }]
  const answering = (side, booked) => run(side, (app, tvh) => {
    tvh.onCreate = (event) => { tvh.entries.push(...booked(event)) }
    return record(EVENTS.film)(app)
  })
  for (const side of [box, plain]) {
    const byId = await answering(side, (event) => [dvrEntryOf('booked', event)])
    assert.deepEqual([byId.body.uuid, byId.writes.at(-1)], ['booked', padding('booked')])
    const byAiring = await answering(side, (event) => [dvrEntryOf('moved', { ...event, start: event.start + 300, stop: event.stop + 300 }, { broadcast: 0 })])
    assert.deepEqual([byAiring.body.uuid, byAiring.writes.at(-1)], ['moved', padding('moved')])
    const others = await answering(side, (event) => [
      dvrEntryOf('ten', { ...event, channelUuid: 'ten' }), dvrEntryOf('news', { ...event, title: 'News', start: event.start + 60 }), dvrEntryOf('off', event, { enabled: false }),
    ])
    assert.deepEqual([others.status, others.body.code, others.writes.length], [502, 'no-uuid', 1])
  }
})

test('Record: an entry that is off is turned on, and no second entry is made beside it', async () => {
  const moved = { ...EVENTS.film, eventId: 91, start: EVENTS.film.start + 300, stop: EVENTS.film.stop + 300 }
  const offEntries = [
    dvrEntryOf('one', EVENTS.film, { enabled: false }),
    dvrEntryOf('one', EVENTS.film, { enabled: false, broadcast: 0 }),
    dvrEntryOf('one', { ...moved, eventId: 0 }, { enabled: false }),
  ]
  for (const side of [box, plain]) {
    for (const entry of offEntries) {
      const again = await run(side, (app, tvh) => {
        tvh.events = [moved]
        return record(EVENTS.film)(app)
      }, { entries: [entry] })
      assert.deepEqual([again.writes, again.left], [[['idnode/save', 'one', { enabled: true }]], [['one', true]]])
    }
  }
})

test('Record: an entry that is on, moved, and has no guide id gets no second entry beside it', async () => {
  const movedBy = (seconds, eventId) => ({ ...EVENTS.film, eventId, start: EVENTS.film.start + seconds, stop: EVENTS.film.stop + seconds })
  for (const side of [box, plain]) {
    const result = await run(side, (app, tvh) => {
      tvh.events = [movedBy(600, 92)]
      return record(EVENTS.film)(app)
    }, { entries: [dvrEntryOf('one', movedBy(570, 0))] })
    assert.deepEqual([result.body.uuid, result.writes], ['one', []])
  }
})

const rememberedWith = async (t, options = {}) => {
  const tvh = await startFakeTvheadend()
  tvh.channels = ['nine']
  tvh.events = Object.values(EVENTS)
  t.after(() => tvh.stop())
  const app = await startAppWith({
    tvheadendUrl: tvh.url,
    boxPort: 'remembered',
    ...options,
    seed: async (context) => {
      await seedLibrary(context)
      if (!options.isNew) context.database.prepare("insert into settings (key, value) values ('freetvbox_origin', ?)").run(tvh.url)
    },
  })
  t.after(() => app.stop())
  await app.get('/api/epg/guide')
  return { tvh, app }
}

const FOUR = ['dvr/entry/cancel', 'dvr/entry/remove', 'dvr/entry/prevrec/set']
const isForbidden = ([name, , fields]) => FOUR.includes(name) || fields?.retention !== undefined

test('a remembered box with a plain version, a refused port and another user: no route sends one of the four calls', async (t) => {
  const side = await rememberedWith(t)
  const recent = { create: NOW_S - 60 }
  const acts = [
    [cancel(EVENTS.film), { entries: [dvrEntryOf('one', EVENTS.film)] }],
    [cancel(EVENTS.news), { entries: [dvrEntryOf('one', EVENTS.news, recent)] }],
    [cancel(EVENTS.news), { entries: [dvrEntryOf('one', EVENTS.news, { ...recent, autorec: 'rule' })] }],
    [(app) => app.post('/api/recordings/kept/delete-from-tvh', {}), { finished: [finishedOf('kept', 'Old Show')] }],
    [(app) => app.post('/api/library/delete', { recording_ids: ['filed'], expected_count: 1 }), { finished: [finishedOf('filed', 'Old Show')] }],
    [syncOnce, { finished: [finishedOf('landline', 'Landline')] }],
  ]
  for (const [act, given] of acts) assert.deepEqual((await run(side, act, given)).writes.filter(isForbidden), [])
})

test('a settings save that leaves the TVHeadend login as it was never forgets a box', async (t) => {
  const side = await rememberedWith(t)
  const cancelOne = () => run(side, cancel(EVENTS.film), { entries: [dvrEntryOf('one', EVENTS.film)] })
  const saved = (await side.app.get('/api/settings')).body
  const login = { tvh_url: saved.tvh_url, tvh_username: saved.tvh_username ?? '' }
  for (const body of [{ ...login, ratings_lookup_enabled: false }, { ...login, tvh_password: '' }]) {
    for (const route of ['/api/settings', '/api/tvh-test']) {
      assert.equal((await side.app.post(route, body)).status, 200, route)
      assert.deepEqual((await cancelOne()).writes, [off, ['idnode/delete', 'one']], route)
    }
  }
})

test('a plain TVHeadend that takes over the address of a box works as plain once the owner saves the settings', async (t) => {
  const saves = {
    settings: (app, body) => app.post('/api/settings', body),
    setup: (app, body) => app.post('/api/tvh-test', body),
  }
  for (const [where, save] of Object.entries(saves)) {
    const side = await rememberedWith(t)
    const cancelOne = () => run(side, cancel(EVENTS.film), { entries: [dvrEntryOf('one', EVENTS.film)] })
    assert.deepEqual((await cancelOne()).writes, [off, ['idnode/delete', 'one']], where)
    await save(side.app, { tvh_url: side.tvh.url, tvh_username: 'apps' })
    assert.deepEqual((await cancelOne()).writes, [off, ['idnode/delete', 'one']], where)
    assert.equal((await save(side.app, { tvh_url: side.tvh.url, tvh_username: 'freetvarr' })).status, 200)
    assert.deepEqual((await cancelOne()).writes, [['dvr/entry/cancel', 'one'], ['dvr/entry/remove', 'one']], where)
  }
})

test('a plain TVHeadend with port 9990 filtered: no page waits for it', async (t) => {
  const { app } = await rememberedWith(t, { boxPort: 'filtered', isNew: true })
  const routes = ['/api/recording-now', '/api/home/hero', '/api/epg/state?fresh=1', '/api/recordings', '/api/library/shows', '/api/live/tuner-status', '/api/tvh-setup/status', '/api/epg/now?all=1']
  for (const route of routes) {
    const startedAt = Date.now()
    assert.equal((await app.get(route)).status, 200, route)
    assert.ok(Date.now() - startedAt < PAGE_LIMIT_MS, `${route} took ${Date.now() - startedAt} ms`)
  }
  const startedAt = Date.now()
  await app.post('/api/library/delete/preview', { recording_ids: ['kept'] })
  assert.ok(Date.now() - startedAt < PAGE_LIMIT_MS)
})
