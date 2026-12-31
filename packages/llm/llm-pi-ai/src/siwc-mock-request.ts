/** Translate the supported DSH text and tool history into a mock Responses request. */
import type { GenerateOptions } from '@deepseek-ai/dsh-llm'

/**
 * Build a mock request. Unsupported model controls and content fail closed.
 * @param options - DSH model request.
 * @returns A credential-free mock request.
 */
export function projectMockPlanRequest(options: GenerateOptions) {
  if (!options.model.trim()) throw new Error('model is required')
  if (options.temperature !== undefined || options.maxTokens !== undefined || options.stop !== undefined
    || options.reasoningEffort !== undefined || options.toolHistory !== undefined) throw new Error('unsupported request option')
  const instructions: string[] = options.system === undefined ? [] : [options.system]
  const input: Array<Record<string, string>> = []
  let hasInput = false
  for (const message of options.messages) {
    if (message.role === 'system') {
      if (hasInput) throw new Error('non-leading system message')
      for (const block of message.content) {
        if (block.type !== 'text') throw new Error('unsupported system content')
        instructions.push(block.text)
      }
      continue
    }
    hasInput = true
    if (message.role === 'tool') {
      const parts: string[] = []
      for (const block of message.content) {
        if (block.type !== 'text') throw new Error('unsupported tool result content')
        parts.push(block.text)
      }
      input.push({ type: 'function_call_output', call_id: message.toolCallId, output: parts.join('') })
      continue
    }
    for (const block of message.content) {
      if (block.type === 'text') input.push({ role: message.role, content: block.text })
      else if (message.role === 'assistant' && block.type === 'tool-call') {
        input.push({ type: 'function_call', call_id: block.id, name: block.name, arguments: block.arguments })
      } else throw new Error('unsupported message content')
    }
  }
  return {
    model: options.model,
    input,
    ...(instructions.length ? { instructions: instructions.join('\n') } : {}),
    ...(options.tools?.length ? { tools: options.tools.map(tool => ({
      type: 'function', name: tool.name, description: tool.description, parameters: tool.parameters,
    })) } : {}),
    store: false,
    stream: true,
  }
}
