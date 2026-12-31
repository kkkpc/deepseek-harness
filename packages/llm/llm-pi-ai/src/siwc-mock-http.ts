/** Loopback-only SIWC transport prototype. It cannot connect to a real provider. */
import { brandString } from '@deepseek-ai/dsh-brand'
import { LlmAdapter } from '@deepseek-ai/dsh-llm'
import type { GenerateOptions, LlmModelInfo, StreamChunk, ToolCallId } from '@deepseek-ai/dsh-llm'
import { discoverMockPlanModels } from './siwc-mock-catalog.ts'
import { projectMockPlanRequest } from './siwc-mock-request.ts'
import { MockResponsesProjection } from './siwc-stream.ts'

/** A mock-only adapter for checking the DSH LLM seam against a local HTTP server. */
export class MockPlanHttpAdapter extends LlmAdapter {
  private readonly origin: string

  /** @param baseURL - HTTP origin bound to 127.0.0.1. */
  constructor(baseURL: string) {
    super()
    const base = new URL(baseURL)
    if (base.protocol !== 'http:' || base.hostname !== '127.0.0.1' || base.username || base.password
      || base.pathname !== '/' || base.search || base.hash) throw new Error('mock server must be an HTTP IPv4 loopback origin')
    this.origin = base.origin
  }

  override async listModels(provider: string): Promise<LlmModelInfo[]> {
    return (await discoverMockPlanModels(this.origin)).map(model => ({ provider, ...model }))
  }

  override async * stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    const response = await fetch(new URL('/v1/responses', this.origin), {
      method: 'POST', redirect: 'error', ...(options.signal === undefined ? {} : { signal: options.signal }),
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify(projectMockPlanRequest(options)),
    })
    if (!response.ok || response.body === null) throw new Error(`mock response HTTP ${response.status}`)
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    const projection = new MockResponsesProjection()
    let buffered = ''
    let completed = false
    try {
      while (true) {
        const part = await reader.read()
        buffered += decoder.decode(part.value, { stream: !part.done })
        buffered = buffered.replace(/\r\n/g, '\n')
        if (buffered.length > 1_000_000) throw new Error('mock stream frame too large')
        let position: number
        while ((position = buffered.indexOf('\n\n')) >= 0) {
          const frame = buffered.slice(0, position)
          buffered = buffered.slice(position + 2)
          const lines = frame.split('\n').filter(line => line.startsWith('data:'))
          if (lines.length === 0) continue
          if (lines.length !== 1) throw new Error('invalid mock SSE frame')
          const payload = lines[0]!.slice(5).trim()
          if (payload === '[DONE]') {
            if (!completed) throw new Error('mock stream ended before completion')
            continue
          }
          const raw: unknown = JSON.parse(payload)
          if (typeof raw !== 'object' || raw === null || !('type' in raw) || typeof raw.type !== 'string'
            || !['response.output_text.delta', 'response.output_text.done', 'response.output_item.added',
              'response.output_item.done', 'response.function_call_arguments.delta', 'response.completed'].includes(raw.type)) {
            throw new Error('unsupported mock event')
          }
          const event = raw as Parameters<MockResponsesProjection['accept']>[0]
          if (event.type === 'response.completed') completed = true
          for (const chunk of projection.accept(event)) {
            if (chunk.type === 'tool-call-delta') yield { ...chunk, id: brandString<ToolCallId>(chunk.id) }
            else if (chunk.type === 'block-end') {
              if (chunk.block.type === 'tool-call') yield { ...chunk, block: { ...chunk.block, id: brandString<ToolCallId>(chunk.block.id) } }
              else yield { ...chunk, block: chunk.block }
            } else yield chunk
          }
        }
        if (part.done) break
      }
      if (!completed || buffered.trim()) throw new Error('incomplete mock stream')
    } finally {
      await reader.cancel()
      reader.releaseLock()
    }
  }
}
