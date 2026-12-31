/** A loopback-only model-discovery client for SIWC prototype tests. */
export interface MockPlanModel {
  id: string
  name: string
}

/**
 * Read a synthetic model catalog from a local mock server.
 * @param baseURL - an HTTP URL on the IPv4 loopback address.
 * @param signal - optional request cancellation.
 * @returns visible synthetic models in server order.
 */
export async function discoverMockPlanModels(baseURL: string, signal?: AbortSignal): Promise<MockPlanModel[]> {
  const base = new URL(baseURL)
  if (base.protocol !== 'http:' || base.hostname !== '127.0.0.1' || base.username || base.password
    || base.pathname !== '/' || base.search || base.hash) throw new Error('mock server must be an HTTP IPv4 loopback origin')
  const response = await fetch(new URL('/v1/models', base), { ...(signal === undefined ? {} : { signal }), redirect: 'error' })
  if (!response.ok) throw new Error(`mock catalog returned HTTP ${response.status}`)
  const text = await response.text()
  if (text.length > 1_000_000) throw new Error('mock catalog exceeds size limit')
  const value: unknown = JSON.parse(text)
  if (typeof value !== 'object' || value === null || !('models' in value) || !Array.isArray(value.models)) {
    throw new Error('invalid mock catalog')
  }
  const models: MockPlanModel[] = []
  const seen = new Set<string>()
  for (const entry of value.models) {
    if (typeof entry !== 'object' || entry === null || !('visibility' in entry)) throw new Error('invalid mock model')
    if (entry.visibility !== 'list') continue
    if (!('slug' in entry) || typeof entry.slug !== 'string' || !entry.slug
      || !('display_name' in entry) || typeof entry.display_name !== 'string' || !entry.display_name
      || seen.has(entry.slug)) throw new Error('invalid mock model')
    seen.add(entry.slug)
    models.push({ id: entry.slug, name: entry.display_name })
  }
  return models
}
