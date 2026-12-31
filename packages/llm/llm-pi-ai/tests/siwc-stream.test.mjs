import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MockResponsesProjection } from '../src/siwc-stream.ts'

test('projects text deltas and completion', () => {
  const p = new MockResponsesProjection()
  assert.deepEqual(p.accept({ type: 'response.output_text.delta', output_index: 0, content_index: 0, delta: 'hello' }), [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: 'hello' },
  ])
  assert.deepEqual(p.accept({ type: 'response.output_text.done', output_index: 0, content_index: 0, text: 'hello' }), [
    { type: 'block-end', index: 0, block: { type: 'text', text: 'hello' } },
  ])
  assert.deepEqual(p.accept({ type: 'response.completed' }), [{ type: 'finish', reason: { kind: 'stop' } }])
  assert.throws(() => p.accept({ type: 'response.completed' }))
})

test('projects a streamed function call with its call id and arguments', () => {
  const p = new MockResponsesProjection()
  const item = { type: 'function_call', call_id: 'call_test', name: 'lookup', arguments: '' }
  p.accept({ type: 'response.output_item.added', output_index: 1, item })
  assert.deepEqual(p.accept({ type: 'response.function_call_arguments.delta', output_index: 1, delta: '{}' }), [
    { type: 'tool-call-delta', index: 0, id: 'call_test', argumentsDelta: '{}' },
  ])
  assert.deepEqual(p.accept({ type: 'response.output_item.done', output_index: 1, item: { ...item, arguments: '{}' } }), [
    { type: 'block-end', index: 0, block: { type: 'tool-call', id: 'call_test', name: 'lookup', arguments: '{}' } },
  ])
  assert.deepEqual(p.accept({ type: 'response.completed' }), [{ type: 'finish', reason: { kind: 'tool-calls' } }])
})

test('rejects incomplete and inconsistent tool streams', () => {
  const p = new MockResponsesProjection()
  const item = { type: 'function_call', call_id: 'call_test', name: 'lookup', arguments: '' }
  p.accept({ type: 'response.output_item.added', output_index: 0, item })
  assert.throws(() => p.accept({ type: 'response.completed' }), /unfinished/)
  assert.throws(() => p.accept({ type: 'response.output_item.done', output_index: 0, item: { ...item, arguments: '{}' } }), /mismatch/)
})
