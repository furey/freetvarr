export const NOTHING_IN_GUIDE = 'nothing in the guide for the next 7 days'

export const nextAiringFallbackOf = (series) => {
  if (series?.guideUpcoming !== 0) return NOTHING_IN_GUIDE
  const listed = (series?.titleVariants || []).filter((variant) => !variant.enabled && variant.upcoming > 0)
  if (!listed.length) return NOTHING_IN_GUIDE
  const [first] = listed
  if (listed.length === 1) return `nothing under this title; “${first.title}” has ${airingsOf(first.upcoming)}`
  return `nothing under this title; ${listed.length} other titles have airings`
}

export const seriesTitleNoticeTextOf = (notices = []) => {
  if (!notices.length) return ''
  if (notices.length === 1) {
    const [{ seriesTitle, title }] = notices
    return `“${seriesTitle}” now also records “${title}”, the guide's new title for it. Turn it off in the series.`
  }
  return `${notices.length} series now also record a new title from the guide. Turn one off in the series.`
}

export const seriesTitleWarningTextOf = (warnings = []) => {
  if (!warnings.length) return ''
  if (warnings.length > 1) {
    return `${warnings.length} series have nothing in the guide, but other titles do. Turn the right title on in the series to record it.`
  }
  const [{ seriesTitle, titles }] = warnings
  const fix = titles.length === 1 ? 'Turn that title on in the series to record it.' : 'Turn the right title on in the series to record it.'
  return `“${seriesTitle}” has nothing in the guide, but ${quotedListOf(titles)} ${titles.length === 1 ? 'does' : 'do'}. ${fix}`
}

export const seriesTitleBannersOf = ({ notices = [], warnings = [] } = {}) => [
  { kind: 'warnings', text: seriesTitleWarningTextOf(warnings) },
  { kind: 'notices', text: seriesTitleNoticeTextOf(notices) },
].filter((banner) => banner.text)

export const AUTOMATIC_TITLE_NOTE = 'Turned on automatically: the guide uses this title now'

const quotedListOf = (titles) => {
  const quoted = titles.map((title) => `“${title}”`)
  if (quoted.length < 2) return quoted.join('')
  return `${quoted.slice(0, -1).join(', ')}${quoted.length > 2 ? ',' : ''} and ${quoted.at(-1)}`
}

const airingsOf = (count) => (count === 1 ? '1 airing' : `${count} airings`)
