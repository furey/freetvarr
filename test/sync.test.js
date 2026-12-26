import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'

import {
  classifyImport,
  matchShow,
  buildDestPath,
  episodeFilename,
  localPathFor,
  createValidFilename,
  libraryDecision,
  oneOffFilename,
  buildOneOffPath,
  looksLikeFilm,
  buildFilmPath,
  libraryKind,
  syncErrorLogOf,
  importTitleOf,
} from '../src/sync.js'
import { AxiosError } from 'axios'

test('matchShow: case-insensitive substring match', () => {
  const shows = [
    { id: 1, show_pattern: 'MasterChef Australia' },
    { id: 2, show_pattern: 'Bluey' },
  ]
  assert.equal(matchShow(shows, 'MASTERCHEF AUSTRALIA').id, 1)
  assert.equal(matchShow(shows, 'masterchef australia: special')?.id, 1)
  assert.equal(matchShow(shows, 'Bluey (2018)').id, 2)
})

test('matchShow: no match returns undefined', () => {
  const shows = [{ id: 1, show_pattern: 'Bluey' }]
  assert.equal(matchShow(shows, 'Peppa Pig'), undefined)
})

test('matchShow: empty shows list returns undefined', () => {
  assert.equal(matchShow([], 'Anything'), undefined)
})

test('matchShow: a title match finds its words inside a longer title', () => {
  const shows = [{ id: 1, show_pattern: 'Survivor' }]
  assert.equal(matchShow(shows, 'Australian Survivor').id, 1)
})

test('matchShow: the longest matching pattern wins over the first', () => {
  const shows = [
    { id: 1, show_pattern: 'NRL' },
    { id: 2, show_pattern: 'NRL Grand Final' },
  ]
  assert.equal(matchShow(shows, 'NRL Grand Final').id, 2)
  assert.equal(matchShow(shows, 'NRL Friday Night Football').id, 1)
})

test('libraryDecision: imports a matched show or, by default, an unmatched one', () => {
  const show = { id: 1 }
  assert.equal(libraryDecision({ show, importUnmatched: false }).action, 'import')
  assert.equal(libraryDecision({ show: null, importUnmatched: true }).action, 'import')
  const held = libraryDecision({ show: null, importUnmatched: false })
  assert.equal(held.action, 'hold')
  assert.match(held.reason, /No series folder/)
})

test('libraryDecision: the choice made on Record overrides the setting both ways', () => {
  assert.equal(libraryDecision({ libraryChoice: 'exclude', show: { id: 1 }, importUnmatched: true }).action, 'hold')
  assert.equal(libraryDecision({ libraryChoice: 'include', show: null, importUnmatched: false }).action, 'import')
})

test('libraryDecision: a choice saved on the row overrides the choice made on Record', () => {
  const include = { library_choice: 'include' }
  assert.equal(libraryDecision({ existing: include, libraryChoice: 'exclude' }).action, 'import')
  const exclude = { library_choice: 'exclude' }
  assert.equal(libraryDecision({ existing: exclude, libraryChoice: 'include', show: { id: 1 } }).action, 'hold')
})

test('oneOffFilename: title, local air date and time, then the episode title', () => {
  const start = new Date(2026, 9, 4, 19, 30).getTime()
  assert.equal(
    oneOffFilename({ title: 'NRL Grand Final', start, ext: 'ts' }),
    'NRL Grand Final - 2026-10-04 1930.ts',
  )
  assert.equal(
    oneOffFilename({ title: 'Grand Final Night', episode_title: 'Episode 1', start, ext: 'ts' }),
    'Grand Final Night - 2026-10-04 1930 - Episode 1.ts',
  )
})

test('buildOneOffPath: files under a folder named after the title, inside the root', () => {
  const start = new Date(2026, 9, 4, 19, 30).getTime()
  const p = buildOneOffPath({ item: { title: 'AC/DC: Live', start, ext: 'ts' }, oneOffRoot: '/media/one-offs' })
  assert.equal(p, path.join('/media/one-offs', 'ACDC Live', 'ACDC Live - 2026-10-04 1930.ts'))
  assert.throws(() => buildOneOffPath({ item: { title: '..', start }, oneOffRoot: '/media/one-offs' }))
})

const film = { title: 'Isle Of Dogs', genres: [20], season: null, episode: null, start: 0, end: 110 * 60_000, ext: 'ts' }

test('looksLikeFilm: a long movie-genre programme with no episode number', () => {
  assert.equal(looksLikeFilm(film), true)
  assert.equal(looksLikeFilm({ ...film, season: 5, episode: 6 }), false)
  assert.equal(looksLikeFilm({ ...film, end: 30 * 60_000 }), false)
  assert.equal(looksLikeFilm({ ...film, genres: [64] }), false)
})

test('buildFilmPath: Title (Year) when the guide gives a year, and a copy number on a clash', () => {
  assert.equal(buildFilmPath({ item: { ...film, year: 2018 }, moviesRoot: '/m' }), path.join('/m', 'Isle Of Dogs (2018)', 'Isle Of Dogs (2018).ts'))
  assert.equal(buildFilmPath({ item: film, moviesRoot: '/m', copy: 2 }), path.join('/m', 'Isle Of Dogs', 'Isle Of Dogs (2).ts'))
})

test('libraryKind: a show rule wins, films need a movies folder, the rest are one-offs', () => {
  assert.equal(libraryKind({ show: { id: 1 }, item: film, moviesRoot: '/m' }), 'tv')
  assert.equal(libraryKind({ show: null, item: film, moviesRoot: '/m' }), 'film')
  assert.equal(libraryKind({ show: null, item: film, moviesRoot: '' }), 'oneOff')
  assert.equal(libraryKind({ show: null, item: { ...film, genres: [64] }, moviesRoot: '/m' }), 'oneOff')
})

test('libraryKind: a series rule recording is a show even before it has a folder, and the override wins', () => {
  const episode = { title: 'Big Brother', season: null, episode: null, genres: [], start: 0, end: 60 * 60_000 }
  assert.equal(libraryKind({ show: null, item: { ...episode, autorecId: 'a1' }, moviesRoot: '/m' }), 'tv')
  assert.equal(libraryKind({ show: null, item: episode, moviesRoot: '/m' }), 'oneOff')
  assert.equal(libraryKind({ show: null, item: { ...episode, season: 17, episode: 4 }, moviesRoot: '/m' }), 'tv')
  assert.equal(libraryKind({ show: null, item: { ...episode, season: 17, episode: 4 }, moviesRoot: '/m', override: 'one-off' }), 'oneOff')
  assert.equal(libraryKind({ show: null, item: film, moviesRoot: '', override: 'movie' }), 'oneOff')
})

test('episodeFilename: SxxEyy with episode title when numbered', () => {
  const name = episodeFilename({
    item: { season: 1, episode: 3, episode_title: 'The Creek', ext: 'ts' },
    show: { dest_folder: 'Bluey (2018)' },
  })
  assert.equal(name, 'Bluey (2018) - S01E03 - The Creek.ts')
})

test('episodeFilename: drops a guide title that only repeats the episode number', () => {
  const nameOf = (episode_title) => episodeFilename({
    item: { season: 17, episode: 2, episode_title, ext: 'ts' },
    show: { dest_folder: 'Big Brother' },
  })
  assert.equal(nameOf('Episode 2 of Season 17'), 'Big Brother - S17E02.ts')
  assert.equal(nameOf('Episode 2'), 'Big Brother - S17E02.ts')
  assert.equal(nameOf('Episode 2: Eviction'), 'Big Brother - S17E02 - Episode 2 Eviction.ts')
})

test('episodeFilename: falls back to the air date when unnumbered', () => {
  const name = episodeFilename({
    item: { season: null, episode: null, episode_title: null, start: Date.UTC(2026, 8, 21, 9) },
    show: { dest_folder: 'The Project' },
  })
  assert.equal(name, 'The Project - 2026-09-21.ts')
})

test('buildDestPath: substitutes {season} (padded) by default', () => {
  const p = buildDestPath({
    item: { season: 1, episode: 3, ext: 'ts' },
    show: { dest_folder: 'Bluey (2018)', season_template: 'Season {season}' },
    mediaRoot: '/media/tv',
  })
  assert.equal(p, path.join('/media/tv', 'Bluey (2018)', 'Season 01', 'Bluey (2018) - S01E03.ts'))
})

test('buildDestPath: all three placeholders resolve correctly', () => {
  const p = buildDestPath({
    item: { season: 12, episode: 1, ext: 'ts' },
    show: { dest_folder: 'Show', season_template: 'S{season}-{season_padded}-{season_unpadded}' },
    mediaRoot: '/media/tv',
  })
  assert.equal(p, path.join('/media/tv', 'Show', 'S12-12-12', 'Show - S12E01.ts'))
})

test('buildDestPath: missing season info falls back to "00" / "0"', () => {
  const p = buildDestPath({
    item: { season: null, episode: null, start: Date.UTC(2026, 0, 2), ext: 'ts' },
    show: { dest_folder: 'Show', season_template: 'Season {season} ({season_unpadded})' },
    mediaRoot: '/media/tv',
  })
  assert.equal(p, path.join('/media/tv', 'Show', 'Season 00 (0)', 'Show - 2026-01-02.ts'))
})

test('buildDestPath: refuses to escape the media root', () => {
  assert.throws(() => buildDestPath({
    item: { season: 1, episode: 1, ext: 'ts' },
    show: { dest_folder: '../outside', season_template: 'Season {season}' },
    mediaRoot: '/media/tv',
  }), /escapes media root/)
})

test('createValidFilename: strips path and shell-hostile characters', () => {
  assert.equal(createValidFilename('A/B\\C:D*E?F"G<H>I|J   K'), 'ABCDEFGHIJ K')
})

const LONGEST_SIDECAR = ' - copy 99.mkv.orig.part'
const bytesOf = (name) => Buffer.byteLength(name)

test('createValidFilename: drops control characters and keeps tabs and line breaks as spaces', () => {
  assert.equal(createValidFilename('Ne\u0000ws\u0007 \u001b[1mat\tSix\r\nTonight\u007f'), 'News [1mat Six Tonight')
  assert.equal(createValidFilename('\u0000\u0001'), '')
})

test('createValidFilename: a name of 200 bytes is unchanged, and a longer one is cut to 200 bytes', () => {
  const longest = `${'é'.repeat(99)}ab`
  assert.equal(createValidFilename(longest), longest)
  const cut = createValidFilename(`${longest}c`)
  assert.ok(bytesOf(cut) <= 200)
  assert.match(cut, /^é+ \[[0-9a-f]{8}\]$/)
})

test('createValidFilename: a cut never splits a character', () => {
  for (const character of ['é', '語', '😀', 'e\u0301', '👨‍👩‍👧']) {
    for (let lead = 0; lead < 26; lead++) {
      const cut = createValidFilename(`${'x'.repeat(lead)}${character.repeat(200)}`)
      const kept = cut.replace(/^x*/, '').replace(/ \[[0-9a-f]{8}\]$/, '')
      assert.ok(bytesOf(cut) <= 200)
      assert.equal(kept.replaceAll(character, ''), '')
    }
  }
})

test('createValidFilename: two long titles with the same start get different names, the same on each call', () => {
  const start = 'A description that goes on '.repeat(12)
  assert.notEqual(createValidFilename(`${start}one`), createValidFilename(`${start}two`))
  assert.equal(createValidFilename(`${start}one`), createValidFilename(`${start}one`))
})

test('file names built from long titles leave room for copies and sidecar files, and keep the number or date', () => {
  const start = new Date(2026, 8, 26, 19, 30).getTime()
  const longTitle = 'タイトル '.repeat(40)
  const item = { title: longTitle, episode_title: 'Descripción larga '.repeat(30), start, ext: 'ts' }
  const show = { dest_folder: `${createValidFilename(longTitle)} {tvdb-12345678}` }
  const names = [
    [episodeFilename({ item: { ...item, season: 3, episode: 4 }, show }), / - S03E04 - Desc/],
    [episodeFilename({ item, show }), / - 2026-09-26 - Desc/],
    [oneOffFilename(item), / - 2026-09-26 1930 - Desc/],
    [path.basename(buildFilmPath({ item: { ...item, year: 2018 }, moviesRoot: '/m' })), / \(2018\)\.ts$/],
  ]
  for (const [name, marker] of names) {
    assert.match(name, marker)
    assert.ok(bytesOf(name.replace(/\.ts$/, LONGEST_SIDECAR)) <= 255, name)
  }
  for (const folder of buildOneOffPath({ item, oneOffRoot: '/m' }).split('/')) assert.ok(bytesOf(folder) <= 255)
})

test('file names built from two long episode titles with the same start differ', () => {
  const nameOf = (ending) => episodeFilename({
    item: { episode_title: `${'The same start '.repeat(12)}${ending}`, season: 1, episode: 1, start: 0, ext: 'ts' },
    show: { dest_folder: 'A show with quite a long name of its own' },
  })
  assert.notEqual(nameOf('one'), nameOf('two'))
})

test('a joined name of up to 200 bytes is unchanged', () => {
  const item = { title: 'T'.repeat(120), episode_title: 'e'.repeat(59), start: new Date(2026, 8, 26, 19, 30).getTime(), ext: 'ts' }
  assert.equal(oneOffFilename(item), `${item.title} - 2026-09-26 1930 - ${item.episode_title}.ts`)
})

test('localPathFor: rewrites the TVHeadend mount prefix to the local one', () => {
  assert.equal(
    localPathFor({ tvhFilename: '/recordings/Show/ep.ts', tvhRecordingsPath: '/recordings', recordingsRoot: '/tvh' }),
    '/tvh/Show/ep.ts',
  )
  assert.equal(
    localPathFor({ tvhFilename: '/recordings/Show/ep.ts', tvhRecordingsPath: '/recordings/', recordingsRoot: '/recordings' }),
    '/recordings/Show/ep.ts',
  )
})

test('localPathFor: returns null when the file lives outside the mount', () => {
  assert.equal(
    localPathFor({ tvhFilename: '/elsewhere/ep.ts', tvhRecordingsPath: '/recordings', recordingsRoot: '/recordings' }),
    null,
  )
})

test('localPathFor: keeps every TVHeadend file name inside the recordings root', () => {
  const mapped = (tvhFilename) => localPathFor({ tvhFilename, tvhRecordingsPath: '/recordings', recordingsRoot: '/tvh' })
  assert.equal(mapped('/recordings/a/../../etc/x'), null)
  assert.equal(mapped('/recordings/../etc/x'), null)
  assert.equal(mapped('/recordings/Show/..'), null)
  assert.equal(mapped('/recordings/Show/ep..ts'), '/tvh/Show/ep..ts')
  assert.equal(mapped('/recordings/Show/ep.ts'), '/tvh/Show/ep.ts')
})

test('classifyImport: matching size → done / imported', () => {
  const o = classifyImport({ expectedSize: 1000, actualSize: 1000 })
  assert.equal(o.dbStatus, 'done')
  assert.equal(o.summaryKey, 'imported')
  assert.equal(o.sizeToStore, 1000)
  assert.equal(o.error, null)
})

test('classifyImport: shortfall over tolerance → partial / failed', () => {
  const o = classifyImport({ expectedSize: 5_000_000, actualSize: 1_000_000 })
  assert.equal(o.dbStatus, 'partial')
  assert.equal(o.summaryKey, 'failed')
  assert.equal(o.sizeToStore, 1_000_000)
  assert.equal(o.error, 'short copy: on-disk 1000000 bytes vs source 5000000 bytes (Δ 4000000)')
})

test('classifyImport: shortfall within tolerance still counts as done', () => {
  const o = classifyImport({ expectedSize: 2_000_000, actualSize: 1_500_000 })
  assert.equal(o.dbStatus, 'done')
})

test('classifyImport: a library file that cannot be read → partial / failed', () => {
  const o = classifyImport({ expectedSize: 1000, actualSize: null })
  assert.equal(o.dbStatus, 'partial')
  assert.equal(o.summaryKey, 'failed')
  assert.equal(o.sizeToStore, null)
  assert.match(o.error, /could not read/)
})

test('matchShow: a title match you made matches at word boundaries only', () => {
  const shows = [{ id: 1, show_pattern: 'NRL', origin: 'user' }]
  assert.equal(matchShow(shows, 'NRL Friday Night Football').id, 1)
  assert.equal(matchShow(shows, 'Women\'s NRL').id, 1)
  assert.equal(matchShow(shows, 'NRLW Premiership'), undefined)
  assert.equal(matchShow(shows, 'Unrlisted'), undefined)
})

test('matchShow: for sport, an automatic title match matches the whole title only', () => {
  const shows = [{ id: 13, show_pattern: 'Rugby League World Cup 2026', origin: 'auto' }]
  assert.equal(matchShow(shows, 'Rugby League World Cup 2026', { sport: true }).id, 13)
  assert.equal(matchShow(shows, 'rugby league world cup 2026', { sport: true }).id, 13)
  assert.equal(matchShow(shows, 'Women\'s Rugby League World Cup 2026', { sport: true }), undefined)
  assert.equal(matchShow(shows, 'Rugby League World Cup 2026: Pre-Game', { sport: true }), undefined)
  const userRule = [{ ...shows[0], origin: 'user' }]
  assert.equal(matchShow(userRule, 'Women\'s Rugby League World Cup 2026', { sport: true }).id, 13)
})

test('matchShow: outside sport, an automatic title match still matches the title with a subtitle', () => {
  const shows = [{ id: 5, show_pattern: 'Chefs Ahoy', origin: 'auto' }]
  assert.equal(matchShow(shows, 'Chefs Ahoy: Christmas').id, 5)
  assert.equal(matchShow(shows, 'Chefs Ahoy').id, 5)
  assert.equal(matchShow(shows, 'Chefs Ahoyhoy'), undefined)
  assert.equal(matchShow([{ id: 6, show_pattern: 'Bluey', origin: 'auto' }], 'Bluey (2018)').id, 6)
})

test('matchShow: an automatic title match does not match a longer title of another show', () => {
  const auto = (pattern) => [{ id: 7, show_pattern: pattern, origin: 'auto' }]
  assert.equal(matchShow(auto('Survivor'), 'Australian Survivor'), undefined)
  assert.equal(matchShow(auto('Hard Quiz'), 'Hard Quiz Kids'), undefined)
  assert.equal(matchShow(auto('MasterChef Australia'), 'Junior MasterChef Australia'), undefined)
  assert.equal(matchShow(auto('The Chase'), 'The Chase Australia'), undefined)
  assert.equal(matchShow(auto('The Chase'), 'Beat The Chase'), undefined)
  assert.equal(matchShow([{ id: 8, show_pattern: 'Survivor', origin: 'user' }], 'Australian Survivor').id, 8)
})

test('libraryKind: an automatic title match does not hold a sport title with no database id in TV', () => {
  const game = { title: 'AFLW', season: 26, episode: 9, genres: [0x40], start: Date.UTC(2026, 9, 30, 9) }
  const evidence = { databaseIds: 'none' }
  assert.equal(libraryKind({ show: { id: 1, origin: 'auto' }, item: game, moviesRoot: '/m', evidence }), 'oneOff')
  assert.equal(libraryKind({ show: { id: 1, origin: 'user' }, item: game, moviesRoot: '/m', evidence }), 'tv')
  assert.equal(libraryKind({ show: null, item: { ...game, autorecId: 'a1' }, moviesRoot: '/m', evidence }), 'tv')
  assert.equal(libraryKind({ show: { id: 1, origin: 'auto' }, item: game, moviesRoot: '/m' }), 'tv')
})

test('syncErrorLogOf: logs the message and stack of a failed request without its token', () => {
  const err = new AxiosError('Request failed with status code 500', 'ERR_BAD_RESPONSE', {
    url: 'http://plex:32400/library/sections/1/refresh',
    params: { 'X-Plex-Token': 'secret-token' },
    headers: { 'X-Api-Key': 'secret-key' },
  })
  const line = syncErrorLogOf(err)
  assert.match(line, /Request failed with status code 500/)
  assert.ok(!line.includes('secret-token'))
  assert.ok(!line.includes('secret-key'))
})

test('episodeFilename: dates an unnumbered airing by the local day', () => {
  const zone = process.env.TZ
  process.env.TZ = 'Australia/Sydney'
  try {
    const start = Date.parse('2026-11-04T19:00:00Z')
    const name = episodeFilename({ item: { title: 'Sunrise', start, ext: 'ts' }, show: { dest_folder: 'Sunrise' } })
    assert.equal(name, 'Sunrise - 2026-11-05.ts')
  } finally {
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
  }
})

test('importTitleOf: an import decides from its own title when an other title grouped it automatically, and from a manual merge', () => {
  assert.equal(importTitleOf({ title: 'Big Brother Australia', show_title_override: 'Big Brother', show_title_override_auto: 1 }), 'Big Brother Australia')
  assert.equal(importTitleOf({ title: 'Big Brother Australia', show_title_override: 'Big Brother', show_title_override_auto: 0 }), 'Big Brother')
  assert.equal(importTitleOf({ title: 'Big Brother', show_title_override: null }), 'Big Brother')
})
