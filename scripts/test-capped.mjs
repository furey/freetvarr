import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

const DEFAULT_CAP_SECONDS = 300
const KILL_GRACE_MS = 5000
const GROUP_POLL_MS = 100
const TIMED_OUT_EXIT_CODE = 124

const runCapped = ({ command, args, capSeconds }) => {
  const child = spawn(command, args, { stdio: 'inherit', detached: true })
  const deadline = setTimeout(() => {
    process.stderr.write(`\ntest-capped: no exit after ${capSeconds} s, killing the test process group\n`)
    process.exitCode = TIMED_OUT_EXIT_CODE
    endGroup(child.pid)
  }, capSeconds * 1000)
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => endGroup(child.pid))
  }
  child.on('error', (err) => {
    clearTimeout(deadline)
    process.stderr.write(`test-capped: could not start ${command}: ${err.message}\n`)
    process.exit(1)
  })
  child.on('exit', async (code, signal) => {
    clearTimeout(deadline)
    await endGroup(child.pid)
    process.exit(process.exitCode ?? code ?? (signal ? 1 : 0))
  })
}

const endGroup = async (pid) => {
  signalGroup(pid, 'SIGTERM')
  const giveUpAt = Date.now() + KILL_GRACE_MS
  while (groupAlive(pid) && Date.now() < giveUpAt) await sleep(GROUP_POLL_MS)
  signalGroup(pid, 'SIGKILL')
}

const groupAlive = (pid) => signalGroup(pid, 0)

const signalGroup = (pid, signal) => {
  try {
    process.kill(-pid, signal)
    return true
  } catch (err) {
    if (err.code === 'ESRCH') return false
    throw err
  }
}

const capSecondsOf = (value) => {
  const seconds = Number(value)
  return Number.isFinite(seconds) && seconds > 0 ? seconds : DEFAULT_CAP_SECONDS
}

const [command, ...args] = process.argv.slice(2)
if (!command) {
  process.stderr.write('usage: TEST_CAP_SECONDS=300 node scripts/test-capped.mjs <command> [args...]\n')
  process.exit(2)
}
runCapped({ command, args, capSeconds: capSecondsOf(process.env.TEST_CAP_SECONDS) })
