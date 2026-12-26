import {
  ref,
  reactive,
  computed,
  onMounted,
  onUnmounted,
  watch,
  nextTick,
} from '/vendor/vue.esm-browser.prod.js'
import { revealStepMs, isStepResolved, pacedSteps, STEP_PACING } from '/paced-reveal.js'
import { DEFAULT_SYNC_CRON, SYNC_SCHEDULE_PRESETS, syncSchedulePreset } from '/sync-schedule.js'
import { withBrowserNetwork } from '/lan-network.js'
import { fieldAfterCheck, holdCheck, runNow } from '/pending.js'
import { wizardSkipConfirm } from '/wizard-skip.js'
import { useConfirm } from '/components/dialogs.js'
import { morphBarsIntoChips } from '/components/setup-morph.js'
import {
  SETUP_STEPS,
  partFills,
  stepCaption,
  railGroups,
  stepDoneValues,
  readySummaryRows,
  readyDestinationRows,
  readyImportNote,
  plexLibraryTitles,
  isSetupComplete,
} from '/setup-steps.js'
import {
  failedCheck,
  changedSettings,
  storageSummaryText,
  storageCheckOutcome,
  folderRows,
  PLEX_SECTION_ROWS,
  prefillPlexSections,
  visiblePlexSectionRows,
  plexSectionOptions,
  plexSectionSettings,
  plexServerUrl,
  plexNoTokenProblem,
  plexUnreachableProblem,
  LOCAL_PLEX_URL,
  detectedPlexTokenState,
} from '/setup-folders.js'
import { formatClock } from '/time-format.js'
import { api, fetchSettings } from '/shared/api.js'
import { reenterLineOf } from '/save-notice.js'
import { FLASH_DEFAULT_MS } from '/shared/composables.js'
import { DOCS_BASE } from '/shared/constants.js'
import { tvhDetectSummary, tvhTestSummary } from '/shared/format.js'
import {
  makeStatus,
  usePathCheck,
  mediaFolderStatus,
  describeMediaFolder,
  recordingsFolderStatus,
  describeRecordingsFolder,
  tvhRecordingsPathStatus,
  describeTvhRecordingsPath,
} from '/shared/path-check.js'
import { tz, browserTimeZone } from '/shared/time.js'
import { scrollPageTo } from '/shared/page-scroll.js'
import { wait, prefersReducedMotion } from '/shared/utils.js'
import { SetupRunList, SetupStatusIcon, BOOTSTRAP_REVEAL_POLL_MS } from '/views/welcome-shared.js'
import { SystemTour } from '/components/system-tour.js'
import { createBootstrapCheck, leaveTvheadendStep, nextStepAfter } from '/setup-wizard-flow.js'
import { FREETVBOX_LOGIN_HINT, FREETVBOX_TVHEADEND_TEXT } from '/freetvbox-text.js'

const syncFrequency = (cron) => {
  const preset = SYNC_SCHEDULE_PRESETS.find((p) => p.cron === syncSchedulePreset(cron))
  return preset ? preset.label.toLowerCase() : 'on your sync schedule'
}

export const WelcomeView = {
  components: { SetupRunList, SetupStatusIcon, SystemTour },
  template: `
    <div :class="['setup-page', { 'has-rail': step > 1 }]">
      <system-tour v-if="step === 1 && touring" @done="startFromTour" />
      <section v-else-if="step === 1" class="setup-hero" aria-labelledby="setup-hero-title">
        <button type="button" class="setup-later setup-hero-later" @click="skipToSettings">Finish later</button>
        <div class="setup-hero-inner">
          <h1 id="setup-hero-title" class="setup-hero-title"><brand-wordmark class="setup-hero-word" data-intro-target /></h1>
          <p class="setup-hero-lede">Record free-to-air TV and watch it on any screen.</p>
          <p class="setup-hero-sub">Setup connects Freetvarr to your tuner. Most of it runs by itself; you check what it finds.</p>
        </div>
        <div class="setup-hero-inner">
          <ol class="ui-group setup-plan">
            <li v-for="(part, index) in PLAN" :key="part.title" class="ui-group-row">
              <span class="setup-plan-num" aria-hidden="true">{{ index + 1 }}</span>
              <span class="ui-group-row-main"><span class="ui-group-row-title">{{ part.title }}</span><span class="ui-group-row-meta"><rich-text :text="part.meta" /></span></span>
            </li>
          </ol>
        </div>
        <div class="setup-hero-inner setup-block">
          <div class="ui-group">
            <div class="setup-select-row">
              <label class="ui-group-row-main" for="setup-time-zone">
                <span class="ui-group-row-title">Time zone</span>
                <span class="ui-group-row-meta ui-tabular">Now {{ zoneClock }}</span>
              </label>
              <select id="setup-time-zone" class="field-input" v-model="timeZone">
                <option v-for="zone in zones" :key="zone" :value="zone">{{ zone }}</option>
              </select>
            </div>
          </div>
          <p class="setup-quiet-text"><rich-text :text="zoneSourceText" /></p>
          <p v-if="hasExistingConfig" class="setup-quiet-text">Your saved settings are filled in. A field you leave as it is keeps its saved value.</p>
        </div>
        <div class="setup-hero-inner setup-hero-start">
          <button type="button" class="ui-button ui-button-secondary" @click="touring = true">How it works</button>
          <button type="button" class="ui-button ui-button-primary" @click="next" :disabled="saving">Start setup <arrow-right-icon /></button>
          <p v-if="saveStatusText" class="setup-hint is-error">{{ saveStatusText }}</p>
        </div>
      </section>

      <template v-else>
        <div class="setup-top">
          <div :class="['setup-progress', { 'is-hidden': markState === 'chips' }]" role="progressbar" aria-valuemin="0" :aria-valuemax="STEP_COUNT"
            :aria-valuenow="Math.min(current, STEP_COUNT)" :aria-label="caption">
            <div v-for="(fill, index) in fills" :key="index" class="setup-progress-chip"><span class="setup-progress-track" data-morph-chrome></span><span class="setup-progress-fill" data-morph-bar :style="{ transform: 'scaleX(' + fill + ')' }"></span></div>
          </div>
          <div class="setup-top-row" data-morph-chrome>
            <span class="ui-meta">{{ caption }}</span>
            <button v-if="!isReady" type="button" class="setup-later" @click="skipToSettings">Finish later</button>
          </div>
        </div>

        <aside class="setup-rail" aria-label="Setup steps">
          <div v-for="group in rail" :key="group.label" class="setup-rail-group">
            <p class="setup-rail-label">
              <span :class="['setup-rail-bar', { 'is-hidden': markState === 'chips' }]"><span class="setup-progress-track" data-morph-chrome></span><span class="setup-progress-fill" data-morph-bar :style="{ transform: 'scaleX(' + group.fill + ')' }"></span></span>
              {{ group.label }}
            </p>
            <template v-for="item in group.steps" :key="item.key">
              <button v-if="item.state === 'done' && !isReady" type="button" class="setup-rail-step is-done" @click="jumpTo(item.index)">
                <span class="setup-rail-step-title">{{ item.title }}</span>
                <span v-if="item.value" class="setup-rail-step-value">{{ item.value }}</span>
              </button>
              <div v-else :class="['setup-rail-step', 'is-' + item.state]" :aria-current="item.state === 'current' ? 'step' : null">
                <span class="setup-rail-step-title">{{ item.title }}</span>
                <span v-if="item.value" class="setup-rail-step-value">{{ item.value }}</span>
              </div>
            </template>
          </div>
          <div class="setup-rail-foot">
            <button v-if="!isReady" type="button" class="setup-later" @click="skipToSettings">Finish later</button>
          </div>
        </aside>

        <main class="setup-main">
          <header class="setup-head">
            <brand-mark v-if="isReady && complete" ref="doneMark" :class="['setup-done-mark', { 'is-shown': markState === 'chips' }]" />
            <h1 ref="heading" tabindex="-1" class="ui-page-title">{{ stepTitle }}</h1>
            <p v-if="subtitle" :class="['ui-page-subtitle', { 'is-balanced': subtitleBalanced }]">{{ subtitle }}</p>
          </header>

          <div v-if="step === 2" class="setup-body">
            <div class="setup-block">
              <div class="setup-fields">
                <div class="field-row">
                  <label class="field-label" for="setup-tvh-url">TVHeadend address</label>
                  <input v-no-autofill id="setup-tvh-url" type="text" inputmode="url" :class="['field-input', { 'is-invalid': tvhKind === 'err' && !tvhTesting }]" v-model="tvhUrl" placeholder="e.g. http://192.168.1.10:9981" />
                  <check-status class="setup-hint is-error" :text="tvhKind === 'err' ? tvhText : ''" :checking="tvhTesting"><template #idle><p class="setup-hint">
                    <template v-if="tvhDetecting"><span class="setup-spinner" aria-hidden="true"></span>Searching your network…</template>
                    <template v-else-if="tvhDiscoverText">
                      <span :class="tvhDiscoverKind === 'err' ? 'setup-text-error' : tvhDiscoverKind === 'ok' ? 'setup-text-ok' : ''">{{ tvhDiscoverText }}</span>
                      · <button type="button" class="setup-inline-link" @click="detectTvh()">Search again</button>
                    </template>
                    <button v-else type="button" class="setup-inline-link" @click="detectTvh()">Search your network</button>
                  </p></template></check-status>
                </div>
              </div>
              <div v-if="tvhCandidates.length > 1" class="ui-group">
                <button v-for="c in tvhCandidates" :key="c.url" type="button" class="ui-group-row" @click="useTvhCandidate(c)">
                  <span class="ui-group-row-main"><span class="ui-group-row-title">Use this TVHeadend</span><span class="ui-group-row-meta setup-mono">{{ c.url }}</span></span>
                </button>
              </div>
            </div>

            <div v-if="showSecure && !secureStepsVisible" class="setup-block">
              <h2 class="ui-group-label">Secure TVHeadend</h2>
              <div class="ui-banner is-warning"><span class="ui-banner-text">This TVHeadend has no logins yet, so anyone on your network can change it. Freetvarr makes an admin login for you and one for itself, then turns off open access.</span></div>
              <div class="setup-fields is-two">
                <div class="field-row">
                  <label class="field-label" for="setup-admin-user">Admin username</label>
                  <input v-no-autofill id="setup-admin-user" type="text" class="field-input" v-model="secureAdminUsername" :disabled="securing" />
                </div>
                <div class="field-row">
                  <label class="field-label" for="setup-admin-password">Admin password</label>
                  <div class="field-action-controls keeps-inline">
                    <input v-no-autofill.new-password id="setup-admin-password" ref="secureAdminPasswordInput" :type="secureShowPassword ? 'text' : 'password'" class="field-input" v-model="secureAdminPassword" :disabled="securing" />
                    <button type="button" class="ui-icon-button" @click="secureShowPassword = !secureShowPassword" :aria-label="secureShowPassword ? 'Hide password' : 'Show password'" :aria-pressed="secureShowPassword"><eye-off-icon v-if="secureShowPassword" /><eye-icon v-else /></button>
                  </div>
                  <p class="setup-hint">You sign in to TVHeadend with this. Freetvarr does not keep it.</p>
                </div>
                <div class="field-row is-wide">
                  <label class="field-label" for="setup-prefixes">Allowed networks</label>
                  <input v-no-autofill id="setup-prefixes" type="text" class="field-input" v-model="securePrefixes" :disabled="securing" placeholder="e.g. 192.168.1.0/24, 127.0.0.0/8" />
                  <p class="setup-hint">Both logins work only from these networks. Freetvarr guessed them from this computer and this browser; add any network you sign in to TVHeadend from.</p>
                </div>
              </div>
              <p class="setup-hint">Freetvarr signs in as <span class="setup-mono">freetvarr</span> with a password it makes and keeps for itself.</p>
              <button type="button" class="setup-quiet-link" :disabled="securing" @click="useManualLogin">Use my own TVHeadend login instead</button>
            </div>

            <div v-if="secureStepsVisible" class="setup-block">
              <setup-run-list :steps="secureShownSteps" />
            </div>
            <div v-if="secureError" class="setup-block">
              <p class="setup-hint is-error">{{ secureError }}</p>
              <p v-if="secureNext" class="setup-hint">{{ secureNext }}</p>
              <button v-if="showSecure && !securing" type="button" class="setup-quiet-link" @click="backToSecureForm">Back to the form</button>
            </div>
            <p v-if="securedAs" class="setup-hint"><span class="setup-text-ok">TVHeadend is secured.</span> Sign in to TVHeadend as {{ securedAs }} from now on; Freetvarr signs in as freetvarr.</p>

            <div v-if="!showSecure" class="setup-block">
              <div class="setup-fields is-two">
                <div class="field-row">
                  <label class="field-label" for="setup-tvh-user">Username</label>
                  <input v-no-autofill id="setup-tvh-user" type="text" class="field-input" v-model="tvhUsername" v-autofocus="manualLogin" />
                </div>
                <div class="field-row">
                  <label class="field-label" for="setup-tvh-password">Password</label>
                  <input v-no-autofill id="setup-tvh-password" type="password" class="field-input" v-model="tvhPassword"
                    :placeholder="tvhPasswordSet ? '••••• (stored)' : ''" autocomplete="off" />
                </div>
              </div>
              <p v-if="tvhKind === 'ok' && tvhText" class="setup-hint setup-text-ok" role="status">{{ tvhText }}</p>
              <p v-else-if="isBox" class="setup-hint is-balanced">{{ FREETVBOX_LOGIN_HINT }}</p>
              <p v-else-if="!securedAs" class="setup-hint">Leave both blank if TVHeadend allows access without a login.</p>
              <button v-if="canSecureAgain" type="button" class="setup-quiet-link" @click="manualLogin = false">Let Freetvarr secure TVHeadend instead</button>
            </div>
          </div>

          <channel-setup-step v-if="step === 3" ref="channelStep" :tvh-url="tvhUrl" action-in-bar @state="channelState = $event" />

          <guide-setup-step v-if="step === 4" ref="guideStep" :tvh-url="tvhUrl" action-in-bar @state="guideState = $event" @back="step = 3" />

          <div v-if="step === 5" class="setup-body">
            <div class="setup-block">
              <setup-run-list v-if="storageChecking && !storageChecked" :steps="FOLDER_CHECK_STEPS" />
              <div v-else-if="storageChecked" class="ui-group">
                <div v-for="row in storageRows" :key="row.key" class="ui-group-row">
                  <setup-status-icon :status="row.ok ? 'done' : 'failed'" />
                  <span class="ui-group-row-main"><span class="ui-group-row-title">{{ row.title }}</span><span class="ui-group-row-meta setup-mono">{{ row.path }}</span></span>
                  <span class="ui-group-row-value">{{ row.value }}</span>
                </div>
              </div>
              <template v-for="p in storageProblems" :key="p.text">
                <p class="setup-hint is-error">{{ p.text }}</p>
                <p class="setup-hint"><rich-text :text="p.fix" /></p>
              </template>
              <p v-for="note in storageNotes" :key="note" class="setup-hint">{{ note }}</p>
              <div class="setup-link-row">
                <check-button v-if="storageChecked" class="setup-quiet-link" :checking="storageChecking" busy-label="Checking…" @click="checkStorage({ hold: holdCheck })">Check again</check-button>
                <button type="button" class="setup-quiet-link ui-disclosure-trigger" :aria-expanded="String(storageAdvancedOpen)" @click="storageAdvancedOpen = !storageAdvancedOpen">Change folders</button>
              </div>
            </div>
            <div v-if="storageAdvancedOpen" class="setup-block">
              <div class="setup-fields">
                <div class="field-row">
                  <label class="field-label" for="setup-media-root">TV library folder</label>
                  <div class="field-action-controls">
                    <input v-no-autofill v-autofocus id="setup-media-root" type="text" :class="['field-input', 'setup-mono-input', { 'is-invalid': mediaRootCheck.text && mediaRootCheck.kind === 'err' && !mediaRootCheck.checking }]" v-model="mediaRoot" @input="clearStaleLibraryStatus" placeholder="/data/media/tv" />
                    <check-button class="ui-button ui-button-secondary" :checking="mediaRootCheck.checking" :disabled="storageChecking" @click="mediaRootCheck.run">Test</check-button>
                  </div>
                  <check-status :class="['setup-hint', { 'is-error': mediaRootCheck.kind === 'err' }]" :text="mediaRootCheck.text" :checking="mediaRootCheck.checking" />
                </div>
                <div class="field-row">
                  <label class="field-label" for="setup-recordings-root">Recordings folder, as Freetvarr sees it</label>
                  <div class="field-action-controls">
                    <input v-no-autofill id="setup-recordings-root" type="text" :class="['field-input', 'setup-mono-input', { 'is-invalid': recordingsCheck.text && recordingsCheck.kind === 'err' && !recordingsCheck.checking }]" v-model="recordingsRoot" @input="recordingsCheck.clear" placeholder="/data/recordings" />
                    <check-button class="ui-button ui-button-secondary" :checking="recordingsCheck.checking" :disabled="storageChecking" @click="recordingsCheck.run">Test</check-button>
                  </div>
                  <check-status :class="['setup-hint', { 'is-error': recordingsCheck.kind === 'err' }]" :text="recordingsCheck.text" :checking="recordingsCheck.checking" />
                </div>
                <div class="field-row">
                  <label class="field-label" for="setup-tvh-path">Recordings folder, as TVHeadend sees it</label>
                  <div class="field-action-controls">
                    <input v-no-autofill id="setup-tvh-path" type="text" :class="['field-input', 'setup-mono-input', { 'is-invalid': tvhPathCheck.text && tvhPathCheck.kind === 'err' && !tvhPathCheck.checking }]" v-model="tvhRecordingsPath" @input="tvhPathCheck.clear" placeholder="/recordings" />
                    <check-button class="ui-button ui-button-secondary" :checking="tvhPathCheck.checking" :disabled="storageChecking" @click="tvhPathCheck.run">Test</check-button>
                  </div>
                  <check-status :class="['setup-hint', { 'is-error': tvhPathCheck.kind === 'err' }]" :text="tvhPathCheck.text" :checking="tvhPathCheck.checking" />
                </div>
              </div>
              <p class="setup-hint">Enter each folder as Freetvarr sees it inside its container, from the volumes in <code>docker-compose.yml</code>. If you change a folder there, change it here too. TVHeadend and Freetvarr share the recordings folder, and each can see it at a different path.</p>
            </div>
          </div>

          <div v-if="step === 6" class="setup-body">
            <div class="setup-block">
              <setup-run-list v-if="plexChecking && !plexProblem" :steps="PLEX_LOOK_STEPS" />
              <div v-else-if="plexConnected" class="ui-group">
                <div class="ui-group-row">
                  <setup-status-icon status="done" />
                  <span class="ui-group-row-main"><span class="ui-group-row-title">Plex</span><span class="ui-group-row-meta setup-mono">{{ plexUrl }}</span></span>
                  <span class="ui-group-row-value">Connected</span>
                </div>
                <template v-if="plexSections.length">
                  <div v-for="row in plexSectionRows" :key="row.kind" class="setup-select-row">
                    <label class="ui-group-row-main" :for="'wizard-plex-' + row.kind + '-section'"><span class="ui-group-row-title">{{ row.label }}</span></label>
                    <select :id="'wizard-plex-' + row.kind + '-section'" class="field-input" v-model="plexPicks[row.kind]">
                      <option value="">{{ row.empty }}</option>
                      <option v-for="sec in row.options" :key="sec.key" :value="sec.key">{{ sec.title }}</option>
                    </select>
                  </div>
                </template>
              </div>
              <div v-else-if="plexCandidates.length > 1" class="ui-group">
                <button v-for="c in plexCandidates" :key="c.ip + ':' + c.port" type="button" class="ui-group-row" @click="usePlexCandidate(c)">
                  <span class="ui-group-row-main"><span class="ui-group-row-title">{{ c.name || 'Plex' }}</span><span class="ui-group-row-meta setup-mono">{{ c.ip }}:{{ c.port }}</span></span>
                </button>
              </div>
              <template v-else-if="plexProblem">
                <p class="setup-hint is-error">{{ plexProblem.text }}</p>
                <p class="setup-hint"><rich-text :text="plexProblem.fix" /> <a :href="plexDocsUrl" target="_blank" rel="noopener noreferrer">Plex setup</a> has the details.</p>
                <check-button class="setup-quiet-link" :checking="plexChecking" busy-label="Checking…" @click="findPlex({ hold: holdCheck })">Check again</check-button>
              </template>
              <p v-else class="setup-hint">Freetvarr did not find Plex. Recordings still go into your TV library folder for any media player. To add Plex, see <a :href="plexDocsUrl" target="_blank" rel="noopener noreferrer">Plex setup</a>.</p>
              <plex-library-setup v-if="!plexChecking || plexProblem" :plex-url="plexUrl" :plex-token="plexToken" :loads="plexSectionLoads"
                @created="usePlexLibraries" />
              <button type="button" class="setup-quiet-link ui-disclosure-trigger" :aria-expanded="String(plexAdvancedOpen)" @click="plexAdvancedOpen = !plexAdvancedOpen">Connect Plex by hand</button>
            </div>
            <div v-if="plexAdvancedOpen" class="setup-block">
              <div class="setup-fields">
                <div class="field-row">
                  <label class="field-label" for="setup-plex-url">Plex address</label>
                  <input v-no-autofill v-autofocus id="setup-plex-url" type="text" class="field-input" v-model="plexUrl" placeholder="e.g. http://192.168.1.10:32400" />
                </div>
                <div class="field-row">
                  <label class="field-label" for="setup-plex-token">Plex token</label>
                  <div class="field-action-controls">
                    <input v-no-autofill id="setup-plex-token" type="password" :class="['field-input', { 'is-invalid': plexTokenStatus && plexTokenStatusKind === 'err' && !plexDetectingToken }]" v-model="plexToken"
                      :placeholder="plexTokenSet ? '••••• (stored)' : 'Paste your Plex token'" autocomplete="off" />
                    <check-button class="ui-button ui-button-secondary" :checking="plexDetectingToken" busy-label="Finding…" @click="detectPlexToken">Find token</check-button>
                  </div>
                  <check-status :class="['setup-hint', { 'is-error': plexTokenStatusKind === 'err' }]" :text="plexTokenStatus" :checking="plexDetectingToken" />
                  <p class="setup-hint">Find token reads the token from Plex's settings file. It works with the Plex in Freetvarr's compose file. If you installed Plex yourself, enter the path to its <code>Preferences.xml</code> below, or paste the token from Plex.</p>
                </div>
                <div class="field-row">
                  <label class="field-label" for="setup-plex-prefs">Preferences.xml path, as Freetvarr sees it</label>
                  <input v-no-autofill id="setup-plex-prefs" type="text" class="field-input setup-mono-input" v-model="plexPrefsPath"
                    placeholder="/plex/Library/Application Support/Plex Media Server/Preferences.xml" />
                </div>
                <template v-if="!plexSections.length">
                  <div v-for="row in PLEX_SECTION_ROWS" :key="row.kind" class="field-row">
                    <label class="field-label" :for="'setup-plex-' + row.kind + '-number'">{{ row.label }} number</label>
                    <input v-no-autofill :id="'setup-plex-' + row.kind + '-number'" type="text" class="field-input" v-model="plexPicks[row.kind]" placeholder="Connect lists your libraries" />
                  </div>
                </template>
              </div>
              <check-button class="setup-quiet-link" :checking="plexProbing" :disabled="!plexUrl.trim()" busy-label="Connecting…" @click="connectPlex">Connect</check-button>
              <check-status :class="['setup-hint', { 'is-error': plexSectionsKind === 'err' }]" :text="plexSectionsText" :checking="plexProbing" />
            </div>
          </div>

          <div v-if="isReady" class="setup-body">
            <div class="ui-group">
              <div v-for="row in summaryRows" :key="row.key" class="ui-group-row">
                <setup-status-icon :status="row.ok ? 'done' : 'failed'" />
                <span class="ui-group-row-main">
                  <span class="ui-group-row-title">{{ row.title }}</span>
                  <span class="ui-group-row-meta"><rich-text :text="row.meta" /></span>
                  <button v-if="row.fix" type="button" class="setup-inline-link" @click="jumpToKey(row.fix.step)">{{ row.fix.label }}</button>
                </span>
                <span v-if="row.value" class="ui-group-row-value">{{ row.value }}</span>
              </div>
            </div>
            <div class="setup-block">
              <h2 class="ui-group-label">Recordings save to</h2>
              <div class="ui-group setup-destinations">
                <div v-for="row in destinationRows" :key="row.key" class="ui-group-row">
                  <setup-status-icon status="done" />
                  <span class="ui-group-row-main">
                    <span class="ui-group-row-title">{{ row.title }}</span>
                    <span :class="['ui-group-row-meta', { 'setup-mono': row.mono }]">{{ row.meta }}</span>
                  </span>
                  <span v-if="row.value" class="ui-group-row-value">{{ row.value }}</span>
                </div>
              </div>
            </div>
            <p class="setup-quiet-text">{{ importNote }} Change any of this later in Settings → SYSTEM → Setup. To check everything, <a href="#/settings/system/health">run the health checks</a>.</p>
            <button type="button" class="ui-button ui-button-primary setup-ready-action" @click="primary.run">{{ primary.label }}</button>
          </div>
        </main>

        <div :class="['setup-bar', { 'is-ready': isReady }]">
          <div class="setup-bar-inner">
            <button v-if="!isReady" type="button" class="ui-button ui-button-secondary setup-back" @click="back" :disabled="saving || securing" aria-label="Back">
              <arrow-left-icon /><span class="setup-back-label">Back</span>
            </button>
            <span :class="['setup-bar-note', { 'is-error': barNote.error }]" role="status">{{ barNote.text }}</span>
            <button v-if="secondary" type="button" class="ui-button ui-button-secondary" @click="secondary.run" :disabled="saving">{{ secondary.label }}</button>
            <check-button class="ui-button ui-button-primary setup-next" :checking="Boolean(primary.checking)" :disabled="primary.disabled" busy-label="Checking…" @click="primary.run">{{ primary.label }}</check-button>
          </div>
        </div>
      </template>
      <confirm-dialog :open="Boolean(confirming)" :dialog="confirming?.dialog" :icon="confirming?.icon"
        :busy="confirmBusy" @confirm="runConfirmed" @cancel="closeConfirm" />
    </div>
  `,
  setup() {
    const [plexSectionsText, plexSectionsKind, setPlexSections] = makeStatus()
    const [tvhText, tvhKind, setTvhText] = makeStatus()
    const [saveStatusText, saveStatusKind, setSaveStatus, clearSaveStatus] = makeStatus()
    const step = ref(1)
    const touring = ref(false)
    const totalSteps = FIRST_STEP + SETUP_STEPS.length
    const current = computed(() => step.value - FIRST_STEP)
    const isReady = computed(() => step.value === totalSteps)
    const fills = computed(() => partFills(current.value))
    const caption = computed(() => stepCaption(current.value))
    const saving = ref(false)

    const tvhUrl = ref('')
    const tvhUsername = ref('')
    const tvhPassword = ref('')
    const tvhPasswordSet = ref(false)
    const tvhTesting = ref(false)
    const tvhConnected = ref(false)
    const tvhFailed = ref(false)
    const recordingsRoot = ref('')
    const tvhRecordingsPath = ref('')
    const fillTvhRecordingsPath = (value) => { tvhRecordingsPath.value ||= value }
    const recordingsCheck = usePathCheck(() => recordingsFolderStatus({
      path: recordingsRoot.value,
      mediaRoot: mediaRoot.value,
    }))
    const tvhPathCheck = usePathCheck(() => tvhRecordingsPathStatus({
      path: tvhRecordingsPath.value,
      fill: fillTvhRecordingsPath,
    }))

    const timeZone = ref(browserTimeZone())
    const tzSource = ref('system')
    const clockMs = ref(Date.now())
    const clockTimer = setInterval(() => (clockMs.value = Date.now()), 15000)
    onUnmounted(() => clearInterval(clockTimer))
    const zones = computed(() => {
      const known = Intl.supportedValuesOf('timeZone')
      return timeZone.value && !known.includes(timeZone.value) ? [timeZone.value, ...known] : known
    })
    const zoneClock = computed(() => {
      try {
        return formatClock(clockMs.value, timeZone.value)
      } catch {
        return ''
      }
    })
    const zoneSourceText = computed(() => (tzSource.value === 'env'
      ? 'Pre-filled from TZ in your .env file.'
      : 'Pre-filled from this browser. Freetvarr uses it for the guide, recordings, and the sync schedule.'))

    const plexUrl = ref('')
    const plexToken = ref('')
    const plexPicks = reactive({ tv: '', oneoff: '', movies: '' })
    const plexLibraryPlan = ref(null)
    const plexSections = ref([])
    const plexProbing = ref(false)
    const plexCandidates = ref([])
    const plexDetectingToken = ref(false)
    const plexTokenStatus = ref('')
    const plexTokenStatusKind = ref('ok')
    const plexPrefsPath = ref('')
    const plexSectionLoads = ref(0)

    const setPlexTokenStatus = (msg, kind = 'ok', ms = FLASH_DEFAULT_MS) => {
      plexTokenStatus.value = msg
      plexTokenStatusKind.value = kind
      if (ms > 0) setTimeout(() => (plexTokenStatus.value = ''), ms)
    }

    const plexTokenSet = ref(false)

    const mediaRoot = ref('')
    const oneOffRoot = ref('')
    const moviesRoot = ref('')
    const importUnmatched = ref(true)
    const mediaRootCheck = usePathCheck(() => mediaFolderStatus(mediaRoot.value))

    const saved = reactive({
      mediaRoot: '', recordingsRoot: '', tvhRecordingsPath: '', plexUrl: '', plexSectionId: '', plexPrefsPath: '', plexPicks: {},
    })
    const syncCron = ref(DEFAULT_SYNC_CRON)
    const syncFrequencyText = computed(() => syncFrequency(syncCron.value))

    const hasExistingConfig = computed(() =>
      Boolean(tvhUrl.value || tvhPasswordSet.value || saved.plexUrl || plexTokenSet.value || saved.plexSectionId),
    )

    onMounted(async () => {
      const s = await fetchSettings().catch(() => ({}))
      tvhUrl.value = s.tvh_url || ''
      tvhConnected.value = Boolean(s.tvh_url)
      tvhUsername.value = s.tvh_username || ''
      tvhPasswordSet.value = Boolean(s.tvh_password_set)
      syncCron.value = s.sync_cron_effective || DEFAULT_SYNC_CRON
      tzSource.value = s.tz_source || 'system'
      timeZone.value = s.time_zone || s.tz_env || browserTimeZone() || s.tz || 'UTC'
      recordingsRoot.value = s.recordings_root || ''
      tvhRecordingsPath.value = s.tvh_recordings_path || ''
      mediaRoot.value = s.media_root || ''
      oneOffRoot.value = s.oneoff_root || ''
      moviesRoot.value = s.movies_root || ''
      importUnmatched.value = s.import_unmatched !== false
      plexUrl.value = s.plex_url || ''
      plexTokenSet.value = Boolean(s.plex_token_set)
      Object.assign(plexPicks, {
        tv: s.plex_tv_section_id || '',
        oneoff: s.plex_oneoff_section_id || '',
        movies: s.plex_movies_section_id || '',
      })
      plexPrefsPath.value = s.plex_prefs_path || ''
      Object.assign(saved, {
        mediaRoot: mediaRoot.value,
        recordingsRoot: recordingsRoot.value,
        tvhRecordingsPath: tvhRecordingsPath.value,
        plexUrl: plexUrl.value,
        plexSectionId: plexPicks.tv,
        plexPrefsPath: plexPrefsPath.value,
        plexPicks: { ...plexPicks },
      })
    })

    const storageChecking = ref(false)
    const storageChecked = ref(false)
    const storageProblems = ref([])
    const storageNotes = ref([])
    const storageRows = ref([])
    const storageAdvancedOpen = ref(false)
    const storageSummary = computed(() => storageSummaryText({
      mediaRoot: mediaRoot.value,
      recordingsRoot: recordingsRoot.value,
    }))
    const storageChanges = computed(() => changedSettings([
      ['media_root', mediaRoot.value, saved.mediaRoot],
      ['recordings_root', recordingsRoot.value, saved.recordingsRoot],
      ['tvh_recordings_path', tvhRecordingsPath.value, saved.tvhRecordingsPath],
    ]))

    const clearStaleLibraryStatus = () => {
      mediaRootCheck.clear()
      recordingsCheck.clear()
    }

    const checkStorage = async ({ hold = runNow } = {}) => {
      storageChecking.value = true
      const folders = {
        mediaRoot: mediaRoot.value,
        recordingsRoot: recordingsRoot.value,
        tvhRecordingsPath: tvhRecordingsPath.value,
      }
      const [library, recordings, tvh] = await hold(() => Promise.all([
        api('POST', '/api/media-root-test', { path: folders.mediaRoot }).catch(failedCheck),
        api('POST', '/api/recordings-root-test', { path: folders.recordingsRoot, media_root: folders.mediaRoot })
          .catch(failedCheck),
        api('POST', '/api/tvh-recordings-path-check', { path: folders.tvhRecordingsPath }).catch(failedCheck),
      ]))
      mediaRootCheck.show(describeMediaFolder(library))
      recordingsCheck.show(describeRecordingsFolder(recordings))
      tvhPathCheck.show(describeTvhRecordingsPath({ r: tvh, fill: fillTvhRecordingsPath }))
      const outcome = storageCheckOutcome({ folders, library, recordings, tvh })
      storageProblems.value = outcome.problems
      storageRows.value = folderRows({ folders, library, recordings, tvh })
      storageNotes.value = outcome.notes
      storageAdvancedOpen.value = outcome.problems.length > 0
      storageChecked.value = true
      storageChecking.value = false
    }

    const plexChecking = ref(false)
    const plexConnected = ref(false)
    const plexProblem = ref(null)
    const plexAdvancedOpen = ref(false)
    const plexEditedByHand = computed(() =>
      [plexUrl.value, plexToken.value, plexPicks.tv, plexPicks.movies, plexPicks.oneoff].some((field) => String(field ?? '').trim()))
    const plexDocsUrl = `${DOCS_BASE}guide/plex`
    const plexSectionRows = computed(() => visiblePlexSectionRows({ picks: plexPicks, plan: plexLibraryPlan.value })
      .map((row) => ({ ...row, options: plexSectionOptions({ sections: plexSections.value, type: row.type, pick: plexPicks[row.kind] }) })))
    const hasPlexToken = () => Boolean(plexToken.value || plexTokenSet.value)

    let sectionAutoLoadTimer = null
    watch([plexUrl, plexToken], ([url, token]) => {
      plexConnected.value = false
      clearTimeout(sectionAutoLoadTimer)
      if (!url || !token || plexChecking.value) return
      sectionAutoLoadTimer = setTimeout(() => loadPlexSections({ silent: true }), 600)
    })

    const channelState = ref({ busy: false, channels: 0, actionShown: false, action: null, intro: '', favourites: [] })
    const channelStep = ref(null)
    const guideStep = ref(null)
    const guideState = ref({ busy: false, linked: 0, total: 0, region: '', pending: 0, action: null, intro: '' })

    const canAdvance = computed(() => {
      if (step.value === 2) return Boolean(tvhUrl.value.trim()) && !showSecure.value
      if (step.value === 3) return !channelState.value.busy
      if (step.value === 4) return !guideState.value.busy
      return true
    })

    const plexWillSave = computed(() => plexConnected.value || plexEditedByHand.value)
    const plexSkipped = ref(false)
    const plexIsSetUp = computed(() => (plexWillSave.value && !plexSkipped.value) || Boolean(saved.plexUrl))
    const plexLibraries = computed(() => plexLibraryTitles({
      skipped: plexSkipped.value,
      livePicks: plexPicks,
      savedPicks: saved.plexPicks,
      sections: plexSections.value,
      moviesRoot: moviesRoot.value,
    }))

    const nextLabel = computed(() => {
      if (step.value === 2) return tvhFailed.value ? 'Try again' : 'Save and next'
      if (step.value === 3) return channelState.value.handledByBox || channelState.value.channels || channelState.value.busy ? 'Next' : 'Skip'
      if (step.value === 4) {
        if (guideState.value.pending) return 'Save and next'
        return guideState.value.handledByBox || guideState.value.linked || guideState.value.busy ? 'Next' : 'Skip'
      }
      if (step.value === 5) return Object.keys(storageChanges.value).length ? 'Save and next' : 'Next'
      if (step.value === 6) return plexEditedByHand.value && !plexConnected.value ? 'Save and next' : 'Next'
      return 'Next'
    })

    const stepTitle = computed(() => {
      if (isReady.value) return complete.value ? 'You’re set' : 'Nearly there'
      return SETUP_STEPS[current.value]?.title || ''
    })

    const subtitle = computed(() => {
      if (step.value === 2) return tvheadendSubtitle()
      if (step.value === 3) return channelState.value.intro
      if (step.value === 4) return guideState.value.intro
      if (step.value === 5) return storageSummary.value
      if (step.value === 6) return 'Optional. Pick the Plex library for TV episodes, movies, and one\u2011off recordings. After each sync, Freetvarr asks Plex to refresh them, so new recordings show up there.'
      return complete.value
        ? 'Freetvarr is ready to record. Open the TV guide, pick a programme, and press Record.'
        : 'Freetvarr needs channels and a guide before it can record a show by name.'
    })

    const subtitleBalanced = computed(() => (step.value === 2 && isBox.value)
      || (step.value === 3 && Boolean(channelState.value.handledByBox))
      || (step.value === 4 && Boolean(guideState.value.handledByBox)))

    const tvheadendSubtitle = () => {
      if (isBox.value) return FREETVBOX_TVHEADEND_TEXT
      if (securedAs.value) return 'TVHeadend is secured and Freetvarr is connected.'
      if (showSecure.value) {
        return tvhDiscoverKind.value === 'ok'
          ? 'Freetvarr found TVHeadend on your network. Check the address, then secure it.'
          : 'Check the TVHeadend address, then secure it.'
      }
      if (manualLogin.value) return 'Enter the login you made for Freetvarr in TVHeadend.'
      return 'Enter the address of your TVHeadend server and the login Freetvarr should use.'
    }

    const doneValues = computed(() => stepDoneValues({
      tvhUrl: tvhUrl.value,
      channels: channelState.value.channels,
      guideLinked: guideState.value.linked,
      guideTotal: guideState.value.total,
      folderProblems: storageProblems.value.length,
      plexLibraries: plexLibraries.value,
      plexConnected: plexIsSetUp.value,
    }))
    const rail = computed(() => railGroups({ current: current.value, doneValues: doneValues.value }))

    const summaryRows = computed(() => readySummaryRows({
      tvhUrl: tvhUrl.value,
      tvhUsername: tvhUsername.value,
      channels: channelState.value.channels,
      favourites: channelState.value.favourites,
      guideLinked: guideState.value.linked,
      guideTotal: guideState.value.total,
      guideRegion: guideState.value.region,
    }))
    const destinationRows = computed(() => readyDestinationRows({
      mediaRoot: mediaRoot.value,
      moviesRoot: moviesRoot.value,
      oneOffRoot: oneOffRoot.value,
      plexLibraries: plexIsSetUp.value ? plexLibraries.value : {},
    }))
    const importNote = computed(() => readyImportNote({ syncText: syncFrequencyText.value, importUnmatched: importUnmatched.value }))
    const complete = computed(() => isSetupComplete(summaryRows.value))

    const primary = computed(() => {
      if (isReady.value) return { label: complete.value ? 'Start watching' : 'Open Freetvarr', disabled: false, run: finish }
      if (step.value === 2 && showSecure.value && !securedAs.value) {
        return { label: securing.value ? 'Securing…' : 'Secure and connect', disabled: securing.value || !secureReady.value, run: secureTvh }
      }
      const child = { 3: [channelState, channelStep], 4: [guideState, guideStep] }[step.value]
      const action = child?.[0].value.action
      if (action) return { label: action.label, disabled: action.disabled || saving.value, run: () => child[1].value?.runAction() }
      if (step.value === 2 && saving.value) return { label: nextLabel.value, checking: true, disabled: true, run: next }
      return { label: saving.value ? 'Saving…' : nextLabel.value, disabled: !canAdvance.value || saving.value, run: next }
    })

    const secondary = computed(() => {
      const childState = { 3: channelState, 4: guideState }[step.value]?.value
      if (childState?.action && !childState.busy) {
        const kept = step.value === 3 ? childState.channels : childState.linked
        return { label: kept ? 'Next' : 'Skip', run: next }
      }
      if (step.value === 6 && plexWillSave.value) return { label: 'Skip Plex', run: skipPlex }
      return null
    })

    const barNote = computed(() => {
      if (saveStatusText.value) return { text: saveStatusText.value, error: saveStatusKind.value === 'err' }
      if (step.value === 2 && showSecure.value && !securing.value && !secureStepsVisible.value) return { text: secureInputProblem.value }
      if (step.value === 2 && !tvhUrl.value.trim()) return { text: 'Enter the TVHeadend address to continue.' }
      if (step.value === 3 && channelState.value.busy) return { text: 'Next unlocks when the scan finishes.' }
      if (step.value === 4 && guideState.value.busy) return { text: 'Next unlocks when the guide is set up.' }
      return { text: '' }
    })

    const canSecureAgain = computed(() => Boolean(bootstrap.value?.fresh) && manualLogin.value && !securedAs.value)

    const jumpTo = (index) => {
      clearSaveStatus()
      step.value = FIRST_STEP + index
    }

    const jumpToKey = (key) => jumpTo(SETUP_STEPS.findIndex((item) => item.key === key))

    const skipPlex = () => {
      clearSaveStatus()
      plexSkipped.value = true
      step.value = totalSteps
    }

    watch(step, (curr) => {
      if (curr === PLEX_STEP) plexSkipped.value = false
    })

    const heading = ref(null)
    const doneMark = ref(null)
    const markState = ref('bars')

    const visibleOf = (selector) => [...document.querySelectorAll(selector)]
      .filter((element) => element.getBoundingClientRect().width > 0)

    const playDoneMorph = async () => {
      await wait(PROGRESS_FILL_MS + MORPH_HOLD_MS)
      const mark = doneMark.value?.$el
      if (!isReady.value || !complete.value || !mark) return
      const cleanup = await morphBarsIntoChips({
        bars: visibleOf('[data-morph-bar]'),
        chrome: visibleOf('[data-morph-chrome]'),
        mark,
      })
      markState.value = 'chips'
      await nextTick()
      cleanup()
    }

    const railShown = () => window.matchMedia(RAIL_LAYOUT_QUERY).matches

    watch(step, (curr) => {
      markState.value = curr === totalSteps && railShown() ? 'chips' : 'bars'
    }, { flush: 'sync' })

    watch(step, async (curr) => {
      scrollPageTo({ top: 0 })
      await nextTick()
      heading.value?.focus({ preventScroll: true })
      if (curr === totalSteps && complete.value && markState.value === 'bars') playDoneMorph()
    })

    const dismiss = async () => {
      try {
        await api('POST', '/api/settings', { welcome_dismissed: true })
      } catch { /* wizard closes anyway */ }
    }

    const { confirming, confirmBusy, askConfirm, closeConfirm, runConfirmed } = useConfirm()

    const finish = async () => {
      await dismiss()
      window.location.hash = '#/home'
    }

    const leaveSetup = async () => {
      await dismiss()
      window.location.hash = '#/settings'
    }

    const skipToSettings = () => askConfirm({
      dialog: wizardSkipConfirm({ tvhConnected: tvhConnected.value }),
      run: leaveSetup,
    })

    const startFromTour = async () => {
      await next()
      touring.value = false
    }

    const back = () => {
      if (step.value > 1) {
        clearSaveStatus()
        step.value--
      }
    }

    const saveStorage = async () => {
      if (!Object.keys(storageChanges.value).length) return
      await api('POST', '/api/settings', storageChanges.value)
      Object.assign(saved, {
        mediaRoot: mediaRoot.value,
        recordingsRoot: recordingsRoot.value,
        tvhRecordingsPath: tvhRecordingsPath.value,
      })
    }

    const savePlex = async () => {
      if (!plexWillSave.value) return
      const body = {
        plex_url: plexUrl.value,
        ...plexSectionSettings(plexPicks),
        ...changedSettings([['plex_prefs_path', plexPrefsPath.value, saved.plexPrefsPath]]),
        ...(plexToken.value ? { plex_token: plexToken.value } : {}),
      }
      const result = await api('POST', '/api/settings', body)
      Object.assign(saved, {
        plexUrl: plexUrl.value,
        plexSectionId: plexPicks.tv,
        plexPrefsPath: plexPrefsPath.value,
        plexPicks: { ...plexPicks },
      })
      if (!result?.cleared?.includes('plex_token')) return true
      plexTokenSet.value = false
      plexAdvancedOpen.value = true
      setPlexTokenStatus(reenterLineOf('plex_token'), 'err', 0)
      return false
    }

    const next = async () => {
      if (saving.value) return
      if (step.value === totalSteps) return finish()
      clearSaveStatus()
      saving.value = true
      const from = step.value
      try {
        if (from === 1) {
          await api('POST', '/api/settings', { time_zone: timeZone.value })
          tz.value = timeZone.value
          tzSource.value = 'setting'
        } else if (from === 2) {
          const connected = await leaveTvheadendStep({ settleBootstrap, showsSecure: () => showSecure.value, testTvh: () => testTvh({ hold: holdCheck }) })
          if (!connected) return
        } else if (from === 4) {
          await guideStep.value?.saveLinks()
        } else if (from === 5) {
          await saveStorage()
        } else if (from === 6) {
          const kept = await savePlex()
          if (kept === false) return
        }
        step.value = nextStepAfter({ from, current: step.value })
      } catch (err) {
        setSaveStatus(`Save failed: ${err.message}`, 'err', 5000)
      } finally {
        saving.value = false
      }
    }

    const fetchPlexSections = async () => {
      const body = { plex_url: plexUrl.value }
      if (plexToken.value) body.plex_token = plexToken.value
      const [{ sections = [] }, plan] = await Promise.all([
        api('POST', '/api/plex-sections', body),
        api('POST', '/api/plex-libraries', body).then((r) => r.libraries || null).catch(() => null),
      ])
      return { sections, plan, url: body.plex_url }
    }

    const showPlexSections = ({ sections, plan }) => {
      plexSections.value = sections
      plexLibraryPlan.value = plan
      Object.assign(plexPicks, prefillPlexSections({ picks: plexPicks, plan }))
      plexSectionLoads.value++
      plexConnected.value = true
      plexProblem.value = null
    }

    const loadPlexSections = async ({ silent = false, hold = runNow } = {}) => {
      plexProbing.value = true
      try {
        const found = await hold(fetchPlexSections)
        if (found.url !== plexUrl.value) return
        showPlexSections(found)
        const { sections } = found
        if (!silent) setPlexSections(`Connected. Plex has ${sections.length} libraries.`, 'ok', 5000)
      } catch (err) {
        plexConnected.value = false
        if (!silent) setPlexSections(`Could not reach Plex: ${err.message}`, 'err', 5000)
      } finally {
        plexProbing.value = false
      }
    }

    const connectPlex = () => loadPlexSections({ hold: holdCheck })

    const usePlexLibraries = (selected) => {
      for (const { kind } of PLEX_SECTION_ROWS) if (selected[kind]) plexPicks[kind] = selected[kind]
      loadPlexSections({ silent: true })
    }

    const connectPlexAt = async ({ url, guessed = false }) => {
      const before = plexUrl.value
      plexUrl.value = url
      try {
        return { found: await fetchPlexSections() }
      } catch (err) {
        if (guessed) plexUrl.value = before
        return { problem: plexUnreachableProblem({ url, error: err.message }) }
      }
    }

    const connectFoundPlex = async (url) => {
      if (hasPlexToken()) return connectPlexAt({ url })
      plexUrl.value = url
      return { problem: plexNoTokenProblem(url) }
    }

    const applyDetectedPlexToken = (response, asked = plexToken.value) => {
      const state = detectedPlexTokenState(response)
      plexTokenSet.value = state.plexTokenSet
      plexToken.value = fieldAfterCheck({ asked, now: plexToken.value, answer: state.plexToken })
    }

    const detectPlexTokenQuietly = async () => {
      const asked = plexToken.value
      const r = await api('POST', '/api/plex-detect-token').catch(() => ({}))
      if (!r.ok) return
      applyDetectedPlexToken(r, asked)
    }

    const discoverPlexServers = () => api('POST', '/api/discover-plex')
      .then((r) => r.servers || [])
      .catch(() => [])

    const locatePlex = async () => {
      if (plexUrl.value && hasPlexToken()) return connectPlexAt({ url: plexUrl.value })
      const [, servers] = await Promise.all([detectPlexTokenQuietly(), discoverPlexServers()])
      if (servers.length > 1) return { candidates: servers }
      if (servers.length === 1) return connectFoundPlex(plexServerUrl(servers[0]))
      if (hasPlexToken()) return connectPlexAt({ url: LOCAL_PLEX_URL, guessed: true })
      return {}
    }

    const runPlexCheck = async ({ task, hold = runNow }) => {
      plexChecking.value = true
      try {
        const { problem = null, found = null, candidates = [] } = await hold(task)
        if (found) showPlexSections(found)
        plexCandidates.value = candidates
        plexProblem.value = problem
        plexAdvancedOpen.value = Boolean(problem)
      } finally {
        plexChecking.value = false
      }
    }

    const findPlex = ({ hold } = {}) => {
      plexCandidates.value = []
      return runPlexCheck({ task: locatePlex, hold })
    }

    const usePlexCandidate = (c) => {
      plexCandidates.value = []
      return runPlexCheck({ task: () => connectFoundPlex(plexServerUrl(c)), hold: holdCheck })
    }

    const detectPlexToken = async () => {
      plexDetectingToken.value = true
      const asked = plexToken.value
      try {
        const r = await holdCheck(async () => {
          if (plexPrefsPath.value) await api('POST', '/api/settings', { plex_prefs_path: plexPrefsPath.value })
          return api('POST', '/api/plex-detect-token')
        })
        if (r.ok) {
          applyDetectedPlexToken(r, asked)
          setPlexTokenStatus(`Token detected from ${r.source}.`, 'ok', 5000)
        } else {
          setPlexTokenStatus(`Auto-detect failed: ${r.reason}`, 'err', 8000)
        }
      } catch (err) {
        setPlexTokenStatus(`Auto-detect failed: ${err.message}`, 'err', 8000)
      } finally {
        plexDetectingToken.value = false
      }
    }

    const tvhDetecting = ref(false)
    const tvhCandidates = ref([])
    const [tvhDiscoverText, tvhDiscoverKind, setTvhDiscover] = makeStatus()
    const useTvhCandidate = (c, asked = tvhUrl.value) => {
      tvhCandidates.value = []
      if (tvhUrl.value !== asked) return setTvhDiscover(tvhDetectSummary(c), 'info', 0)
      tvhUrl.value = c.url
      setTvhDiscover(c.loopback ? tvhDetectSummary(c) : 'Found on your network', c.loopback ? 'info' : 'ok', 0)
    }
    const tvhAutoScanning = ref(false)
    const detectTvh = async ({ quiet = false } = {}) => {
      tvhDetecting.value = true
      tvhAutoScanning.value = quiet
      tvhCandidates.value = []
      setTvhDiscover('', 'busy', 0)
      const asked = tvhUrl.value
      try {
        const r = await (quiet ? runNow : holdCheck)(() => api('POST', '/api/tvh-detect'))
        if (r.candidates.length === 1) useTvhCandidate(r.candidates[0], asked)
        else if (r.candidates.length) {
          tvhCandidates.value = r.candidates
          setTvhDiscover(`${r.candidates.length} TVHeadend servers answered. Pick one.`, 'info', 0)
        } else setTvhDiscover('Freetvarr did not find TVHeadend. Enter its address.', 'info', 0)
      } catch (err) {
        if (quiet) setTvhDiscover('Freetvarr did not find TVHeadend. Enter its address.', 'info', 0)
        else setTvhDiscover(`The search failed: ${err.message}`, 'err', 0)
      } finally {
        tvhDetecting.value = false
        tvhAutoScanning.value = false
      }
    }
    watch(step, (curr) => {
      if (curr === 2 && !tvhUrl.value.trim() && !tvhDiscoverText.value) detectTvh({ quiet: true })
      if (curr === 2) checkBootstrap()
      if (curr === 5) checkStorage()
      if (curr === 6) findPlex()
    })
    watch([tvhUrl, tvhUsername, tvhPassword], () => {
      if (step.value === 2) clearSaveStatus()
    })

    const bootstrap = ref(null)
    const manualLogin = ref(false)
    const securing = ref(false)
    const securedAs = ref('')
    const secureAdminUsername = ref('admin')
    const secureAdminPassword = ref('')
    const secureShowPassword = ref(false)
    const secureAdminPasswordInput = ref(null)
    const securePrefixes = ref('')
    const secureSteps = ref([])
    const secureRevealed = ref(0)
    const secureShownSteps = computed(() =>
      pacedSteps({ steps: secureSteps.value, revealed: secureRevealed.value }))
    const secureError = ref('')
    const secureStepsVisible = computed(() => secureShownSteps.value.length > 0)
    const secureNext = ref('')
    const isBox = computed(() => Boolean(bootstrap.value?.freetvbox))
    const showSecure = computed(() => !isBox.value && Boolean(bootstrap.value?.fresh) && !manualLogin.value && !securedAs.value)
    const secureInputProblem = computed(() => bootstrapInputProblem({
      username: secureAdminUsername.value,
      password: secureAdminPassword.value,
      prefixes: securePrefixes.value,
    }))
    const secureReady = computed(() => !secureInputProblem.value)

    const readBootstrap = async (url) => {
      const status = await api('POST', '/api/tvh-bootstrap/status', { url }).catch(() => null)
      if (url !== tvhUrl.value.trim()) return
      bootstrap.value = status
      if (status?.fresh && !securePrefixes.value) {
        securePrefixes.value = withBrowserNetwork({
          prefixes: status.suggestedPrefixes,
          host: window.location.hostname,
        }).join(', ')
      }
    }
    const bootstrapChecks = createBootstrapCheck({ read: readBootstrap, delayMs: BOOTSTRAP_CHECK_DELAY_MS })
    const checkBootstrap = () => bootstrapChecks.schedule(step.value === 2 ? tvhUrl.value.trim() : '')
    const settleBootstrap = () => bootstrapChecks.settle({ url: tvhUrl.value.trim(), known: Boolean(bootstrap.value) })
    watch(tvhUrl, () => {
      bootstrap.value = null
      checkBootstrap()
    })
    watch(showSecure, async (visible) => {
      if (!visible) return
      await nextTick()
      secureAdminPasswordInput.value?.focus()
    })

    const backToSecureForm = async () => {
      secureSteps.value = []
      secureRevealed.value = 0
      secureError.value = ''
      secureNext.value = ''
      await nextTick()
      secureAdminPasswordInput.value?.focus()
    }

    const useManualLogin = () => {
      manualLogin.value = true
      secureSteps.value = []
      secureRevealed.value = 0
      secureError.value = ''
      secureNext.value = ''
    }

    const revealSecureSteps = async (isSettled) => {
      if (!prefersReducedMotion()) {
        const stepMs = revealStepMs(secureSteps.value.length, STEP_PACING)
        while (secureRevealed.value < secureSteps.value.length) {
          const shownAt = Date.now()
          while (!isStepResolved(secureSteps.value[secureRevealed.value])) {
            if (isSettled()) break
            await wait(BOOTSTRAP_REVEAL_POLL_MS)
          }
          const step = secureSteps.value[secureRevealed.value]
          if (!isStepResolved(step)) break
          await wait(Math.max(0, stepMs - (Date.now() - shownAt)))
          secureRevealed.value += 1
          if (step.status === 'failed') break
        }
      }
      secureRevealed.value = secureSteps.value.length
    }

    const secureTvh = async () => {
      securing.value = true
      secureError.value = ''
      secureNext.value = ''
      secureRevealed.value = 0
      secureSteps.value = (bootstrap.value?.steps || []).map((s) => ({ ...s, status: 'pending' }))
      let settled = false
      const reveal = revealSecureSteps(() => settled)
      const poll = setInterval(async () => {
        const progress = await api('GET', '/api/tvh-bootstrap/progress').catch(() => null)
        if (!settled && progress?.steps?.length) secureSteps.value = progress.steps
      }, BOOTSTRAP_POLL_MS)
      try {
        const result = await api('POST', '/api/tvh-bootstrap/apply', {
          url: tvhUrl.value.trim(),
          admin_username: secureAdminUsername.value.trim(),
          admin_password: secureAdminPassword.value,
          prefixes: securePrefixes.value,
        })
        settled = true
        secureSteps.value = result.steps
        await reveal
        securedAs.value = result.adminUsername
        secureAdminPassword.value = ''
        tvhUsername.value = result.username
        tvhPassword.value = ''
        tvhPasswordSet.value = true
        await testTvh()
      } catch (err) {
        settled = true
        if (err.data?.steps) secureSteps.value = err.data.steps
        await reveal
        secureError.value = err.message
        secureNext.value = err.data?.next || ''
        if (err.data?.code === 'not-fresh') manualLogin.value = true
      } finally {
        clearInterval(poll)
        securing.value = false
      }
    }

    const testTvh = async ({ hold = runNow } = {}) => {
      tvhTesting.value = true
      const asked = { url: tvhUrl.value, username: tvhUsername.value, password: tvhPassword.value }
      try {
        const r = await hold(() => api('POST', '/api/tvh-test', {
          tvh_url: asked.url.trim(),
          tvh_username: asked.username.trim(),
          ...(asked.password ? { tvh_password: asked.password } : {}),
        }))
        const isUnchanged = tvhUrl.value === asked.url && tvhUsername.value === asked.username && tvhPassword.value === asked.password
        if (asked.password) tvhPasswordSet.value = true
        tvhPassword.value = fieldAfterCheck({ asked: asked.password, now: tvhPassword.value, answer: '' })
        if (r.cleared?.includes('tvh_password')) tvhPasswordSet.value = false
        setTvhText(isUnchanged ? tvhTestSummary(r) : '', 'ok', 8000)
        tvhConnected.value = true
        tvhFailed.value = false
        return isUnchanged
      } catch (err) {
        setTvhText(err.message, 'err', 0)
        tvhFailed.value = true
        return false
      } finally {
        tvhTesting.value = false
      }
    }

    return {
      step, touring, startFromTour, totalSteps, current, isReady, fills, caption, rail, stepTitle, subtitle, subtitleBalanced, isBox, FREETVBOX_LOGIN_HINT, saving, primary, secondary, barNote,
      summaryRows, destinationRows, importNote, complete, markState, doneMark, heading, jumpTo, jumpToKey, channelStep, guideStep,
      hasExistingConfig, channelState, guideState, plexIsSetUp, syncFrequencyText,
      timeZone, tzSource, zones, zoneClock, zoneSourceText,
      tvhUrl, tvhUsername, tvhPassword, tvhPasswordSet, tvhTesting, holdCheck,
      recordingsRoot, tvhRecordingsPath, recordingsCheck, tvhPathCheck,
      plexUrl, plexToken, plexTokenSet, plexPicks, plexSections, plexSectionRows, PLEX_SECTION_ROWS, plexProbing,
      plexCandidates, plexDetectingToken, plexPrefsPath, plexSectionLoads, usePlexLibraries,
      plexChecking, plexConnected, plexProblem, plexAdvancedOpen, plexEditedByHand, plexDocsUrl, findPlex, connectPlex,
      storageChecking, storageChecked, storageProblems, storageNotes, storageRows, storageAdvancedOpen, storageSummary, checkStorage, clearStaleLibraryStatus,
      manualLogin, canSecureAgain,
      plexTokenStatus, plexTokenStatusKind,
      mediaRoot, mediaRootCheck,
      back, next, skipToSettings, confirming, confirmBusy, closeConfirm, runConfirmed, loadPlexSections, testTvh,
      showSecure, secureStepsVisible, backToSecureForm, securing, securedAs, secureAdminUsername, secureAdminPassword, secureShowPassword, secureAdminPasswordInput,
      securePrefixes, secureShownSteps, secureError, secureNext, secureInputProblem, secureReady,
      secureTvh, useManualLogin,
      detectTvh, tvhDetecting, tvhAutoScanning, tvhCandidates, useTvhCandidate, tvhDiscoverText, tvhDiscoverKind,
      usePlexCandidate, detectPlexToken,
      plexSectionsText, plexSectionsKind,
      tvhText, tvhKind,
      saveStatusText, saveStatusKind,
      PLAN, STEP_COUNT: SETUP_STEPS.length, FOLDER_CHECK_STEPS, PLEX_LOOK_STEPS,
    }
  },
}

const bootstrapInputProblem = ({ username, password, prefixes }) => {
  if (!username.trim()) return 'Choose an admin username.'
  if (password.length < BOOTSTRAP_MIN_PASSWORD) return `Choose an admin password of at least ${BOOTSTRAP_MIN_PASSWORD} characters.`
  if (!prefixes.trim()) return 'Enter at least one allowed network.'
  return ''
}

const FIRST_STEP = 2
const PLEX_STEP = FIRST_STEP + SETUP_STEPS.findIndex((setupStep) => setupStep.key === 'plex')
const RAIL_LAYOUT_QUERY = '(min-width: 768px) and (min-height: 501px)'
const PROGRESS_FILL_MS = 280
const MORPH_HOLD_MS = 700

const PLAN = [
  { title: 'Connect to TVHeadend', meta: 'TV recording server that controls the tuner' },
  { title: 'Find channels and the guide', meta: 'A scan takes a few minutes' },
  { title: 'Choose where recordings save', meta: 'Plex is optional' },
]

const FOLDER_CHECK_STEPS = [{ id: 'folders', label: 'Check the folders', status: 'running' }]
const PLEX_LOOK_STEPS = [{ id: 'plex', label: 'Look for Plex', status: 'running' }]

const BOOTSTRAP_CHECK_DELAY_MS = 500
const BOOTSTRAP_POLL_MS = 400

const BOOTSTRAP_MIN_PASSWORD = 8
