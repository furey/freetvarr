export const decodeNumericEntities = (value) => value
  .replace(/&#(\d+);/g, (entity, code) => characterOf({ entity, code: Number(code) }))
  .replace(/&#x([0-9a-f]+);/gi, (entity, code) => characterOf({ entity, code: parseInt(code, 16) }))

const characterOf = ({ entity, code }) => (isCharacterCode(code) ? String.fromCodePoint(code) : entity)

const isCharacterCode = (code) => code <= MAX_CODE_POINT && !(code >= FIRST_SURROGATE && code <= LAST_SURROGATE)

const MAX_CODE_POINT = 0x10ffff
const FIRST_SURROGATE = 0xd800
const LAST_SURROGATE = 0xdfff
