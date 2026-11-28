import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'

export const SIGN_IN_FILE = 'login'
export const TRUSTED_HEADERS = ['tailscale-user-login', 'remote-user']
export const MIN_PASSWORD_LENGTH = 8
export const MAX_PASSWORD_LENGTH = 256
export const SESSION_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000

export const createSignInStore = async ({ configDir, envSwitch = '' }) => {
  const file = path.join(configDir, SIGN_IN_FILE)
  const turnedOffByEnv = isOffSwitch(envSwitch)
  let state = await readState(file)
  const save = async (next) => {
    await writeState({ file, state: next })
    state = next
  }
  return {
    file,
    turnedOffByEnv,
    isOn: () => Boolean(state?.password) && !turnedOffByEnv,
    hasPassword: () => Boolean(state?.password),
    hasApiKey: () => Boolean(state?.apiKey),
    trustedHeader: () => state?.trustedHeader ?? null,
    checkPassword: (password) => (state?.password ? verifyPassword({ password, stored: state.password }) : false),
    setPassword: async (password) => save({
      ...state,
      password: await hashPassword(password),
      sessionKey: newSecret(),
    }),
    turnOff: async () => {
      await fs.rm(file, { force: true })
      state = null
    },
    signOutEveryDevice: () => save({ ...state, sessionKey: newSecret() }),
    issueApiKey: async () => {
      const key = crypto.randomBytes(32).toString('base64url')
      await save({ ...state, apiKey: digestOf(key) })
      return key
    },
    removeApiKey: () => save({ ...state, apiKey: null }),
    setTrustedHeader: (header) => save({ ...state, trustedHeader: header || null }),
    isApiKey: (key) => Boolean(state?.apiKey && key) && sameText(digestOf(key), state.apiKey),
    newSession: (now) => sessionValueOf({ issuedAt: now, key: state.sessionKey }),
    sessionAgeOf: ({ value, now }) => sessionAgeOf({ value, now, key: state?.sessionKey }),
  }
}

export const isOffSwitch = (text) => OFF_WORDS.includes(String(text ?? '').trim().toLowerCase())

export const passwordProblemOf = (password) => {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  if (password.length > MAX_PASSWORD_LENGTH) return `Use at most ${MAX_PASSWORD_LENGTH} characters.`
  return null
}

export const hashPassword = async (password) => {
  const salt = crypto.randomBytes(16)
  const hash = await scrypt(password, salt, KEY_LENGTH, SCRYPT_OPTIONS)
  return [SCRYPT_TAG, SCRYPT_OPTIONS.N, SCRYPT_OPTIONS.r, SCRYPT_OPTIONS.p, salt.toString('base64url'), hash.toString('base64url')].join('$')
}

export const verifyPassword = async ({ password, stored }) => {
  const [tag, n, r, p, salt, hash] = String(stored).split('$')
  if (tag !== SCRYPT_TAG || typeof password !== 'string') return false
  const expected = Buffer.from(hash, 'base64url')
  const options = { N: Number(n), r: Number(r), p: Number(p), maxmem: SCRYPT_OPTIONS.maxmem }
  const actual = await scrypt(password, Buffer.from(salt, 'base64url'), expected.length, options)
  return crypto.timingSafeEqual(actual, expected)
}

export const sessionValueOf = ({ issuedAt, key }) => `${issuedAt}.${signatureOf({ text: String(issuedAt), key })}`

export const sessionAgeOf = ({ value, now, key }) => {
  if (!key || typeof value !== 'string') return null
  const [issuedText, signature] = value.split('.')
  const issuedAt = Number(issuedText)
  if (!Number.isSafeInteger(issuedAt) || !signature) return null
  if (!sameText(signature, signatureOf({ text: issuedText, key }))) return null
  const age = now - issuedAt
  return age >= -CLOCK_SLACK_MS && age < SESSION_MAX_AGE_MS ? Math.max(age, 0) : null
}

const readState = async (file) => {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'))
  } catch (err) {
    if (err.code === 'ENOENT') return null
    throw new Error(`cannot read ${file} (${err.message})`, { cause: err })
  }
}

const writeState = async ({ file, state }) => {
  await fs.mkdir(path.dirname(file), { recursive: true })
  const scratch = `${file}.${process.pid}.tmp`
  await fs.writeFile(scratch, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 })
  await fs.chmod(scratch, 0o600)
  await fs.rename(scratch, file)
}

const scrypt = promisify(crypto.scrypt)

const newSecret = () => crypto.randomBytes(32).toString('base64url')

const digestOf = (text) => crypto.createHash('sha256').update(String(text)).digest('base64url')

const signatureOf = ({ text, key }) => crypto.createHmac('sha256', key).update(text).digest('base64url')

const sameText = (a, b) => {
  const left = Buffer.from(String(a))
  const right = Buffer.from(String(b))
  return left.length === right.length && crypto.timingSafeEqual(left, right)
}

const SCRYPT_TAG = 'scrypt'
const SCRYPT_OPTIONS = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
const KEY_LENGTH = 64
const CLOCK_SLACK_MS = 60_000
const OFF_WORDS = ['off', '0', 'false', 'no']
