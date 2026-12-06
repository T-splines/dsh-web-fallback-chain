/**
 * `dsh-web-providers` — the search and fetch legs this deployment actually uses.
 *
 * ## Why one package instead of one per vendor
 *
 * Every leg here is the same shape: an HTTP call with a bearer key, a response
 * envelope to unwrap, and a handful of failure codes worth translating into the
 * seam's vocabulary. Splitting that into four packages would duplicate the key
 * loading, the timeout handling and the error mapping four times, and the copies
 * would drift. The vendor-specific part of each leg is genuinely small, so it
 * lives in one file per vendor while the shared plumbing lives in `http.js`.
 *
 * ## What each leg declares
 *
 * - **AnySearch** — `/v1/search` and `/v1/extract`. The only leg that won on
 *   bot-walled sites (oschina, Reddit) in the benchmark behind these plugins.
 *   Also exposes 17 vertical domains with their own sub-domains and required
 *   params, which is a *different* capability from general web search: the same
 *   query `cordis registerService` returns the EU research database from general
 *   search and the actual source docs from `code.doc`. Vertical routing is opt-in
 *   per call, never guessed.
 * - **Tavily** — `/search` and `/extract`, plus `/crawl` and `/map`, which no
 *   other leg here offers. Its free tier is monthly (~1500 calls), not daily, so
 *   it is ranked below AnySearch for the hot path.
 * - **DeepSeek** — `/v1/tools/search` and `/v1/tools/fetch`. Best relevance and
 *   the only leg with real index dates; billed per successful request. Its fetch
 *   degrades silently (HTTP 200 + site footer), which is why the fetch chain's
 *   `minBodyChars` exists.
 *
 * ## Credentials
 *
 * Read from the environment at call time, never cached at mount, because the
 * harness snapshots `.env` into `process.env` at boot and a key rotated in the
 * file is invisible until restart — reporting `available() === false` on every
 * call keeps that visible instead of failing once and looking healthy after.
 *
 * @module dsh-web-fallback-chain/providers/http
 */

import z from '@deepseek-ai/schemastery'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'web-providers'

/** The web seam these providers register into. */
export const inject = ['web']

/** Provider ids this package can register. */
export const SEARCH_IDS = ['deepseek-search-rich', 'anysearch', 'tavily']
export const FETCH_IDS = ['deepseek-fetch-rich', 'anysearch', 'tavily']

export const Config = z.object({
  /** Which legs to mount. Empty means all of them; a leg without a key stays registered but unavailable. */
  enable: z.array(z.string()).default([]).volatile(),
  /** Per-request timeout in milliseconds. */
  timeoutMs: z.number().min(1000).default(30000).volatile(),
  /** Redirect hops a leg may follow (only the legs that fetch raw HTML care). */
  maxRedirects: z.number().min(0).max(10).default(5).volatile(),
  /** Send `need_content: true` to DeepSeek search (bigger payload, same price). */
  deepseekNeedContent: z.boolean().default(false).volatile(),
  /** AnySearch vertical domain routing: off by default, because it is a different query, not a refinement. */
  anysearchTag: z.string().default('').volatile(),
  /** Extra AnySearch vertical params, as `key=value,key2=value2`. */
  anysearchParams: z.string().default('').volatile(),
})

export { Config as default }

/** Options that would leak a key into a log line. */
const SECRET_HEADER = /authorization/i

/**
 * The machine-routable code for an HTTP status, in the seam's vocabulary.
 *
 * The seam distinguishes "the provider is unusable" from "this request failed";
 * a 401/403 is the former (a rotated or missing key) and must not be retried by
 * a chain, while a 5xx is the latter and should fall through.
 *
 * @param status - HTTP status.
 * @returns the code string a chain can branch on.
 */
export function codeForStatus(status) {
  if (status === 401 || status === 403) return 'WEB_PROVIDER_UNAUTHORIZED'
  if (status === 429) return 'WEB_PROVIDER_RATE_LIMITED'
  if (status >= 500) return 'WEB_PROVIDER_UNAVAILABLE'
  return 'WEB_PROVIDER_ERROR'
}

/** A WebError-shaped error: a `code` the seam and the chains understand. */
export function providerError(message, code) {
  return Object.assign(new Error(message), { code })
}

/**
 * One HTTP call, with the parts every leg needs.
 *
 * Returns the parsed JSON body; throws a coded error otherwise. Deliberately no
 * retry: a chain already retries by moving to the next leg, and a hidden retry
 * inside a leg would make the chain's per-leg timing meaningless.
 *
 * @param options - `{url, method, headers, body, timeoutMs, signal, provider}`.
 * @returns the parsed response body.
 */
export async function callJson({ url, method = 'GET', headers = {}, body, timeoutMs = 30000, signal, provider }) {
  const controller = new AbortController()
  let didTimeout = false
  const onAbort = () => controller.abort(signal?.reason)
  if (signal?.aborted) throw providerError(`${provider}: cancelled before the request`, 'WEB_PROVIDER_UNAVAILABLE')
  signal?.addEventListener?.('abort', onAbort, { once: true })
  const timer = setTimeout(() => {
    didTimeout = true
    controller.abort(new Error('timeout'))
  }, timeoutMs)
  let response
  let text
  try {
    response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: controller.signal,
    })
    text = await response.text()
  } catch (error) {
    if (didTimeout) {
      throw providerError(`${provider}: no answer within ${timeoutMs}ms`, 'WEB_FETCH_TIMEOUT')
    }
    if (signal?.aborted) {
      throw providerError(`${provider}: cancelled`, 'WEB_PROVIDER_UNAVAILABLE')
    }
    throw providerError(`${provider}: ${String(error?.message ?? error)}`, 'WEB_PROVIDER_UNAVAILABLE')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener?.('abort', onAbort)
  }

  if (!response.ok) {
    throw providerError(
      `${provider}: HTTP ${response.status} ${text.slice(0, 200)}`,
      codeForStatus(response.status),
    )
  }
  try {
    return JSON.parse(text)
  } catch {
    throw providerError(`${provider}: response was not JSON (${text.slice(0, 120)})`, 'WEB_PROVIDER_ERROR')
  }
}

/** Build an `Authorization` header for a bearer key, or nothing when absent. */
export function bearer(key) {
  return key ? { Authorization: `Bearer ${key}` } : {}
}

/** Read an env var at call time (see the module note about the boot snapshot). */
export function keyFrom(env, name) {
  const value = env?.[name]
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/**
 * Read a credential the way the product does: the credential service first, then
 * the ambient environment.
 *
 * Because the seam's `available()` is synchronous while `credentials.resolve()`
 * is asynchronous, we warm a cached store presence value on construction and
 * lazily refresh it in the background (and on every `resolve()` call) so a key
 * saved via the DSH settings UI is visible to synchronous `available()` checks
 * instead of being skipped forever by the fallback chains.
 *
 * @param options - `{ credentials, env, name }`; `credentials` may be undefined on a
 *   deployment without the service, in which case this degrades to the env read.
 * @returns an object with a synchronous `peek()` and an async `resolve()`.
 */
export function credentialSource({ credentials, env, name }) {
  const ambient = () => keyFrom(env, name)
  let cachedStoreValue
  let lastProbeAt = 0
  let probing = false
  const REFRESH_INTERVAL_MS = 5000

  async function resolveFromStore() {
    if (credentials === undefined || typeof credentials.resolve !== 'function') return undefined
    try {
      let ref = name
      try {
        const mod = await import('@deepseek-ai/dsh-credentials')
        if (typeof mod?.credentialRef === 'function') ref = mod.credentialRef(name)
      } catch {
        // Plain node test environment without `@deepseek-ai/dsh-credentials` installed.
      }
      const resolved = await credentials.resolve(ref)
      const value = typeof resolved?.value === 'string' && resolved.value.length > 0
        ? resolved.value
        : (typeof resolved === 'string' && resolved.length > 0 ? resolved : undefined)
      cachedStoreValue = value
      lastProbeAt = Date.now()
      return value
    } catch {
      cachedStoreValue = undefined
      lastProbeAt = Date.now()
      return undefined
    }
  }

  function triggerRefresh() {
    if (probing || credentials === undefined || typeof credentials.resolve !== 'function') return
    probing = true
    resolveFromStore().finally(() => { probing = false })
  }

  // Warm the cache immediately so `available()` reflects UI-saved keys right after boot.
  triggerRefresh()

  return {
    /** Synchronous availability probe: checks ambient env first, then cached store key. */
    peek() {
      const envVal = ambient()
      if (envVal !== undefined) return envVal
      if (credentials !== undefined) {
        if (typeof credentials.peek === 'function') {
          try {
            const direct = credentials.peek(name)
            if (typeof direct === 'string' && direct.length > 0) return direct
          } catch { /* ignore */ }
        }
        if (Date.now() - lastProbeAt > REFRESH_INTERVAL_MS) triggerRefresh()
        if (cachedStoreValue !== undefined) return cachedStoreValue
      }
      return undefined
    },
    /**
     * The value to authenticate with: the store first, ambient second.
     *
     * A rejected lookup must not fail the call: the whole point of a fallback chain
     * is that one leg being misconfigured produces the next leg, not an exception.
     */
    async resolve() {
      const fromStore = await resolveFromStore()
      if (fromStore !== undefined) return fromStore
      return ambient()
    },
  }
}

/** Collect the headers that are safe to log. */
export function redactHeaders(headers) {
  const out = {}
  for (const [k, v] of Object.entries(headers ?? {})) out[k] = SECRET_HEADER.test(k) ? '<redacted>' : v
  return out
}
