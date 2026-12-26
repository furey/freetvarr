import { airingOf, isShownUnderSameId, programmeIn } from './web/programme-match.js'

export const withShownProgramId = ({ entry, guide }) => {
  const programme = guide && listedProgrammeOf({ entry, guide })
  if (!programme || String(programme.program_id) === String(entry.programId)) return entry
  return { ...entry, programId: programme.program_id }
}

const listedProgrammeOf = ({ entry, guide }) => {
  const shown = airingOf(entry)
  const sameId = guide.programByEventId?.get(String(entry.programId))
  if (sameId && isShownUnderSameId({ shown, item: sameId })) return sameId
  const rows = guide.programsByChannel?.[String(entry.channelId)] || []
  return programmeIn({ shown, items: rows, channelProgrammes: rows })
}

export const withShownProgramIds = ({ state, guide }) => {
  const shownEntries = (entries = []) => entries.map((entry) => withShownProgramId({ entry, guide }))
  const futureRecordings = shownEntries(state.futureRecordings)
  const repeatRecordings = shownEntries(state.repeatRecordings)
  const upcomingEntries = shownEntries(state.upcomingEntries)
  return {
    ...state,
    futureRecordings,
    repeatRecordings,
    upcomingEntries,
    skippedRecordings: shownEntries(state.skippedRecordings),
    repeatProgramIds: repeatRecordings.map((entry) => String(entry.programId)),
    skippedProgramIds: upcomingEntries.filter((entry) => !entry.enabled).map((entry) => String(entry.programId)),
    activeRecordingIds: futureRecordings
      .filter((entry) => entry.schedStatus === 'recording' && entry.programId != null)
      .map((entry) => entry.programId),
  }
}
