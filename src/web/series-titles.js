export const NOTHING_IN_GUIDE = 'nothing in the guide for the next 7 days'

export const nextAiringFallbackOf = (series) => {
  const listed = (series?.titleVariants || []).filter((variant) => !variant.enabled && variant.upcoming > 0)
  if (!listed.length) return NOTHING_IN_GUIDE
  const [first] = listed
  if (listed.length === 1) return `nothing under this title; "${first.title}" has ${airingsOf(first.upcoming)}`
  return `nothing under this title; ${listed.length} other titles have airings`
}

export const seriesTitleNoticeTextOf = (notices = []) => {
  if (!notices.length) return ''
  if (notices.length === 1) {
    const [{ seriesTitle, title }] = notices
    return `"${seriesTitle}" now also records "${title}", the guide's new title for it. Turn it off in the series.`
  }
  return `${notices.length} series now also record a new title from the guide. Turn one off in the series.`
}

export const AUTOMATIC_TITLE_NOTE = 'Turned on automatically: the guide uses this title now'

const airingsOf = (count) => (count === 1 ? '1 airing' : `${count} airings`)
