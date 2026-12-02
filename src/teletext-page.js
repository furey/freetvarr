export const teletextPageOf = (subtitlePid) => {
  const page = Number(subtitlePid) - TEXTSUB_PID_OFFSET
  return Number.isInteger(page) && page >= 100 && page <= 899 ? page : DEFAULT_CAPTION_PAGE
}

export const subtitlePageOfExtradata = (extradata) => {
  const bytes = bytesOfHexDump(extradata)
  for (let at = 0; at + 1 < bytes.length; at += 2) {
    const type = bytes[at] >> 3
    const page = pageNumberOf({ magazine: bytes[at] & 7, units: bytes[at + 1] })
    if (SUBTITLE_PAGE_TYPES.includes(type) && page) return page
  }
  return null
}

const pageNumberOf = ({ magazine, units }) => {
  const tens = units >> 4
  const ones = units & 15
  if (tens > 9 || ones > 9) return null
  return (magazine || 8) * 100 + tens * 10 + ones
}

const bytesOfHexDump = (extradata) => String(extradata || '')
  .split('\n')
  .map((line) => line.match(/^[0-9a-f]{8}:\s((?:[0-9a-f]{2,4}\s?)+)/i)?.[1] ?? '')
  .join('')
  .replace(/\s/g, '')
  .match(/.{2}/g)
  ?.map((pair) => Number.parseInt(pair, 16)) ?? []

const SUBTITLE_PAGE_TYPES = [2, 5]
const TEXTSUB_PID_OFFSET = 0x2000
const DEFAULT_CAPTION_PAGE = 801
