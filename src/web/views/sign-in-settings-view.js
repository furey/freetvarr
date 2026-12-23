import { ref, computed, nextTick, onMounted } from '/vendor/vue.esm-browser.prod.js'
import { holdAtLeast } from '/pending.js'
import { api } from '/shared/api.js'
import { makeStatus } from '/shared/path-check.js'
import { toast } from '/shared/toast.js'
import { signInGuardDialog } from '/confirm-copy.js'
import { loadSignInState, signInLoadError, signInState } from '/shared/sign-in-state.js'
import { MIN_PASSWORD_LENGTH, PASSWORDS_DIFFER_MESSAGE, guardBodyOf, guardProblemOf, keepsGuardOpen, passwordFieldsOf, proxyChoicesOf, proxyIdentityText, signInStateText } from '/sign-in-text.js'

export const SignInSettingsView = {
  template: `
    <div v-if="!loaded && loadError" class="settings-page sign-in-settings">
      <p class="ui-banner is-error" role="alert">Freetvarr could not read the sign-in settings: {{ loadError }}</p>
    </div>
    <div v-else-if="loaded" v-page-reveal class="settings-page sign-in-settings">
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
          <div v-if="askForPassword" class="settings-row">
            <label class="field-label" for="sign-in-new-password">{{ fields.password }}</label>
            <input id="sign-in-new-password" type="password" :class="['field-input', { 'is-invalid': statusKind === 'err' && statusText }]"
              v-model="password" autocomplete="new-password" spellcheck="false" :disabled="Boolean(busy)" @keydown.enter.prevent="savePassword" />
            <label class="field-label sign-in-repeat-label" for="sign-in-repeat-password">{{ fields.confirm }}</label>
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
              <p class="ui-banner is-warning">Leave this on Nobody if another proxy or tunnel to Freetvarr runs on this computer, such as cloudflared, the DSM reverse proxy, or Caddy. Do the same if Freetvarr runs on a Mac, on Windows, or in Docker Desktop. In both cases, somebody could get in without the password.</p>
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
      <confirm-dialog :open="Boolean(guard)" :dialog="guard?.dialog" :busy="guardBusy" @confirm="submitGuard" @cancel="closeGuard">
        <div v-if="guard?.needsPassword" class="sign-in-guard-field">
          <label class="field-label" for="sign-in-guard-password">Current password</label>
          <input ref="guardInput" id="sign-in-guard-password" type="password" :class="['field-input', { 'is-invalid': guardError }]"
            v-model="guardPassword" autocomplete="current-password" spellcheck="false" :disabled="guardBusy"
            :aria-invalid="Boolean(guardError)" @input="guardError = ''" @keydown.enter.prevent="submitGuard" />
          <p v-if="guardError" class="status-readout field-status err" role="alert">{{ guardError }}</p>
        </div>
      </confirm-dialog>
    </div>
  `,
  setup() {
    const state = computed({
      get: () => signInState.value ?? {},
      set: (next) => { signInState.value = next },
    })
    const loaded = computed(() => signInState.value !== null)
    const wantsPassword = ref(false)
    const password = ref('')
    const repeat = ref('')
    const busy = ref('')
    const newKey = ref('')
    const guard = ref(null)
    const guardPassword = ref('')
    const guardError = ref('')
    const guardBusy = ref(false)
    const guardInput = ref(null)
    const [statusText, statusKind, setStatus, clearStatus] = makeStatus()

    const fields = computed(() => passwordFieldsOf(state.value))
    const askForPassword = computed(() => Boolean(state.value.password_set) || wantsPassword.value)
    const stateText = computed(() => signInStateText(state.value, { choosing: wantsPassword.value }))
    const proxyChoices = computed(() => proxyChoicesOf(state.value.trusted_headers))
    const identityText = computed(() => proxyIdentityText(state.value.proxy_identity))

    const focusGuardInput = () => requestAnimationFrame(() => requestAnimationFrame(() => guardInput.value?.focus({ preventScroll: true })))

    const askGuarded = ({ dialog, run }) => {
      guardPassword.value = ''
      guardError.value = ''
      guard.value = { dialog, run, needsPassword: fields.value.current }
      if (fields.value.current) nextTick(focusGuardInput)
    }

    const closeGuard = () => {
      if (guardBusy.value) return
      guard.value = null
      guardPassword.value = ''
      guardError.value = ''
    }

    const submitGuard = async () => {
      if (!guard.value || guardBusy.value) return
      const problem = guardProblemOf({ needsPassword: guard.value.needsPassword, typed: guardPassword.value })
      if (problem) {
        guardError.value = problem
        return
      }
      guardBusy.value = true
      try {
        await holdAtLeast({ task: () => guard.value.run(guardBodyOf({ needsPassword: guard.value.needsPassword, typed: guardPassword.value })) })
        guardBusy.value = false
        closeGuard()
      } catch (err) {
        guardBusy.value = false
        if (keepsGuardOpen(err)) {
          guardError.value = err.message
          guardPassword.value = ''
          focusGuardInput()
          return
        }
        const failure = guard.value.dialog?.failure
        closeGuard()
        toast({ text: `${failure ?? 'Not saved'}: ${err.message}`, kind: 'error' })
      }
    }

    const savePassword = () => {
      if (busy.value || !password.value) return
      if (password.value !== repeat.value) return setStatus(PASSWORDS_DIFFER_MESSAGE, 'err', 0)
      clearStatus()
      const wasSet = Boolean(state.value.password_set)
      const run = async (body = {}) => {
        state.value = await api('PUT', '/api/sign-in/password', { ...body, password: password.value })
        password.value = ''
        repeat.value = ''
        wantsPassword.value = false
        toast({ text: wasSet ? 'Changed the password' : 'Sign-in is on. This device stays signed in.' })
      }
      if (!wasSet) return runAlone({ action: 'save', run, onError: (err) => setStatus(err.message, 'err', 0) })
      askGuarded({ dialog: signInGuardDialog({ action: 'change-password' }), run })
    }

    const runAlone = async ({ action, run, onError }) => {
      busy.value = action
      try {
        await holdAtLeast({ task: run })
      } catch (err) {
        onError(err)
      } finally {
        busy.value = ''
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
      askGuarded({
        dialog: signInGuardDialog({ action: 'turn-off' }),
        run: async (body) => {
          state.value = await api('DELETE', '/api/sign-in', body)
          wantsPassword.value = false
          newKey.value = ''
          toast({ text: 'Sign-in is off. Freetvarr opens with no password.' })
        },
      })
    }

    const saveProxy = (header) => askGuarded({
      dialog: signInGuardDialog({ action: 'proxy', header }),
      run: async (body) => {
        state.value = await api('PUT', '/api/sign-in/trusted-header', { ...body, header })
      },
    })

    const askNewKey = () => askGuarded({
      dialog: signInGuardDialog({ action: 'api-key', replacing: Boolean(state.value.api_key_set) }),
      run: async (body) => {
        const { api_key: key, ...next } = await api('POST', '/api/sign-in/api-key', body)
        state.value = next
        newKey.value = key
      },
    })

    const signOutOthers = () => runAlone({
      action: 'others',
      run: async () => {
        state.value = await api('POST', '/api/sign-in/sign-out-others')
        toast({ text: 'Signed out every other device' })
      },
      onError: (err) => toast({ text: `Devices not signed out: ${err.message}`, kind: 'error' }),
    })

    const signOut = async () => {
      try {
        const { path } = await api('POST', '/api/sign-out')
        window.location.assign(path)
      } catch (err) {
        toast({ text: `Not signed out: ${err.message}`, kind: 'error' })
      }
    }

    const deleteKey = () => runAlone({
      action: 'delete-key',
      run: async () => {
        state.value = await api('DELETE', '/api/sign-in/api-key')
        newKey.value = ''
        toast({ text: 'Deleted the API key' })
      },
      onError: (err) => toast({ text: `API key not deleted: ${err.message}`, kind: 'error' }),
    })

    onMounted(loadSignInState)

    return {
      state, loaded, loadError: signInLoadError, fields, askForPassword, stateText, proxyChoices, identityText,
      password, repeat, busy, newKey, statusText, statusKind, minLength: MIN_PASSWORD_LENGTH,
      guard, guardPassword, guardError, guardBusy, guardInput,
      onToggle, savePassword, signOutOthers, signOut, saveProxy, askNewKey, deleteKey, submitGuard, closeGuard,
    }
  },
}
