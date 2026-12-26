import net from 'node:net'

export const isPrivateAddress = (address) => {
  const plain = withoutZone(address)
  const family = net.isIP(plain)
  return family === 0 || privateAddresses.check(plain, family === 6 ? 'ipv6' : 'ipv4')
}

export const literalAddressOf = (host) => {
  const plain = String(host ?? '').replace(/^\[|\]$/g, '')
  return net.isIP(plain) ? plain : null
}

const withoutZone = (address) => String(address).replace(/%.*$/, '')

const blockListOf = ({ ipv4, ipv6 }) => {
  const list = new net.BlockList()
  for (const [network, prefix] of ipv4) {
    const [a, b, c, d] = network.split('.').map(Number)
    const high = (a * 256 + b).toString(16)
    const low = (c * 256 + d).toString(16)
    list.addSubnet(network, prefix, 'ipv4')
    list.addSubnet(`::ffff:${network}`, 96 + prefix, 'ipv6')
    list.addSubnet(`64:ff9b::${network}`, 96 + prefix, 'ipv6')
    list.addSubnet(`2002:${high}:${low}::`, 16 + prefix, 'ipv6')
  }
  for (const [network, prefix] of ipv6) list.addSubnet(network, prefix, 'ipv6')
  return list
}

const privateAddresses = blockListOf({
  ipv4: [
    ['0.0.0.0', 8],
    ['10.0.0.0', 8],
    ['100.64.0.0', 10],
    ['127.0.0.0', 8],
    ['169.254.0.0', 16],
    ['172.16.0.0', 12],
    ['192.0.0.0', 24],
    ['192.168.0.0', 16],
    ['198.18.0.0', 15],
    ['224.0.0.0', 4],
    ['240.0.0.0', 4],
  ],
  ipv6: [
    ['::', 96],
    ['64:ff9b:1::', 48],
    ['fc00::', 7],
    ['fe80::', 10],
    ['fec0::', 10],
    ['ff00::', 8],
  ],
})
