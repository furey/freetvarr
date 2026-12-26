import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import fs from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

import {
  runDoctor,
  classifyDiskFree,
  classifyGuideDepth,
  plexLocationMatches,
  isBridgeOnly,
  guideCoverage,
  liveStreamsCheck,
  hostNamesCheck,
  guidePicturesCheck,
  guideSourcesCheck,
  snapshotCheck,
  seriesTitlesCheck,
} from '../src/doctor.js'
import { healthSummaryOf } from '../src/health-summary.js'

const HOUR_MS = 60 * 60 * 1000
const GB = 1e9
const HANG = Symbol('hang')

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/tvh/${name}.json`, import.meta.url), 'utf8'))

const eventsEndingIn = ({ now, hours }) => {
  const body = fixture('epg-events-last')
  body.entries[0].stop = Math.floor((now + hours * HOUR_MS) / 1000)
  return body
}

const healthyRoutes = ({ now }) => ({
  '/api/serverinfo': () => fixture('serverinfo'),
  '/api/channel/grid': () => fixture('channel-grid'),
  '/api/status/inputs': () => fixture('status-inputs'),
  '/api/dvr/entry/grid_upcoming': () => fixture('dvr-upcoming'),
  '/api/epg/events/grid': () => eventsEndingIn({ now, hours: 7 * 24 }),
  '/api/config/load': () => fixture('config-load'),
  '/api/dvr/config/grid': () => fixture('dvr-config-grid'),
  '/api/hardware/tree': (url) => fixture(url.searchParams.get('uuid') === 'root' ? 'hardware-tree-root' : 'hardware-tree-device'),
  '/api/access/entry/grid': () => fixture('access-entry-grid'),
  '/api/epggrab/module/list': () => ({ entries: [] }),
  '/api/idnode/load': () => ({ entries: [] }),
  '/api/mpegts/mux/grid': () => ({ entries: [] }),
  '/api/mpegts/network/grid': () => ({ entries: [] }),
})

const ALLOWED_PATHS = new Set(Object.keys(healthyRoutes({ now: 0 })))

const refuse = (status) => () => ({ status })

const withTvh = async (routes, run) => {
  const requests = []
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://tvh')
    requests.push({ method: req.method, path: url.pathname })
    const route = routes[url.pathname]
    const reply = route ? route(url) : { status: 404 }
    if (reply === HANG) return
    if (reply?.status) {
      res.writeHead(reply.status, { 'Content-Type': 'text/html' })
      return res.end(`<html>${reply.status}</html>`)
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(reply))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    await run(`http://127.0.0.1:${server.address().port}`)
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
  assert.ok(requests.length > 0)
  for (const r of requests) {
    assert.equal(r.method, 'GET', `${r.method} ${r.path} is not a read`)
    assert.ok(ALLOWED_PATHS.has(r.path), `${r.path} is not on the allowlist`)
  }
  return requests
}

const tempFolders = async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-doctor-'))
  const recordings = path.join(root, 'recordings')
  const media = path.join(root, 'media')
  await fs.mkdir(recordings)
  await fs.mkdir(media)
  return { recordings, media }
}

const doctorDeps = async ({ url, timeZone = '', ...overrides } = {}) => {
  const { recordings, media } = await tempFolders()
  return {
    connection: async () => ({ url, username: '', password: '' }),
    settings: async () => ({
      mediaRoot: media,
      recordingsRoot: recordings,
      tvhRecordingsPath: '/recordings',
      plexUrl: '',
      plexToken: '',
      plexSectionId: '',
      syncCron: '',
      adRemovalEnabled: false,
      timeZone,
    }),
    guide: async () => null,
    latestSync: async () => null,
    schedulerExpression: () => '*/30 * * * *',
    liveEncoder: async () => ({ kind: 'vaapi', reason: 'VAAPI test encode passed on /dev/dri/renderD128' }),
    liveStreams: async () => ({ max_live_streams: 2, benchmark: { encoder: 'vaapi', speed: 6.2, estimated: 4 } }),
    which: async (tool) => `/usr/bin/${tool}`,
    statfs: async () => ({ bavail: (500 * GB) / 4096, bsize: 4096, blocks: (1000 * GB) / 4096 }),
    envTimeZone: () => 'Australia/Sydney',
    systemTimeZone: () => 'UTC',
    interfaces: () => ({ eth0: [{ family: 'IPv4', address: '192.0.2.5', internal: false }] }),
    dockerVm: () => null,
    uid: () => 1000,
    libraryRootProblem: async () => null,
    anchorFailures: async () => [],
    titleWarnings: async () => [],
    titleNotices: async () => [],
    receptionRows: async () => [],
    hostNames: async () => ({ anyHost: false, added: 0, seen: [] }),
    latestSnapshot: async () => null,
    recordingSamples: async () => [],
    spacePolicies: async () => ({ removed: new Set(), cut: new Set() }),
    remuxEnabled: async () => false,
    freetvbox: async () => ({ state: 'absent', box: false }),
    ...overrides,
  }
}

const runAgainst = async ({ routes, now = Date.now(), timeoutMs, ...overrides }) => {
  let report
  await withTvh(routes, async (url) => {
    report = await runDoctor({ now, timeoutMs, deps: await doctorDeps({ url, ...overrides }) })
  })
  return report
}

const byId = (report) => Object.fromEntries(report.checks.map((c) => [c.id, c]))

test('runDoctor: warns when TVHeadend did not save the whole-title change for a series recording', async () => {
  const now = Date.now()
  const anchorFailures = async () => [{ uuid: 'r1', name: 'Chefs Ahoy' }]
  const check = byId(await runAgainst({ routes: healthyRoutes({ now }), now, anchorFailures }))['tvh.rules']
  assert.equal(check.status, 'warn')
  assert.match(check.detail, /Chefs Ahoy/)
  assert.match(check.detail, /longer titles/)
  assert.match(check.fix, /next sync/)
})

const TVH_DEPENDENT = ['tvh.rights', 'tvh.open', 'tvh.tuners', 'tvh.channels', 'guide.depth', 'guide.logos', 'guide.pictures', 'paths.match']

test('runDoctor: a healthy setup passes every check it can run, reading TVHeadend with GETs only', async () => {
  const now = Date.now()
  const report = await runAgainst({ routes: healthyRoutes({ now }), now })
  const checks = byId(report)
  assert.deepEqual(report.summary, { pass: 21, warn: 0, fail: 0, skip: 5 })
  assert.match(checks['tvh.reach'].detail, /^TVHeadend 4\.3 at http:\/\/127\.0\.0\.1:\d+\.$/)
  assert.match(checks['tvh.tuners'].detail, /\b2 tuners\b.*192\.0\.2\.10/)
  assert.match(checks['tvh.channels'].detail, /\b3 channels\b/)
  assert.deepEqual(['plex.reach', 'plex.oneoffs', 'ads.comskip', 'live.encoder'].map((id) => checks[id].status), ['skip', 'skip', 'skip', 'pass'])
  for (const c of report.checks) {
    assert.deepEqual(Object.keys(c).filter((k) => k !== 'action').sort(), ['detail', 'doc', 'fix', 'group', 'id', 'status', 'title'])
  }
  assert.match(report.ranAt, /^\d{4}-\d{2}-\d{2}T/)
  assert.equal(typeof report.durationMs, 'number')
})

test('runDoctor: a 401 on serverinfo fails the login and skips every TVHeadend check', async () => {
  const now = Date.now()
  const report = await runAgainst({ routes: { ...healthyRoutes({ now }), '/api/serverinfo': refuse(401) }, now })
  const checks = byId(report)
  assert.equal(checks['tvh.reach'].status, 'pass')
  assert.equal(checks['tvh.auth'].status, 'fail')
  assert.match(checks['tvh.auth'].detail, /HTTP 401/)
  assert.match(checks['tvh.auth'].fix, /No username was sent/)
  for (const id of TVH_DEPENDENT) {
    assert.equal(checks[id].status, 'skip', id)
    assert.match(checks[id].detail, /TVHeadend connection/i)
  }
})

test('runDoctor: a 403 on serverinfo names the three usual causes', async () => {
  const now = Date.now()
  const report = await runAgainst({ routes: { ...healthyRoutes({ now }), '/api/serverinfo': refuse(403) }, now })
  const auth = byId(report)['tvh.auth']
  assert.equal(auth.status, 'fail')
  assert.match(auth.detail, /HTTP 403/)
  assert.match(auth.fix, /password/i)
  assert.match(auth.fix, /allowed range/)
  assert.match(auth.fix, /\bright\b/)
})

test('runDoctor: a 403 on status/inputs alone fails the rights check naming Admin', async () => {
  const now = Date.now()
  const report = await runAgainst({ routes: { ...healthyRoutes({ now }), '/api/status/inputs': refuse(403) }, now })
  const checks = byId(report)
  assert.equal(checks['tvh.auth'].status, 'pass')
  assert.equal(checks['tvh.rights'].status, 'fail')
  assert.match(checks['tvh.rights'].fix, /tick Admin/)
  assert.doesNotMatch(checks['tvh.rights'].fix, /Video recorder/)
  assert.equal(checks['tvh.rights'].detail, 'TVHeadend refused the Admin right.')
  assert.equal(checks['tvh.tuners'].status, 'skip')
  assert.equal(checks['tvh.tuners'].detail, 'TVHeadend refused this request. Fix the user rights first.')
})

test('runDoctor: the open default access entry warns that anyone can change TVHeadend', async () => {
  const now = Date.now()
  const open = {
    entries: [
      ...fixture('access-entry-grid').entries,
      { uuid: 'd1', enabled: true, username: '*', prefix: '0.0.0.0/0,::/0', admin: true, comment: 'Default access entry' },
    ],
  }
  const report = await runAgainst({ routes: { ...healthyRoutes({ now }), '/api/access/entry/grid': () => open }, now })
  const check = byId(report)['tvh.open']
  assert.equal(check.status, 'warn')
  assert.match(check.detail, /0\.0\.0\.0\/0,::\/0/)
  assert.match(check.detail, /anyone.*change TVHeadend/)
  assert.match(check.fix, /press Secure and connect/)
  assert.equal(check.doc, 'guide/tvheadend-by-hand#_2-secure-tvheadend')
})

test('runDoctor: an anonymous entry without admin rights passes the open-access check', async () => {
  const now = Date.now()
  const viewer = { entries: [{ uuid: 'v1', enabled: true, username: '*', prefix: '192.0.2.0/24', admin: false }] }
  const report = await runAgainst({ routes: { ...healthyRoutes({ now }), '/api/access/entry/grid': () => viewer }, now })
  assert.equal(byId(report)['tvh.open'].status, 'pass')
})

test('runDoctor: an empty hardware tree and no inputs fails the tuner check', async () => {
  const now = Date.now()
  const report = await runAgainst({
    routes: {
      ...healthyRoutes({ now }),
      '/api/hardware/tree': () => [],
      '/api/status/inputs': () => ({ entries: [], totalCount: 0 }),
    },
    now,
  })
  const tuners = byId(report)['tvh.tuners']
  assert.equal(tuners.status, 'fail')
  assert.doesNotMatch(tuners.fix, /network_mode/)
  assert.match(tuners.fix, /Settings → SYSTEM → Setup → Channels/)
  assert.equal(tuners.action.href, '#/settings/system/setup/channels')
  assert.equal(tuners.doc, 'guide/troubleshooting#missing-tuner')
})

test('runDoctor: IPTV inputs do not count or show as tuners', async () => {
  const now = Date.now()
  const iptvInputs = fixture('iptv-streaming')['status-inputs'].entries
  const withIptv = { ...healthyRoutes({ now }), '/api/status/inputs': () => ({ entries: [...fixture('status-inputs').entries, ...iptvInputs] }) }
  const tuners = byId(await runAgainst({ routes: withIptv, now }))['tvh.tuners']
  assert.equal(tuners.status, 'pass')
  assert.doesNotMatch(tuners.detail, /IPTV/)
  const iptvOnly = byId(await runAgainst({
    routes: { ...withIptv, '/api/hardware/tree': () => [], '/api/status/inputs': () => ({ entries: iptvInputs }) },
    now,
  }))['tvh.tuners']
  assert.equal(iptvOnly.status, 'warn')
  assert.match(iptvOnly.detail, /custom \(IPTV\) channels/)
  assert.match(iptvOnly.detail, /recording still work/)
})

const boxRoutes = ({ now, inputs = 'idle' }) => {
  const box = fixture('freetvbox')
  return {
    ...healthyRoutes({ now }),
    '/api/hardware/tree': () => [],
    '/api/status/inputs': () => box[`status-inputs-${inputs}`],
    '/api/mpegts/mux/grid': () => box['mux-grid'],
    '/api/mpegts/network/grid': () => box['network-grid'],
  }
}

test('runDoctor: an idle Freetvbox passes with its 4 tuners', async () => {
  const now = Date.now()
  const idle = byId(await runAgainst({ routes: boxRoutes({ now }), now }))['tvh.tuners']
  assert.deepEqual([idle.status, idle.detail], ['pass', 'Freetvbox box: 4 tuners.'])
  const busy = byId(await runAgainst({ routes: boxRoutes({ now, inputs: 'four-streams' }), now }))['tvh.tuners']
  assert.deepEqual([busy.status, busy.detail], ['pass', 'Freetvbox box: 4 tuners.'])
})

test('runDoctor: an idle Freetvbox still passes when the network grid fails', async () => {
  const now = Date.now()
  const routes = { ...boxRoutes({ now }), '/api/mpegts/network/grid': refuse(500) }
  const tuners = byId(await runAgainst({ routes, now }))['tvh.tuners']
  assert.deepEqual([tuners.status, tuners.detail], ['pass', 'Freetvbox box: 4 tuners.'])
})

test('runDoctor: a Freetvbox beside an offline aerial tuner keeps the aerial warning', async () => {
  const now = Date.now()
  const routes = { ...boxRoutes({ now }), '/api/hardware/tree': healthyRoutes({ now })['/api/hardware/tree'] }
  const tuners = byId(await runAgainst({ routes, now }))['tvh.tuners']
  assert.equal(tuners.status, 'warn')
  assert.equal(tuners.detail, 'Freetvbox box: 4 tuners. TVHeadend sees 2 aerial tuners, but none is turned on.')
  assert.match(tuners.fix, /DVB Inputs/)
})

test('runDoctor: a Freetvbox beside aerial tuners names both', async () => {
  const now = Date.now()
  const routes = {
    ...boxRoutes({ now }),
    '/api/hardware/tree': healthyRoutes({ now })['/api/hardware/tree'],
    '/api/status/inputs': () => fixture('status-inputs'),
  }
  const tuners = byId(await runAgainst({ routes, now }))['tvh.tuners']
  assert.equal(tuners.status, 'pass')
  assert.match(tuners.detail, /^Freetvbox box: 4 tuners\. 2 aerial tuners: HDHomeRun/)
})

const NO_TUNER_ROUTES = {
  '/api/hardware/tree': () => [],
  '/api/status/inputs': () => ({ entries: [], totalCount: 0 }),
}

test('runDoctor: no tuner on bridge networking asks for network_mode: host', async () => {
  const now = Date.now()
  const report = await runAgainst({
    routes: { ...healthyRoutes({ now }), ...NO_TUNER_ROUTES },
    interfaces: () => ({ eth0: [{ family: 'IPv4', address: '172.18.0.3', internal: false }] }),
    now,
  })
  assert.match(byId(report)['tvh.tuners'].fix, /^Set network_mode: host/)
})

test('runDoctor: no tuner in a Docker VM says a Mac or Windows PC cannot find a network tuner', async () => {
  const now = Date.now()
  const report = await runAgainst({
    routes: { ...healthyRoutes({ now }), ...NO_TUNER_ROUTES },
    dockerVm: () => 'OrbStack',
    now,
  })
  const checks = byId(report)
  assert.match(checks['tvh.tuners'].fix, /OrbStack/)
  assert.match(checks['tvh.tuners'].fix, /cannot find a network tuner/)
  assert.doesNotMatch(checks['tvh.tuners'].fix, /network_mode/)
  assert.match(checks['host.env'].detail, /virtual machine.*OrbStack/)
})

test('runDoctor: a tuner on a link-local address warns', async () => {
  const now = Date.now()
  const inputs = fixture('status-inputs')
  inputs.entries[0].input = 'HDHomeRun DVB-T Tuner #0 (169.254.12.34)'
  const report = await runAgainst({ routes: { ...healthyRoutes({ now }), '/api/status/inputs': () => inputs }, now })
  const tuners = byId(report)['tvh.tuners']
  assert.equal(tuners.status, 'warn')
  assert.match(tuners.fix, /link-local/)
  assert.equal(tuners.doc, 'guide/hardware-requirements#direct-to-a-spare-nas-port')
})

test('runDoctor: preferred picons with no picon path warns on logos', async () => {
  const now = Date.now()
  const config = fixture('config-load')
  config.entries[0].params.find((p) => p.id === 'piconpath').value = ''
  const grid = fixture('channel-grid')
  for (const c of grid.entries) c.icon_public_url = ''
  const report = await runAgainst({
    routes: { ...healthyRoutes({ now }), '/api/config/load': () => config, '/api/channel/grid': () => grid },
    now,
  })
  const logos = byId(report)['guide.logos']
  assert.equal(logos.status, 'warn')
  assert.match(logos.detail, /\b0 of 3 channels\b/)
  assert.match(logos.fix, /Prefer picons over channel icons/)
})

test('runDoctor: a guide ending in 6 h fails and one ending in 30 h warns', async () => {
  const now = Date.now()
  const depthAt = async (hours) => byId(await runAgainst({
    routes: { ...healthyRoutes({ now }), '/api/epg/events/grid': () => eventsEndingIn({ now, hours }) },
    now,
  }))['guide.depth']
  const six = await depthAt(6)
  const thirty = await depthAt(30)
  assert.equal(six.status, 'fail')
  assert.match(six.detail, /\b6 hrs\b/)
  assert.match(six.fix, /XMLTV/)
  assert.equal(thirty.status, 'warn')
})

const grabberRoutes = ({ now, args }) => ({
  ...healthyRoutes({ now }),
  '/api/epggrab/module/list': () => ({ entries: [{ uuid: 'g1', title: 'XMLTV: XMLTV URL grabber' }] }),
  '/api/idnode/load': () => ({ entries: [{ params: [{ id: 'enabled', value: true }, { id: 'args', value: args }] }] }),
})

test('runDoctor: a guide grabber on another Freetvarr address warns and names both addresses', async () => {
  const now = Date.now()
  const report = await runAgainst({
    routes: grabberRoutes({ now, args: 'http://192.168.1.20:3733/guide/xmltv.xml' }),
    now,
    currentGuideFeedUrl: async () => 'http://192.168.1.30:3733/guide/xmltv.xml',
  })
  const depth = byId(report)['guide.depth']
  assert.equal(depth.status, 'warn')
  assert.match(depth.detail, /192\.168\.1\.20:3733.*192\.168\.1\.30:3733/)
  assert.match(depth.fix, /guide/i)
})

test('runDoctor: a failing guide with a stale grabber stays a fail and names both addresses', async () => {
  const now = Date.now()
  const report = await runAgainst({
    routes: { ...grabberRoutes({ now, args: 'http://192.168.1.20:3733/guide/xmltv.xml' }), '/api/epg/events/grid': () => eventsEndingIn({ now, hours: 6 }) },
    now,
    currentGuideFeedUrl: async () => 'http://192.168.1.30:3733/guide/xmltv.xml',
  })
  const depth = byId(report)['guide.depth']
  assert.equal(depth.status, 'fail')
  assert.match(depth.detail, /192\.168\.1\.20:3733.*192\.168\.1\.30:3733/)
  assert.match(depth.detail, /\b6 hrs\b/)
  assert.match(depth.fix, /Settings → SYSTEM → Setup/)
  assert.match(depth.fix, /\bGuide\b/)
})

test('runDoctor: a TVHeadend error while reading the grabber leaves the guide depth result alone', async () => {
  const now = Date.now()
  const report = await runAgainst({
    routes: { ...healthyRoutes({ now }), '/api/epggrab/module/list': refuse(500) },
    now,
  })
  assert.equal(byId(report)['guide.depth'].status, 'pass')
})

test('runDoctor: a guide grabber on the current Freetvarr address stays a pass', async () => {
  const now = Date.now()
  const url = 'http://192.168.1.30:3733/guide/xmltv.xml'
  const report = await runAgainst({ routes: grabberRoutes({ now, args: url }), now, currentGuideFeedUrl: async () => url })
  assert.equal(byId(report)['guide.depth'].status, 'pass')
})

test('runDoctor: a route that never answers fails within the time budget', async () => {
  const now = Date.now()
  const started = Date.now()
  const report = await runAgainst({
    routes: { ...healthyRoutes({ now }), '/api/epg/events/grid': () => HANG },
    now,
    timeoutMs: 50,
  })
  const depth = byId(report)['guide.depth']
  assert.equal(depth.status, 'fail')
  assert.match(depth.detail, /no answer/i)
  assert.match(depth.detail, /\b0\.05s\b/)
  assert.ok(Date.now() - started < 2000)
})

test('runDoctor: an unreachable TVHeadend fails the connection and skips the TVHeadend checks', async () => {
  const report = await runDoctor({ deps: await doctorDeps({ url: 'http://127.0.0.1:1' }) })
  const checks = byId(report)
  assert.equal(checks['tvh.reach'].status, 'fail')
  assert.match(checks['tvh.reach'].fix, /http:\/\/127\.0\.0\.1:1\b/)
  for (const id of ['tvh.auth', ...TVH_DEPENDENT]) assert.equal(checks[id].status, 'skip', id)
  assert.equal(checks['paths.recordings'].status, 'pass')
})

test('runDoctor: imports that copy across separate mounts on one disk warn and name the fix', async () => {
  const now = Date.now()
  const probeHardlink = async () => ({ hardlinks: false, sameDevice: true, code: 'EXDEV' })
  const check = byId(await runAgainst({ routes: healthyRoutes({ now }), now, probeHardlink }))['paths.hardlink']
  assert.equal(check.status, 'warn')
  assert.match(check.detail, /copy each file/)
  assert.match(check.fix, /separate mounts/)
})

test('runDoctor: a recordings or one-off folder Freetvarr cannot write to warns, and the server keeps running', async () => {
  const now = Date.now()
  const writable = byId(await runAgainst({ routes: healthyRoutes({ now }), now }))['paths.write']
  assert.equal(writable.status, 'pass')
  assert.match(writable.detail, /recordings\b/)
  assert.doesNotMatch(writable.detail, /cannot/)
  const folderWriteAccess = async (folder) => (folder.endsWith('one-offs') ? false : true)
  const settings = async () => ({ ...(await (await doctorDeps()).settings()), oneOffRoot: '/data/media/one-offs' })
  const check = byId(await runAgainst({ routes: healthyRoutes({ now }), now, folderWriteAccess, settings }))['paths.write']
  assert.equal(check.status, 'warn')
  assert.match(check.detail, /cannot write.*\/data\/media\/one-offs/)
  assert.match(check.fix, /\buid 1000\b/)
  assert.match(check.fix, /PUID/)
  assert.match(check.fix, /PGID/)
  const missing = byId(await runAgainst({ routes: healthyRoutes({ now }), now, folderWriteAccess: async () => null }))['paths.write']
  assert.equal(missing.status, 'skip')
})

test('runDoctor: an empty library folder that imported recordings point into warns', async () => {
  const now = Date.now()
  const libraryRootProblem = async () => 'empty'
  const check = byId(await runAgainst({ routes: healthyRoutes({ now }), now, libraryRootProblem }))['paths.mounted']
  assert.equal(check.status, 'warn')
  assert.match(check.detail, /\bempty\b/)
  assert.match(check.detail, /imported recordings/)
  assert.match(check.detail, /skip imports/)
  assert.match(check.fix, /mounted/)
  assert.match(check.fix, /emptied the folder yourself.*delete those recordings/)
  assert.match(check.fix, /moved the media root.*delete those recordings/)
})

test('runDoctor: a real link between the test folders passes the hardlink check', async () => {
  const now = Date.now()
  const check = byId(await runAgainst({ routes: healthyRoutes({ now }), now }))['paths.hardlink']
  assert.equal(check.status, 'pass')
  assert.match(check.detail, /hardlink\.$/)
})

test('classifyDiskFree: under 10 GB fails, under 20 GB or 10% warns', () => {
  assert.equal(classifyDiskFree({ free: 1 * GB, total: 1000 * GB }), 'fail')
  assert.equal(classifyDiskFree({ free: 15 * GB, total: 50 * GB }), 'warn')
  assert.equal(classifyDiskFree({ free: 9 * GB, total: 1000 * GB }), 'fail')
  assert.equal(classifyDiskFree({ free: 10 * GB, total: 50 * GB }), 'warn')
  assert.equal(classifyDiskFree({ free: 90 * GB, total: 1000 * GB }), 'warn')
  assert.equal(classifyDiskFree({ free: 200 * GB, total: 1000 * GB }), 'pass')
})

test('classifyGuideDepth: under 12 h fails, under 48 h or a quarter of channels empty warns', () => {
  const now = 1_000_000_000_000
  assert.equal(classifyGuideDepth({ lastStopMs: null, now }), 'fail')
  assert.equal(classifyGuideDepth({ lastStopMs: now + 6 * HOUR_MS, now }), 'fail')
  assert.equal(classifyGuideDepth({ lastStopMs: now + 30 * HOUR_MS, now }), 'warn')
  assert.equal(classifyGuideDepth({ lastStopMs: now + 100 * HOUR_MS, now, emptyShare: 0.3 }), 'warn')
  assert.equal(classifyGuideDepth({ lastStopMs: now + 100 * HOUR_MS, now, emptyShare: 0.1 }), 'pass')
})

test('guideCoverage: counts channels with nothing in the next 24 hrs', () => {
  const now = 1_000_000_000_000
  const guide = {
    channels: [{ epgId: 'a' }, { epgId: 'b' }, { epgId: 'c' }],
    programsByChannel: {
      a: [{ start: now - HOUR_MS, end: now + HOUR_MS }],
      b: [{ start: now - 3 * HOUR_MS, end: now - HOUR_MS }],
    },
  }
  assert.deepEqual(guideCoverage({ guide, now }), { channels: 3, empty: 2 })
})

test('plexLocationMatches: compares the last two parts of the media folder', () => {
  assert.equal(plexLocationMatches({ locations: ['/data/media/tv'], mediaRoot: '/media/tv' }), true)
  assert.equal(plexLocationMatches({ locations: ['/data/media/tv/'], mediaRoot: '/media/tv' }), true)
  assert.equal(plexLocationMatches({ locations: ['/data/movies'], mediaRoot: '/media/tv' }), false)
  assert.equal(plexLocationMatches({ locations: [], mediaRoot: '/media/tv' }), false)
})

test('isBridgeOnly: true only when every IPv4 address is in 172.16.0.0/12', () => {
  const nic = (address) => ({ family: 'IPv4', address, internal: false })
  const loopback = { family: 'IPv4', address: '127.0.0.1', internal: true }
  assert.equal(isBridgeOnly({ lo: [loopback], eth0: [nic('172.18.0.4')] }), true)
  assert.equal(isBridgeOnly({ eth0: [nic('172.18.0.4')], eth1: [nic('192.168.1.20')] }), false)
  assert.equal(isBridgeOnly({ lo: [loopback] }), false)
})

const hostCheck = async ({ envTz = '', stored = '', system = 'UTC' }) => {
  const now = Date.now()
  const report = await runAgainst({
    routes: healthyRoutes({ now }),
    now,
    timeZone: stored,
    envTimeZone: () => envTz,
    systemTimeZone: () => system,
  })
  return byId(report)['host.env']
}

test('host.env: no zone chosen on a UTC system warns and links to Settings', async () => {
  const check = await hostCheck({})
  assert.equal(check.status, 'warn')
  assert.match(check.detail, /No time zone is chosen/)
  assert.equal(check.action.href, '#/settings/schedule')
})

test('host.env: a zone chosen in Settings passes and names its source', async () => {
  const check = await hostCheck({ stored: 'Australia/Sydney' })
  assert.equal(check.status, 'pass')
  assert.match(check.detail, /Australia\/Sydney.*from Settings/)
})

test('host.env: a zone chosen in Settings beats TZ in .env', async () => {
  const check = await hostCheck({ envTz: 'Australia/Perth', stored: 'Australia/Sydney' })
  assert.equal(check.status, 'pass')
  assert.match(check.detail, /Australia\/Sydney.*from Settings/)
})

test('host.env: an unknown TZ in .env warns with the .env fix', async () => {
  const check = await hostCheck({ envTz: 'Nowhere/Land' })
  assert.equal(check.status, 'warn')
  assert.match(check.detail, /TZ is Nowhere\/Land/)
  assert.match(check.fix, /\.env/)
  assert.equal(check.action, undefined)
})

test('host.env: TZ set to UTC in .env is a deliberate choice and passes', async () => {
  const check = await hostCheck({ envTz: 'UTC' })
  assert.equal(check.status, 'pass')
  assert.match(check.detail, /\(from TZ in \.env\)/)
})

test('host.env: an unknown stored zone warns and links to Settings', async () => {
  const check = await hostCheck({ stored: 'Mars/Olympus', system: 'Australia/Perth' })
  assert.equal(check.status, 'warn')
  assert.match(check.detail, /setting is Mars\/Olympus/)
  assert.equal(check.action.href, '#/settings/schedule')
})

test('runDoctor: with no channels, guide depth and channel logos skip with No channels yet', async () => {
  const now = Date.now()
  const report = await runAgainst({
    routes: { ...healthyRoutes({ now }), '/api/channel/grid': () => ({ entries: [], total: 0 }) },
    now,
  })
  const checks = byId(report)
  for (const id of ['guide.depth', 'guide.logos']) {
    assert.equal(checks[id].status, 'skip', id)
    assert.match(checks[id].detail, /no channels yet/i, id)
  }
  assert.equal(checks['tvh.channels'].status, 'fail')
})

test('runDoctor: the Syncs check sits in its own group, apart from Plex', async () => {
  const now = Date.now()
  const checks = byId(await runAgainst({ routes: healthyRoutes({ now }), now }))
  assert.equal(checks['sync.health'].group, 'syncs')
  assert.equal(checks['plex.reach'].group, 'plex')
})

test('runDoctor: free space over 1000GB reads as TB', async () => {
  const now = Date.now()
  const statfs = async () => ({ bavail: (30249 * GB) / 4096, bsize: 4096, blocks: (250000 * GB) / 4096 })
  const check = byId(await runAgainst({ routes: healthyRoutes({ now }), now, statfs }))['disk.free']
  assert.match(check.detail, /30\.2 TB free/)
})

const encoderCheck = async ({ liveEncoder, dockerVm = () => null }) => {
  const now = Date.now()
  return byId(await runAgainst({ routes: healthyRoutes({ now }), now, liveEncoder, dockerVm }))['live.encoder']
}

const SOFTWARE_FALLBACK = { kind: 'software', reason: '/dev/dri/renderD128 is not usable (not found)' }

test('live.encoder: software fallback on Linux warns to pass /dev/dri', async () => {
  const check = await encoderCheck({ liveEncoder: async () => SOFTWARE_FALLBACK })
  assert.equal(check.status, 'warn')
  assert.match(check.fix, /Pass \/dev\/dri/)
})

test('live.encoder: software fallback in a Docker VM passes with plain detail', async () => {
  const check = await encoderCheck({ liveEncoder: async () => SOFTWARE_FALLBACK, dockerVm: () => 'OrbStack' })
  assert.equal(check.status, 'pass')
  assert.match(check.detail, /processor/i)
  assert.match(check.detail, /Docker/)
  assert.doesNotMatch(check.detail, /renderD128/)
  assert.equal(check.fix, '')
})

test('disk.free: a Docker VM says the figure is the virtual disk', async () => {
  const now = Date.now()
  const report = await runAgainst({ routes: healthyRoutes({ now }), now, dockerVm: () => 'OrbStack' })
  assert.match(byId(report)['disk.free'].detail, /virtual disk.*Mac or PC/)
})

test('disk.free: no virtual disk note outside a Docker VM', async () => {
  const now = Date.now()
  const report = await runAgainst({ routes: healthyRoutes({ now }), now })
  assert.doesNotMatch(byId(report)['disk.free'].detail, /virtual disk/)
})

test('sync.health: a finished sync reads in plain words', async () => {
  const now = Date.now()
  const latestSync = async () => ({ id: 1, status: 'ok', finished_at: '2026-10-06 12:30:00', summary: {} })
  const sync = byId(await runAgainst({ routes: healthyRoutes({ now }), now, latestSync }))['sync.health']
  assert.match(sync.detail, /finished/)
  assert.match(sync.detail, /\bevery 30 minutes\b/)
  assert.doesNotMatch(sync.detail, /#1|\*\/30/)
})

test('sync.health: a sync stopped by a restart passes', async () => {
  const now = Date.now()
  const latestSync = async () => ({ id: 3, status: 'stopped', finished_at: '2026-10-06 12:30:00', summary: { trigger: 'cron' } })
  const sync = byId(await runAgainst({ routes: healthyRoutes({ now }), now, latestSync }))['sync.health']
  assert.equal(sync.status, 'pass')
  assert.match(sync.detail, /restart stopped/i)
  assert.match(sync.detail, /\bevery 30 minutes\b/)
  assert.doesNotMatch(sync.detail, /failed/i)
})

test('sync.health: an older row failed with the restart message passes as stopped', async () => {
  const { syncRowOf, LEGACY_RESTART_ERROR } = await import('../src/sync-history.js')
  const now = Date.now()
  const row = { id: 4, status: 'error', finished_at: '2026-10-06 12:30:00', summary_json: JSON.stringify({ errors: [LEGACY_RESTART_ERROR] }) }
  const latestSync = async () => syncRowOf(row)
  const sync = byId(await runAgainst({ routes: healthyRoutes({ now }), now, latestSync }))['sync.health']
  assert.equal(sync.status, 'pass')
})

test('sync.health: a failed sync message that ends in a full stop gets no second one', async () => {
  const now = Date.now()
  const error = 'TVHeadend URL is not configured.'
  const latestSync = async () => ({ id: 2, status: 'error', summary: { errors: [error] } })
  const sync = byId(await runAgainst({ routes: healthyRoutes({ now }), now, latestSync }))['sync.health']
  assert.match(sync.detail, /sync failed/i)
  assert.ok(sync.detail.endsWith(error), sync.detail)
  assert.ok(!sync.detail.endsWith('..'), sync.detail)
})

test('sync.health: a failed sync message without a full stop gets one', async () => {
  const now = Date.now()
  const latestSync = async () => ({ id: 2, status: 'error', summary: { errors: ['connect ECONNREFUSED'] } })
  const sync = byId(await runAgainst({ routes: healthyRoutes({ now }), now, latestSync }))['sync.health']
  assert.match(sync.detail, /sync failed/i)
  assert.ok(sync.detail.endsWith('connect ECONNREFUSED.'), sync.detail)
})

test('sync.health: a schedule with no plain description falls back to the cron text', async () => {
  const now = Date.now()
  const report = await runAgainst({ routes: healthyRoutes({ now }), now, schedulerExpression: () => '5 4 * * 1' })
  assert.match(byId(report)['sync.health'].detail, /5 4 \* \* 1\b/)
})

test('host.env: a Docker VM omits its internal address', async () => {
  const now = Date.now()
  const report = await runAgainst({
    routes: healthyRoutes({ now }),
    interfaces: () => ({ eth0: [{ family: 'IPv4', address: '192.168.139.2', internal: false }] }),
    dockerVm: () => 'OrbStack',
    now,
  })
  assert.doesNotMatch(byId(report)['host.env'].detail, /192\.168\.139\.2/)
})

test('live.streams: names the measured streams and the limit', () => {
  const benchmark = { encoder: 'vaapi', speed: 3.6, estimated: 4, rounds: [{ streams: 4, speed: 1.3, smooth: true }] }
  const check = liveStreamsCheck({ max_live_streams: 2, benchmark })
  assert.equal(check.status, 'pass')
  assert.match(check.detail, /hardware/i)
  assert.match(check.detail, /\b4 live streams\b/)
  assert.match(check.detail, /\b1\.3×/)
  assert.match(check.detail, /\bup to 2\b/)
})

test('live.streams: warns when the limit is above the estimate, skips before the first run', () => {
  const check = liveStreamsCheck({ max_live_streams: 2, benchmark: { encoder: 'software', speed: 2.1, estimated: 1 } })
  assert.equal(check.status, 'warn')
  assert.match(check.fix, /Live streams at once\b.*\b1\b/)
  assert.equal(check.action.href, '#/settings/player')
  const tooSlow = liveStreamsCheck({ max_live_streams: 1, benchmark: { encoder: 'software', speed: 0.9, estimated: 0 } })
  assert.equal(tooSlow.status, 'warn')
  assert.match(tooSlow.fix, /stutter/i)
  assert.match(tooSlow.fix, /\b1 live stream\b/)
  assert.doesNotMatch(tooSlow.fix, /Set Live streams at once/)
  assert.equal(liveStreamsCheck({ max_live_streams: 1, benchmark: null }).status, 'skip')
})

test('live.streams: passes with a measuring note while the speed test waits or runs, even over an old result', () => {
  const old = { encoder: 'vaapi', speed: 0.9, estimated: 0 }
  const waiting = liveStreamsCheck({ max_live_streams: 2, benchmark: old, measuring: 'waiting' })
  assert.equal(waiting.status, 'pass')
  assert.match(waiting.detail, /^Measuring live stream capacity once nothing plays, records, syncs, or imports\./)
  assert.match(waiting.detail, /\bup to 2\b/)
  assert.doesNotMatch(waiting.detail, /too slow/)
  const running = liveStreamsCheck({ max_live_streams: 1, benchmark: null, measuring: 'running' })
  assert.equal(running.status, 'pass')
  assert.match(running.detail, /^Measuring live stream capacity now\./)
})

test('host.names: passes when no unknown name was seen, and counts the names added', () => {
  const none = hostNamesCheck({ anyHost: false, added: 0, seen: [] })
  assert.deepEqual(Object.keys(none).sort(), ['detail', 'status'])
  assert.equal(none.status, 'pass')
  assert.match(none.detail, /IP addresses/i)
  assert.match(none.detail, /local names/i)
  assert.doesNotMatch(none.detail, /you added/i)
  const one = hostNamesCheck({ anyHost: false, added: 1, seen: [] })
  assert.equal(one.status, 'pass')
  assert.match(one.detail, /\b1 name you added\b/)
  assert.match(hostNamesCheck({ anyHost: false, added: 2, seen: [] }).detail, /\b2 names you added\b/)
})

const seenName = (name, extra = {}) => ({ name, count: 1, last_seen: 0, from: '192.168.1.23', page_load: true, allowable: true, ...extra })

test('host.names: warns about a refused name and offers to allow a name opened as a page', () => {
  const seen = [seenName('tv.example.com', { count: 12, last_seen: Date.parse('2026-11-20T08:04:00Z') })]
  const check = hostNamesCheck({ anyHost: false, added: 0, seen })
  assert.equal(check.status, 'warn')
  assert.equal(check.title, undefined)
  assert.match(check.detail, /tv\.example\.com/)
  assert.match(check.detail, /refused/)
  assert.match(check.detail, /\b12 requests\b/)
  assert.match(check.detail, /192\.168\.1\.23/)
  assert.match(check.fix, /Allow tv\.example\.com/)
  const { done, ...action } = check.action
  assert.deepEqual(action, { label: 'Allow tv.example.com', post: '/api/allowed-hosts/allow/tv.example.com' })
  assert.match(done, /\btv\.example\.com\b.*Allowed hostnames/)
})

test('host.names: Allow goes to the most used name opened as a page, never to a name only fetched', () => {
  const seen = [
    seenName('a.example.com', { last_seen: 3 }),
    seenName('rebind.attacker.example', { count: 900, last_seen: 2, page_load: false }),
    seenName('b.example.com', { count: 40, last_seen: 1 }),
    seenName('d.example.com'),
  ]
  const check = hostNamesCheck({ anyHost: false, added: 0, seen })
  assert.match(check.detail, /a\.example\.com \(1 request\b.*rebind\.attacker\.example \(900 requests\b.*b\.example\.com.*\b1 more name\b/)
  assert.match(check.fix, /allow each one/)
  assert.equal(check.action.label, 'Allow b.example.com')
})

test('host.names: with no name opened as a page, or none that can be saved, the action opens Setup', () => {
  const fetched = hostNamesCheck({ anyHost: false, added: 0, seen: [seenName('rebind.attacker.example', { count: 900, page_load: false })] })
  assert.deepEqual(fetched.action, { label: 'Open setup', href: '#/settings/system/setup/hostnames' })
  assert.match(fetched.fix, /Allowed hostnames/)
  const unsaveable = hostNamesCheck({ anyHost: false, added: 0, seen: [seenName('user@attacker.example', { allowable: false })] })
  assert.equal(unsaveable.action.href, '#/settings/system/setup/hostnames')
})

test('host.names: a long name is cut in the button label but not in the request', () => {
  const name = `${'a'.repeat(60)}.example.com`
  const check = hostNamesCheck({ anyHost: false, added: 0, seen: [seenName(name)] })
  assert.equal(check.action.label, `Allow ${name.slice(0, 39)}…`)
  assert.equal(check.action.post, `/api/allowed-hosts/allow/${name}`)
})

test('host.names: * warns, and Health skips the check outside the running server', async () => {
  const check = hostNamesCheck({ anyHost: true, added: 1, seen: [] })
  assert.equal(check.status, 'warn')
  assert.match(check.detail, /any name/i)
  assert.match(check.detail, /any website/i)
  assert.match(check.fix, /Remove \*/)
  assert.equal(check.action.href, '#/settings/system/setup/hostnames')
  assert.equal(hostNamesCheck(null).status, 'skip')
  const now = Date.now()
  const report = await runAgainst({ routes: healthyRoutes({ now }), now, hostNames: async () => ({ anyHost: true, added: 0, seen: [] }) })
  assert.equal(byId(report)['host.names'].status, 'warn')
  assert.equal(byId(report)['host.names'].group, 'host')
  assert.equal(byId(report)['host.names'].title, 'Allowed hostnames')
})

test('db.snapshot: names the latest automatic snapshot, and hides with none', async () => {
  const snapshot = {
    file: 'state.db.pre-0055-to-3.6.0-20261202-070501Z',
    toVersion: '3.6.0',
    takenAt: new Date('2026-12-02T07:05:01Z'),
    size: 42_000_000,
  }
  const check = snapshotCheck(snapshot)
  assert.equal(check.status, 'pass')
  assert.equal(check.detail, 'Latest automatic snapshot: taken 2026-12-02 before the update to 3.6.0 (42 MB), in the backups folder beside the database.')
  const now = Date.now()
  const shown = await runAgainst({ routes: healthyRoutes({ now }), now, latestSnapshot: async () => snapshot })
  assert.equal(byId(shown)['db.snapshot'].title, 'Database snapshot')
  assert.equal(byId(shown)['db.snapshot'].group, 'host')
  const hidden = await runAgainst({ routes: healthyRoutes({ now }), now })
  assert.equal(byId(hidden)['db.snapshot'], undefined)
})

const oneOffCheck = async ({ oneOffRoot, items }) => {
  const now = Date.now()
  const settings = async () => ({
    mediaRoot: '/media/tv',
    recordingsRoot: '/recordings',
    tvhRecordingsPath: '/recordings',
    plexUrl: 'http://plex.test:32400',
    plexToken: 'token',
    plexSectionId: '2',
    plexOneOffSectionId: '5',
    oneOffRoot,
    syncCron: '',
    adRemovalEnabled: false,
    timeZone: '',
  })
  const plexSectionSize = async ({ sectionId }) => (sectionId === '5' ? items : 0)
  const plexSections = async () => []
  return byId(await runAgainst({ routes: healthyRoutes({ now }), now, settings, plexSectionSize, plexSections }))['plex.oneoffs']
}

test('plex.oneoffs: Plex items with no files in the one-off folder warn and offer the placeholder file', async () => {
  const { keepOneOffFolder, ONE_OFF_PLACEHOLDER } = await import('../src/one-off-placeholder.js')
  const oneOffRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-doctor-oneoffs-'))
  try {
    const empty = await oneOffCheck({ oneOffRoot, items: 5 })
    assert.equal(empty.status, 'warn')
    assert.match(empty.detail, /\b5 items\b/)
    assert.match(empty.detail, /one-off folder has no files/i)
    const { done, ...action } = empty.action
    assert.deepEqual(action, { label: 'Create placeholder file', post: '/api/doctor/one-off-placeholder' })
    assert.match(done, /placeholder file/i)

    assert.equal(await keepOneOffFolder(oneOffRoot), 'kept')
    assert.equal(await keepOneOffFolder(oneOffRoot), 'kept')
    assert.equal(await fs.readFile(path.join(oneOffRoot, ONE_OFF_PLACEHOLDER), 'utf8'), '')
    const placed = await oneOffCheck({ oneOffRoot, items: 5 })
    assert.equal(placed.status, 'warn')
    assert.equal(placed.action, undefined)
    assert.match(placed.fix, /Empty Trash/)
    assert.equal((await oneOffCheck({ oneOffRoot, items: 0 })).status, 'pass')

    await fs.mkdir(path.join(oneOffRoot, 'Melbourne Cup'))
    await fs.writeFile(path.join(oneOffRoot, 'Melbourne Cup', 'Melbourne Cup - 2026-11-03 1500.ts'), 'video')
    assert.equal((await oneOffCheck({ oneOffRoot, items: 1 })).status, 'pass')
  } finally {
    await fs.rm(oneOffRoot, { recursive: true, force: true })
  }
})

test('keepOneOffFolder: leaves a missing one-off folder alone', async () => {
  const { keepOneOffFolder } = await import('../src/one-off-placeholder.js')
  const missing = path.join(os.tmpdir(), 'freetvarr-no-such-folder', 'one-offs')
  assert.equal(await keepOneOffFolder(missing), 'missing')
  assert.equal(await fs.access(missing).then(() => true, () => false), false)
})

const PICTURE_NOW = Date.parse('2026-11-10T00:00:00Z')
const HOUR = 60 * 60 * 1000

const pictureAirings = ({ host, count, titles = 10, prefix = 'Show', startMs = PICTURE_NOW }) => Array.from({ length: count }, (_, index) => ({
  title: `${prefix} ${index % titles}`,
  image: host ? `https://${host}/${prefix.toLowerCase()}-${index % titles}.jpg` : null,
  start: startMs + index * HOUR / 2,
  end: startMs + (index + 1) * HOUR / 2,
}))

const failingHost = new Map([['images.example.com', { tried: 13, failed: 13 }]])

test('guidePicturesCheck: passes when saved copies and other sources cover a failing host, naming it as information', () => {
  const programmes = [...pictureAirings({ host: 'images.example.com', count: 20 }), ...pictureAirings({ host: 'cdn.example.net', count: 10, titles: 5, prefix: 'Film' })]
  const savedTitleKeys = new Set(Array.from({ length: 9 }, (_, index) => `show ${index}`))
  const check = guidePicturesCheck({ programmes, hosts: failingHost, savedTitleKeys, picturedTitleKeys: new Set(['show 9']), nowMs: PICTURE_NOW })
  assert.equal(check.status, 'pass')
  assert.match(check.detail, /\b15 of 15 guide titles\b/)
  assert.match(check.detail, /\bimages\.example\.com fail/)
  assert.match(check.detail, /\b10 of its 10 titles\b/)
  assert.doesNotMatch(check.detail, /%|cdn\.example\.net/)
})

test('guidePicturesCheck: warns when under 80% of guide titles have a picture, with a fix the user can act on', () => {
  const programmes = pictureAirings({ host: 'images.example.com', count: 20 })
  const check = guidePicturesCheck({ programmes, hosts: failingHost, savedTitleKeys: new Set(['show 0', 'show 1']), nowMs: PICTURE_NOW })
  assert.equal(check.status, 'warn')
  assert.match(check.detail, /\b20% of guide titles\b/)
  assert.match(check.detail, /\b2 of 10 guide titles\b/)
  assert.match(check.detail, /\bimages\.example\.com fail/)
  assert.match(check.detail, /\b2 of its 10 titles\b/)
  assert.match(check.fix, /reach the internet/)
  assert.doesNotMatch(check.fix, /guide provider/)
  assert.equal(check.action.href, '#/settings/film-tv-info')
  assert.match(check.summary, /no picture/i)
  assert.equal(healthSummaryOf({ doctorChecks: [{ ...check, group: 'guide', title: 'Guide pictures' }] }).sentence, check.summary)
})

test('guidePicturesCheck: counts a working host, a title without a picture address, and only the next 48 h', () => {
  const working = pictureAirings({ host: 'images.example.com', count: 4, titles: 4 })
  const bare = pictureAirings({ host: null, count: 1, titles: 1, prefix: 'News' })
  const later = pictureAirings({ host: null, count: 3, titles: 3, prefix: 'Later', startMs: PICTURE_NOW + 49 * HOUR })
  const check = guidePicturesCheck({ programmes: [...working, ...bare, ...later], hosts: new Map([['images.example.com', { tried: 20, failed: 2 }]]), nowMs: PICTURE_NOW })
  assert.equal(check.status, 'pass')
  assert.match(check.detail, /\b4 of 5 guide titles\b/)
  assert.match(check.detail, /\b48 h\b/)
  assert.doesNotMatch(check.detail, /%|images\.example\.com/)
  const untried = guidePicturesCheck({ programmes: working, hosts: new Map([['images.example.com', { tried: 9, failed: 9 }]]), nowMs: PICTURE_NOW })
  assert.match(untried.detail, /\b4 of 4 guide titles\b/)
  assert.doesNotMatch(untried.detail, /%|images\.example\.com/)
})

test('guidePicturesCheck: counts a title whose only guide picture is a stand-in, such as a channel logo, as missing', () => {
  const programmes = pictureAirings({ host: 'images.example.com', count: 4, titles: 4 })
  const placeholderSources = new Set(['https://images.example.com/show-0.jpg', 'https://images.example.com/show-1.jpg'])
  const check = guidePicturesCheck({ programmes, hosts: new Map(), placeholderSources, picturedTitleKeys: new Set(['show 1']), nowMs: PICTURE_NOW })
  assert.match(check.detail, /\b75% of guide titles\b/)
  assert.match(check.detail, /\b3 of 4 guide titles\b/)
  assert.doesNotMatch(check.detail, /images\.example\.com/)
})

test('guidePicturesCheck: skips with a neutral note when the guide has nothing in the next 48 h', () => {
  const check = guidePicturesCheck({ programmes: [], nowMs: PICTURE_NOW })
  assert.deepEqual(Object.keys(check).sort(), ['detail', 'status'])
  assert.equal(check.status, 'skip')
  assert.match(check.detail, /no programmes/i)
  assert.match(check.detail, /\b48 h\b/)
})

test('runDoctor: the guide pictures check reads the guide and the recorded host results, with no web request', async () => {
  const now = Date.now()
  const programmes = pictureAirings({ host: 'images.example.com', count: 20, startMs: now })
  const guide = async () => ({ channels: [], programsByChannel: { one: programmes } })
  const guidePictureHealth = async () => ({ hosts: new Map([['images.example.com', { tried: 20, failed: 15 }]]), savedTitleKeys: new Set() })
  const check = byId(await runAgainst({ routes: healthyRoutes({ now }), now, guide, guidePictureHealth }))['guide.pictures']
  assert.equal(check.status, 'warn')
  assert.match(check.detail, /\b0%.*\b0 of 10 guide titles\b/)
})

test('guidePicturesCheck: warns when Freeview pictures are off, with the reason and its fix', () => {
  const freeviewProblem = { detail: 'TVHeadend refused the service and mux lists (HTTP 403), so Freeview pictures are off.', fix: 'In TVHeadend, give the Freetvarr user the Admin right.' }
  const check = guidePicturesCheck({ programmes: pictureAirings({ host: 'images.example.com', count: 10 }), freeviewProblem, nowMs: PICTURE_NOW })
  assert.equal(check.status, 'warn')
  assert.ok(check.detail.startsWith(freeviewProblem.detail), check.detail)
  assert.match(check.detail, /\b10 of 10 guide titles\b/)
  assert.equal(check.fix, freeviewProblem.fix)
  assert.match(check.summary, /Freeview pictures.*\boff\b/)
})

const sourcesView = (overrides = {}) => ({
  available: true,
  mergedOn: true,
  builtAt: Date.parse('2026-11-10T00:00:00Z'),
  primaryId: 'freeview-au',
  choice: { mode: 'auto', pins: {} },
  degradedPairs: new Set(),
  channels: [{ id: 'mjh-seven', name: 'Seven' }],
  repoint: { state: 'confirmed' },
  sources: [
    { id: 'freeview-au', label: 'Freeview', measured: true, score: 96, horizonDays: 9, lastSuccessAt: Date.parse('2026-11-09T23:00:00Z'), degraded: false },
    { id: 'mjh-au', label: 'i.mjh.nz', measured: true, score: 100, horizonDays: 20, lastSuccessAt: Date.parse('2026-11-09T23:00:00Z'), degraded: false },
  ],
  ...overrides,
})

const SOURCES_NOW = Date.parse('2026-11-10T02:00:00Z')
const POINTED = { enabled: true, url: 'http://192.168.1.10:3733/guide/xmltv.xml' }

test('guide.sources: skips with no sources, passes with each source score, horizon, and last success', () => {
  assert.equal(guideSourcesCheck({ view: null }).status, 'skip')
  assert.equal(guideSourcesCheck({ view: { available: false } }).status, 'skip')
  const result = guideSourcesCheck({ view: sourcesView(), grabber: POINTED, nowMs: SOURCES_NOW })
  assert.equal(result.status, 'pass')
  assert.match(result.detail, /Freeview\b.*\b96%.*\b9 days\b/)
  assert.match(result.detail, /i\.mjh\.nz\b.*\b100%.*\b20 days\b/)
})

test('guide.sources: before the confirm step it passes and says where to turn the merged guide on', () => {
  const result = guideSourcesCheck({ view: sourcesView({ mergedOn: false, repoint: { state: 'pending' } }), nowMs: SOURCES_NOW })
  assert.equal(result.status, 'pass')
  assert.match(result.detail, /Settings → WATCHING → Guide/)
})

test('guide.sources: warns when the merged file is older than 12 h', () => {
  const result = guideSourcesCheck({ view: sourcesView(), grabber: POINTED, nowMs: Date.parse('2026-11-10T13:00:00Z') })
  assert.equal(result.status, 'warn')
  assert.match(result.detail, /last built 13 hrs ago/)
  assert.equal(guideSourcesCheck({ view: sourcesView(), grabber: POINTED, nowMs: Date.parse('2026-11-10T11:59:00Z') }).status, 'pass')
  assert.equal(guideSourcesCheck({ view: sourcesView({ mergedOn: false }), nowMs: Date.parse('2026-11-11T00:00:00Z') }).status, 'pass')
})

test('guide.sources: warns when the primary is degraded, with a summary for the health line', () => {
  const view = sourcesView()
  view.sources[0].degraded = true
  const result = guideSourcesCheck({ view, grabber: POINTED, nowMs: SOURCES_NOW })
  assert.equal(result.status, 'warn')
  assert.match(result.summary, /^Freeview\b.*degraded/)
  assert.equal(result.action.href, '#/settings/guide')
  assert.equal(guideSourcesCheck({ view: { ...view, mergedOn: false, repoint: { state: 'kept' } }, nowMs: SOURCES_NOW }).status, 'pass')
})

test('guide.sources: a pinned source that is degraded warns with a one-tap switch to Automatic', () => {
  const pinned = sourcesView({ choice: { mode: 'auto', pins: { 'mjh-seven': 'freeview-au' } }, degradedPairs: new Set(['freeview-au|mjh-seven']) })
  const result = guideSourcesCheck({ view: pinned, grabber: POINTED, nowMs: SOURCES_NOW })
  assert.equal(result.status, 'warn')
  assert.match(result.detail, /Freeview\b.*\bSeven\b/)
  const { done, ...action } = result.action
  assert.deepEqual(action, { label: 'Switch to Automatic', post: '/api/guide-sources/automatic' })
  assert.match(done, /\bAutomatic\b/)
  const named = sourcesView({ choice: { mode: 'freeview-au', pins: {} } })
  named.sources[0].degraded = true
  assert.equal(guideSourcesCheck({ view: named, grabber: POINTED, nowMs: SOURCES_NOW }).action.post, '/api/guide-sources/automatic')
})

test('guide.sources: after confirming, warns when the TVHeadend grabber no longer reads the merged guide', () => {
  const result = guideSourcesCheck({ view: sourcesView(), grabber: { enabled: true, url: 'https://i.mjh.nz/au/Sydney/epg.xml' }, nowMs: SOURCES_NOW })
  assert.equal(result.status, 'warn')
  assert.match(result.detail, /not read.*merged guide/)
  assert.equal(guideSourcesCheck({ view: sourcesView(), grabber: { enabled: false, url: POINTED.url }, nowMs: SOURCES_NOW }).status, 'warn')
})

const upcomingRow = ({ now, startH, hours }) => ({
  uuid: `u-${startH}`,
  disp_title: 'Evening News',
  channel: 'ch-a',
  channelname: 'Channel A',
  start: Math.round((now + startH * HOUR_MS) / 1000),
  stop: Math.round((now + (startH + hours) * HOUR_MS) / 1000),
  enabled: true,
})

const spaceCheck = async ({ freeGb, upcoming = [], ...overrides }) => {
  const now = Date.now()
  const routes = { ...healthyRoutes({ now }), '/api/dvr/entry/grid_upcoming': () => ({ entries: upcoming.map((u) => upcomingRow({ now, ...u })) }) }
  const statfs = async () => ({ bavail: (freeGb * GB) / 4096, bsize: 4096, blocks: (100 * GB) / 4096 })
  const recordingSamples = async () => [1, 2, 3].map(() => ({ channelId: 'ch-a', size: 2 * GB, durationS: 3600 }))
  return byId(await runAgainst({ routes, now, statfs, recordingSamples, ...overrides }))['disk.free']
}

test('disk.free: says how many hours of recording fit', async () => {
  const check = await spaceCheck({ freeGb: 50 })
  assert.equal(check.status, 'pass')
  assert.match(check.detail, /Room for about 25 hrs of\u00a0recording\./)
})

test('disk.free: warns when the next 7 days of recordings need more than the free space', async () => {
  const check = await spaceCheck({ freeGb: 30, upcoming: [{ startH: 1, hours: 10 }, { startH: 30, hours: 10 }] })
  assert.equal(check.status, 'warn')
  assert.match(check.fix, /next 7 days of scheduled recordings need about 40 GB, but 30 GB is free/)
})

test('disk.free: names a disk shared by recordings and the library once', async () => {
  const now = Date.now()
  const statfs = async () => ({ bavail: (61.4 * GB) / 4096, bsize: 4096, blocks: (1000 * GB) / 4096 })
  const probeHardlink = async () => ({ hardlinks: true, sameDevice: true })
  const check = byId(await runAgainst({ routes: healthyRoutes({ now }), now, statfs, probeHardlink }))['disk.free']
  assert.match(check.detail, /^61 GB free \(6% of the disk\) for recordings and the library\./)
})

test('disk.free: an unanswered hardlink probe counts one copy, not two', async () => {
  const probeHardlink = async () => ({ hardlinks: null, sameDevice: null })
  const check = await spaceCheck({ freeGb: 50, upcoming: [{ startH: 1, hours: 20 }], probeHardlink })
  assert.equal(check.status, 'pass')
})

test('disk.free: slow reads still give the hours line well inside the check timeout', async () => {
  const never = () => new Promise(() => {})
  const startedAt = Date.now()
  const check = await spaceCheck({
    freeGb: 50,
    upcoming: [{ startH: 1, hours: 40 }],
    timeoutMs: 600,
    recordingSamples: never,
    probeHardlink: never,
    spacePolicies: never,
  })
  assert.equal(check.status, 'pass')
  assert.match(check.detail, /Room for about 15 hrs of\u00a0recording\./)
  assert.ok(Date.now() - startedAt < 3000)
})

test('disk.free: under the hard minimum still fails', async () => {
  const check = await spaceCheck({ freeGb: 5, upcoming: [{ startH: 1, hours: 10 }] })
  assert.equal(check.status, 'fail')
})

test('seriesTitlesCheck: a series with nothing under its own title warns and links to the series', () => {
  const check = seriesTitlesCheck({ warnings: [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'] }] })
  assert.equal(check.status, 'warn')
  assert.equal(check.detail, '“Survivor” has nothing in the guide, but “Survivor Australia” does.')
  assert.equal(check.fix, 'Turn that title on in the series to record it.')
  assert.equal(check.action.href, '#/settings/system/series')
})

test('seriesTitlesCheck: an automatic switch on passes with its notice, and nothing to say hides the check', () => {
  const check = seriesTitlesCheck({ notices: [{ seriesTitle: 'Big Brother', title: 'Big Brother Australia' }] })
  assert.equal(check.status, 'pass')
  assert.equal(check.detail, '“Big Brother” now also records “Big Brother Australia”, the guide\'s new title for it.')
  assert.equal(seriesTitlesCheck({}).status, 'hidden')
})

test('runDoctor: the other titles warning sits with the guide checks', async () => {
  const now = Date.now()
  const titleWarnings = async () => [{ seriesTitle: 'Survivor', titles: ['Survivor Australia'] }]
  const check = byId(await runAgainst({ routes: healthyRoutes({ now }), now, titleWarnings }))['guide.other-titles']
  assert.equal(check.group, 'guide')
  assert.equal(check.title, 'Other titles')
  assert.equal(check.status, 'warn')
})

const appsLoginRoutes = ({ now }) => {
  const healthy = healthyRoutes({ now })
  const readable = new Set(['/api/serverinfo', '/api/channel/grid', '/api/epg/events/grid', '/api/dvr/entry/grid_upcoming', '/api/idnode/load'])
  return Object.fromEntries(Object.entries(healthy).map(([route, reply]) => [route, readable.has(route) ? reply : refuse(403)]))
}

test('runDoctor: a Freetvbox reached with the login for other apps fails no check, and names the box', async () => {
  const now = Date.now()
  const idle = JSON.parse(readFileSync(new URL('./fixtures/freetvbox/apps-tuners-idle.json', import.meta.url), 'utf8'))
  const report = await runAgainst({ routes: appsLoginRoutes({ now }), now, freetvbox: async () => ({ state: 'ok', box: true, reply: idle }) })
  const checks = byId(report)
  assert.deepEqual([checks['tvh.box'].status, checks['tvh.box'].detail], ['pass', 'Freetvbox box: 4 tuners.'])
  assert.deepEqual(report.checks.filter((c) => c.status === 'fail').map((c) => [c.id, c.detail]), [])
  assert.match(checks['paths.match'].detail, /login for other apps cannot read where the box saves recordings/)
  for (const id of ['tvh.rights', 'tvh.open', 'tvh.tuners', 'guide.sources']) assert.equal(checks[id], undefined, id)
})

test('runDoctor: without a box there is no Freetvbox check', async () => {
  const now = Date.now()
  assert.equal(byId(await runAgainst({ routes: healthyRoutes({ now }), now }))['tvh.box'], undefined)
})
