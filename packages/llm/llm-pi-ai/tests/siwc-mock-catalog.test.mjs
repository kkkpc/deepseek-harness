import { createServer } from 'node:http'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { discoverMockPlanModels } from '../src/siwc-mock-catalog.ts'

async function withServer(body, action) {
  const server = createServer((request, response) => {
    assert.equal(request.url, '/v1/models')
    response.setHeader('content-type', 'application/json')
    response.end(JSON.stringify(body))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try { return await action(`http://127.0.0.1:${server.address().port}/`) }
  finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())) }
}

test('discovers visible models from a local HTTP mock', async () => {
  await withServer({ models: [
    { slug: 'mock-one', display_name: 'Mock one', visibility: 'list' },
    { slug: 'mock-hidden', display_name: 'Hidden', visibility: 'hidden' },
  ] }, async origin => assert.deepEqual(await discoverMockPlanModels(origin), [{ id: 'mock-one', name: 'Mock one' }]))
})

test('rejects malformed and duplicate catalog entries', async () => {
  await withServer({ models: [{ visibility: 'list', slug: 'mock' }] }, async origin => assert.rejects(discoverMockPlanModels(origin)))
  await withServer({ models: [{ visibility: 'list', slug: 'x', display_name: 'X' }, { visibility: 'list', slug: 'x', display_name: 'X' }] },
    async origin => assert.rejects(discoverMockPlanModels(origin)))
})

test('refuses non-loopback destinations before any network call', async () => {
  await assert.rejects(discoverMockPlanModels('https://example.com/'))
  await assert.rejects(discoverMockPlanModels('http://localhost/'))
})
