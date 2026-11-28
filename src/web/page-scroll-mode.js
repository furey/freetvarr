{
  const params = new URLSearchParams(location.search)
  const override = params.get('page-scroll')
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches
  const iosWebKit = typeof CSS !== 'undefined' && CSS.supports('-webkit-touch-callout', 'none')
  const forced = override === 'inner' || override === 'document'
  const mode = forced ? override : (iosWebKit && !standalone ? 'inner' : 'document')
  const root = document.documentElement
  root.dataset.pageScroll = mode
  if (mode === 'inner') root.dataset.statusTap = 'auto'
}
