import { NoRetryError } from '../lib/http'

/**
 * Local estimate of the free YouTube Data API quota (10,000 units per day, reset at midnight Pacific Time).
 *
 * This is only OpenSong's own count on this device. The key may also be used elsewhere, so the real remaining
 * quota can be lower. When Google itself answers "quota exceeded", that answer wins and requests pause until
 * the next Pacific day.
 */
export const DAILY_QUOTA = 10_000
/** Documented unit costs of the calls OpenSong makes. */
export const COST = { search: 100, list: 1 } as const

const KEY = 'opensong:yt-quota'

interface Stored { day: string; used: number; exhausted: boolean }
export interface QuotaState { day: string; used: number; remaining: number; exhausted: boolean; limit: number }

/** The calendar day in Pacific Time, which is when YouTube's quota resets. */
export function pacificDay(now = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

const listeners = new Set<() => void>()
export const onQuotaChange = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

function read(now: number): Stored {
  const day = pacificDay(now)
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Stored> | null
    if (s && s.day === day && Number.isFinite(s.used)) return { day, used: Math.max(0, s.used!), exhausted: !!s.exhausted }
  } catch { /* storage unavailable or corrupt: start the day fresh */ }
  return { day, used: 0, exhausted: false }
}
function write(s: Stored) {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode: the count just won't persist */ }
  listeners.forEach((l) => l())
}

export function getQuota(now = Date.now()): QuotaState {
  const s = read(now)
  return { day: s.day, used: s.used, remaining: Math.max(0, DAILY_QUOTA - s.used), exhausted: s.exhausted || s.used >= DAILY_QUOTA, limit: DAILY_QUOTA }
}

export const canSpend = (units: number, now = Date.now()) => { const q = getQuota(now); return !q.exhausted && q.used + units <= DAILY_QUOTA }
export function addUsage(units: number, now = Date.now()) { const s = read(now); s.used += units; write(s) }
export function markExhausted(now = Date.now()) { const s = read(now); s.exhausted = true; write(s) }
export function resetQuotaCounter() { try { localStorage.removeItem(KEY) } catch { /* ignore */ } listeners.forEach((l) => l()) }

export type YouTubeErrorKind = 'quota' | 'invalid-key' | 'not-enabled' | 'referrer-blocked' | 'network' | 'other'

const MESSAGES: Record<YouTubeErrorKind, string> = {
  quota: 'YouTube’s free daily quota is used up. It resets at midnight Pacific Time. Your library and the other sources keep working.',
  'invalid-key': 'YouTube rejected this API key. Check that it was copied completely.',
  'not-enabled': 'The key works, but “YouTube Data API v3” is not enabled for its Google Cloud project.',
  'referrer-blocked': 'The key is restricted to other website addresses. Add this site’s address to the key’s allowed referrers.',
  network: 'Could not reach YouTube. Check your connection.',
  other: 'YouTube returned an error.',
}

export class YouTubeError extends NoRetryError {
  kind: YouTubeErrorKind
  constructor(kind: YouTubeErrorKind, detail?: string) { super(MESSAGES[kind] + (kind === 'other' && detail ? ` (${detail})` : '')); this.name = 'YouTubeError'; this.kind = kind }
}

interface GoogleErrorBody { error?: { message?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] } }

/** Map an HTTP status plus Google's error body to one of the cases the UI explains. */
export function classifyYouTubeError(status: number, body: unknown): YouTubeErrorKind {
  const e = (body as GoogleErrorBody | null)?.error
  const reasons = [...(e?.errors ?? []), ...(e?.details ?? [])].map((x) => x?.reason ?? '')
  const has = (...r: string[]) => reasons.some((x) => r.includes(x))
  if (has('quotaExceeded', 'dailyLimitExceeded', 'RATE_LIMIT_EXCEEDED')) return 'quota'
  if (has('keyInvalid', 'API_KEY_INVALID') || (status === 400 && /api key not valid/i.test(e?.message ?? ''))) return 'invalid-key'
  if (has('accessNotConfigured', 'SERVICE_DISABLED')) return 'not-enabled'
  if (has('ipRefererBlocked', 'API_KEY_HTTP_REFERRER_BLOCKED', 'API_KEY_IP_ADDRESS_BLOCKED')) return 'referrer-blocked'
  if (status === 0) return 'network'
  return 'other'
}
