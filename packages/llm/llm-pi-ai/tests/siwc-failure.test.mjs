import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classifySiwcFailure as classify } from '../src/siwc-failure.ts'

test('quota exhaustion pauses and never retries', () => {
  assert.equal(classify(429, undefined, 0), 'pause-limit')
  assert.equal(classify(503, 'subscription_sharing_usage_limit_exceeded', 0), 'pause-limit')
})
test('ineligible accounts stop and authentication failures pause', () => {
  assert.equal(classify(403, 'subscription_sharing_user_not_eligible', 0), 'stop-ineligible')
  assert.equal(classify(401, undefined, 0), 'pause-auth')
  assert.equal(classify(403, 'chatpass_v2_scope_not_authorized', 0), 'pause')
})
test('transient failures permit at most two retries', () => {
  for (const status of [503, undefined]) {
    assert.equal(classify(status, undefined, 0), 'retry')
    assert.equal(classify(status, undefined, 1), 'retry')
    assert.equal(classify(status, undefined, 2), 'pause')
    assert.equal(classify(status, undefined, -1), 'pause')
  }
})
test('unsupported and unknown failures fail closed', () => {
  assert.equal(classify(400, 'subscription_sharing_unsupported_capability', 0), 'pause')
  assert.equal(classify(403, 'subscription_sharing_route_not_supported', 0), 'pause')
  assert.equal(classify(500, undefined, 0), 'pause')
})
