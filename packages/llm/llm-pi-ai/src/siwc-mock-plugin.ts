/** Test-only Cordis plugin that mounts a loopback mock LLM adapter. */
import type { Context } from '@deepseek-ai/cordis'
import { MockPlanHttpAdapter } from './siwc-mock-http.ts'

export const name = 'siwc-mock-provider'
export const inject = ['llm']

/** @param ctx - Cordis context. @param config - local mock server URL. */
export function apply(ctx: Context, config: { baseURL: string }): void {
  ctx.llm.registerAdapter(['siwc-mock'], new MockPlanHttpAdapter(config.baseURL))
}
