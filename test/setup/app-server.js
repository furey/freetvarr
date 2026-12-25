import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs/promises'
import http from 'node:http'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import Database from 'better-sqlite3'

const ROOT = new URL('../../', import.meta.url).pathname
const START_LIMIT_MS = 30_000

export const startAppWith = async ({ tvheadendUrl }) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'freetvarr-app-'))
  const port = await freePort()
  const options = {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_TEST_CONTEXT: '',
      PORT: String(port),
      DB_PATH: path.join(dir, 'state.db'),
      RECORDINGS_ROOT: dir,
      MEDIA_ROOT: dir,
    },
  }
  await promisify(execFile)(process.execPath, ['node_modules/knex/bin/cli.js', 'migrate:latest'], options)
  const database = new Database(options.env.DB_PATH)
  database.prepare('insert into settings (key, value) values (?, ?)').run('tvh_url', tvheadendUrl)
  database.close()
  const child = spawn(process.execPath, ['--import', './test/setup/no-outbound-network.js', 'src/server.js'], {
    ...options,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const output = []
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => output.push(String(chunk)))
  const url = `http://127.0.0.1:${port}`
  const stop = async () => {
    if (child.exitCode == null) {
      child.kill('SIGKILL')
      await once(child, 'exit')
    }
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 })
  }
  try {
    await untilHealthy({ url, child })
  } catch (err) {
    await stop()
    throw new Error(`${err.message}\n${output.join('')}`)
  }
  const token = await fetch(`${url}/api/csrf-token`)
  const cookie = token.headers.get('set-cookie').split(';')[0]
  const headers = { 'Content-Type': 'application/json', 'x-csrf-token': (await token.json()).token, cookie }
  const send = async (method, route, body) => resultOf(await fetch(`${url}${route}`, { method, headers, body: JSON.stringify(body) }))
  return {
    stop,
    output,
    get: async (route) => resultOf(await fetch(`${url}${route}`)),
    post: (route, body) => send('POST', route, body),
    put: (route, body) => send('PUT', route, body),
  }
}

const resultOf = async (res) => ({ status: res.status, body: await res.json() })

const freePort = async () => {
  const probe = net.createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const { port } = probe.address()
  probe.close()
  await once(probe, 'close')
  return port
}

const untilHealthy = async ({ url, child }) => {
  const until = Date.now() + START_LIMIT_MS
  while (Date.now() < until) {
    if (child.exitCode != null) throw new Error(`the server stopped with code ${child.exitCode}`)
    if (await fetch(`${url}/healthz`).then((res) => res.ok, () => false)) return
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  throw new Error('the server did not start in time')
}

export const startFakeTvheadend = async () => {
  const tvh = { events: [], entries: [], autorecs: [], channels: [], calls: [], fail: {} }
  const held = []
  tvh.release = () => held.splice(0).forEach((resume) => resume())
  const server = http.createServer(async (req, res) => {
    const { pathname, searchParams: query } = new URL(req.url, 'http://tvh')
    let body = ''
    for await (const chunk of req) body += chunk
    const form = new URLSearchParams(body)
    const name = pathname.replace('/api/', '')
    tvh.calls.push({ name, query: Object.fromEntries(query), form: Object.fromEntries(form) })
    if (tvh.fail[name] === 'hang') await new Promise((resolve) => { held.push(resolve) })
    if (res.destroyed) return
    const failure = tvh.fail[name]
    const answer = failure ? null : (answers[name] ?? (() => ({})))({ tvh, query, form })
    res.statusCode = failure ?? (answer ? 200 : 400)
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(answer ?? {}))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  tvh.url = `http://127.0.0.1:${server.address().port}`
  tvh.stop = () => {
    tvh.fail = {}
    tvh.release()
    server.closeAllConnections()
    server.close()
  }
  return tvh
}

export const dvrEntryOf = (uuid, event, extra = {}) => {
  const nowS = Math.floor(Date.now() / 1000)
  return {
    uuid, broadcast: event.eventId, disp_title: event.title, disp_subtitle: event.subtitle, disp_description: event.description,
    channel: event.channelUuid, start: event.start, stop: event.stop, uri: event.episodeUri,
    sched_status: event.start <= nowS ? 'recording' : 'scheduled', create: nowS - 20 * 60, enabled: true, ...extra,
  }
}

const removeEntry = ({ tvh, form }) => {
  tvh.entries = tvh.entries.filter((entry) => entry.uuid !== form.get('uuid'))
  return {}
}

const answers = {
  'channel/grid': ({ tvh }) => ({ entries: tvh.channels.map((uuid, i) => ({ uuid, number: i + 1, name: uuid, enabled: true })) }),
  'epg/events/grid': ({ tvh, query }) => {
    const entries = tvh.events
      .filter((event) => !query.has('channel') || event.channelUuid === query.get('channel'))
      .sort((a, b) => a.start - b.start)
    return { entries, totalCount: entries.length }
  },
  'epg/events/load': ({ tvh, query }) => ({ entries: tvh.events.filter((event) => String(event.eventId) === query.get('eventId')) }),
  'dvr/entry/grid_upcoming': ({ tvh }) => ({ entries: tvh.entries }),
  'dvr/config/grid': () => ({ entries: [{ uuid: 'cfg', name: '' }] }),
  'dvr/autorec/grid': ({ tvh }) => ({ entries: tvh.autorecs }),
  'dvr/autorec/create': ({ tvh, form }) => {
    const uuid = `rule-${tvh.autorecs.length + 1}`
    tvh.autorecs.push({ uuid, ...JSON.parse(form.get('conf')) })
    return { uuid }
  },
  'dvr/entry/create_by_event': ({ tvh, form }) => {
    const event = tvh.events.find((e) => String(e.eventId) === form.get('event_id'))
    if (!event) return null
    tvh.entries.push(dvrEntryOf(`made-${event.eventId}`, event))
    return { uuid: [`made-${event.eventId}`] }
  },
  'dvr/entry/stop': removeEntry,
  'dvr/entry/cancel': removeEntry,
  'dvr/entry/remove': removeEntry,
  'idnode/save': ({ tvh, form }) => {
    const node = JSON.parse(form.get('node'))
    Object.assign(tvh.entries.find((entry) => entry.uuid === node.uuid) ?? {}, node)
    return {}
  },
}
