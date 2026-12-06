import crypto from 'crypto'
import fs from 'fs/promises'
import path from 'path'
import sharp from 'sharp'

import knexConfig from '../knexfile.js'
import { isBackgroundWork } from './background-work.js'
import { isRenderableSvg, mentionsSvg, rasterTypeOf } from './raster-type.js'

export const PROGRAMME_IMAGE_WIDTHS = [192, 384, 768]
export const HERO_IMAGE_WIDTHS = [...PROGRAMME_IMAGE_WIDTHS, 1280, 1920]
export const DEFAULT_PROGRAMME_WIDTH = 768
export const CHANNEL_LOGO_WIDTHS = [96, 192]

export const getThumbnailRoot = () =>
  path.join(path.dirname(knexConfig.connection.filename), 'image-cache')

export const thumbnailWidthFrom = ({ requested, allowed, fallback = allowed.at(-1) }) => {
  if (requested === undefined) return fallback
  return allowed.find((width) => String(width) === requested) ?? null
}

export const heroWidthFrom = (requested) =>
  thumbnailWidthFrom({ requested, allowed: HERO_IMAGE_WIDTHS, fallback: DEFAULT_PROGRAMME_WIDTH })

export const imageCacheBytesFrom = (megabytes) => {
  const parsed = Number(megabytes)
  const valid = megabytes != null && megabytes !== '' && Number.isFinite(parsed) && parsed >= 0
  return valid ? Math.round(parsed * BYTES_PER_MB) : DEFAULT_IMAGE_CACHE_BYTES
}

export const resizeToWebp = async ({ body, width }) => ({
  body: await sharp(body)
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer(),
  contentType: WEBP,
})

export const rasterizeSvg = async ({ body, width }) => {
  const intrinsicWidth = await svgWidthAt72Dpi(body)
  const density = Math.min(SVG_MAX_DENSITY, Math.max(SVG_MIN_DENSITY, (SVG_BASE_DENSITY * width) / (intrinsicWidth || width)))
  return {
    body: await sharp(body, { density }).resize({ width }).webp({ quality: WEBP_QUALITY }).toBuffer(),
    contentType: WEBP,
  }
}

export const createRenderQueue = ({ maxWaiting = SVG_QUEUE_MAX_WAITING } = {}) => {
  const waiting = []
  let busy = false
  const next = () => {
    const task = waiting.shift()
    if (!task) {
      busy = false
      return
    }
    busy = true
    task.work().then(task.resolve, task.reject).finally(next)
  }
  const run = (work) => {
    if (busy && waiting.length >= maxWaiting) return Promise.reject(busyError())
    const pending = new Promise((resolve, reject) => waiting.push({ work, resolve, reject }))
    if (!busy) next()
    return pending
  }
  return { run }
}

export const isLandscapeSize = ({ width, height } = {}) => Boolean(width && height && width / height >= MIN_LANDSCAPE_RATIO)

export const landscapeOf = async (image) => {
  if (!rasterTypeOf(image.body)) return image
  const { width, height } = await sharp(image.body).metadata()
  if (!width || !height || width / height >= MIN_LANDSCAPE_RATIO) return image
  const canvasHeight = Math.min(height, LANDSCAPE_MAX_HEIGHT)
  const canvasWidth = Math.round(canvasHeight * 16 / 9)
  const backdrop = await sharp(image.body)
    .resize({ width: canvasWidth, height: canvasHeight, fit: 'cover' })
    .blur(LANDSCAPE_BLUR_SIGMA)
    .modulate({ brightness: LANDSCAPE_BACKDROP_BRIGHTNESS })
    .toBuffer()
  const poster = await sharp(image.body).resize({ height: canvasHeight }).toBuffer()
  const body = await sharp(backdrop)
    .composite([{ input: poster, gravity: 'center' }])
    .jpeg({ quality: LANDSCAPE_JPEG_QUALITY })
    .toBuffer()
  return { body, contentType: 'image/jpeg' }
}

export const createThumbnailStore = ({
  dir,
  maxBytes = DEFAULT_IMAGE_CACHE_BYTES,
  resize = resizeToWebp,
  rasterize = rasterizeSvg,
  svgQueue = sharedSvgQueue,
  now = Date.now,
}) => {
  const files = new Map()
  const warmNames = new Set()
  const inflight = new Map()
  const failedUntil = new Map()
  let totalBytes = 0
  let loading = null
  let usable = true

  const fileOf = (name) => path.join(dir, name)

  const track = (name, bytes) => {
    if (files.has(name)) totalBytes -= files.get(name)
    files.delete(name)
    files.set(name, bytes)
    totalBytes += bytes
  }

  const forget = (name) => {
    if (!files.has(name)) return
    totalBytes -= files.get(name)
    files.delete(name)
    setWarm(name, false)
  }

  const setWarm = (name, warm) => {
    if (warmNames.has(name) === warm) return
    if (warm) warmNames.add(name)
    else warmNames.delete(name)
    const marker = fileOf(`${name}${WARM_SUFFIX}`)
    const change = warm ? fs.writeFile(marker, '') : fs.rm(marker, { force: true })
    change.catch(() => {})
  }

  const touch = (name) => {
    const bytes = files.get(name)
    files.delete(name)
    files.set(name, bytes)
    const now = new Date()
    fs.utimes(fileOf(name), now, now).catch(() => {})
  }

  const prune = async () => {
    const removals = []
    while (totalBytes > maxBytes && files.size) {
      const oldest = files.keys().next().value
      forget(oldest)
      removals.push(fs.rm(fileOf(oldest), { force: true }).catch(() => {}))
    }
    await Promise.all(removals)
  }

  const loadIndex = async () => {
    await fs.mkdir(dir, { recursive: true })
    const names = await fs.readdir(dir)
    await Promise.all(names.filter(isPartialWrite).map((name) => fs.rm(fileOf(name), { force: true })))
    const entries = await Promise.all(names.filter(isThumbnailName).map(statEntry))
    entries
      .filter(Boolean)
      .sort((a, b) => a.mtimeMs - b.mtimeMs)
      .forEach(({ name, size }) => track(name, size))
    await Promise.all(names.filter(isWarmMarker).map(async (marker) => {
      const name = marker.slice(0, -WARM_SUFFIX.length)
      if (files.has(name)) warmNames.add(name)
      else await fs.rm(fileOf(marker), { force: true })
    }))
    await prune()
  }

  const statEntry = async (name) => {
    const stat = await fs.stat(fileOf(name)).catch(() => null)
    return stat ? { name, size: stat.size, mtimeMs: stat.mtimeMs } : null
  }

  const prepare = () => {
    loading ??= loadIndex().catch(() => { usable = false })
    return loading
  }

  const readCached = async (name) => {
    if (!files.has(name)) return null
    const body = await fs.readFile(fileOf(name)).catch(() => null)
    if (!body) {
      forget(name)
      return null
    }
    touch(name)
    if (!isBackgroundWork()) setWarm(name, false)
    return { body, contentType: WEBP }
  }

  const save = async (name, body) => {
    const partial = `${fileOf(name)}.${crypto.randomUUID()}${PARTIAL_SUFFIX}`
    await fs.writeFile(partial, body)
    await fs.rename(partial, fileOf(name)).catch(async (err) => {
      await fs.rm(partial, { force: true })
      throw err
    })
    track(name, body.length)
    setWarm(name, isBackgroundWork())
    await prune()
  }

  const shrink = async (original, width) => {
    const { body } = original
    if (rasterTypeOf(body)) return resize({ body, width }).catch(() => null)
    if (isRenderableSvg(body)) return svgQueue.run(() => rasterize({ body, width })).catch(rethrowBusy)
    if (mentionsSvg(body)) return null
    return resize({ body, width }).catch(() => null)
  }

  const recentlyFailed = (name) => {
    const until = failedUntil.get(name)
    if (until === undefined) return false
    if (until > now()) return true
    failedUntil.delete(name)
    return false
  }

  const noteFailure = (name) => {
    failedUntil.delete(name)
    failedUntil.set(name, now() + FAILED_RESIZE_TTL_MS)
    if (failedUntil.size > FAILED_RESIZE_MAX_ENTRIES) failedUntil.delete(failedUntil.keys().next().value)
  }

  const createThumbnail = async ({ name, width, loadOriginal }) => {
    const original = await loadOriginal()
    if (!original) return null
    const thumbnail = await shrink(original, width).catch(() => BUSY)
    if (thumbnail === BUSY) return null
    if (!thumbnail) {
      noteFailure(name)
      return null
    }
    if (usable && thumbnail.contentType === WEBP) await save(name, thumbnail.body).catch(() => {})
    return thumbnail
  }

  const thumbnailFor = async ({ key, width, loadOriginal }) => {
    await prepare()
    const name = thumbnailNameFor({ key, width })
    const cached = usable ? await readCached(name) : null
    if (cached) return cached
    if (recentlyFailed(name)) return null
    if (inflight.has(name)) return inflight.get(name)
    const pending = createThumbnail({ name, width, loadOriginal }).finally(() => inflight.delete(name))
    inflight.set(name, pending)
    return pending
  }

  const has = ({ key, width }) => usable && files.has(thumbnailNameFor({ key, width }))

  const warmShare = () => {
    let bytes = 0
    for (const name of warmNames) bytes += files.get(name) ?? 0
    return maxBytes > 0 ? bytes / maxBytes : 1
  }

  const stats = () => ({ files: files.size, bytes: totalBytes })

  const removeKey = async ({ key, widths }) => {
    await prepare()
    for (const width of widths) {
      const name = thumbnailNameFor({ key, width })
      forget(name)
      failedUntil.delete(name)
      await fs.rm(fileOf(name), { force: true }).catch(() => {})
    }
  }

  return { prepare, thumbnailFor, has, removeKey, warmShare, stats }
}

const busyError = () => Object.assign(new Error('SVG render queue is full'), { code: 'busy' })

const rethrowBusy = (err) => {
  if (err?.code === 'busy') throw err
  return null
}

const BUSY = Symbol('busy')

const svgWidthAt72Dpi = async (body) => {
  const atBase = await sharp(body).metadata().catch(() => null)
  if (atBase?.width) return atBase.width
  const atMinimum = await sharp(body, { density: SVG_MIN_DENSITY }).metadata()
  return (atMinimum.width * SVG_BASE_DENSITY) / SVG_MIN_DENSITY
}

const thumbnailNameFor = ({ key, width }) =>
  `${crypto.createHash('sha256').update(`${key}|${width}`).digest('hex')}.webp`

const isThumbnailName = (name) => THUMBNAIL_NAME.test(name)

const isPartialWrite = (name) => name.endsWith(PARTIAL_SUFFIX)

const isWarmMarker = (name) => WARM_MARKER.test(name)

const WEBP = 'image/webp'
const MIN_LANDSCAPE_RATIO = 1.3
const LANDSCAPE_MAX_HEIGHT = 1080
const LANDSCAPE_BLUR_SIGMA = 24
const LANDSCAPE_BACKDROP_BRIGHTNESS = 0.55
const LANDSCAPE_JPEG_QUALITY = 85
const WEBP_QUALITY = 72
const SVG_BASE_DENSITY = 72
const SVG_MIN_DENSITY = 1
const SVG_MAX_DENSITY = 2400
const SVG_QUEUE_MAX_WAITING = 20
const FAILED_RESIZE_TTL_MS = 10 * 60 * 1000
const FAILED_RESIZE_MAX_ENTRIES = 500
const BYTES_PER_MB = 1024 * 1024
const DEFAULT_IMAGE_CACHE_BYTES = 100 * BYTES_PER_MB
const PARTIAL_SUFFIX = '.partial'
const THUMBNAIL_NAME = /^[0-9a-f]{64}\.webp$/
const WARM_SUFFIX = '.warm'
const WARM_MARKER = /^[0-9a-f]{64}\.webp\.warm$/

const sharedSvgQueue = createRenderQueue()
