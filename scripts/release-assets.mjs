import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

export const ASSET_NAMES = ['install.sh', 'docker-compose.example.yml', 'SHA256SUMS']
export const LATEST_INSTALL_URL = 'https://github.com/furey/freetvarr/releases/latest/download/install.sh'

export const stampInstallScript = ({ installText, version, composeSha256 }) => {
  requireVersion(version)
  const stamped = replaceOnce(installText, 'RELEASE=""', `RELEASE="${version}"`)
  return replaceOnce(stamped, 'COMPOSE_SHA256=""', `COMPOSE_SHA256="${composeSha256}"`)
}

export const buildReleaseAssets = ({ version, outDir, readFile = readFromTag(version) }) => {
  requireVersion(version)
  const composeText = readFile('docker-compose.example.yml')
  const composeSha256 = sha256(composeText)
  const installText = stampInstallScript({ installText: readFile('install.sh'), version, composeSha256 })
  fs.rmSync(outDir, { recursive: true, force: true })
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, 'install.sh'), installText, { mode: 0o755 })
  fs.writeFileSync(path.join(outDir, 'docker-compose.example.yml'), composeText)
  fs.writeFileSync(path.join(outDir, 'SHA256SUMS'), sumsText({
    'docker-compose.example.yml': composeSha256,
    'install.sh': sha256(installText)
  }))
  return checkReleaseAssets({ version, outDir })
}

export const checkReleaseAssets = ({ version, outDir }) => {
  const paths = ASSET_NAMES.map((name) => path.join(outDir, name))
  const missing = paths.filter((file) => !fs.existsSync(file))
  if (missing.length) throw new Error(`missing release assets: ${missing.join(', ')}`)
  const [installPath, composePath, sumsPath] = paths
  const installText = fs.readFileSync(installPath, 'utf8')
  const composeSha256 = sha256(fs.readFileSync(composePath))
  if (!installText.includes(`\nRELEASE="${version}"\n`)) throw new Error(`install.sh is not stamped with ${version}`)
  if (!installText.includes(`\nCOMPOSE_SHA256="${composeSha256}"\n`)) throw new Error('install.sh has the wrong compose hash')
  const expectedSums = sumsText({ 'docker-compose.example.yml': composeSha256, 'install.sh': sha256(installText) })
  if (fs.readFileSync(sumsPath, 'utf8') !== expectedSums) throw new Error('SHA256SUMS does not match the assets')
  execFileSync('sh', ['-n', installPath])
  return paths
}

const publishRelease = async ({ version, notesFile, outDir }) => {
  const assets = buildReleaseAssets({ version, outDir })
  execFileSync('gh', ['release', 'create', version, ...assets,
    '--title', `v${version}`, '--notes-file', notesFile], { stdio: 'inherit' })
  await confirmLatestInstall(version)
}

const confirmLatestInstall = async (version) => {
  const response = await fetch(LATEST_INSTALL_URL)
  const text = response.ok ? await response.text() : ''
  if (!text.includes(`\nRELEASE="${version}"\n`)) {
    throw new Error(`${LATEST_INSTALL_URL} does not serve the ${version} install.sh (HTTP ${response.status})`)
  }
  process.stdout.write(`${LATEST_INSTALL_URL} serves the ${version} install.sh\n`)
}

const readFromTag = (version) => (file) => {
  requireTag(version)
  return execFileSync('git', ['show', `refs/tags/${version}:${file}`], { encoding: 'utf8' })
}

const requireTag = (version) => {
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `refs/tags/${version}`], { stdio: 'ignore' })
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

const sumsText = (hashes) => Object.entries(hashes)
  .map(([name, hash]) => `${hash}  ${name}\n`)
  .join('')

const sha256 = (data) => createHash('sha256').update(data).digest('hex')

const runCli = async ([version, flag, notesFile]) => {
  const outDir = path.join(import.meta.dirname, '..', 'dist', 'release')
  if (flag === '--publish' && notesFile) return publishRelease({ version, notesFile, outDir })
  if (flag) throw new Error('usage: release-assets.mjs X.Y.Z [--publish notes.md]')
  const assets = buildReleaseAssets({ version, outDir })
  process.stdout.write(`${assets.join('\n')}\n`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`release-assets: ${error.message}\n`)
    process.exit(1)
  })
}
