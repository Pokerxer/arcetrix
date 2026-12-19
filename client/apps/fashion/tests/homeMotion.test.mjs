import test from 'node:test'
import assert from 'node:assert/strict'
import { motionProgress, swipeStep, moveIndex } from '../lib/homeMotion.ts'

test('image progress is bounded through overscroll and a zero-height layout', () => {
  assert.equal(motionProgress(-80, 100), 0)
  assert.equal(motionProgress(50, 100), 0.5)
  assert.equal(motionProgress(500, 100), 1)
  assert.equal(motionProgress(30, 0), 0)
})
test('only deliberate sideways swipes move a campaign', () => {
  assert.equal(swipeStep(16, 1), 0)
  assert.equal(swipeStep(60, 90), 0)
  assert.equal(swipeStep(-85, -4), 1)
  assert.equal(swipeStep(80, 8), -1)
})
test('both ends of the carousel remain navigable with no autoplay', () => {
  assert.equal(moveIndex(0, -1, 3), 2)
  assert.equal(moveIndex(2, 1, 3), 0)
  assert.equal(moveIndex(0, -1, 1), 0)
})
