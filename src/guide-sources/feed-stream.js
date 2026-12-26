import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import { Transform, pipeline } from 'node:stream'
import zlib from 'node:zlib'

import axios from 'axios'

import { isPrivateAddress, literalAddressOf } from '../private-addresses.js'

export const openFeedStream = async (url, {
  maxBytes = MAX_FEED_BYTES,
  deadlineMs = FEED_DEADLINE_MS,
  headers = {},
  lookup = dns.lookup,
  isPrivate = isPrivateAddress,
} = {}) => {
  const controller = new AbortController()
  const redirects = createRedirectPolicy({ lookup, isPrivate })
  const tooSlow = new Error(`the guide feed did not finish in ${deadlineMs / 1000} seconds`)
  let feed = null
  const timer = setTimeout(() => (feed ? feed.destroy(tooSlow) : controller.abort()), deadlineMs)
  try {
    const response = await axios.get(url, {
      responseType: 'stream',
      timeout: FEED_TIMEOUT_MS,
      maxRedirects: MAX_REDIRECTS,
      signal: controller.signal,
      httpAgent: guardedAgentOf({ Agent: http.Agent, redirects }),
      httpsAgent: guardedAgentOf({ Agent: https.Agent, redirects }),
      headers,
    })
    feed = createFeedGuard({ maxBytes })
    const unpack = GZIP_URL.test(url) ? [zlib.createGunzip()] : []
    await verifiedFeed({ streams: [response.data, ...unpack, feed], onClose: () => clearTimeout(timer) })
    return feed
  } catch (err) {
    clearTimeout(timer)
    err.response?.data?.destroy?.()
    if (controller.signal.aborted) throw tooSlow
    throw redirects.refusal() ?? err
  }
}

export const createProgrammeSplitter = ({ maxPending = MAX_PENDING_CHARS } = {}) => {
  let parts = []
  let length = 0
  let tail = ''
  const restart = (text) => {
    parts = [text]
    length = text.length
    tail = text.slice(1 - PROGRAMME_TAG.length)
  }
  return {
    take: (text) => {
      const searched = tail + text
      const cut = length - tail.length + searched.lastIndexOf(PROGRAMME_TAG)
      const hasTag = searched.includes(PROGRAMME_TAG)
      parts.push(text)
      length += text.length
      tail = searched.slice(1 - PROGRAMME_TAG.length)
      if (length > maxPending && !(hasTag && cut > 0)) throw new Error(`the guide feed has more than ${maxPending} characters with no new programme`)
      if (!hasTag || cut === 0) return ''
      const pending = parts.join('')
      restart(pending.slice(cut))
      return pending.slice(0, cut)
    },
    rest: () => parts.join(''),
  }
}

const createRedirectPolicy = ({ lookup, isPrivate }) => {
  let leftPrivateNetwork = false
  let refusal = null
  const admit = ({ host, addresses }) => {
    const reachesPrivate = addresses.some(isPrivate)
    if (leftPrivateNetwork && reachesPrivate) {
      refusal = new Error(`the guide address redirects to a private address (${host})`)
      throw refusal
    }
    leftPrivateNetwork ||= !reachesPrivate
  }
  return {
    refusal: () => refusal,
    admitLiteral: (host) => {
      const address = literalAddressOf(host)
      if (address) admit({ host, addresses: [address] })
    },
    lookup: (host, options, callback) => lookup(host, options, (err, found, family) => {
      if (err) return callback(err)
      try {
        admit({ host, addresses: [found].flat().map((entry) => entry.address ?? entry) })
      } catch (refused) {
        return callback(refused)
      }
      callback(null, found, family)
    }),
  }
}

const guardedAgentOf = ({ Agent, redirects }) => {
  const agent = new Agent({ keepAlive: false, lookup: redirects.lookup })
  const connect = agent.createConnection
  agent.createConnection = (options, ...rest) => {
    redirects.admitLiteral(options.host)
    return connect.call(agent, options, ...rest)
  }
  return agent
}

const createFeedGuard = ({ maxBytes }) => {
  let size = 0
  let opening = Buffer.alloc(0)
  const release = ({ stream, callback }) => {
    const checked = opening
    opening = null
    stream.emit(VERIFIED)
    callback(null, checked)
  }
  return new Transform({
    transform(chunk, encoding, callback) {
      size += chunk.length
      if (size > maxBytes) return callback(new Error(`the guide feed is larger than ${maxBytes} bytes`))
      if (!opening) return callback(null, chunk)
      opening = Buffer.concat([opening, chunk])
      if (isXmltvOpening(opening)) return release({ stream: this, callback })
      callback(isOpeningComplete(opening) ? notXmltvError() : null)
    },
    flush(callback) {
      callback(opening ? notXmltvError() : null)
    },
  })
}

const verifiedFeed = ({ streams, onClose }) => new Promise((resolve, reject) => {
  streams.at(-1).once(VERIFIED, resolve)
  pipeline(streams, (err) => {
    onClose()
    if (err) reject(err)
  })
})

const isXmltvOpening = (bytes) => XMLTV_OPENING.test(openingTextOf(bytes))

const isOpeningComplete = (bytes) => {
  if (bytes.length >= MAX_OPENING_BYTES) return true
  const text = openingTextOf(bytes)
  return text.length >= OPENING_CHARS && !UNFINISHED_NOTE.test(text)
}

const openingTextOf = (bytes) => bytes.toString('utf8').replace(LEADING_NOTES, '').trimStart()

const notXmltvError = () => new Error('the guide address did not return an XMLTV guide')

const PROGRAMME_TAG = '<programme'
const VERIFIED = 'verified'
const XMLTV_OPENING = /^(?:<\?xml\s|<tv[\s/>]|<!DOCTYPE\s+tv\b)/i
const LEADING_NOTES = /^(?:\s|<!--(?:(?!-->)[^])*-->|<\?xml-(?:(?!\?>)[^])*\?>)+/
const UNFINISHED_NOTE = /^<(?:!--|\?xml-)/
const OPENING_CHARS = 64
const MAX_OPENING_BYTES = 64 * 1024
const GZIP_URL = /\.gz(?:$|\?)/i
const MAX_REDIRECTS = 5
const FEED_TIMEOUT_MS = 30_000
const FEED_DEADLINE_MS = 30 * 60_000
const MAX_FEED_BYTES = 1024 * 1024 * 1024
const MAX_PENDING_CHARS = 32 * 1024 * 1024
