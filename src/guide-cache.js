export const createGuideCache = ({ load, staleRetryMs, renewEveryMs = 60_000, renewWaitMs = 2000, now = Date.now }) => {
  let cached = null
  let inflight = null
  let generation = 0
  let failedDay = null
  let renewal = null
  let renewalWait = null
  let renewedAt = -Infinity

  const get = async (startMs) => {
    const isSameDay = cached?.startMs === startMs
    if (isSameDay && renewalWait) return renewalWait
    if (isSameDay && cached.expiresAt > now()) return cached
    if (!isSameDay && cached && failedDay?.startMs === startMs && failedDay.until > now()) return cached
    const reload = reloadFor(startMs)
    if (!isSameDay) return reload
    reload.catch(() => {})
    return cached
  }

  const reloadFor = (startMs) => {
    if (inflight?.startMs === startMs) return inflight.promise
    generation += 1
    const started = generation
    const isCurrent = () => started === generation
    const promise = load(startMs)
      .then((guide) => {
        if (isCurrent()) cached = guide
        return guide
      })
      .catch((err) => {
        if (!isCurrent() || !cached) throw err
        if (cached.startMs !== startMs) failedDay = { startMs, until: now() + staleRetryMs }
        cached = { ...cached, stale: true, expiresAt: now() + staleRetryMs }
        return cached
      })
      .finally(() => {
        if (inflight?.promise === promise) inflight = null
      })
    inflight = { startMs, promise }
    return promise
  }

  const renew = (startMs) => {
    if (renewal || now() - renewedAt < renewEveryMs) return
    renewedAt = now()
    const started = reloadFor(startMs).finally(() => {
      if (renewal === started) renewal = null
    })
    renewal = started
    started.catch(() => {})
    waitForRenewal(started)
  }

  const waitForRenewal = (started) => {
    let timer = null
    const limit = new Promise((resolve) => { timer = setTimeout(resolve, renewWaitMs) })
    const wait = Promise.race([started, limit]).catch(() => null).then((guide) => {
      clearTimeout(timer)
      if (renewalWait === wait) renewalWait = null
      return guide || cached || started
    })
    renewalWait = wait
    wait.catch(() => {})
  }

  const clear = () => {
    renewal = null
    renewalWait = null
    generation += 1
    cached = null
    inflight = null
    failedDay = null
  }

  return { get, peek: () => cached, renew, clear }
}
