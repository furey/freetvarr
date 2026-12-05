import { ref } from '/vendor/vue.esm-browser.prod.js'
import { api } from '/shared/api.js'

const EMPTY = { notices: [], warnings: [] }

const listsOf = (value) => ({
  notices: Array.isArray(value?.notices) ? value.notices : [],
  warnings: Array.isArray(value?.warnings) ? value.warnings : [],
})

const readPageNotices = () => {
  try {
    return listsOf(JSON.parse(document.querySelector('meta[name="freetvarr-series-notices"]')?.content || 'null'))
  } catch {
    return EMPTY
  }
}

export const seriesTitleNotices = ref(readPageNotices())

export const loadSeriesTitleNotices = async () => {
  const latest = await api('GET', '/api/series/title-notices').catch(() => null)
  if (latest) seriesTitleNotices.value = listsOf(latest)
  return seriesTitleNotices.value
}

export const hideSeriesTitleNotices = async (kind) => {
  const shown = seriesTitleNotices.value[kind]
  seriesTitleNotices.value = { ...seriesTitleNotices.value, [kind]: [] }
  const body = kind === 'warnings' ? { kind, warnings: shown } : { kind }
  await api('POST', '/api/series/title-notices/hide', body).catch(() => {})
}
