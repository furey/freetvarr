import { airingOf } from './web/programme-match.js'

export const recordRequestError = (body = {}) =>
  body.channel_id == null || body.program_id == null ? 'channel_id and program_id are required' : null

export const shownProgrammeOf = (body = {}) => {
  if (body.channel_id == null || typeof body.title !== 'string') return null
  const shown = airingOf(body)
  return shown.title.trim() && shown.start != null && shown.end > shown.start ? shown : null
}

export const seriesRequestError = (body = {}) =>
  body.series_link == null || body.channel_id == null || body.program_id == null
    ? 'series_link, channel_id and program_id are required'
    : null
