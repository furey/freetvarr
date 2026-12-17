import os from 'os'
import path from 'path'
import crypto from 'crypto'
import fs from 'fs/promises'
import { spawn } from 'child_process'

import {
  resolveConnection,
  getTunerStatus,
  listSubscriptions,
  listServiceMuxes,
  isOffAir,
  isAerialInput,
  isBoxTunerInput,
  getChannelServiceInfo,
  getDefaultLanguages,
  quietOnBox,
  openChannelStream,
} from './tvheadend.js'
import { getRecordingState, listGuideChannels } from './epg.js'
import { vaapiFilters, vaapiEncoderArgs, VAAPI_HEIGHT_CAP } from './live-encoder.js'
import { CAPTION_LINE_PERCENT } from './web/live-captions.js'
import { teletextPageOf } from './teletext-page.js'

export const LIVE_ROOT = path.join(os.tmpdir(), 'freetvarr-live')
export const MASTER_PLAYLIST = 'index.m3u8'
export const MEDIA_PLAYLIST = 'live.m3u8'
export const CAPTIONS_PLAYLIST = 'live_vtt.m3u8'
export const LIVE_FILE_PATTERN =
  /^(index\.m3u8|live\.m3u8|live_vtt\.m3u8|seg\d{1,9}\.ts|live\d{1,9}\.vtt)$/
export const LIVE_SESSION_PATTERN = /^[a-f0-9]{32}$/
export const CONFLICT_WINDOW_MS = 60 * 60 * 1000
export const HLS_SEGMENT_SECONDS = 2
export const HLS_INIT_SEGMENT_SECONDS = 1
export const MIN_LIVE_SEGMENTS = 6

export const DEFAULT_LIVE_BUFFER_MINUTES = 30
export const MAX_LIVE_BUFFER_MINUTES = 120

export const liveBufferMinutesFrom = (value) => {
  const minutes = Number(value)
  if (value == null || value === '' || !Number.isFinite(minutes)) return DEFAULT_LIVE_BUFFER_MINUTES
  return Math.min(MAX_LIVE_BUFFER_MINUTES, Math.max(0, Math.round(minutes)))
}

export const liveSegmentCount = (bufferMinutes = 0) =>
  Math.max(MIN_LIVE_SEGMENTS, Math.ceil((bufferMinutes * 60) / HLS_SEGMENT_SECONDS))

export class LiveTvError extends Error {
  constructor(message, { code, status = 409, details = {} } = {}) {
    super(message)
    this.name = 'LiveTvError'
    this.code = code
    this.status = status
    this.details = details
  }
}

export const pickStreams = ({ streams = [], languages = [], encoder = COPY_ENCODER } = {}) => {
  const video = streams.find((s) => VIDEO_TYPES.includes(s.type)) || null
  const audio = pickAudio({ streams, languages })
  const teletext = encoder.captions === false ? null : pickTeletext(streams)
  if (!video) return { video: null, audio, teletext, videoMode: null, heightCap: null, deinterlace: false }
  if (video.type === 'H264') return { video, audio, teletext, ...h264Plan(encoder) }
  if (decodesInHardware({ video, encoder })) return { video, audio, teletext, ...vaapiDecodePlan({ video, encoder }) }
  return { video, audio, teletext, ...softwareTranscodePlan(video) }
}

export const softwarePlanOf = (plan) => {
  if (plan?.videoMode !== 'vaapi') return null
  const { vaapi, scaleFormat, ...rest } = plan
  return plan.video.type === 'H264'
    ? { ...rest, videoMode: 'transcode', heightCap: HD_TRANSCODE_HEIGHT_CAP, deinterlace: true }
    : { ...rest, ...softwareTranscodePlan(plan.video) }
}

export const ffmpegArgsFor = ({ plan, dir, segmentCount = MIN_LIVE_SEGMENTS, probe = 'short' }) => [
  '-hide_banner',
  '-loglevel', 'error',
  ...hardwareDecodeArgs(plan),
  '-fflags', '+genpts+discardcorrupt',
  ...probeArgs(probe),
  ...teletextDecoderArgs(plan),
  '-f', 'mpegts',
  '-i', 'pipe:0',
  '-map', pidSpecifier(plan.video.pid),
  ...(plan.audio ? ['-map', pidSpecifier(plan.audio.pid)] : []),
  ...(plan.teletext ? ['-map', pidSpecifier(plan.teletext.pid)] : []),
  ...videoCodecArgs(plan),
  ...(plan.audio ? ['-c:a', 'aac', '-ac', '2', '-b:a', '128k'] : []),
  ...(plan.teletext ? ['-c:s', 'webvtt'] : []),
  '-muxdelay', '0',
  '-max_interleave_delta', String(MAX_INTERLEAVE_MICROSECONDS),
  '-f', 'hls',
  '-hls_time', String(HLS_SEGMENT_SECONDS),
  '-hls_init_time', String(HLS_INIT_SEGMENT_SECONDS),
  '-hls_list_size', String(segmentCount),
  '-hls_flags', 'delete_segments+independent_segments+omit_endlist+temp_file+program_date_time',
  '-hls_segment_filename', path.join(dir, 'seg%d.ts'),
  '-master_pl_name', MASTER_PLAYLIST,
  '-var_stream_map', variantStreamMap(plan),
  path.join(dir, MEDIA_PLAYLIST),
]

export const teletextDecoderArgs = (plan) => plan.teletext
  ? [
      '-fix_sub_duration',
      '-txt_page', String(plan.teletext.page),
      '-txt_format', 'text',
      '-txt_duration', String(CAPTION_CUE_MS),
    ]
  : []

export const variantStreamMap = (plan) => [
  'v:0',
  ...(plan.audio ? ['a:0'] : []),
  ...(plan.teletext ? ['s:0', 'sgroup:subs', 'language:en', 'default:no'] : []),
].join(',')

export { teletextPageOf }

export const probeArgs = (probe) => probe === 'full'
  ? []
  : ['-probesize', String(SHORT_PROBE_BYTES), '-analyzeduration', String(SHORT_PROBE_MICROSECONDS)]

export const missingStreamParameters = (errorLines = []) =>
  errorLines.some((line) => MISSING_PARAMETERS.test(line))

export const missingTeletext = ({ plan, errorLines = [] }) => {
  if (!plan?.teletext) return false
  const specifier = pidSpecifier(plan.teletext.pid)
  return errorLines.some((line) => line.includes(specifier) || TELETEXT_FAILURE.test(line))
}

export const withoutCutInSegment = (playlist, cutInFile = CUT_IN_FILES[MEDIA_PLAYLIST]) => {
  const lines = playlist.split('\n')
  const cutIn = lines.indexOf(cutInFile)
  const firstTag = lines[cutIn - 1]?.startsWith(PROGRAM_DATE_TIME) ? cutIn - 2 : cutIn - 1
  if (cutIn < 1 || !lines[firstTag]?.startsWith('#EXTINF')) return playlist
  return lines
    .filter((_, i) => i < firstTag || i > cutIn)
    .map((line) => line.startsWith('#EXT-X-MEDIA-SEQUENCE:0') ? '#EXT-X-MEDIA-SEQUENCE:1' : line)
    .join('\n')
}

export const withCaptionDateTimes = ({ captions, media }) => {
  const dateTimes = dateTimesBySegment(media)
  return captions
    .split('\n')
    .flatMap((line) => (dateTimes.has(segmentNumberOf(line)) ? [dateTimes.get(segmentNumberOf(line)), line] : [line]))
    .join('\n')
}

const dateTimesBySegment = (media) => {
  const lines = media.split('\n')
  return new Map(lines.flatMap((line, i) => (lines[i - 1]?.startsWith(PROGRAM_DATE_TIME) && segmentNumberOf(line) != null
    ? [[segmentNumberOf(line), lines[i - 1]]]
    : [])))
}

const segmentNumberOf = (line) => line.match(SEGMENT_NUMBER)?.[1] ?? null

const PROGRAM_DATE_TIME = '#EXT-X-PROGRAM-DATE-TIME:'
const SEGMENT_NUMBER = /^(?:seg|live)(\d+)\.(?:ts|vtt)$/

export const startsOnKeyframe = (plan) => plan?.videoMode === 'transcode' || plan?.videoMode === 'vaapi'

export const hasSegments = (playlist) => /^seg\d+\.ts$/m.test(playlist)

export const servedMasterPlaylist = (master) => withPeakBandwidth(withCaptionLabels(master))

export const withPeakBandwidth = (master) => master
  .split('\n')
  .map((line) => line.startsWith(STREAM_INF) ? withVariantPeak(line) : line)
  .join('\n')

const withVariantPeak = (line) => {
  const declared = Number(line.match(BANDWIDTH_ATTRIBUTE)?.[1] ?? 0)
  const peak = Math.max(declared, peakBandwidthForHeight(heightOf(line)))
  return line.replace(BANDWIDTH_ATTRIBUTE, `BANDWIDTH=${peak}`)
}

const heightOf = (line) => Number(line.match(RESOLUTION_ATTRIBUTE)?.[1] ?? 0) || null

export const peakBandwidthForHeight = (height) => {
  if (height == null) return PEAK_BANDWIDTH_UNKNOWN
  return PEAK_BANDWIDTHS.find(({ maxHeight }) => height <= maxHeight)?.bandwidth ?? PEAK_BANDWIDTH_UNKNOWN
}

const STREAM_INF = '#EXT-X-STREAM-INF:'
const BANDWIDTH_ATTRIBUTE = /(?<![-A-Z])BANDWIDTH=(\d+)/
const RESOLUTION_ATTRIBUTE = /RESOLUTION=\d+x(\d+)/
const PEAK_BANDWIDTHS = [
  { maxHeight: 576, bandwidth: 5_000_000 },
  { maxHeight: 720, bandwidth: 10_000_000 },
  { maxHeight: 1080, bandwidth: 16_000_000 },
]
const PEAK_BANDWIDTH_UNKNOWN = 16_000_000

export const withCaptionLabels = (master) => master
  .split('\n')
  .map((line) => line.startsWith('#EXT-X-MEDIA:TYPE=SUBTITLES') ? labelCaptionRendition(line) : line)
  .join('\n')

const labelCaptionRendition = (line) => {
  const named = line.replace(/NAME="[^"]*"/, `NAME="${CAPTION_TRACK_NAME}"`)
  return /AUTOSELECT=/.test(named) ? named : `${named},AUTOSELECT=YES`
}


export const CAPTION_CUE_SETTINGS = `line:${CAPTION_LINE_PERCENT}%,end align:start position:10% size:80%`

const CUE_TIMESTAMP = String.raw`(?:\d+:)?\d{2}:\d{2}\.\d{3}`

export const servedCaptionSegment = ({ vtt, earlierVtts = [] }) => {
  const earlierCues = earlierVtts.flatMap(captionCuesOf)
  const cues = captionCuesOf(vtt)
  const screens = captionScreensOf([...earlierCues, ...cues]).slice(earlierCues.length)
  const blocks = cues.map((cue, i) => [
    `${startTextOf(cue, i ? null : earlierCues.at(-1))} --> ${endTextOf(cue, cues[i + 1])} ${CAPTION_CUE_SETTINGS}`,
    ...screens[i],
  ].join('\n'))
  return [CAPTION_SEGMENT_HEADER, ...blocks].join('\n\n') + '\n'
}

export const captionCuesOf = (vtt) => vtt
  .split(/\r?\n\r?\n/)
  .map((block) => block.split(/\r?\n/))
  .map((lines) => ({ lines, timingIndex: lines.findIndex((line) => CUE_TIMING_PARTS.test(line)) }))
  .filter(({ timingIndex }) => timingIndex >= 0)
  .map(({ lines, timingIndex }) => {
    const [, start, end] = lines[timingIndex].match(CUE_TIMING_PARTS)
    return {
      startText: start,
      endText: end,
      start: cueSecondsOf(start),
      end: cueSecondsOf(end),
      rows: lines.slice(timingIndex + 1).filter(Boolean),
    }
  })

const captionScreensOf = (cues) => {
  let screen = []
  let previousEnd = -Infinity
  return cues.map((cue) => {
    const kept = cue.start - previousEnd <= CAPTION_ROLL_UP_GAP_SECONDS ? screen : []
    screen = [...withoutGrownRow(kept, cue.rows[0]), ...cue.rows].slice(-CAPTION_SCREEN_ROWS)
    previousEnd = cue.end
    return screen
  })
}

const startTextOf = (cue, earlier) =>
  (earlier && isRollUpGap(cue.start - earlier.end) ? earlier.endText : cue.startText)

const endTextOf = (cue, next) => (next && isRollUpGap(next.start - cue.end) ? next.startText : cue.endText)

const isRollUpGap = (seconds) => seconds > 0 && seconds <= CAPTION_ROLL_UP_GAP_SECONDS

const withoutGrownRow = (rows, nextRow = '') => {
  const last = rows.at(-1)
  return last && nextRow.startsWith(last) ? rows.slice(0, -1) : rows
}

const cueSecondsOf = (timestamp) => timestamp
  .split(':')
  .reduce((total, part) => total * 60 + Number(part), 0)

const CAPTION_SEGMENT_HEADER = 'WEBVTT\nX-TIMESTAMP-MAP=MPEGTS:0,LOCAL:00:00:00.000'
const CAPTION_SCREEN_ROWS = 2
const CAPTION_ROLL_UP_GAP_SECONDS = 1
const CUE_TIMING_PARTS = new RegExp(`^(${CUE_TIMESTAMP}) --> (${CUE_TIMESTAMP})`)

export const liveContentType = (name) => {
  if (name.endsWith('.m3u8')) return 'application/vnd.apple.mpegurl'
  if (name.endsWith('.vtt')) return 'text/vtt'
  return 'video/mp2t'
}

const CUT_IN_FILES = { [MEDIA_PLAYLIST]: 'seg0.ts', [CAPTIONS_PLAYLIST]: 'live0.vtt' }

export const tunerVerdict = ({
  channelMux,
  channelSource = AERIAL_SOURCE,
  inputs = [],
  tunerCount,
  recordings = [],
  now,
  windowMs = CONFLICT_WINDOW_MS,
}) => {
  if (channelSource.boxTuner) return boxTunerVerdict({ channelMux, source: channelSource, inputs, recordings, now, windowMs })
  if (channelSource.iptv) return iptvStreamVerdict({ channelMux, source: channelSource, inputs })
  const aerialInputs = inputs.filter(isAerialInput)
  const tuners = tunerCount ?? aerialInputs.length
  const tuned = aerialInputs.filter((i) => i.mux)
  const aerialRecordings = recordings.filter((r) => !r.iptv)
  const conflict = findConflict({ channelMux, tuners, recordings: aerialRecordings, now, windowMs })
  if (tuned.some((i) => i.mux === channelMux)) return { ok: true, via: 'shared', conflict }
  if (tuned.length < tuners) return { ok: true, via: 'idle', conflict }
  return { ok: false, code: 'no-tuner', conflict, holders: tuned.map(holderOf) }
}

export const channelSourceOf = ({ channel, services = new Map() }) => {
  const service = services.get(channel?.serviceIds?.[0])
  if (!service?.iptv) return AERIAL_SOURCE
  const networkMuxes = new Set([...services.values()]
    .filter((s) => s.iptv && s.network === service.network)
    .map((s) => s.muxName))
  return { iptv: true, ...(service.boxTuner && { boxTuner: true }), streamLimit: service.streamLimit || 0, networkMuxes }
}

const boxTunerVerdict = ({ channelMux, source, inputs, recordings, now, windowMs }) => {
  const onNetwork = (mux) => source.networkMuxes?.has(mux) === true
  const tuned = inputs.filter((i) => isBoxTunerInput(i) && i.mux && onNetwork(i.mux))
  const busy = tuned.filter((i) => !(i.holders?.length && onlyGuideGrabbing(i)))
  const boxRecordings = recordings.filter((r) => r.boxTuner && onNetwork(r.mux))
  const tuners = source.streamLimit || Infinity
  const conflict = findConflict({ channelMux, tuners, recordings: boxRecordings, now, windowMs })
  if (tuned.some((i) => i.mux === channelMux && !i.tv)) return { ok: true, via: 'shared', conflict }
  if (busyBoxTunerCount(busy) < tuners) return { ok: true, via: 'idle', conflict }
  return { ok: false, code: 'no-tuner', conflict, holders: busy.map(holderOf) }
}

const busyBoxTunerCount = (busy) =>
  new Set(busy.filter((i) => !i.tv).map((i) => i.mux)).size + busy.filter((i) => i.tv).length

const iptvStreamVerdict = ({ channelMux, source, inputs }) => {
  const tuned = inputs.filter((i) => i.iptv && i.mux)
  if (tuned.some((i) => i.mux === channelMux)) return { ok: true, via: 'iptv', conflict: null }
  const onNetwork = tuned.filter((i) => source.networkMuxes?.has(i.mux) && !onlyGuideGrabbing(i))
  if (!source.streamLimit || onNetwork.length < source.streamLimit) return { ok: true, via: 'iptv', conflict: null }
  return { ok: false, code: 'no-iptv-stream', conflict: null, holders: onNetwork.map(holderOf) }
}

const onlyGuideGrabbing = (input) =>
  Array.isArray(input.holders) && input.holders.every((holder) => holder === GUIDE_GRABBER)

export const upstreamReasonOf = ({ err, plan }) => {
  if (err.code === 'no-source' && plan?.iptv && !plan?.boxTuner) return 'no-iptv-source'
  return UPSTREAM_REASONS.has(err.code) ? err.code : 'upstream'
}

const GUIDE_GRABBER = 'epggrab'

const holderOf = (input) => ({ tuner: input.input, mux: input.mux, holders: input.holders || [] })

const AERIAL_SOURCE = { iptv: false }

export const liveStreamWeightOf = (pictureRank = 0) => {
  const rank = Math.min(Math.max(0, Math.floor(Number(pictureRank) || 0)), MAX_PICTURE_RANK)
  return LIVE_MAIN_WEIGHT - rank * LIVE_WEIGHT_STEP
}

export const stallReason = ({ subscriptions = [], userAgent, sessionStartedAt = 0 }) => {
  const recording = subscriptions
    .filter((s) => DVR_TITLE.test(s.title) && s.startedAt >= sessionStartedAt)
    .sort((a, b) => b.startedAt - a.startedAt)[0]
  if (recording) return { code: 'preempted', recording: recording.title.replace(DVR_TITLE, '') }
  const own = subscriptions.find((s) => s.client === userAgent || s.title === userAgent)
  if (own) return { code: 'no-input', detail: own.state }
  return { code: 'gone' }
}

export const holdersByInput = ({ inputs = [], subscriptions = [] }) =>
  inputs.map((i) => ({
    ...i,
    holders: subscriptionsOnInput({ input: i, inputs, subscriptions }).map((s) => s.title || s.client || s.channel),
  }))

export const subscriptionsOnInput = ({ input, inputs = [], subscriptions = [] }) => {
  const onInput = subscriptions.filter((s) => s.service?.startsWith(`${input.input}/`))
  const sharesName = inputs.filter((i) => i.input === input.input).length > 1
  if (!sharesName) return onInput
  const prefixes = servicePrefixesOf(input)
  if (!prefixes.length) return onInput
  return onInput.filter((s) => prefixes.some((prefix) => s.service.startsWith(prefix)))
}

const servicePrefixesOf = ({ input, stream }) => {
  const parts = String(stream || '').split(STREAM_NETWORK_JOINER)
  return parts.slice(1).map((_, i) => {
    const mux = parts.slice(0, i + 1).join(STREAM_NETWORK_JOINER)
    const network = parts.slice(i + 1).join(STREAM_NETWORK_JOINER)
    return `${input}/${network}/${mux}/`
  })
}

const STREAM_NETWORK_JOINER = ' in '

export const createLiveSessions = ({
  spawnProcess = spawn,
  openUpstream,
  describeStall = async () => ({ code: 'gone' }),
  makeDir = (dir) => fs.mkdir(dir, { recursive: true }),
  removeDir = (dir) => fs.rm(dir, { recursive: true, force: true }),
  readText = (file) => fs.readFile(file, 'utf8').catch(() => null),
  now = Date.now,
  newId = () => crypto.randomBytes(16).toString('hex'),
  rootDir = LIVE_ROOT,
  maxSessions = 2,
  streamsElsewhere = () => [],
  bufferMinutes = 0,
  idleMs = 20_000,
  stallMs = 10_000,
  killGraceMs = 3_000,
  endedMemoryMs = 60_000,
  onStart = () => {},
  onEnd = () => {},
  onAttention = () => {},
} = {}) => {
  const sessions = new Map()
  const ended = new Map()

  const start = async ({ channelId, plan, label = null, weight = liveStreamWeightOf(0), client = null, clientToken = null }) => {
    const existing = forChannel(channelId)
    if (existing) {
      existing.viewers += 1
      existing.joined = true
      touch(existing.id)
      return { session: existing, shared: true }
    }
    await releaseHeld({ clientToken, keepChannelId: channelId })
    const playing = [...labels(), ...streamsElsewhere()]
    const limit = limitOf(maxSessions)
    if (playing.length >= limit) {
      throw streamLimitError({ maxSessions: limit, playing })
    }
    const id = newId()
    const session = {
      id,
      channelId,
      label: label || `channel ${channelId}`,
      dir: path.join(rootDir, id),
      userAgent: `Freetvarr-live/${id}`,
      client,
      clientToken,
      joined: false,
      status: 'tuning',
      reason: null,
      startedAt: now(),
      lastSeenAt: now(),
      lastByteAt: now(),
      viewers: 1,
      attending: false,
      attendingViewers: new Set(),
      weight,
      heldUntil: 0,
      bufferSeconds: bufferMinutes * 60,
      controller: new AbortController(),
      child: null,
      plan,
      probe: 'short',
      errorLines: [],
      ending: null,
    }
    sessions.set(id, session)
    ended.delete(channelId)
    onStart(session)
    try {
      await makeDir(session.dir)
      session.child = spawnFfmpeg(session)
    } catch (err) {
      session.exited = true
      await end(session, { code: 'ffmpeg', detail: err.message })
      return { session, shared: false }
    }
    watchChild(session)
    pumpUpstream(session)
    return { session, shared: false }
  }

  const spawnFfmpeg = (session) => spawnProcess('ffmpeg', ffmpegArgsFor({
    plan: session.plan,
    dir: session.dir,
    segmentCount: liveSegmentCount(bufferMinutes),
    probe: session.probe,
  }), {
    stdio: ['pipe', 'ignore', 'pipe'],
  })

  const fallbackFor = (session) => {
    if (session.status !== 'tuning') return null
    if (session.probe === 'short' && missingStreamParameters(session.errorLines)) return { probe: 'full' }
    if (missingTeletext(session)) return { plan: { ...session.plan, teletext: null } }
    return null
  }

  const restartWith = async (session, fallback) => {
    Object.assign(session, fallback)
    session.errorLines = []
    session.lastByteAt = now()
    session.upstream?.unpipe?.()
    session.upstream?.destroy?.()
    session.upstream = null
    session.controller.abort()
    session.controller = new AbortController()
    try {
      await removeDir(session.dir)
      await makeDir(session.dir)
      if (session.ending) return removeDir(session.dir).catch(() => {})
      session.exited = false
      session.child = spawnFfmpeg(session)
    } catch (err) {
      session.exited = true
      return end(session, { code: 'ffmpeg', detail: err.message })
    }
    watchChild(session)
    pumpUpstream(session)
  }

  const watchChild = (session) => {
    const { child } = session
    child.stdin.on('error', () => {})
    child.stderr?.on('data', (chunk) => {
      const lines = String(chunk).split('\n').map((l) => l.trim()).filter(Boolean)
      session.errorLines.push(...lines.slice(0, MAX_ERROR_LINES - session.errorLines.length))
    })
    child.on('error', (err) => {
      session.exited = true
      if (!session.ending) end(session, { code: 'ffmpeg', detail: err.message })
    })
    child.on('exit', (code, signal) => {
      session.exited = true
      if (session.ending || session.status === 'stalled') return
      const fallback = fallbackFor(session)
      if (fallback) return restartWith(session, fallback)
      end(session, {
        code: 'ffmpeg',
        detail: session.errorLines[0] || `ffmpeg exited (${signal || code}).`,
      })
    })
  }

  const pumpUpstream = async (session) => {
    try {
      const upstream = await openUpstream({
        channelId: session.channelId,
        signal: session.controller.signal,
        userAgent: session.userAgent,
        weight: session.weight,
      })
      if (session.ending) return upstream.destroy?.()
      session.upstream = upstream
      upstream.on('data', () => { session.lastByteAt = now() })
      upstream.on('error', () => {})
      upstream.on('end', () => {
        if (!session.ending && session.upstream === upstream) stall(session)
      })
      upstream.pipe(session.child.stdin)
    } catch (err) {
      if (session.ending) return session.child?.stdin?.end()
      end(session, { code: upstreamReasonOf({ err, plan: session.plan }), detail: err.message })
    }
  }

  const stall = async (session) => {
    if (session.status === 'stalled' || session.ending) return
    session.status = 'stalled'
    const reason = await describeStall(session).catch(() => ({ code: 'gone' }))
    await end(session, reason)
  }

  const end = (session, reason) => {
    if (session.ending) return session.ending
    session.status = 'ended'
    session.reason = reason
    onEnd(session, reason)
    ended.set(session.channelId, { ...view(session), endedAt: now() })
    session.ending = teardown(session).finally(() => sessions.delete(session.id))
    return session.ending
  }

  const teardown = async (session) => {
    session.controller.abort()
    session.upstream?.destroy?.()
    await stopChild(session)
    await removeDir(session.dir).catch(() => {})
  }

  const stopChild = (session) => new Promise((resolve) => {
    const { child } = session
    if (!child || session.exited) return resolve()
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      resolve()
    }, killGraceMs)
    child.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
    child.kill('SIGTERM')
  })

  const tick = async () => {
    const t = now()
    for (const [channelId, info] of ended) {
      if (t - info.endedAt > endedMemoryMs) ended.delete(channelId)
    }
    const work = [...sessions.values()]
      .filter((s) => !s.ending)
      .map((s) => {
        if (t >= s.heldUntil && t - s.lastSeenAt > idleMs) return end(s, { code: 'idle' })
        if (t - s.lastByteAt > stallMs) return stall(s)
        return null
      })
    await Promise.all(work)
  }

  const touch = (id) => {
    const session = sessions.get(id)
    if (session && !session.ending) session.lastSeenAt = now()
    return session || null
  }

  const hold = async (id) => {
    const session = sessions.get(id)
    if (!session || session.ending || !bufferMinutes) return false
    session.heldUntil = now() + bufferMinutes * 60_000
    return true
  }

  const unhold = (id) => {
    const session = touch(id)
    if (!session || session.ending) return false
    session.heldUntil = 0
    return true
  }

  const heldBy = (clientToken) => [...sessions.values()].filter((s) => clientToken
    && !s.ending
    && s.clientToken === clientToken
    && !s.joined
    && s.viewers === 1
    && !s.attending
    && s.heldUntil > now())

  const releaseHeld = ({ clientToken, keepChannelId = null }) => Promise.all(heldBy(clientToken)
    .filter((s) => s.channelId !== keepChannelId)
    .map((s) => end(s, { code: 'replaced' })))

  const setAttending = (id, attending, viewer = null) => {
    const session = sessions.get(id)
    if (!session || session.ending) return false
    if (attending) session.attendingViewers.add(viewer)
    else session.attendingViewers.delete(viewer)
    const attended = session.attendingViewers.size > 0
    if (session.attending === attended) return true
    session.attending = attended
    onAttention(session, attended)
    return true
  }

  const leave = async (id) => {
    const session = sessions.get(id)
    if (!session || session.ending) return false
    session.viewers -= 1
    if (session.viewers <= 0) await end(session, { code: 'stopped' })
    return true
  }

  const stopAll = () => Promise.all([...sessions.values()].map((s) => end(s, { code: 'shutdown' })))

  const forChannel = (channelId) =>
    [...sessions.values()].find((s) => s.channelId === channelId && !s.ending) || null

  const statusForChannel = async (channelId) => {
    const session = forChannel(channelId)
    if (!session) return ended.get(channelId) || null
    await refreshStatus(session)
    return view(session)
  }

  const readPlaylist = async (session, name = MEDIA_PLAYLIST) => {
    const text = await readText(path.join(session.dir, name))
    if (text == null) return null
    if (name === MASTER_PLAYLIST) return servedMasterPlaylist(text)
    const trimmed = startsOnKeyframe(session.plan) ? text : withoutCutInSegment(text, CUT_IN_FILES[name])
    if (name !== CAPTIONS_PLAYLIST) return trimmed
    const media = (await readText(path.join(session.dir, MEDIA_PLAYLIST))) ?? ''
    return withCaptionDateTimes({ captions: trimmed, media })
  }

  const refreshStatus = async (session) => {
    if (session.status !== 'tuning') return session
    const playlist = await readPlaylist(session)
    if (playlist && hasSegments(playlist)) session.status = 'live'
    return session
  }

  const playlistFor = async (id, name = MEDIA_PLAYLIST) => {
    const session = sessions.get(id)
    if (!session || session.ending || !PLAYLIST_NAMES.has(name)) return null
    return readPlaylist(session, name)
  }

  const waitForPlaylist = async (id, { timeoutMs = 15_000, pollMs = 200 } = {}) => {
    const deadline = Date.now() + timeoutMs
    for (;;) {
      const session = sessions.get(id)
      if (!session || session.ending) return false
      await refreshStatus(session)
      if (session.status === 'live') return true
      if (Date.now() >= deadline) return false
      await new Promise((resolve) => setTimeout(resolve, pollMs))
    }
  }

  const fileFor = (id, name) => {
    if (!LIVE_SESSION_PATTERN.test(String(id)) || !LIVE_FILE_PATTERN.test(String(name))) return null
    const session = sessions.get(id)
    if (!session || session.ending) return null
    return path.join(session.dir, name)
  }

  const get = (id) => sessions.get(id) || null

  const labels = () => [...sessions.values()].filter((s) => !s.ending).map((s) => `live TV on ${s.label}`)

  const list = () => [...sessions.values()].map((s) => ({
    id: s.id,
    kind: 'live',
    channelId: s.channelId,
    label: s.label,
    status: s.status,
    client: s.client,
    viewers: s.viewers,
    videoMode: s.plan?.videoMode ?? null,
    startedAt: s.startedAt,
  }))

  return {
    start, touch, hold, unhold, releaseHeld, leave, setAttending, tick, stopAll, forChannel, statusForChannel,
    waitForPlaylist, playlistFor, fileFor, get, view, labels, list, activeCount: () => sessions.size,
  }
}

export const streamLimitError = ({ maxSessions, playing }) =>
  new LiveTvError(
    `Only ${maxSessions} stream${maxSessions === 1 ? '' : 's'} can play at once. Playing now: ${playing.join(', ')}.`,
    { code: 'stream-limit', details: { playing, limit: maxSessions } },
  )

export const limitOf = (maxSessions) => (typeof maxSessions === 'function' ? maxSessions() : maxSessions)

export const view = (session) => ({
  id: session.id,
  channelId: session.channelId,
  status: session.status,
  reason: session.reason,
  startedAt: session.startedAt,
  bufferSeconds: session.bufferSeconds ?? 0,
  captions: Boolean(session.plan?.teletext),
  playlist: `/api/live/${session.id}/${MASTER_PLAYLIST}`,
})

export const recordingSourceOf = (source) => ({ iptv: source.iptv, boxTuner: source.boxTuner === true })

export const preflightChannel = async ({ channelId, now = Date.now() }) => {
  const channel = await findChannel(channelId)
  const conn = await resolveConnection()
  const [channels, muxes, tuners, subscriptions, state] = await Promise.all([
    listGuideChannels(),
    listServiceMuxes(conn).catch(quietOnBox({ conn, fallback: new Map() })),
    getTunerStatus(conn),
    listSubscriptions(conn).catch(() => []),
    getRecordingState().catch(() => ({ futureRecordings: [] })),
  ])
  if (isOffAir({ serviceIds: channel.serviceIds, services: muxes })) {
    return { ok: false, code: 'off-air', channel: { id: channel.id, name: channel.name } }
  }
  const channelById = (id) => channels.find((ch) => String(ch.id) === String(id))
  const muxOfChannel = (id) => muxes.get(channelById(id)?.serviceIds?.[0])?.muxName || null
  const verdict = tunerVerdict({
    channelMux: muxOfChannel(channel.id),
    channelSource: channelSourceOf({ channel, services: muxes }),
    inputs: holdersByInput({ inputs: tuners.inputs, subscriptions }),
    tunerCount: tuners.aerialTunerCount,
    recordings: (state.futureRecordings || []).map((r) => ({
      name: r.name,
      mux: muxOfChannel(r.channelId),
      ...recordingSourceOf(channelSourceOf({ channel: channelById(r.channelId), services: muxes })),
      start: r.paddedStartDate ?? r.startDate,
      end: r.paddedEndDate ?? r.endDate,
      running: r.schedStatus === 'recording',
    })),
    now,
  })
  return { ...verdict, channel: { id: channel.id, name: channel.name } }
}

export const startLiveChannel = async ({ channelId, sessions, encoder, pictureRank = 0, client = null, clientToken = null }) => {
  await sessions.releaseHeld({ clientToken, keepChannelId: channelId })
  const existing = sessions.forChannel(channelId)
  const verdict = existing ? null : await preflightChannel({ channelId })
  if (verdict && !verdict.ok) {
    throw new LiveTvError(LIVE_REFUSALS[verdict.code], {
      code: verdict.code,
      details: { holders: verdict.holders, conflict: verdict.conflict },
    })
  }
  const plan = existing ? null : await planForChannel({ channelId, encoder })
  const { session, shared } = await sessions.start({
    channelId, plan, label: verdict?.channel?.name, weight: liveStreamWeightOf(pictureRank), client, clientToken,
  })
  return { session: sessions.view(session), shared, conflict: verdict?.conflict || null }
}

export const describeStallFor = async (session) =>
  stallReason({
    subscriptions: await listSubscriptionsQuietly(),
    userAgent: session.userAgent,
    sessionStartedAt: session.startedAt,
  })

const listSubscriptionsQuietly = async () => {
  const conn = await resolveConnection()
  return listSubscriptions(conn).catch(quietOnBox({ conn, fallback: [] }))
}

export const openUpstreamFor = ({ channelId, signal, userAgent, weight }) =>
  openChannelStream({ channelId, signal, userAgent, weight })

const planForChannel = async ({ channelId, encoder }) => {
  const channel = await findChannel(channelId)
  const conn = await resolveConnection()
  const serviceId = channel.serviceIds?.[0]
  if (!serviceId) {
    throw new LiveTvError('This channel has no service mapped in TVHeadend.', { code: 'no-service' })
  }
  const [info, languages] = await Promise.all([
    getChannelServiceInfo({ serviceId, conn }),
    getDefaultLanguages(conn).catch(() => []),
  ])
  const plan = pickStreams({ streams: info.streams, languages, encoder })
  if (!plan.video) {
    throw new LiveTvError('This channel carries no video.', { code: 'no-video' })
  }
  return { ...plan, iptv: info.iptv === true, boxTuner: info.boxTuner === true }
}

const findChannel = async (channelId) => {
  const channel = (await listGuideChannels()).find((c) => String(c.id) === String(channelId))
  if (!channel) throw new LiveTvError('Unknown channel.', { code: 'unknown-channel', status: 404 })
  return channel
}

const findConflict = ({ channelMux, tuners, recordings, now, windowMs }) => {
  const soon = recordings
    .filter((r) => !r.running && r.start > now && r.start <= now + windowMs)
    .sort((a, b) => a.start - b.start)
  for (const r of soon) {
    const active = recordings.filter((o) => o.start <= r.start && o.end > r.start)
    const muxes = new Set([...active.map((o) => o.mux), channelMux])
    if (muxes.size > tuners) return { title: r.name, startsAt: r.start }
  }
  return null
}

const pickAudio = ({ streams, languages }) => {
  const audio = streams.filter((s) => AUDIO_TYPES.includes(s.type))
  const main = audio.filter((s) => (s.audioType ?? 0) === 0)
  const candidates = main.length ? main : audio
  const preferred = languages
    .map((lang) => candidates.find((s) => s.language === lang))
    .find(Boolean)
  return preferred || candidates[0] || null
}

const pickTeletext = (streams) => {
  const teletext = streams.find((s) => s.type === 'TELETEXT')
  const subtitles = streams.find((s) => s.type === 'TEXTSUB')
  if (!teletext || !subtitles) return null
  return { pid: teletext.pid, page: teletextPageOf(subtitles.pid) }
}

const isStandardDefinition = (video) =>
  video.height ? video.height <= SD_HEIGHT_CAP : video.type === 'MPEG2VIDEO'

const decodesInHardware = ({ video, encoder }) => encoder.kind === 'vaapi'
  && VAAPI_DECODE_TYPES.includes(video.type)
  && !isStandardDefinition(video)

const softwareTranscodePlan = (video) => {
  const standardDefinition = isStandardDefinition(video)
  return {
    videoMode: 'transcode',
    heightCap: standardDefinition ? SD_HEIGHT_CAP : HD_TRANSCODE_HEIGHT_CAP,
    deinterlace: standardDefinition,
  }
}

const vaapiDecodePlan = ({ video, encoder }) => ({
  videoMode: 'vaapi',
  heightCap: video.height > VAAPI_HEIGHT_CAP_ABOVE_HD ? VAAPI_HEIGHT_CAP_ABOVE_HD : VAAPI_HEIGHT_CAP,
  deinterlace: video.type !== 'HEVC',
  scaleFormat: 'nv12',
  vaapi: { device: encoder.device, lowPower: encoder.lowPower },
})

const h264Plan = (encoder) => {
  if (encoder.kind === 'vaapi') {
    return {
      videoMode: 'vaapi',
      heightCap: VAAPI_HEIGHT_CAP,
      deinterlace: true,
      vaapi: { device: encoder.device, lowPower: encoder.lowPower },
    }
  }
  if (encoder.kind === 'software') {
    return { videoMode: 'transcode', heightCap: HD_TRANSCODE_HEIGHT_CAP, deinterlace: true }
  }
  return { videoMode: 'copy', heightCap: null, deinterlace: false }
}

export const hardwareDecodeArgs = (plan) => plan.videoMode === 'vaapi'
  ? ['-hwaccel', 'vaapi', '-hwaccel_device', plan.vaapi.device, '-hwaccel_output_format', 'vaapi']
  : []

export const videoCodecArgs = (plan) => {
  if (plan.videoMode === 'copy') return ['-c:v', 'copy']
  if (plan.videoMode === 'vaapi') {
    return [
      '-vf', vaapiFilters({ heightCap: plan.heightCap, deinterlace: plan.deinterlace, format: plan.scaleFormat }),
      ...vaapiEncoderArgs({ lowPower: plan.vaapi.lowPower }),
      '-g', '50',
      '-keyint_min', '50',
      ...openingKeyframeArgs(),
    ]
  }
  const filters = [
    ...(plan.deinterlace ? ['yadif=deint=interlaced'] : []),
    `scale=-2:min(ih\\,${plan.heightCap})`,
  ].join(',')
  return [
    '-vf', filters,
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-tune', 'zerolatency',
    '-crf', '23',
    '-g', '50',
    ...openingKeyframeArgs(),
    '-sc_threshold', '0',
    '-pix_fmt', 'yuv420p',
  ]
}

const openingKeyframeArgs = () => [
  '-force_key_frames', `expr:lt(t,${OPENING_KEYFRAME_SECONDS})*gte(t,n_forced)`,
]

const pidSpecifier = (pid) => `0:i:0x${Number(pid).toString(16)}`

const VIDEO_TYPES = ['H264', 'HEVC', 'MPEG2VIDEO', 'MPEG4VIDEO', 'VC1']
const VAAPI_DECODE_TYPES = ['HEVC', 'MPEG2VIDEO', 'VC1']
const VAAPI_HEIGHT_CAP_ABOVE_HD = 1080
const AUDIO_TYPES = ['MPEG2AUDIO', 'AC3', 'EAC3', 'AAC', 'AAC-LATM', 'MP4A', 'VORBIS', 'OPUS']
const DVR_TITLE = /^DVR:\s*/
const SD_HEIGHT_CAP = 576
const HD_TRANSCODE_HEIGHT_CAP = 540
const OPENING_KEYFRAME_SECONDS = 4
const SHORT_PROBE_BYTES = 500_000
const SHORT_PROBE_MICROSECONDS = 500_000
const MISSING_PARAMETERS = /could not find codec parameters|unspecified (sample rate|size)/i
const COPY_ENCODER = { kind: 'copy' }
const CAPTION_CUE_MS = 4000
const CAPTION_TRACK_NAME = 'English'
const MAX_INTERLEAVE_MICROSECONDS = 500_000
const TELETEXT_FAILURE = /teletext|zvbi|txt_/i
const PLAYLIST_NAMES = new Set([MASTER_PLAYLIST, MEDIA_PLAYLIST, CAPTIONS_PLAYLIST])
const MAX_ERROR_LINES = 20
const LIVE_MAIN_WEIGHT = 50
const LIVE_WEIGHT_STEP = 10
const MAX_PICTURE_RANK = 3
const LIVE_REFUSALS = {
  'off-air': "This channel isn't broadcasting right now, so TVHeadend can't tune it.",
  'no-tuner': 'Every tuner is busy on another multiplex.',
  'no-iptv-stream': "Every stream on this channel's IPTV network is busy. TVHeadend sets the limit in Maximum # input streams on the network.",
}
const UPSTREAM_REASONS = new Set(['no-tuner', 'no-source'])
