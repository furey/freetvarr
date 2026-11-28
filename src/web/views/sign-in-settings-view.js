import { ref, computed, onMounted } from '/vendor/vue.esm-browser.prod.js'
import { holdAtLeast } from '/pending.js'
import { api } from '/shared/api.js'
import { makeStatus } from '/shared/path-check.js'
import { toast } from '/shared/toast.js'
import { useConfirm } from '/components/dialogs.js'
import { newApiKeyConfirm, signInOffConfirm } from '/confirm-copy.js'
import { CURRENT_PASSWORD_WRONG, MIN_PASSWORD_LENGTH, proxyChoicesOf, proxyIdentityText, signInStateText } from '/sign-in-text.js'

export const SignInSettingsView = {
  template: `
    <div v-page-reveal class="settings-page sign-in-settings">
      <p v-if="state.turned_off_by_env" class="ui-banner is-info">
        Sign-in is off because the .env file sets FREETVARR_LOGIN=off. Set a new password here if you forgot the old one, then remove that line and recreate the Freetvarr container.
      </p>
      <div class="settings-group" data-setting="sign-in-password">
        <h3 class="ui-group-label">Password</h3>
        <div class="ui-group">
          <div class="settings-row">
            <toggle-switch :model-value="askForPassword" :pending="busy === 'off'" class="settings-toggle"
              @update:model-value="onToggle">
              <span class="settings-toggle-text">
                <span class="settings-row-title">Ask for a password</span>
                <span class="settings-row-meta">{{ stateText }}</span>
              </span>
            </toggle-switch>
          </div>
          <div v-if="needsCurrent" class="settings-row" data-setting="sign-in-current-password">
            <label class="field-label" for="sign-in-current-password">Current password</label>
            <input id="sign-in-current-password" type="password" :class="['field-input', { 'is-invalid': currentStatusText }]"
              v-model="currentPassword" autocomplete="current-password" spellcheck="false" :disabled="Boolean(busy)" @input="currentStatusText = ''" />
            <p v-if="currentStatusText" class="status-readout field-status err" role="status">{{ currentStatusText }}</p>
            <p class="settings-hint">Needed to change the password, turn off sign-in, make an API key, or change the sign-in proxy.</p>
          </div>
          <div v-if="askForPassword" class="settings-row">
            <label class="field-label" for="sign-in-new-password">{{ state.password_set ? 'New password' : 'Password' }}</label>
            <input id="sign-in-new-password" type="password" :class="['field-input', { 'is-invalid': statusKind === 'err' && statusText }]"
              v-model="password" autocomplete="new-password" spellcheck="false" :disabled="Boolean(busy)" @keydown.enter.prevent="savePassword" />
            <label class="field-label sign-in-repeat-label" for="sign-in-repeat-password">Confirm new password</label>
            <input id="sign-in-repeat-password" type="password" :class="['field-input', { 'is-invalid': statusKind === 'err' && statusText }]"
              v-model="repeat" autocomplete="new-password" spellcheck="false" :disabled="Boolean(busy)" @keydown.enter.prevent="savePassword" />
            <p v-if="statusText" :class="['status-readout', 'field-status', statusKind]" role="status">{{ statusText }}</p>
            <p class="settings-hint">Use at least {{ minLength }} characters. Everyone in the household uses this password. Each browser and Home Screen app asks for it once, then stays signed in for 180 days after its last visit.</p>
            <div class="field-action-more">
              <button type="button" :class="['ui-button', 'ui-button-primary', { 'is-pending': busy === 'save' }]" :disabled="Boolean(busy) || !password" :aria-busy="busy === 'save'" @click="savePassword">
                <template v-if="busy === 'save'"><span class="spinner" aria-hidden="true"></span> Saving…</template><template v-else><check-icon /> {{ state.password_set ? 'Change password' : 'Save password' }}</template>
              </button>
            </div>
          </div>
          <div v-if="state.password_set" class="settings-row" data-setting="sign-in-devices">
            <span class="settings-row-title">Signed-in devices</span>
            <p class="settings-row-meta">Sign out other devices after you change the password, or when a device is lost. This device stays signed in.</p>
            <div class="settings-row-actions">
              <button type="button" :class="['ui-button', { 'is-pending': busy === 'others' }]" :disabled="Boolean(busy)" @click="signOutOthers">
                <template v-if="busy === 'others'"><span class="spinner" aria-hidden="true"></span> Signing out…</template><template v-else>Sign out other devices</template>
              </button>
              <button v-if="state.signed_in_via === 'cookie'" type="button" class="ui-button" :disabled="Boolean(busy)" @click="signOut">Sign out</button>
            </div>
          </div>
        </div>
      </div>
      <template v-if="state.password_set">
        <div class="settings-group" data-setting="sign-in-proxy">
          <h3 class="ui-group-label">Sign-in proxy</h3>
          <div class="ui-group">
            <div class="settings-row">
              <span id="sign-in-proxy-label" class="field-label">Trust the sign-in of</span>
              <ui-segmented fill aria-labelledby="sign-in-proxy-label" :model-value="state.trusted_header || ''"
                :options="proxyChoices" :disabled="Boolean(busy)" @update:model-value="saveProxy" />
              <p class="settings-hint">Skips the password for people that a proxy on this computer already signed in. Tailscale Serve sends the Tailscale login of each person on your tailnet, and of each person you shared the device with. Authelia and Authentik send Remote-User. Freetvarr trusts the header only on requests from this computer, or from an address in FREETVARR_TRUSTED_PROXIES.</p>
              <p class="ui-banner is-warning">Pick a proxy only when it is the only way into Freetvarr's port. Another proxy on this computer, such as cloudflared, the DSM reverse proxy, or Caddy, passes on a header that a browser sends, and that browser then skips the password.</p>
              <p v-if="identityText" class="settings-hint">{{ identityText }}</p>
            </div>
          </div>
        </div>
        <div class="settings-group" data-setting="sign-in-api-key">
          <h3 class="ui-group-label">API key</h3>
          <div class="ui-group">
            <div class="settings-row">
              <span class="settings-row-title">{{ state.api_key_set ? 'An API key is set' : 'No API key' }}</span>
              <p class="settings-row-meta">For an app that cannot show the sign-in page, such as a Freetvarr app for TVs. The app sends the key in an Authorization: Bearer header.</p>
              <div class="settings-row-actions">
                <button type="button" :class="['ui-button', { 'is-pending': busy === 'key' }]" :disabled="Boolean(busy)" @click="askNewKey">
                  <template v-if="busy === 'key'"><span class="spinner" aria-hidden="true"></span> Making…</template><template v-else><refresh-icon v-if="state.api_key_set" /> {{ state.api_key_set ? 'Make a new key' : 'Make an API key' }}</template>
                </button>
                <button v-if="state.api_key_set" type="button" :class="['ui-button', 'ui-button-destructive', { 'is-pending': busy === 'delete-key' }]" :disabled="Boolean(busy)" @click="deleteKey">
                  <template v-if="busy === 'delete-key'"><span class="spinner" aria-hidden="true"></span> Deleting…</template><template v-else><trash-icon /> Delete key</template>
                </button>
              </div>
            </div>
            <template v-if="newKey">
              <copy-row label="New API key" :value="newKey" />
              <p class="settings-row settings-row-meta">Copy the key now. Freetvarr keeps only a fingerprint of it, so it cannot show the key again.</p>
            </template>
          </div>
        </div>
      </template>
      <confirm-dialog :open="Boolean(confirming)" :dialog="confirming?.dialog" :icon="confirming?.icon"
        :busy="confirmBusy" @confirm="runConfirmed" @cancel="closeConfirm" />
    </div>
  `,
  setup() {
    const state = ref({})
    const wantsPassword = ref(false)
    const password = ref('')
    const repeat = ref('')
    const busy = ref('')
    const newKey = ref('')
    const currentPassword = ref('')
    const currentStatusText = ref('')
    const [statusText, statusKind, setStatus, clearStatus] = makeStatus()
    const { confirming, confirmBusy, askConfirm, closeConfirm, runConfirmed } = useConfirm()

    const needsCurrent = computed(() => Boolean(state.value.password_set) && !state.value.turned_off_by_env)
    const withCurrent = (body = {}) => (needsCurrent.value ? { ...body, current_password: currentPassword.value } : body)
    const hasCurrent = () => {
      if (!needsCurrent.value || currentPassword.value) return true
      currentStatusText.value = 'Type the current password first.'
      return false
    }
    const noteCurrentError = (err) => {
      if (err.code !== CURRENT_PASSWORD_WRONG) return false
      currentStatusText.value = err.message
      return true
    }
    const afterGuardedWrite = () => {
      currentPassword.value = ''
      currentStatusText.value = ''
    }
    const askForPassword = computed(() => Boolean(state.value.password_set) || wantsPassword.value)
    const stateText = computed(() => signInStateText(state.value))
    const proxyChoices = computed(() => proxyChoicesOf(state.value.trusted_headers))
    const identityText = computed(() => proxyIdentityText(state.value.proxy_identity))

    const runAs = async (action, task) => {
      busy.value = action
      try {
        return await holdAtLeast({ task })
      } finally {
        busy.value = ''
      }
    }

    const savePassword = async () => {
      if (busy.value || !password.value) return
      if (password.value !== repeat.value) return setStatus('The two passwords are different. Type them again.', 'err', 0)
      if (!hasCurrent()) return
      const wasSet = Boolean(state.value.password_set)
      try {
        state.value = await runAs('save', () => api('PUT', '/api/sign-in/password', withCurrent({ password: password.value })))
        password.value = ''
        repeat.value = ''
        afterGuardedWrite()
        clearStatus()
        toast({ text: wasSet ? 'Changed the password' : 'Sign-in is on. This device stays signed in.' })
      } catch (err) {
        if (!noteCurrentError(err)) setStatus(err.message, 'err', 0)
      }
    }

    const turnOff = async () => {
      try {
        state.value = await runAs('off', () => api('DELETE', '/api/sign-in', withCurrent()))
        afterGuardedWrite()
        wantsPassword.value = false
        newKey.value = ''
        toast({ text: 'Sign-in is off. Freetvarr opens with no password.' })
      } catch (err) {
        if (!noteCurrentError(err)) toast({ text: `Sign-in not turned off: ${err.message}`, kind: 'error' })
      }
    }

    const onToggle = (on) => {
      if (on) {
        wantsPassword.value = true
        return
      }
      if (!state.value.password_set) {
        wantsPassword.value = false
        password.value = ''
        repeat.value = ''
        clearStatus()
        return
      }
      if (hasCurrent()) askConfirm({ dialog: signInOffConfirm(), run: turnOff })
    }

    const signOutOthers = async () => {
      try {
        state.value = await runAs('others', () => api('POST', '/api/sign-in/sign-out-others'))
        toast({ text: 'Signed out every other device' })
      } catch (err) {
        toast({ text: `Devices not signed out: ${err.message}`, kind: 'error' })
      }
    }

    const signOut = async () => {
      try {
        const { path } = await api('POST', '/api/sign-out')
        window.location.assign(path)
      } catch (err) {
        toast({ text: `Not signed out: ${err.message}`, kind: 'error' })
      }
    }

    const saveProxy = async (header) => {
      if (!hasCurrent()) return
      try {
        state.value = await runAs('proxy', () => api('PUT', '/api/sign-in/trusted-header', withCurrent({ header })))
        afterGuardedWrite()
      } catch (err) {
        if (!noteCurrentError(err)) toast({ text: `Sign-in proxy not saved: ${err.message}`, kind: 'error' })
      }
    }

    const makeKey = async () => {
      try {
        const { api_key: key, ...next } = await runAs('key', () => api('POST', '/api/sign-in/api-key', withCurrent()))
        state.value = next
        newKey.value = key
        afterGuardedWrite()
      } catch (err) {
        if (!noteCurrentError(err)) toast({ text: `API key not made: ${err.message}`, kind: 'error' })
      }
    }

    const askNewKey = () => {
      if (!hasCurrent()) return
      if (!state.value.api_key_set) return makeKey()
      askConfirm({ dialog: newApiKeyConfirm(), icon: 'refresh-icon', run: makeKey })
    }

    const deleteKey = async () => {
      try {
        state.value = await runAs('delete-key', () => api('DELETE', '/api/sign-in/api-key'))
        newKey.value = ''
        toast({ text: 'Deleted the API key' })
      } catch (err) {
        toast({ text: `API key not deleted: ${err.message}`, kind: 'error' })
      }
    }

    onMounted(async () => {
      state.value = await api('GET', '/api/sign-in').catch(() => ({}))
    })

    return {
      state, needsCurrent, currentPassword, currentStatusText, askForPassword, stateText, proxyChoices, identityText, password, repeat, busy, newKey,
      statusText, statusKind, minLength: MIN_PASSWORD_LENGTH, onToggle, savePassword, signOutOthers, signOut,
      saveProxy, askNewKey, deleteKey, confirming, confirmBusy, closeConfirm, runConfirmed,
    }
  },
}
