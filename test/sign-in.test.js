import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import cookieParser from 'cookie-parser'
import express from 'express'

import {
  CURRENT_PASSWORD_WRONG,
  SESSION_COOKIE,
  SIGN_IN_REQUIRED,
  createSignInGate,
  isOpenRequest,
  isTrustedProxy,
  mountSignInRoutes,
  parseTrustedProxies,
  signedInOf,
  skipCsrfForApiKey,
  trustProxyOf,
} from '../src/sign-in-routes.js'
import {
  SESSION_MAX_AGE_MS,
  SIGN_IN_FILE,
  createSignInStore,
  hashPassword,
  isOffSwitch,
  passwordProblemOf,
  sessionAgeOf,
  sessionValueOf,
  verifyPassword,
} from '../src/sign-in-store.js'
import { createFailureWindow, signInClientKeyOf } from '../src/sign-in-limits.js'
import { resetConfirm, signInGuardDialog } from '../src/web/confirm-copy.js'
import { TYPE_CURRENT_PASSWORD_MESSAGE, guardBodyOf, guardProblemOf, keepsGuardOpen, passwordFieldsOf, proxyChoicesOf, proxyIdentityText, signInStateText } from '../src/web/sign-in-text.js'
import { searchSettings } from '../src/web/settings-index.js'
import { readFileSync } from 'node:fs'

const PASSWORD = 'correct horse battery'
const MEDIA_ID = 'a'.repeat(32)

const tempDir = () => fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-sign-in-'))

const storeWithPassword = async ({ envSwitch } = {}) => {
  const configDir = await tempDir()
  const store = await createSignInStore({ configDir, envSwitch })
  await store.setPassword(PASSWORD)
  return { store, configDir }
}

const passThrough = (req, res, next) => next()
const rejectAll = (req, res) => res.status(403).json({ error: 'csrf' })

const serve = async ({ store, csrf = passThrough, trustProxy = trustProxyOf([]), failedSignIns }) => {
  const app = express()
  app.set('case sensitive routing', true)
  app.set('trust proxy', trustProxy)
  app.use(express.json())
  app.use(express.urlencoded({ extended: false }))
  app.use(cookieParser())
  app.use(createSignInGate({ store }))
  app.get('/healthz', (req, res) => res.json({ ok: true }))
  app.get('/guide/xmltv.xml', (req, res) => res.type('xml').send('<tv/>'))
  app.get('/api/live/:session/:file', (req, res) => res.send('segment'))
  app.get('/api/play/:session/:file', (req, res) => res.send('segment'))
  app.get('/api/settings', (req, res) => res.json({ via: req.signedInVia ?? null }))
  app.get('/api/activity/:id', (req, res) => res.json({ id: req.params.id }))
  app.get('/api/headers', (req, res) => res.json({ login: req.get('tailscale-user-login') ?? null }))
  app.post('/api/record', skipCsrfForApiKey(csrf), (req, res) => res.json({ ok: true }))
  mountSignInRoutes({ app, csrf: skipCsrfForApiKey(csrf), limiter: passThrough, store, failedSignIns })
  app.get(['/', '/index.html'], (req, res) => res.type('html').send('<meta name="freetvarr-health">'))
  app.get('/app.js', (req, res) => res.type('js').send(''))
  app.get('/manifest.webmanifest', (req, res) => res.json({}))
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening))
  })
  const base = `http://127.0.0.1:${server.address().port}`
  const send = (url, init = {}) => fetch(`${base}${url}`, { redirect: 'manual', ...init })
  return { send, base, close: () => new Promise((resolve) => server.close(resolve)) }
}

const sessionCookieOf = (res) => res.headers.getSetCookie().find((line) => line.startsWith(`${SESSION_COOKIE}=`))

const signIn = async (send, password = PASSWORD) => send('/login', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin' },
  body: new URLSearchParams({ username: 'Freetvarr', password }).toString(),
})

const fakeReq = ({ headers = {}, address = '127.0.0.1', cookies = {} } = {}) => ({
  cookies,
  socket: { remoteAddress: address },
  get: (name) => headers[name.toLowerCase()],
})

test('hashPassword: verifyPassword accepts the password and rejects others', async () => {
  const stored = await hashPassword(PASSWORD)
  assert.match(stored, /^scrypt\$32768\$8\$1\$/)
  assert.equal(await verifyPassword({ password: PASSWORD, stored }), true)
  assert.equal(await verifyPassword({ password: 'wrong password', stored }), false)
  assert.equal(await verifyPassword({ password: undefined, stored }), false)
})

test('passwordProblemOf: needs 8 to 256 characters', () => {
  assert.match(passwordProblemOf('short'), /at least 8/)
  assert.match(passwordProblemOf('x'.repeat(257)), /at most 256/)
  assert.equal(passwordProblemOf(undefined) !== null, true)
  assert.equal(passwordProblemOf(PASSWORD), null)
})

test('isOffSwitch: off, 0, false, and no turn sign-in off', () => {
  for (const word of ['off', 'OFF', ' 0 ', 'false', 'no']) assert.equal(isOffSwitch(word), true, word)
  for (const word of ['', 'on', undefined, '1']) assert.equal(isOffSwitch(word), false, String(word))
})

test('sessionAgeOf: accepts a signed session until 180 days, and rejects a forged one', () => {
  const value = sessionValueOf({ issuedAt: 1_000, key: 'k' })
  assert.equal(sessionAgeOf({ value, now: 5_000, key: 'k' }), 4_000)
  assert.equal(sessionAgeOf({ value, now: 1_000 + SESSION_MAX_AGE_MS, key: 'k' }), null)
  assert.equal(sessionAgeOf({ value, now: 5_000, key: 'other' }), null)
  assert.equal(sessionAgeOf({ value: `2000.${value.split('.')[1]}`, now: 5_000, key: 'k' }), null)
  assert.equal(sessionAgeOf({ value: 'junk', now: 5_000, key: 'k' }), null)
})

test('createSignInStore: writes a file only its owner reads, and a restart reads it back', async () => {
  const { store, configDir } = await storeWithPassword()
  const file = path.join(configDir, SIGN_IN_FILE)
  assert.equal((await fs.stat(file)).mode & 0o777, 0o600)
  assert.doesNotMatch(await fs.readFile(file, 'utf8'), new RegExp(PASSWORD))
  const again = await createSignInStore({ configDir })
  assert.equal(again.isOn(), true)
  assert.equal(await again.checkPassword(PASSWORD), true)
  await again.turnOff()
  await assert.rejects(fs.access(file))
  assert.equal(again.isOn(), false)
})

test('createSignInStore: FREETVARR_LOGIN=off keeps the password but turns sign-in off', async () => {
  const { store } = await storeWithPassword({ envSwitch: 'off' })
  assert.equal(store.hasPassword(), true)
  assert.equal(store.isOn(), false)
})

test('createSignInStore: a new password or sign-out-everywhere ends old sessions', async () => {
  const { store } = await storeWithPassword()
  const first = store.newSession(1_000)
  assert.equal(store.sessionAgeOf({ value: first, now: 2_000 }), 1_000)
  await store.signOutEveryDevice()
  assert.equal(store.sessionAgeOf({ value: first, now: 2_000 }), null)
  const second = store.newSession(1_000)
  await store.setPassword('another long password')
  assert.equal(store.sessionAgeOf({ value: second, now: 2_000 }), null)
})

test('createSignInStore: an API key works until it is deleted, and only its digest is stored', async () => {
  const { store, configDir } = await storeWithPassword()
  const key = await store.issueApiKey()
  assert.equal(store.isApiKey(key), true)
  assert.equal(store.isApiKey(`${key}x`), false)
  assert.doesNotMatch(await fs.readFile(path.join(configDir, SIGN_IN_FILE), 'utf8'), new RegExp(key))
  await store.removeApiKey()
  assert.equal(store.isApiKey(key), false)
})

test('isOpenRequest: lets through the health check, guide feed, sign-in page, media, and static files', () => {
  const open = (method, reqPath) => isOpenRequest({ method, path: reqPath })
  assert.equal(open('GET', '/healthz'), true)
  assert.equal(open('GET', '/guide/xmltv.xml'), true)
  assert.equal(open('GET', '/login'), true)
  assert.equal(open('POST', '/login'), true)
  assert.equal(open('GET', `/api/live/${MEDIA_ID}/index.m3u8`), true)
  assert.equal(open('GET', `/api/play/${MEDIA_ID}/seg3.ts`), true)
  assert.equal(open('GET', '/manifest.webmanifest'), true)
  assert.equal(open('GET', '/styles/sign-in.css'), true)
  assert.equal(open('GET', '/'), false)
  assert.equal(open('GET', '/index.html'), false)
  assert.equal(open('GET', '/api/settings'), false)
  assert.equal(open('GET', '/api/live/abcdef0123456789/index.m3u8'), false)
  assert.equal(open('POST', `/api/live/${MEDIA_ID}/hold`), false)
  assert.equal(open('DELETE', '/healthz'), false)
})

test('isTrustedProxy: loopback and listed addresses only', () => {
  const trustedProxies = parseTrustedProxies('192.168.1.20, fd00::5 nonsense')
  assert.deepEqual(trustedProxies, ['192.168.1.20', 'fd00::5'])
  assert.equal(isTrustedProxy({ address: '127.0.0.1' }), true)
  assert.equal(isTrustedProxy({ address: '::ffff:127.0.0.1' }), true)
  assert.equal(isTrustedProxy({ address: '::1' }), true)
  assert.equal(isTrustedProxy({ address: '::ffff:192.168.1.20', trustedProxies }), true)
  assert.equal(isTrustedProxy({ address: '192.168.1.21', trustedProxies }), false)
})

test('signedInOf: the trusted header counts only from a trusted proxy, and only once picked', async () => {
  const { store } = await storeWithPassword()
  const headers = { 'tailscale-user-login': 'alice@example.com' }
  assert.equal(signedInOf({ req: fakeReq({ headers }), store, trustedProxies: [], now: 0 }), null)
  await store.setTrustedHeader('tailscale-user-login')
  assert.deepEqual(signedInOf({ req: fakeReq({ headers }), store, trustedProxies: [], now: 0 }), { via: 'header', as: 'alice@example.com' })
  assert.equal(signedInOf({ req: fakeReq({ headers, address: '192.168.1.50' }), store, trustedProxies: [], now: 0 }), null)
  assert.equal(signedInOf({ req: fakeReq({ headers: { 'remote-user': 'bob' } }), store, trustedProxies: [], now: 0 }), null)
})

test('gate: with no password, every request passes as before', async () => {
  const store = await createSignInStore({ configDir: await tempDir() })
  const { send, close } = await serve({ store })
  try {
    assert.equal((await send('/')).status, 200)
    assert.equal((await send('/api/settings')).status, 200)
    assert.equal((await send('/login')).headers.get('location'), '/')
  } finally {
    await close()
  }
})

test('gate: signed out, the page shell and the API are closed and the open paths stay open', async () => {
  const { store } = await storeWithPassword()
  const { send, close } = await serve({ store })
  try {
    const shell = await send('/', { headers: { accept: 'text/html' } })
    assert.equal(shell.status, 302)
    assert.equal(shell.headers.get('location'), '/login')
    assert.equal((await shell.text()).includes('freetvarr-health'), false)
    const indexPage = await send('/index.html', { headers: { accept: 'text/html' } })
    assert.equal(indexPage.headers.get('location'), '/login')
    const api = await send('/api/settings')
    assert.equal(api.status, 401)
    assert.equal((await api.json()).code, SIGN_IN_REQUIRED)
    for (const url of ['/healthz', '/guide/xmltv.xml', `/api/live/${MEDIA_ID}/index.m3u8`, `/api/play/${MEDIA_ID}/seg1.ts`, '/app.js', '/manifest.webmanifest']) {
      assert.equal((await send(url)).status, 200, url)
    }
    const page = await send('/login')
    assert.equal(page.status, 200)
    assert.match(await page.text(), /autocomplete="current-password"/)
  } finally {
    await close()
  }
})

test('gate: a wrong password stays out, the right one gets a lax HttpOnly session for 180 days', async () => {
  const { store } = await storeWithPassword()
  const { send, close } = await serve({ store })
  try {
    const wrong = await signIn(send, 'not the password')
    assert.equal(wrong.status, 401)
    assert.equal(sessionCookieOf(wrong), undefined)
    const right = await signIn(send)
    assert.equal(right.status, 303)
    assert.equal(right.headers.get('location'), '/')
    const cookie = sessionCookieOf(right)
    assert.match(cookie, /HttpOnly/)
    assert.match(cookie, /SameSite=Lax/)
    assert.match(cookie, new RegExp(`Max-Age=${SESSION_MAX_AGE_MS / 1000}`))
    assert.doesNotMatch(cookie, /Secure/)
    const pair = cookie.split(';')[0]
    const shell = await send('/', { headers: { cookie: pair } })
    assert.equal(shell.status, 200)
    assert.deepEqual(await (await send('/api/settings', { headers: { cookie: pair } })).json(), { via: 'cookie' })
    assert.equal((await send('/login', { headers: { cookie: pair } })).headers.get('location'), '/')
  } finally {
    await close()
  }
})

test('gate: a cross-site sign-in form is refused', async () => {
  const { store } = await storeWithPassword()
  const { send, close } = await serve({ store })
  try {
    const res = await send('/login', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'cross-site' },
      body: new URLSearchParams({ password: PASSWORD }).toString(),
    })
    assert.equal(res.status, 403)
    assert.equal(sessionCookieOf(res), undefined)
  } finally {
    await close()
  }
})

test('gate: an API key signs in and skips the CSRF check; a cookie session does not', async () => {
  const { store } = await storeWithPassword()
  const key = await store.issueApiKey()
  const { send, close } = await serve({ store, csrf: rejectAll })
  try {
    const withKey = await send('/api/record', { method: 'POST', headers: { authorization: `Bearer ${key}` } })
    assert.equal(withKey.status, 200)
    const badKey = await send('/api/record', { method: 'POST', headers: { authorization: 'Bearer nope' } })
    assert.equal(badKey.status, 401)
    const pair = sessionCookieOf(await signIn(send)).split(';')[0]
    const withCookie = await send('/api/record', { method: 'POST', headers: { cookie: pair } })
    assert.equal(withCookie.status, 403)
  } finally {
    await close()
  }
})

test('gate: the picked proxy header signs in a loopback request', async () => {
  const { store } = await storeWithPassword()
  await store.setTrustedHeader('remote-user')
  const { send, close } = await serve({ store })
  try {
    assert.deepEqual(await (await send('/api/settings', { headers: { 'remote-user': 'bob' } })).json(), { via: 'header' })
    assert.equal((await send('/api/settings', { headers: { 'tailscale-user-login': 'bob' } })).status, 401)
  } finally {
    await close()
  }
})

test('routes: turning sign-in on keeps this browser signed in, and turning it off opens Freetvarr', async () => {
  const store = await createSignInStore({ configDir: await tempDir() })
  const { send, close } = await serve({ store })
  try {
    const short = await send('/api/sign-in/password', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'short' }) })
    assert.equal(short.status, 400)
    const on = await send('/api/sign-in/password', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: PASSWORD }) })
    assert.equal(on.status, 200)
    assert.equal((await on.json()).on, true)
    const pair = sessionCookieOf(on).split(';')[0]
    assert.equal((await send('/api/settings')).status, 401)
    const summary = await (await send('/api/sign-in', { headers: { cookie: pair } })).json()
    assert.equal(summary.signed_in_via, 'cookie')
    assert.equal(summary.api_key_set, false)
    const made = await (await send('/api/sign-in/api-key', { method: 'POST', headers: { cookie: pair, 'content-type': 'application/json' }, body: JSON.stringify({ current_password: PASSWORD }) })).json()
    assert.match(made.api_key, /^[\w-]{43}$/)
    const header = await send('/api/sign-in/trusted-header', { method: 'PUT', headers: { cookie: pair, 'content-type': 'application/json' }, body: JSON.stringify({ header: 'x-anything', current_password: PASSWORD }) })
    assert.equal(header.status, 400)
    const off = await send('/api/sign-in', { method: 'DELETE', headers: { cookie: pair, 'content-type': 'application/json' }, body: JSON.stringify({ current_password: PASSWORD }) })
    assert.equal((await off.json()).on, false)
    assert.equal((await send('/api/settings')).status, 200)
  } finally {
    await close()
  }
})

test('resetConfirm: says the sign-in password stays', () => {
  assert.ok(resetConfirm({ mediaRoot: '/media/tv' }).body.some((line) => line.includes('sign-in password')))
})

test('sign-in text: state lines, proxy choices, and the proxy identity', () => {
  assert.match(signInStateText({}), /^Off\./)
  assert.match(signInStateText({}, { choosing: true }), /Save password/)
  assert.match(signInStateText({ password_set: true, turned_off_by_env: true }), /FREETVARR_LOGIN=off/)
  assert.match(signInStateText({ password_set: true, signed_in_via: 'header', signed_in_as: 'alice@example.com' }), /alice@example\.com/)
  assert.deepEqual(proxyChoicesOf(['tailscale-user-login', 'remote-user', 'x-other']).map(({ value }) => value), ['', 'tailscale-user-login', 'remote-user'])
  assert.equal(proxyIdentityText({ header: 'tailscale-user-login', value: 'alice@example.com' }), 'This browser came through a proxy on this computer as alice@example.com (Tailscale-User-Login).')
  assert.equal(proxyIdentityText(null), '')
})

const json = (body, headers = {}) => ({ headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })

test('isOpenRequest: refuses case, slash, dot, and percent variants of a path', () => {
  const variants = [
    '/INDEX.HTML', '/Index.Html', '/index.HTML', '/API/activity/1.x', '/Api/settings.js', '//api/settings.js',
    '/api/../index.html', '/x/../index.html', '/%2e%2e/index.html', '/api/%2e%2e/app.js', '/api%2fsettings.js',
    '/./app.js', '/Healthz', `/API/live/${MEDIA_ID}/index.m3u8`, '/Login', '/app.JS', '/a\\b.js',
  ]
  for (const variant of variants) assert.equal(isOpenRequest({ method: 'GET', path: variant }), false, variant)
  assert.equal(isOpenRequest({ method: 'POST', path: '/LOGIN' }), false)
})

test('gate: case and path variants never reach the shell or the API while signed out', async () => {
  const { store } = await storeWithPassword()
  const { send, close } = await serve({ store })
  try {
    for (const url of ['/INDEX.HTML', '/Index.Html', '/API/activity/1.x', '/api/activity/1.x', '//api/activity/1.x', '/api/../index.html', '/%2e%2e/index.html', '/api/%2e%2e/index.html']) {
      const res = await send(url, { headers: { accept: 'text/html' } })
      assert.ok([302, 401].includes(res.status), `${url}: ${res.status}`)
      assert.equal((await res.text()).includes('freetvarr-health'), false, url)
    }
  } finally {
    await close()
  }
})

test('gate: a proxy header from an untrusted socket is removed before the routes see it', async () => {
  const { store } = await storeWithPassword()
  await store.setTrustedHeader('tailscale-user-login')
  const headers = { 'tailscale-user-login': 'mallory@example.com', 'remote-user': 'mallory' }
  const req = { ...fakeReq({ headers, address: '192.168.1.50' }), headers: { ...headers }, method: 'GET', path: '/api/settings' }
  const res = { setHeader: () => {}, status: () => ({ json: () => {} }) }
  createSignInGate({ store })(req, res, () => {})
  assert.equal(req.headers['tailscale-user-login'], undefined)
  assert.equal(req.headers['remote-user'], undefined)
})

test('trustProxyOf: Express trusts loopback and the listed proxies for the client address', () => {
  const app = express()
  app.set('trust proxy', trustProxyOf(parseTrustedProxies('192.168.1.20')))
  const trusts = app.get('trust proxy fn')
  assert.equal(trusts('127.0.0.1', 0), true)
  assert.equal(trusts('192.168.1.20', 0), true)
  assert.equal(trusts('192.168.1.21', 0), false)
})

test('routes: sign-in changes need the current password', async () => {
  const { store } = await storeWithPassword()
  const { send, close } = await serve({ store })
  try {
    const pair = sessionCookieOf(await signIn(send)).split(';')[0]
    const cookie = { cookie: pair }
    const guarded = [
      ['PUT', '/api/sign-in/password', { password: 'a new long password' }],
      ['DELETE', '/api/sign-in', {}],
      ['POST', '/api/sign-in/api-key', {}],
      ['PUT', '/api/sign-in/trusted-header', { header: 'remote-user' }],
    ]
    for (const [method, url, body] of guarded) {
      const missing = await send(url, { method, ...json(body, cookie) })
      assert.equal(missing.status, 403, `${method} ${url}`)
      assert.equal((await missing.json()).code, CURRENT_PASSWORD_WRONG)
    }
    assert.equal(store.trustedHeader(), null)
    assert.equal(store.hasApiKey(), false)
    const changed = await send('/api/sign-in/trusted-header', { method: 'PUT', ...json({ header: 'remote-user', current_password: PASSWORD }, cookie) })
    assert.equal(changed.status, 200)
    assert.equal(store.trustedHeader(), 'remote-user')
  } finally {
    await close()
  }
})

test('routes: FREETVARR_LOGIN=off lets a forgotten password be replaced without the old one', async () => {
  const { store } = await storeWithPassword({ envSwitch: 'off' })
  const { send, close } = await serve({ store })
  try {
    const res = await send('/api/sign-in/password', { method: 'PUT', ...json({ password: 'a new long password' }) })
    assert.equal(res.status, 200)
    assert.equal(await store.checkPassword('a new long password'), true)
  } finally {
    await close()
  }
})

test('routes: an API key cannot change sign-in', async () => {
  const { store } = await storeWithPassword()
  const key = await store.issueApiKey()
  const { send, close } = await serve({ store })
  try {
    const auth = { authorization: `Bearer ${key}` }
    assert.equal((await send('/api/sign-in', { headers: auth })).status, 200)
    for (const [method, url] of [['PUT', '/api/sign-in/password'], ['DELETE', '/api/sign-in'], ['POST', '/api/sign-in/api-key'], ['DELETE', '/api/sign-in/api-key'], ['PUT', '/api/sign-in/trusted-header'], ['POST', '/api/sign-in/sign-out-others']]) {
      const res = await send(url, { method, ...json({ password: 'a new long password', current_password: PASSWORD, header: 'remote-user' }, auth) })
      assert.equal(res.status, 403, `${method} ${url}`)
    }
    assert.equal(store.isApiKey(key), true)
    assert.equal(await store.checkPassword(PASSWORD), true)
  } finally {
    await close()
  }
})

test('routes: a wrong current password is refused, and the sixth try in a minute is rate limited', async () => {
  const { store } = await storeWithPassword()
  const { send, close } = await serve({ store })
  try {
    const pair = sessionCookieOf(await signIn(send)).split(';')[0]
    const statuses = []
    for (let i = 0; i < 6; i += 1) {
      const res = await send('/api/sign-in', { method: 'DELETE', ...json({ current_password: 'not it at all' }, { cookie: pair }) })
      statuses.push(res.status)
    }
    assert.deepEqual(statuses, [403, 403, 403, 403, 403, 429])
    assert.equal(store.isOn(), true)
  } finally {
    await close()
  }
})

test('passwordFieldsOf: Password and Confirm password before a password exists, then Current, New, and Confirm new', () => {
  assert.deepEqual(passwordFieldsOf({}), { current: false, password: 'Password', confirm: 'Confirm password' })
  assert.deepEqual(passwordFieldsOf({ password_set: true }), { current: true, password: 'New password', confirm: 'Confirm new password' })
  assert.deepEqual(passwordFieldsOf({ password_set: true, turned_off_by_env: true }), { current: false, password: 'New password', confirm: 'Confirm new password' })
})

test('settings search: type it again and confirm new password both find the confirm field', () => {
  for (const query of ['type it again', 'confirm new password']) {
    assert.ok(searchSettings(query).slice(0, 3).some(({ label }) => label === 'Confirm password'), query)
  }
})

test('SignInSettingsView: renders nothing until the sign-in state has loaded', () => {
  const source = readFileSync(new URL('../src/web/views/sign-in-settings-view.js', import.meta.url), 'utf8')
  assert.match(source, /v-else-if="loaded"/)
  assert.match(source, /loaded = computed\(\(\) => signInState\.value !== null\)/)
  assert.doesNotMatch(source, /const state = ref\(/)
})

test('signInGuardDialog: each protected action names itself in the title and the button', () => {
  assert.equal(signInGuardDialog({ action: 'change-password' }).confirmLabel, 'Change password')
  assert.equal(signInGuardDialog({ action: 'turn-off' }).danger, true)
  assert.equal(signInGuardDialog({ action: 'api-key' }).title, 'Make an API key')
  assert.equal(signInGuardDialog({ action: 'api-key', replacing: true }).title, 'Make a new API key?')
  assert.equal(signInGuardDialog({ action: 'proxy', header: 'tailscale-user-login' }).title, 'Turn on the Tailscale sign-in proxy')
  assert.equal(signInGuardDialog({ action: 'proxy', header: 'remote-user' }).title, 'Turn on the Remote-User sign-in proxy')
  assert.equal(signInGuardDialog({ action: 'proxy', header: '' }).title, 'Turn off the sign-in proxy')
  assert.equal(signInGuardDialog({ action: 'proxy', header: 'tailscale-user-login' }).confirmLabel, 'Turn on Tailscale')
  for (const action of ['change-password', 'turn-off', 'api-key', 'proxy']) assert.ok(signInGuardDialog({ action }).failure, action)
})

test('guard dialog: asks for the password only when one is needed, and keeps the dialog open on a wrong one', () => {
  assert.equal(guardProblemOf({ needsPassword: true, typed: '' }), TYPE_CURRENT_PASSWORD_MESSAGE)
  assert.equal(guardProblemOf({ needsPassword: true, typed: 'x' }), null)
  assert.equal(guardProblemOf({ needsPassword: false, typed: '' }), null)
  assert.deepEqual(guardBodyOf({ needsPassword: true, typed: 'secret words' }), { current_password: 'secret words' })
  assert.deepEqual(guardBodyOf({ needsPassword: false, typed: 'ignored' }), {})
  assert.equal(keepsGuardOpen({ code: CURRENT_PASSWORD_WRONG }), true)
  assert.equal(keepsGuardOpen({ code: 'rate-limited' }), true)
  assert.equal(keepsGuardOpen({ code: 'offline' }), false)
})

test('SignInSettingsView: no inline current password field; protected actions go through the dialog', () => {
  const source = readFileSync(new URL('../src/web/views/sign-in-settings-view.js', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /sign-in-current-password/)
  assert.match(source, /<confirm-dialog :open="Boolean\(guard\)"/)
  for (const action of ['change-password', 'turn-off', 'proxy', 'api-key']) assert.match(source, new RegExp(`action: '${action}'`), action)
})

const postLogin = (send, { password = PASSWORD, headers = {} } = {}) => send('/login', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
  body: new URLSearchParams({ password }).toString(),
})

test('signInClientKeyOf: one key per IPv4 address and per IPv6 /64', () => {
  assert.equal(signInClientKeyOf('192.168.1.10'), '192.168.1.10')
  assert.equal(signInClientKeyOf('::ffff:192.168.1.10'), '192.168.1.10')
  assert.equal(signInClientKeyOf('::ffff:c0a8:10a'), '192.168.1.10')
  assert.notEqual(signInClientKeyOf('::ffff:192.168.1.10'), signInClientKeyOf('::ffff:192.168.1.11'))
  assert.equal(signInClientKeyOf('2001:db8:1:2:aaaa::1'), '2001:db8:1:2::/64')
  assert.equal(signInClientKeyOf('2001:0db8:0001:0002:bbbb:cccc:dddd:eeee'), '2001:db8:1:2::/64')
  assert.equal(signInClientKeyOf('fe80::1%en0'), 'fe80:0:0:0::/64')
  assert.equal(signInClientKeyOf('::1'), '0:0:0:0::/64')
  assert.equal(signInClientKeyOf('64:ff9b::192.0.2.1'), '64:ff9b:0:0::/64')
  assert.notEqual(signInClientKeyOf('2001:db8:1:2::1'), signInClientKeyOf('2001:db8:1:3::1'))
  assert.equal(signInClientKeyOf(undefined), 'unknown')
})

test('createFailureWindow: fills at the limit and empties after the window', () => {
  let clock = 0
  const window = createFailureWindow({ limit: 2, windowMs: 1000, now: () => clock })
  window.record()
  assert.equal(window.isFull(), false)
  window.record()
  assert.equal(window.isFull(), true)
  clock = 1001
  assert.equal(window.isFull(), false)
})

test('routes: after too many wrong passwords from anywhere, even the right one waits', async () => {
  const { store } = await storeWithPassword()
  const { send, close } = await serve({ store, failedSignIns: createFailureWindow({ limit: 2 }) })
  try {
    const sameOrigin = { 'sec-fetch-site': 'same-origin' }
    assert.equal((await postLogin(send, { password: 'wrong password 1', headers: sameOrigin })).status, 401)
    assert.equal((await postLogin(send, { password: 'wrong password 2', headers: { 'sec-fetch-site': 'cross-site' } })).status, 403)
    assert.equal((await postLogin(send, { password: 'wrong password 3', headers: sameOrigin })).status, 401)
    const blocked = await postLogin(send, { headers: sameOrigin })
    assert.equal(blocked.status, 429)
    assert.match(await blocked.text(), /Devices that are signed in keep working/)
    assert.equal(sessionCookieOf(blocked), undefined)
  } finally {
    await close()
  }
})

test('routes: a direct sign-in form from another origin is refused when Sec-Fetch-Site is missing', async () => {
  const { store } = await storeWithPassword()
  const { send, base, close } = await serve({ store, trustProxy: false })
  try {
    assert.equal((await postLogin(send, { headers: { origin: 'http://attacker.example' } })).status, 403)
    assert.equal((await postLogin(send, { headers: { origin: 'null' } })).status, 403)
    assert.equal((await postLogin(send, { headers: { origin: base } })).status, 303)
    assert.equal((await send('/login')).headers.get('referrer-policy'), 'same-origin')
    assert.equal((await postLogin(send)).status, 303)
  } finally {
    await close()
  }
})

