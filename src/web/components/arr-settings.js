import { ref, reactive, onMounted } from '/vendor/vue.esm-browser.prod.js'
import { FIND_ARR_HINT, arrFailureOf, arrRowOf, arrStatusOf, keyPlaceholderOf, findResultText } from '/arr-text.js'
import { holdCheck } from '/pending.js'
import { api } from '/shared/api.js'
import { useEasedRowHeight } from '/shared/composables.js'

const ArrStatusRow = {
  props: { status: { type: Object, default: null } },
  template: `
    <div ref="root" class="settings-row">
      <div class="arr-status-row" role="status">
        <span :class="['ui-dot', ARR_DOTS[status?.kind ?? 'none']]" aria-hidden="true"></span>
        <span class="settings-toggle-text">
          <span class="settings-row-title"><template v-if="status">{{ status.title }}</template><span v-else class="ui-skeleton is-text" style="--skeleton-w: 6em"></span></span>
          <span class="settings-row-meta"><meta-line v-if="status" :text="status.detail" /><span v-else class="ui-skeleton is-text" style="--skeleton-w: 14em"></span></span>
        </span>
      </div>
    </div>
  `,
  setup() {
    const root = ref(null)
    useEasedRowHeight(() => root.value)
    return { root, ARR_DOTS }
  },
}

const ARR_DOTS = { none: 'is-none', ok: 'is-ok', err: 'is-fail' }

export const ArrSettings = {
  components: { ArrStatusRow },
  template: `
    <div class="settings-group" data-setting="arr-find">
      <div class="ui-group">
        <div class="settings-row">
          <div class="settings-row-actions">
            <check-button class="ui-button" :checking="finding" busy-label="Looking…" @click="find"><search-icon /> Find Sonarr and Radarr</check-button>
            <check-status class="status-readout info" :text="findText" :checking="finding" />
          </div>
          <p class="settings-hint"><rich-text :text="FIND_ARR_HINT" /></p>
        </div>
      </div>
    </div>
    <div class="settings-group" data-setting="sonarr">
      <h3 class="ui-group-label">Sonarr</h3>
      <div class="ui-group">
        <arr-status-row :status="rowOf('sonarr')" />
        <div class="settings-row" data-setting="sonarr-url">
          <label class="field-label" for="settings-sonarr-url">Sonarr URL</label>
          <input v-no-autofill id="settings-sonarr-url" type="url" class="field-input" v-model="form.sonarr.url"
            placeholder="http://192.168.1.10:8989" autocomplete="off" spellcheck="false" />
        </div>
        <div class="settings-row" data-setting="sonarr-key">
          <label class="field-label" for="settings-sonarr-key">API key</label>
          <input v-no-autofill id="settings-sonarr-key" type="password" class="field-input" v-model="form.sonarr.apiKey"
            :placeholder="keyPlaceholderOf({ app: 'sonarr', saved: saved.sonarr })" autocomplete="off" spellcheck="false" />
          <p v-if="saved.sonarr?.keySource === 'config.xml'" class="settings-hint">Read from Sonarr's <code>config.xml</code>.</p>
        </div>
        <div class="settings-row settings-row-actions">
          <check-button class="ui-button ui-button-sm" :checking="isTesting('sonarr')" :disabled="Boolean(testing)" @click="test('sonarr')"><pulse-icon /> Test connection</check-button>
        </div>
      </div>
    </div>
    <div class="settings-group" data-setting="radarr">
      <h3 class="ui-group-label">Radarr</h3>
      <div class="ui-group">
        <arr-status-row :status="rowOf('radarr')" />
        <div class="settings-row" data-setting="radarr-url">
          <label class="field-label" for="settings-radarr-url">Radarr URL</label>
          <input v-no-autofill id="settings-radarr-url" type="url" class="field-input" v-model="form.radarr.url"
            placeholder="http://192.168.1.10:7878" autocomplete="off" spellcheck="false" />
        </div>
        <div class="settings-row" data-setting="radarr-key">
          <label class="field-label" for="settings-radarr-key">API key</label>
          <input v-no-autofill id="settings-radarr-key" type="password" class="field-input" v-model="form.radarr.apiKey"
            :placeholder="keyPlaceholderOf({ app: 'radarr', saved: saved.radarr })" autocomplete="off" spellcheck="false" />
          <p v-if="saved.radarr?.keySource === 'config.xml'" class="settings-hint">Read from Radarr's <code>config.xml</code>.</p>
        </div>
        <div class="settings-row settings-row-actions">
          <check-button class="ui-button ui-button-sm" :checking="isTesting('radarr')" :disabled="Boolean(testing)" @click="test('radarr')"><pulse-icon /> Test connection</check-button>
        </div>
      </div>
    </div>
    <div class="settings-group" data-setting="arr-unmonitor">
      <h3 class="ui-group-label">When you delete</h3>
      <div class="ui-group">
        <div class="settings-row">
          <toggle-switch v-model="unmonitor" :pending="!loaded" class="settings-toggle">
            <span class="settings-toggle-text">
              <span class="settings-row-title">Stop downloading it again</span>
              <span class="settings-row-meta">Sonarr and Radarr stop monitoring an episode or film you delete here.</span>
            </span>
          </toggle-switch>
        </div>
      </div>
    </div>
  `,
  setup(_, { expose }) {
    const apps = [
      { key: 'sonarr', name: 'Sonarr', port: 8989 },
      { key: 'radarr', name: 'Radarr', port: 7878 },
    ]
    const saved = reactive({ sonarr: null, radarr: null })
    const form = reactive({ sonarr: { url: '', apiKey: '' }, radarr: { url: '', apiKey: '' } })
    const status = reactive({ sonarr: null, radarr: null })
    const openingTest = reactive({ sonarr: false, radarr: false })
    const unmonitor = ref(true)
    const loaded = ref(false)
    const finding = ref(false)
    const findText = ref('')
    const testing = ref('')
    let savedUnmonitor = true

    const isTesting = (app) => testing.value === app || openingTest[app]
    const rowOf = (app) => arrRowOf({ status: status[app], saved: saved[app] })

    const use = (body) => {
      for (const app of apps) {
        saved[app.key] = body[app.key]
        form[app.key].url = body[app.key].url || ''
        form[app.key].apiKey = ''
      }
      unmonitor.value = body.unmonitorOnDelete
      savedUnmonitor = body.unmonitorOnDelete
      loaded.value = true
    }

    const test = async (app) => {
      testing.value = app
      try {
        const result = await holdCheck(async () => {
          await save()
          return api('POST', `/api/arr/${app}/test`, {})
        })
        status[app] = arrStatusOf({ app, result })
      } catch (err) {
        status[app] = arrFailureOf(err)
      } finally {
        testing.value = ''
      }
    }

    const load = async () => {
      try {
        const body = await api('GET', '/api/arr')
        use(body)
        await Promise.all(apps.filter(({ key }) => body[key].url && body[key].hasKey).map(({ key }) => testOnOpening(key)))
      } catch (err) {
        for (const { key } of apps) status[key] = arrFailureOf(err)
      }
    }

    const testOnOpening = async (app) => {
      openingTest[app] = true
      try {
        status[app] = arrStatusOf({ app, result: await api('POST', `/api/arr/${app}/test`, {}) })
      } catch (err) {
        status[app] = arrFailureOf(err)
      } finally {
        openingTest[app] = false
      }
    }

    const find = async () => {
      finding.value = true
      try {
        const found = await holdCheck(() => api('POST', '/api/arr/find', {}))
        for (const app of apps) {
          if (found[app.key]?.url && !form[app.key].url) form[app.key].url = found[app.key].url
        }
        findText.value = findResultText(found)
      } catch (err) {
        findText.value = `Could not look: ${err.message}`
      } finally {
        finding.value = false
      }
    }

    const save = async () => {
      const body = {}
      for (const app of apps) {
        const entry = {}
        if ((saved[app.key]?.url || '') !== form[app.key].url.trim()) entry.url = form[app.key].url.trim()
        if (form[app.key].apiKey.trim()) entry.api_key = form[app.key].apiKey.trim()
        if (Object.keys(entry).length) body[app.key] = entry
      }
      if (unmonitor.value !== savedUnmonitor) body.unmonitor_on_delete = unmonitor.value
      if (!Object.keys(body).length) return []
      const result = await api('PUT', '/api/arr', body)
      use(result)
      return result.cleared ?? []
    }

    onMounted(load)
    expose({ save, load })
    return { saved, form, status, unmonitor, loaded, finding, findText, testing, rowOf, isTesting, FIND_ARR_HINT, keyPlaceholderOf, find, test }
  },
}
