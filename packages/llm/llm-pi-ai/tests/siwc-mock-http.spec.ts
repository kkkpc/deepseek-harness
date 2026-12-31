import { createServer } from 'node:http'
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import LlmRuntime from '@deepseek-ai/dsh-llm'
import { MockPlanHttpAdapter } from '../src/siwc-mock-http.ts'
import { assemble } from './assemble.ts'

describe('loopback mock plan adapter', () => {
  it('discovers models and streams a DSH request through a local HTTP server', async () => {
    let requestBody = ''
    const server = createServer((request, response) => {
      if (request.url === '/v1/models') {
        response.setHeader('content-type', 'application/json')
        response.end(JSON.stringify({ models: [{ slug: 'mock-model', display_name: 'Mock model', visibility: 'list' }] }))
        return
      }
      request.on('data', chunk => { requestBody += String(chunk) })
      request.on('end', () => {
        response.setHeader('content-type', 'text/event-stream')
        response.write(': heartbeat\r\n\r\n')
        for (const event of [
          { type: 'response.output_text.delta', output_index: 0, content_index: 0, delta: 'hello' },
          { type: 'response.output_text.done', output_index: 0, content_index: 0, text: 'hello' },
          { type: 'response.completed' },
        ]) response.write(`data: ${JSON.stringify(event)}\r\n\r\n`)
        response.end('data: [DONE]\r\n\r\n')
      })
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    try {
      const address = server.address()
      if (address === null || typeof address === 'string') throw new Error('missing address')
      const adapter = new MockPlanHttpAdapter(`http://127.0.0.1:${address.port}`)
      const ctx = new Context()
      await ctx.plugin(LlmRuntime)
      const release = ctx.llm.registerAdapter(['siwc-mock'], adapter)
      expect(await ctx.llm.listModels('siwc-mock')).toEqual([{ provider: 'siwc-mock', id: 'mock-model', name: 'Mock model' }])
      const result = await assemble(ctx, { provider: 'siwc-mock', model: 'mock-model', messages: [] })
      expect(result.message.content).toEqual([{ type: 'text', text: 'hello' }])
      expect(result.finish).toEqual({ kind: 'stop' })
      expect(JSON.parse(requestBody)).toMatchObject({ model: 'mock-model', store: false, stream: true })
      release()
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    }
  })

  it('rejects real provider endpoints', () => {
    expect(() => new MockPlanHttpAdapter('https://api.openai.com')).toThrow()
  })
  it('projects streamed tool call ids and arguments through the LLM service', async () => {
    const server = createServer((request, response) => {
      request.resume()
      request.on('end', () => {
        response.setHeader('content-type', 'text/event-stream')
        const item = { type: 'function_call', call_id: 'call_test', name: 'lookup', arguments: '' }
        for (const event of [
          { type: 'response.output_item.added', output_index: 0, item },
          { type: 'response.function_call_arguments.delta', output_index: 0, delta: '{}' },
          { type: 'response.output_item.done', output_index: 0, item: { ...item, arguments: '{}' } },
          { type: 'response.completed' },
        ]) response.write(`data: ${JSON.stringify(event)}\n\n`)
        response.end()
      })
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    try {
      const address = server.address()
      if (address === null || typeof address === 'string') throw new Error('missing address')
      const ctx = new Context()
      await ctx.plugin(LlmRuntime)
      const release = ctx.llm.registerAdapter(['siwc-mock'], new MockPlanHttpAdapter(`http://127.0.0.1:${address.port}`))
      const result = await assemble(ctx, { provider: 'siwc-mock', model: 'mock-model', messages: [] })
      expect(result.message.content).toEqual([{ type: 'tool-call', id: 'call_test', name: 'lookup', arguments: '{}' }])
      expect(result.finish).toEqual({ kind: 'tool-calls' })
      release()
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    }
  })

})
