import { test } from 'node:test'
import assert from 'node:assert/strict'

const {
  chaptersOf,
  escapeFfmetadata,
  ffmetadataOf,
  fixCaptionEndTimes,
  mkvPathOf,
  captionsExtractArgsOf,
  remuxArgsOf,
  remuxPlanOf,
  remuxVerificationError,
  retimedCaptionsOf,
} = await import('../src/remux.js')
const { subtitlePageOfExtradata } = await import('../src/teletext-page.js')

const stream = (index, codec_type, codec_name, tags = {}) => ({ index, codec_type, codec_name, tags })

test('remuxPlanOf: copies h264, ac3, and dvb_subtitle, converts teletext, drops EPG data', () => {
  const plan = remuxPlanOf([
    stream(0, 'video', 'h264'),
    stream(1, 'audio', 'ac3'),
    stream(2, 'audio', 'mp2'),
    { ...stream(3, 'subtitle', 'dvb_teletext', { language: 'eng' }), extradata: '\n00000000: 1001                                     ..\n' },
    stream(4, 'subtitle', 'dvb_subtitle'),
    stream(5, 'data', 'epg'),
  ])
  assert.deepEqual(plan, { copied: [0, 1, 2, 4], teletext: { index: 3, language: 'eng', page: 801 } })
})

test('remuxPlanOf: copies the subrip track of an MKV', () => {
  const plan = remuxPlanOf([stream(0, 'video', 'h264'), stream(1, 'audio', 'eac3'), stream(2, 'subtitle', 'subrip')])
  assert.deepEqual(plan, { copied: [0, 1, 2], teletext: null })
})

test('remuxPlanOf: keeps the .ts for LATM audio and other formats MKV players cannot play', () => {
  assert.match(remuxPlanOf([stream(0, 'video', 'h264'), stream(1, 'audio', 'aac_latm')]).unsupported, /aac_latm/)
  assert.match(remuxPlanOf([stream(0, 'video', 'hevc'), stream(1, 'audio', 'ac3')]).unsupported, /hevc/)
  assert.match(remuxPlanOf([stream(0, 'audio', 'ac3')]).unsupported, /no video/)
  assert.equal(remuxPlanOf([stream(0, 'video', 'mpeg2video'), stream(1, 'audio', 'aac')]).unsupported, undefined)
})

test('remuxArgsOf: maps each copied track, the captions file, and the chapters file', () => {
  const args = remuxArgsOf({
    sourcePath: '/tv/Show/a.ts',
    captionsPath: '/tmp/captions.srt',
    captionsLanguage: 'eng',
    chaptersPath: '/tmp/chapters.txt',
    plan: { copied: [0, 1] },
    outPath: '/tv/Show/a.mkv.part',
  })
  assert.deepEqual(args, [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
    '-i', '/tv/Show/a.ts',
    '-i', '/tmp/captions.srt',
    '-f', 'ffmetadata', '-i', '/tmp/chapters.txt',
    '-map', '0:0', '-map', '0:1', '-map', '1:0',
    '-map_chapters', '2',
    '-c', 'copy',
    '-metadata:s:2', 'language=eng',
    '-max_muxing_queue_size', '4096',
    '-f', 'matroska',
    '/tv/Show/a.mkv.part',
  ])
  assert.ok(!args.includes('-copyts'))
})

test('remuxArgsOf: drops old chapters when there are none to write', () => {
  const args = remuxArgsOf({ sourcePath: 'a.mkv', plan: { copied: [0] }, outPath: 'a.mkv.part' })
  assert.equal(args[args.indexOf('-map_chapters') + 1], '-1')
  assert.ok(!args.includes('ffmetadata'))
})

test('fixCaptionEndTimes: ends each cue at the next cue or 6 s after it starts', () => {
  const srt = [
    '1', '00:00:01,000 --> 1193:07:24,000', 'One', '',
    '2', '00:00:03,000 --> 1193:07:24,000', 'Two', 'lines', '',
    '3', '00:00:20,000 --> 1193:07:24,000', 'Three', '',
  ].join('\n')
  assert.equal(fixCaptionEndTimes(srt), [
    '1', '00:00:01,000 --> 00:00:03,000', 'One', '',
    '2', '00:00:03,000 --> 00:00:09,000', 'Two', 'lines', '',
    '3', '00:00:20,000 --> 00:00:26,000', 'Three', '',
  ].join('\n'))
})

test('fixCaptionEndTimes: keeps a sane earlier end, caps at the recording length, and drops empty cues', () => {
  const srt = [
    '1', '00:00:01,000 --> 00:00:02,000', 'Short', '',
    '2', '00:00:04,000 --> 00:00:05,000', '', '',
    '3', '00:00:09,000 --> 00:01:00,000', 'Late', '',
  ].join('\n')
  assert.equal(fixCaptionEndTimes(srt, { duration: 10 }), [
    '1', '00:00:01,000 --> 00:00:02,000', 'Short', '',
    '2', '00:00:09,000 --> 00:00:10,000', 'Late', '',
  ].join('\n'))
})

test('retimedCaptionsOf: moves captions into the cut timeline and drops captions inside ad breaks', () => {
  const srt = [
    '1', '00:00:01,000 --> 00:00:02,500', 'One', '',
    '2', '00:00:02,500 --> 00:00:08,500', 'Two', '',
    '3', '00:00:04,000 --> 00:00:04,500', 'Ad', '',
    '4', '00:00:09,000 --> 00:00:10,000', 'Three', '',
  ].join('\n')
  assert.equal(retimedCaptionsOf({ srt, segments: [{ start: 0, end: 3 }, { start: 5, end: 10 }] }), [
    '1', '00:00:01,000 --> 00:00:02,500', 'One', '',
    '2', '00:00:02,500 --> 00:00:03,000', 'Two', '',
    '3', '00:00:07,000 --> 00:00:08,000', 'Three', '',
  ].join('\n'))
})

test('chaptersOf: alternates Programme and Advertisement in file time', () => {
  assert.deepEqual(chaptersOf({ breaks: [{ start: 600, end: 780 }, { start: 0, end: 30 }], duration: 1800 }), [
    { start: 0, end: 30, title: 'Advertisement' },
    { start: 30, end: 600, title: 'Programme' },
    { start: 600, end: 780, title: 'Advertisement' },
    { start: 780, end: 1800, title: 'Programme' },
  ])
  assert.deepEqual(chaptersOf({ breaks: [], duration: 1800 }), [])
  assert.deepEqual(chaptersOf({ breaks: [{ start: 1700, end: 1900 }], duration: 1800 }).at(-1), { start: 1700, end: 1800, title: 'Advertisement' })
})

test('ffmetadataOf: writes chapters in milliseconds and escapes special characters', () => {
  assert.equal(ffmetadataOf([{ start: 0, end: 12.5, title: 'Programme' }]), [
    ';FFMETADATA1', '[CHAPTER]', 'TIMEBASE=1/1000', 'START=0', 'END=12500', 'title=Programme', '',
  ].join('\n'))
  assert.equal(escapeFfmetadata('a=b;c#d\\e\nf'), 'a\\=b\\;c\\#d\\\\e\\\nf')
})

test('remuxVerificationError: checks tracks, chapters, and length within max(2 s, 1%)', () => {
  const probe = (streams, chapters, duration) => ({ streams: Array(streams).fill({}), chapters: Array(chapters).fill({}), format: { duration: String(duration) } })
  const expected = { expectedStreams: 3, expectedChapters: 4, sourceDuration: 3600 }
  assert.equal(remuxVerificationError({ probe: probe(3, 4, 3630), ...expected }), null)
  assert.match(remuxVerificationError({ probe: probe(2, 4, 3600), ...expected }), /2 tracks, expected 3/)
  assert.match(remuxVerificationError({ probe: probe(3, 0, 3600), ...expected }), /0 chapters, expected 4/)
  assert.match(remuxVerificationError({ probe: probe(3, 4, 3640), ...expected }), /40\.0s/)
  assert.equal(remuxVerificationError({ probe: probe(1, 0, 11.5), expectedStreams: 1, expectedChapters: 0, sourceDuration: 10 }), null)
  assert.match(remuxVerificationError({ probe: probe(1, 0, 12.5), expectedStreams: 1, expectedChapters: 0, sourceDuration: 10 }), /2\.5s/)
})

test('mkvPathOf', () => {
  assert.equal(mkvPathOf('/tv/Show/Show - S01E01.ts'), '/tv/Show/Show - S01E01.mkv')
})

test('captionsExtractArgsOf: reads the page it is given', () => {
  const args = captionsExtractArgsOf({ sourcePath: 'a.ts', teletext: { index: 3 }, page: 801, outPath: 'a.srt' })
  assert.equal(args[args.indexOf('-txt_page') + 1], '801')
  assert.deepEqual(args.slice(args.indexOf('-map'), args.indexOf('-map') + 2), ['-map', '0:3'])
})

test('subtitlePageOfExtradata: reads the subtitle page from the teletext descriptor', () => {
  assert.equal(subtitlePageOfExtradata('\n00000000: 1001                                     ..\n'), 801)
  assert.equal(subtitlePageOfExtradata('\n00000000: 0900 2888                                ..(.\n'), 888)
  assert.equal(subtitlePageOfExtradata('\n00000000: 0900                                     ..\n'), null)
  assert.equal(subtitlePageOfExtradata(undefined), null)
})
