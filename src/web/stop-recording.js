export const STOP_RECORDING_KEEP_MIN_MS = 5 * 60_000

export const recordedMsOf = ({ recordingSince, nowMs }) =>
  (recordingSince == null ? 0 : Math.max(0, nowMs - recordingSince))

export const keepsStoppedRecording = (recordedMs) => recordedMs >= STOP_RECORDING_KEEP_MIN_MS

export const stopRecordingOutcome = ({ recordedMs, addsToLibrary = true, onFreetvbox = false }) => {
  const minutes = Math.floor(recordedMs / 60_000)
  if (onFreetvbox) return `Stops the recording. ${recordedTextOf(minutes)} ${minutes > 1 ? 'stay' : 'stays'} on the box.`
  if (keepsStoppedRecording(recordedMs)) {
    const place = addsToLibrary ? 'your library' : 'TVHeadend'
    return `Stops the recording. The ${minutesText(minutes)} recorded so far stay in ${place}.`
  }
  if (minutes < 1) return 'Stops the recording and deletes what it recorded so far.'
  return `Stops the recording and deletes the ${minutesText(minutes)} recorded so far.`
}

export const stopConfirmOf = ({ recordedMs, seriesChannelLabel = '', addsToLibrary = true, onFreetvbox = false }) => {
  const minutes = Math.floor(recordedMs / 60_000)
  const recorded = recordedTextOf(minutes)
  const seriesLine = seriesChannelLabel
    ? [{ icon: 'check', title: 'The series recording', detail: `The next episode still records ${seriesChannelLabel}` }]
    : []
  if (!onFreetvbox && !keepsStoppedRecording(recordedMs)) {
    return {
      title: 'Stop recording?',
      deleted: [{ icon: 'trash', title: recorded, detail: `Freetvarr keeps a stopped recording only after ${KEEP_MINUTES} minutes` }],
      ...(seriesChannelLabel ? { note: 'TVHeadend counts this episode as recorded, so its repeats do not record.', noteIcon: 'info' } : {}),
      stays: seriesLine,
      undo: "You can't undo this.",
      goLabel: 'Stop and delete',
      busyLabel: 'Stopping…',
      danger: true,
    }
  }
  return {
    title: 'Stop recording?',
    stays: [
      { icon: 'check', title: recorded, detail: keptPlaceOf({ minutes, addsToLibrary, onFreetvbox }) },
      ...seriesLine,
    ],
    undo: '',
    goLabel: 'Stop recording',
    busyLabel: 'Stopping…',
    danger: false,
  }
}

const recordedTextOf = (minutes) => (minutes < 1 ? 'What it recorded so far' : `The ${minutesText(minutes)} recorded so far`)

const keptPlaceOf = ({ minutes, addsToLibrary, onFreetvbox }) => {
  if (onFreetvbox) return minutes > 1 ? 'They stay on the box' : 'It stays on the box'
  return addsToLibrary ? 'They go into your library' : 'They stay in TVHeadend'
}

const minutesText = (minutes) => (minutes === 1 ? '1 minute' : `${minutes} minutes`)

const KEEP_MINUTES = STOP_RECORDING_KEEP_MIN_MS / 60_000
