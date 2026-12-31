import { test } from 'node:test'
import assert from 'node:assert/strict'
import { projectMockPlanRequest } from '../src/siwc-mock-request.ts'

test('projects ordered instructions, messages, tool calls and results', () => {
  const result = projectMockPlanRequest({
    provider: 'mock', model: 'mock-model', system: 'be concise',
    messages: [
      { role: 'user', content: [{ type: 'text', text: 'hello' }] },
      { role: 'assistant', content: [{ type: 'tool-call', id: 'call_test', name: 'lookup', arguments: '{}' }] },
      { role: 'tool', toolCallId: 'call_test', content: [{ type: 'text', text: 'result' }] },
    ],
    tools: [{ name: 'lookup', description: 'Look up', parameters: { type: 'object' } }],
  })
  assert.deepEqual(result.input, [
    { role: 'user', content: 'hello' },
    { type: 'function_call', call_id: 'call_test', name: 'lookup', arguments: '{}' },
    { type: 'function_call_output', call_id: 'call_test', output: 'result' },
  ])
  assert.equal(result.instructions, 'be concise')
  assert.equal(result.store, false)
  assert.equal(result.stream, true)
  assert.equal(result.tools[0].type, 'function')
})

test('rejects unsupported options and blocks rather than dropping them', () => {
  assert.throws(() => projectMockPlanRequest({ provider: 'mock', model: 'mock', messages: [], temperature: 1 }))
  assert.throws(() => projectMockPlanRequest({ provider: 'mock', model: 'mock', messages: [{ role: 'user', content: [{ type: 'image' }] }] }))
  assert.throws(() => projectMockPlanRequest({ provider: 'mock', model: 'mock', messages: [{ role: 'user', content: [] }, { role: 'system', content: [] }] }))
})
