import http from 'http'
import crypto from 'crypto'

import { openDvrFile } from './tvheadend.js'

export const openBoxRecordingSource = async ({ uuid, conn, open = openDvrFile, idleMs = IDLE_CLOSE_MS }) => {
  const token = crypto.randomBytes(16).toString('hex')
  const sockets = new Set()
  let idleTimer = null
  const server = http.createServer((req, res) => relayDvrFile({ req, res, token, uuid, conn, open }))
  const close = () => {
    clearTimeout(idleTimer)
    for (const socket of sockets) socket.destroy()
    server.close()
  }
  const closeWhenIdle = () => {
    clearTimeout(idleTimer)
    if (sockets.size) return
    idleTimer = setTimeout(close, idleMs)
    idleTimer.unref?.()
  }
  server.on('connection', (socket) => {
    sockets.add(socket)
    clearTimeout(idleTimer)
    socket.on('close', () => {
      sockets.delete(socket)
      closeWhenIdle()
    })
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, LOOPBACK, resolve)
  })
  closeWhenIdle()
  return { url: `http://${LOOPBACK}:${server.address().port}/${token}.ts`, close }
}

export const relayFormatOf = (row) => (MATROSKA_FILE.test(row?.tvh_filename || '') ? 'matroska' : 'mpegts')

export const isBoxStreamable = (row) => Boolean(row?.recording_id)
  && row.deleted_from_tvh_at == null
  && row.purged_at == null
  && BOX_STREAMABLE_STATUSES.has(row.status)

export const rangeStartOf = (header) => {
  const match = /^bytes=(\d+)-/.exec(String(header || ''))
  return match ? Number(match[1]) : 0
}

const relayDvrFile = async ({ req, res, token, uuid, conn, open }) => {
  if (req.url !== `/${token}.ts` || !['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(404)
    return res.end()
  }
  const controller = new AbortController()
  res.on('close', () => controller.abort())
  try {
    const { status, stream, headers = {} } = await open({ uuid, start: rangeStartOf(req.headers.range), signal: controller.signal, conn })
    if (![200, 206].includes(status)) {
      stream?.destroy?.()
      res.writeHead(status === 416 ? 416 : 502)
      return res.end()
    }
    res.writeHead(status, relayedHeadersOf(headers))
    if (req.method === 'HEAD') {
      stream.destroy?.()
      return res.end()
    }
    res.on('close', () => stream.destroy?.())
    stream.on('error', () => res.destroy())
    stream.pipe(res)
  } catch {
    if (!res.headersSent) res.writeHead(502)
    res.end()
  }
}

const relayedHeadersOf = (headers) => ({
  ...Object.fromEntries(RELAYED_HEADERS.filter((name) => headers[name] != null).map((name) => [name, headers[name]])),
  'content-type': 'video/mp2t',
})

const BOX_STREAMABLE_STATUSES = new Set(['not_imported', 'skipped', 'failed', 'partial', 'done'])
const RELAYED_HEADERS = ['content-length', 'content-range', 'accept-ranges']
const MATROSKA_FILE = /\.(mkv|webm)$/i
const LOOPBACK = '127.0.0.1'
const IDLE_CLOSE_MS = 2 * 60 * 1000
