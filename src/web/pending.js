export const PENDING_MIN_MS = 300
export const CHECK_MIN_MS = 1000

export const remainingHoldMs = ({ startedAt, now, minMs = PENDING_MIN_MS }) =>
  Math.max(0, minMs - Math.max(0, now - startedAt))

export const holdAtLeast = async ({ task, minMs = PENDING_MIN_MS, clock = Date.now, wait = waitMs }) => {
  const startedAt = clock()
  try {
    return await task()
  } finally {
    const remaining = remainingHoldMs({ startedAt, now: clock(), minMs })
    if (remaining > 0) await wait(remaining)
  }
}

export const holdCheck = (task, options = {}) => holdAtLeast({ ...options, task, minMs: CHECK_MIN_MS })

export const fieldAfterCheck = ({ asked, now, answer }) => (now === asked ? answer : now)

export const runNow = (task) => task()

const waitMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
