import { ref, watch } from '/vendor/vue.esm-browser.prod.js'
import { useEasedRowHeight } from '/shared/composables.js'

export const CheckButton = {
  inheritAttrs: false,
  props: {
    checking: Boolean,
    disabled: Boolean,
    busyLabel: { type: String, default: 'Testing…' },
  },
  template: `
    <button type="button" v-bind="$attrs" :class="{ 'is-pending': checking }" :disabled="checking || disabled" :aria-busy="checking">
      <span class="check-faces">
        <span class="check-face is-idle"><slot /></span>
        <span class="check-face is-busy"><span class="spinner" aria-hidden="true"></span>{{ busyLabel }}</span>
      </span>
    </button>
    <span class="ui-visually-hidden" role="status">{{ checking ? busyLabel : '' }}</span>
  `,
}

export const CheckStatus = {
  inheritAttrs: false,
  props: {
    text: { type: String, default: '' },
    checking: Boolean,
    rich: Boolean,
  },
  template: `
    <div ref="root" :class="['check-status', { 'is-checking': checking, 'is-empty': !shown && !$slots.idle }]">
      <div role="status">
        <p v-if="shown" v-bind="$attrs"><span :key="String(checking)" class="check-status-text" :aria-hidden="checking ? 'true' : null"><rich-text v-if="rich" :text="shown" /><template v-else>{{ shown }}</template></span></p>
      </div>
      <slot v-if="!shown" name="idle" />
    </div>
  `,
  setup(props) {
    const root = ref(null)
    const shown = ref(props.text)
    watch(() => [props.text, props.checking], ([text, checking]) => { if (!checking) shown.value = text })
    useEasedRowHeight(() => root.value?.parentElement)
    return { root, shown }
  },
}
