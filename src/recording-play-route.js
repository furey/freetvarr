import fs from 'fs/promises'

import { isBoxStreamable, relayFormatOf } from './box-recording-source.js'
import { isPlexItemId } from './plex-library.js'
import { durationFrom, planForFile, playbackSourceFor, resumeStartFor, startOffsetFor } from './playback.js'

export const mountRecordingPlayRoute = ({ app, middleware = [], deps }) => {
  app.post('/api/recordings/:recording_id/play', ...middleware, (req, res) => playRecording({ req, res, deps }))
}

export const createPlaySourceFinder = ({ resolveLocalFile, isBox, openBox, statOf = statOrNull }) => async (row) => {
  const localFile = await resolveLocalFile(row)
  if (localFile && isImported(row)) return { file: localFile, boxSource: null }
  const onBox = !isPlexItemId(row.recording_id) && isBoxStreamable(row) && (await isBox().catch(() => false))
  if (localFile && !(onBox && (await isPartialCopy({ row, file: localFile, statOf })))) return { file: localFile, boxSource: null }
  if (!onBox) return { file: null, boxSource: null }
  const boxSource = await openBox(row).catch(() => null)
  return { file: boxSource?.url ?? null, boxSource }
}

export const isPartialCopy = async ({ row, file, statOf = statOrNull }) => {
  if (isImported(row)) return false
  const expected = Number(row.size)
  if (!(expected > 0)) return false
  const stat = await statOf(file)
  return Boolean(stat) && stat.size !== expected
}

const playRecording = async ({ req, res, deps }) => {
  const partId = typeof req.body?.part_id === 'string' ? req.body.part_id : null
  const row = await deps.loadRow(req.params.recording_id, partId)
  if (!row) return res.status(404).json({ error: 'recording not found' })
  const { file, boxSource } = await deps.findSource(row)
  if (!file) return res.status(410).json({ error: 'The recording file is not on disk.', code: 'missing' })
  const inputFormat = boxSource ? relayFormatOf(row) : null
  try {
    const probe = boxSource ? await deps.probeRemote(file, { inputFormat }) : await deps.probeLocal(file)
    const duration = durationFrom(probe) ?? row.duration_s ?? null
    const resumed = req.body?.offset == null
    const offset = resumed
      ? resumeStartFor({ savedSeconds: row.playback_position_s, durationSeconds: duration })
      : startOffsetFor({ seconds: req.body.offset, duration })
    const plan = planForFile({ probe, encoder: await deps.encoder() })
    await deps.releaseHeld(req.body?.client_token)
    const session = await deps.startSession({
      recordingId: row.recording_id,
      label: deps.labelOf(row),
      file,
      inputFormat,
      offset,
      duration,
      plan,
      replace: typeof req.body?.replace === 'string' ? req.body.replace : null,
      player: typeof req.body?.player === 'string' ? req.body.player.slice(0, 64) : null,
      client: req.get('user-agent') || null,
    })
    if (boxSource) deps.keepBoxSource({ sessionId: session.id, boxSource })
    if (session.status === 'ended') {
      deps.closeBoxSource(session.id)
      return res.status(500).json({ error: `ffmpeg failed: ${session.reason?.detail || 'unknown error'}`, code: 'ffmpeg' })
    }
    const [adBreaks, source] = await Promise.all([
      boxSource ? [] : deps.adBreaksFor(file),
      playbackSourceFor({ file, libraryPath: ['done', 'partial'].includes(row.status) ? row.file_path : null }),
    ])
    res.json({ ok: true, session: deps.view(session), resumed: resumed && offset > 0, adBreaks, source })
  } catch (err) {
    boxSource?.close()
    deps.onError(res, err)
  }
}

const isImported = (row) => ['done', 'partial'].includes(row.status) && Boolean(row.file_path)

const statOrNull = (file) => fs.stat(file).catch(() => null)
