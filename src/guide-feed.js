import fs from 'node:fs'
import fsp from 'node:fs/promises'
import net from 'node:net'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { StringDecoder } from 'node:string_decoder'
import zlib from 'node:zlib'

import { createProgrammeSplitter, openFeedStream } from './guide-sources/feed-stream.js'
import { parseFeedChannels, parseXmltvTime } from './tvheadend-guide.js'
import {
  createClassificationRecorder,
  createClassificationStore,
  programmeClassificationEntry,
} from './classification-labels.js'

export const GUIDE_FEED_PATH = '/guide/xmltv.xml'

export const GUIDE_SOURCE_KEY = 'guide_source_url'

export const serveShiftedFeed = async ({
  sourceUrl,
  res,
  planShifts,
  openFeed = openFeedStream,
  classifications = defaultClassifications(),
}) => {
  const source = await openFeed(sourceUrl)
  res.setHeader('Content-Type', 'application/xml; charset=utf-8')
  const recorder = createClassificationRecorder({ store: classifications })
  await pipeline(source, createShiftedFeedStream({ planShifts, onClassifications: recorder.add }), res)
  recorder.finish()
}

export const serveGuideFeed = async ({
  mergedPath = null,
  sourceUrl = null,
  lastSourcePath = null,
  res,
  planShifts,
  openFeed = openFeedStream,
  classifications = defaultClassifications(),
}) => {
  const serveFile = (file) => serveShiftedFeed({ sourceUrl: file, res, planShifts, openFeed: openGzipFile, classifications })
  if (mergedPath) return serveFile(mergedPath)
  try {
    if (!sourceUrl) throw new Error('no guide address')
    return await serveShiftedFeed({
      sourceUrl,
      res,
      planShifts,
      openFeed: async (url) => keepLastCopy({ source: await openFeed(url), file: lastSourcePath }),
      classifications,
    })
  } catch (err) {
    if (res.headersSent || res.destroyed || !lastSourcePath || !(await isFile(lastSourcePath))) throw err
    console.warn(`[guide-feed] serving the last good guide copy: ${err.message}`)
    return serveFile(lastSourcePath)
  }
}

export const openGzipFile = async (file) => {
  await fsp.access(file)
  return fs.createReadStream(file).pipe(zlib.createGunzip())
}

export const keepLastCopy = ({ source, file }) => {
  if (!file) return source
  const temporary = `${file}.${process.pid}.${(copyCount += 1)}.tmp`
  const gzip = zlib.createGzip()
  const output = fs.createWriteStream(temporary)
  let complete = false
  let discarded = false
  const discard = () => {
    if (discarded) return
    discarded = true
    source.unpipe(gzip)
    gzip.unpipe(output)
    gzip.destroy()
    output.destroy()
    fsp.rm(temporary, { force: true }).catch(() => {})
  }
  source.once('end', () => { complete = true })
  source.once('error', discard)
  source.once('close', () => { if (!complete) discard() })
  gzip.once('error', discard)
  output.once('error', discard)
  source.pipe(gzip).pipe(output)
  output.once('finish', () => {
    if (!complete || discarded) return discard()
    fsp.rename(temporary, file).catch(discard)
  })
  return source
}

export const createShiftedFeedStream = ({ planShifts, onClassifications = () => {} }) => {
  const decoder = new StringDecoder('utf8')
  const splitter = createProgrammeSplitter()
  let shifts = null
  const startProgrammes = async (stream, head) => {
    shifts = await planShifts(parseFeedChannels(head))
    stream.push(head + shiftedChannelsXml({ head, shifts }))
  }
  return new Transform({
    async transform(chunk, encoding, callback) {
      try {
        const complete = splitter.take(decoder.write(chunk))
        if (!complete) return callback()
        const start = shifts ? 0 : headLengthOf(complete)
        if (!shifts) await startProgrammes(this, complete.slice(0, start))
        const xml = complete.slice(start)
        if (xml) {
          this.push(shiftProgrammes({ xml, shifts }))
          onClassifications(programmeClassifications({ xml, shifts }))
        }
        callback()
      } catch (err) {
        callback(err)
      }
    },
    flush(callback) {
      const pending = splitter.rest() + decoder.end()
      this.push(shifts ? shiftProgrammes({ xml: pending, shifts }) : pending)
      if (shifts) onClassifications(programmeClassifications({ xml: pending, shifts }))
      callback()
    },
  })
}

export const shiftProgrammes = ({ xml, shifts }) => {
  if (!shifts.length) return xml
  return xml.replace(PROGRAMME_ELEMENT, (programme) => {
    const channel = decodeAttribute(programme.match(CHANNEL_ATTRIBUTE)?.[1] ?? '')
    const copies = shifts.filter((s) => s.baseId === channel).map((shift) => shiftedProgramme({ programme, shift }))
    return [programme, ...copies].join('\n  ')
  })
}

export const programmeClassifications = ({ xml, shifts = [] }) => {
  if (!xml.includes(RATING_TAG) && !xml.includes(CATEGORY_TAG)) return []
  return [...xml.matchAll(PROGRAMME_ELEMENT)].flatMap(([programme]) => {
    const entry = programmeClassificationEntry({ programmeXml: programme, parseTime: parseXmltvTime })
    if (!entry) return []
    const channel = decodeAttribute(programme.match(CHANNEL_ATTRIBUTE)?.[1] ?? '')
    const copies = shifts
      .filter((shift) => shift.baseId === channel)
      .map((shift) => ({ ...entry, startMs: entry.startMs + shift.hours * HOUR_MS, shiftHours: shift.hours }))
    return [entry, ...copies]
  })
}

export const shiftedChannelsXml = ({ head, shifts }) => {
  const icons = channelIcons(head)
  return shifts.map((shift) => [
    `<channel id="${escapeXml(shift.id)}">`,
    ...shift.names.map((name) => `    <display-name>${escapeXml(name)}</display-name>`),
    ...(shift.lcn ? [`    <lcn>${shift.lcn}</lcn>`] : []),
    ...(icons.has(shift.baseId) ? [`    ${icons.get(shift.baseId)}`] : []),
    '  </channel>\n  ',
  ].join('\n')).join('')
}

export const shiftXmltvTime = ({ value, ms }) => {
  const at = parseXmltvTime(value)
  if (at === null) return value
  const offset = String(value).match(OFFSET)
  const offsetMs = offset ? offsetMinutes(offset) * 60_000 : 0
  const local = new Date(at + ms + offsetMs).toISOString().replace(/\D/g, '').slice(0, 14)
  return offset ? `${local} ${offset[1]}${offset[2]}${offset[3]}` : local
}

export const localAddressToward = (url, { timeoutMs = CONNECT_TIMEOUT_MS } = {}) => new Promise((resolve, reject) => {
  const { hostname, port, protocol } = new URL(url)
  const socket = net.connect({
    host: hostname.replace(/^\[|\]$/g, ''),
    port: Number(port) || (protocol === 'https:' ? 443 : 80),
  })
  socket.setTimeout(timeoutMs)
  socket.once('connect', () => {
    const address = socket.localAddress
    socket.end()
    resolve(address)
  })
  socket.once('timeout', () => {
    socket.destroy()
    reject(new Error('timed out'))
  })
  socket.once('error', reject)
})

export const serverPort = () => Number(process.env.PORT || 3733)

export const guideFeedUrl = ({ address, port }) => {
  const host = String(address).replace(/^::ffff:/, '')
  return `http://${host.includes(':') ? `[${host}]` : host}:${port}${GUIDE_FEED_PATH}`
}

export const isGuideFeedUrl = (url) => {
  try {
    return new URL(url).pathname === GUIDE_FEED_PATH
  } catch {
    return false
  }
}

export const noteServedFeed = ({ res, watch }) => {
  if (res.statusCode === 200 && res.writableFinished) watch.note()
}

export const createRequestWatch = ({ now = Date.now } = {}) => {
  let lastAt = 0
  const waiters = new Set()
  return {
    note: () => {
      lastAt = now()
      for (const wake of waiters) wake()
      waiters.clear()
    },
    waitSince: ({ since, limitMs }) => {
      if (lastAt >= since) return Promise.resolve(true)
      return new Promise((resolve) => {
        const wake = () => {
          clearTimeout(timer)
          resolve(true)
        }
        const timer = setTimeout(() => {
          waiters.delete(wake)
          resolve(false)
        }, limitMs)
        timer.unref?.()
        waiters.add(wake)
      })
    },
  }
}

const headLengthOf = (xml) => {
  const start = xml.indexOf(PROGRAMME_TAG)
  return start < 0 ? xml.length : start
}

let copyCount = 0

const isFile = (file) => fsp.access(file).then(() => true, () => false)

let sharedClassifications = null
const defaultClassifications = () => {
  sharedClassifications ??= createClassificationStore()
  return sharedClassifications
}

const shiftedProgramme = ({ programme, shift }) => {
  const openTag = programme.match(OPEN_TAG)[0]
  const shiftedTag = openTag
    .replace(TIME_ATTRIBUTE, (all, name, value) => `${name}="${shiftXmltvTime({ value, ms: shift.hours * HOUR_MS })}"`)
    .replace(CHANNEL_ATTRIBUTE, `channel="${escapeXml(shift.id)}"`)
  return shiftedTag + programme.slice(openTag.length)
}

const channelIcons = (head) => new Map([...head.matchAll(CHANNEL_ELEMENT)]
  .map(([, id, body]) => [decodeAttribute(id), body.match(ICON_ELEMENT)?.[0]])
  .filter(([, icon]) => icon))

const offsetMinutes = ([, sign, hours, minutes]) => (sign === '-' ? -1 : 1) * (Number(hours) * 60 + Number(minutes))

const escapeXml = (value) => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

const decodeAttribute = (value) => value
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'")
  .replace(/&amp;/g, '&')

const PROGRAMME_TAG = '<programme'
const RATING_TAG = '<rating'
const CATEGORY_TAG = '<category'
const PROGRAMME_ELEMENT = /<programme\b[^>]*?(?:\/>|>[\s\S]*?<\/programme>)/g
const OPEN_TAG = /^<programme\b[^>]*>/
const CHANNEL_ATTRIBUTE = /\bchannel="([^"]*)"/
const TIME_ATTRIBUTE = /\b(start|stop)="([^"]*)"/g
const CHANNEL_ELEMENT = /<channel\s+id="([^"]+)"\s*>([\s\S]*?)<\/channel>/g
const ICON_ELEMENT = /<icon\b[^>]*\/>/
const OFFSET = /\s([+-])(\d{2})(\d{2})\s*$/
const HOUR_MS = 60 * 60_000
const CONNECT_TIMEOUT_MS = 5000
