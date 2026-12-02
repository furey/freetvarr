import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  recordingMetadataOf,
  liveMetadataOf,
  seekTargetOf,
  positionStateOf,
  recordingActionsOf,
  liveActionsOf,
  createMediaSessionBinding,
  POSITION_STATE_INTERVAL_MS,
} from '../src/web/shared/media-session.js'

const baseUrl = 'https://nas.example.com/recordings'

test('recording metadata uses episode title, show title, channel, absolute artwork', () => {
  const metadata = recordingMetadataOf({
    recording: { title: 'Bluey', episode_title: 'Sleepytime', channel_name: 'ABC Kids' },
    artworkUrl: '/api/recordings/7/image',
    baseUrl,
  })
  assert.deepEqual(metadata, {
    title: 'Sleepytime',
    artist: 'Bluey',
    album: 'ABC Kids',
    artwork: [{ src: 'https://nas.example.com/api/recordings/7/image', sizes: '512x512' }],
  })
})

test('recording metadata falls back to show title and Freetvarr album', () => {
  const metadata = recordingMetadataOf({
    recording: { title: 'Movie', episode_title: 'Movie', show_title_override: 'The Movie' },
    baseUrl,
  })
  assert.equal(metadata.title, 'The Movie')
  assert.equal(metadata.artist, 'The Movie')
  assert.equal(metadata.album, 'Freetvarr')
  assert.deepEqual(metadata.artwork, [])
  assert.equal(recordingMetadataOf({ recording: null, baseUrl }), null)
})

test('live metadata uses programme as title and channel as artist', () => {
  const metadata = liveMetadataOf({ programmeTitle: 'News', channelName: '7HD', artworkUrl: '/a.jpg', baseUrl })
  assert.equal(metadata.title, 'News')
  assert.equal(metadata.artist, '7HD')
  assert.equal(metadata.artwork[0].src, 'https://nas.example.com/a.jpg')
  assert.equal(liveMetadataOf({ channelName: '7HD', baseUrl }).title, '7HD')
  assert.equal(liveMetadataOf({ baseUrl }), null)
})

test('seek target clamps to the recording range', () => {
  assert.equal(seekTargetOf({ position: 5, duration: 100, delta: -10 }), 0)
  assert.equal(seekTargetOf({ position: 95, duration: 100, delta: 10 }), 100)
  assert.equal(seekTargetOf({ position: 50, duration: 0, delta: 10 }), 60)
})

test('position state rejects unknown durations and clamps position', () => {
  assert.equal(positionStateOf({ duration: 0, position: 1 }), null)
  assert.equal(positionStateOf({ duration: Infinity, position: 1 }), null)
  assert.deepEqual(positionStateOf({ duration: 60, position: 90 }), { duration: 60, position: 60, playbackRate: 1 })
})

test('recording actions seek by offset and live actions omit seeking', () => {
  const seeks = []
  const actions = recordingActionsOf({
    play() {}, pause() {}, stop() {}, seekTo: (t) => seeks.push(t), position: () => 50, duration: () => 100,
  })
  actions.seekbackward()
  actions.seekforward({ seekOffset: 30 })
  actions.seekto({ seekTime: 20 })
  actions.seekto({})
  assert.deepEqual(seeks, [40, 80, 20])
  const live = liveActionsOf({ play() {}, pause() {}, stop() {} })
  assert.equal(live.seekto, null)
  assert.equal(live.seekforward, null)
})

const fakeSession = () => {
  const handlers = {}
  return {
    handlers,
    positions: [],
    setActionHandler: (name, handler) => { handlers[name] = handler },
    setPositionState(state) { this.positions.push(state) },
  }
}

class FakeMetadata {
  constructor(init) { Object.assign(this, init) }
}

test('binding sets handlers, throttles position, and clears on close', () => {
  const session = fakeSession()
  let clock = 0
  const binding = createMediaSessionBinding({ session, MetadataCtor: FakeMetadata, nowMs: () => clock })
  const play = () => {}
  binding.bind({ metadata: { title: 'T', artist: 'A', album: 'B', artwork: [] }, actions: { play } })
  assert.equal(session.metadata.title, 'T')
  assert.equal(session.handlers.play, play)
  assert.equal(session.handlers.seekto, null)
  const state = { duration: 10, position: 1, playbackRate: 1 }
  binding.updatePosition(state)
  clock = POSITION_STATE_INTERVAL_MS - 1
  binding.updatePosition(state)
  clock = POSITION_STATE_INTERVAL_MS
  binding.updatePosition(state)
  assert.equal(session.positions.length, 2)
  binding.clear()
  assert.equal(session.metadata, null)
  assert.equal(session.handlers.play, null)
})

test('a binding that did not bind last cannot clear the session', () => {
  const session = fakeSession()
  const options = { session, MetadataCtor: FakeMetadata }
  const first = createMediaSessionBinding(options)
  const second = createMediaSessionBinding(options)
  first.bind({ metadata: { title: 'A', artist: '', album: '', artwork: [] }, actions: { play() {} } })
  second.clear()
  assert.equal(session.metadata.title, 'A')
  assert.equal(typeof session.handlers.play, 'function')
  first.clear()
  assert.equal(session.metadata, null)
})

test('binding is inert without mediaSession support', () => {
  const binding = createMediaSessionBinding({ session: undefined, MetadataCtor: undefined })
  binding.bind({ metadata: { title: 'T' }, actions: {} })
  binding.setPlaying(true)
  binding.updatePosition({ duration: 1, position: 0, playbackRate: 1 })
  binding.clear()
})
