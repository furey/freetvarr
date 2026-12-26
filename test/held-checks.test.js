import { after, test } from 'node:test'
import assert from 'node:assert/strict'

import { answerApi, settle, stopPageTimers } from './setup/web-modules.js'

const { effectScope } = await import('../node_modules/vue/dist/vue.esm-browser.prod.js')
const { SettingsView } = await import('../src/web/views/settings-view.js')
const { SuggestionsSettingsView } = await import('../src/web/views/suggestions-settings-view.js')
const { ArrSettings } = await import('../src/web/components/arr-settings.js')
const { WelcomeView } = await import('../src/web/views/welcome-view.js')

after(stopPageTimers)

const openView = (view) => effectScope().run(() => view.setup({ section: '' }, { emit() {}, expose() {} }))

const holdClock = (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  return async (ms) => {
    await settle()
    t.mock.timers.tick(ms)
    await settle()
  }
}

test('Check again: a choice made during the check stays when the answer shows', async (t) => {
  const passes = holdClock(t)
  const server = { tierOverride: 'auto', tier: 'plus', tierReason: 'Fast', probe: { cores: 4 } }
  answerApi({
    'GET /api/for-you/settings': () => ({ ...server }),
    'POST /api/for-you/probe': () => ({ ...server }),
    'PUT /api/for-you/settings': ({ body }) => Object.assign(server, body, { tier: 'basic', tierReason: 'Set by you' }),
  })
  const view = openView(SuggestionsSettingsView)
  const check = view.checkAgain()
  await passes(100)
  await view.save({ tierOverride: 'basic' })
  await passes(1000)
  await check
  assert.equal(view.probing.value, false)
  assert.deepEqual([view.tierOverride.value, view.settings.value.tier, view.settings.value.tierReason], ['basic', 'basic', 'Set by you'])
  assert.deepEqual(view.settings.value.probe, { cores: 4 })
})

test('Setup, TVHeadend: a password typed during the check is kept, and the step stays open', async (t) => {
  const passes = holdClock(t)
  const sent = answerApi({ 'POST /api/tvh-test': { channels: 3 } })
  const view = openView(WelcomeView)
  view.step.value = 2
  view.tvhUrl.value = 'http://192.168.1.10:9981'
  view.tvhPassword.value = 'first'
  const saving = view.next()
  await passes(600)
  view.tvhPassword.value = 'second'
  await passes(1000)
  await saving
  assert.equal(sent.find(({ url }) => url === '/api/tvh-test').body.tvh_password, 'first')
  assert.equal(view.tvhPassword.value, 'second')
  assert.equal(view.step.value, 2)
})

test('Setup, TVHeadend: an unchanged password is stored and the step moves on', async (t) => {
  const passes = holdClock(t)
  answerApi({ 'POST /api/tvh-test': { channels: 3 } })
  const view = openView(WelcomeView)
  view.step.value = 2
  view.tvhUrl.value = 'http://192.168.1.10:9981'
  view.tvhPassword.value = 'first'
  const saving = view.next()
  await passes(600)
  await passes(1000)
  await saving
  assert.deepEqual([view.tvhPassword.value, view.tvhPasswordSet.value, view.step.value], ['', true, 3])
})

test('Auto-discover: an address or token typed during the search is kept', async (t) => {
  const passes = holdClock(t)
  answerApi({
    'POST /api/tvh-detect': { candidates: [{ url: 'http://192.168.1.10:9981' }] },
    'POST /api/discover-plex': { servers: [{ ip: '192.168.1.10', port: 32400 }] },
    'POST /api/plex-detect-token': { ok: true, source: 'Preferences.xml', plex_token_set: true },
  })
  const settings = openView(SettingsView)
  const setup = openView(WelcomeView)
  const searches = [settings.detectTvh(), settings.discoverPlex(), settings.detectPlexToken(), setup.detectTvh(), setup.detectPlexToken()]
  await passes(100)
  settings.tvhUrl.value = 'http://nas:9981'
  settings.plexUrl.value = 'http://nas:32400'
  settings.plexToken.value = 'typed'
  setup.tvhUrl.value = 'http://nas:9981'
  setup.plexToken.value = 'typed'
  await passes(1000)
  await Promise.all(searches)
  assert.deepEqual([settings.tvhUrl.value, settings.plexUrl.value, settings.plexToken.value], ['http://nas:9981', 'http://nas:32400', 'typed'])
  assert.deepEqual([setup.tvhUrl.value, setup.plexToken.value], ['http://nas:9981', 'typed'])
})

test('Setup, folders: an answer for a path that has changed since does not show', async (t) => {
  const passes = holdClock(t)
  answerApi({ 'POST /api/recordings-root-test': { ok: true, path: '/old' } })
  const view = openView(WelcomeView)
  const check = view.recordingsCheck.run()
  await passes(100)
  view.recordingsCheck.clear()
  await passes(1000)
  await check
  assert.equal(view.recordingsCheck.text, '')
  assert.equal(view.recordingsCheck.checking, false)
})

test('Setup, Plex: nothing connects on screen until the held answer shows', async (t) => {
  const passes = holdClock(t)
  answerApi({ 'POST /api/plex-sections': { sections: [{ key: '1', title: 'TV', type: 'show' }] }, 'POST /api/plex-libraries': { libraries: null } })
  const view = openView(WelcomeView)
  view.plexUrl.value = 'http://192.168.1.10:32400'
  await settle()
  const connect = view.connectPlex()
  await passes(100)
  assert.deepEqual([view.plexConnected.value, view.plexProbing.value], [false, true])
  await passes(1000)
  await connect
  assert.deepEqual([view.plexConnected.value, view.plexProbing.value, view.plexSections.value.length], [true, false, 1])
})

const arrPage = ({ hasKey, test: answer }) => {
  const app = { url: hasKey ? 'http://nas:8989' : '', hasKey, keySource: null, configFound: false }
  answerApi({
    'GET /api/arr': { sonarr: app, radarr: { ...app, url: '', hasKey: false }, unmonitorOnDelete: true },
    'POST /api/arr/sonarr/test': answer,
  })
  let page = null
  const view = effectScope().run(() => ArrSettings.setup({}, { expose: (methods) => { page = methods } }))
  return { view, load: page.load }
}

test('Sonarr: "Not tested" shows with no saved key, and nothing is tested', async () => {
  const { view, load } = arrPage({ hasKey: false })
  assert.equal(view.rowOf('sonarr'), null)
  await load()
  assert.equal(view.rowOf('sonarr').title, 'Not tested')
  assert.equal(view.isTesting('sonarr'), false)
})

test('Sonarr: a saved key is tested on opening, with the button checking and no one-second hold', async () => {
  let answer = null
  const { view, load } = arrPage({ hasKey: true, test: () => new Promise((resolve) => { answer = resolve }) })
  const startedAt = Date.now()
  const loading = load()
  await settle()
  assert.equal(view.isTesting('sonarr'), true)
  assert.deepEqual([view.rowOf('sonarr').title, view.rowOf('sonarr').detail], ['Key saved', 'http://nas:8989'])
  answer({ ok: true, version: '4.0' })
  await loading
  assert.equal(view.isTesting('sonarr'), false)
  assert.equal(view.rowOf('sonarr').title, 'Connected')
  assert.ok(Date.now() - startedAt < 900)
})

test('Sonarr: a failed test on opening shows the failure', async () => {
  const { view, load } = arrPage({ hasKey: true, test: () => { throw new Error('Too many requests') } })
  await load()
  assert.deepEqual([view.rowOf('sonarr').kind, view.rowOf('sonarr').title, view.isTesting('sonarr')], ['err', 'Not connected', false])
  assert.ok(view.rowOf('sonarr').detail)
})
