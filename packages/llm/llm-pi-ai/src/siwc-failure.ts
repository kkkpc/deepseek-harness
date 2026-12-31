/** Classify ChatGPT plan failures before an adapter decides whether to retry. */
export type SiwcFailureAction = 'pause-limit' | 'pause-auth' | 'stop-ineligible' | 'retry' | 'pause'

/**
 * Select the safe response to a failed ChatGPT plan request.
 * @param status - HTTP status, if received.
 * @param code - structured provider error code, if present.
 * @param retries - retries already attempted after the initial request.
 * @returns The action for this failure. This does not switch models, accounts or billing paths.
 */
export function classifySiwcFailure(status: number | undefined, code: string | undefined, retries: number): SiwcFailureAction {
  if (code === 'subscription_sharing_usage_limit_exceeded' || status === 429) return 'pause-limit'
  if (code === 'subscription_sharing_user_not_eligible') return 'stop-ineligible'
  if (status === 401 || code === 'subscription_sharing_invalid_user') return 'pause-auth'
  if (status === 403) return 'pause'
  if (code === 'subscription_sharing_unsupported_capability' || code === 'subscription_sharing_route_not_supported') return 'pause'
  if ((status === 503 || status === undefined) && Number.isInteger(retries) && retries >= 0 && retries < 2) return 'retry'
  return 'pause'
}
