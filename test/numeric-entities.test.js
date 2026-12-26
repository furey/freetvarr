import { test } from 'node:test'
import assert from 'node:assert/strict'

import { categoryOfProgramme, programmeClassificationEntry } from '../src/classification-labels.js'
import { decodeXml, parseProgrammeElement, parseXmltvTime } from '../src/guide-sources/xmltv.js'

const BAD_ENTITIES = ['&#99999999;', '&#1114112;', '&#x110000;', '&#55296;', '&#xD800;', '&#xdfff;', `&#${'9'.repeat(400)};`]

const programmeWith = (entity) =>
  `<programme start="20261009223000 +0000" stop="20261009233000 +0000" channel="a"><title>News ${entity}</title><category>Drama ${entity}</category></programme>`

test('a numeric entity that names no character stays as written', () => {
  for (const entity of BAD_ENTITIES) {
    assert.equal(decodeXml(`a ${entity} b`), `a ${entity} b`)
    assert.equal(categoryOfProgramme(programmeWith(entity)), `drama ${entity.toLowerCase()}`)
    assert.equal(parseProgrammeElement(programmeWith(entity)).title, `News ${entity}`)
    const entry = programmeClassificationEntry({ programmeXml: programmeWith(entity), parseTime: parseXmltvTime })
    assert.equal(entry.titleKey, `news ${entity.toLowerCase()}`)
  }
})

test('valid numeric entities still decode, up to the last code point', () => {
  assert.equal(decodeXml('&#233;&#xE9;&#x1F600;&#x10FFFF;&amp;#233;'), 'éé😀\u{10FFFF}&#233;')
  assert.equal(categoryOfProgramme('<category>Caf&#233;</category>'), 'café')
})
