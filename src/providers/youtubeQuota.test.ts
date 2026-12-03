import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { searchChannels, searchVideos, validateYouTubeKey, youtube } from './youtube'
import { DAILY_QUOTA, YouTubeError, addUsage, canSpend, classifyYouTubeError, getQuota, markExhausted, pacificDay, resetQuotaCounter } from './youtubeQuota'

// Everything here uses a stubbed `fetch` and hand-written response bodies shaped like Google's documented
// error format. These are MOCKED tests. They do not prove anything about the live YouTube Data API.

const ctx = { settings: { youtubeApiKey: 'SECRET-KEY-0123456789', jamendoFormat: 'mp32' as const, archiveFormat: 'mp3' as const } }
const quotaBody = { error: { code: 403, message: 'quota', errors: [{ reason: 'quotaExceeded', domain: 'youtube.quota' }] } }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } })
const vid = (id: string) => ({ id, snippet: { title: 'T ' + id, channelTitle: 'A' }, status: { embeddable: true } })

beforeEach(async () => { resetQuotaCounter(); await db.apiCache.clear() })
afterEach(() => vi.unstubAllGlobals())

describe('local quota estimate', () => {
  it('uses the Pacific calendar day, which is when YouTube resets the quota', () => {
    expect(pacificDay(Date.UTC(2026, 0, 15, 7, 59))).toBe('2026-01-14') // 23:59 PST on the 14th
    expect(pacificDay(Date.UTC(2026, 0, 15, 8, 0))).toBe('2026-01-15') // 00:00 PST on the 15th
  })
  it('counts spending, refuses to go past 10,000 units and starts fresh the next day', () => {
    const t0 = Date.UTC(2026, 5, 1, 20)
    addUsage(9_950, t0)
    expect(getQuota(t0)).toMatchObject({ used: 9_950, remaining: 50, exhausted: false })
    expect(canSpend(100, t0)).toBe(false)
    expect(canSpend(1, t0)).toBe(true)
    markExhausted(t0)
    expect(canSpend(1, t0)).toBe(false)
    const next = t0 + 24 * 3600_000
    expect(getQuota(next)).toMatchObject({ used: 0, exhausted: false, limit: DAILY_QUOTA })
  })
})

describe('error classification (mocked bodies)', () => {
  it('tells quota, bad key, API disabled and referrer problems apart', () => {
    expect(classifyYouTubeError(403, quotaBody)).toBe('quota')
    expect(classifyYouTubeError(400, { error: { message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] } })).toBe('invalid-key')
    expect(classifyYouTubeError(403, { error: { errors: [{ reason: 'accessNotConfigured' }] } })).toBe('not-enabled')
    expect(classifyYouTubeError(403, { error: { details: [{ reason: 'API_KEY_HTTP_REFERRER_BLOCKED' }] } })).toBe('referrer-blocked')
    expect(classifyYouTubeError(500, undefined)).toBe('other')
  })
})

describe('YouTube requests: quota, caching, pagination (mocked)', () => {
  it('records spend for real requests only, and a repeat search is served from cache for free', async () => {
    const f = vi.fn(async (u: string) => json(new URL(u).pathname.endsWith('/search') ? { items: [{ id: { videoId: 'AAAAAAAAAAA' } }] } : { items: [vid('AAAAAAAAAAA')] }))
    vi.stubGlobal('fetch', f)
    await youtube.search!('some song', ctx)
    expect(f).toHaveBeenCalledTimes(2)
    expect(getQuota().used).toBe(101) // search 100 + videos 1
    await youtube.search!('some song', ctx)
    expect(f).toHaveBeenCalledTimes(2)
    expect(getQuota().used).toBe(101)
  })

  it('does not search for one or two letters', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f)
    expect(await youtube.search!('ab', ctx)).toEqual({ tracks: [], albums: [], artists: [] })
    expect(f).not.toHaveBeenCalled()
  })

  it('merges identical simultaneous requests into one network call', async () => {
    const f = vi.fn(async (u: string) => json(new URL(u).pathname.endsWith('/search') ? { items: [] } : { items: [] }))
    vi.stubGlobal('fetch', f)
    await Promise.all([youtube.search!('same query', ctx), youtube.search!('same query', ctx), youtube.search!('same query', ctx)])
    expect(f).toHaveBeenCalledTimes(1)
    expect(getQuota().used).toBe(100)
  })

  it('when Google says the quota is exceeded: throws a clear error once, then stops calling YouTube until reset', async () => {
    const f = vi.fn(async () => json(quotaBody, 403))
    vi.stubGlobal('fetch', f)
    await expect(youtube.search!('first query', ctx)).rejects.toMatchObject({ kind: 'quota' })
    expect(f).toHaveBeenCalledTimes(1) // 403 is never retried
    expect(getQuota().exhausted).toBe(true)
    await expect(youtube.search!('second query', ctx)).rejects.toBeInstanceOf(YouTubeError)
    await expect(youtube.trending!(ctx)).rejects.toMatchObject({ kind: 'quota' })
    expect(f).toHaveBeenCalledTimes(1) // nothing further was sent
  })

  it('still serves cached results after the quota is used up', async () => {
    const f = vi.fn(async (u: string) => json(new URL(u).pathname.endsWith('/search') ? { items: [{ id: { videoId: 'AAAAAAAAAAA' } }] } : { items: [vid('AAAAAAAAAAA')] }))
    vi.stubGlobal('fetch', f)
    await youtube.search!('cached one', ctx)
    markExhausted()
    const r = await youtube.search!('cached one', ctx)
    expect(r.tracks).toHaveLength(1)
  })

  it('pages through results with the token Google returns, ignoring malformed tokens', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { urls.push(u); return json(new URL(u).pathname.endsWith('/search') ? { nextPageToken: 'CAUQAA', items: [{ id: { videoId: 'AAAAAAAAAAA' } }] } : { items: [vid('AAAAAAAAAAA')] }) }))
    const p1 = await searchVideos('paging test', ctx)
    expect(p1.nextPageToken).toBe('CAUQAA')
    await searchVideos('paging test', ctx, p1.nextPageToken)
    expect(new URL(urls[2]).searchParams.get('pageToken')).toBe('CAUQAA')
    await searchVideos('paging test', ctx, '<script>')
    expect(urls.some((u) => u.includes('script'))).toBe(false)
  })

  it('maps channel results to artists and drops malformed channel ids', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ items: [
      { id: { channelId: 'UC' + 'a'.repeat(22) }, snippet: { channelTitle: 'Some Artist - Topic' } },
      { id: { channelId: 'nope' }, snippet: { channelTitle: 'Bad' } },
    ] })))
    const a = await searchChannels('some artist', ctx)
    expect(a).toEqual([{ id: 'youtube:UC' + 'a'.repeat(22), name: 'Some Artist', source: 'youtube', sourceUrl: 'https://www.youtube.com/channel/UC' + 'a'.repeat(22) }])
  })
})

describe('API key validation (mocked)', () => {
  it('accepts a key YouTube accepts, and costs one unit', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ items: [] })))
    expect(await validateYouTubeKey('A'.repeat(39))).toEqual({ ok: true })
    expect(getQuota().used).toBe(1)
  })
  it('explains a rejected key without sending obviously malformed ones', async () => {
    const f = vi.fn(async () => json({ error: { code: 400, message: 'API key not valid.', details: [{ reason: 'API_KEY_INVALID' }] } }, 400))
    vi.stubGlobal('fetch', f)
    expect(await validateYouTubeKey('too short')).toMatchObject({ ok: false, kind: 'invalid-key' })
    expect(f).not.toHaveBeenCalled()
    expect(await validateYouTubeKey('B'.repeat(39))).toMatchObject({ ok: false, kind: 'invalid-key' })
  })
  it('reports a network failure as such', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    expect(await validateYouTubeKey('C'.repeat(39))).toMatchObject({ ok: false, kind: 'network' })
  })
})
