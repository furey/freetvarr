import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

export const ASSET_NAMES = ['install.sh', 'docker-compose.example.yml', 'docker-compose.hwaccel.example.yml', 'SHA256SUMS']
export const LATEST_INSTALL_URL = 'https://github.com/furey/freetvarr/releases/latest/download/install.sh'

const REPO_ROOT = path.join(import.meta.dirname, '..')
const LATEST_CHECK_DELAYS_MS = [0, 5000, 10000, 20000, 30000]

export const stampInstallScript = ({ installText, version, composeSha256 }) => {
  requireVersion(version)
  const stamped = replaceOnce(installText, 'RELEASE=""', `RELEASE="${version}"`)
  return replaceOnce(stamped, 'COMPOSE_SHA256=""', `COMPOSE_SHA256="${composeSha256}"`)
}

export const buildReleaseAssets = ({ version, outDir, readFile = readFromTag(version) }) => {
  requireVersion(version)
  const composeText = readFile('docker-compose.example.yml')
  const hwaccelText = readFile('docker-compose.hwaccel.example.yml')
  const composeSha256 = sha256(composeText)
  const installText = stampInstallScript({ installText: readFile('install.sh'), version, composeSha256 })
  fs.rmSync(outDir, { recursive: true, force: true })
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, 'install.sh'), installText, { mode: 0o755 })
  fs.writeFileSync(path.join(outDir, 'docker-compose.example.yml'), composeText)
  fs.writeFileSync(path.join(outDir, 'docker-compose.hwaccel.example.yml'), hwaccelText)
  fs.writeFileSync(path.join(outDir, 'SHA256SUMS'), sumsOf([installText, composeText, hwaccelText]))
  return checkReleaseAssets({ version, outDir })
}

export const checkReleaseAssets = ({ version, outDir }) => {
  const paths = ASSET_NAMES.map((name) => path.join(outDir, name))
  const missing = paths.filter((file) => !fs.existsSync(file))
  if (missing.length) throw new Error(`missing release assets: ${missing.join(', ')}`)
  const [installPath, composePath, hwaccelPath, sumsPath] = paths
  const installText = fs.readFileSync(installPath, 'utf8')
  const composeText = fs.readFileSync(composePath, 'utf8')
  if (!installText.includes(`\nRELEASE="${version}"\n`)) throw new Error(`install.sh is not stamped with ${version}`)
  if (!installText.includes(`\nCOMPOSE_SHA256="${sha256(composeText)}"\n`)) {
    throw new Error('install.sh has the wrong compose hash')
  }
  const expectedSums = sumsOf([installText, composeText, fs.readFileSync(hwaccelPath, 'utf8')])
  if (fs.readFileSync(sumsPath, 'utf8') !== expectedSums) throw new Error('SHA256SUMS does not match the assets')
  execFileSync('sh', ['-n', installPath])
  return paths
}

const publishRelease = async ({ version, notesFile, outDir }) => {
  const assets = buildReleaseAssets({ version, outDir })
  execFileSync('gh', ['release', 'create', version, ...assets, '--verify-tag',
    '--title', `v${version}`, '--notes-file', notesFile], { stdio: 'inherit', cwd: REPO_ROOT })
  try {
    await confirmLatestInstall(version)
  } catch (error) {
    throw new Error(`release ${version} is published; only the latest check failed. ${error.message}. `
      + `Run release-assets.mjs ${version} --check to check again.`)
  }
}

const confirmLatestInstall = async (version) => {
  let status = 'no response'
  for (const delay of LATEST_CHECK_DELAYS_MS) {
    await sleep(delay)
    const response = await fetch(LATEST_INSTALL_URL, { signal: AbortSignal.timeout(15000) }).catch(() => null)
    status = response ? `HTTP ${response.status}` : 'no response'
    const text = response?.ok ? await response.text() : ''
    if (text.includes(`\nRELEASE="${version}"\n`)) {
      process.stdout.write(`${LATEST_INSTALL_URL} serves the ${version} install.sh\n`)
      return
    }
  }
  throw new Error(`${LATEST_INSTALL_URL} does not serve the ${version} install.sh (${status})`)
}

const readFromTag = (version) => (file) => {
  requireTag(version)
  return execFileSync('git', ['show', `refs/tags/${version}:${file}`], { encoding: 'utf8', cwd: REPO_ROOT })
}

const requireTag = (version) => {
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `refs/tags/${version}`], { stdio: 'ignore', cwd: REPO_ROOT })
  } catch {
    throw new Error(`tag ${version} not found; finish the release first`)
  }
}

const requireVersion = (version) => {
  if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error(`not a release version: ${version}`)
}

const replaceOnce = (text, line, replacement) => {
  const pattern = new RegExp(`^${line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'gm')
  const count = text.match(pattern)?.length ?? 0
  if (count !== 1) throw new Error(`install.sh needs exactly one ${line} line, found ${count}`)
  return text.replace(pattern, replacement)
}

const sumsOf = ([installText, composeText, hwaccelText]) => [
  [composeText, 'docker-compose.example.yml'],
  [hwaccelText, 'docker-compose.hwaccel.example.yml'],
  [installText, 'install.sh']
].map(([text, name]) => `${sha256(text)}  ${name}\n`).join('')

const sha256 = (data) => createHash('sha256').update(data).digest('hex')

const runCli = async ([version, flag, notesFile]) => {
  const outDir = path.join(REPO_ROOT, 'dist', 'release')
  if (flag === '--publish' && notesFile) return publishRelease({ version, notesFile, outDir })
  if (flag === '--check') return confirmLatestInstall(version)
  if (flag) throw new Error('usage: release-assets.mjs X.Y.Z [--publish notes.md | --check]')
  const assets = buildReleaseAssets({ version, outDir })
  process.stdout.write(`${assets.join('\n')}\n`)
}

const isCli = () => Boolean(process.argv[1]) && import.meta.filename === fs.realpathSync(process.argv[1])

if (isCli()) {
  runCli(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`release-assets: ${error.message}\n`)
    process.exit(1)
  })
}
