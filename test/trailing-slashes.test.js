import { test } from 'node:test'
import assert from 'node:assert/strict'
import { plainTextOf } from '../src/review-snippet.js'
import { stripTrailingSlashes } from '../src/trailing-slashes.js'

const msOf = (run) => {
  const startedAt = performance.now()
  run()
  return performance.now() - startedAt
}

test('stripTrailingSlashes removes only the slashes at the end', () => {
  const cases = {
    'http://nas:9981/': 'http://nas:9981',
    'http://nas:9981///': 'http://nas:9981',
    'http://nas:9981/tvh': 'http://nas:9981/tvh',
    '/data//media/': '/data//media',
    '/': '',
    '': '',
  }
  for (const [text, expected] of Object.entries(cases)) assert.equal(stripTrailingSlashes(text), expected)
})

test('stripTrailingSlashes stays quick on a long run of slashes in the middle', () => {
  assert.ok(msOf(() => stripTrailingSlashes(`http://h${'/'.repeat(100_000)}x`)) < 500)
})

test('plainTextOf stays quick on a very long review', () => {
  assert.ok(msOf(() => plainTextOf('<'.repeat(100_000))) < 500)
})

test('plainTextOf decodes each entity once', () => {
  assert.equal(plainTextOf('Tom &amp; Jerry say &quot;hi&quot;'), 'Tom & Jerry say "hi"')
  assert.equal(plainTextOf('&amp;quot;'), '&quot;')
})
