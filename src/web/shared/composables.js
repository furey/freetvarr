import { ref, onBeforeUpdate, onMounted, onUnmounted, onUpdated, watch } from '/vendor/vue.esm-browser.prod.js'
import { easeHeightChange } from '/shared/ease-height.js'
import { syncStatus } from '/shared/sync-status.js'
import { toast, dismissToast } from '/shared/toast.js'

export const useMediaQuery = (query) => {
  const list = window.matchMedia(query)
  const matches = ref(list.matches)
  const update = () => { matches.value = list.matches }
  onMounted(() => list.addEventListener('change', update))
  onUnmounted(() => list.removeEventListener('change', update))
  return matches
}

export const useFlash = () => {
  const flash = ({ msg, kind = 'ok' }) => toast({ text: msg, kind })
  const flashUntilSyncDone = ({ msg, kind = 'ok' }) => {
    const id = toast({ text: msg, kind, persist: true })
    const clear = () => {
      dismissToast(id)
      stop()
      clearTimeout(safetyTimer)
    }
    const stop = watch(() => syncStatus.value.activeSyncId, (curr, prev) => {
      if (!curr && prev) clear()
    })
    const safetyTimer = setTimeout(clear, SYNC_FLASH_SAFETY_MS)
  }
  return { flash, flashUntilSyncDone }
}

export const nextPaint = () => new Promise((resolve) => {
  requestAnimationFrame(() => requestAnimationFrame(resolve))
})

export const FLASH_DEFAULT_MS = 4500

const SYNC_FLASH_SAFETY_MS = 60_000

export const useEasedRowHeight = (rowOf) => {
  let fromHeight = 0
  onBeforeUpdate(() => { fromHeight = rowOf()?.offsetHeight ?? 0 })
  onUpdated(() => easeHeightChange({ el: rowOf(), fromHeight }))
}
