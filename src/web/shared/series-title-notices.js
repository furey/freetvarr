import { ref } from '/vendor/vue.esm-browser.prod.js'
import { api } from '/shared/api.js'

const readPageNotices = () => {
  try {
    const parsed = JSON.parse(document.querySelector('meta[name="freetvarr-series-notices"]')?.content || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export const seriesTitleNotices = ref(readPageNotices())

export const loadSeriesTitleNotices = async () => {
  const latest = await api('GET', '/api/series/title-notices').catch(() => null)
  if (Array.isArray(latest?.notices)) seriesTitleNotices.value = latest.notices
  return seriesTitleNotices.value
}

export const hideSeriesTitleNotices = async () => {
  seriesTitleNotices.value = []
  await api('POST', '/api/series/title-notices/hide').catch(() => {})
}
