import net from 'node:net'

export const FAILED_SIGN_IN_LIMIT = 100
export const FAILED_SIGN_IN_WINDOW_MS = 60 * 60_000

export const signInClientKeyOf = (ip) => {
  const address = String(ip ?? '').replace(/%.*$/, '').toLowerCase()
  const mappedIpv4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(address)?.[1]
  if (mappedIpv4 && net.isIPv4(mappedIpv4)) return mappedIpv4
  if (!net.isIPv6(address)) return address || 'unknown'
  return `${ipv6Groups(address).slice(0, 4).join(':')}::/64`
}

export const createFailureWindow = ({ limit = FAILED_SIGN_IN_LIMIT, windowMs = FAILED_SIGN_IN_WINDOW_MS, now = Date.now } = {}) => {
  let failures = []
  const prune = () => {
    const since = now() - windowMs
    failures = failures.filter((at) => at > since)
  }
  return {
    isFull: () => {
      prune()
      return failures.length >= limit
    },
    record: () => {
      prune()
      failures.push(now())
    },
  }
}

const ipv6Groups = (address) => {
  const [head, tail = ''] = withIpv4AsGroups(address).split('::')
  const headGroups = head ? head.split(':') : []
  const tailGroups = tail ? tail.split(':') : []
  const zeros = address.includes('::') ? Array(8 - headGroups.length - tailGroups.length).fill('0') : []
  return [...headGroups, ...zeros, ...tailGroups].map((group) => group.replace(/^0+(?=.)/, ''))
}

const withIpv4AsGroups = (address) => address.replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_, a, b, c, d) =>
  `${((Number(a) << 8) | Number(b)).toString(16)}:${((Number(c) << 8) | Number(d)).toString(16)}`)
