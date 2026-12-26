import { computed } from '/vendor/vue.esm-browser.prod.js'
import { formatMinutes } from '/time-format.js'
import { fmtBytes } from '/shared/format.js'
import { fmtTime } from '/shared/time.js'
import { sentenceCase } from '/sentence-case.js'
import { RECEPTION_DOC_URL, RECEPTION_LINK_TEXT, RECEPTION_TEXT, receptionOfRow } from '/reception.js'
import { FREETVBOX_DELETE_TEXT } from '/freetvbox-text.js'
import { errorHeadlineOf } from '/recording-error.js'

export const RecordingStatus = {
  props: {
    recording: { type: Object, required: true },
    ctx: { type: Object, required: true },
    inline: Boolean,
  },
  template: `
    <div v-if="hasContent" :class="['recording-status', { 'recording-status-inline': inline }]">
      <span v-if="showsStatus" :class="['recording-state', status]">{{ statusText }}</span>
      <span v-if="recording.error" class="error-details error-details-text recording-status-error">{{ errorHeadlineOf(recording.error) }}</span>
      <progress-block v-if="ctx.progressPhase(recording) === 'importing'"
        :progress="recording.progress" :caption="ctx.progressCaption(recording)" :bar="true"/>
      <progress-block v-if="ctx.isAdProgress(recording)"
        :progress="recording.progress" :caption="ctx.progressCaption(recording)" :bar="ctx.hasBar(recording)"/>
    </div>
  `,
  setup(props) {
    const status = computed(() => props.ctx.libraryStatusOf(props.recording))
    const showsStatus = computed(() => status.value !== 'done')
    const statusText = computed(() => sentenceCase(props.ctx.statusLabel(status.value)))
    const hasContent = computed(() => showsStatus.value || Boolean(props.recording.error)
      || props.ctx.progressPhase(props.recording) === 'importing' || props.ctx.isAdProgress(props.recording))
    return { status, showsStatus, statusText, hasContent, errorHeadlineOf }
  },
}

export const RecordingDrawer = {
  props: {
    recording: { type: Object, required: true },
    ctx: { type: Object, required: true },
  },
  template: `
    <div class="recording-drawer">
      <p v-if="recording.synopsis" class="recording-drawer-text is-dim">{{ recording.synopsis }}</p>
      <p v-if="stateNote" class="recording-drawer-text">{{ stateNote }}</p>
      <p v-if="receptionProblems" class="recording-drawer-text recording-drawer-reception">{{ RECEPTION_TEXT }} <a :href="RECEPTION_DOC_URL" target="_blank" rel="noopener noreferrer" @click.stop>{{ RECEPTION_LINK_TEXT }}</a></p>
      <dl v-if="facts.length" class="sync-facts recording-facts">
        <template v-for="fact in facts" :key="fact.label">
          <dt>{{ fact.label }}</dt><dd>{{ fact.text }}</dd>
        </template>
      </dl>
      <p v-if="ctx.isKeptOnBox(recording)" class="recording-drawer-text is-dim">{{ FREETVBOX_DELETE_TEXT }}</p>
      <error-diagnosis v-if="recording.error" :error="recording.error" />
      <div v-if="hasActions" class="card-actions">
        <button v-if="recording.playable" type="button" class="ui-button ui-button-sm ui-button-watch" @click="ctx.playRecording(recording)" :title="ctx.playTitle(recording)">
          <play-icon /> Play
        </button>
        <button v-if="ctx.canImport(recording)" type="button" class="ui-button ui-button-sm"
          @click="ctx.importRecording(recording)" :disabled="ctx.importingId === recording.recording_id"
          title="Add this recording to the library at the next sync.">
          {{ ctx.importingId === recording.recording_id ? 'Importing…' : ctx.importLabel(recording) }}
        </button>
        <button v-if="ctx.canAdScan(recording)" type="button" class="ui-button ui-button-sm"
          @click="ctx.askAdScan(recording)" :disabled="ctx.isAdScanning(recording) || ctx.isAdScanBlocked(recording)"
          :title="ctx.adScanTitle(recording)">
          <ad-scan-icon /> {{ ctx.adScanLabel(recording) }}
        </button>
        <button v-if="ctx.canDelete(recording)" type="button" class="ui-button ui-button-sm ui-button-destructive"
          @click="ctx.askRemoveFromTvh(recording)" :disabled="ctx.deletingId === recording.recording_id">
          <trash-icon /> Remove from TVHeadend
        </button>
        <button v-else-if="ctx.canRemove(recording)" type="button" class="ui-button ui-button-sm ui-button-destructive"
          @click="ctx.askClearRow(recording)" :disabled="ctx.removingId === recording.recording_id" :title="ctx.removeTitle(recording)">
          <cross-icon /> Clear from list
        </button>
      </div>
    </div>
  `,
  setup(props) {
    const stateNote = computed(() => props.ctx.libraryStateTitle(props.recording) || '')
    const facts = computed(() => recordingFacts({ recording: props.recording, ctx: props.ctx }))
    const hasActions = computed(() => {
      const { recording: r, ctx } = props
      return r.playable || ctx.canImport(r) || ctx.canAdScan(r) || ctx.canDelete(r) || ctx.canRemove(r)
    })
    const receptionProblems = computed(() => receptionOfRow(props.recording))
    return { stateNote, facts, hasActions, receptionProblems, RECEPTION_TEXT, RECEPTION_LINK_TEXT, RECEPTION_DOC_URL, FREETVBOX_DELETE_TEXT }
  },
}

const recordingFacts = ({ recording: r, ctx }) => [
  { label: 'Channel', text: r.channel_name },
  { label: 'Aired', text: r.aired_at ? fmtTime(r.aired_at) : '' },
  { label: 'Length', text: r.duration_s ? formatMinutes(Math.round(r.duration_s / 60)) : '' },
  { label: 'Size', text: r.size ? fmtBytes(r.size) : '' },
  { label: 'Imported', text: r.imported_at ? fmtTime(r.imported_at) : '' },
  { label: 'File', text: r.file_path },
  { label: 'TVHeadend', text: r.deleted_from_tvh_at ? ctx.notInTvhTitle(r) : 'TVHeadend still has its copy.' },
  { label: 'Ads', text: r.ad_status ? [sentenceCase(ctx.adLabel(r.ad_status)), ctx.adTooltip(r)].filter(Boolean).join(' · ') : '' },
  { label: 'Playback', text: ctx.resumeLabel(r) },
].filter((fact) => fact.text)
