import { TitleVariantError, setSeriesTitleVariant } from './epg.js'
import { hideTitleNotices, listTitleNotices, recordOwnerTitleChoice, withTitleLock } from './title-variant-decisions.js'
import { checkSeriesTitleVariantsQuietly, hideTitleWarnings, listHomeWarnings } from './auto-title-variants.js'

export const mountSeriesVariantRoutes = ({
  app,
  csrf,
  limiter = passThrough,
  onError,
  setVariant = setSeriesTitleVariant,
  recordChoice = recordOwnerTitleChoice,
  loadNotices = listTitleNotices,
  hideNotices = hideTitleNotices,
  loadWarnings = listHomeWarnings,
  hideWarnings = hideTitleWarnings,
  recheckTitles = checkSeriesTitleVariantsQuietly,
  lock = withTitleLock,
}) => {
  app.get('/api/series/title-notices', limiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    try {
      const [notices, warnings] = await Promise.all([loadNotices(), loadWarnings()])
      res.json({ notices, warnings })
    } catch (err) {
      onError(res, err, 'series-title-notices')
    }
  })
  app.post('/api/series/title-notices/hide', limiter, csrf, async (req, res) => {
    try {
      const kind = req.body?.kind
      if (kind !== 'warnings') await hideNotices()
      if (kind !== 'notices') {
        await hideWarnings({ shown: Array.isArray(req.body?.warnings) ? req.body.warnings : [] })
        recheckTitles()
      }
      res.json({ ok: true })
    } catch (err) {
      onError(res, err, 'series-title-notices-hide')
    }
  })
  app.post('/api/epg/series-title-variant', limiter, csrf, async (req, res) => {
    const { series_link_ids, variant, enabled } = req.body || {}
    const problem = titleVariantProblemOf({ seriesLinkIds: series_link_ids, variant, enabled })
    if (problem) return res.status(400).json({ error: problem })
    try {
      const result = await lock(async () => {
        const changed = await setVariant({ seriesLinkIds: series_link_ids, variant: variant.trim(), enabled })
        await recordChoice({ seriesTitle: changed.title, title: variant.trim(), enabled })
          .catch((err) => console.warn(`[rules] could not save the title choice for "${changed.title}": ${err.message}`))
        return changed
      })
      recheckTitles()
      res.json(result)
    } catch (err) {
      if (err instanceof TitleVariantError) return res.status(400).json({ error: err.message, code: err.code })
      onError(res, err, 'series-title-variant')
    }
  })
}

const titleVariantProblemOf = ({ seriesLinkIds, variant, enabled }) => {
  if (!Array.isArray(seriesLinkIds) || seriesLinkIds.length === 0) return 'series_link_ids must be a non-empty array'
  if (typeof variant !== 'string' || !variant.trim() || variant.length > MAX_TITLE_TEXT) return 'variant must be a non-empty title'
  if (typeof enabled !== 'boolean') return 'enabled must be true or false'
  return null
}

const passThrough = (req, res, next) => next()

const MAX_TITLE_TEXT = 200
