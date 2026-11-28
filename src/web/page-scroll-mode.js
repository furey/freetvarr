{
  const params = new URLSearchParams(location.search)
  const override = params.get('page-scroll')
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches
  const iosWebKit = typeof CSS !== 'undefined' && CSS.supports('-webkit-touch-callout', 'none')
  const forced = override === 'inner' || override === 'document'
  const mode = forced ? override : (iosWebKit && !standalone ? 'inner' : 'document')
  const root = document.documentElement
  root.dataset.pageScroll = mode
  const STATUS_TAP_KEY = 'freetvarr.statusTap'
  const STATUS_TAP_VARIANTS = ['on', 'auto']
  const requested = params.get('status-tap')
  const remembered = (() => {
    try {
      if (requested !== null) {
        if (STATUS_TAP_VARIANTS.includes(requested)) sessionStorage.setItem(STATUS_TAP_KEY, requested)
        else sessionStorage.removeItem(STATUS_TAP_KEY)
        return requested
      }
      return sessionStorage.getItem(STATUS_TAP_KEY)
    } catch {
      return requested
    }
  })()
  if (mode === 'inner' && STATUS_TAP_VARIANTS.includes(remembered)) root.dataset.statusTap = remembered
}
