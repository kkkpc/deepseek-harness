import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import LlmRuntime, { LlmAdapter } from '@deepseek-ai/dsh-llm'
import type { GenerateOptions, StreamChunk, ToolCallId } from '@deepseek-ai/dsh-llm'
import { MockResponsesProjection } from '../src/siwc-stream.ts'
import { assemble } from './assemble.ts'

/** Test fixture with synthetic events; this does not implement an SIWC provider. */
class MockPlanAdapter extends LlmAdapter {
  override listModels(provider: string) {
    return Promise.resolve([{ provider, id: 'mock-model', name: 'Mock model' }])
  }

  async * stream(_options: GenerateOptions): AsyncIterable<StreamChunk> {
    const projection = new MockResponsesProjection()
    const chunks = [
      ...projection.accept({ type: 'response.output_text.delta', output_index: 0, content_index: 0, delta: 'hello' }),
      ...projection.accept({ type: 'response.output_text.done', output_index: 0, content_index: 0, text: 'hello' }),
      ...projection.accept({ type: 'response.completed' }),
    ]
    for (const chunk of chunks) {
      if (chunk.type === 'tool-call-delta') {
        yield { ...chunk, id: brandString<ToolCallId>(chunk.id) }
      } else if (chunk.type === 'block-end') {
        if (chunk.block.type === 'tool-call') {
          yield { ...chunk, block: { ...chunk.block, id: brandString<ToolCallId>(chunk.block.id) } }
        } else {
          yield { ...chunk, block: chunk.block }
        }
      } else yield chunk
    }
  }
}

describe('SIWC mock projection at the Harness LLM seam', () => {
  it('registers a test route, lists a model, and assembles streamed text', async () => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    const registration = ctx.llm.registerAdapter(['siwc-mock'], new MockPlanAdapter())
    expect(await ctx.llm.listModels('siwc-mock')).toEqual([{ provider: 'siwc-mock', id: 'mock-model', name: 'Mock model' }])
    const result = await assemble(ctx, { provider: 'siwc-mock', model: 'mock-model', messages: [] })
    expect(result.message.content).toEqual([{ type: 'text', text: 'hello' }])
    expect(result.finish).toEqual({ kind: 'stop' })
    registration()
  })
})
