import dns from 'dns'
import fs from 'fs/promises'
import net from 'net'
import path from 'path'
import { fileURLToPath } from 'url'
import express from 'express'
import helmet from 'helmet'
import compression from 'compression'
import cookieParser from 'cookie-parser'
import { doubleCsrf } from 'csrf-csrf'

import { db, getSetting, setSetting } from './db.js'
import { EPG_LIMIT, ROW_ACTION_LIMIT, SETUP_CHECK_LIMIT, createRateLimiter } from './rate-limits.js'
import { retentionDaysOf, saveMoviesRoot, settingsSaveRefusalOf, tvhTestRequestOf } from './settings-requests.js'
import { isWelcomeDismissed, setWelcomeDismissed } from './welcome.js'
import { resolveCsrfSecret } from './csrf-secret.js'
import { createSignInStore } from './sign-in-store.js'
import { createSignInGate, mountSignInRoutes, parseTrustedProxies, skipCsrfForApiKey, trustProxyOf } from './sign-in-routes.js'
import { applyStoredTimeZone, currentTimeZone, resolveTimeZone, timeZoneFromEnv } from './time-zone.js'
import { matchShowFolder, listShowFolders } from './folder-matcher.js'
import { ensureShowFolder } from './show-folders.js'
import { anchorSeriesRulesQuietly } from './autorec-anchor.js'
import { regroupTitleVariantsQuietly } from './title-variant-grouping.js'
import { mountSeriesVariantRoutes } from './series-variant-routes.js'
import { listHomeWarnings, watchSeriesTitleVariants } from './auto-title-variants.js'
import { listTitleNotices } from './title-variant-decisions.js'
import { USER_ORIGIN } from './show-origin.js'
import { FOLDER_UNWRITABLE, PLACEHOLDER_KEPT, keepOneOffFolder } from './one-off-placeholder.js'
import { keepShowFolder, keptFolderPatchOf, planFolderFix, renameShowFolder } from './show-folder-rename.js'
import { chooseShowIdentity, declineShowIdentity, showIdentityStatus } from './show-identity-choice.js'
import { runReclassification, runReclassificationOnce } from './library-reclassify.js'
import {
  startSync,
  onSyncFinished,
  getActiveSyncId,
  getMediaRoot,
  getOneOffRoot,
  getMoviesRoot,
  getRecordingsRoot,
  getTvhRecordingsPath,
  rebaseFilePaths,
  airingOf,
  usePlaybackCheck,
  noteSyncRanAgain,
  hasSyncStartedSinceBoot,
} from './sync.js'
import { LIBRARY_STATES, refreshLibraryStates, sweepLibraryStates } from './library-files.js'
import { libraryRootsSaveError, loadLibraryRoots, rootsAfterSaveOf } from './library-roots.js'
import { createRecordingTitleKinds, withStoredTitleKinds } from './recording-title-kind.js'
import { loadTitleKinds } from './title-kinds.js'
import { shrinkStoredArtwork } from './artwork.js'
import { startScheduler, getSchedulerExpression, getSchedulerNextRun, scheduledSyncsOn, stopScheduler } from './scheduler.js'
import { createAutoImport, watchForFinishedRecordings } from './auto-import.js'
import {
  detectPlexTokenFromPreferences,
  listPlexSections,
  planPlexLibraries,
  createPlexLibraries,
  notifyPlexSectionRefresh,
  discoverLocalPlexServers,
  getPlexPrefsPath,
  storedPlexToken,
} from './plex.js'
import {
  testConnection as testTvheadendConnection,
  detectServers as detectTvheadendServers,
  listFinished,
  resolveConnection,
  listChannels,
  getRecordingStorage,
  getServerVersion as getTvheadendVersion,
  getTunerStatus,
  listSubscriptions,
  tvhRead,
  tvhWrite,
  verifyLogin as verifyTvheadendLogin,
  TvheadendError,
  listChannelTriplets,
} from './tvheadend.js'
import { freetvboxViewOf, isFreetvbox, readFreetvbox } from './freetvbox.js'
import { isBoxStreamable, openBoxRecordingSource } from './box-recording-source.js'
import { freetvboxSetupStatus, guardedWrite, mountSetupWriteGuard, setupConnectionOf, unlessFreetvbox } from './freetvbox-setup.js'
import {
  applyBootstrap,
  detectFreshInstance,
  planBootstrap,
  suggestLanPrefixes,
  undoBootstrap,
  validateBootstrapInput,
} from './tvheadend-bootstrap.js'
import {
  applyChannelSetup,
  inspectSetup,
  listTransmitters,
  planChannelSetup,
  readTunerAddress,
  saveTunerAddress,
  suggestChannelSetup,
  tunerAddressConfig,
} from './tvheadend-setup.js'
import {
  applyGuideRepoint,
  applyGuideSetup,
  rollbackGuideRepoint,
  applyGuideUnmerge,
  fetchFeedChannels,
  planGuideUnmerge,
  inspectGuide,
  linkChannelsByHand,
  readGuideLinks,
  planGuideRepoint,
  planGuideSetup,
  readTimeshifts,
  readGuideChannelTriplets,
  suggestGuide,
  waitForNewListings,
} from './tvheadend-guide.js'
import {
  GUIDE_FEED_PATH,
  GUIDE_SOURCE_KEY,
  createRequestWatch,
  guideFeedUrl,
  noteServedFeed,
  serverPort,
  isGuideFeedUrl,
  localAddressToward,
  serveGuideFeed,
} from './guide-feed.js'
import { GUIDE_MERGED_FEED_KEY, createGuideMerge } from './guide-merge.js'
import { createGuideSources } from './guide-sources/index.js'
import { suggestionsOf } from './guide-sources/suggested-feeds.js'
import { broadcastGuideHealthOf } from './broadcast-guide-health.js'
import { createFreeviewAuSource } from './guide-sources/freeview-au.js'
import { createWindowStore } from './guide-sources/window-store.js'
import { createFreeviewNzSource } from './guide-sources/freeview-nz.js'
import { createTitleAliases } from './title-aliases.js'
import { createSourceHealthStore } from './guide-source-health.js'
import { readListingChoice, unmergeTargetOf } from './guide-listings.js'
import { trustworthyOriginHeaders } from './trustworthy-origin-headers.js'
import { castableMediaHeaders } from './cast-media.js'
import { createProgrammeTrailers, isVideoId, knownTrailerVideo, libraryTrailerProgrammesOf } from './programme-trailers.js'
import { helmetOptions } from './security-headers.js'
import { createGuideSourceService, createMergedFeedSwitch, mountGuideSourceRoutes } from './guide-source-routes.js'
import { checkRecordingsFolder, checkMediaRoot, compareRecordingPaths, rootSettingsProblem } from './path-check.js'
import { applyDefaultFavourites } from './default-favourites.js'
import { countryForTimeZone } from './zone-countries.js'
import {
  getGuideDay,
  searchGuide,
  getRecordingState,
  getChannelThumbnail,
  saveRecordingPicture,
  findProgrammeThumbnail,
  findShowThumbnail,
  findPersonThumbnail,
  findShowPoster,
  prepareThumbnailCache,
  recordProgram,
  cancelProgram,
  recordSeries,
  cancelSeriesRules,
  pauseSeries,
  setChannelPrefs,
  getChannelPrefs,
  getOnNowForPinned,
  getOnNowAll,
  getChannelAiring,
  getProgrammeSheet,
  clearGuideCache,
  guideDayWindow,
  localMidnightMs,
  keepGuideWarm,
  watchPendingSkips,
  watchGuidePictures,
  pruneGuidePictures,
  getGuideSnapshot,
  episodePictureOrder,
  publishStillsChange,
  pruneFrameGrabs,
  isShowArtWarm,
  dueMissTitles,
  refreshLibraryTitleKinds,
  rewriteTitleKind,
  onGuideLoaded,
  isProgrammeArtWarm,
  artLookupBacklog,
  frameGrabsBusy,
  thumbnailWarmShare,
  seedFreeviewWindow,
  holdFreeviewPicturesUntil,
} from './epg.js'
import {
  adScansRunning,
  parseEdl,
  skipMarkerPath,
  comskipIniOverrideExists,
  resetInterruptedScans,
  recoverInterruptedCuts,
  backupKeptUntil,
  originalRetentionDays,
} from './commercials.js'
import { resetInterruptedRemuxes } from './remux.js'
import { snapshotProgress } from './progress.js'
import { getRecordingNow, onRecordingFinished, recordingImageSource } from './recording-now.js'
import { CHANNEL_LOGO_WIDTHS, HERO_IMAGE_WIDTHS, heroWidthFrom, thumbnailWidthFrom } from './image-thumbnails.js'
import {
  LIVE_ROOT,
  LiveTvError,
  liveBufferMinutesFrom,
  createLiveSessions,
  preflightChannel,
  startLiveChannel,
  describeStallFor,
  openUpstreamFor,
  liveContentType,
  servedCaptionSegment,
} from './live-tv.js'
import { detectCaptionDecoder, detectLiveEncoder, describeLiveEncoder, DEFAULT_VAAPI_DEVICE } from './live-encoder.js'
import {
  createPlaybackSessions,
  playbackCandidates,
  resolvePlaybackFile,
  playbackSourceFor,
  probeRecording,
  durationFrom,
  planForFile,
  resumeStartFor,
  startOffsetFor,
  positionFrom,
  playedDurationOf,
  view as playbackView,
} from './playback.js'
import { BUILD_HEADER, readBuildId } from './build-id.js'
import { webAssets } from './web-assets.js'
import { getDoctorReport, scheduleDoctorChecks } from './doctor.js'
import { reconcileInterruptedSyncs } from './startup-reconcile.js'
import { scheduleRestartSync } from './restart-sync.js'
import { getHealthSummary, healthSummaryRoute, pageHealthOf } from './health-summary.js'
import {
  isTvheadendUnconfigured,
  unconfiguredGuideDay,
  unconfiguredOnNow,
  unconfiguredRecordingNow,
  unconfiguredRecordingState,
} from './tvheadend-unconfigured.js'
import { detectDockerVm } from './docker-host.js'
import { getSeries } from './series.js'
import { getLibraryEpisodes, getLibraryShows, watchedAtAfterPosition } from './library.js'
import { isPlexItemId } from './plex-library.js'
import { plexItemPlaybackRow, saveItemPosition } from './plex-library-store.js'
import { artworkChoices } from './artwork-choices.js'
import { createHeroPictureProof } from './hero-picture-proof.js'
import { HERO_SNAPSHOT_SETTING, createHomeHero, createSnapshotSaver, isHomeHeroWrite, readFeedWith, readPoolsWith } from './home-hero-service.js'
import { cachedForYouIds, forgetForYouCache, getForYou, isForYouEnabled, labelGuideTitles, onForYouResult, titlesForKeys, warmForYou as rebuildForYou, getCurrentTaste } from './for-you-service.js'
import { NEW_RECORDINGS_LIMIT } from './web/home-feed.js'
import { HERO_SLIDES_PER_KIND } from './web/home-hero.js'
import { mountLibraryRoutes } from './library-routes.js'
import { loadPlexWatchConfig, loadPlexWatchStatus, loadPlexWatchToggles, plexWatchSync, savePlexWatchToggles } from './plex-watch.js'
import { mountPlexWatchRoutes } from './plex-watch-routes.js'
import { artPoolImageRoutes, createArtPool, mountArtPoolRoutes, recordingArtImages, showPoolImages } from './art-pool.js'
import { createImageResolver, createImageWarmCheck, imageRouteOf, serveImageRoute } from './image-routes.js'
import { episodePictureOrderFrom, kindHintFrom, stillsAllowed } from './art-resolver.js'
import { artFeed } from './art-feed.js'
import { mountArtworkChoiceRoutes } from './artwork-choice-routes.js'
import { mountLibraryDeleteRoutes } from './library-delete-routes.js'
import { mountPlexLibraryRoutes } from './plex-library-routes.js'
import { mountArrRoutes } from './arr-routes.js'
import { mountAdOriginalRoutes } from './ad-original-routes.js'
import { mountRecordingTvhRoutes } from './recording-tvh-routes.js'
import { showFieldErrorOf } from './show-fields.js'
import { clearableRows, mountRecordingLogRoutes, whereInLog } from './recording-log-routes.js'
import { recordOptionsFrom } from './recording-padding.js'
import { recordRequestError, seriesRequestError } from './record-requests.js'
import { POSTER_SHAPE, showImageShapeFrom } from './show-poster.js'
import { artworkKindOf, MISSES_RETRIED_AFTER_MS } from './artwork-match.js'
import { listWatchlist, mountWatchlist } from './watchlist.js'
import { mountSearchRoutes } from './search-aliases.js'
import { applyInProgressPositions, rememberInProgressPosition } from './in-progress-positions.js'
import { recordingTitlesOf } from './recording-now-library.js'
import { mountProgrammeKindRoutes } from './programme-kind.js'
import { mountRecordingDefaults, getAddToLibraryDefault } from './recording-defaults.js'
import { mountTmdbKey } from './tmdb-key.js'
import { mountLabellerKey } from './labeller-key.js'
import { classificationKeyOf, createClassificationStore, isRatingsLikely, shiftHoursByChannelOf } from './classification-labels.js'
import { createGuideHints, createProgrammeRatings, forYouProgrammesOf, lookupCacheControlOf, RATINGS_SETTING, requestedYearOf, REVIEWS_SETTING, upcomingFilmsOf, upcomingProgrammesOf } from './programme-ratings.js'
import { createProgrammeCredits, CREDITS_SETTING, PERSON_IMAGE_WIDTHS } from './programme-credits.js'
import { createLiveStreams, mountLiveStreams, streamCapacity } from './live-streams.js'
import { createProcessCpuMeter, liveMeasureBusyReason, processorQuiet, startLiveMeasureSchedule } from './live-measure-schedule.js'
import { mountTunerStatus, tunerUseOf } from './tuner-status.js'
import { mountInProgressPlayback, inProgressFolders } from './in-progress-playback.js'
import { listSyncs, syncPageParams, syncRowOf } from './sync-history.js'
import { TV_LOGIN_KEYS, createTvLoginRoute, deleteTvLoginRoute } from './tv-login.js'
import { OPEN_ENTRY_BACKUP_KEY, resetFreetvarrData } from './reset.js'
import { claimRun } from './setup-runs.js'
import { transmitterLabel } from './web/transmitter-label.js'
import { limitFrom, mountForYou, publicResultOf } from './for-you-routes.js'
import { FOCUS_SETTING, faceFocusEnabledFrom } from './image-focus.js'
import { imageFocus } from './image-focus-service.js'
import { canonicalFocusKeysOf } from './web/image-focus.js'
import { createKnownTitles, createLookupGate, libraryLookupTitles, useLookupGate } from './lookup-gate.js'
import { pruneLookupCaches, startCachePruning } from './cache-prune.js'
import { LOOP_STATS_PATH, loopMonitor, measureJob, trackRequests } from './event-loop-lag.js'
import { activity } from './activity.js'
import { createArtWarmer, createLoopPressure, startWarmSchedule } from './art-warmer.js'
import { createWarmUrls, forYouUrlsOf } from './art-warm-plan.js'
import { POLL_HEADER, VIEW_HEADER, VISIT_PATTERN_SETTING, createVisitPattern } from './visit-pattern.js'
import { createJobRunStore } from './activity-store.js'
import { ACTIVITY_STREAM_PATH, cachedFor, mountActivityRoutes, recordingRowsOf } from './activity-routes.js'
import {
  liveSessionHooks,
  mountUserEvents,
  observeUserEvents,
  playbackSessionHooks,
  startUserEvents,
  stopUserEvents,
} from './user-events-log.js'
import { loadExternalIds } from './external-ids-store.js'
import { savePlexConnection, saveTvheadendConnection } from './connection-secrets.js'
import { ownValueOf } from './query-lookup.js'
import { restrictDatabaseFiles } from './database-file-modes.js'
import { RESET_REFUSED_MESSAGE, isResetConfirmed } from './web/confirm-copy.js'
import { createAllowedHosts, createHostGate, createSeenHosts, hostCheckReport, machineNamesOf, mountAllowedHosts } from './host-gate.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const WEB_ROOT = path.join(__dirname, 'web')
const { version: APP_VERSION } = JSON.parse(await fs.readFile(path.join(__dirname, '..', 'package.json'), 'utf8'))
const BUILD_ID = await readBuildId({ webRoot: WEB_ROOT, version: APP_VERSION })
const STARTUP_TIME_ZONE = await applyStoredTimeZone({ getSetting })
console.log(`[server] time zone ${STARTUP_TIME_ZONE.zone} (${STARTUP_TIME_ZONE.source})`)

const PORT = serverPort()
const DB_FILE = process.env.DB_PATH || path.join(__dirname, '..', 'config', 'state.db')
const CONFIG_DIR = path.dirname(DB_FILE)
const loadCsrfSecret = async () => {
  try {
    const { secret, source, file } = await resolveCsrfSecret({ envSecret: process.env.CSRF_SECRET, configDir: CONFIG_DIR })
    if (source === 'generated') console.log(`[server] generated a CSRF secret in ${file}`)
    if (source === 'env' && secret.length < 32) {
      console.warn(`[server] CSRF_SECRET is only ${secret.length} chars — use at least 32 bytes.`)
    }
    return secret
  } catch (err) {
    console.error(
      `[server] cannot save the CSRF secret in ${CONFIG_DIR} (${err.code || err.message}). `
        + 'Check that the host folder behind CONFIG_PATH is owned by PUID:PGID, or set CSRF_SECRET.',
    )
    process.exit(1)
  }
}
const CSRF_SECRET = await loadCsrfSecret()
const loadSignInStore = async () => {
  try {
    const store = await createSignInStore({ configDir: CONFIG_DIR, envSwitch: process.env.FREETVARR_LOGIN })
    if (store.turnedOffByEnv && store.hasPassword()) console.warn('[sign-in] FREETVARR_LOGIN=off: sign-in is off until you remove it')
    return store
  } catch (err) {
    console.error(`[sign-in] ${err.message}. Delete that file to turn sign-in off, then start Freetvarr again.`)
    process.exit(1)
  }
}
const signInStore = await loadSignInStore()
const TRUSTED_PROXIES = parseTrustedProxies(process.env.FREETVARR_TRUSTED_PROXIES)
await restrictDatabaseFiles({ dbPath: DB_FILE })
  .catch((err) => console.warn(`[server] cannot restrict the database file modes (${err.code || err.message})`))
const AD_REMOVAL_MODES = ['off', 'detect', 'cut']
const LIVE_TV_BUFFER_MINUTES = liveBufferMinutesFrom(process.env.LIVE_TV_BUFFER_MINUTES)
const liveEncoderReady = Promise.all([
  detectLiveEncoder({
    mode: (process.env.LIVE_TV_TRANSCODE || 'auto').trim().toLowerCase(),
    device: process.env.LIVE_TV_VAAPI_DEVICE || DEFAULT_VAAPI_DEVICE,
  }),
  detectCaptionDecoder(),
]).then(([encoder, captions]) => {
  console.log(`[live] video ${describeLiveEncoder(encoder)}`)
  console.log(`[live] captions ${captions ? 'on (ffmpeg has the teletext decoder)' : 'off (ffmpeg has no libzvbi teletext decoder)'}`)
  return { ...encoder, captions }
})
const LIVE_REAPER_MS = 5_000
const GUIDE_IMPORT_SETTLE_MS = 2 * 60_000
const IMAGE_MAX_AGE_S = 24 * 60 * 60
const CONNECT_ATTEMPT_TIMEOUT_MS = 2500
const MAX_SHOW_TITLE_LENGTH = 200
const HERO_FOR_YOU_WAIT_MS = 5000
const MAX_FOCUS_KEYS = 40
const MAX_PERSON_IMAGE_SOURCE_LENGTH = 300
const WARM_PAUSE_JOB_KINDS = ['sync', 'import', 'ads', 'guide-pictures']

dns.setDefaultResultOrder('ipv4first')
net.setDefaultAutoSelectFamilyAttemptTimeout(CONNECT_ATTEMPT_TIMEOUT_MS)

const MACHINE_NAMES = machineNamesOf()
const allowedHosts = createAllowedHosts({ readSetting: getSetting, writeSetting: setSetting, envText: process.env.FREETVARR_ALLOWED_HOSTS })
const seenHosts = createSeenHosts({ readSetting: getSetting, writeSetting: setSetting })
const loadHostCheck = () => Promise.all([allowedHosts.load(), seenHosts.load()])
  .catch((err) => console.warn(`[host-check] could not read the allowed hostnames: ${err.message}`))
await loadHostCheck()
const hostGate = createHostGate({ allowedHosts, seenHosts, machineNames: MACHINE_NAMES })

const app = express()
app.disable('x-powered-by')
app.set('case sensitive routing', true)
app.set('trust proxy', trustProxyOf(TRUSTED_PROXIES))

app.use(helmet(helmetOptions))

app.use(trustworthyOriginHeaders())

app.use((req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  next()
})

app.use(hostGate)

app.use('/api', (req, res, next) => {
  res.setHeader(BUILD_HEADER, BUILD_ID)
  next()
})

app.use('/api', trackRequests({ skip: (req) => req.path === LOOP_STATS_PATH || req.path === ACTIVITY_STREAM_PATH }))

const visitPattern = createVisitPattern({
  load: () => getSetting(VISIT_PATTERN_SETTING),
  save: (text) => setSetting(VISIT_PATTERN_SETTING, text),
})

app.use('/api', (req, res, next) => {
  visitPattern.noteRequest({
    method: req.method,
    path: req.originalUrl.split('?')[0],
    hidden: req.get(VIEW_HEADER) === 'hidden',
    poll: req.get(POLL_HEADER) === '1',
  })
  next()
})

app.use(imageFocus.tap)

app.use('/api', (req, res, next) => {
  if (isHomeHeroWrite({ method: req.method, path: req.originalUrl.split('?')[0] })) {
    res.on('finish', () => { if (res.statusCode < 400) homeHero.invalidate() })
  }
  next()
})

app.use(compression())
app.use(express.json())
app.use(express.urlencoded({ extended: false }))
app.use(cookieParser(CSRF_SECRET))
app.use(createSignInGate({ store: signInStore, trustedProxies: TRUSTED_PROXIES }))
app.use(observeUserEvents)

const { doubleCsrfProtection: doubleCsrfCheck, generateToken } = doubleCsrf({
  getSecret: () => CSRF_SECRET,
  // One CSRF identity for every client, with or without sign-in. req.ip flaps under Docker bridge
  // networking (different gateway between GET that mints and POST that validates),
  // which breaks CSRF in browsers while loopback curl still works.
  getSessionIdentifier: () => 'freetvarr',
  // `__Host-` prefix requires Secure (HTTPS). LAN deploy is HTTP-only for now.
  // Switch to `__Host-freetvarr.x-csrf` + secure:true when fronted by TLS.
  cookieName: 'freetvarr.x-csrf',
  cookieOptions: {
    httpOnly: true,
    sameSite: 'strict',
    secure: false,
    path: '/',
  },
  size: 32,
})
const doubleCsrfProtection = skipCsrfForApiKey(doubleCsrfCheck)

const syncLimiter = createRateLimiter({ limit: 5 })

const rowActionLimiter = createRateLimiter({ limit: ROW_ACTION_LIMIT })

const setupCheckLimiter = createRateLimiter({ limit: SETUP_CHECK_LIMIT })

app.get('/healthz', (req, res) => res.json({ ok: true }))

app.get(`/api${LOOP_STATS_PATH}`, (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json(loopMonitor.stats())
})

const readTvheadendVersion = async () => {
  try {
    return (await getTvheadendVersion()) || null
  } catch {
    return null
  }
}

app.get('/api/version', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  const about = {
    version: APP_VERSION,
    build: BUILD_ID,
    node: process.version,
    uptimeSeconds: Math.floor(process.uptime()),
  }
  if (req.query.tvheadend !== '1') return res.json(about)
  res.json({ ...about, tvheadend: await readTvheadendVersion() })
})

app.get('/api/csrf-token', (req, res) => {
  // overwrite=true forces a fresh token. Without it, csrf-csrf tries to reuse
  // any existing cookie value and throws 403 if validation fails (e.g. server
  // restarted with a new CSRF_SECRET, stale browser cookie).
  const token = generateToken(req, res, true)
  res.json({ token })
})

app.post('/api/sync', syncLimiter, doubleCsrfProtection, async (req, res) => {
  try {
    const showIdRaw = req.body?.show_id
    const showId = showIdRaw == null || showIdRaw === '' ? null : Number(showIdRaw)
    if (showId != null && !Number.isInteger(showId)) {
      return res.status(400).json({ error: 'show_id must be an integer' })
    }
    const result = await startSync({
      trigger: showId == null ? 'manual' : 'manual-single',
      showId,
    })
    res.status(result.alreadyRunning ? 200 : 202).json(result)
  } catch (err) {
    res.status(err.code === 'no-url' ? 400 : 500).json({ error: err.message })
  }
})

app.get('/api/sync-status', (req, res) => {
  res.json({
    activeSyncId: getActiveSyncId(),
    cron: getSchedulerExpression(),
    nextRunAt: getSchedulerNextRun(),
  })
})

app.get('/api/syncs', async (req, res) => {
  const { syncs, total, emptyCount } = await listSyncs({ db, ...syncPageParams(req.query) })
  res.json({
    syncs: syncs.map(syncRowOf),
    total,
    emptyCount,
  })
})

app.delete('/api/syncs', doubleCsrfProtection, async (req, res) => {
  const activeId = getActiveSyncId()
  const q = db('syncs')
  if (activeId) q.whereNot({ id: activeId })
  const n = await q.delete()
  res.json({ ok: true, deleted: n })
})

app.delete('/api/syncs/:id', doubleCsrfProtection, async (req, res) => {
  const id = Number(req.params.id)
  if (id === getActiveSyncId()) {
    return res.status(409).json({ error: 'cannot delete an active sync' })
  }
  const n = await db('syncs').where({ id }).delete()
  if (n === 0) return res.status(404).json({ error: 'not found' })
  res.json({ ok: true })
})

mountRecordingTvhRoutes({ app, csrf: doubleCsrfProtection, limiter: rowActionLimiter })

mountAdOriginalRoutes({ app, csrf: doubleCsrfProtection, limiter: rowActionLimiter, isFilePresent: (filePath) => isLibraryFilePresent(filePath) })

mountRecordingLogRoutes({ app, csrf: doubleCsrfProtection })

const titleSortExpression = (column) =>
  `(CASE WHEN lower(${column}) LIKE 'the %' THEN substr(${column}, 5) ELSE ${column} END) COLLATE NOCASE`

app.get('/api/recordings', async (req, res) => {
  const SORT_COLUMNS = {
    aired_at: 'recordings.aired_at',
    imported_at: 'recordings.imported_at',
    size: 'recordings.size',
    status: 'recordings.status',
    title: titleSortExpression('recordings.title'),
    show_pattern: titleSortExpression('shows.show_pattern'),
  }
  const STATUS_VALUES = ['done', 'partial', 'failed', 'skipped', 'importing', 'not_imported', 'pending', ...LIBRARY_STATES]
  const SINCE_INTERVALS = {
    '1h':  '-1 hours',
    '24h': '-24 hours',
    '7d':  '-7 days',
    '30d': '-30 days',
    '90d': '-90 days',
  }
  const DELETED_FILTERS = {
    on_tvh: 'recordings.deleted_from_tvh_at IS NULL',
    deleted:  'recordings.deleted_from_tvh_at IS NOT NULL',
  }

  const page = Math.max(1, parseInt(req.query.page, 10) || 1)
  const pageSize = Math.min(200, Math.max(10, parseInt(req.query.pageSize, 10) || 50))
  const sortColumn = ownValueOf(SORT_COLUMNS, req.query.sort) || SORT_COLUMNS.aired_at
  const sortDir = req.query.dir === 'asc' ? 'asc' : 'desc'
  const statusFilter = STATUS_VALUES.includes(req.query.status) ? req.query.status : null
  const showIdRaw = req.query.show_id ? Number(req.query.show_id) : null
  const showIdFilter = Number.isInteger(showIdRaw) ? showIdRaw : null
  const sinceInterval = ownValueOf(SINCE_INTERVALS, req.query.since)
  const deletedClause = ownValueOf(DELETED_FILTERS, req.query.deleted)

  const applyFilters = (q) => {
    whereInLog(q)
    if (LIBRARY_STATES.includes(statusFilter)) q.where('recordings.library_state', statusFilter)
    else if (statusFilter) q.where('recordings.status', statusFilter).whereNull('recordings.library_state')
    if (showIdFilter != null) q.where('recordings.show_id', showIdFilter)
    if (sinceInterval) {
      q.where('recordings.imported_at', '>=', db.raw("datetime('now', ?)", [sinceInterval]))
    }
    if (deletedClause) q.whereRaw(deletedClause)
    return q
  }

  const totalQuery = applyFilters(
    db('recordings').leftJoin('shows', 'recordings.show_id', 'shows.id'),
  ).count({ count: 'recordings.recording_id' }).first()

  const rowsQuery = applyFilters(
    db('recordings').leftJoin('shows', 'recordings.show_id', 'shows.id'),
  )
    .select(
      'recordings.*',
      'shows.show_pattern as show_pattern',
      'shows.dest_folder as show_dest_folder',
      'shows.ad_removal as show_ad_removal',
    )
  rowsQuery
    .orderByRaw(`${sortColumn} ${sortDir} NULLS LAST`)
    .orderBy('recordings.season', 'desc')
    .orderBy('recordings.episode', 'desc')
    .limit(pageSize)
    .offset((page - 1) * pageSize)

  const clearableQuery = clearableRows()
    .count({ count: 'recording_id' })
    .first()

  const [totalRow, storedRows, clearableRow, retentionDays] = await Promise.all([
    totalQuery, rowsQuery, clearableQuery, originalRetentionDays(),
  ])
  const rows = await refreshLibraryStates(storedRows)
  const progress = snapshotProgress(rows.map((r) => r.recording_id))
  const isPlayable = await playableResolver()
  const playable = await Promise.all(rows.map(isPlayable))
  const titleKindOf = await createRecordingTitleKinds()
  res.json({
    recordings: rows.map((r, i) => ({
      ...r,
      kind: titleKindOf(r),
      progress: progress[r.recording_id] ?? null,
      ad_backup_kept_until: r.ad_backup_saved_at ? backupKeptUntil({ savedAt: r.ad_backup_saved_at, retentionDays }) : null,
      playable: playable[i],
      library_file_present: !r.library_state,
    })),
    total: Number(totalRow?.count) || 0,
    clearable: Number(clearableRow?.count) || 0,
    page,
    pageSize,
  })
})

const epgLimiter = createRateLimiter({ limit: EPG_LIMIT })

const epgError = (res, err, context) => {
  const stage = err instanceof TvheadendError ? err.stage : 'unknown'
  const code = err instanceof TvheadendError ? err.code : undefined
  console.error(`[epg] ${context} failed (stage ${stage}): ${err.message}`)
  res.status(502).json({ ok: false, error: err.message, stage, code })
}

const sendTvheadendRead = async ({ res, context, load, whenUnconfigured }) => {
  try {
    res.json(await load())
  } catch (err) {
    if (!isTvheadendUnconfigured(err)) return epgError(res, err, context)
    res.json(await whenUnconfigured({ nowMs: Date.now() }))
  }
}

app.get('/api/epg/guide', async (req, res) => {
  const day = Number(req.query.day ?? 0)
  if (!Number.isInteger(day) || day < 0 || day > 6) {
    return res.status(400).json({ error: 'day must be an integer 0–6' })
  }
  await sendTvheadendRead({
    res,
    context: 'guide',
    load: async () => ({ ...await getGuideDay({ day }), loadingListings: listingsImport?.channelIds || [] }),
    whenUnconfigured: async ({ nowMs }) => unconfiguredGuideDay({
      day,
      window: guideDayWindow({ startMs: localMidnightMs(), day }),
      prefs: await getChannelPrefs(),
      nowMs,
    }),
  })
})

app.get('/api/epg/search', async (req, res) => {
  try {
    res.json(await searchGuide({ q: String(req.query.q || ''), forYouIds: cachedForYouIds }))
  } catch (err) {
    epgError(res, err, 'search')
  }
})

app.get('/api/epg/state', (req, res) => sendTvheadendRead({
  res,
  context: 'state',
  load: () => getRecordingState({ fresh: req.query.fresh === '1' }),
  whenUnconfigured: unconfiguredRecordingState,
}))

const imageRouteFor = ({ path, widths, widthOf = (requested) => thumbnailWidthFrom({ requested, allowed: widths }), loadImage, paramsOf, isWarm }) =>
  imageRouteOf({ path, widthOf, loadImage, paramsOf, isWarm, widthError: `w must be one of ${widths.join(', ')}` })

const serveImage = (route) => serveImageRoute({ route, imageMaxAgeS: IMAGE_MAX_AGE_S })

const channelLogoRoute = imageRouteFor({
  path: '/api/epg/logo/:channelId',
  widths: CHANNEL_LOGO_WIDTHS,
  loadImage: ({ channelId, width }) => getChannelThumbnail({ channelId, width }),
})

const programmeImageRoute = imageRouteFor({
  path: '/api/epg/image/:eventId',
  widths: HERO_IMAGE_WIDTHS,
  widthOf: heroWidthFrom,
  loadImage: ({ eventId, width }) =>
    findProgrammeThumbnail({ eventId, width, fallbackSource: recordingImageSource(eventId) }),
  isWarm: isProgrammeArtWarm,
})

const personImageRoute = imageRouteFor({
  path: '/api/epg/person-image',
  widths: PERSON_IMAGE_WIDTHS,
  loadImage: ({ width, source }) => findPersonThumbnail({ source, width }),
  paramsOf: ({ query }) => ({ source: String(query.src || '').slice(0, MAX_PERSON_IMAGE_SOURCE_LENGTH) }),
})

const showImageRoute = imageRouteFor({
  path: '/api/epg/show-image',
  widths: HERO_IMAGE_WIDTHS,
  widthOf: heroWidthFrom,
  loadImage: ({ width, title, shape, kind }) => (shape === POSTER_SHAPE
    ? findShowPoster({ title, width, kind })
    : findShowThumbnail({ title, width, kind })),
  isWarm: isShowArtWarm,
  paramsOf: ({ query }) => ({
    title: String(query.title || '').slice(0, MAX_SHOW_TITLE_LENGTH),
    shape: showImageShapeFrom(query.shape),
    kind: kindHintFrom(query.kind),
  }),
})

const showImageLimiter = createRateLimiter({ limit: 1200 })

app.get(showImageRoute.path, showImageLimiter)
for (const route of [channelLogoRoute, programmeImageRoute, personImageRoute, showImageRoute]) app.get(route.path, serveImage(route))

const knownLookupTitles = async () => {
  const guide = await Promise.resolve().then(getGuideSnapshot).catch(() => null)
  const [history, recorded, watched, library] = await Promise.all([
    db('guide_programs').distinct(db.raw("json_extract(program_json, '$.title') as title")).catch(() => []),
    db('recordings').distinct('title').catch(() => []),
    db('watchlist').select('title').catch(() => []),
    libraryLookupTitles({ database: db }).catch(() => []),
  ])
  return [
    ...[...(guide?.programByEventId?.values() || [])].map((programme) => programme.title),
    ...[...history, ...recorded, ...watched].map((row) => row.title),
    ...library,
  ].filter(Boolean)
}
useLookupGate(createLookupGate({ isKnownTitle: createKnownTitles({ loadTitles: knownLookupTitles }) }))
const pruneCachesAndFrames = async () => ({
  ...(await pruneLookupCaches()),
  frames: await pruneFrameGrabs().catch(() => 0),
  guidePictures: await pruneGuidePictures().catch(() => 0),
})
startCachePruning({ prune: pruneCachesAndFrames })

app.get('/api/image-focus', async (req, res) => {
  const keys = canonicalFocusKeysOf(req.query.k).slice(0, MAX_FOCUS_KEYS)
  res.setHeader('Cache-Control', 'no-store')
  const warmMissing = req.query.warm === '1'
  res.json(await imageFocus.lookup(keys, { warmMissing }).catch(() => ({ enabled: false, items: {} })))
})

const guideHints = createGuideHints({ loadGuide: getGuideSnapshot })
const LOOKUP_WAIT_MS = 1500
const RATINGS_WARM_DELAY_MS = 2 * 60_000
const RATINGS_WARM_WINDOW_MS = 24 * 60 * 60_000
const LIBRARY_TRAILER_WARM_EVERY_MS = 30 * 60_000
const programmeTrailers = createProgrammeTrailers({ waitMs: LOOKUP_WAIT_MS })
const programmeRatings = createProgrammeRatings({ hintsFor: guideHints, externalIdsFor: loadExternalIds, waitMs: LOOKUP_WAIT_MS, missesBeforeMs: MISSES_RETRIED_AFTER_MS, trailers: programmeTrailers })
const programmeCredits = createProgrammeCredits({ hintsFor: guideHints, externalIdsFor: loadExternalIds, waitMs: LOOKUP_WAIT_MS, missesBeforeMs: MISSES_RETRIED_AFTER_MS })

const programmeCategories = createClassificationStore()
const warmUpcomingRatings = async () => {
  const guide = await Promise.resolve().then(getGuideSnapshot).catch(() => null)
  const upcoming = upcomingProgrammesOf({ guide, nowMs: Date.now(), windowMs: RATINGS_WARM_WINDOW_MS })
  const categories = await programmeCategories.categoriesAt(upcoming.map((programme) => programme.start)).catch(() => new Map())
  const shiftHoursOf = shiftHoursByChannelOf(guide?.channels)
  const categoryOf = (programme) => categories.get(classificationKeyOf({ title: programme.title, startMs: programme.start, shiftHours: shiftHoursOf(programme) }))
  programmeRatings.warm(upcoming.filter((programme) => isRatingsLikely({ kind: programme.kind, category: categoryOf(programme) })))
}
const warmWeekFilmRatings = async () => {
  const guide = await Promise.resolve().then(getGuideSnapshot).catch(() => null)
  return programmeRatings.warm(upcomingFilmsOf({ guide, nowMs: Date.now() }))
}
let libraryTrailersWarmedAt = 0
const warmLibraryTrailers = (library) => {
  if (Date.now() - libraryTrailersWarmedAt < LIBRARY_TRAILER_WARM_EVERY_MS) return
  libraryTrailersWarmedAt = Date.now()
  programmeRatings.warm(libraryTrailerProgrammesOf(library?.shows))
}
const warmUpcomingRatingsTagged = () => measureJob('ratings-warm', warmUpcomingRatings, { kind: 'ratings', trigger: 'schedule' })
setTimeout(warmUpcomingRatingsTagged, RATINGS_WARM_DELAY_MS).unref?.()
setInterval(warmUpcomingRatingsTagged, RATINGS_WARM_WINDOW_MS / 24).unref?.()
activity.planEvery({ kind: 'ratings', every: 'every hour', firstDelayMs: RATINGS_WARM_DELAY_MS, everyMs: RATINGS_WARM_WINDOW_MS / 24 })

const ratingsLimiter = createRateLimiter({ limit: 240 })

app.get('/api/epg/programme-ratings', ratingsLimiter, async (req, res) => {
  const title = String(req.query.title || '').trim().slice(0, MAX_SHOW_TITLE_LENGTH)
  if (!title) return res.status(400).json({ error: 'title is required' })
  const ratings = await programmeRatings.ratingsFor(title, {
    kind: artworkKindOf(req.query.kind),
    year: requestedYearOf(req.query.year),
  })
  res.setHeader('Cache-Control', lookupCacheControlOf(ratings))
  res.json(ratings)
})

const trailerReportLimiter = createRateLimiter({ limit: 30 })

app.post('/api/trailers/unplayable', trailerReportLimiter, doubleCsrfProtection, async (req, res) => {
  const { video_id: videoId, code } = req.body || {}
  if (!isVideoId(videoId) || !Number.isInteger(code)) return res.status(400).json({ error: 'video_id and code are required' })
  try {
    if (!(await knownTrailerVideo(videoId))) return res.status(404).json({ error: 'not a known trailer' })
    res.json({ ok: true, recorded: await programmeTrailers.markUnplayable({ videoId, code }) })
  } catch (err) {
    console.warn(`[trailers] could not record an unplayable trailer: ${err.message}`)
    res.status(500).json({ error: 'could not record the trailer' })
  }
})

app.get('/api/epg/programme-credits', ratingsLimiter, async (req, res) => {
  const title = String(req.query.title || '').trim().slice(0, MAX_SHOW_TITLE_LENGTH)
  if (!title) return res.status(400).json({ error: 'title is required' })
  const credits = await programmeCredits.creditsFor(title, {
    kind: artworkKindOf(req.query.kind),
    year: requestedYearOf(req.query.year),
  })
  res.setHeader('Cache-Control', lookupCacheControlOf(credits))
  res.json(credits)
})

app.post('/api/epg/record', epgLimiter, doubleCsrfProtection, async (req, res) => {
  const missing = recordRequestError(req.body)
  if (missing) return res.status(400).json({ error: missing })
  const { channel_id, program_id, lead_time, lag_time, add_to_library } = req.body
  const { error, options } = recordOptionsFrom({ lead_time, lag_time })
  if (error) return res.status(400).json({ error })
  try {
    const result = await recordProgram({
      channelId: channel_id,
      programId: program_id,
      ...options,
      addToLibrary: add_to_library !== false,
    })
    if (result.uuid) saveRecordingPicture({ recordingId: result.uuid, eventId: program_id }).catch(() => null)
    res.json({ ok: true, ...result })
  } catch (err) {
    epgError(res, err, 'record')
  }
})

app.post('/api/epg/cancel', epgLimiter, doubleCsrfProtection, async (req, res) => {
  const { program_id } = req.body || {}
  if (program_id == null) return res.status(400).json({ error: 'program_id is required' })
  try {
    res.json({ ok: true, ...(await cancelProgram({ programId: program_id })) })
  } catch (err) {
    epgError(res, err, 'cancel')
  }
})

app.post('/api/epg/record-series', epgLimiter, doubleCsrfProtection, async (req, res) => {
  const missing = seriesRequestError(req.body)
  if (missing) return res.status(400).json({ error: missing })
  const {
    series_link, channel_id, program_id,
    lead_time, lag_time, episodes_to_keep, add_show_rule, any_channel, paused,
  } = req.body
  const { error, options } = recordOptionsFrom({ lead_time, lag_time, episodes_to_keep })
  if (error) return res.status(400).json({ error })
  try {
    const result = await recordSeries({
      seriesLink: series_link,
      channelId: channel_id,
      programId: program_id,
      anyChannel: any_channel === true,
      paused: paused === true,
      ...options,
    })
    const showRule = add_show_rule === false ? null : await ensureShowRule(result.title, result.airing)
    res.json({ ok: true, ...result, showRule })
  } catch (err) {
    epgError(res, err, 'record-series')
  }
})

const ensureShowRule = async (title, airing = null) => {
  const { created, show_pattern, dest_folder } = await ensureShowFolder({ title, inBackground: true, airing: airing ? airingOf(airing) : {}, origin: USER_ORIGIN })
  return { created, show_pattern, dest_folder }
}

app.post('/api/epg/cancel-series', epgLimiter, doubleCsrfProtection, async (req, res) => {
  const { series_link_id, series_link_ids, stop_recording_now, title_match_id } = req.body || {}
  const seriesLinkIds = Array.isArray(series_link_ids) ? series_link_ids : [series_link_id].filter((id) => id != null)
  if (seriesLinkIds.length === 0) return res.status(400).json({ error: 'series_link_id or series_link_ids is required' })
  try {
    const result = await cancelSeriesRules({ seriesLinkIds, stopRecordingNow: stop_recording_now === true })
    const titleMatchRemoved = title_match_id == null
      ? false
      : (await db('shows').where({ id: Number(title_match_id) }).delete()) > 0
    res.json({ ok: true, ...result, titleMatchRemoved })
  } catch (err) {
    epgError(res, err, 'cancel-series')
  }
})

app.post('/api/epg/pause-series', epgLimiter, doubleCsrfProtection, async (req, res) => {
  const { series_link_ids, paused } = req.body || {}
  if (!Array.isArray(series_link_ids) || series_link_ids.length === 0) {
    return res.status(400).json({ error: 'series_link_ids must be a non-empty array' })
  }
  if (typeof paused !== 'boolean') return res.status(400).json({ error: 'paused must be true or false' })
  try {
    res.json(await pauseSeries({ seriesLinkIds: series_link_ids, paused }))
  } catch (err) {
    epgError(res, err, 'pause-series')
  }
})

mountSeriesVariantRoutes({ app, csrf: doubleCsrfProtection, limiter: epgLimiter, onError: epgError })

app.get('/api/epg/channel-prefs', async (req, res) => {
  try {
    res.json(await getChannelPrefs())
  } catch (err) {
    epgError(res, err, 'channel-prefs')
  }
})

app.put('/api/epg/channel-prefs', doubleCsrfProtection, async (req, res) => {
  const { pinned_ids, hidden_ids, sort, hide_sd_simulcasts, hide_sd_channels } = req.body || {}
  if (pinned_ids != null && !Array.isArray(pinned_ids)) {
    return res.status(400).json({ error: 'pinned_ids must be an array' })
  }
  if (hidden_ids != null && !Array.isArray(hidden_ids)) {
    return res.status(400).json({ error: 'hidden_ids must be an array' })
  }
  if (sort != null && !['default', 'number', 'name'].includes(sort)) {
    return res.status(400).json({ error: 'sort must be default, number or name' })
  }
  const prefs = await setChannelPrefs({
    ...(pinned_ids != null ? { pinnedIds: pinned_ids } : {}),
    ...(hidden_ids != null ? { hiddenIds: hidden_ids } : {}),
    ...(sort != null ? { sort } : {}),
    ...(hide_sd_simulcasts != null ? { hideSdSimulcasts: Boolean(hide_sd_simulcasts) } : {}),
    ...(hide_sd_channels != null ? { hideSdChannels: Boolean(hide_sd_channels) } : {}),
  })
  res.json({ ok: true, ...prefs })
})

app.get('/api/epg/now', (req, res) => sendTvheadendRead({
  res,
  context: 'now',
  load: () => (req.query.all === '1' ? getOnNowAll() : getOnNowForPinned()),
  whenUnconfigured: async ({ nowMs }) => unconfiguredOnNow({
    all: req.query.all === '1',
    prefs: await getChannelPrefs(),
    nowMs,
  }),
}))

app.get('/api/epg/channel-now', async (req, res) => {
  const channelId = String(req.query.channel || '')
  const atMs = req.query.at == null ? Date.now() : Number(req.query.at)
  if (!channelId) return res.status(400).json({ error: 'channel is required' })
  if (!Number.isFinite(atMs)) return res.status(400).json({ error: 'at must be a time in milliseconds' })
  try {
    res.json(await getChannelAiring({ channelId, atMs }))
  } catch (err) {
    epgError(res, err, 'channel-now')
  }
})

app.get('/api/epg/programme', async (req, res) => {
  const channelId = String(req.query.channel || '')
  const startMs = Number(req.query.start)
  if (!channelId) return res.status(400).json({ error: 'channel is required' })
  if (!Number.isFinite(startMs)) return res.status(400).json({ error: 'start must be a time in milliseconds' })
  try {
    res.json(await getProgrammeSheet({ channelId, startMs }))
  } catch (err) {
    epgError(res, err, 'programme')
  }
})

app.get('/api/recording-now', (req, res) => sendTvheadendRead({
  res,
  context: 'recording-now',
  load: () => getRecordingNow(),
  whenUnconfigured: unconfiguredRecordingNow,
}))

const liveSessions = createLiveSessions({
  openUpstream: openUpstreamFor,
  describeStall: describeStallFor,
  maxSessions: () => liveStreams.current(),
  streamsElsewhere: () => playbackSessions.labels(),
  bufferMinutes: LIVE_TV_BUFFER_MINUTES,
  ...liveSessionHooks(),
})

const boxRecordingSources = new Map()

const closeBoxRecordingSource = (sessionId) => {
  boxRecordingSources.get(sessionId)?.close()
  boxRecordingSources.delete(sessionId)
}

const playbackHooks = playbackSessionHooks()

const playbackSessions = createPlaybackSessions({
  maxSessions: () => liveStreams.current(),
  streamsElsewhere: () => liveSessions.labels(),
  ...playbackHooks,
  onEnd: (session, reason) => {
    closeBoxRecordingSource(session.id)
    playbackHooks.onEnd(session, reason)
  },
})
usePlaybackCheck((recordingId) => playbackSessions.list().some((session) => String(session.recordingId) === String(recordingId)))

const liveStreamsBusy = () => liveSessions.activeCount() + playbackSessions.activeCount() + adScansRunning() > 0

const liveStreams = createLiveStreams({
  envValue: process.env.LIVE_TV_MAX_SESSIONS,
  encoderReady: liveEncoderReady,
  getSetting,
  setSetting,
  isBusy: liveStreamsBusy,
})
const liveStreamsLoaded = liveStreams.load()
  .catch((err) => console.warn(`[live] could not load the stream limit: ${err.message}`))

const freetvarrCpuShare = createProcessCpuMeter()

const liveMeasureBusy = ({ quiet = () => processorQuiet({ processCpuShare: freetvarrCpuShare }) } = {}) => liveMeasureBusyReason({
  streamsBusy: liveStreamsBusy,
  runningJobs: () => activity.snapshot().running.map((run) => run.kind),
  recordingNow: () => getRecordingNow(),
  quiet,
})

const startLiveMeasure = () => startLiveMeasureSchedule({
  liveStreams,
  busyReason: async () => {
    await liveStreamsLoaded
    return liveMeasureBusy()
  },
  runAgainBusyReason: () => liveMeasureBusy({ quiet: () => null }),
  onMeasured: () => getDoctorReport({ fresh: true, deps: liveDoctorDeps })
    .catch((err) => console.warn(`[doctor] refresh after the live measurement failed: ${err.message}`)),
})

let liveMeasure = { stop: () => {} }

const liveLimiter = createRateLimiter({ limit: 20 })

const clientTokenOf = (value) => (typeof value === 'string' && value ? value.slice(0, 64) : null)

const liveError = (res, err, context) => {
  if (err instanceof LiveTvError) {
    return res.status(err.status).json({ ok: false, error: err.message, code: err.code, ...err.details })
  }
  epgError(res, err, context)
}

app.post('/api/live', liveLimiter, doubleCsrfProtection, async (req, res) => {
  const channelId = String(req.body?.channel_id || '')
  if (!channelId) return res.status(400).json({ error: 'channel_id is required' })
  try {
    const pictureRank = Number(req.body?.picture_rank) || 0
    const clientToken = clientTokenOf(req.body?.client_token)
    res.json({ ok: true, ...(await startLiveChannel({ channelId, sessions: liveSessions, encoder: await liveEncoderReady, pictureRank, client: req.get('user-agent') || null, clientToken })) })
  } catch (err) {
    liveError(res, err, 'live start')
  }
})

app.get('/api/live/preflight', async (req, res) => {
  const channelId = String(req.query.channel || '')
  if (!channelId) return res.status(400).json({ error: 'channel is required' })
  if (req.query.session) liveSessions.touch(String(req.query.session))
  try {
    const [verdict, session] = await Promise.all([
      preflightChannel({ channelId }),
      liveSessions.statusForChannel(channelId),
    ])
    res.json({ ...verdict, session })
  } catch (err) {
    liveError(res, err, 'live preflight')
  }
})

app.get('/api/live/:session/:file', castableMediaHeaders, async (req, res) => {
  const { session: sessionId, file } = req.params
  const filePath = liveSessions.fileFor(sessionId, file)
  if (!filePath) return res.status(404).json({ error: 'not found' })
  liveSessions.touch(sessionId)
  const isPlaylist = file.endsWith('.m3u8')
  if (isPlaylist && !(await liveSessions.waitForPlaylist(sessionId))) {
    return res.status(404).json({ error: 'stream not ready' })
  }
  res.setHeader('Cache-Control', 'no-store')
  res.type(liveContentType(file))
  if (isPlaylist) {
    const playlist = await liveSessions.playlistFor(sessionId, file)
    if (playlist == null) return res.status(404).json({ error: 'stream not ready' })
    return res.send(playlist)
  }
  if (file.endsWith('.vtt')) return sendCaptionSegment(res, filePath)
  res.sendFile(filePath, (err) => {
    if (err && !res.headersSent) res.status(404).end()
  })
})

const sendCaptionSegment = async (res, filePath) => {
  try {
    const [vtt, earlierVtts] = await Promise.all([fs.readFile(filePath, 'utf8'), earlierCaptionSegments(filePath)])
    res.send(servedCaptionSegment({ vtt, earlierVtts }))
  } catch {
    res.status(404).end()
  }
}

const earlierCaptionSegments = async (filePath) => {
  const match = path.basename(filePath).match(CAPTION_SEGMENT_NAME)
  if (!match) return []
  const index = Number(match[2])
  const names = Array.from({ length: EARLIER_CAPTION_SEGMENTS }, (_, i) => index - EARLIER_CAPTION_SEGMENTS + i)
    .filter((n) => n >= 0)
    .map((n) => path.join(path.dirname(filePath), `${match[1]}${n}.vtt`))
  return Promise.all(names.map((name) => fs.readFile(name, 'utf8').catch(() => '')))
}

const CAPTION_SEGMENT_NAME = /^(.*?)(\d+)\.vtt$/
const EARLIER_CAPTION_SEGMENTS = 3

app.post('/api/live/:session/hold', doubleCsrfProtection, async (req, res) => {
  const held = await liveSessions.hold(String(req.params.session))
  res.json({ ok: true, held })
})

app.post('/api/live/:session/unhold', doubleCsrfProtection, (req, res) => {
  res.json({ ok: true, unheld: liveSessions.unhold(String(req.params.session)) })
})

app.post('/api/live/:session/attention', doubleCsrfProtection, (req, res) => {
  const attending = req.body?.attending
  if (typeof attending !== 'boolean') return res.status(400).json({ error: 'attending must be true or false' })
  const viewer = clientTokenOf(req.body?.viewer)
  res.json({ ok: true, changed: liveSessions.setAttending(String(req.params.session), attending, viewer) })
})

app.delete('/api/live/:session', doubleCsrfProtection, async (req, res) => {
  const left = await liveSessions.leave(String(req.params.session))
  res.json({ ok: true, left })
})

const playLimiter = createRateLimiter({ limit: 30 })

const playPingLimiter = createRateLimiter({ limit: 120 })

const isLibraryFilePresent = async (filePath) => {
  if (!filePath) return false
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

const playbackSourceResolver = async () => {
  const [tvhRecordingsPath, recordingsRoot, mediaRoot, oneOffRoot, moviesRoot] = await Promise.all([
    getTvhRecordingsPath(),
    getRecordingsRoot(),
    getMediaRoot(),
    getOneOffRoot(),
    getMoviesRoot(),
  ])
  const roots = [mediaRoot, oneOffRoot, moviesRoot, recordingsRoot]
  return (row) => resolvePlaybackFile({
    candidates: playbackCandidates({ row, tvhRecordingsPath, recordingsRoot }),
    roots,
  })
}

const boxStreamingNow = () => resolveConnection().then((conn) => isFreetvbox(conn)).catch(() => false)

const playableResolver = async () => {
  const [sources, onBox] = await Promise.all([playbackSourceResolver(), boxStreamingNow()])
  return async (row) => Boolean(await sources(row)) || (onBox && !isPlexItemId(row.recording_id) && isBoxStreamable(row))
}

const boxPlaybackSourceFor = async (row) => {
  if (isPlexItemId(row.recording_id) || !isBoxStreamable(row)) return null
  const conn = await resolveConnection().catch(() => null)
  if (!conn || !(await isFreetvbox(conn, { wait: true }))) return null
  return openBoxRecordingSource({ uuid: row.recording_id, conn })
}

const probeCache = new Map()

const probeOnce = async (file) => {
  const { size, mtimeMs } = await fs.stat(file)
  const key = `${file}|${size}|${mtimeMs}`
  if (!probeCache.has(key)) {
    probeCache.clear()
    probeCache.set(key, probeRecording(file))
  }
  return probeCache.get(key).catch((err) => {
    probeCache.delete(key)
    throw err
  })
}

const adBreaksFor = async (file) => {
  const text = await fs.readFile(skipMarkerPath(file), 'utf8').catch(() => null)
  return parseEdl(text).map(({ start, end }) => ({ start, end }))
}

const recordingLabel = (row) => `"${[row.title, row.episode_title].filter(Boolean).join(': ')}"`

const loadPlayableRow = (recordingId, partId) => (isPlexItemId(recordingId)
  ? plexItemPlaybackRow({ itemId: recordingId, partId })
  : db('recordings').where({ recording_id: recordingId }).first())

app.post('/api/recordings/:recording_id/play', playLimiter, doubleCsrfProtection, async (req, res) => {
  const partId = typeof req.body?.part_id === 'string' ? req.body.part_id : null
  const row = await loadPlayableRow(req.params.recording_id, partId)
  if (!row) return res.status(404).json({ error: 'recording not found' })
  const localFile = await (await playbackSourceResolver())(row)
  const boxSource = localFile ? null : await boxPlaybackSourceFor(row).catch(() => null)
  const file = localFile ?? boxSource?.url
  if (!file) return res.status(410).json({ error: 'The recording file is not on disk.', code: 'missing' })
  try {
    const probe = boxSource ? await probeRecording(file) : await probeOnce(file)
    const duration = durationFrom(probe) ?? row.duration_s ?? null
    const resumed = req.body?.offset == null
    const offset = resumed
      ? resumeStartFor({ savedSeconds: row.playback_position_s, durationSeconds: duration })
      : startOffsetFor({ seconds: req.body.offset, duration })
    const plan = planForFile({ probe, encoder: await liveEncoderReady })
    const replace = typeof req.body?.replace === 'string' ? req.body.replace : null
    const player = typeof req.body?.player === 'string' ? req.body.player.slice(0, 64) : null
    await liveSessions.releaseHeld({ clientToken: clientTokenOf(req.body?.client_token) })
    const session = await playbackSessions.start({
      recordingId: row.recording_id,
      label: recordingLabel(row),
      file,
      offset,
      duration,
      plan,
      replace,
      player,
      client: req.get('user-agent') || null,
    })
    if (boxSource) boxRecordingSources.set(session.id, boxSource)
    if (session.status === 'ended') {
      closeBoxRecordingSource(session.id)
      return res.status(500).json({ error: `ffmpeg failed: ${session.reason?.detail || 'unknown error'}`, code: 'ffmpeg' })
    }
    const [adBreaks, source] = await Promise.all([
      boxSource ? [] : adBreaksFor(file),
      playbackSourceFor({ file, libraryPath: ['done', 'partial'].includes(row.status) ? row.file_path : null }),
    ])
    res.json({ ok: true, session: playbackView(session), resumed: resumed && offset > 0, adBreaks, source })
  } catch (err) {
    boxSource?.close()
    liveError(res, err, 'play start')
  }
})

const isInProgressRecording = async (recordingId) => {
  const { active = [], finishing = [] } = await getRecordingNow().catch(() => ({}))
  return [...active, ...finishing].some((item) => (item.dvrUuid ?? item.uuid) === recordingId)
}

app.post('/api/recordings/:recording_id/position', playPingLimiter, doubleCsrfProtection, async (req, res) => {
  const seconds = positionFrom(req.body?.seconds)
  if (seconds == null) return res.status(400).json({ error: 'seconds must be a number from 0 to 86400' })
  if (isPlexItemId(req.params.recording_id)) {
    const row = await plexItemPlaybackRow({ itemId: req.params.recording_id })
    if (!row) return res.status(404).json({ error: 'recording not found' })
    await saveItemPosition({ itemId: req.params.recording_id, seconds, durationS: row.duration_s })
    plexWatchSync.noteWatchChange()
    return res.json({ ok: true, seconds })
  }
  const playedDurationS = playedDurationOf({ sessions: playbackSessions.list(), recordingId: req.params.recording_id })
  const n = await db('recordings')
    .where({ recording_id: req.params.recording_id })
    .update({ playback_position_s: seconds, played_at: new Date().toISOString(), watched_at: watchedAtAfterPosition({ seconds, playedDurationS }) })
  if (n > 0) {
    plexWatchSync.noteWatchChange()
    return res.json({ ok: true, seconds })
  }
  if (!(await isInProgressRecording(req.params.recording_id))) return res.status(404).json({ error: 'recording not found' })
  await rememberInProgressPosition({ recordingId: req.params.recording_id, seconds })
  res.json({ ok: true, seconds, pending: true })
})

app.get('/api/play/:session/:file', castableMediaHeaders, async (req, res) => {
  const { session: sessionId, file } = req.params
  const filePath = playbackSessions.fileFor(sessionId, file)
  if (!filePath) return res.status(404).json({ error: 'not found' })
  playbackSessions.touch(sessionId)
  res.setHeader('Cache-Control', 'no-store')
  if (file.endsWith('.m3u8')) {
    const playlist = await playbackSessions.waitForPlaylist(sessionId, file)
    if (playlist == null) return res.status(404).json({ error: 'stream not ready' })
    return res.type('application/vnd.apple.mpegurl').send(playlist)
  }
  res.type(liveContentType(file))
  if (file.endsWith('.vtt')) return sendCaptionSegment(res, filePath)
  res.sendFile(filePath, (err) => {
    if (err && !res.headersSent) res.status(404).end()
  })
})

app.post('/api/play/:session/heartbeat', playPingLimiter, doubleCsrfProtection, async (req, res) => {
  const status = await playbackSessions.status(String(req.params.session))
  if (!status) return res.status(404).json({ error: 'session ended', code: 'gone' })
  res.json({ ok: true, session: status })
})

app.post('/api/play/:session/attention', playPingLimiter, doubleCsrfProtection, (req, res) => {
  const attending = req.body?.attending
  if (typeof attending !== 'boolean') return res.status(400).json({ error: 'attending must be true or false' })
  res.json({ ok: true, changed: playbackSessions.setAttending(String(req.params.session), attending) })
})

app.delete('/api/play/:session', doubleCsrfProtection, async (req, res) => {
  const stopped = await playbackSessions.stop(String(req.params.session))
  res.json({ ok: true, stopped })
})

const doctorLimiter = createRateLimiter({ limit: 10 })

const liveDoctorDeps = {
  guideSources: () => guideSourceService.overview(),
  liveEncoder: () => liveEncoderReady,
  liveStreams: async () => liveStreams.describe(),
  hostNames: async () => hostCheckReport({ allowedHosts, seenHosts, machineNames: MACHINE_NAMES }),
}

app.get('/api/doctor', doctorLimiter, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  try {
    const report = await getDoctorReport({
      fresh: req.query.fresh === '1',
      deps: liveDoctorDeps,
    })
    res.json(report)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.post('/api/doctor/one-off-placeholder', doctorLimiter, doubleCsrfProtection, async (req, res) => {
  const oneOffRoot = await getOneOffRoot()
  const outcome = await keepOneOffFolder(oneOffRoot)
  if (outcome === PLACEHOLDER_KEPT) return res.json({ ok: true })
  res.status(409).json({ error: placeholderErrorOf({ outcome, oneOffRoot }) })
})

app.get('/api/series', async (req, res) => {
  res.json(await getSeries())
})

mountLibraryRoutes({
  app,
  csrf: doubleCsrfProtection,
  ruleLimiter: epgLimiter,
  watchedLimiter: playPingLimiter,
  playbackSourceResolver: playableResolver,
  forgetLookups: (title) => Promise.all([programmeRatings.forget(title), programmeCredits.forget(title)]),
  trailersOfShow: (show) => programmeRatings.showTrailersFor(show.title, { kind: show.kind, year: show.year ?? null }),
  knownTrailersOfShow: (show) => programmeRatings.knownTrailersOf({ title: show.title, kind: show.kind, year: show.year ?? null }),
  trailersEnabled: programmeRatings.trailersAvailable,
  onLibraryListed: warmLibraryTrailers,
  onWatchChange: plexWatchSync.noteWatchChange,
  onLibraryOpened: plexWatchSync.libraryOpened,
})
mountPlexWatchRoutes({
  app,
  csrf: doubleCsrfProtection,
  limiter: epgLimiter,
  sync: plexWatchSync,
  loadConfig: loadPlexWatchConfig,
  loadToggles: loadPlexWatchToggles,
  saveToggles: savePlexWatchToggles,
  loadStatus: loadPlexWatchStatus,
})
const artPool = createArtPool()
mountArtPoolRoutes({ app, artPool })
mountArtworkChoiceRoutes({ app, csrf: doubleCsrfProtection, readLimiter: ratingsLimiter, writeLimiter: epgLimiter, artPool })
mountLibraryDeleteRoutes({ app, csrf: doubleCsrfProtection, limiter: epgLimiter })
mountPlexLibraryRoutes({ app, csrf: doubleCsrfProtection, limiter: epgLimiter, sync: plexWatchSync })
mountArrRoutes({ app, csrf: doubleCsrfProtection, limiter: epgLimiter, onChange: () => plexWatchSync.request({ trigger: 'settings', full: true }) })

mountWatchlist({ app, csrf: doubleCsrfProtection, limiter: epgLimiter, onSeriesCreated: async ({ title }) => (await getAddToLibraryDefault()) && ensureShowRule(title) })
mountRecordingDefaults({ app, csrf: doubleCsrfProtection })
mountTmdbKey({ app, csrf: doubleCsrfProtection, limiter: epgLimiter })
mountLabellerKey({ app, csrf: doubleCsrfProtection, limiter: epgLimiter, onKeySaved: () => labelGuideTitles().catch((err) => console.warn(`[labeller] run after key save failed: ${err.message}`)) })
mountAllowedHosts({ app, csrf: doubleCsrfProtection, limiter: epgLimiter, allowedHosts, seenHosts, machineNames: MACHINE_NAMES })
mountSignInRoutes({ app, csrf: doubleCsrfProtection, limiter: epgLimiter, store: signInStore, trustedProxies: TRUSTED_PROXIES, build: BUILD_ID })
mountSearchRoutes({
  app,
  csrf: doubleCsrfProtection,
  limiter: epgLimiter,
  loadRecordingTitles: async () => recordingTitlesOf(await getRecordingNow().catch(() => ({}))),
  loadLibraryShows: async () => (await getLibraryShows()).shows ?? [],
})
const reclassifyLibrary = (trigger) => runReclassification({ trigger })
  .catch((err) => console.warn(`[library] folder sort failed: ${err.message}`))

const RECLASSIFY_STARTUP_DELAY_MS = 3 * 60_000

const refreshAfterKindChange = async ({ showKey }) => {
  await rewriteTitleKind(showKey).catch((err) => console.warn(`[programme-kind] could not save the title kind: ${err.message}`))
  await regroupTitleVariantsQuietly()
  reclassifyLibrary('manual')
  clearGuideCache()
  forgetForYouCache()
  rebuildForYou().catch(() => {})
}
mountProgrammeKindRoutes({ app, csrf: doubleCsrfProtection, limiter: epgLimiter, onChange: refreshAfterKindChange, titlesFor: titlesForKeys })
mountUserEvents({
  app,
  csrf: doubleCsrfProtection,
  limiter: playPingLimiter,
  onChoice: () => {
    forgetForYouCache()
    homeHero.invalidate()
  },
})
const warmedForYou = new WeakSet()
const warmForYou = (result) => {
  if (warmedForYou.has(result)) return
  warmedForYou.add(result)
  return programmeRatings.warm(forYouProgrammesOf(result)).then(warmWeekFilmRatings)
}
mountForYou({ app, csrf: doubleCsrfProtection, limiter: epgLimiter, onResult: warmForYou })

const tvheadendValueOf = async ({ load, whenUnconfigured }) => {
  try {
    return await load()
  } catch (err) {
    if (!isTvheadendUnconfigured(err)) throw err
    return whenUnconfigured({ nowMs: Date.now() })
  }
}

const heroForYouPayload = async () => {
  if (!(await isForYouEnabled())) return null
  const result = await resultWithin({ promise: getForYou(), ms: HERO_FOR_YOU_WAIT_MS })
  const taste = await getCurrentTaste()
  return result ? { ...publicResultOf({ result, limit: limitFrom(undefined) }), taste } : { enabled: true, coldStart: false, topPick: null, sections: [], taste }
}

const resultWithin = ({ promise, ms }) => Promise.race([
  promise,
  new Promise((resolve) => setTimeout(() => resolve(null), ms).unref()),
])

const pictureRoutes = [programmeImageRoute, showImageRoute, ...artPoolImageRoutes({ artPool })]
const pictureResolver = createImageResolver(pictureRoutes)

const heroPictureProof = createHeroPictureProof({
  resolve: pictureResolver,
  noteServed: imageFocus.noteServed,
  focusStatusOf: imageFocus.focusStatusOf,
  onFocusWaitOver: () => homeHero.invalidate(),
})
imageFocus.onSettled(heroPictureProof.focusSettled)

const homeHero = createHomeHero({
  readFeed: readFeedWith({
    inProgress: async () => (await getLibraryEpisodes({ state: 'in-progress', limit: 1 })).episodes,
    newEpisodes: async () => (await getLibraryEpisodes({ state: 'new', limit: NEW_RECORDINGS_LIMIT })).episodes,
    movies: async () => (await getLibraryEpisodes({ state: 'unwatched', kind: 'movie', limit: HERO_SLIDES_PER_KIND })).episodes,
    shows: async () => (await getLibraryShows()).shows,
    nowEntries: async () => (await tvheadendValueOf({
      load: getOnNowAll,
      whenUnconfigured: async ({ nowMs }) => unconfiguredOnNow({ all: true, prefs: await getChannelPrefs(), nowMs }),
    })).entries,
    recordingState: async () => {
      const state = await tvheadendValueOf({ load: () => getRecordingState(), whenUnconfigured: unconfiguredRecordingState })
      return { upcoming: state.upcomingRecordings, activeProgramIds: state.activeRecordingIds }
    },
    recordingNow: async () => withStoredTitleKinds({
      recordings: (await tvheadendValueOf({ load: () => getRecordingNow(), whenUnconfigured: unconfiguredRecordingNow })).active,
      kinds: await loadTitleKinds().catch(() => new Map()),
    }),
    watchlist: async () => (await listWatchlist()).items,
    forYouPayload: heroForYouPayload,
    stamps: () => artworkChoices.stampsByKey(),
  }),
  readPools: readPoolsWith({
    showImages: (key) => showPoolImages({ artPool, key }),
    recordingImages: (recordingId) => recordingArtImages({ artPool, recordingId }),
  }),
  proofHeroPicture: heroPictureProof.proofHeroPicture,
  loadSaved: async () => JSON.parse((await getSetting(HERO_SNAPSHOT_SETTING)) || 'null'),
  save: createSnapshotSaver({ write: (text) => setSetting(HERO_SNAPSHOT_SETTING, text) }),
  timeZone: currentTimeZone,
})

const warmBusyReason = () => {
  if (liveSessions.activeCount() + playbackSessions.activeCount() > 0) return 'playback'
  if (adScansRunning() > 0) return 'ad scan'
  const running = new Set(activity.snapshot().running.map((run) => run.kind))
  return WARM_PAUSE_JOB_KINDS.find((kind) => running.has(kind)) ?? null
}

const loadWarmShows = async () => (await getLibraryShows()).shows ?? []

const artWarmer = createArtWarmer({
  urlsFor: createWarmUrls({
    loadHero: () => homeHero.read(),
    loadEpisodes: async () => [
      ...(await getLibraryEpisodes({ state: 'in-progress', limit: 1 })).episodes,
      ...(await getLibraryEpisodes({ state: 'new', limit: NEW_RECORDINGS_LIMIT })).episodes,
    ],
    loadOnNow: async () => (await getOnNowAll()).entries,
    loadForYou: async () => ((await isForYouEnabled()) ? getForYou() : null),
    loadShows: loadWarmShows,
    loadGuideProgrammes: async () => [...((await getGuideSnapshot())?.programByEventId?.values() ?? [])],
    loadUpcoming: async () => (await getRecordingState()).upcomingRecordings ?? [],
    loadFrameRecordings: () => db('recordings').whereNull('purged_at').whereNull('image_path').whereNotNull('file_path')
      .orderBy('imported_at', 'desc').select('recording_id'),
    loadDueTitles: () => dueMissTitles(),
  }),
  isWarm: createImageWarmCheck(pictureRoutes),
  warm: pictureResolver,
  modeOf: () => visitPattern.modeAt(),
  busyReason: warmBusyReason,
  loopP99Ms: createLoopPressure().p99Ms,
  cacheShare: thumbnailWarmShare,
  lookupBacklog: artLookupBacklog,
  framesBusy: frameGrabsBusy,
  track: ({ kind, trigger }, work) => activity.track({ kind, trigger }, work),
})

app.get('/api/home/hero', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json(await homeHero.read())
})
mountLiveStreams({ app, csrf: doubleCsrfProtection, limiter: liveLimiter, liveStreams })
const loadTunerUse = cachedFor({
  load: async () => tunerUseOf({
    status: await getTunerStatus(),
    readSubscriptions: () => listSubscriptions().catch(() => []),
  }),
})

mountActivityRoutes({
  app,
  activity,
  artFeed,
  listSessions: () => [...liveSessions.list(), ...playbackSessions.list()],
  loadRecordings: async () => recordingRowsOf(await getRecordingNow()),
  loadServer: async () => {
    const loop = loopMonitor.stats()
    const tuners = await loadTunerUse().catch(() => null)
    return { uptimeSeconds: loop.uptimeSeconds, stalls: loop.stalls, worstStallMs: loop.worstStallMs, thresholdMs: loop.thresholdMs, tuners }
  },
})

mountTunerStatus({ app, streams: () => streamCapacity({ liveStreams, sessions: [liveSessions, playbackSessions] }), onTunerCount: liveStreams.noteTunerCount, onError: liveError })
mountInProgressPlayback({
  app,
  csrf: doubleCsrfProtection,
  limiter: playLimiter,
  sessions: playbackSessions,
  encoderReady: liveEncoderReady,
  folders: inProgressFolders,
  onError: liveError,
  releaseHeld: liveSessions.releaseHeld,
})

app.get('/api/health-summary', healthSummaryRoute)

app.get('/api/shows', async (req, res) => {
  const rows = await db('shows').orderBy('created_at', 'desc')
  res.json({ shows: rows })
})

app.post('/api/shows', doubleCsrfProtection, async (req, res) => {
  const {
    show_pattern,
    dest_folder,
    season_template,
    enabled,
    delete_after_import,
    ad_removal,
  } = req.body || {}
  if (!show_pattern || !dest_folder) {
    return res.status(400).json({ error: 'show_pattern and dest_folder are required' })
  }
  if (ad_removal !== undefined && !AD_REMOVAL_MODES.includes(ad_removal)) {
    return res.status(400).json({ error: `ad_removal must be one of ${AD_REMOVAL_MODES.join(', ')}` })
  }
  const fieldError = [['show_pattern', show_pattern], ['dest_folder', dest_folder], ['season_template', season_template]]
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => showFieldErrorOf({ key, value }))
    .find(Boolean)
  if (fieldError) return res.status(400).json({ error: fieldError })
  const inserted = await db('shows').insert({
    show_pattern: String(show_pattern).trim(),
    dest_folder: String(dest_folder).trim(),
    season_template: season_template ? String(season_template).trim() : 'Season {season}',
    enabled: enabled !== false,
    delete_after_import: delete_after_import === true,
    ad_removal: ad_removal || 'off',
    origin: USER_ORIGIN,
  }).returning('id')
  const row = inserted[0]
  const id = typeof row === 'object' ? row.id : row
  res.status(201).json({ id })
})

app.patch('/api/shows/:id', doubleCsrfProtection, async (req, res) => {
  const id = Number(req.params.id)
  const patch = {}
  for (const key of ['show_pattern', 'dest_folder', 'season_template']) {
    if (req.body?.[key] === undefined) continue
    const value = String(req.body[key]).trim()
    const fieldError = showFieldErrorOf({ key, value })
    if (fieldError) return res.status(400).json({ error: fieldError })
    patch[key] = value
  }
  if (req.body?.enabled !== undefined) patch.enabled = Boolean(req.body.enabled)
  if (req.body?.delete_after_import !== undefined) {
    patch.delete_after_import = Boolean(req.body.delete_after_import)
  }
  if (req.body?.ad_removal !== undefined) {
    if (!AD_REMOVAL_MODES.includes(req.body.ad_removal)) {
      return res.status(400).json({ error: `ad_removal must be one of ${AD_REMOVAL_MODES.join(', ')}` })
    }
    patch.ad_removal = req.body.ad_removal
  }
  if (Object.keys(patch).length === 0) {
    return res.status(400).json({ error: 'no fields to update' })
  }
  const current = await db('shows').where({ id }).first()
  if (!current) return res.status(404).json({ error: 'not found' })
  await db('shows').where({ id }).update({ ...patch, ...keptFolderPatchOf({ show: current, patch }), origin: USER_ORIGIN })
  res.json({ ok: true })
})

app.post('/api/shows/:id/folder-fix/keep', doubleCsrfProtection, async (req, res) => {
  const kept = await keepShowFolder({ showId: Number(req.params.id) })
  if (!kept) return res.status(404).json({ error: 'not found' })
  res.json({ ok: true, ...kept })
})

app.get('/api/shows/:id/folder-fix', async (req, res) => {
  try {
    const plan = await planFolderFix({ showId: Number(req.params.id) })
    if (plan.state === 'not-found') return res.status(404).json({ error: 'not found' })
    res.json(publicFolderFixOf(plan))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.post('/api/shows/:id/folder-fix', doubleCsrfProtection, async (req, res) => {
  const showId = Number(req.params.id)
  try {
    const plan = await planFolderFix({ showId })
    if (plan.state === 'not-found') return res.status(404).json({ error: 'not found' })
    if (plan.state !== 'ready' || req.body?.to !== plan.to) {
      return res.status(409).json({ error: 'The folder plan changed. Close and open the series again.', plan: publicFolderFixOf(plan) })
    }
    res.json({ ok: true, ...(await renameShowFolder({ showId, to: plan.to, identity: plan.identity })) })
  } catch (err) {
    res.status(err.code ? 409 : 500).json({ error: err.message, code: err.code ?? null })
  }
})

const publicFolderFixOf = ({ identity, ...plan }) => plan

app.get('/api/shows/:id/identity', async (req, res) => {
  try {
    const status = await showIdentityStatus({ showId: Number(req.params.id) })
    if (!status) return res.status(404).json({ error: 'not found' })
    res.json(status)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.post('/api/shows/:id/identity', doubleCsrfProtection, async (req, res) => {
  try {
    const chosen = await chooseShowIdentity({ showId: Number(req.params.id), tvmazeId: req.body?.tvmaze_id })
    if (!chosen) return res.status(404).json({ error: 'not found' })
    res.json({ ok: true, chosen })
  } catch (err) {
    res.status(err.code ? 409 : 500).json({ error: err.message, code: err.code ?? null })
  }
})

app.delete('/api/shows/:id/identity', doubleCsrfProtection, async (req, res) => {
  try {
    const declined = await declineShowIdentity({ showId: Number(req.params.id) })
    if (!declined) return res.status(404).json({ error: 'not found' })
    res.json({ ok: true, ...declined })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.delete('/api/shows/:id', doubleCsrfProtection, async (req, res) => {
  const id = Number(req.params.id)
  const n = await db('shows').where({ id }).delete()
  if (n === 0) return res.status(404).json({ error: 'not found' })
  res.json({ ok: true })
})

app.get('/api/folder-suggest', async (req, res) => {
  const show = req.query.show
  if (!show) return res.status(400).json({ error: 'show query param required' })
  try {
    const mediaRoot = await getMediaRoot()
    const match = await matchShowFolder(String(show), { mediaRoot })
    const folders = await listShowFolders(mediaRoot).catch(() => [])
    res.json({ match, folders })
  } catch (err) {
    res.json({ match: null, folders: [], error: err.message })
  }
})

app.post('/api/media-root-test', doubleCsrfProtection, async (req, res) => {
  res.json(await checkMediaRoot(req.body?.path))
})

app.post('/api/recordings-root-test', doubleCsrfProtection, async (req, res) => {
  const result = await checkRecordingsFolder({
    recordingsPath: (req.body?.path || '').trim() || (await getRecordingsRoot()),
    mediaRoot: (req.body?.media_root || '').trim() || (await getMediaRoot()),
  })
  res.json(result)
})

app.post('/api/tvh-recordings-path-check', setupCheckLimiter, doubleCsrfProtection, async (req, res) => {
  try {
    const tvhStorage = await getRecordingStorage()
    res.json({ ok: true, ...compareRecordingPaths({ configured: req.body?.path, tvhStorage }) })
  } catch (err) {
    const status = err instanceof TvheadendError ? 502 : 500
    res.status(status).json({ ok: false, error: err.message })
  }
})

app.post('/api/tvh-shows', setupCheckLimiter, doubleCsrfProtection, async (req, res) => {
  try {
    const conn = await resolveConnection()
    const finished = await listFinished(conn)
    const titles = [...new Set(finished.map((e) => e.name).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'en-AU', { sensitivity: 'base' }))
    res.json({ shows: titles.map((title) => ({ id: title, title })) })
  } catch (err) {
    const status = err instanceof TvheadendError ? 502 : 500
    res.status(status).json({ error: err.message })
  }
})

app.get('/api/settings', async (req, res) => {
  const [
    tvhUrl,
    tvhUsername,
    tvhPassword,
    recordingsRoot,
    tvhRecordingsPath,
    syncCron,
    plexUrl,
    plexToken,
    plexTvSectionId,
    deleteAfterPlexRefreshOnly,
    plexPrefsPath,
    mediaRoot,
    oneOffRoot,
    importUnmatched,
    plexOneOffSectionId,
    moviesRoot,
    plexMoviesSectionId,
    adRemovalEnabled,
    adOriginalRetentionDays,
    remuxMkvEnabled,
    comskipIniOverride,
    tvhOpenEntryBackup,
    storedTimeZone,
    welcomeDismissed,
    showArtworkLookup,
    ratingsLookup,
    reviewsLookup,
    creditsLookup,
    faceFocus,
    episodeOrder,
  ] = await Promise.all([
    getSetting('tvh_url'),
    getSetting('tvh_username'),
    getSetting('tvh_password'),
    getRecordingsRoot(),
    getTvhRecordingsPath(),
    getSetting('sync_cron'),
    getSetting('plex_url'),
    storedPlexToken(),
    getSetting('plex_tv_section_id'),
    getSetting('delete_after_plex_refresh_only'),
    getPlexPrefsPath(),
    getMediaRoot(),
    getOneOffRoot(),
    getSetting('import_unmatched'),
    getSetting('plex_oneoff_section_id'),
    getMoviesRoot(),
    getSetting('plex_movies_section_id'),
    getSetting('ad_removal_enabled'),
    getSetting('ad_original_retention_days'),
    getSetting('remux_mkv_enabled'),
    comskipIniOverrideExists(),
    getSetting(OPEN_ENTRY_BACKUP_KEY),
    getSetting('time_zone'),
    isWelcomeDismissed(),
    getSetting('show_artwork_lookup'),
    getSetting(RATINGS_SETTING),
    getSetting(REVIEWS_SETTING),
    getSetting(CREDITS_SETTING),
    getSetting(FOCUS_SETTING),
    episodePictureOrder(),
  ])
  res.json({
    tvh_url: tvhUrl,
    tvh_username: tvhUsername,
    tvh_password_set: Boolean(tvhPassword),
    tvh_open_entry_backup_set: Boolean(tvhOpenEntryBackup),
    recordings_root: recordingsRoot,
    tvh_recordings_path: tvhRecordingsPath,
    sync_cron: syncCron,
    sync_cron_effective: getSchedulerExpression(),
    // The guide's day boundaries are computed in the server's local zone, so the
    // browser must format times in that same zone. Fall back to the zone the
    // process actually runs in, never a hardcoded UTC.
    tz: currentTimeZone(),
    time_zone: storedTimeZone || '',
    tz_source: resolveTimeZone({ envTz: timeZoneFromEnv(), stored: storedTimeZone, system: currentTimeZone() }).source,
    tz_env: timeZoneFromEnv(),
    plex_url: plexUrl,
    plex_token_set: Boolean(plexToken),
    plex_tv_section_id: plexTvSectionId,
    plex_prefs_path: plexPrefsPath,
    media_root: mediaRoot,
    oneoff_root: oneOffRoot,
    import_unmatched: importUnmatched !== 'false',
    plex_oneoff_section_id: plexOneOffSectionId,
    movies_root: moviesRoot,
    plex_movies_section_id: plexMoviesSectionId,
    // Default true: don't remove from TVHeadend unless Plex confirmed the file is in
    // its library. Safer baseline.
    delete_after_plex_refresh_only: deleteAfterPlexRefreshOnly == null
      ? true
      : deleteAfterPlexRefreshOnly !== 'false',
    // Default false: ad removal is opt-in.
    ad_removal_enabled: adRemovalEnabled === 'true',
    ad_original_retention_days: adOriginalRetentionDays || '7',
    remux_mkv_enabled: remuxMkvEnabled === 'true',
    comskip_ini_override: comskipIniOverride,
    welcome_dismissed: welcomeDismissed,
    show_artwork_lookup: showArtworkLookup !== 'false',
    ratings_lookup_enabled: ratingsLookup !== 'false',
    reviews_lookup_enabled: reviewsLookup !== 'false',
    credits_lookup_enabled: creditsLookup !== 'false',
    face_focus_enabled: faceFocusEnabledFrom(faceFocus),
    episode_picture_order: episodeOrder,
  })
})

app.post('/api/settings', doubleCsrfProtection, async (req, res) => {
  const body = req.body || {}
  const refusal = settingsSaveRefusalOf(body)
  if (refusal) return res.status(400).json({ error: refusal })
  const timeZone = body.time_zone === undefined ? undefined : String(body.time_zone).trim()
  const rootProblem = await rootSettingsProblem({ body, current: await currentRootSettings(), configDir: CONFIG_DIR })
  if (rootProblem) return res.status(400).json(rootProblem)
  const rootsError = libraryRootsSaveError({ before: await loadLibraryRoots(), after: await rootsAfterSaveOf(body) })
  if (rootsError) return res.status(400).json({ error: rootsError })
  const writeString = async (key, value, { trim = false } = {}) => {
    if (value === undefined) return
    await setSetting(key, trim ? String(value).trim() : String(value))
  }
  const cleared = await saveTvheadendConnection({ body })
  await writeString('recordings_root', body.recordings_root, { trim: true })
  await writeString('tvh_recordings_path', body.tvh_recordings_path, { trim: true })
  cleared.push(...(await savePlexConnection({ body })))
  await writeString('plex_tv_section_id', body.plex_tv_section_id, { trim: true })
  await writeString('plex_prefs_path', body.plex_prefs_path, { trim: true })
  await writeString('media_root', body.media_root, { trim: true })
  await writeString('oneoff_root', body.oneoff_root, { trim: true })
  await writeString('plex_oneoff_section_id', body.plex_oneoff_section_id, { trim: true })
  await saveMoviesRoot(body.movies_root)
  await writeString('plex_movies_section_id', body.plex_movies_section_id, { trim: true })
  if (body.show_artwork_lookup !== undefined) {
    await setSetting('show_artwork_lookup', body.show_artwork_lookup ? 'true' : 'false')
  }
  if (body.ratings_lookup_enabled !== undefined) {
    await setSetting(RATINGS_SETTING, body.ratings_lookup_enabled ? 'true' : 'false')
  }
  if (body.reviews_lookup_enabled !== undefined) {
    await setSetting(REVIEWS_SETTING, body.reviews_lookup_enabled ? 'true' : 'false')
  }
  if (body.credits_lookup_enabled !== undefined) {
    await setSetting(CREDITS_SETTING, body.credits_lookup_enabled ? 'true' : 'false')
  }
  if (body.face_focus_enabled !== undefined) {
    await setSetting(FOCUS_SETTING, body.face_focus_enabled ? 'true' : 'false')
  }
  if (body.episode_picture_order !== undefined) {
    const stillsBefore = stillsAllowed(await episodePictureOrder())
    await setSetting('episode_picture_order', episodePictureOrderFrom(body.episode_picture_order))
    if (stillsAllowed(await episodePictureOrder()) !== stillsBefore) publishStillsChange().catch(() => 0)
  }
  if (body.import_unmatched !== undefined) {
    await setSetting('import_unmatched', body.import_unmatched ? 'true' : 'false')
  }
  if (body.delete_after_plex_refresh_only !== undefined) {
    await setSetting(
      'delete_after_plex_refresh_only',
      body.delete_after_plex_refresh_only ? 'true' : 'false',
    )
  }
  if (body.welcome_dismissed !== undefined) await setWelcomeDismissed(Boolean(body.welcome_dismissed))
  if (body.ad_removal_enabled !== undefined) {
    await setSetting('ad_removal_enabled', body.ad_removal_enabled ? 'true' : 'false')
  }
  if (body.ad_original_retention_days !== undefined) {
    await setSetting('ad_original_retention_days', String(retentionDaysOf(body.ad_original_retention_days)))
  }
  if (body.remux_mkv_enabled !== undefined) {
    await setSetting('remux_mkv_enabled', body.remux_mkv_enabled ? 'true' : 'false')
  }
  if (timeZone !== undefined) {
    await setSetting('time_zone', timeZone)
    process.env.TZ = timeZone
    clearGuideCache()
    anchorSeriesRulesQuietly()
  }
  if (body.sync_cron !== undefined) await setSetting('sync_cron', String(body.sync_cron))
  if (body.sync_cron !== undefined || timeZone !== undefined) await startScheduler()
  await rebaseFilePaths()
  res.json({ ok: true, ...(cleared.length ? { cleared } : {}) })
})

const currentRootSettings = async () => ({
  media_root: await getMediaRoot(),
  oneoff_root: await getOneOffRoot(),
  movies_root: await getMoviesRoot(),
  recordings_root: await getRecordingsRoot(),
  tvh_recordings_path: await getTvhRecordingsPath(),
})

const settledBox = (conn) => isFreetvbox(conn, { wait: true })

mountSetupWriteGuard({
  app,
  isBox: settledBox,
  connectionOf: setupConnectionOf({ resolveConnection, bootstrapUrlOf: (raw) => bootstrapUrlFrom(raw) }),
})

const setupWrite = guardedWrite({ write: tvhWrite, isBox: settledBox, resolveConnection: () => resolveConnection() })

app.get('/api/freetvbox', setupCheckLimiter, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  const url = await bootstrapUrlFrom(req.query.url)
  if (!url) return res.json({ box: false, state: 'absent' })
  const conn = await resolveConnection({ url }).catch(() => ({ url, username: '', password: '' }))
  res.json(freetvboxViewOf(await readFreetvbox(conn, { fresh: req.query.fresh === '1' })))
})

app.post('/api/tvh-test', setupCheckLimiter, doubleCsrfProtection, async (req, res) => {
  try {
    const result = await testTvheadendConnection(tvhTestRequestOf(req.body))
    res.json(result)
  } catch (err) {
    const stage = err instanceof TvheadendError ? err.stage : 'unknown'
    const code = err instanceof TvheadendError ? err.code : undefined
    res.status(502).json({ ok: false, error: err.message, stage, code })
  }
})

app.post('/api/tvh-detect', setupCheckLimiter, doubleCsrfProtection, async (req, res) => {
  const result = await detectTvheadendServers({
    hintAddresses: [req.hostname, req.socket.localAddress],
  })
  res.status(result.ok ? 200 : 502).json(result)
})

const bootstrapLimiter = createRateLimiter({ limit: 10 })

const bootstrapHttp = { get: tvhRead, post: setupWrite, verifyLogin: verifyTvheadendLogin }
let bootstrapRun = null

const bootstrapUrlFrom = async (raw) => {
  const url = String(raw ?? (await getSetting('tvh_url')) ?? '').trim().replace(/\/+$/, '')
  return /^https?:\/\/[^\s/]+/i.test(url) ? url : null
}

const bootstrapStore = {
  saveConnection: async ({ url, username, password }) => {
    await setSetting('tvh_url', url)
    await setSetting('tvh_username', username)
    await setSetting('tvh_password', password)
  },
  saveOpenEntryBackup: (backup) => setSetting(OPEN_ENTRY_BACKUP_KEY, JSON.stringify(backup)),
}

const readOpenEntryBackup = async () => {
  const raw = await getSetting(OPEN_ENTRY_BACKUP_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

const bootstrapStatusLimiter = createRateLimiter({ limit: 30 })

app.get('/api/tvh-bootstrap/status', bootstrapStatusLimiter, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  const url = await bootstrapUrlFrom(req.query.url)
  if (!url) return res.status(400).json({ ok: false, error: 'Enter the TVHeadend URL first, like http://192.168.1.10:9981.' })
  const suggestedPrefixes = suggestLanPrefixes()
  if (await settledBox(await resolveConnection({ url }))) {
    return res.json({ ok: true, url, fresh: false, freetvbox: true, reason: 'freetvbox', accessEntries: [], suggestedPrefixes, steps: [], undoAvailable: false })
  }
  try {
    const status = await detectFreshInstance({ http: bootstrapHttp, url })
    res.json({
      ok: true,
      url,
      fresh: status.fresh,
      reason: status.reason,
      accessEntries: status.accessEntries,
      suggestedPrefixes,
      steps: planBootstrap({ lanPrefixes: suggestedPrefixes, adminUsername: 'admin' }).steps,
      undoAvailable: Boolean(await readOpenEntryBackup()),
    })
  } catch (err) {
    res.status(502).json({ ok: false, error: `Freetvarr could not reach TVHeadend at ${url}.` })
  }
})

app.get('/api/tvh-bootstrap/progress', (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json({ running: Boolean(bootstrapRun?.running), steps: bootstrapRun?.steps || [] })
})

app.post('/api/tvh-bootstrap/apply', bootstrapLimiter, doubleCsrfProtection, async (req, res) => {
  const body = req.body || {}
  const url = await bootstrapUrlFrom(body.url)
  if (!url) return res.status(400).json({ ok: false, error: 'Enter the TVHeadend URL first, like http://192.168.1.10:9981.' })
  const input = validateBootstrapInput({
    adminUsername: body.admin_username,
    adminPassword: body.admin_password,
    prefixes: body.prefixes,
  })
  if (input.error) return res.status(400).json({ ok: false, error: input.error })
  if (bootstrapRun?.running) return res.status(409).json({ ok: false, error: 'Freetvarr is already securing TVHeadend.' })
  bootstrapRun = { running: true, steps: [] }
  try {
    const result = await applyBootstrap({
      http: bootstrapHttp,
      store: bootstrapStore,
      url,
      adminUsername: input.adminUsername,
      adminPassword: input.adminPassword,
      prefixes: input.prefixes,
      onProgress: (steps) => { bootstrapRun.steps = steps },
    })
    if (result.ok) {
      console.log(`[tvh-bootstrap] secured ${url}: created ${input.adminUsername} and freetvarr, removed the open entry`)
      return res.json(result)
    }
    console.warn(`[tvh-bootstrap] stopped at ${result.failedStep} for ${url}: ${result.error}`)
    res.status(result.code === 'not-fresh' ? 409 : 502).json({ ...result, ...bootstrapFailure(result) })
  } finally {
    bootstrapRun.running = false
  }
})

app.post('/api/tvh-bootstrap/undo', bootstrapLimiter, doubleCsrfProtection, async (req, res) => {
  const backup = await readOpenEntryBackup()
  if (!backup) return res.status(404).json({ ok: false, error: 'There is no saved open entry to restore.' })
  try {
    const result = await undoBootstrap({ http: bootstrapHttp, conn: await resolveConnection(), backup })
    await db('settings').where({ key: OPEN_ENTRY_BACKUP_KEY }).delete()
    console.log('[tvh-bootstrap] restored the open access entry')
    res.json(result)
  } catch (err) {
    res.status(502).json({ ok: false, error: `TVHeadend did not restore the open entry: ${err.message}` })
  }
})

app.get('/api/tv-login', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json(await readTvLogin())
})

app.post('/api/tv-login', bootstrapLimiter, doubleCsrfProtection, createTvLoginRoute({
  http: bootstrapHttp,
  resolveConnection: () => resolveConnection(),
  readLogin: () => readTvLogin(),
  saveLogin: (login) => Promise.all(Object.entries(TV_LOGIN_KEYS).map(([field, key]) => setSetting(key, login[field]))),
  fallbackPrefix: () => suggestLanPrefixes().join(','),
}))

app.delete('/api/tv-login', bootstrapLimiter, doubleCsrfProtection, deleteTvLoginRoute({
  http: bootstrapHttp,
  resolveConnection: () => resolveConnection(),
  readLogin: () => readTvLogin(),
  clearLogin: () => db('settings').whereIn('key', Object.values(TV_LOGIN_KEYS)).delete(),
}))

const readTvLogin = async () => {
  const entries = await Promise.all(Object.entries(TV_LOGIN_KEYS).map(async ([field, key]) => [field, (await getSetting(key)) || '']))
  const login = Object.fromEntries(entries)
  return login.username && login.authCode ? login : {}
}

const bootstrapFailure = ({ failedStep, code, rolledBack, error: raw }) => {
  const error = String(raw).replace(/HTTP (\d+)/g, 'status $1')
  const unchanged = rolledBack ? ' Freetvarr removed the logins it made, so TVHeadend is as it was.' : ''
  const messages = {
    'check-fresh': code === 'not-fresh'
      ? {
        error: 'TVHeadend already has logins.',
        next: 'Enter the login Freetvarr should use instead.',
      }
      : {
        error: `Freetvarr could not reach TVHeadend (${error}).`,
        next: 'Check the TVHeadend URL, then try again.',
      },
    'create-admin': {
      error: `TVHeadend did not create the admin login (${error}).${unchanged}`,
      next: 'Check that TVHeadend is running, then try again.',
    },
    'create-freetvarr': {
      error: `TVHeadend did not create the freetvarr login (${error}).${unchanged}`,
      next: 'Check that TVHeadend is running, then try again.',
    },
    'verify-freetvarr': {
      error: `TVHeadend did not accept the new freetvarr login.${unchanged}`,
      next: 'Make sure the allowed networks include the address of the Freetvarr host, then try again.',
    },
    'verify-admin': {
      error: `TVHeadend did not accept the new admin login.${unchanged}`,
      next: 'Make sure the allowed networks include the address of the Freetvarr host, then try again.',
    },
    'back-up-open-entry': {
      error: `Freetvarr could not keep a copy of the open entry (${error}).${unchanged}`,
      next: 'Try again.',
    },
    'save-connection': {
      error: `Freetvarr could not save its login (${error}).${unchanged}`,
      next: 'Check that the Freetvarr config folder is writable, then try again.',
    },
    'remove-open-entry': {
      error: 'The new logins work, but TVHeadend kept the open entry.',
      next: 'In TVHeadend, delete the Default access entry under Configuration → Users → Access Entries.',
    },
    'confirm-locked': {
      error: 'The open entry is gone, but TVHeadend still answers without a login.',
      next: 'In TVHeadend, look under Configuration → Users → Access Entries for another entry with username *.',
    },
  }
  return messages[failedStep] || { error, next: 'Try again.' }
}

const setupHttp = { get: tvhRead, post: setupWrite }

const onFreetvbox = () => resolveConnection().then(settledBox).catch(() => false)

const freetvboxStatus = async () => {
  const grid = await tvhRead('channel/grid', { limit: 1 }).catch(() => null)
  return freetvboxSetupStatus({ channels: Number(grid?.total ?? grid?.entries?.length ?? 0) })
}
let setupRun = null

const readChannelSetup = async () => {
  const conn = await resolveConnection()
  const inspection = await inspectSetup({ http: setupHttp, conn })
  const transmitters = inspection.deliverySystem
    ? await listTransmitters({ http: setupHttp, conn, scanType: inspection.deliverySystem.scanType })
    : []
  const suggestion = suggestChannelSetup({ inspection, transmitters, timeZone: currentTimeZone() })
  return { conn, inspection, transmitters, suggestion }
}

app.get('/api/tvh-setup/status', bootstrapStatusLimiter, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (await onFreetvbox()) return res.json(await freetvboxStatus())
  try {
    const { conn, inspection, transmitters, suggestion } = await readChannelSetup()
    res.json({
      ok: true,
      suggestion,
      tuners: inspection.tuners,
      networks: inspection.compatibleNetworks,
      channels: inspection.channels,
      recordingNow: inspection.recordingNow,
      transmitters,
      dockerVm: detectDockerVm(),
      tunerAddress: inspection.tuners.length ? null : await readTunerAddress({ http: setupHttp, conn }).catch(() => null),
      job: setupRun,
    })
  } catch (err) {
    res.status(502).json({ ok: false, error: `Freetvarr could not read TVHeadend (${err.message}).`, job: setupRun })
  }
})

app.get('/api/tvh-setup/progress', (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json(setupRun || { running: false, steps: [], result: null })
})

app.post('/api/tvh-setup/tuner-address', bootstrapLimiter, doubleCsrfProtection, async (req, res) => {
  const body = req.body || {}
  const config = tunerAddressConfig({ address: body.address, hostAddress: body.host_address, dockerVm: detectDockerVm() })
  if (config.error) return res.status(400).json({ ok: false, error: config.error, field: config.field })
  try {
    const conn = await resolveConnection()
    await saveTunerAddress({ http: setupHttp, conn, node: config.node })
    console.log(`[tvh-setup] TVHeadend now looks for a tuner at ${config.node.hdhomerun_ip}`)
    res.json({ ok: true, address: config.node.hdhomerun_ip })
  } catch (err) {
    res.status(502).json({ ok: false, error: `TVHeadend did not save the tuner address (${err.message}).` })
  }
})

app.post('/api/tvh-setup/apply', bootstrapLimiter, doubleCsrfProtection, async (req, res) => {
  if (setupRun?.running) return res.status(409).json({ ok: false, error: 'Freetvarr is already setting up channels.' })
  const body = req.body || {}
  const tunerIds = Array.isArray(body.tuner_ids) ? body.tuner_ids.map(String) : []
  const networkId = body.network_id ? String(body.network_id) : null
  if (!tunerIds.length) return res.status(400).json({ ok: false, error: 'Choose at least one tuner.' })
  const claim = await claimRun({
    getRun: () => setupRun,
    setRun: (run) => { setupRun = run },
    prepare: () => prepareChannelSetup({ transmitterKey: body.transmitter_key, networkId }),
  })
  if (!claim.claimed) return res.status(409).json({ ok: false, error: 'Freetvarr is already setting up channels.' })
  if (claim.refusal) return res.status(claim.refusal.status).json(claim.refusal.body)
  const { setup, transmitter, steps } = claim
  res.status(202).json({ ok: true, steps })
  const result = await applyChannelSetup({
    http: setupHttp,
    conn: setup.conn,
    tunerIds,
    networkId,
    transmitter,
    onProgress: (latest) => { setupRun.steps = latest },
  }).catch((err) => ({ ok: false, failedStep: null, code: null, error: err.message, steps: setupRun.steps }))
  const outcome = result.ok
    ? { ...result, favourites: await defaultFavouritesAfterScan(setup.conn) }
    : { ...result, ...setupFailure({ ...result, transmitter }) }
  if (result.ok) console.log(`[tvh-setup] ${result.mapped.ok} channels added on network ${result.networkId}`)
  else console.warn(`[tvh-setup] stopped at ${result.failedStep}: ${result.error}`)
  setupRun = { running: false, steps: result.steps, result: outcome }
})

const prepareChannelSetup = async ({ transmitterKey, networkId }) => {
  let setup
  try {
    setup = await readChannelSetup()
  } catch (err) {
    return { refusal: { status: 502, body: { ok: false, error: `Freetvarr could not read TVHeadend (${err.message}).` } } }
  }
  const transmitter = setup.transmitters.find((t) => t.key === transmitterKey) || null
  if (!networkId && !transmitter) return { refusal: { status: 400, body: { ok: false, error: 'Choose a transmitter.' } } }
  const steps = planChannelSetup({ networkId }).steps.map((step) => ({ ...step, status: 'pending', detail: null }))
  return { setup, transmitter, steps }
}

const defaultFavouritesAfterScan = async (conn) => {
  try {
    const favourites = await applyDefaultFavourites({
      country: countryForTimeZone(currentTimeZone()),
      listChannels: () => listChannels(conn),
      getChannelPrefs,
      setChannelPrefs,
      getSetting,
      setSetting,
    })
    if (favourites.length) console.log(`[tvh-setup] favourites set to ${favourites.map((f) => f.name).join(', ')}`)
    return favourites
  } catch (err) {
    console.warn(`[tvh-setup] could not set the default favourites: ${err.message}`)
    return []
  }
}

const setupFailure = ({ failedStep, code, error: raw, transmitter }) => {
  const error = String(raw).replace(/HTTP (\d+)/g, 'status $1')
  const from = transmitter ? ` from ${transmitterLabel(transmitter.name)}` : ''
  const messages = {
    'no-tuner': {
      error: 'Freetvarr cannot see the chosen tuner now.',
      next: 'Check that the tuner is on and connected, then press TRY AGAIN.',
    },
    'no-signal': {
      error: `The tuner received no channels${from}.`,
      next: 'Check the antenna cable, check that no other app is using the tuner, and pick the transmitter your antenna points at. Then try again.',
    },
    'scan-timeout': {
      error: 'The channel scan did not finish in 30 minutes.',
      next: 'Check the antenna cable and that the tuner is on, then press TRY AGAIN. If live TV or a recording was using every tuner, wait until one is free.',
    },
    'map-empty': {
      error: 'No channels could be added, because none of them played during the check.',
      next: 'Check the antenna cable, then try again.',
    },
    'map-timeout': {
      error: 'Adding channels did not finish in 20 minutes.',
      next: 'Try again when no tuner is in use.',
    },
  }
  const byStep = {
    network: { error: `TVHeadend did not set up the TV network (${error}).`, next: 'Try again.' },
    tuners: { error: `TVHeadend did not turn on the tuners (${error}).`, next: 'Try again.' },
    recording: {
      error: `The channels are ready, but Freetvarr could not check the recording settings (${error}).`,
      next: 'Continue. The Doctor checks the recording settings later.',
    },
  }
  return messages[code] || byStep[failedStep] || { error, next: 'Try again.' }
}

let guideRun = null

let listingsImport = null

const refreshGuideAfterLinks = () => {
  clearGuideCache()
  setTimeout(clearGuideCache, GUIDE_IMPORT_SETTLE_MS).unref()
}

const refreshGuideWhenListingsArrive = async ({ conn, channelIds }) => {
  clearGuideCache()
  if (!channelIds.length) return
  const run = { channelIds }
  listingsImport = run
  const arrived = await waitForNewListings({ http: setupHttp, conn, channelIds }).catch(() => false)
  if (!arrived) console.warn(`[tvh-guide] new listings did not arrive for ${channelIds.length} channel(s)`)
  if (listingsImport === run) listingsImport = null
  clearGuideCache()
}

const guideFeedRequests = createRequestWatch()

const GUIDE_DIR = path.join(CONFIG_DIR, 'guide')

const LAST_SOURCE_COPY = path.join(GUIDE_DIR, 'last-source.xml.gz')

const guideChannelTriplets = async () => readGuideChannelTriplets({
  http: setupHttp,
  conn: await resolveConnection(),
  listTriplets: listChannelTriplets,
})

const guideWindowStore = createWindowStore()

const guideSources = createGuideSources({
  freeviewAu: createFreeviewAuSource({ onWindow: seedFreeviewWindow, store: guideWindowStore }),
  freeviewNz: createFreeviewNzSource({ onWindow: seedFreeviewWindow, store: guideWindowStore }),
})

const guideSourceHealth = createSourceHealthStore()

const guideMerge = createGuideMerge({
  dir: GUIDE_DIR,
  sources: guideSources,
  timeZone: currentTimeZone,
  sourceUrl: () => getSetting(GUIDE_SOURCE_KEY),
  isServing: async () => (await getSetting(GUIDE_MERGED_FEED_KEY)) === 'on',
  channelTriplets: guideChannelTriplets,
  aliases: createTitleAliases(),
  health: guideSourceHealth,
  listingChoice: () => readListingChoice(getSetting),
  track: activity.track,
})

holdFreeviewPicturesUntil(guideMerge.firstBuild)

const ownGuideFeedUrl = async (conn) => guideFeedUrl({ address: await localAddressToward(conn.url), port: PORT })

const { turnOn: turnOnMergedFeed, restore: restoreMergedFeed, set: setMergedFeed } = createMergedFeedSwitch({
  getSetting,
  setSetting,
  guideMerge,
  isFeedUrl: isGuideFeedUrl,
  mergedKey: GUIDE_MERGED_FEED_KEY,
  sourceKey: GUIDE_SOURCE_KEY,
})

const rollbackRepoint = async (undo) => rollbackGuideRepoint({
  http: setupHttp,
  conn: await resolveConnection(),
  undo,
  restoreMerged: restoreMergedFeed,
})

const earlierSourceUrl = async () => {
  const [plan, saved] = await Promise.all([guideMerge.planNow(), getSetting(GUIDE_SOURCE_KEY)])
  const secondary = plan?.secondary
  if (!secondary) return null
  if (saved && secondary.source.regionOfUrl(saved)) return saved
  return secondary.source.feeds.find((feed) => feed.region === secondary.region)?.url ?? null
}

const guideSourceService = createGuideSourceService({
  getSetting,
  setSetting,
  guideMerge,
  rankedSources: () => guideSources.forCountry(countryForTimeZone(currentTimeZone())),
  health: guideSourceHealth,
  suggestions: () => suggestionsOf({ country: countryForTimeZone(currentTimeZone()), timeZone: currentTimeZone() }),
  broadcastGuide: async () => broadcastGuideHealthOf({ guide: await getGuideSnapshot() }),
  inspect: async () => inspectGuide({ http: setupHttp, conn: await resolveConnection() }),
  onFreetvbox,
  feedUrl: async () => ownGuideFeedUrl(await resolveConnection()),
  isFeedUrl: isGuideFeedUrl,
  rollbackRepoint,
  otherBusy: () => Boolean(guideRun?.running),
  plannedSteps: () => planGuideRepoint().steps,
  plannedUnmergeSteps: () => planGuideUnmerge().steps,
  unmergeTargetFor: async ({ record, view }) => {
    const conn = await resolveConnection()
    const grabber = (await inspectGuide({ http: setupHttp, conn })).module
    if (record) return unmergeTargetOf({ record, grabber })
    const sourceUrl = await earlierSourceUrl()
    if (!sourceUrl) return null
    const shifts = await readTimeshifts({ http: setupHttp, conn, feedChannels: await fetchFeedChannels(sourceUrl) })
    const feedUrl = isGuideFeedUrl(view.repoint.grabberUrl) ? view.repoint.grabberUrl : view.repoint.feedUrl
    return unmergeTargetOf({ grabber, feedUrl, sourceUrl, shifted: shifts.length > 0 })
  },
  applyUnmerge: async ({ target, journal, onProgress }) => {
    const conn = await resolveConnection()
    const result = await applyGuideUnmerge({
      http: setupHttp,
      conn,
      target,
      primaryPrefix: (await guideMerge.planNow())?.primary?.source.channelIdPrefix ?? 'freeview',
      setMerged: setMergedFeed,
      restoreMerged: restoreMergedFeed,
      isFeedUrl: isGuideFeedUrl,
      waitForRequest: guideFeedRequests.waitSince,
      journal,
      onProgress,
    })
    if (result.ok) refreshGuideAfterLinks()
    if (result.ok) console.log(`[guide-sources] TVHeadend reads ${result.grabberUrl} again; the merged guide is off`)
    else console.warn(`[guide-sources] stopping the merged guide stopped at ${result.failedStep}: ${result.error}`)
    return result
  },
  applyRepoint: async ({ feedUrl, journal, onProgress }) => {
    const conn = await resolveConnection()
    const result = await applyGuideRepoint({
      http: setupHttp,
      conn,
      feedUrl,
      primaryPrefix: (await guideMerge.planNow())?.primary?.source.channelIdPrefix ?? 'freeview',
      turnOnMerged: turnOnMergedFeed,
      restoreMerged: restoreMergedFeed,
      waitForRequest: guideFeedRequests.waitSince,
      listTriplets: listChannelTriplets,
      journal,
      onProgress,
    })
    if (result.ok) refreshGuideAfterLinks()
    if (result.ok) console.log(`[guide-sources] TVHeadend reads the merged guide at ${feedUrl}; ${result.programmes} programmes`)
    else console.warn(`[guide-sources] the guide change stopped at ${result.failedStep}: ${result.error}`)
    return result
  },
})

mountGuideSourceRoutes({
  app,
  csrf: doubleCsrfProtection,
  readLimiter: bootstrapStatusLimiter,
  writeLimiter: bootstrapLimiter,
  service: guideSourceService,
  onError: epgError,
})

const guideFeedLimiter = createRateLimiter({ limit: 10 })

app.get(GUIDE_FEED_PATH, guideFeedLimiter, async (req, res) => {
  const [sourceUrl, mergedPath] = await Promise.all([getSetting(GUIDE_SOURCE_KEY), guideMerge.servablePath()])
  if (!sourceUrl && !mergedPath) return res.status(404).type('text/plain').send('Freetvarr has no guide address yet.')
  try {
    await serveGuideFeed({ mergedPath, sourceUrl, lastSourcePath: LAST_SOURCE_COPY, res, planShifts: timeshiftsForFeed })
    noteServedFeed({ res, watch: guideFeedRequests })
  } catch (err) {
    console.warn(`[guide-feed] could not serve the guide from ${sourceUrl}: ${err.message}`)
    if (res.headersSent) return res.destroy()
    res.status(502).type('text/plain').send(`Freetvarr could not download the guide (${err.message}).`)
  }
})

const timeshiftsForFeed = async (feedChannels) => {
  try {
    return await readTimeshifts({ http: setupHttp, conn: await resolveConnection(), feedChannels })
  } catch (err) {
    console.warn(`[guide-feed] serving the guide without +1 channels: ${err.message}`)
    return []
  }
}

const prepareGuideSetup = async () => {
  try {
    const conn = await resolveConnection()
    return { conn, steps: planGuideSetup().steps.map((step) => ({ ...step, status: 'pending', detail: null })) }
  } catch (err) {
    return { refusal: { status: 502, body: { ok: false, error: `Freetvarr could not read TVHeadend (${err.message}).` } } }
  }
}

const shiftedFeedFor = async (conn) => {
  try {
    return {
      url: await ownGuideFeedUrl(conn),
      useSource: (url) => setSetting(GUIDE_SOURCE_KEY, url),
      waitForRequest: guideFeedRequests.waitSince,
    }
  } catch (err) {
    console.warn(`[tvh-guide] +1 channels get no guide: Freetvarr found no address TVHeadend can reach (${err.message})`)
    return null
  }
}

const withGuideSource = async (inspection) => {
  if (!isGuideFeedUrl(inspection.module?.url)) return inspection
  const source = await getSetting(GUIDE_SOURCE_KEY)
  return source ? { ...inspection, module: { ...inspection.module, url: source } } : inspection
}

app.get('/api/tvh-guide/status', bootstrapStatusLimiter, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (await onFreetvbox()) return res.json(await freetvboxStatus())
  try {
    const inspection = await withGuideSource(await inspectGuide({ http: setupHttp, conn: await resolveConnection() }))
    res.json({ ok: true, suggestion: suggestGuide({ inspection, timeZone: currentTimeZone() }), job: guideRun })
  } catch (err) {
    res.status(502).json({ ok: false, error: `Freetvarr could not read TVHeadend (${err.message}).`, job: guideRun })
  }
})

app.get('/api/tvh-guide/progress', (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json(guideRun || { running: false, steps: [], result: null })
})

app.post('/api/tvh-guide/apply', bootstrapLimiter, doubleCsrfProtection, async (req, res) => {
  if (guideRun?.running || guideSourceService.busy()) return res.status(409).json({ ok: false, error: 'Freetvarr is already setting up the guide.' })
  const url = String(req.body?.url ?? '').trim()
  if (!/^https?:\/\/[^\s]+$/i.test(url)) {
    return res.status(400).json({ ok: false, error: 'Enter a guide address that starts with http:// or https://.' })
  }
  const claim = await claimRun({
    getRun: () => guideRun,
    setRun: (run) => { guideRun = run },
    prepare: prepareGuideSetup,
  })
  if (!claim.claimed) return res.status(409).json({ ok: false, error: 'Freetvarr is already setting up the guide.' })
  if (claim.refusal) return res.status(claim.refusal.status).json(claim.refusal.body)
  const { conn, steps } = claim
  res.status(202).json({ ok: true, steps })
  const result = await applyGuideSetup({
    http: setupHttp,
    conn,
    url,
    shiftedFeed: await shiftedFeedFor(conn),
    onProgress: (latest) => { guideRun.steps = latest },
  }).catch((err) => ({ ok: false, failedStep: null, code: null, error: err.message, steps: guideRun.steps }))
  if (result.ok) refreshGuideAfterLinks()
  if (result.ok) guideMerge.requestBuild()
  if (result.ok) console.log(`[tvh-guide] ${result.grabberUrl}: ${result.linked} of ${result.total} channels have a guide`)
  else console.warn(`[tvh-guide] stopped at ${result.failedStep}: ${result.error}`)
  guideRun = { running: false, steps: result.steps, result: result.ok ? result : { ...result, ...guideFailure(result) } }
})

app.get('/api/tvh-guide/links', bootstrapStatusLimiter, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (await onFreetvbox()) return res.json({ ok: true, freetvbox: true, ready: false, channels: [], options: [] })
  try {
    const links = await readGuideLinks({ http: setupHttp, conn: await resolveConnection() })
    res.json({ ok: true, ready: links.options.length > 0, ...links })
  } catch (err) {
    res.status(502).json({ ok: false, error: `Freetvarr could not read TVHeadend (${err.message}).` })
  }
})

app.post('/api/tvh-guide/links', bootstrapLimiter, doubleCsrfProtection, async (req, res) => {
  const links = (Array.isArray(req.body?.links) ? req.body.links : [])
    .map((l) => ({ channelId: String(l?.channel_id || ''), guideId: String(l?.guide_id || '') }))
    .filter((l) => l.channelId)
  if (!links.length) return res.json({ ok: true, linked: 0, saved: 0 })
  try {
    const conn = await resolveConnection()
    const result = await linkChannelsByHand({ http: setupHttp, conn, links })
    if (result.saved) refreshGuideWhenListingsArrive({ conn, channelIds: result.loading })
    if (guideRun?.result?.ok) {
      const done = new Set(links.filter((l) => l.guideId).map((l) => l.channelId))
      const unmatched = guideRun.result.unmatched.filter((c) => !done.has(c.id))
      guideRun.result = { ...guideRun.result, unmatched, linked: guideRun.result.linked + result.linked }
    }
    res.json({ ok: true, ...result })
  } catch (err) {
    res.status(502).json({ ok: false, error: `TVHeadend did not save the guide links (${err.message}).` })
  }
})

const guideFailure = ({ code, error }) => ({
  'no-grabber': {
    error: 'This TVHeadend cannot download a guide from an address.',
    next: 'Use the guide that comes with the broadcast, or set up a guide in TVHeadend.',
  },
  'feed-unreachable': {
    error: `${error} Your TV still works; recording by show needs the guide.`,
    next: 'Check the guide address, then try again.',
  },
  'feed-empty': {
    error: 'The guide address returned no channels.',
    next: 'Check the guide address, then try again.',
  },
  'download-timeout': {
    error: 'TVHeadend did not finish loading the guide in 5 minutes.',
    next: 'Try again. If it still fails, check that TVHeadend can reach the guide address.',
  },
})[code] || { error, next: 'Try again.' }

app.post('/api/plex-detect-token', doubleCsrfProtection, async (req, res) => {
  const result = await detectPlexTokenFromPreferences()
  res.status(result.ok ? 200 : 502).json(result)
})

app.post('/api/reset', syncLimiter, doubleCsrfProtection, async (req, res) => {
  if (!isResetConfirmed(req.body)) return res.status(400).json({ error: RESET_REFUSED_MESSAGE })
  if (getActiveSyncId()) {
    return res.status(409).json({ error: 'Freetvarr cannot reset while a sync is running.' })
  }
  await seenHosts.forget()
  await resetFreetvarrData(db)
  await loadHostCheck()
  try {
    await startScheduler()
  } catch (err) {
    console.warn('[reset] scheduler restart failed:', err.message)
  }
  res.json({ ok: true })
})

app.post('/api/discover-plex', setupCheckLimiter, doubleCsrfProtection, async (req, res) => {
  try {
    const servers = await discoverLocalPlexServers()
    res.json({ servers })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

app.post('/api/plex-sections', doubleCsrfProtection, async (req, res) => {
  const { plex_url, plex_token } = req.body || {}
  try {
    const sections = await listPlexSections({
      url: plex_url ? String(plex_url).trim() : undefined,
      token: plex_token ? String(plex_token) : undefined,
    })
    res.json({ sections })
  } catch (err) {
    res.status(502).json({ error: err.message })
  }
})

app.post('/api/plex-libraries', doubleCsrfProtection, async (req, res) => {
  try {
    const connection = plexConnectionFrom(req.body)
    const [sections, tv, oneoff, movies] = await Promise.all([
      listPlexSections(connection),
      getMediaRoot(),
      getOneOffRoot(),
      getMoviesRoot(),
    ])
    res.json({ libraries: planPlexLibraries({ sections, roots: { tv, oneoff, movies } }) })
  } catch (err) {
    res.status(502).json({ error: err.message })
  }
})

app.post('/api/plex-libraries/create', setupCheckLimiter, doubleCsrfProtection, async (req, res) => {
  const libraries = Array.isArray(req.body?.libraries) ? req.body.libraries : []
  if (!libraries.length) return res.status(400).json({ error: 'libraries is required' })
  try {
    const results = await createPlexLibraries({ ...plexConnectionFrom(req.body), libraries })
    const selected = {}
    for (const { kind, key } of results) {
      if (!key || !PLEX_SECTION_SETTINGS[kind]) continue
      await setSetting(PLEX_SECTION_SETTINGS[kind], key)
      selected[kind] = key
    }
    res.json({ results, selected })
  } catch (err) {
    res.status(502).json({ error: err.message })
  }
})

const plexConnectionFrom = (body = {}) => ({
  url: body.plex_url ? String(body.plex_url).trim() : undefined,
  token: body.plex_token ? String(body.plex_token) : undefined,
})

const PLEX_SECTION_SETTINGS = {
  tv: 'plex_tv_section_id',
  oneoff: 'plex_oneoff_section_id',
  movies: 'plex_movies_section_id',
}

app.post('/api/plex-refresh', doubleCsrfProtection, async (req, res) => {
  const { plex_url, plex_token, plex_tv_section_id } = req.body || {}
  const result = await notifyPlexSectionRefresh({
    url: plex_url ? String(plex_url).trim() : undefined,
    token: plex_token ? String(plex_token) : undefined,
    sectionId: plex_tv_section_id ? String(plex_tv_section_id).trim() : undefined,
  })
  res.json(result)
})

app.use(await webAssets({
  webRoot: WEB_ROOT,
  build: BUILD_ID,
  nodeModules: path.join(__dirname, '..', 'node_modules'),
  pageHealth: pageHealthOf,
  pageTimeZone: currentTimeZone,
  pageGuideNotice: () => guideSourceService.cachedNotice(),
  pageSeriesNotices: async () => ({ notices: await listTitleNotices(), warnings: await listHomeWarnings() }),
}))

// Terminal error handler: return the message only, never a stack trace, and never
// fall through to Express' development-mode handler (which leaks node_modules paths
// and dependency versions when NODE_ENV isn't 'production').
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err)
  const status = err.statusCode || err.status || 500
  res.status(status).json({ error: err.message || 'internal error' })
})

const placeholderErrorOf = ({ outcome, oneOffRoot }) => (outcome === FOLDER_UNWRITABLE
  ? `Freetvarr cannot write to ${oneOffRoot}. Freetvarr runs as uid ${process.getuid?.() ?? 'unknown'}; set PUID and PGID in .env to the user and group that own the folder, then recreate the Freetvarr container.`
  : `${oneOffRoot} is not there. Check the one-off folder in Settings.`)

const closeSyncsLeftByRestart = async () => {
  try {
    const stopped = await reconcileInterruptedSyncs()
    if (stopped.length) console.log(`[sync] marked ${stopped.length} sync(s) as stopped by a restart`)
    return stopped
  } catch (err) {
    console.error('[sync] failed to reconcile interrupted syncs:', err.message)
    return []
  }
}

const syncsStoppedByRestart = await closeSyncsLeftByRestart()

const server = app.listen(PORT, async () => {
  console.log(`freetvarr listening on http://0.0.0.0:${PORT}`)
  loopMonitor.start()
  activity.useStore(createJobRunStore()).catch((err) => console.warn(`[activity] could not load failed runs: ${err.message}`))
  scheduleDoctorChecks({ run: () => getDoctorReport({ fresh: true, deps: liveDoctorDeps }) })
  liveMeasure = startLiveMeasure()
  await fs.rm(LIVE_ROOT, { recursive: true, force: true }).catch(() => {})
  try {
    await keepOneOffFolder(await getOneOffRoot())
    const moved = await rebaseFilePaths()
    if (moved) console.log(`[sync] moved ${moved} recording path(s) to the new media folders`)
    sweepLibraryStates().catch((err) => console.warn(`[sync] library check: ${err.message}`))
    shrinkStoredArtwork().then((n) => n && console.log(`[artwork] shrank ${n} saved image(s)`)).catch(() => {})
    prepareThumbnailCache()
    imageFocus.startRefresh()
  } catch (err) {
    console.error('[sync] failed to reconcile recording paths:', err.message)
  }
  try {
    await recoverInterruptedCuts()
    await resetInterruptedScans()
    await resetInterruptedRemuxes({ protectedRoots: [await getRecordingsRoot()] })
  } catch (err) {
    console.error('[ads] failed to reconcile interrupted ad processing:', err.message)
  }
  keepGuideWarm()
  getHealthSummary().catch((err) => console.warn(`[health] warm-up: ${err.message}`))
  watchPendingSkips()
  watchSeriesTitleVariants()
  watchGuidePictures()
  await fs.mkdir(GUIDE_DIR, { recursive: true }).catch((err) => console.warn(`[guide-merge] cannot make ${GUIDE_DIR}: ${err.message}`))
  guideMerge.start()
  unlessFreetvbox({ isBox: settledBox, resolveConnection: () => resolveConnection(), run: () => guideSourceService.recover() })
    .then((run) => { if (run) console.warn(`[guide-sources] put back the guide change that a restart stopped: ${run.result.error}`) })
    .catch((err) => console.warn(`[guide-sources] could not check for a stopped guide change: ${err.message}`))
  homeHero.start()
  onSyncFinished(() => homeHero.invalidate())
  regroupTitleVariantsQuietly()
  anchorSeriesRulesQuietly()
  onSyncFinished(() => anchorSeriesRulesQuietly())
  onSyncFinished(() => reclassifyLibrary('sync'))
  setTimeout(() => runReclassificationOnce()
    .catch((err) => console.warn(`[library] folder sort failed: ${err.message}`)), RECLASSIFY_STARTUP_DELAY_MS).unref()
  onSyncFinished(() => plexWatchSync.request({ trigger: 'sync' }))
  onSyncFinished(() => applyInProgressPositions({ watchedAtFor: watchedAtAfterPosition })
    .catch((err) => console.warn(`[positions] failed to apply in-progress positions: ${err.message}`)))
  onForYouResult(() => homeHero.invalidate())
  watchArtWarmTriggers()
  startUserEvents().catch((err) => console.warn(`[events] failed to start: ${err.message}`))
  try {
    await startScheduler()
  } catch (err) {
    console.error('[scheduler] failed to start:', err.message)
  }
  cancelRestartSync = scheduleRestartSync({
    stopped: syncsStoppedByRestart,
    syncedSinceBoot: hasSyncStartedSinceBoot,
    scheduledSyncsOn,
    nextRunAt: getSchedulerNextRun,
    startSync,
    noteRanAgain: noteSyncRanAgain,
  })
  startAutoImport()
})

const watchArtWarmTriggers = () => {
  visitPattern.ready()
  onForYouResult((result) => artWarmer.noteForYou(forYouUrlsOf(result)))
  onGuideLoaded(() => artWarmer.request('guide'))
  onSyncFinished(() => refreshLibraryKindsThen(() => artWarmer.request('sync')))
  activity.subscribe((run) => {
    if (run.kind === 'plex-watch' && run.state === 'done') refreshLibraryKindsThen(() => artWarmer.request('plex-scan'))
  })
  stopArtWarmSchedule = startWarmSchedule({ request: artWarmer.request, nextWindowAt: visitPattern.nextWindowAt })
}

const refreshLibraryKindsThen = (next) => refreshLibraryTitleKinds()
  .catch((err) => console.warn(`[title-kinds] library kinds: ${err.message}`))
  .finally(next)

let stopArtWarmSchedule = () => {}

let stopAutoImport = () => {}

let cancelRestartSync = () => {}

const startAutoImport = () => {
  const autoImport = createAutoImport({
    isEnabled: scheduledSyncsOn,
    runSync: () => startSync({ trigger: 'recording-finished' }),
    isSyncRunning: () => getActiveSyncId() != null,
    onSyncFinished,
  })
  const stopNoting = onRecordingFinished(() => autoImport.noteFinished())
  const stopWatching = watchForFinishedRecordings({ isEnabled: scheduledSyncsOn, poll: () => measureJob('recording-now-poll', () => getRecordingNow()) })
  stopAutoImport = () => {
    stopWatching()
    stopNoting()
    autoImport.stop()
  }
}

const liveReaper = setInterval(() => {
  measureJob('live-reaper', () => liveSessions.tick()).catch((err) => console.error('[live] reaper failed:', err.message))
  measureJob('play-reaper', () => playbackSessions.tick()).catch((err) => console.error('[play] reaper failed:', err.message))
}, LIVE_REAPER_MS)

const shutdown = async () => {
  cancelRestartSync()
  stopScheduler()
  stopAutoImport()
  stopArtWarmSchedule()
  liveMeasure.stop()
  artWarmer.stop()
  clearInterval(liveReaper)
  loopMonitor.stop()
  await liveSessions.stopAll().catch(() => {})
  await playbackSessions.stopAll().catch(() => {})
  await stopUserEvents().catch(() => {})
  await seenHosts.flush()
  server.close()
  await db.destroy()
  process.exit(0)
}

// Express 4 does not route rejections from async route handlers to the error
// middleware, so a bare `await db(...)` that rejects surfaces here. Log and keep
// the daemon alive rather than letting Node's default terminate it mid-sync.
process.on('unhandledRejection', (reason) => {
  console.error('[server] unhandled rejection:', reason instanceof Error ? reason.stack : reason)
})

process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
