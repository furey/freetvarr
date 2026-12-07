import { computed, nextTick, onUnmounted, ref, watch } from '/vendor/vue.esm-browser.prod.js'
import { overlayStack } from '/overlay-stack.js'
import { ArrowLeftIcon } from '/components/icons.js'
import { closeTrailer, reportUnplayable, trailerOnTv, trailerPlayer } from '/shared/trailer-session.js'
import {
  CANT_PLAY_TEXT,
  PAGE_ERROR_TEXT,
  TRAILER_REFERRER_POLICY,
  YOUTUBE_EMBED_ORIGIN,
  YOUTUBE_IFRAME_API_URL,
  isUnplayableCode,
  trailerEmbedUrlOf,
  youtubeWatchUrlOf,
} from '/trailer-display.js'

export const TrailerPlayer = {
  components: { 'arrow-left-icon': ArrowLeftIcon },
  template: `
    <teleport to="body">
    <transition name="pl-fade">
    <div v-if="trailerPlayer.open" class="pl-backdrop trailer-backdrop" role="dialog" aria-modal="true" :aria-label="trailerPlayer.heading" :style="{ zIndex }">
      <div class="pl-frame trailer-frame">
        <header class="pl-top">
          <button ref="closeButton" type="button" class="pl-round" aria-label="Close" @click="closeTrailer"><arrow-left-icon /></button>
          <div class="pl-heading">
            <h2 class="pl-title">{{ trailerPlayer.heading }}</h2>
            <p class="pl-subtitle">From YouTube</p>
          </div>
        </header>
        <div v-if="!trailerPlayer.failed" class="trailer-stage">
          <div class="trailer-screen">
            <iframe ref="iframeEl" :key="trailerPlayer.videoId" class="trailer-iframe" :referrerpolicy="referrerPolicy" :src="embedUrl"
              :title="trailerPlayer.heading" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>
          </div>
          <a class="trailer-open-link" :href="watchUrl" target="_blank" rel="noopener noreferrer">Open in YouTube <external-link-icon /></a>
        </div>
        <div v-else class="pl-ended trailer-cant-play" role="alert">
          <p class="pl-ended-message">{{ trailerPlayer.pageError ? pageErrorText : cantPlayText }}</p>
          <div class="pl-ended-actions">
            <a class="ui-button ui-button-primary" :href="watchUrl" target="_blank" rel="noopener noreferrer"><external-link-icon /> Open in YouTube</a>
            <button type="button" class="ui-button ui-button-secondary" @click="closeTrailer">Close</button>
          </div>
        </div>
      </div>
    </div>
    </transition>
    </teleport>
  `,
  setup() {
    const iframeEl = ref(null)
    const closeButton = ref(null)
    const zIndex = ref(null)
    let layerId = null
    let player = null
    let returnFocus = null

    const embedUrl = computed(() => trailerEmbedUrlOf({
      videoId: trailerPlayer.videoId,
      origin: window.location.origin,
      autoplay: trailerPlayer.autoplay,
    }))
    const watchUrl = computed(() => youtubeWatchUrlOf(trailerPlayer.videoId))

    const onPlayerError = (event) => {
      if (!isUnplayableCode(event?.data) || !trailerPlayer.open) return
      reportUnplayable({ videoId: trailerPlayer.videoId, code: event.data })
    }

    const attachPlayer = async () => {
      const element = iframeEl.value
      const YT = await loadIframeApi().catch(() => null)
      if (!YT?.Player || !element?.isConnected || element !== iframeEl.value) return
      player = new YT.Player(element, { host: YOUTUBE_EMBED_ORIGIN, events: { onError: onPlayerError } })
    }

    const detachPlayer = () => {
      try { player?.stopVideo?.() } catch { /* ignore */ }
      player = null
    }

    const onKeydown = (event) => {
      if (event.key !== 'Escape' || (layerId != null && !overlayStack.isTop(layerId))) return
      event.stopImmediatePropagation()
      event.preventDefault()
      closeTrailer()
    }

    const opened = async () => {
      returnFocus = document.activeElement
      const layer = overlayStack.push({ onBack: closeTrailer })
      layerId = layer.id
      zIndex.value = layer.zIndex
      window.addEventListener('keydown', onKeydown, true)
      await nextTick()
      closeButton.value?.focus()
      attachPlayer()
    }

    const closed = () => {
      detachPlayer()
      window.removeEventListener('keydown', onKeydown, true)
      if (layerId != null) overlayStack.remove(layerId)
      layerId = null
      if (returnFocus?.isConnected) returnFocus.focus()
      returnFocus = null
    }

    watch(() => trailerPlayer.open, (open) => (open ? opened() : closed()))
    watch(() => trailerPlayer.failed, (failed) => { if (failed) detachPlayer() })
    watch(trailerOnTv, (onTv) => { if (onTv) closeTrailer() })
    onUnmounted(closed)

    return {
      trailerPlayer, iframeEl, closeButton, zIndex, embedUrl, watchUrl, closeTrailer,
      referrerPolicy: TRAILER_REFERRER_POLICY,
      cantPlayText: CANT_PLAY_TEXT,
      pageErrorText: PAGE_ERROR_TEXT,
    }
  },
}

let iframeApi = null

const loadIframeApi = () => {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  iframeApi ??= new Promise((resolve, reject) => {
    const earlierReady = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      earlierReady?.()
      resolve(window.YT)
    }
    const script = document.createElement('script')
    script.src = YOUTUBE_IFRAME_API_URL
    script.async = true
    script.onerror = () => {
      iframeApi = null
      reject(new Error('The YouTube player API did not load'))
    }
    document.head.append(script)
  })
  return iframeApi
}
