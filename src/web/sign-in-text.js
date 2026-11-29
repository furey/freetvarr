export const MIN_PASSWORD_LENGTH = 8
export const CURRENT_PASSWORD_WRONG = 'current-password-wrong'

export const signInStateText = ({ password_set: passwordSet, turned_off_by_env: turnedOffByEnv, signed_in_via: via, signed_in_as: as } = {}, { choosing = false } = {}) => {
  if (!passwordSet && choosing) return 'Type a password, then press Save password.'
  if (!passwordSet) return 'Off. Anyone who can reach Freetvarr can use it.'
  if (turnedOffByEnv) return 'A password is set, but FREETVARR_LOGIN=off turns sign-in off.'
  if (via === 'header' && as) return `On. This browser is signed in by the sign-in proxy as ${as}.`
  if (via === 'key') return 'On. This request used the API key.'
  return 'On. Every browser and app signs in with the password.'
}

export const proxyChoicesOf = (headers = []) => [
  { value: '', label: 'Nobody' },
  ...headers.filter((header) => PROXY_LABELS[header]).map((header) => ({ value: header, label: PROXY_LABELS[header] })),
]

export const proxyIdentityText = (identity) => (identity?.value && identity?.header
  ? `This browser came through a proxy on this computer as ${identity.value} (${headerNameOf(identity.header)}).`
  : '')

const headerNameOf = (header) => header.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('-')

const PROXY_LABELS = {
  'tailscale-user-login': 'Tailscale',
  'remote-user': 'Remote-User',
}

export const passwordFieldsOf = ({ password_set: passwordSet, turned_off_by_env: turnedOffByEnv } = {}) => (passwordSet
  ? { current: !turnedOffByEnv, password: 'New password', confirm: 'Confirm new password' }
  : { current: false, password: 'Password', confirm: 'Confirm password' })

export const PASSWORDS_DIFFER_MESSAGE = 'The two passwords are different. Type them again.'
export const TYPE_CURRENT_PASSWORD_MESSAGE = 'Type the current password.'

export const guardProblemOf = ({ needsPassword, typed }) => (needsPassword && !typed ? TYPE_CURRENT_PASSWORD_MESSAGE : null)

export const guardBodyOf = ({ needsPassword, typed }) => (needsPassword ? { current_password: typed } : {})

export const keepsGuardOpen = (err) => GUARD_RETRY_CODES.includes(err?.code)

const GUARD_RETRY_CODES = [CURRENT_PASSWORD_WRONG, 'rate-limited']

export const proxyActionLabel = (header) => (PROXY_LABELS[header]
  ? `Turn on the ${PROXY_LABELS[header]} sign-in proxy`
  : 'Turn off the sign-in proxy')

export const proxyLabelOf = (header) => PROXY_LABELS[header] ?? ''
