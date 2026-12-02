import { ref, computed, watch, onUnmounted } from '/vendor/vue.esm-browser.prod.js'
import { api } from '/shared/api.js'
import { showKeyOf } from '/show-key.js'
import { recordingRowOf } from '/show-page.js'
import {
  nextEpisodeOf,
  upNextPlanOf,
  upNextEpisodeLineOf,
  initialCountdown,
  countdownAfter,
  isCountdownDone,
  UP_NEXT_COUNTDOWN_S,
} from '/play-next.js'

export const UpNextCard = {
  props: {
    imageUrl: { type: String, default: '' },
    title: { type: String, required: true },
    line: { type: String, default: '' },
    counting: Boolean,
    leftS: { type: Number, default: 0 },
  },
  emits: ['play', 'cancel'],
  template: `
    <section class="pl-up-next" aria-label="Up next" @pointerup.stop @dblclick.stop>
      <img v-if="imageUrl" class="pl-up-next-image" :src="imageUrl" alt="" decoding="async">
      <div class="pl-up-next-body">
        <p class="pl-up-next-label">
          <span>Up next</span>
          <span v-if="counting" class="pl-up-next-count" aria-hidden="true">Plays in {{ leftS }} s</span>
        </p>
        <p class="pl-up-next-title">{{ title }}</p>
        <p v-if="line" class="pl-up-next-line">{{ line }}</p>
        <div class="pl-up-next-actions">
          <button type="button" class="ui-button ui-button-sm ui-button-primary" @click="$emit('play')">Play now</button>
          <button type="button" class="ui-button ui-button-sm ui-button-secondary" @click="$emit('cancel')">Cancel</button>
        </div>
      </div>
    </section>
  `,
}

export const useUpNext = ({ playback, isHidden, infoOpen, autoPlay, castFinished, play, focusPlayer }) => {
  const upNext = ref(null)
  const finished = ref(false)
  const countdown = ref(initialCountdown)
  const announcement = ref('')
  let ticker = null

  const remainingS = computed(() => (playback.started && playback.duration > 0
    ? playback.duration - playback.position
    : null))

  const plan = computed(() => upNextPlanOf({
    hasNext: Boolean(upNext.value) && playback.phase === 'playing',
    remainingS: remainingS.value,
    finished: finished.value || castFinished(),
    cancelled: countdown.value.cancelled,
    mini: isHidden(),
    playingOnTv: playback.playingOnTv,
    infoOpen: infoOpen.value,
    autoPlay: autoPlay.value,
    paused: playback.paused,
  }))

  const card = computed(() => {
    const next = upNext.value
    if (!next) return null
    return {
      imageUrl: next.imageUrl,
      title: next.episode.episodeTitle || next.showTitle,
      line: upNextEpisodeLineOf({ ...next.episode, episodeTitle: null }),
    }
  })

  const loadNext = async (recording) => {
    const recordingId = recording.recording_id
    const showKey = showKeyOf(recording.show_title_override || recording.title)
    const show = await api('GET', `/api/library/shows/${encodeURIComponent(showKey)}`).catch(() => null)
    if (playback.recording?.recording_id !== recordingId) return
    const episode = nextEpisodeOf({ show, recordingId })
    if (!episode) return
    const imageSource = episode.image ? `/api/recordings/${encodeURIComponent(episode.recordingId)}/image` : ''
    const imageUrl = imageSource && await isLoadable(imageSource) ? imageSource : ''
    if (playback.recording?.recording_id !== recordingId) return
    upNext.value = { episode, imageUrl, showTitle: show.title || recording.title, kind: show.kind }
  }

  const playNow = () => {
    const next = upNext.value
    if (!next) return
    stopTicker()
    play(recordingRowOf({ ...next.episode, kind: next.kind }))
    focusPlayer()
  }

  const cancel = () => {
    stepCountdown('cancel')
    focusPlayer()
  }

  const stepCountdown = (type) => {
    countdown.value = countdownAfter(countdown.value, { type, nowMs: Date.now() })
  }

  const tick = () => {
    stepCountdown('tick')
    if (isCountdownDone(countdown.value)) playNow()
  }

  const stopTicker = () => {
    clearInterval(ticker)
    ticker = null
  }

  watch(() => [playback.recording?.recording_id, playback.open], ([recordingId, open]) => {
    upNext.value = null
    finished.value = false
    countdown.value = initialCountdown
    stopTicker()
    if (recordingId && open) loadNext(playback.recording)
  }, { immediate: true })

  watch(() => plan.value.counting, (counting) => {
    stopTicker()
    stepCountdown(counting ? 'start' : 'hold')
    if (counting) ticker = setInterval(tick, 250)
  })

  watch(() => plan.value.shown, (shown) => {
    if (!shown && !countdown.value.cancelled) countdown.value = initialCountdown
    announcement.value = shown ? announcementOf({ title: card.value?.title, counting: plan.value.counting }) : ''
  })

  onUnmounted(stopTicker)

  return {
    upNextPlan: plan,
    upNextCard: card,
    upNextLeftS: computed(() => countdown.value.leftS),
    upNextAnnouncement: announcement,
    markFinished: (value) => { finished.value = value },
    playUpNext: playNow,
    cancelUpNext: cancel,
  }
}

const announcementOf = ({ title, counting }) => (counting
  ? `Up next: ${title}, plays in ${UP_NEXT_COUNTDOWN_S} seconds`
  : `Up next: ${title}`)

const isLoadable = (url) => new Promise((resolve) => {
  const image = new Image()
  image.onload = () => resolve(true)
  image.onerror = () => resolve(false)
  image.src = url
})
