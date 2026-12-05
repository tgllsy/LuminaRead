import test from 'node:test'
import assert from 'node:assert/strict'
import { prefersReducedMotion, runViewTransition } from '../src/shared/helpers/motionHelpers.ts'

test('runViewTransition falls back synchronously when View Transitions API is unavailable', () => {
  let called = 0
  runViewTransition(() => {
    called += 1
  })
  assert.equal(called, 1)
  assert.equal(prefersReducedMotion(), false)
})
