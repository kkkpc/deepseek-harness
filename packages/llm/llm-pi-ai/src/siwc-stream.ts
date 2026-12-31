/** An isolated Responses-event projection for mock testing; it is not a registered LLM adapter. */
type WireEvent =
  | { type: 'response.output_text.delta'; output_index: number; content_index: number; delta: string }
  | { type: 'response.output_text.done'; output_index: number; content_index: number; text: string }
  | { type: 'response.output_item.added'; output_index: number; item: { type: 'function_call'; call_id: string; name: string; arguments: string } }
  | { type: 'response.function_call_arguments.delta'; output_index: number; delta: string }
  | { type: 'response.output_item.done'; output_index: number; item: { type: 'function_call'; call_id: string; name: string; arguments: string } }
  | { type: 'response.completed' }

type Chunk =
  | { type: 'block-start'; index: number; blockType: 'text' | 'tool-call' }
  | { type: 'text-delta'; index: number; text: string }
  | { type: 'tool-call-delta'; index: number; id: string; name?: string; argumentsDelta: string }
  | { type: 'block-end'; index: number; block: { type: 'text'; text: string } | { type: 'tool-call'; id: string; name: string; arguments: string } }
  | { type: 'finish'; reason: { kind: 'stop' | 'tool-calls' } }

type TextState = { index: number; text: string; closed: boolean }
type ToolState = { index: number; id: string; name: string; args: string; closed: boolean }

/** Fold the supported mock events into DSH-shaped stream chunks. */
export class MockResponsesProjection {
  private nextIndex = 0
  private readonly texts = new Map<string, TextState>()
  private readonly tools = new Map<number, ToolState>()
  private finished = false

  /** @param event - a synthetic Responses event; callers must validate external data before calling.
   * @returns Newly projected chunks.
   */
  accept(event: WireEvent): Chunk[] {
    if (this.finished) throw new Error('event after completion')
    switch (event.type) {
      case 'response.output_text.delta': {
        const key = `${event.output_index}:${event.content_index}`
        let state = this.texts.get(key)
        const chunks: Chunk[] = []
        if (state === undefined) {
          state = { index: this.nextIndex++, text: '', closed: false }
          this.texts.set(key, state)
          chunks.push({ type: 'block-start', index: state.index, blockType: 'text' })
        }
        if (state.closed) throw new Error('text already closed')
        state.text += event.delta
        chunks.push({ type: 'text-delta', index: state.index, text: event.delta })
        return chunks
      }
      case 'response.output_text.done': {
        const key = `${event.output_index}:${event.content_index}`
        let state = this.texts.get(key)
        const chunks: Chunk[] = []
        if (state === undefined) {
          state = { index: this.nextIndex++, text: event.text, closed: false }
          this.texts.set(key, state)
          chunks.push({ type: 'block-start', index: state.index, blockType: 'text' })
        } else if (state.text !== event.text) throw new Error('text mismatch')
        if (state.closed) throw new Error('text already closed')
        state.closed = true
        chunks.push({ type: 'block-end', index: state.index, block: { type: 'text', text: state.text } })
        return chunks
      }
      case 'response.output_item.added': {
        if (this.tools.has(event.output_index) || !event.item.call_id || !event.item.name) throw new Error('invalid tool start')
        const state: ToolState = { index: this.nextIndex++, id: event.item.call_id, name: event.item.name, args: event.item.arguments, closed: false }
        this.tools.set(event.output_index, state)
        return [
          { type: 'block-start', index: state.index, blockType: 'tool-call' },
          { type: 'tool-call-delta', index: state.index, id: state.id, name: state.name, argumentsDelta: state.args },
        ]
      }
      case 'response.function_call_arguments.delta': {
        const state = this.tools.get(event.output_index)
        if (state === undefined || state.closed) throw new Error('missing tool start')
        state.args += event.delta
        return [{ type: 'tool-call-delta', index: state.index, id: state.id, argumentsDelta: event.delta }]
      }
      case 'response.output_item.done': {
        const state = this.tools.get(event.output_index)
        if (state === undefined || state.closed || state.id !== event.item.call_id || state.name !== event.item.name || state.args !== event.item.arguments) {
          throw new Error('tool completion mismatch')
        }
        state.closed = true
        return [{ type: 'block-end', index: state.index, block: { type: 'tool-call', id: state.id, name: state.name, arguments: state.args } }]
      }
      case 'response.completed':
        if ([...this.texts.values(), ...this.tools.values()].some(state => !state.closed)) throw new Error('unfinished response')
        this.finished = true
        return [{ type: 'finish', reason: { kind: this.tools.size > 0 ? 'tool-calls' : 'stop' } }]
    }
  }
}
