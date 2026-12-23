import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { installStatusTap, installWindowPinning, isInnerPageScroll, isStatusBarTap, maxScrollTopOf, pageScrollRoot, pageScroller, restYOf } from '../src/web/shared/page-scroll.js'

const MODE_SCRIPT = readFileSync(new URL('../src/web/page-scroll-mode.js', import.meta.url), 'utf8')

const rootAfter = ({ search = '', standalone = false, touchCallout = false, displayStandalone = false }) => {
  const root = { dataset: {} }
  vm.runInNewContext(MODE_SCRIPT, {
    URLSearchParams,
    location: { search },
    navigator: { standalone },
    matchMedia: () => ({ matches: displayStandalone }),
    CSS: { supports: () => touchCallout },
    document: { documentElement: root },
  })
  return root.dataset
}

const modeOf = (options) => rootAfter(options).pageScroll

const fakeDoc = (mode) => {
  const app = { id: 'app' }
  const scrollingElement = { id: 'document' }
  return {
    app,
    scrollingElement,
    documentElement: { dataset: { pageScroll: mode } },
    getElementById: (id) => (id === 'app' ? app : null),
  }
}

test('page scroll mode: iOS Safari tabs scroll inside the app', () => {
  assert.equal(modeOf({ touchCallout: true }), 'inner')
})

test('page scroll mode: the Home Screen app and other browsers keep document scrolling', () => {
  assert.equal(modeOf({ touchCallout: true, standalone: true }), 'document')
  assert.equal(modeOf({ touchCallout: true, displayStandalone: true }), 'document')
  assert.equal(modeOf({ touchCallout: false }), 'document')
})

test('page scroll mode: a page-scroll query forces either mode', () => {
  assert.equal(modeOf({ search: '?page-scroll=inner' }), 'inner')
  assert.equal(modeOf({ search: '?page-scroll=document', touchCallout: true }), 'document')
  assert.equal(modeOf({ search: '?page-scroll=other' }), 'document')
})

test('pageScroller is the app element in inner mode and the document otherwise', () => {
  const inner = fakeDoc('inner')
  assert.equal(isInnerPageScroll(inner), true)
  assert.equal(pageScroller(inner), inner.app)
  assert.equal(pageScrollRoot(inner), inner.app)
  const outer = fakeDoc('document')
  assert.equal(isInnerPageScroll(outer), false)
  assert.equal(pageScroller(outer), outer.scrollingElement)
  assert.equal(pageScrollRoot(outer), null)
})

test('maxScrollTopOf never goes below zero', () => {
  assert.equal(maxScrollTopOf({ scrollHeight: 2000, clientHeight: 645 }), 1355)
  assert.equal(maxScrollTopOf({ scrollHeight: 500, clientHeight: 645 }), 0)
})

const pinningDocOf = ({ mode, scrollY, statusTap }) => {
  const listeners = {}
  const win = { scrollY, scrollTo: (x, y) => { win.scrollY = y } }
  const doc = {
    defaultView: win,
    documentElement: { dataset: { ...(mode ? { pageScroll: mode } : {}), ...(statusTap ? { statusTap } : {}) } },
    addEventListener: (type, fn) => { listeners[type] = fn },
    removeEventListener: (type) => { delete listeners[type] },
  }
  return { doc, win, listeners }
}

test('inner mode puts a shifted window back after the keyboard closes', () => {
  const { doc, win, listeners } = pinningDocOf({ mode: 'inner', scrollY: 120 })
  installWindowPinning(doc)
  listeners.focusout()
  assert.equal(win.scrollY, 0)
})

test('document mode leaves the window scroll alone after focus leaves', () => {
  const { doc, win, listeners } = pinningDocOf({ scrollY: 120 })
  installWindowPinning(doc)
  listeners.focusout()
  assert.equal(win.scrollY, 120)
})

test('status tap: on in every inner-mode Safari tab', () => {
  assert.equal(rootAfter({ touchCallout: true }).statusTap, 'auto')
})

test('status tap: off in the Home Screen app and outside iOS', () => {
  assert.equal(rootAfter({ touchCallout: true, standalone: true }).statusTap, undefined)
  assert.equal(rootAfter({}).statusTap, undefined)
})

test('restYOf keeps the window at 1 px only with status tap on', () => {
  assert.equal(restYOf({ statusTap: true }), 1)
  assert.equal(restYOf({ statusTap: false }), 0)
})

test('isStatusBarTap fires only when the window drops below its rest position', () => {
  assert.equal(isStatusBarTap({ windowY: 0, restY: 1 }), true)
  assert.equal(isStatusBarTap({ windowY: 1, restY: 1 }), false)
  assert.equal(isStatusBarTap({ windowY: 40, restY: 1 }), false)
  assert.equal(isStatusBarTap({ windowY: 0, restY: 0 }), false)
})

test('with status tap on, the window goes back to 1 px after the keyboard closes', () => {
  const { doc, win, listeners } = pinningDocOf({ mode: 'inner', statusTap: 'auto', scrollY: 120 })
  installWindowPinning(doc)
  listeners.focusout()
  assert.equal(win.scrollY, 1)
})

const statusTapDocOf = () => {
  const listeners = {}
  const appScrolls = []
  let nowMs = 0
  const win = {
    scrollY: 1,
    performance: { now: () => nowMs },
    scrollTo: (x, y) => { win.scrollY = y },
    requestAnimationFrame: (run) => { run(); return 0 },
    cancelAnimationFrame: () => {},
    addEventListener: (type, fn) => { listeners[type] = fn },
    removeEventListener: () => {},
  }
  const doc = {
    defaultView: win,
    documentElement: { dataset: { pageScroll: 'inner', statusTap: 'auto' } },
    getElementById: () => ({ scrollTo: (options) => appScrolls.push(options) }),
  }
  const dropWindow = () => { win.scrollY = 0; listeners.scroll() }
  return { doc, win, listeners, appScrolls, dropWindow, wait: (ms) => { nowMs += ms } }
}

test('status tap: a window that drops with no touch scrolls the page to the top', () => {
  const { doc, win, appScrolls, dropWindow, wait } = statusTapDocOf()
  installStatusTap(doc)
  wait(5000)
  dropWindow()
  assert.equal(appScrolls.length, 1)
  assert.equal(win.scrollY, 1)
})

for (const type of ['touchstart', 'touchmove', 'touchend', 'focusout', 'resize']) {
  test(`status tap: a window that drops just after ${type} keeps the page where it is`, () => {
    const { doc, win, listeners, appScrolls, dropWindow, wait } = statusTapDocOf()
    installStatusTap(doc)
    wait(5000)
    listeners[type]()
    wait(400)
    dropWindow()
    assert.deepEqual(appScrolls, [])
    assert.equal(win.scrollY, 1)
    wait(2000)
    dropWindow()
    assert.equal(appScrolls.length, 1)
  })
}
