import net from 'node:net'
import path from 'node:path'

import { GUIDE_FEED_PATH } from './guide-feed.js'
import { RATE_LIMITED_MESSAGE, createRateLimiter } from './rate-limits.js'
import { createFailureWindow, signInClientKeyOf } from './sign-in-limits.js'
import { signInPage } from './sign-in-page.js'
import { SESSION_MAX_AGE_MS, TRUSTED_HEADERS, passwordProblemOf } from './sign-in-store.js'

export const SESSION_COOKIE = 'freetvarr.session'
export const SIGN_IN_PATH = '/login'
export const SIGN_IN_REQUIRED = 'sign-in-required'
export const SIGN_IN_REQUIRED_MESSAGE = 'Sign in to Freetvarr first.'
export const WRONG_PASSWORD_MESSAGE = 'That password is wrong. Check it, then try again.'
export const SIGN_IN_ATTEMPT_LIMIT = 5
export const CURRENT_PASSWORD_WRONG = 'current-password-wrong'
export const CURRENT_PASSWORD_MESSAGE = 'The current password is wrong. Check it, then try again.'

export const createSignInGate = ({ store, trustedProxies = [], now = Date.now }) => (req, res, next) => {
  if (!store.isOn()) return next()
  dropUntrustedProxyHeaders({ req, trustedProxies })
  const signedIn = signedInOf({ req, store, trustedProxies, now: now() })
  if (signedIn) {
    req.signedInVia = signedIn.via
    req.signedInAs = signedIn.as ?? null
    if (signedIn.renew) setSessionCookie({ req, res, value: store.newSession(now()) })
    return next()
  }
  if (isOpenRequest(req)) return next()
  refuse({ req, res })
}

export const skipCsrfForApiKey = (csrf) => (req, res, next) => (req.signedInVia === 'key' ? next() : csrf(req, res, next))

export const trustProxyOf = (trustedProxies = []) => ['loopback', ...trustedProxies]

export const mountSignInRoutes = ({
  app, csrf, limiter, store, trustedProxies = [], build = '', now = Date.now, failedSignIns = createFailureWindow({ now }),
}) => {
  const keyGenerator = (req) => signInClientKeyOf(req.ip)
  const attemptLimiter = createRateLimiter({ limit: SIGN_IN_ATTEMPT_LIMIT, keyGenerator, handler: sendRateLimitedPage({ build }) })
  const currentPasswordLimiter = createRateLimiter({ limit: SIGN_IN_ATTEMPT_LIMIT, keyGenerator, skipSuccessfulRequests: true })
  const currentPassword = [currentPasswordLimiter, requireCurrentPassword(store)]
  const summary = (req) => summaryOf({ req, store, trustedProxies })

  app.use(SIGN_IN_PATH, sendOriginOnSignInForms)
  app.use('/api/sign-in', refuseApiKeyWrites)

  app.get(SIGN_IN_PATH, (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    if (!store.isOn() || req.signedInVia) return res.redirect(SIGN_IN_DONE_PATH)
    res.type('html').send(signInPage({ build }))
  })

  app.post(SIGN_IN_PATH, refuseCrossSiteSignIn({ build }), attemptLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    if (!store.isOn()) return res.redirect(303, SIGN_IN_DONE_PATH)
    if (failedSignIns.isFull()) return res.status(429).type('html').send(signInPage({ error: TOO_MANY_FAILURES_MESSAGE, build }))
    if (!(await store.checkPassword(req.body?.password))) {
      failedSignIns.record()
      return res.status(401).type('html').send(signInPage({ error: WRONG_PASSWORD_MESSAGE, build }))
    }
    setSessionCookie({ req, res, value: store.newSession(now()) })
    res.redirect(303, SIGN_IN_DONE_PATH)
  })

  app.post('/api/sign-out', csrf, (req, res) => {
    clearSessionCookie({ req, res })
    res.json({ ok: true, path: SIGN_IN_PATH })
  })

  app.get('/api/sign-in', (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.json(summary(req))
  })

  app.put('/api/sign-in/password', csrf, limiter, currentPassword, async (req, res) => {
    const problem = passwordProblemOf(req.body?.password)
    if (problem) return res.status(400).json({ error: problem })
    await store.setPassword(req.body.password)
    setSessionCookie({ req, res, value: store.newSession(now()) })
    res.json(summary(req))
  })

  app.delete('/api/sign-in', csrf, limiter, currentPassword, async (req, res) => {
    await store.turnOff()
    clearSessionCookie({ req, res })
    res.json(summary(req))
  })

  app.post('/api/sign-in/sign-out-others', csrf, limiter, requirePassword(store), async (req, res) => {
    await store.signOutEveryDevice()
    setSessionCookie({ req, res, value: store.newSession(now()) })
    res.json(summary(req))
  })

  app.post('/api/sign-in/api-key', csrf, limiter, requirePassword(store), currentPassword, async (req, res) => {
    const key = await store.issueApiKey()
    res.setHeader('Cache-Control', 'no-store')
    res.json({ ...summary(req), api_key: key })
  })

  app.delete('/api/sign-in/api-key', csrf, limiter, requirePassword(store), async (req, res) => {
    await store.removeApiKey()
    res.json(summary(req))
  })

  app.put('/api/sign-in/trusted-header', csrf, limiter, requirePassword(store), currentPassword, async (req, res) => {
    const header = String(req.body?.header ?? '').trim().toLowerCase()
    if (header && !TRUSTED_HEADERS.includes(header)) return res.status(400).json({ error: `Pick one of ${TRUSTED_HEADERS.join(', ')}, or none.` })
    await store.setTrustedHeader(header)
    res.json(summary(req))
  })
}

export const parseTrustedProxies = (text) => String(text ?? '')
  .split(/[\s,]+/)
  .map((entry) => normaliseAddress(entry))
  .filter((entry) => net.isIP(entry))

export const isTrustedProxy = ({ address, trustedProxies = [] }) => {
  const normalised = normaliseAddress(address)
  return isLoopback(normalised) || trustedProxies.includes(normalised)
}

export const isOpenRequest = (req) => {
  if (!isCanonicalPath(req.path)) return false
  if (req.method === 'POST') return req.path === SIGN_IN_PATH
  if (req.method !== 'GET' && req.method !== 'HEAD') return false
  return OPEN_PATHS.includes(req.path) || MEDIA_PATH.test(req.path) || isStaticFile(req.path)
}

export const signedInOf = ({ req, store, trustedProxies, now }) => {
  const key = bearerOf(req.get('authorization'))
  if (key && store.isApiKey(key)) return { via: 'key' }
  const header = store.trustedHeader()
  const identity = header ? String(req.get(header) ?? '').trim() : ''
  if (identity && isTrustedProxy({ address: req.socket?.remoteAddress, trustedProxies })) return { via: 'header', as: identity }
  const age = store.sessionAgeOf({ value: req.cookies?.[SESSION_COOKIE], now })
  if (age === null) return null
  return { via: 'cookie', renew: age > SESSION_RENEW_AFTER_MS }
}

const summaryOf = ({ req, store, trustedProxies }) => ({
  on: store.isOn(),
  password_set: store.hasPassword(),
  turned_off_by_env: store.turnedOffByEnv,
  api_key_set: store.hasApiKey(),
  trusted_header: store.trustedHeader(),
  trusted_headers: TRUSTED_HEADERS,
  signed_in_via: req.signedInVia ?? null,
  signed_in_as: req.signedInAs ?? null,
  proxy_identity: proxyIdentityOf({ req, trustedProxies }),
})

const proxyIdentityOf = ({ req, trustedProxies }) => {
  if (!isTrustedProxy({ address: req.socket?.remoteAddress, trustedProxies })) return null
  const header = TRUSTED_HEADERS.find((name) => String(req.get(name) ?? '').trim())
  return header ? { header, value: String(req.get(header)).trim() } : null
}

const requireCurrentPassword = (store) => async (req, res, next) => {
  if (!store.hasPassword() || store.turnedOffByEnv) return next()
  if (await store.checkPassword(req.body?.current_password)) return next()
  res.status(403).json({ error: CURRENT_PASSWORD_MESSAGE, code: CURRENT_PASSWORD_WRONG })
}

const refuseApiKeyWrites = (req, res, next) => (req.signedInVia === 'key' && req.method !== 'GET' && req.method !== 'HEAD'
  ? res.status(403).json({ error: 'An API key cannot change sign-in. Use the password.' })
  : next())

const dropUntrustedProxyHeaders = ({ req, trustedProxies }) => {
  if (isTrustedProxy({ address: req.socket?.remoteAddress, trustedProxies })) return
  for (const header of TRUSTED_HEADERS) delete req.headers[header]
}

const isCanonicalPath = (requestPath) => requestPath === path.posix.normalize(requestPath)
  && requestPath === requestPath.toLowerCase()
  && !/[%\\]/.test(requestPath)

const requirePassword = (store) => (req, res, next) => (store.hasPassword()
  ? next()
  : res.status(409).json({ error: 'Set a password first.' }))

const refuse = ({ req, res }) => {
  res.setHeader('Cache-Control', 'no-store')
  const isPageLoad = (req.method === 'GET' || req.method === 'HEAD') && !req.path.startsWith('/api/') && req.accepts(['json', 'html']) === 'html'
  if (isPageLoad) return res.redirect(SIGN_IN_PATH)
  res.status(401).json({ error: SIGN_IN_REQUIRED_MESSAGE, code: SIGN_IN_REQUIRED })
}

const sendRateLimitedPage = ({ build }) => (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.status(429).type('html').send(signInPage({ error: RATE_LIMITED_MESSAGE, build }))
}

const setSessionCookie = ({ req, res, value }) => res.cookie(SESSION_COOKIE, value, { ...cookieOptionsOf(req), maxAge: SESSION_MAX_AGE_MS })

const clearSessionCookie = ({ req, res }) => res.clearCookie(SESSION_COOKIE, cookieOptionsOf(req))

const cookieOptionsOf = (req) => ({ httpOnly: true, sameSite: 'lax', secure: Boolean(req.secure), path: '/' })

const refuseCrossSiteSignIn = ({ build }) => (req, res, next) => {
  if (!isCrossSiteForm(req)) return next()
  res.setHeader('Cache-Control', 'no-store')
  res.status(403).type('html').send(signInPage({ error: CROSS_SITE_MESSAGE, build }))
}

const isCrossSiteForm = (req) => {
  const site = req.get('sec-fetch-site')
  if (site) return !SAME_SITE_FETCHES.includes(site)
  return isDirectRequest(req) && isForeignOrigin(req)
}

const sendOriginOnSignInForms = (req, res, next) => {
  res.setHeader('Referrer-Policy', 'same-origin')
  next()
}

const isDirectRequest = (req) => !req.app?.get('trust proxy fn')?.(req.socket?.remoteAddress, 0)

const isForeignOrigin = (req) => {
  const origin = req.get('origin')
  if (!origin) return false
  if (origin === 'null') return true
  const originHost = hostOfUrl(origin)
  return !originHost || originHost !== hostOfUrl(`http://${req.get('host') ?? ''}`)
}

const hostOfUrl = (url) => {
  try {
    return new URL(url).host.toLowerCase()
  } catch {
    return null
  }
}

const bearerOf = (header) => /^Bearer\s+(\S+)$/i.exec(String(header ?? '').trim())?.[1] ?? null

const isStaticFile = (requestPath) => {
  if (requestPath.startsWith('/api/')) return false
  const extension = path.posix.extname(requestPath)
  return extension !== '' && extension !== '.html'
}

const normaliseAddress = (address) => String(address ?? '').trim().toLowerCase().replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/, '')

const isLoopback = (address) => address === '::1' || /^127\.\d+\.\d+\.\d+$/.test(address)

const OPEN_PATHS = ['/healthz', GUIDE_FEED_PATH, SIGN_IN_PATH]
const MEDIA_PATH = /^\/api\/(live|play)\/[0-9a-f]{32}\/[^/]+$/
const SIGN_IN_DONE_PATH = '/'
const SESSION_RENEW_AFTER_MS = 24 * 60 * 60 * 1000
const SAME_SITE_FETCHES = ['same-origin', 'none']
const CROSS_SITE_MESSAGE = 'Open Freetvarr itself to sign in.'
const TOO_MANY_FAILURES_MESSAGE = 'Too many wrong passwords on this Freetvarr in the last hour. Devices that are signed in keep working. Try again later.'
