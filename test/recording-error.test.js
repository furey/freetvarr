import { test } from 'node:test'
import assert from 'node:assert/strict'

import { diagnoseRecordingError, errorHeadlineOf } from '../src/web/recording-error.js'

test('diagnoseRecordingError: names the missing file path', () => {
  const d = diagnoseRecordingError('file not found at /data/rec/Quiz.ts; check the recordings mount')
  assert.equal(d.title, 'Recording file not found')
  assert.equal(d.error, 'file not found at /data/rec/Quiz.ts; check the recordings mount')
  assert.equal(d.doc, 'guide/troubleshooting#skipped-recordings')
})

test('diagnoseRecordingError: reads both sizes of a short copy, old and new wording', () => {
  for (const source of ['TVHeadend', 'source']) {
    const d = diagnoseRecordingError(`short copy: on-disk 1200000000 bytes vs ${source} 1900000000 bytes (Δ 700000000)`)
    assert.equal(d.title, 'Import came up short')
    assert.match(d.meaning, /\b1\.20 GB\b.*\b1\.90 GB\b/)
    assert.match(d.meaning, /imported.*TVHeadend/i)
    assert.doesNotMatch(d.steps.join(' '), /weak signal/)
  }
})

test('diagnoseRecordingError: explains a recording file whose real path is outside the recordings folder', () => {
  const d = diagnoseRecordingError('/recordings/Show/ep.ts is outside the recordings folder /recordings')
  assert.equal(d.title, 'Recording file is outside the recordings folder')
  assert.match(d.meaning, /link/)
  assert.equal(d.doc, 'guide/troubleshooting#skipped-recordings')
})

test('diagnoseRecordingError: names the missing library folder', () => {
  const d = diagnoseRecordingError('movies folder /data/media/movies not found; mount it or change it in Settings')
  assert.equal(d.title, 'Movies folder not found')
  assert.match(d.steps[1], /Movies folder/)
})

test('diagnoseRecordingError: names a missing TV folder and an empty library folder', () => {
  const missing = diagnoseRecordingError('TV folder /data/media/tv not found; mount it or change it in Settings')
  assert.equal(missing.title, 'TV folder not found')
  assert.match(missing.steps[1], /Media root/)
  const empty = diagnoseRecordingError('TV folder /data/media/tv is empty, but imported recordings point into it; check that it is mounted')
  assert.equal(empty.title, 'TV folder is empty')
  assert.equal(empty.doc, 'guide/troubleshooting#empty-library-folder')
  assert.match(empty.steps[1], /emptied the folder yourself/)
})

test('diagnoseRecordingError: covers path mismatches, TVHeadend status, and permissions', () => {
  assert.equal(diagnoseRecordingError('TVHeadend file path is outside the recordings mount (Completed OK)').title, 'Recording path does not match')
  assert.equal(diagnoseRecordingError('TVHeadend reported: Data errors').title, 'TVHeadend reported a problem')
  assert.equal(diagnoseRecordingError("EACCES: permission denied, link '/a' -> '/b'").title, 'Permission denied')
})

test('diagnoseRecordingError: a full disk opens the full disk steps', () => {
  assert.equal(diagnoseRecordingError('ENOSPC: no space left on device, copyfile').doc, 'guide/troubleshooting#full-disk')
})

test('diagnoseRecordingError: a path mismatch names the fields as Settings shows them', () => {
  const { meaning, steps } = diagnoseRecordingError('TVHeadend file path is outside the recordings mount (Completed OK)')
  assert.match(steps.join(' '), /As TVHeadend sees it/)
  assert.match(steps.join(' '), /As Freetvarr sees it/)
  assert.doesNotMatch([meaning, ...steps].join(' '), /TVHeadend recordings path|Recordings root/)
})

test('diagnoseRecordingError: falls back to general steps', () => {
  const d = diagnoseRecordingError('something odd')
  assert.equal(d.title, 'Import error')
  assert.equal(d.error, 'something odd')
})

test('errorHeadlineOf: keeps the title before a known error and swaps the raw text for its plain title', () => {
  assert.equal(errorHeadlineOf('NCIS: short copy: on-disk 1200000000 bytes vs TVHeadend 2100000000 bytes (Δ 900000000)'), 'NCIS: Import came up short')
  assert.equal(errorHeadlineOf('TVHeadend did not answer'), 'TVHeadend did not answer')
  assert.equal(errorHeadlineOf(), '')
})
