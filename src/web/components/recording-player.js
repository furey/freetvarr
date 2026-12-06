import { recordingImageUrlOf } from '/recording-image-url.js'
import { ref, computed, onMounted, watch } from '/vendor/vue.esm-browser.prod.js'
import { adBreakAt, endedPositionOf, fmtPlayTime } from '/playback.js'
import {
  adsText,
  airedRangeText,
  durationText,
  libraryStatusOf,
  libraryStatusText,
  recordingEpisodeLine,
  savesToLine,
  sourceBadgeText,
  watchedPercent,
} from '/recording-info.js'
import { CAPTION_LINE_PERCENT } from '/live-captions.js'
import { PLAYER_CHROME_COMPONENTS } from '/components/player-chrome.js'
import { adMarkersOf, leftPillText, percentWithin, joinedParts, endsAtText } from '/player-labels.js'
import { NO_CAPTIONS_ON_RECORDING } from '/player-mute.js'
import {
  usePlayerKeys,
  usePlayerFocus,
  singleTapActionFor,
  useControlsAutoHide,
  useInfoDismissTaps,
  useSwipeDown,
  useInfoCloseReveal,
} from '/components/player-controls.js'
import { PlayerMini, usePictureInPicture } from '/components/player-mini.js'
import { UpNextCard, useUpNext } from '/components/up-next-card.js'
import { miniMetaOf, captionLineOf, recordingMiniMetaOnTvOf, onTvArtUrlOf } from '/mini-player.js'
import { airplayActionOf, castActionOf } from '/player-top-actions.js'
import { airplayReachHintOf } from '/airplay-target.js'
import { castReachHintOf, onTvScreenOf } from '/cast-target.js'
import { cast, requestCast, stopCasting } from '/shared/cast-session.js'
import { stampedShowImage } from '/shared/artwork-stamps.js'
import {
  createMediaSessionBinding, recordingMetadataOf, recordingActionsOf, positionStateOf,
} from '/shared/media-session.js'
import {
  playInfoOpen,
  applyPlayCaptions,
  syncPlayCaptionPreference,
  togglePlayCaptions,
  playVideo,
  playHls,
  playRecording,
  stopPlayback,
  savePlaybackPosition,
  seekPlaybackTo,
  togglePlayback,
  skipCurrentAd,
  startPlaybackOver,
  onPlayPointerDown,
  cancelPlayTap,
  onPlayPointerUp,
  onPlayDoubleClick,
  skipPlaybackByKey,
  setPlayVideo,
  resetAutoRestarts,
} from '/shared/playback-session.js'
import {
  liveCaptionsOn,
  isStageFullscreen,
  toggleStageFullscreen,
  enterStageFullscreen,
  useRotateToFullscreen,
  usePausedResync,
  placeCaptionCues,
  useLiftedCaptionLine,
  useAirplayTarget,
  playback,
  playerMini,
  playerMuted,
  playNextAutomatically,
} from '/shared/player-shared.js'
import { tz, fmtTime, fmtClockTz, now } from '/shared/time.js'
import { VIDEO_STATE_EVENTS, initialPausedState, pausedStateAfter, rebaselinedState } from '/player-paused.js'

export const RecordingPlayer = {
  components: { ...PLAYER_CHROME_COMPONENTS, 'player-mini': PlayerMini, 'up-next-card': UpNextCard },
  template: `
    <teleport to="body">
    <transition name="pl-fade">
    <div v-show="playback.open" :class="['pl-backdrop', { 'is-mini': mini }]" :role="mini ? 'region' : 'dialog'" :aria-label="mini ? 'Miniplayer' : 'Recording player'">
      <div ref="stageEl" tabindex="-1" :class="['play-stage', 'live-frame', 'pl-frame', { 'is-info-open': infoOpen || infoClosing, 'is-info-closing': infoClosing, 'is-controls-hidden': !controlsShown && !mini }]"
        @pointerdown="onFramePointerDownAll" @pointerup="onFramePointerUpAll" @pointercancel="cancelPlayTap"
        @pointermove="onControlsPointerMove" @click.capture="onFrameClickAll" @dblclick.capture="onFrameDoubleClickAll">
        <video ref="videoEl" :class="['live-video', 'pl-video', { 'is-veiled': playback.phase !== 'playing' }]" playsinline x-webkit-airplay="allow" preload="auto"></video>
        <div class="player-tap-layer" aria-hidden="true"></div>
        <player-on-tv v-if="playback.playingOnTv && !mini" :art="onTvArt"
          :show-status="playback.phase !== 'ended' && !infoOpen" v-bind="onTvScreen" @choose-screen="chooseScreen" />
        <span v-if="overlayText && playback.phase !== 'ended' && !playback.playingOnTv" class="pl-caption" role="status">{{ overlayText }}</span>
        <div class="pl-scrim is-top" aria-hidden="true"></div>
        <div class="pl-scrim is-bottom" aria-hidden="true"></div>
        <player-info-panel :open="infoOpen" panel-id="play-info">
          <template #image>
            <programme-image v-if="recording" :key="recording.recording_id" class="live-info-image" variant="info"
              :source="imageSource" :title="recording.show_title_override || recording.title" :channel-id="recording.channel_id" :has-logo="Boolean(recording.channel_id)" />
          </template>
          <p class="live-info-channel">
            <channel-logo v-if="recording?.channel_id" class="live-info-logo" :channel-id="recording.channel_id" has-logo />
            <span class="truncate">{{ recording?.channel_name }}</span>
            <span v-if="sourceBadge" class="live-info-buffer">{{ sourceBadge }}</span>
          </p>
          <p class="live-info-title">{{ recording?.title }}</p>
          <p v-if="episodeLine" class="live-info-episode">{{ episodeLine }}</p>
          <div v-if="airedText" class="live-info-times">
            <span>{{ airedText }}</span>
            <div class="progress-track"><div class="progress-fill" :style="{ width: watched + '%' }"></div></div>
          </div>
          <p v-if="metaLine" class="live-info-meta">{{ metaLine }}</p>
          <p v-if="recording?.synopsis" class="live-info-synopsis">{{ recording.synopsis }}</p>
          <p v-for="line in infoLines" :key="line.label" class="live-info-next">
            <span class="live-info-next-label">{{ line.label }}</span>
            <marquee-text class="live-info-next-value" :text="line.text" :active="infoOpen"><span class="live-info-next-title">{{ line.text }}</span></marquee-text>
          </p>
        </player-info-panel>
        <player-top-bar :channel-id="recording?.channel_id" has-logo :title="header.title" :subtitle="header.subtitle"
          back-label="Close" :can-pip="canPip" :pip-active="pipActive" :can-minimise="!miniInRow" :muted="playerMuted"
          @back="stopPlayback" @toggle-pip="togglePip" @minimise="minimise" @toggle-mute="togglePlayerMuted"
          :actions="topActions" @action="onTopAction" />
        <transition name="pl-reveal">
        <player-center-controls v-if="playback.phase !== 'ended' && !infoOpen && !upNextPlan.shown" :paused="shownPaused"
          :show-start-over="playback.resumed" @start-over="startPlaybackOver" @toggle-pause="togglePause" />
        </transition>
        <div v-if="playback.phase === 'ended'" class="pl-ended">
          <p class="pl-ended-message">{{ playback.message }}</p>
          <div class="pl-ended-actions">
            <button type="button" class="ui-button ui-button-primary" @click="togglePlayback"><refresh-icon /> Try again</button>
            <button type="button" class="ui-button ui-button-secondary" @click="stopPlayback">Close</button>
          </div>
        </div>
        <transition name="pl-reveal">
        <button v-if="inAdBreak && !infoOpen && !upNextPlan.shown" type="button" class="pl-pill pl-skip-ad" @click="skipCurrentAd">Skip ad</button>
        </transition>
        <transition name="pl-reveal">
        <up-next-card v-if="upNextPlan.shown && upNextCard" v-bind="upNextCard" :counting="upNextPlan.counting" :left-s="upNextLeftS"
          @play="playUpNext" @cancel="cancelUpNext" />
        </transition>
        <span class="sr-only" role="status" aria-live="polite">{{ upNextAnnouncement }}</span>
        <footer v-if="playback.phase !== 'ended'" ref="footerEl" class="pl-bottom">
          <transition name="pl-reveal">
          <player-scrubber v-if="!infoOpen" :min="0" :max="scrubMax" :value="Math.floor(shownPosition)" :step="1"
            :fill-percent="fillPercent" :buffer-percent="0" :markers="adMarkers" :start-text="fmtPlayTime(shownPosition)"
            :end-text="fmtPlayTime(playback.duration)" :pill-text="leftText" aria-label="Position"
            :value-text="fmtPlayTime(shownPosition)" @scrub="onScrubInput" @commit="onScrubCommit" />
          </transition>
          <player-base-row :summary="endsText" :show-summary="!infoOpen" show-actions :animate="controlsShown"
            :has-captions="Boolean(playback.captions)" :captions-on="captionsOn" :no-captions-title="NO_CAPTIONS_ON_RECORDING"
            :info-open="infoOpen" info-id="play-info" :fullscreen="isStageFullscreen" can-minimise
            @minimise="minimise" @minimise-placement="miniInRow = $event" @toggle-captions="togglePlayCaptions" @toggle-info="toggleInfo" @toggle-fullscreen="toggleFullscreen" />
        </footer>
        <div v-if="playback.skipHint" :key="playback.skipHint.key" :class="['live-skip-hint', playback.skipHint.side]" aria-hidden="true">
          <span>{{ playback.skipHint.label }}</span>
        </div>
        <span class="sr-only" aria-live="polite">{{ playback.skipHint?.spoken || '' }}</span>
        <player-mini v-if="mini" :title="header.title" :meta="miniMeta" :progress="fillPercent"
          :paused="shownPaused" :pause-disabled="playback.phase === 'starting'" :can-pip="canPip" :pip-active="pipActive" :muted="playerMuted"
          :has-captions="Boolean(playback.captions)" :captions-on="captionsOn" :no-captions-title="NO_CAPTIONS_ON_RECORDING" @toggle-captions="togglePlayCaptions"
          :playing-on-tv="playback.playingOnTv" :art="onTvArt" :on-tv-meta="miniMetaOnTv" :on-tv-icon="onTvScreen.icon"
          @expand="expand" @toggle-pause="togglePause" @close="stopPlayback" @toggle-pip="togglePip" @toggle-mute="togglePlayerMuted" />
      </div>
    </div>
    </transition>
    </teleport>
  `,
  setup() {
    const videoEl = ref(null)
    const stageEl = ref(null)
    const footerEl = ref(null)
    const recording = computed(() => playback.recording)
    const infoOpen = playInfoOpen
    const shownPaused = computed(() => playback.paused || playback.stuck)

    const header = computed(() => {
      const r = playback.recording
      if (!r) return { title: '', subtitle: '' }
      return { title: r.title, subtitle: joinedParts([r.channel_name, recordingEpisodeLine(r)]) }
    })

    const imageSource = computed(() => {
      const r = playback.recording
      return r?.image_path ? recordingImageUrlOf({ recordingId: r.recording_id, imagePath: r.image_path }) : null
    })

    const episodeLine = computed(() => (playback.recording ? recordingEpisodeLine(playback.recording) : ''))

    const airedText = computed(() => airedRangeText({
      airedAt: playback.recording?.aired_at,
      durationSeconds: playback.recording?.duration_s || playback.duration,
      timeZone: tz.value,
    }))

    const watched = computed(() => watchedPercent({ position: playback.position, duration: playback.duration }))

    const metaLine = computed(() => {
      const r = playback.recording
      if (!r) return ''
      return [
        durationText(r.duration_s || playback.duration),
        libraryStatusText({ status: libraryStatusOf(r), imported: fmtTime(r.imported_at), deletedFromTvh: Boolean(r.deleted_from_tvh_at) }),
      ].filter(Boolean).join(' · ')
    })

    const sourceBadge = computed(() => sourceBadgeText(playback.source))

    const infoLines = computed(() => {
      const r = playback.recording
      if (!r) return []
      return [{ label: 'ADS', text: adsText(r) }, savesToLine(r)].filter((line) => line?.text)
    })

    const toggleInfo = () => { infoOpen.value = !infoOpen.value }
    const infoClosing = useInfoCloseReveal(infoOpen)

    const inAdBreak = computed(() =>
      playback.phase === 'playing' && adBreakAt({ breaks: playback.adBreaks, time: playback.position }) !== null)

    const shownPosition = computed(() => (playback.scrubbing ? playback.scrubValue : playback.position))
    const scrubMax = computed(() => Math.max(1, Math.floor(playback.duration || 0)))
    const fillPercent = computed(() => percentWithin({ value: shownPosition.value, min: 0, max: scrubMax.value }))
    const adMarkers = computed(() => adMarkersOf({ breaks: playback.adBreaks, duration: playback.duration }))
    const leftText = computed(() =>
      (playback.duration > 0 ? leftPillText(Math.max(0, playback.duration - shownPosition.value)) : ''))
    const endsText = computed(() => endsAtText({
      durationS: playback.duration,
      positionS: shownPosition.value,
      nowMs: now.value.getTime(),
      clockText: fmtClockTz,
    }))

    const statusText = computed(() => {
      if (playback.phase === 'ended') return playback.message
      if (playback.phase === 'starting') {
        return playback.position > 0 ? `Loading at ${fmtPlayTime(playback.position)}…` : 'Loading…'
      }
      if (playback.waiting) return 'Buffering…'
      return playback.paused ? 'Paused' : 'Playing'
    })

    const overlayText = computed(() => {
      if (playback.phase === 'ended') return playback.message
      if (playback.phase === 'starting' || playback.waiting) return statusText.value
      return ''
    })

    const onScrubInput = (value) => {
      playback.scrubbing = true
      playback.scrubValue = value
    }

    const onScrubCommit = (value) => {
      playback.scrubbing = false
      seekPlaybackTo(value)
    }

    const togglePlayerMuted = () => { playerMuted.value = !playerMuted.value }
    const applyMuting = () => { if (playVideo) playVideo.muted = playerMuted.value }
    watch(playerMuted, applyMuting)
    const toggleFullscreen = () => toggleStageFullscreen({ stage: stageEl.value, video: playVideo })
    const mini = playerMini
    const { canPip, pipActive, togglePip } = usePictureInPicture({ videoEl })
    const minimise = () => {
      infoOpen.value = false
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
      mini.value = true
    }
    const expand = () => { mini.value = false }
    const miniInRow = ref(false)
    const miniLeftText = computed(() =>
      (playback.duration > 0 ? leftPillText(Math.max(0, playback.duration - playback.position)).toLowerCase() : ''))
    const miniMeta = computed(() => miniMetaOf([playback.recording?.channel_name, miniLeftText.value]))
    const miniMetaOnTv = computed(() => recordingMiniMetaOnTvOf({ leftText: miniLeftText.value }))
    const onTvArt = computed(() => {
      const title = playback.recording?.show_title_override || playback.recording?.title || ''
      return onTvArtUrlOf({ source: imageSource.value, title, stamp: (url) => stampedShowImage(url, title) })
    })
    const mediaSession = createMediaSessionBinding()
    const recordingActions = recordingActionsOf({
      play: () => { if (playback.paused) togglePlayback() },
      pause: () => { if (!playback.paused) togglePlayback() },
      stop: stopPlayback,
      seekTo: (target) => {
        seekPlaybackTo(target)
        mediaSession.updatePosition(currentPositionState(), { force: true })
      },
      position: () => playback.position,
      duration: () => playback.duration,
    })
    const currentPositionState = () => positionStateOf({ duration: playback.duration, position: playback.position })
    watch(() => [playback.open, playback.recording, onTvArt.value], ([open, recording, artworkUrl], [wasOpen] = []) => {
      if (!open || !recording) return wasOpen ? mediaSession.clear() : undefined
      mediaSession.bind({
        metadata: recordingMetadataOf({ recording, artworkUrl, baseUrl: location.href }),
        actions: recordingActions,
      })
    }, { immediate: true })
    watch(() => playback.paused, (paused) => {
      if (!playback.open) return
      mediaSession.setPlaying(!paused)
      mediaSession.updatePosition(currentPositionState(), { force: true })
    })
    watch(() => playback.position, () => {
      if (playback.open) mediaSession.updatePosition(currentPositionState())
    })
    const {
      controlsShown, revealControls, hideControls, onPointerMove: onControlsPointerMove, onPointerDown: onControlsPointerDown,
    } = useControlsAutoHide({
      enabled: computed(() => playback.open && !mini.value && !playback.playingOnTv),
      holdShown: computed(() => shownPaused.value || playback.phase !== 'playing' || playback.waiting
        || playback.scrubbing || infoOpen.value),
      rootEl: stageEl,
    })
    const placeCaptions = () => placeCaptionCues({
      video: playVideo,
      line: captionLineOf({
        mini: mini.value,
        lifted: controlsShown.value,
        liftedLine: liftedLine(),
        restingLine: CAPTION_LINE_PERCENT,
      }),
    })
    const { liftedLine, remeasure } = useLiftedCaptionLine({
      videoEl, footerEl, isLifted: () => controlsShown.value && !mini.value, onChange: placeCaptions,
    })
    watch([mini, controlsShown], remeasure, { flush: 'post' })

    const { showAirplayPicker } = useAirplayTarget({
      videoEl, state: playback, isOpen: () => playback.open, resyncKey: () => playback.recording?.recording_id,
    })
    const airplayHint = airplayReachHintOf(location.hostname)
    const castHint = castReachHintOf(location.hostname)
    const onTvScreen = computed(() => onTvScreenOf({
      casting: playback.casting, device: cast.device, detail: overlayText.value, airplayHint, castHint,
    }))
    const chooseScreen = () => (playback.casting ? stopCasting() : showAirplayPicker())
    const topActions = computed(() => [
      castActionOf({ available: cast.available, playingOnTv: playback.casting, device: cast.device }),
      airplayActionOf({ available: playback.airplay, playingOnTv: playback.playingOnTv && !playback.casting }),
    ])
    const onTopAction = (key) => {
      if (key === 'cast') return requestCast()
      if (key === 'airplay') showAirplayPicker()
    }

    const { upNextPlan, upNextCard, upNextLeftS, upNextAnnouncement, markFinished, playUpNext, cancelUpNext } = useUpNext({
      playback,
      isHidden: () => mini.value || pipActive.value,
      infoOpen,
      autoPlay: playNextAutomatically,
      castFinished: () => playback.casting && cast.finished,
      play: playRecording,
      focusPlayer: () => stageEl.value?.focus({ preventScroll: true }),
    })

    let pausedState = initialPausedState
    const syncPaused = (event) => {
      if (playback.casting) return
      const type = event?.type ?? 'sync'
      pausedState = pausedStateAfter(pausedState, { type, video: playVideo, nowMs: Date.now(), pageVisible: document.visibilityState !== 'hidden' })
      const isPlaying = playback.phase === 'playing'
      if (isPlaying || DIRECT_PAUSE_EVENTS.has(type)) playback.paused = pausedState.paused
      playback.stuck = pausedState.stuck && isPlaying
      if (isPlaying && !DIRECT_PAUSE_EVENTS.has(type)) playback.waiting = pausedState.buffering
    }
    const togglePause = () => {
      const wasStuck = playback.stuck
      togglePlayback()
      if (!wasStuck) return
      pausedState = rebaselinedState(pausedState, Date.now())
      playback.stuck = false
    }
    watch(now, () => syncPaused({ type: 'tick' }))
    usePausedResync(syncPaused)

    const { onFramePointerDown, onFramePointerUp, onFrameClick, onFrameDoubleClick } = useInfoDismissTaps({
      infoOpen,
      onPointerDown: onPlayPointerDown,
      onPointerUp: (e) => onPlayPointerUp(e, {
        onSingleTap: singleTapActionFor({ pointerType: e.pointerType, controlsShown, revealControls, hideControls, togglePause }),
      }),
      onClick: () => {},
      onDoubleClick: onPlayDoubleClick,
    })

    const { onSwipePointerDown, onSwipePointerUp } = useSwipeDown({
      enabled: () => playback.open && !mini.value && !infoOpen.value,
      onSwipe: minimise,
    })
    const onFramePointerDownAll = (e) => {
      if (mini.value) return
      onControlsPointerDown(e)
      onSwipePointerDown(e)
      onFramePointerDown(e)
    }
    const onFramePointerUpAll = (e) => {
      if (mini.value) return
      if (onSwipePointerUp(e)) return cancelPlayTap()
      onFramePointerUp(e)
    }
    const onFrameClickAll = (e) => {
      if (!mini.value) onFrameClick(e)
    }
    const onFrameDoubleClickAll = (e) => {
      if (!mini.value) onFrameDoubleClick(e)
    }

    usePlayerFocus({ isOpen: computed(() => playback.open), isMini: mini, rootEl: stageEl })

    usePlayerKeys({
      isActive: () => playback.open && !mini.value,
      infoOpen,
      close: stopPlayback,
      toggleInfo,
      canToggleCaptions: () => playback.captions && !infoOpen.value,
      toggleCaptions: togglePlayCaptions,
      togglePause,
      skip: skipPlaybackByKey,
      toggleFullscreen,
      toggleMute: togglePlayerMuted,
      ignoreSelector: 'button, select, textarea, input:not(.pl-range), summary, a[href]',
    })

    const onTimeUpdate = () => {
      if (playback.phase !== 'playing') return
      playback.position = playback.offset + playVideo.currentTime
    }

    const onPlaying = () => {
      markFinished(false)
      playback.started = true
      playback.waiting = false
      playback.paused = false
      resetAutoRestarts()
    }

    const onPause = () => {
      if (playback.casting) return
      playback.paused = true
      if (playback.phase === 'playing') savePlaybackPosition()
    }

    const onEnded = () => {
      markFinished(true)
      playback.paused = true
      playback.position = endedPositionOf({ offset: playback.offset, currentTime: playVideo.currentTime })
      savePlaybackPosition()
    }

    onMounted(() => {
      setPlayVideo(videoEl.value)
      applyMuting()
      playVideo.addEventListener('timeupdate', onTimeUpdate)
      playVideo.addEventListener('playing', onPlaying)
      playVideo.addEventListener('pause', onPause)
      for (const type of VIDEO_STATE_EVENTS) playVideo.addEventListener(type, syncPaused)
      playVideo.addEventListener('waiting', () => { playback.waiting = true })
      playVideo.addEventListener('ended', onEnded)
      playVideo.textTracks?.addEventListener?.('addtrack', (e) => {
        e.track?.addEventListener?.('cuechange', placeCaptions)
        if (!playHls) applyPlayCaptions()
      })
      playVideo.textTracks?.addEventListener?.('change', syncPlayCaptionPreference)
    })
    useRotateToFullscreen({
      isEligible: () => playback.open && !mini.value && playback.phase === 'playing' && !playback.playingOnTv,
      enter: () => enterStageFullscreen({ stage: stageEl.value, video: playVideo }),
      getVideo: () => playVideo,
    })

    return {
      playback, recording, header, imageSource, episodeLine, airedText, watched, metaLine, sourceBadge, infoLines,
      infoOpen, infoClosing, toggleInfo, videoEl, stageEl, footerEl, shownPosition, scrubMax, fillPercent, adMarkers, leftText, endsText, NO_CAPTIONS_ON_RECORDING,
      controlsShown, onControlsPointerMove, cancelPlayTap,
      statusText, overlayText, fmtPlayTime, inAdBreak, skipCurrentAd,
      stopPlayback, togglePlayback, togglePause, startPlaybackOver, onScrubInput, onScrubCommit,
      toggleFullscreen, isStageFullscreen, topActions, onTvScreen, chooseScreen, onTopAction, shownPaused,
      captionsOn: liveCaptionsOn, togglePlayCaptions,
      onFramePointerDownAll, onFramePointerUpAll, onFrameClickAll, onFrameDoubleClickAll,
      upNextPlan, upNextCard, upNextLeftS, upNextAnnouncement, playUpNext, cancelUpNext,
      mini, minimise, miniInRow, expand, miniMeta, miniMetaOnTv, onTvArt, canPip, pipActive, togglePip, playerMuted, togglePlayerMuted,
    }
  },
}

const DIRECT_PAUSE_EVENTS = new Set(['play', 'playing', 'pause', 'ended'])

