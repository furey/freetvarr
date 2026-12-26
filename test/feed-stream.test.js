import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { Readable } from 'node:stream'
import { text } from 'node:stream/consumers'
import zlib from 'node:zlib'

import { createShiftedFeedStream } from '../src/guide-feed.js'
import { createProgrammeSplitter, openFeedStream } from '../src/guide-sources/feed-stream.js'
import { downloadFeed } from '../src/guide-sources/mjh-feed.js'
import { isPrivateAddress } from '../src/private-addresses.js'
import { fetchFeedChannels } from '../src/tvheadend-guide.js'

const FEED = '<?xml version="1.0"?>\n<tv><channel id="a"><display-name>A</display-name></channel><programme channel="a" start="20261009223000 +0000" stop="20991009233000 +0000"><title>News</title></programme></tv>'

const withServer = async (handler, run) => {
  const closed = Promise.withResolvers()
  const server = http.createServer((req, res) => {
    res.once('close', closed.resolve)
    handler(req, res)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  try {
    return await run({ port, url: `http://127.0.0.1:${port}/epg.xml`, requestClosed: closed.promise })
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
}

const readFeed = async (url, options) => text(await openFeedStream(url, options))

const endless = (res, chunk) => {
  const pump = () => {
    while (!res.destroyed) if (!res.write(chunk)) return res.once('drain', pump)
  }
  pump()
}

test('openFeedStream: passes a plain feed and a gzipped feed through unchanged', async () => {
  await withServer((req, res) => res.end(FEED), async ({ url }) => assert.equal(await readFeed(url), FEED))
  await withServer((req, res) => res.end(zlib.gzipSync(FEED)), async ({ url }) => assert.equal(await readFeed(`${url}.gz`), FEED))
})

test('openFeedStream: accepts XMLTV after a byte order mark or white space, also in one-byte pieces', async () => {
  for (const feed of [`﻿${FEED}`, `\n\n  ${FEED}`, '<tv></tv>', `﻿ \n<tv date="1">${'x'.repeat(200)}</tv>`, '<!DOCTYPE tv SYSTEM "xmltv.dtd"><tv></tv>', '<tv/>', `<!-- made by ${'a grabber '.repeat(20)}-->\n${FEED}`, '<?xml-stylesheet href="tv.xsl"?><!-- one --><!-- two --><tv></tv>']) {
    await withServer(async (req, res) => {
      for (const byte of Buffer.from(feed).subarray(0, 80)) {
        res.write(Buffer.from([byte]))
        await new Promise(setImmediate)
      }
      res.end(Buffer.from(feed).subarray(80))
    }, async ({ url }) => assert.deepEqual(Buffer.concat(await (await openFeedStream(url)).toArray()), Buffer.from(feed)))
  }
})

test('openFeedStream: refuses a page that is not XMLTV before any of it is read', async () => {
  for (const body of ['<!doctype html><html><body>Sign in</body></html>', '{"error":"no"}', '', '<tvshows></tvshows>', ' '.repeat(9000)]) {
    await withServer((req, res) => res.end(body), async ({ url }) => {
      await assert.rejects(openFeedStream(url), /did not return an XMLTV guide/)
    })
  }
})

test('openFeedStream: stops at the byte limit and closes the download', async () => {
  await withServer((req, res) => {
    res.write('<tv>')
    endless(res, Buffer.alloc(1 << 16, 'x'))
  }, async ({ url, requestClosed }) => {
    await assert.rejects(readFeed(url, { maxBytes: 1 << 20 }), /larger than 1048576 bytes/)
    await requestClosed
  })
})

test('openFeedStream: the byte limit counts unpacked bytes', async () => {
  const bomb = zlib.gzipSync(`<tv>${'x'.repeat(4 << 20)}`)
  assert.ok(bomb.length < 1 << 20)
  await withServer((req, res) => res.end(bomb), async ({ url }) => {
    await assert.rejects(readFeed(`${url}.gz`, { maxBytes: 1 << 20 }), /larger than 1048576 bytes/)
  })
  await withServer((req, res) => {
    res.setHeader('Content-Encoding', 'gzip')
    res.end(bomb)
  }, async ({ url }) => {
    await assert.rejects(readFeed(url, { maxBytes: 1 << 20 }), /larger than 1048576 bytes/)
  })
})

test('openFeedStream: a feed that keeps sending slowly stops at the deadline', async () => {
  await withServer((req, res) => {
    res.write('<tv>')
    const timer = setInterval(() => res.write(' '), 10)
    res.once('close', () => clearInterval(timer))
  }, async ({ url, requestClosed }) => {
    await assert.rejects(readFeed(url, { deadlineMs: 200 }), /did not finish in 0\.2 seconds/)
    await requestClosed
  })
})

test('openFeedStream: a server that never answers stops at the deadline', async () => {
  await withServer(() => {}, async ({ url, requestClosed }) => {
    await assert.rejects(openFeedStream(url, { deadlineMs: 200 }), /did not finish in 0\.2 seconds/)
    await requestClosed
  })
})

test('openFeedStream: a damaged gzip feed and a dropped connection fail with an error', async () => {
  await withServer((req, res) => res.end('not gzip'), async ({ url }) => assert.rejects(readFeed(`${url}.gz`), /incorrect header check/))
  await withServer((req, res) => {
    res.write('<tv>')
    setTimeout(() => res.destroy(), 50)
  }, async ({ url }) => assert.rejects(readFeed(url)))
})

const redirecting = (location) => (req, res) => {
  if (req.url === '/final.xml') return res.end(FEED)
  res.writeHead(302, { Location: location(req.socket.localPort) })
  res.end()
}

const lookupOf = (answers) => {
  const left = [...answers]
  return (host, options, callback) => {
    const address = left.length > 1 ? left.shift() : left[0]
    if (options.all) callback(null, [{ address, family: 4 }])
    else callback(null, address, 4)
  }
}

const PRIVATE = '127.0.0.2'
const treatsServerAsPublic = (address) => address !== '127.0.0.1'

test('openFeedStream: a feed on the own network may redirect within it', async () => {
  const locations = [(port) => `http://127.0.0.1:${port}/final.xml`, (port) => `http://localhost:${port}/final.xml`, () => '/final.xml']
  for (const location of locations) {
    await withServer(redirecting(location), async ({ url, port }) => {
      const lookup = lookupOf(['127.0.0.1'])
      assert.equal(await readFeed(url, { lookup }), FEED)
      assert.equal(await readFeed(`http://localhost:${port}/epg.xml`, { lookup }), FEED)
    })
  }
})

test('openFeedStream: a public feed may redirect to a public address', async () => {
  await withServer(redirecting((port) => `http://localhost:${port}/final.xml`), async ({ url }) => {
    assert.equal(await readFeed(url, { lookup: lookupOf(['127.0.0.1']), isPrivate: treatsServerAsPublic }), FEED)
  })
})

test('openFeedStream: a public feed may not redirect to a private address, by number or by name', async () => {
  const refused = /redirects to a private address/
  await withServer(redirecting(() => `http://${PRIVATE}/final.xml`), async ({ url }) => {
    await assert.rejects(openFeedStream(url, { isPrivate: treatsServerAsPublic }), refused)
  })
  await withServer(redirecting(() => 'http://[::1]/final.xml'), async ({ url }) => {
    await assert.rejects(openFeedStream(url, { isPrivate: treatsServerAsPublic }), refused)
  })
  await withServer(redirecting((port) => `http://localhost:${port}/final.xml`), async ({ url }) => {
    await assert.rejects(openFeedStream(url, { lookup: lookupOf([PRIVATE]), isPrivate: treatsServerAsPublic }), refused)
  })
})

test('openFeedStream: a public name that answers with a private address after a redirect is refused', async () => {
  await withServer(redirecting(() => '/final.xml'), async ({ port }) => {
    await assert.rejects(
      openFeedStream(`http://localhost:${port}/epg.xml`, { lookup: lookupOf(['127.0.0.1', PRIVATE]), isPrivate: treatsServerAsPublic }),
      /redirects to a private address/,
    )
  })
})

test('isPrivateAddress: knows private, loopback and link-local addresses in every written form', () => {
  const privateOnes = [
    '0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.169.254', '172.16.0.1', '172.31.255.255', '192.168.1.10',
    '255.255.255.255', '::', '::1', '::7f00:1', 'fc00::1', 'fd12::1', 'fe80::1', 'fe80::1%en0', 'ff02::1',
    '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:192.168.1.10', '64:ff9b::10.0.0.1', '2002:7f00:1::', '2002:c0a8:10a::1', 'nonsense',
  ]
  const publicOnes = [
    '1.1.1.1', '100.63.0.1', '100.128.0.1', '172.15.0.1', '172.32.0.1', '192.167.1.1', '192.169.1.1', '2606:4700::1111',
    '::ffff:1.1.1.1', '64:ff9b::1.1.1.1', '2002:101:101::1',
  ]
  assert.deepEqual(privateOnes.filter((address) => !isPrivateAddress(address)), [])
  assert.deepEqual(publicOnes.filter(isPrivateAddress), [])
})

test('downloadFeed: returns the feed text and stops at its byte limit', async () => {
  await withServer((req, res) => res.end(FEED), async ({ url }) => {
    assert.equal(await downloadFeed(url), FEED)
    await assert.rejects(downloadFeed(url, { maxBytes: 100 }), /larger than 100 bytes/)
  })
})

test('fetchFeedChannels: reads the channels of an endless feed and closes the download', async () => {
  await withServer((req, res) => {
    res.write(FEED)
    endless(res, Buffer.alloc(1 << 16, ' '))
  }, async ({ url, requestClosed }) => {
    assert.deepEqual((await fetchFeedChannels(url)).map((channel) => channel.id), ['a'])
    await requestClosed
  })
})

test('createProgrammeSplitter: finds a tag cut at any place and loses no text', () => {
  const xml = `head${'<programme a/>'.repeat(3)}tail<progr`
  for (let size = 1; size <= xml.length; size++) {
    const splitter = createProgrammeSplitter()
    const pieces = xml.match(new RegExp(`[^]{1,${size}}`, 'g')).map((piece) => splitter.take(piece)).filter(Boolean)
    assert.equal([...pieces, splitter.rest()].join(''), xml)
    assert.equal(splitter.rest(), '<programme a/>tail<progr')
    assert.ok(pieces.slice(1).every((piece) => piece.startsWith('<programme')))
  }
})

test('createProgrammeSplitter: stops when too much text comes with no new programme', () => {
  const splitter = createProgrammeSplitter({ maxPending: 100 })
  splitter.take('x'.repeat(90))
  assert.throws(() => splitter.take('x'.repeat(20)), /more than 100 characters with no new programme/)
})

test('createShiftedFeedStream: the time for a feed with no programmes grows with its size, not its square', async () => {
  const chunk = Buffer.alloc(1024, 'x')
  const chunks = 24_000
  const startedAt = process.cpuUsage()
  const passed = await text(Readable.from(Array.from({ length: chunks }, () => chunk))
    .pipe(createShiftedFeedStream({ planShifts: async () => [] })))
  const { user, system } = process.cpuUsage(startedAt)
  assert.equal(passed.length, chunks * 1024)
  assert.ok((user + system) / 1000 < 5000, `took ${(user + system) / 1000} ms of processor time`)
})
