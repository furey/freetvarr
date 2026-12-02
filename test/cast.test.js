import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import cookieParser from 'cookie-parser'
import express from 'express'

import { CAST_SENDER_SCRIPT_SOURCES, castableMediaHeaders } from '../src/cast-media.js'
import { createSignInGate } from '../src/sign-in-routes.js'
import { createSignInStore } from '../src/sign-in-store.js'
import {
  castSupportOf,
  castUrlOf,
  castMediaOf,
  castReachHintOf,
  castSeekPlanOf,
  castDeviceLabelOf,
  onTvScreenOf,
  isCurrentCastLoad,
  loadCastSdk,
  HLS_CONTENT_TYPE,
} from '../src/web/cast-target.js'
import { castActionOf, topBarActionsOf } from '../src/web/player-top-actions.js'
import { isAttending } from '../src/web/attention.js'

const MEDIA_ID = 'b'.repeat(32)
const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'
const IPAD_DESKTOP_MODE = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'

const serveWithSignIn = async () => {
  const configDir = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-cast-'))
  const store = await createSignInStore({ configDir })
  await store.setPassword('correct horse battery')
  const app = express()
  app.set('case sensitive routing', true)
  app.use(cookieParser())
  app.use(createSignInGate({ store }))
  app.get('/api/live/:session/:file', castableMediaHeaders, (req, res) => res.send('#EXTM3U'))
  app.get('/api/play/:session/:file', castableMediaHeaders, (req, res) => res.send('segment'))
  app.get('/api/settings', (req, res) => res.json({}))
  app.get('/api/images/:id', (req, res) => res.send('image'))
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening))
  })
  const base = `http://127.0.0.1:${server.address().port}`
  const send = (url, init = {}) => fetch(`${base}${url}`, { redirect: 'manual', ...init })
  return { send, close: () => new Promise((resolve) => server.close(resolve)) }
}

test('cast grant: a Cast device without a cookie reads a session playlist and segment, with CORS for the receiver page', async () => {
  const { send, close } = await serveWithSignIn()
  try {
    const origin = { headers: { origin: 'https://www.gstatic.com' } }
    const playlist = await send(`/api/live/${MEDIA_ID}/index.m3u8`, origin)
    assert.equal(playlist.status, 200)
    assert.equal(playlist.headers.get('access-control-allow-origin'), '*')
    assert.equal(playlist.headers.get('access-control-allow-credentials'), null)
    assert.equal(playlist.headers.get('cross-origin-resource-policy'), 'cross-origin')
    const segment = await send(`/api/play/${MEDIA_ID}/seg0.ts`, origin)
    assert.equal(segment.status, 200)
    assert.equal(segment.headers.get('access-control-allow-origin'), '*')
  } finally {
    await close()
  }
})

test('cast grant: nothing else opens up without a cookie', async () => {
  const { send, close } = await serveWithSignIn()
  try {
    for (const url of ['/api/settings', '/api/images/42', '/api/live/abc/index.m3u8', `/api/live/${MEDIA_ID.toUpperCase()}/index.m3u8`, `/api/live/${MEDIA_ID}/x/index.m3u8`]) {
      const res = await send(url)
      assert.equal(res.status, 401, url)
      assert.equal(res.headers.get('access-control-allow-origin'), null, url)
    }
    for (const method of ['DELETE', 'POST']) {
      assert.equal((await send(`/api/play/${MEDIA_ID}/heartbeat`, { method })).status, 401, method)
    }
  } finally {
    await close()
  }
})

test('cast grant: the page CSP allows only the Cast sender script folders on gstatic', () => {
  for (const source of CAST_SENDER_SCRIPT_SOURCES) {
    assert.match(source, /^https:\/\/www\.gstatic\.com\/.+\/$/)
  }
  assert.ok(!CAST_SENDER_SCRIPT_SOURCES.includes('https://www.gstatic.com'))
  assert.ok(!CAST_SENDER_SCRIPT_SOURCES.includes('https://www.gstatic.com/'))
})

test('castSupportOf: Chrome on a secure page loads the SDK; plain HTTP is insecure; Apple phones and other browsers get nothing', () => {
  assert.equal(castSupportOf({ hasChrome: true, userAgent: CHROME_ANDROID, secure: true }), 'sdk')
  assert.equal(castSupportOf({ hasChrome: true, userAgent: CHROME_ANDROID, secure: false }), 'insecure')
  assert.equal(castSupportOf({ hasChrome: true, userAgent: IPHONE, secure: true }), 'none')
  assert.equal(castSupportOf({ hasChrome: true, userAgent: IPAD_DESKTOP_MODE, maxTouchPoints: 5, secure: true }), 'none')
  assert.equal(castSupportOf({ hasChrome: false, userAgent: IPAD_DESKTOP_MODE, secure: true }), 'none')
})

test('castUrlOf: the receiver gets an absolute playlist URL on the page origin', () => {
  assert.equal(castUrlOf({ origin: 'https://nas.tail1234.ts.net', playlist: `/api/live/${MEDIA_ID}/index.m3u8` }),
    `https://nas.tail1234.ts.net/api/live/${MEDIA_ID}/index.m3u8`)
  assert.equal(castUrlOf({ origin: 'http://192.168.1.10:3000', playlist: `/api/play/${MEDIA_ID}/index.m3u8` }),
    `http://192.168.1.10:3000/api/play/${MEDIA_ID}/index.m3u8`)
})

test('castMediaOf: live is a LIVE HLS stream with no start time; a recording is BUFFERED from its start time', () => {
  const url = `https://tv.example.com/api/live/${MEDIA_ID}/index.m3u8`
  assert.deepEqual(castMediaOf({ url, live: true, title: 'News', subtitle: 'ABC', startTime: 30 }), {
    contentId: url,
    contentUrl: url,
    contentType: HLS_CONTENT_TYPE,
    streamType: 'LIVE',
    hlsSegmentFormat: 'ts',
    hlsVideoSegmentFormat: 'mpeg2_ts',
    title: 'News',
    subtitle: 'ABC',
    startTime: null,
  })
  const recording = castMediaOf({ url, live: false, startTime: 12.5 })
  assert.equal(recording.streamType, 'BUFFERED')
  assert.equal(recording.startTime, 12.5)
  assert.equal(castMediaOf({ url, live: false, startTime: -4 }).startTime, 0)
  assert.equal(HLS_CONTENT_TYPE, 'application/x-mpegurl')
})

test('castReachHintOf: warns only where the TV cannot reach the address', () => {
  assert.match(castReachHintOf('localhost'), /network address/)
  assert.match(castReachHintOf('127.0.0.1'), /network address/)
  assert.match(castReachHintOf('nas.tail1234.ts.net'), /Tailscale/)
  assert.equal(castReachHintOf('tv.example.com'), '')
  assert.equal(castReachHintOf('192.168.1.10'), '')
})

test('castSeekPlanOf: seeks on the TV inside the produced stream; restarts the session outside it', () => {
  assert.deepEqual(castSeekPlanOf({ target: 130, offset: 100, producedEnd: 60 }), { kind: 'seek', time: 30 })
  assert.deepEqual(castSeekPlanOf({ target: 400.7, offset: 100, producedEnd: 60 }), { kind: 'restart', offset: 400 })
  assert.deepEqual(castSeekPlanOf({ target: 50, offset: 100, producedEnd: 60 }), { kind: 'restart', offset: 50 })
  assert.deepEqual(castSeekPlanOf({ target: 120, offset: 100, producedEnd: NaN }), { kind: 'restart', offset: 120 })
})

test('onTvScreenOf: Cast shows the device name and a way back to this screen; AirPlay keeps its own wording', () => {
  assert.deepEqual(onTvScreenOf({ casting: true, device: 'Living Room TV', castHint: 'hint' }),
    { icon: 'cast-icon', detail: 'Living Room TV', hint: 'hint', backLabel: 'Watch here' })
  assert.equal(onTvScreenOf({ casting: true, device: '' }).detail, 'Chromecast')
  assert.equal(onTvScreenOf({ casting: true, device: 'TV', detail: 'Loading…' }).detail, 'Loading…')
  assert.deepEqual(onTvScreenOf({ casting: false, airplayHint: 'a' }),
    { icon: 'airplay-icon', detail: 'AirPlay', hint: 'a', backLabel: 'Watch on iPhone' })
  assert.equal(castDeviceLabelOf('  '), 'Chromecast')
})

test('castActionOf: hidden until a Cast device is found, on while casting', () => {
  assert.deepEqual(topBarActionsOf({ actions: [castActionOf({ available: false, playingOnTv: false })] }), [])
  const shown = castActionOf({ available: true, playingOnTv: false })
  assert.equal(shown.hidden, false)
  assert.equal(shown.ariaLabel, 'Cast')
  const casting = castActionOf({ available: false, playingOnTv: true, device: 'Living Room TV' })
  assert.equal(casting.hidden, false)
  assert.equal(casting.on, true)
  assert.equal(casting.ariaLabel, 'Cast: playing on Living Room TV')
})

test('isCurrentCastLoad: a late load failure counts only while the same run still casts', () => {
  assert.equal(isCurrentCastLoad({ run: 3, currentRun: 3, casting: true }), true)
  assert.equal(isCurrentCastLoad({ run: 3, currentRun: 3, casting: false }), false)
  assert.equal(isCurrentCastLoad({ run: 3, currentRun: 4, casting: true }), false)
})

test('isAttending: a session playing on a Cast device counts as watched while the local video sits paused', () => {
  const pausedVideo = { paused: true, ended: false }
  assert.equal(isAttending({ visible: false, video: pausedVideo, casting: true }), true)
  assert.equal(isAttending({ visible: true, video: pausedVideo, casting: false }), false)
})

test('loadCastSdk: adds the sender script once and resolves with the framework', async () => {
  const appended = []
  const win = {}
  const doc = { createElement: () => ({}), head: { append: (el) => appended.push(el) } }
  const loading = loadCastSdk({ win, doc, url: 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1' })
  assert.equal(loadCastSdk({ win, doc }), loading)
  assert.equal(appended.length, 1)
  win.cast = { framework: { name: 'framework' } }
  win.__onGCastApiAvailable(true)
  assert.deepEqual(await loading, { name: 'framework' })
})
