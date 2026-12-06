import { createHash } from 'node:crypto'
import sharp from 'sharp'

import { createAiringMemory } from './airing-memory.js'
import { db } from './db.js'
import { newPictureStamp } from './programme-stamps.js'
import { GATE_RULE_VERSION, OK_VERDICT, WEAK_VERDICT } from './picture-gate.js'
import { isLandscapeSize } from './image-thumbnails.js'
import { showTitleKey } from './show-artwork.js'
import { POSTER_SHAPE, isPortraitSize } from './show-poster.js'
import { showKeyOf } from './web/show-key.js'
import { MOVIE_KIND, ONE_OFF_KIND, SERIES_KIND, TITLE_KINDS, decideTitleKind, kindHintFrom, requestKindOf } from './title-kinds.js'

export { MOVIE_KIND, ONE_OFF_KIND, SERIES_KIND, TITLE_KINDS, kindHintFrom }
export const LANDSCAPE_SHAPE = 'landscape'
export const FINAL_STAGE = 'none'
export const WEAK_STAGE = 'weak'
export const MISS_STAGES = ['derived', WEAK_STAGE, FINAL_STAGE]

export const YEAR_MATCHED_STAGE = 'year-matched'

export const TITLE_CHAINS = {
  [MOVIE_KIND]: ['choice', 'plex', YEAR_MATCHED_STAGE, 'recording', 'guide', 'online', 'derived', 'frame', 'derived', FINAL_STAGE],
  [SERIES_KIND]: ['choice', 'plex', 'recording', 'guide', 'online', 'derived', 'frame', 'derived', FINAL_STAGE],
  [ONE_OFF_KIND]: ['choice', 'plex', 'recording', 'guide', 'frame', 'online', 'derived', FINAL_STAGE],
}
export const EPISODE_CHAIN = ['episode', 'title', 'frame', FINAL_STAGE]
export const EPISODE_FRAME_FIRST_CHAIN = ['episode', 'frame', 'title', FINAL_STAGE]
export const SERIES_PICTURE_FIRST = 'series'
export const EPISODE_FRAME_FIRST = 'frame'
export const STILLS_OFF = 'off'
export const EPISODE_PICTURE_ORDERS = [STILLS_OFF, SERIES_PICTURE_FIRST, EPISODE_FRAME_FIRST]
export const EPISODE_NO_FRAME_CHAIN = ['episode', 'title', FINAL_STAGE]

export const episodePictureOrderFrom = (value) => (EPISODE_PICTURE_ORDERS.includes(value) ? value : SERIES_PICTURE_FIRST)

export const stillsAllowed = (order) => order !== STILLS_OFF

const EPISODE_CHAINS_BY_ORDER = {
  [STILLS_OFF]: EPISODE_NO_FRAME_CHAIN,
  [SERIES_PICTURE_FIRST]: EPISODE_CHAIN,
  [EPISODE_FRAME_FIRST]: EPISODE_FRAME_FIRST_CHAIN,
}

export const GUIDE_ONLY_CHAIN = ['own', 'saved', 'same-title', 'freeview', 'title', FINAL_STAGE]
export const FREEVIEW_FIRST_GUIDE_CHAIN = ['freeview', 'freeview-title', 'own', 'saved', 'same-title', 'title', FINAL_STAGE]
export const FILM_GUIDE_ONLY_CHAIN = [YEAR_MATCHED_STAGE, ...GUIDE_ONLY_CHAIN]
export const FILM_FREEVIEW_FIRST_GUIDE_CHAIN = [YEAR_MATCHED_STAGE, ...FREEVIEW_FIRST_GUIDE_CHAIN]

export const freeviewAiringOriginsOf = ({ episode = [], show = [] }) => [...new Set([...episode, ...show].filter(Boolean))]

export const RECORDING_SAVE_CHAIN = ['freeview-episode', 'own', 'freeview-show', 'freeview-title', 'saved', FINAL_STAGE]
export const FILM_RECORDING_SAVE_CHAIN = [YEAR_MATCHED_STAGE, ...RECORDING_SAVE_CHAIN]

export const recordingSaveChainOf = (kind) => (kind === MOVIE_KIND ? FILM_RECORDING_SAVE_CHAIN : RECORDING_SAVE_CHAIN)

export const programmeWarmOriginsOf = ({ freeview = [], freeviewTitle = null, own = null, ownCopy = null, titleCopy = null, sameTitle = [] }) => {
  const guide = own ? [own, ownCopy] : [titleCopy, ...sameTitle]
  const fallbacks = freeview.length || freeviewTitle ? [own, ownCopy, titleCopy, ...sameTitle] : guide
  return [...new Set([...freeview, freeviewTitle, ...fallbacks].filter(Boolean))]
}

export const guideSourcesOf = ({ saved = [], live = [] }) => [...new Set([saved, live].flat().filter(Boolean))]

export const chainOf = ({ kind, recordingId = null, eventId = null, episodeOrder = SERIES_PICTURE_FIRST, freeviewFirst = false }) => {
  if (recordingId != null) return recordingChainOf({ isFilm: kind === MOVIE_KIND, episodeOrder })
  if (eventId != null) return airingChainOf({ isFilm: kind === MOVIE_KIND, freeviewFirst })
  return TITLE_CHAINS[kind] ?? TITLE_CHAINS[SERIES_KIND]
}

const recordingChainOf = ({ isFilm, episodeOrder }) => {
  const chain = EPISODE_CHAINS_BY_ORDER[episodeOrder] ?? EPISODE_CHAIN
  return isFilm ? [YEAR_MATCHED_STAGE, ...chain] : chain
}

const airingChainOf = ({ isFilm, freeviewFirst }) => {
  if (isFilm) return freeviewFirst ? FILM_FREEVIEW_FIRST_GUIDE_CHAIN : FILM_GUIDE_ONLY_CHAIN
  return freeviewFirst ? FREEVIEW_FIRST_GUIDE_CHAIN : GUIDE_ONLY_CHAIN
}

export const canonicalKindOf = ({ libraryKinds = [], override = null, guideKind = null, hint = null }) => {
  const evidence = { override, library: libraryKinds, guide: guideKind ? { kind: guideKind, seen: [guideKind] } : null, hint }
  const decided = decideTitleKind(evidence)
  return requestKindOf({ row: decided && { ...decided, evidence }, hint }) ?? SERIES_KIND
}

export const storedKindOf = ({ row, hint = null }) => requestKindOf({ row, hint }) ?? SERIES_KIND

export const guideKindsOf = (programmes = []) => {
  const countsByKey = new Map()
  for (const programme of programmes) {
    const key = showTitleKey(programme?.title)
    if (!key || !TITLE_KINDS.includes(programme.kind)) continue
    const counts = countsByKey.get(key) ?? { [MOVIE_KIND]: 0, [SERIES_KIND]: 0, [ONE_OFF_KIND]: 0 }
    counts[programme.kind] += 1
    countsByKey.set(key, counts)
  }
  return new Map([...countsByKey].map(([key, counts]) => [key, guideKindOfCounts(counts)]))
}

export const isGuessedFilmKind = ({ libraryKinds = [], override = null }) =>
  !libraryKinds.includes(MOVIE_KIND) && override !== MOVIE_OVERRIDE

export const onlineArtworkOf = async ({ kind, lookUpFilm, lookUpSeries, isGuessedFilm }) => {
  if (kind !== MOVIE_KIND) return lookUpSeries()
  const film = await lookUpFilm()
  if (film?.sources?.length || film?.pending || film?.off) return film
  if (!(await isGuessedFilm())) return film
  return film?.settled ? lookUpSeries() : UNSETTLED_FILM_LOOKUP
}

export const resolutionKeyOf = ({ titleKey, kind, shape }) => `${kind}|${shape}|${titleKey}`

export const createArtResolver = ({
  stages = {},
  kindOf = async ({ hint }) => kindHintFrom(hint) ?? SERIES_KIND,
  loadImage,
  sizeOf = imageSizeOf,
  settingsKeyOf = async () => '',
  ruleVersion = GATE_RULE_VERSION,
  store = databaseStore,
  now = Date.now,
  budgetMs = RESOLVE_BUDGET_MS,
  outerBudgetMs = OUTER_BUDGET_MS,
  minWidths = MIN_WIDTHS,
  hitRecheckMs = HIT_RECHECK_MS,
  missRetryMs = MISS_RETRY_MS,
  errorRetryMs = ERROR_RETRY_MS,
  onResolved = () => {},
  onMarkedDue = (changes) => changes.forEach(onResolved),
  followUpDelaysMs = FOLLOW_UP_DELAYS_MS,
  followUpBudgetMs = FOLLOW_UP_BUDGET_MS,
  airingMemory = createAiringMemory(),
  airingSkipRetryMs = AIRING_SKIP_RETRY_MS,
  verdictOf = async () => OK_VERDICT,
}) => {
  const inflight = new Map()
  const followUps = new Map()
  const answeredPending = new Map()

  const resolve = async ({ title, kind: hint = null, shape = null, recordingId = null, eventId = null, ...extra }) => {
    const kind = await kindOf({ title, hint })
    const ctx = {
      ...extra,
      title,
      titleKey: showTitleKey(title),
      kind,
      shape: shape === POSTER_SHAPE ? POSTER_SHAPE : LANDSCAPE_SHAPE,
      recordingId,
      eventId,
    }
    const isTitleRequest = recordingId == null && eventId == null
    const result = isTitleRequest ? await resolveTitle(ctx) : await resolveOuter(ctx)
    return { ...result, kind }
  }

  const resolveTitle = async (ctx) => {
    const result = await resolveTitleOnce({ ctx, budget: budgetMs })
    if (result.pending) followUp({ key: resolutionKeyOf(ctx), run: () => resolveTitleOnce({ ctx, budget: followUpBudgetMs }) })
    return result
  }

  const resolveOuter = async (ctx) => {
    const run = (budget) => settleAnswer({ ctx, key: outerKeyOf(ctx), result: outerAnswerOf({ ctx, budget }) })
    const result = await run(outerBudgetMs)
    if (result.pending || result.provisional) followUp({ key: outerKeyOf(ctx), run: () => run(followUpBudgetMs) })
    return result
  }

  const outerAnswerOf = ({ ctx, budget }) => (ctx.eventId != null
    ? runAiringChain({ ctx, budget })
    : runOuterChain({ chain: chainOf(ctx), ctx, budget }))

  const runAiringChain = async ({ ctx, budget }) => {
    const chain = chainOf(ctx)
    const deadline = now() + budget
    const found = {}
    const fingerprintUpTo = async (depth) => {
      const stages = chain.slice(0, depth)
      for (const stage of stages) found[stage] ??= await stageWithin({ stage, ctx, deadline })
      if (stages.some((stage) => found[stage].pending)) return null
      return airingFingerprintOf({ ruleVersion, chain, ctx, found: stages.map((stage) => [stage, found[stage].sources]) })
    }
    const key = outerKeyOf(ctx)
    const remembered = airingMemory.recall(key)
    const current = remembered && (remembered.answer.retryAt ?? Infinity) > now()
    const matches = current && await fingerprintUpTo(remembered.answer.depth) === remembered.fingerprint
    const recalled = matches ? await stillValidAnswer(remembered.answer) : null
    if (recalled?.result) return { ...recalled.result, remembered: true }
    const rememberOuter = async ({ skippedSome, ...answer }) => {
      const fingerprint = await fingerprintUpTo(answer.depth)
      const retryAt = skippedSome ? now() + airingSkipRetryMs : null
      if (fingerprint) airingMemory.remember({ key, fingerprint, showKey: showKeyOf(ctx.title), answer: { ...answer, retryAt } })
    }
    return runOuterChain({ chain, ctx, deadline, load: ctx.load ?? loadImage, found, recalled, rememberOuter })
  }

  const stillValidAnswer = async (answer) => {
    const picture = answer?.result ?? answer?.titleCard
    if (!picture) return answer
    const expected = answer.result ? OK_VERDICT : WEAK_VERDICT
    return await verdictOf(picture.origin).catch(() => null) === expected ? answer : null
  }

  const forgetAiring = (eventId) => airingMemory.forget(outerKeyOf({ eventId }))

  const resolveRecordingPicture = async ({ title, kind: hint = null, budget = followUpBudgetMs, load = loadImage, ...extra }) => {
    const kind = await kindOf({ title, hint }).catch(() => null)
    return runOuterChain({
      chain: recordingSaveChainOf(kind),
      ctx: { ...extra, title, kind, titleKey: showTitleKey(title), shape: LANDSCAPE_SHAPE },
      budget,
      load,
    })
  }

  const resolveTitleOnce = ({ ctx, budget }) =>
    settleAnswer({ ctx, key: resolutionKeyOf(ctx), result: resolveTitleWithin({ ctx, budget }) })

  const settleAnswer = async ({ ctx, key, result }) => {
    const answer = await result
    if (answer.pending || answer.provisional) {
      rememberPendingAnswer(key)
      return answer
    }
    if (answeredPending.delete(key) && answer.origin) {
      onResolved({ key: showKeyOf(ctx.title), kind: stampKindOf(ctx.shape), stamp: null })
    }
    return answer
  }

  const rememberPendingAnswer = (key) => {
    answeredPending.delete(key)
    answeredPending.set(key, true)
    if (answeredPending.size > MAX_PENDING_ANSWERS) answeredPending.delete(answeredPending.keys().next().value)
  }

  const followUp = ({ key, run }) => {
    if (followUps.has(key) || !followUpDelaysMs.length) return
    const attempt = (index) => {
      const timer = setTimeout(async () => {
        const result = await run().catch(() => PENDING_RESULT)
        if ((result.pending || result.provisional) && index + 1 < followUpDelaysMs.length) return attempt(index + 1)
        followUps.delete(key)
      }, followUpDelaysMs[index])
      timer.unref?.()
      followUps.set(key, timer)
    }
    attempt(0)
  }

  const resolveTitleWithin = async ({ ctx, budget }) => {
    if (!ctx.titleKey) return FINAL_RESULT
    const deadline = now() + budget
    const chosen = await stageWithin({ stage: 'choice', ctx, deadline })
    if (chosen.sources[0]) return { stage: 'choice', origin: chosen.sources[0], transform: chosenTransformOf(ctx.shape), pending: false }
    const local = await localEvidenceOf({ ctx, deadline })
    if (local.pending) return PENDING_RESULT
    const fingerprint = fingerprintOf({ ctx, local, ruleVersion, settingsKey: await settingsKeyOf(ctx).catch(() => '') })
    const key = resolutionKeyOf(ctx)
    const saved = await store.read(key).catch(() => null)
    if (saved && saved.fingerprint === fingerprint && Number(saved.next_check_at) > now()) return resultOfRow(saved)
    if (inflight.has(key)) return inflight.get(key)
    const running = runTitleChain({ ctx: retryContextOf({ ctx, saved, nowMs: now() }), local, fingerprint, saved, deadline }).finally(() => inflight.delete(key))
    inflight.set(key, running)
    return running
  }

  const localEvidenceOf = async ({ ctx, deadline }) => {
    const found = {}
    for (const stage of LOCAL_STAGES) {
      found[stage] = await stageWithin({ stage, ctx, deadline })
      if (found[stage].pending) return { pending: true, found }
    }
    return { pending: false, found }
  }

  const runTitleChain = async ({ ctx, local, fingerprint, saved, deadline }) => {
    let derivable = null
    let titleCard = null
    let errored = false
    const settle = (result) => (errored ? PENDING_RESULT : remember({ ctx, fingerprint, saved, result }))
    const lastResort = () => (titleCard ? reshapedResultOf({ stage: WEAK_STAGE, picture: titleCard }) : FINAL_RESULT)
    for (const stage of chainOf({ kind: ctx.kind })) {
      if (stage === 'choice') continue
      if (stage === FINAL_STAGE) return settle(lastResort())
      if (stage === 'derived') {
        if (derivable) return settle(reshapedResultOf({ stage: 'derived', picture: derivable }))
        continue
      }
      const found = local.found[stage] ?? await stageWithin({ stage, ctx, deadline })
      if (found.pending) return PENDING_RESULT
      for (const origin of found.sources) {
        const verdict = await judge({ origin, shape: ctx.shape, minWidth: minWidthOf({ minWidths, stage, shape: ctx.shape }), deadline })
        if (verdict.pending) return PENDING_RESULT
        if (verdict.errored) errored = true
        if (verdict.titleCard) titleCard ??= { origin, rightShape: verdict.rightShape }
        else if (verdict.fits) return remember({ ctx, fingerprint, saved, result: { stage, origin, transform: 'none', pending: false }, errored })
        else if (verdict.loaded) derivable ??= { origin, rightShape: verdict.rightShape }
      }
    }
    return settle(lastResort())
  }

  const runOuterChain = async ({
    chain,
    ctx,
    budget = outerBudgetMs,
    deadline = now() + budget,
    load = loadImage,
    found = {},
    recalled = null,
    rememberOuter = () => {},
  }) => {
    let pendingSeen = false
    let skippedSome = false
    let titleCard = recalled?.titleCard ?? null
    const lastResort = () => {
      if (titleCard) return provisionalIf({ result: titleCard, pendingSeen })
      return pendingSeen ? PENDING_RESULT : FINAL_RESULT
    }
    for (const stage of recalled ? chain.slice(chain.indexOf('title')) : chain) {
      if (stage === FINAL_STAGE) return lastResort()
      if (stage === 'title') {
        const outer = pendingSeen ? null : { depth: chain.indexOf(stage), titleCard, skippedSome }
        const fromTitle = await resolveTitle({ ...ctx, recordingId: null, eventId: null, releaseYear: null })
        if (outer) await rememberOuter(outer)
        if (fromTitle.pending) pendingSeen = true
        else if (fromTitle.stage === WEAK_STAGE) titleCard ??= fromTitle
        else if (fromTitle.stage !== FINAL_STAGE) return provisionalIf({ result: fromTitle, pendingSeen })
        continue
      }
      const stageFound = found[stage] ??= await stageWithin({ stage, ctx, deadline })
      if (stageFound.pending) pendingSeen = true
      const loaded = await firstLoaded({ sources: stageFound.sources, deadline, load })
      if (loaded.titleCard) titleCard ??= { stage: WEAK_STAGE, origin: loaded.titleCard, transform: 'none', pending: false }
      skippedSome ||= loaded.skipped
      if (loaded.origin) {
        const result = { stage, origin: loaded.origin, transform: 'none', pending: false }
        if (!pendingSeen) await rememberOuter({ depth: chain.indexOf(stage) + 1, result, skippedSome })
        return provisionalIf({ result, pendingSeen })
      }
      if (loaded.pending) pendingSeen = true
    }
    return lastResort()
  }

  const firstLoaded = async ({ sources, deadline, load }) => {
    let failed = false
    let skipped = false
    let titleCard = null
    for (const origin of sources) {
      const image = await within(load(origin), deadline - now())
      if (image === TIMED_OUT) return { origin: null, pending: true, titleCard, skipped }
      if (image === LOAD_FAILED) failed = true
      else if (image?.verdict === WEAK_VERDICT) titleCard ??= origin
      else if (image) return { origin, pending: false, titleCard, skipped }
      skipped ||= !image || image === LOAD_FAILED
    }
    return { origin: null, pending: failed, titleCard, skipped }
  }

  const stageWithin = async ({ stage, ctx, deadline }) => {
    const step = stages[stage]
    if (!step) return NO_SOURCES
    const found = await within(Promise.resolve().then(() => step(ctx)), deadline - now())
    if (found === TIMED_OUT) return { sources: [], pending: true }
    return { sources: [...new Set(found?.sources ?? [])], pending: Boolean(found?.pending) }
  }

  const judge = async ({ origin, shape, minWidth, deadline }) => {
    const image = await within(loadImage(origin), deadline - now())
    if (image === TIMED_OUT) return { pending: true }
    if (image === LOAD_FAILED) return { loaded: false, errored: true }
    if (!image?.body) return { loaded: false }
    const size = await sizeOf(image).catch(() => null)
    if (!size?.width) return { loaded: false }
    const rightShape = shape === POSTER_SHAPE ? isPortraitSize(size) : isLandscapeSize(size)
    return { loaded: true, rightShape, fits: rightShape && size.width >= minWidth, titleCard: image.verdict === WEAK_VERDICT }
  }

  const remember = async ({ ctx, fingerprint, saved, result, errored = false }) => {
    if (!isStorableOrigin(result.origin)) return result
    const settled = SETTLED_STAGES.has(result.stage)
    const step = settled && saved?.fingerprint === fingerprint && SETTLED_STAGES.has(saved.stage) ? Number(saved.miss_step) + 1 : 0
    const waitMs = errored ? errorRetryMs : (settled ? missRetryMs[Math.min(step, missRetryMs.length - 1)] : hitRecheckMs)
    const change = pictureChangeOf({ saved, result })
    const showKey = showKeyOf(ctx.title)
    await store.write({
      resolution_key: resolutionKeyOf(ctx),
      title_key: ctx.titleKey,
      kind: ctx.kind,
      shape: ctx.shape,
      stage: result.stage,
      origin: result.origin ?? null,
      transform: result.transform,
      fingerprint,
      miss_step: settled ? step : 0,
      resolved_at: now(),
      next_check_at: now() + waitMs,
      stamp: change.stamp,
      show_key: showKey,
    }).catch(() => {})
    if (change.changed) {
      answeredPending.delete(resolutionKeyOf(ctx))
      onResolved({ key: showKey, kind: stampKindOf(ctx.shape), stamp: change.stamp })
    }
    return result
  }

  const stampsByKey = async () => {
    const rows = await store.stamped().catch(() => [])
    const byKey = new Map()
    for (const row of [...rows].sort((a, b) => Number(a.resolved_at) - Number(b.resolved_at))) {
      if (!row.show_key || !row.stamp) continue
      byKey.set(row.show_key, { ...byKey.get(row.show_key), [stampKindOf(row.shape)]: row.stamp })
    }
    return byKey
  }

  const peek = async ({ title, kind: hint = null, shape = null }) => {
    const kind = await kindOf({ title, hint })
    const ctx = { title, titleKey: showTitleKey(title), kind, shape: shape === POSTER_SHAPE ? POSTER_SHAPE : LANDSCAPE_SHAPE }
    if (!ctx.titleKey) return { due: false, ...FINAL_RESULT }
    const deadline = now() + budgetMs
    const chosen = await stageWithin({ stage: 'choice', ctx, deadline })
    if (chosen.sources[0]) return { due: false, stage: 'choice', origin: chosen.sources[0], transform: chosenTransformOf(ctx.shape) }
    const saved = await store.read(resolutionKeyOf(ctx)).catch(() => null)
    if (!saved || Number(saved.next_check_at) <= now()) return PEEK_DUE
    const local = await localEvidenceOf({ ctx, deadline })
    if (local.pending) return PEEK_DUE
    const fingerprint = fingerprintOf({ ctx, local, ruleVersion, settingsKey: await settingsKeyOf(ctx).catch(() => '') })
    return saved.fingerprint === fingerprint ? { due: false, ...resultOfRow(saved) } : PEEK_DUE
  }

  const forget = (title) => markDue({ titleKey: showTitleKey(title) })

  const invalidate = ({ title, kind, shape }) => markDue({ resolutionKey: resolutionKeyOf({ titleKey: showTitleKey(title), kind, shape }) })

  const markDue = async (which) => {
    const changes = await store.markDue(which).catch(() => [])
    if (changes.length) await Promise.resolve(onMarkedDue(changes)).catch(() => {})
    return changes
  }

  return { resolve, resolveRecordingPicture, peek, forget, forgetAiring, invalidate, stampsByKey }
}

export const retryContextOf = ({ ctx, saved, nowMs }) => (saved && Number(saved.next_check_at) <= nowMs
  ? { ...ctx, retryMissesBefore: Number(saved.resolved_at) || 0 }
  : ctx)

const provisionalIf = ({ result, pendingSeen }) => (pendingSeen ? { ...result, provisional: true } : result)

const outerKeyOf = ({ recordingId, eventId }) => (recordingId != null ? `episode|${recordingId}` : `event|${eventId}`)

export const pictureStampOf = ({ origin, transform }) => createHash('sha256')
  .update(`${origin ?? ''}|${transform ?? ''}`)
  .digest('hex')
  .slice(0, PICTURE_STAMP_LENGTH)

export const pictureChangeOf = ({ saved, result }) => {
  const picture = `${result.origin ?? ''}|${result.transform ?? ''}`
  if (!saved) return { changed: Boolean(result.origin), stamp: null }
  if (`${saved.origin ?? ''}|${saved.transform ?? ''}` === picture) return { changed: false, stamp: saved.stamp ?? null }
  const browserMayHoldOldPicture = Boolean(saved.origin || saved.stamp)
  return { changed: true, stamp: browserMayHoldOldPicture ? pictureStampOf(result) : null }
}

export const markResolutionsDue = async ({ database = db, where, stamp = newPictureStamp() }) => {
  const rows = await where(database('art_resolutions')).select('resolution_key', 'title_key', 'show_key', 'shape')
  const keys = rows.map((row) => row.resolution_key)
  for (let at = 0; at < keys.length; at += DUE_BATCH) {
    await database('art_resolutions').whereIn('resolution_key', keys.slice(at, at + DUE_BATCH)).update({ next_check_at: 0, miss_step: 0, stamp })
  }
  return rows.map((row) => ({ key: row.show_key || showKeyOf(row.title_key), kind: stampKindOf(row.shape), stamp }))
}

export const stampKindOf = (shape) => (shape === POSTER_SHAPE ? 'poster' : 'background')

export const imageSizeOf = async (image) => {
  const { width, height } = await sharp(image.body).metadata()
  return { width, height }
}

const fingerprintOf = ({ ctx, local, ruleVersion, settingsKey }) => createHash('sha256')
  .update(JSON.stringify([
    FINGERPRINT_VERSION,
    ruleVersion,
    ctx.kind,
    ctx.shape,
    LOCAL_STAGES.map((stage) => local.found[stage]?.sources ?? []),
    settingsKey,
  ]))
  .digest('hex')
  .slice(0, FINGERPRINT_LENGTH)

const airingFingerprintOf = ({ ruleVersion, chain, ctx, found }) => createHash('sha256')
  .update(JSON.stringify([AIRING_FINGERPRINT_VERSION, ruleVersion, chain, ctx.titleKey, found]))
  .digest('hex')
  .slice(0, FINGERPRINT_LENGTH)

const reshapedResultOf = ({ stage, picture }) => ({
  stage,
  origin: picture.origin,
  transform: picture.rightShape ? 'none' : 'pad',
  pending: false,
})

const minWidthOf = ({ minWidths, stage, shape }) => {
  if (shape === POSTER_SHAPE) return minWidths.poster
  return stage === 'plex' ? minWidths.plex : minWidths.landscape
}

const isStorableOrigin = (origin) => !/x-plex-token=/i.test(String(origin ?? ''))

const chosenTransformOf = (shape) => (shape === POSTER_SHAPE ? 'none' : 'pad')

const resultOfRow = (row) => ({ stage: row.stage, origin: row.origin ?? null, transform: row.transform, pending: false })

const guideKindOfCounts = (counts) => {
  const total = counts[MOVIE_KIND] + counts[SERIES_KIND] + counts[ONE_OFF_KIND]
  if (counts[MOVIE_KIND] === total) return MOVIE_KIND
  return counts[SERIES_KIND] >= counts[ONE_OFF_KIND] ? SERIES_KIND : ONE_OFF_KIND
}

const within = (promise, ms) => {
  if (ms <= 0) {
    Promise.resolve(promise).catch(() => {})
    return Promise.resolve(TIMED_OUT)
  }
  let timer = null
  return Promise.race([
    Promise.resolve(promise).catch(() => LOAD_FAILED),
    new Promise((resolve) => { timer = setTimeout(resolve, ms, TIMED_OUT) }),
  ]).finally(() => clearTimeout(timer))
}

const databaseStore = {
  read: (key) => db('art_resolutions').where({ resolution_key: key }).first(),
  write: (row) => db('art_resolutions').insert(row).onConflict('resolution_key').merge(),
  markDue: ({ titleKey = null, resolutionKey = null }) => markResolutionsDue({
    where: (query) => (titleKey ? query.where({ title_key: titleKey }) : query.where({ resolution_key: resolutionKey })),
  }),
  stamped: () => db('art_resolutions').whereNotNull('stamp').select('show_key', 'shape', 'stamp', 'resolved_at'),
}

const MOVIE_OVERRIDE = 'movie'
const PEEK_DUE = { due: true }
const UNSETTLED_FILM_LOOKUP = { sources: [], pending: true }
const LOCAL_STAGES = ['plex', 'recording', YEAR_MATCHED_STAGE, 'guide']
const SETTLED_STAGES = new Set(MISS_STAGES)
const TIMED_OUT = Symbol('timed out')
const LOAD_FAILED = Symbol('load failed')
const NO_SOURCES = { sources: [], pending: false }
const FINAL_RESULT = { stage: FINAL_STAGE, origin: null, transform: 'none', pending: false }
const PENDING_RESULT = { stage: null, origin: null, transform: null, pending: true }
const FINGERPRINT_VERSION = 'art-v4'
const AIRING_FINGERPRINT_VERSION = 'airing-v1'
const AIRING_SKIP_RETRY_MS = 10 * 60 * 1000
const FINGERPRINT_LENGTH = 24
const RESOLVE_BUDGET_MS = 3000
const OUTER_BUDGET_MS = 1500
const MIN_WIDTHS = { poster: 300, plex: 300, landscape: 640 }
const HOUR_MS = 60 * 60 * 1000
const HIT_RECHECK_MS = 7 * 24 * HOUR_MS
const ERROR_RETRY_MS = 5 * 60 * 1000
const PICTURE_STAMP_LENGTH = 10
const DUE_BATCH = 200
const FOLLOW_UP_DELAYS_MS = [2000, 15_000, 60_000]
const FOLLOW_UP_BUDGET_MS = 20_000
const MAX_PENDING_ANSWERS = 2000
const MISS_RETRY_MS = [6 * HOUR_MS, 24 * HOUR_MS, 3 * 24 * HOUR_MS, 7 * 24 * HOUR_MS]
