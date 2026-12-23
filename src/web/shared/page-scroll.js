export const INNER_PAGE_SCROLL = 'inner'

export const isInnerPageScroll = (doc = document) => doc.documentElement?.dataset?.pageScroll === INNER_PAGE_SCROLL

export const pageScrollRoot = (doc = document) => (isInnerPageScroll(doc) ? doc.getElementById('app') : null)

export const pageScroller = (doc = document) => pageScrollRoot(doc) || doc.scrollingElement || doc.documentElement

export const pageScrollTop = (doc = document) => pageScroller(doc).scrollTop

export const maxPageScrollTop = (doc = document) => maxScrollTopOf(pageScroller(doc))

export const scrollPageTo = (options, doc = document) => pageScroller(doc).scrollTo(options)

export const addPageScrollListener = (listener, options, doc = document) => {
  doc.defaultView?.addEventListener('scroll', listener, options)
  doc.getElementById('app')?.addEventListener('scroll', listener, options)
}

export const removePageScrollListener = (listener, options, doc = document) => {
  doc.defaultView?.removeEventListener('scroll', listener, options)
  doc.getElementById('app')?.removeEventListener('scroll', listener, options)
}

export const installWindowPinning = (doc = document) => {
  const win = doc.defaultView
  const unshift = () => {
    const restY = windowRestYOf(doc)
    if (isInnerPageScroll(doc) && win.scrollY > restY) win.scrollTo(0, restY)
  }
  doc.addEventListener('focusout', unshift)
  return () => doc.removeEventListener('focusout', unshift)
}

export const isStatusTapOn = (doc = document) => isInnerPageScroll(doc) && Boolean(doc.documentElement?.dataset?.statusTap)

export const windowRestYOf = (doc = document) => restYOf({ statusTap: isStatusTapOn(doc) })

export const restYOf = ({ statusTap }) => (statusTap ? STATUS_TAP_REST_Y : 0)

export const isStatusBarTap = ({ windowY, restY, quietMs = Infinity }) => restY > 0 && windowY < restY && quietMs > TOUCH_SETTLE_MS

export const installStatusTap = (doc = document) => {
  if (!isStatusTapOn(doc)) return () => {}
  const win = doc.defaultView
  let frame = 0
  let lastPageInputAt = -Infinity
  const notePageInput = () => { lastPageInputAt = win.performance.now() }
  const settle = () => {
    frame = 0
    if (win.scrollY >= STATUS_TAP_REST_Y) return
    const quietMs = win.performance.now() - lastPageInputAt
    if (isStatusBarTap({ windowY: win.scrollY, restY: STATUS_TAP_REST_Y, quietMs })) {
      doc.getElementById('app')?.scrollTo({ top: 0, behavior: 'smooth' })
    }
    win.scrollTo(0, STATUS_TAP_REST_Y)
  }
  const onWindowScroll = () => {
    if (!frame) frame = win.requestAnimationFrame(settle)
  }
  const rest = () => win.scrollTo(0, STATUS_TAP_REST_Y)
  win.requestAnimationFrame(rest)
  win.addEventListener('load', rest, { once: true })
  win.addEventListener('scroll', onWindowScroll, { passive: true })
  PAGE_INPUT_EVENTS.forEach((type) => win.addEventListener(type, notePageInput, { passive: true, capture: true }))
  return () => {
    win.cancelAnimationFrame(frame)
    PAGE_INPUT_EVENTS.forEach((type) => win.removeEventListener(type, notePageInput, { capture: true }))
    win.removeEventListener('scroll', onWindowScroll)
  }
}

const STATUS_TAP_REST_Y = 1
const TOUCH_SETTLE_MS = 1000
const PAGE_INPUT_EVENTS = ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'focusin', 'focusout', 'resize']

export const maxScrollTopOf = ({ scrollHeight, clientHeight }) => Math.max(0, scrollHeight - clientHeight)
