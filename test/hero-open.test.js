import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OPEN_SLOP_PX, blockedGateOf, clickOpens, movedGateOf, openGateOf } from '../src/web/hero-open.js'

const press = (over = {}) => ({ clientX: 100, clientY: 100, pointerId: 1, ...over })

test('a still tap on the hero picture opens the slide', () => {
  const gate = movedGateOf({ gate: openGateOf({ event: press() }), event: press({ clientX: 103 }) })
  assert.equal(clickOpens({ gate, detail: 1 }), true)
})

test('a drag by mouse or touch past the slop opens nothing', () => {
  const gate = movedGateOf({ gate: openGateOf({ event: press() }), event: press({ clientX: 100 + OPEN_SLOP_PX }) })
  assert.equal(clickOpens({ gate, detail: 1 }), false)
  const otherPointer = movedGateOf({ gate: openGateOf({ event: press() }), event: press({ pointerId: 2, clientX: 300 }) })
  assert.equal(clickOpens({ gate: otherPointer, detail: 1 }), true)
})

test('a tap while the slides change opens nothing, so a fading-in slide never opens', () => {
  assert.equal(clickOpens({ gate: openGateOf({ event: press(), blocked: true }), detail: 1 }), false)
  assert.equal(clickOpens({ gate: openGateOf({ event: press() }), detail: 1, changing: true }), false)
})

test('a long press blocks the click that follows it', () => {
  assert.equal(clickOpens({ gate: blockedGateOf(openGateOf({ event: press() })), detail: 1 }), false)
  assert.equal(blockedGateOf(null), null)
})

test('Enter and assistive clicks always open, even after a swipe', () => {
  assert.equal(clickOpens({ gate: openGateOf({ event: press(), blocked: true }), detail: 0, changing: true }), true)
  assert.equal(clickOpens({ gate: null, detail: 1 }), true)
})
