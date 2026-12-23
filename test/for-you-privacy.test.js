import { test } from 'node:test'
import assert from 'node:assert/strict'
import { privacyLookupTextOf } from '../src/web/for-you-privacy.js'

test('privacy copy names the title lookups while genre lookups are on', () => {
  assert.equal(privacyLookupTextOf({ genreLookup: true }), 'To find genres, Freetvarr looks up show titles on TVmaze and Wikidata. Those include shows you’ve recorded, watched or opened, but not when you watched them or who you are.')
})

test('privacy copy says genre lookups are off once they are off', () => {
  assert.equal(privacyLookupTextOf({ genreLookup: false }), 'Genre lookups on TVmaze and Wikidata are off.')
})

test('privacy copy assumes genre lookups are on by default', () => {
  assert.equal(privacyLookupTextOf(), privacyLookupTextOf({ genreLookup: true }))
})
