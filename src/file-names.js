import crypto from 'node:crypto'

export const MAX_NAME_BYTES = 200

export const createValidFilename = (name) =>
  capName({ name: uncappedFilename(String(name).replace(CONTROL_CHARACTERS, '')), maxBytes: MAX_NAME_BYTES }).trim()

export const uncappedFilename = (name) =>
  String(name)
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

export const capName = ({ name, maxBytes }) => {
  if (Buffer.byteLength(name) <= maxBytes) return name
  const mark = ` [${crypto.createHash('sha256').update(name).digest('hex').slice(0, MARK_DIGITS)}]`
  return `${startOf({ text: name, maxBytes: maxBytes - mark.length })}${mark}`
}

export const joinName = ({ title, when, detail = '', capped = true }) => {
  const name = `${title}${when}${detail}`
  if (!capped || Buffer.byteLength(name) <= MAX_NAME_BYTES) return name
  const start = `${capName({ name: title, maxBytes: MAX_TITLE_BYTES })}${when}`
  return `${start}${capName({ name: detail, maxBytes: MAX_NAME_BYTES - Buffer.byteLength(start) })}`
}

const startOf = ({ text, maxBytes }) => {
  let start = ''
  let bytes = 0
  for (const { segment } of characters.segment(text)) {
    bytes += Buffer.byteLength(segment)
    if (bytes > maxBytes) break
    start += segment
  }
  return start.trimEnd()
}

const characters = new Intl.Segmenter()
const CONTROL_CHARACTERS = /[^\P{Cc}\s]/gu
const MAX_TITLE_BYTES = 110
const MARK_DIGITS = 8
