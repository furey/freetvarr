const QUICK_MS = new Map([[45_000, 1500], [90_000, 3000]])
const originalSetTimeout = globalThis.setTimeout

globalThis.setTimeout = (task, ms, ...args) => originalSetTimeout(task, QUICK_MS.get(ms) ?? ms, ...args)
