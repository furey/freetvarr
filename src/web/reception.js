export const RECEPTION_ERRORS_MIN = 100
export const RECEPTION_ERRORS_PER_HOUR = 100
export const RECEPTION_CHANNEL_DAYS = 2
export const RECEPTION_WINDOW_DAYS = 7
export const RECEPTION_TEXT = 'Reception problems during this recording.'
export const RECEPTION_LINK_TEXT = 'Check the aerial signal'
export const RECEPTION_DOC_URL = 'https://furey.github.io/freetvarr/guide/hardware-requirements#reception-in-recordings'

export const hasReceptionProblems = ({ dataErrors, recordedS, durationS }) => {
  const errors = Number(dataErrors)
  if (!Number.isFinite(errors) || errors < RECEPTION_ERRORS_MIN) return false
  const seconds = Number(recordedS) > 0 ? Number(recordedS) : Number(durationS)
  const hours = seconds > 0 ? seconds / SECONDS_PER_HOUR : 1
  return errors / hours >= RECEPTION_ERRORS_PER_HOUR
}

export const receptionOfRow = (row) =>
  hasReceptionProblems({ dataErrors: row.data_errors, recordedS: row.recorded_s, durationS: row.duration_s })

export const channelReceptionText = ({ channel, days }) =>
  `${channel}: reception problems on ${days} of the last ${RECEPTION_WINDOW_DAYS} days.`

const SECONDS_PER_HOUR = 3600
