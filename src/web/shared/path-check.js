import { ref, reactive } from '/vendor/vue.esm-browser.prod.js'
import { api } from '/shared/api.js'
import { holdCheck } from '/pending.js'
import { FLASH_DEFAULT_MS } from '/shared/composables.js'
import { createClearTimer } from '/status-timer.js'
import { FREETVBOX_RECORDING_PATH_TEXT } from '/freetvbox-text.js'

export const makeStatus = () => {
  const text = ref('')
  const kind = ref('ok')
  const clearLater = createClearTimer({ clear: () => (text.value = '') })
  const set = (msg, k = 'ok', ms = FLASH_DEFAULT_MS) => {
    text.value = msg
    kind.value = k
    clearLater(ms)
  }
  const clear = () => {
    clearLater(0)
    text.value = ''
  }
  return [text, kind, set, clear]
}

export const usePathCheck = (request) => {
  const checking = ref(false)
  const [text, kind, set] = makeStatus()
  let latest = 0
  const run = async () => {
    const asked = ++latest
    const showIfWanted = (...result) => { if (asked === latest) set(...result, 0) }
    checking.value = true
    try {
      const result = await holdCheck(request)
      showIfWanted(result.text, result.kind)
    } catch (err) {
      showIfWanted(`Check failed: ${err.message}`, 'err')
    } finally {
      checking.value = false
    }
  }
  const show = (result) => set(result.text, result.kind, 0)
  const clear = () => {
    latest += 1
    text.value = ''
  }
  return reactive({ checking, text, kind, run, show, clear })
}

export const mediaFolderStatus = async (path) =>
  describeMediaFolder(await api('POST', '/api/media-root-test', { path }))

export const describeMediaFolder = (r) => (r.ok
  ? { text: `${r.path} is writable.`, kind: 'ok' }
  : { text: r.error, kind: 'err' })

export const recordingsFolderStatus = async ({ path, mediaRoot }) =>
  describeRecordingsFolder(await api('POST', '/api/recordings-root-test', { path, media_root: mediaRoot }))

export const describeRecordingsFolder = (r) => {
  if (!r.ok) return { text: r.error, kind: 'err' }
  if (r.hardlinks === false) {
    const where = r.sameDevice
      ? 'is on the same disk as the media root but in a separate mount'
      : 'is on a different disk from the media root'
    return {
      text: `${r.path} is readable, but it ${where}, so imports copy each file instead of hardlinking it.`,
      kind: 'info',
    }
  }
  const hardlinks = r.hardlinks ? '. Recordings can move into the TV library folder instantly, without copying' : ''
  return { text: `${r.path} is readable${hardlinks}.`, kind: 'ok' }
}

export const tvhRecordingsPathStatus = async ({ path, fill }) =>
  describeTvhRecordingsPath({ r: await api('POST', '/api/tvh-recordings-path-check', { path }), fill })

export const describeTvhRecordingsPath = ({ r, fill }) => {
  if (r.ok === false) return { text: r.error, kind: 'err' }
  if (r.unreadable) return { text: FREETVBOX_RECORDING_PATH_TEXT, kind: 'info' }
  if (!r.tvhPath) {
    return { text: 'TVHeadend has no recording path. Set one in its DVR profile.', kind: 'err' }
  }
  if (!r.configured) {
    fill(r.tvhPath)
    return { text: `Filled in from TVHeadend: ${r.tvhPath}. Save to keep it.`, kind: 'ok' }
  }
  if (r.matches) return { text: `TVHeadend records to ${r.tvhPath}.`, kind: 'ok' }
  return { text: `TVHeadend records to ${r.tvhPath}, not ${r.configured}.`, kind: 'err' }
}
