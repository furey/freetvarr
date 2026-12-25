import test from 'node:test'
import assert from 'node:assert/strict'
import { isSvgBody } from '../src/raster-type.js'

const SVG = '<svg xmlns="http://www.w3.org/2000/svg"></svg>'

const HOSTILE = {
  'repeated comments': '<!--' + '--><!--'.repeat(584),
  'repeated comments with spaces': '<!--' + '--> <!--'.repeat(500),
  'comments around a doctype': '<!---->'.repeat(250) + '<!DOCTYPE svg>' + '<!---->'.repeat(250),
  'an unclosed comment': '<!--' + '-'.repeat(4000),
  'an unclosed xml line': '<?xml' + ' '.repeat(4000),
  spaces: ' '.repeat(4096),
}

for (const [name, text] of Object.entries(HOSTILE)) {
  test(`isSvgBody answers at once for ${name}`, () => {
    const startedAt = performance.now()
    assert.equal(isSvgBody(Buffer.from(text)), false)
    assert.ok(performance.now() - startedAt < 500)
  })
}

test('isSvgBody accepts an SVG with an xml line, comments, and a doctype before it', () => {
  const heads = [
    '',
    '﻿',
    '  \n',
    '<?xml version="1.0" encoding="UTF-8"?>\n',
    '<!-- Generator: Adobe Illustrator -->',
    '<!-- one --> <!-- two -->\n',
    '<?xml version="1.0"?><!-- a --><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><!-- b -->\n',
    '<!-- a > b <svg> -->',
  ]
  for (const head of heads) assert.equal(isSvgBody(Buffer.from(head + SVG)), true, head)
})

test('isSvgBody refuses text that only mentions an SVG', () => {
  for (const text of [`hello ${SVG}`, `<html>${SVG}</html>`, `<!-- open ${SVG}`, '<svgx></svgx>']) {
    assert.equal(isSvgBody(Buffer.from(text)), false, text)
  }
})
