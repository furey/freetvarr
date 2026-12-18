import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildReleaseAssets, checkReleaseAssets, stampInstallScript } from '../scripts/release-assets.mjs'

const ROOT = path.join(import.meta.dirname, '..')
const VERSION = '9.8.7'
const LATEST_INSTALL_URL = 'https://github.com/furey/freetvarr/releases/latest/download/install.sh'
const COMPOSE_URL = `https://github.com/furey/freetvarr/releases/download/${VERSION}/docker-compose.example.yml`

test('the release assets carry the version and the compose hash', (t) => {
  const outDir = tempDir(t)
  buildFromWorkingTree(outDir)
  const install = fs.readFileSync(path.join(outDir, 'install.sh'), 'utf8')
  const compose = fs.readFileSync(path.join(outDir, 'docker-compose.example.yml'))
  assert.match(install, new RegExp(`^RELEASE="${VERSION}"$`, 'm'))
  assert.match(install, new RegExp(`^COMPOSE_SHA256="${sha256(compose)}"$`, 'm'))
  const hwaccel = fs.readFileSync(path.join(outDir, 'docker-compose.hwaccel.example.yml'))
  assert.equal(fs.readFileSync(path.join(outDir, 'SHA256SUMS'), 'utf8'), [
    `${sha256(compose)}  docker-compose.example.yml`,
    `${sha256(hwaccel)}  docker-compose.hwaccel.example.yml`,
    `${sha256(install)}  install.sh`
  ].map((line) => `${line}\n`).join(''))
})

test('the asset check refuses a compose file that changed after stamping', (t) => {
  const outDir = tempDir(t)
  buildFromWorkingTree(outDir)
  fs.appendFileSync(path.join(outDir, 'docker-compose.example.yml'), '# changed\n')
  assert.throws(() => checkReleaseAssets({ version: VERSION, outDir }), /wrong compose hash/)
})

test('stamping needs exactly one empty RELEASE line', () => {
  assert.throws(() => stampInstallScript({ installText: 'echo hi\n', version: VERSION, composeSha256: 'a' }),
    /exactly one RELEASE="" line, found 0/)
  assert.throws(() => stampInstallScript({ installText: 'RELEASE=""\n', version: 'main', composeSha256: 'a' }),
    /not a release version/)
})

test('a stamped install.sh installs the compose file whose hash matches', (t) => {
  const { assets, run } = installHarness(t)
  const result = run(path.join(assets, 'install.sh'))
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(fs.readFileSync(path.join(result.installDir, 'docker-compose.yml')),
    fs.readFileSync(path.join(assets, 'docker-compose.example.yml')))
  assert.deepEqual(result.urls, [COMPOSE_URL])
})

test('a stamped install.sh stops and writes nothing when the compose hash differs', (t) => {
  const { assets, served, run } = installHarness(t)
  fs.appendFileSync(path.join(served, 'docker-compose.example.yml'), 'services: {}\n')
  const result = run(path.join(assets, 'install.sh'))
  assert.equal(result.status, 1)
  assert.match(result.stderr, /does not match release 9\.8\.7/)
  assert.deepEqual(fs.readdirSync(result.installDir), [])
})

test('the unstamped install.sh runs the install.sh of the latest release', (t) => {
  const { run } = installHarness(t)
  const result = run(path.join(ROOT, 'install.sh'))
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(result.urls, [LATEST_INSTALL_URL, COMPOSE_URL])
  assert.ok(fs.existsSync(path.join(result.installDir, 'docker-compose.yml')))
})

test('the unstamped install.sh refuses a latest release with no version stamp', (t) => {
  const { served, run } = installHarness(t)
  fs.copyFileSync(path.join(ROOT, 'install.sh'), path.join(served, 'install.sh'))
  const result = run(path.join(ROOT, 'install.sh'))
  assert.equal(result.status, 1)
  assert.match(result.stderr, /not an install\.sh for a version/)
  assert.deepEqual(result.urls, [LATEST_INSTALL_URL])
})

const installHarness = (t) => {
  const assets = tempDir(t)
  const served = tempDir(t)
  const bin = tempDir(t)
  buildFromWorkingTree(assets)
  for (const name of ['install.sh', 'docker-compose.example.yml']) {
    fs.copyFileSync(path.join(assets, name), path.join(served, name))
  }
  writeStub(bin, 'curl', curlStub)
  writeStub(bin, 'docker', dockerStub)
  const run = (script) => {
    const home = tempDir(t)
    const installDir = path.join(home, 'freetvarr')
    const log = path.join(home, 'curl.log')
    const result = spawnSync('sh', [script], {
      cwd: home,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FREETVARR_DIR: installDir,
        STUB_SERVED: served, STUB_LOG: log, NO_COLOR: '1', FREETVARR_FORWARDED: '' }
    })
    const urls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : []
    return { ...result, installDir, urls }
  }
  return { assets, served, run }
}

const curlStub = `#!/bin/sh
out=""
url=""
while [ $# -gt 0 ]; do
  case "$1" in
    -o) out="$2"; shift ;;
    https://*) url="$1" ;;
  esac
  shift
done
printf '%s\\n' "$url" >> "$STUB_LOG"
cp "$STUB_SERVED/\${url##*/}" "$out"
`

const dockerStub = `#!/bin/sh
case "$*" in
  "compose ps --all --quiet") echo started ;;
esac
exit 0
`

const writeStub = (dir, name, text) => fs.writeFileSync(path.join(dir, name), text, { mode: 0o755 })

const buildFromWorkingTree = (outDir) => buildReleaseAssets({
  version: VERSION,
  outDir,
  readFile: (file) => fs.readFileSync(path.join(ROOT, file), 'utf8')
})

const tempDir = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'freetvarr-release-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

const sha256 = (data) => createHash('sha256').update(data).digest('hex')
