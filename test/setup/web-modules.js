import { registerHooks } from 'node:module'

const WEB_ROOT = new URL('../../src/web/', import.meta.url)
const VUE = new URL('../../node_modules/vue/dist/vue.esm-browser.prod.js', import.meta.url).href

registerHooks({
  resolve: (specifier, context, next) => {
    if (specifier.startsWith('/vendor/vue')) return { url: VUE, format: 'module', shortCircuit: true }
    if (/^\/[\w./-]+\.js$/.test(specifier) && context.parentURL?.startsWith(WEB_ROOT.href)) {
      return { url: new URL(specifier.slice(1), WEB_ROOT).href, shortCircuit: true }
    }
    return next(specifier, context)
  },
})

const pageTimers = []
const startInterval = globalThis.setInterval
globalThis.setInterval = (...args) => {
  const timer = startInterval(...args)
  pageTimers.push(timer)
  return timer
}

export const stopPageTimers = () => pageTimers.splice(0).forEach((timer) => clearInterval(timer))

const listeners = { addEventListener: () => {}, removeEventListener: () => {} }
const element = () => ({ ...listeners, style: {}, classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, setAttribute() {}, append() {} })
globalThis.document = {
  ...listeners, body: element(), documentElement: element(), head: element(), visibilityState: 'visible',
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, scrollingElement: { scrollTo() {} }, createElement: element,
}
globalThis.window = Object.assign(globalThis, listeners, {
  location: { hash: '#/settings', hostname: 'tv.example.com', origin: 'http://tv.example.com', href: 'http://tv.example.com/', reload() {} },
  history: { state: null, replaceState() {}, pushState() {} },
  matchMedia: () => ({ matches: false, ...listeners }),
  requestAnimationFrame: (run) => setTimeout(run, 0),
  innerHeight: 800,
  innerWidth: 400,
  scrollTo() {},
})

export const answerApi = (answers) => {
  const sent = []
  globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
    const call = { method, url: String(url), body: body ? JSON.parse(body) : null }
    if (call.url === '/api/csrf-token') return jsonOf({ token: 't' })
    sent.push(call)
    const answer = Object.hasOwn(answers, `${method} ${call.url}`) ? answers[`${method} ${call.url}`] : {}
    return jsonOf(typeof answer === 'function' ? await answer(call) : answer)
  }
  return sent
}

export const settle = async () => {
  for (let i = 0; i < 20; i += 1) await new Promise((resolve) => setImmediate(resolve))
}

const jsonOf = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
