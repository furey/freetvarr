import { getRecordingState, listGuideChannels } from './epg.js'
import { channelSourceOf, holdersByInput, recordingSourceOf, subscriptionsOnInput, tunerVerdict } from './live-tv.js'
import {
  getTunerStatus, isAerialInput, isBoxTunerInput, isOffAir, listServiceMuxes, listSubscriptions, resolveConnection,
} from './tvheadend.js'
import { isTvheadendUnconfigured } from './tvheadend-unconfigured.js'

export const describeTuners = ({ inputs = [], subscriptions = [], tunerCount }) => {
  const tuned = [...inputs.filter((i) => i.mux && isAerialInput(i)), ...busyBoxTuners({ inputs, subscriptions })]
  const total = Math.max(tunerCount ?? 0, tuned.length)
  const busy = tuned.map((input) => describeTuned({ input, inputs, subscriptions }))
  const free = Array.from({ length: total - busy.length }, () => ({ name: null, inUseBy: null, label: 'Free' }))
  return {
    total,
    inUse: busy.length,
    recording: busy.filter((t) => t.inUseBy === 'recording').length,
    free: free.length,
    tuners: [...busy, ...free],
  }
}

export const channelCosts = ({ channels = [], muxes = new Map(), inputs = [], subscriptions = [], tunerCount, recordings = [], now }) => {
  const muxOf = (channel) => muxes.get(channel?.serviceIds?.[0])?.muxName || null
  const sourceOf = (channel) => channelSourceOf({ channel, services: muxes })
  const channelById = new Map(channels.map((c) => [String(c.id), c]))
  const conflictRecordings = recordings.map((r) => {
    const channel = channelById.get(String(r.channelId))
    return { ...r, mux: channel ? muxOf(channel) : null, ...recordingSourceOf(sourceOf(channel)) }
  })
  return channels.map((channel) => {
    if (isOffAir({ serviceIds: channel.serviceIds || [], services: muxes })) {
      return { channelId: channel.id, cost: 'unavailable', reason: 'off-air', conflict: null }
    }
    const verdict = tunerVerdict({
      channelMux: muxOf(channel), channelSource: sourceOf(channel), inputs, tunerCount, recordings: conflictRecordings, now,
    })
    if (!verdict.ok) return { channelId: channel.id, cost: 'unavailable', reason: verdict.code, conflict: verdict.conflict }
    const sharesWith = verdict.via === 'shared' ? sharedChannelName({ mux: muxOf(channel), inputs, subscriptions }) : null
    return { channelId: channel.id, cost: COSTS[verdict.via], reason: null, conflict: verdict.conflict, ...(sharesWith && { sharesWith }) }
  })
}

export const sharedChannelName = ({ mux, inputs = [], subscriptions = [] }) => {
  const input = inputs.find((i) => i.mux === mux)
  if (!input) return null
  return subscriptionsOnInput({ input, inputs, subscriptions }).find((s) => s.channel)?.channel ?? null
}

export const tunerUseOf = async ({ status, readSubscriptions }) => {
  const { inputs, tunerCount, boxTunerCount } = status
  const subscriptions = boxTunerCount > 0 ? await readSubscriptions() : []
  const aerialInUse = inputs.filter((input) => input.mux && isAerialInput(input)).length
  return { inUse: aerialInUse + busyBoxTuners({ inputs, subscriptions }).length, total: tunerCount }
}

export const busyBoxTuners = ({ inputs = [], subscriptions = [] }) => inputs
  .filter((i) => i.mux && isBoxTunerInput(i))
  .filter((input) => !heldOnlyByGuideGrabber({ input, inputs, subscriptions }))

const heldOnlyByGuideGrabber = ({ input, inputs, subscriptions }) => {
  const holders = subscriptionsOnInput({ input, inputs, subscriptions })
  return holders.length > 0 && holders.every((s) => s.title === GUIDE_GRABBER)
}

export const recordingsForConflicts = (futureRecordings = []) => futureRecordings.map((r) => ({
  name: r.name,
  channelId: r.channelId,
  start: r.paddedStartDate ?? r.startDate,
  end: r.paddedEndDate ?? r.endDate,
  running: r.schedStatus === 'recording',
}))

export const unconfiguredTunerStatus = ({ streams }) => ({
  configured: false, total: 0, inUse: 0, recording: 0, free: 0, muxSharing: false, tuners: [], streams, channels: [],
})

export const loadTunerStatus = async ({ streams, now = Date.now() }) => {
  const conn = await resolveConnection()
  const [channels, muxes, status, subscriptions, state] = await Promise.all([
    listGuideChannels(),
    listServiceMuxes(conn).catch(() => new Map()),
    getTunerStatus(conn),
    listSubscriptions(conn).catch(() => []),
    getRecordingState().catch(() => ({ futureRecordings: [] })),
  ])
  const inputs = holdersByInput({ inputs: status.inputs, subscriptions })
  return {
    configured: true,
    ...describeTuners({ inputs: status.inputs, subscriptions, tunerCount: status.tunerCount }),
    muxSharing: muxes.size > 0,
    streams,
    channels: channelCosts({
      channels,
      muxes,
      inputs,
      subscriptions,
      tunerCount: status.aerialTunerCount,
      recordings: recordingsForConflicts(state.futureRecordings),
      now,
    }),
  }
}

export const mountTunerStatus = ({ app, streams, onTunerCount = () => {}, onError }) => {
  app.get('/api/live/tuner-status', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    try {
      const report = await loadTunerStatus({ streams: streams() })
      onTunerCount(report.total)
      res.json(report)
    } catch (err) {
      if (isTvheadendUnconfigured(err)) return res.json(unconfiguredTunerStatus({ streams: streams() }))
      onError(res, err, 'tuner status')
    }
  })
}

const describeTuned = ({ input, inputs, subscriptions }) => {
  if (input.tv) return { name: input.input, inUseBy: 'tv', label: TV_LABEL }
  const holders = subscriptionsOnInput({ input, inputs, subscriptions })
  const recording = holders.find((s) => DVR_TITLE.test(s.title))
  if (recording) {
    return { name: input.input, inUseBy: 'recording', label: `Recording ${recording.title.replace(DVR_TITLE, '')}` }
  }
  const watched = holders.find((s) => s.channel)
  return { name: input.input, inUseBy: 'live', label: watched ? `Watching ${watched.channel}` : 'In use' }
}

const COSTS = { shared: 'no-extra-tuner', idle: 'free-tuner', iptv: 'no-tuner-needed' }
const DVR_TITLE = /^DVR:\s*/
const GUIDE_GRABBER = 'epggrab'
const TV_LABEL = 'Watching on the TV'
