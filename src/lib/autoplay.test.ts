import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSettings } from '../store/settings'
import type { Track } from '../types'
import { BATCH, NET_COOLDOWN_MS, NET_FAIL_PAUSE_MS, generateAutoTracks, pickAutoTracks, resetAutoplayNetwork, trackKey, type PickInput } from './autoplay'
import { db } from './db'
import { buildAffinity } from './recommend'

const T = (id: string, artist: string, extra: Partial<Track> = {}): Track => ({ id, title: 'Song ' + id, artist, source: 'jamendo', availability: 'full', streamUrl: `https://x.test/${id}.mp3`, ...extra })
const base = (over: Partial<PickInput> = {}): PickInput => ({
  seed: T('seed', 'Seed Artist', { genre: 'jazz' }), pool: [], aff: buildAffinity([], [], []), avoidIds: new Set(), avoidKeys: new Set(), recentArtists: [], favouriteIds: new Set(), seedGenres: ['jazz'], rnd: () => 0, ...over,
})
const ids = (l: Track[]) => l.map((t) => t.id)

describe('pickAutoTracks: what may be recommended', () => {
  it('never the playing song, anything to avoid, the same song under another id, or something that cannot be played', () => {
    const pool = [
      T('seed', 'Seed Artist'), T('queued', 'A'), T('recent', 'B'),
      T('dupe', 'Seed Artist', { title: 'Song seed' }), // same artist + title as the seed
      T('meta', 'C', { availability: 'metadata', streamUrl: undefined }), T('ext', 'D', { availability: 'external' }),
      T('ok1', 'E'), T('ok2', 'F'),
    ]
    const out = pickAutoTracks(base({ pool, avoidIds: new Set(['queued', 'recent']), avoidKeys: new Set([trackKey(T('seed', 'Seed Artist'))]) }))
    expect(ids(out).sort()).toEqual(['ok1', 'ok2'])
  })
  it('does not list one recording twice', () => {
    const pool = [T('a1', 'X', { title: 'Same' }), T('a2', 'X', { title: 'same' }), T('b', 'Y')]
    expect(pickAutoTracks(base({ pool })).filter((t) => t.artist === 'X')).toHaveLength(1)
  })
  it('keeps YouTube out of the automatic queue unless the user is already listening to YouTube', () => {
    const yt = T('youtube:AAAAAAAAAAA', 'Z', { source: 'youtube', youtubeId: 'AAAAAAAAAAA', streamUrl: undefined })
    expect(pickAutoTracks(base({ pool: [yt, T('ok', 'E')] })).map((t) => t.id)).toEqual(['ok'])
    const seed = T('youtube:BBBBBBBBBBB', 'Q', { source: 'youtube', youtubeId: 'BBBBBBBBBBB', streamUrl: undefined })
    expect(pickAutoTracks(base({ seed, pool: [yt, T('ok', 'E')] })).map((t) => t.id)).toContain('youtube:AAAAAAAAAAA')
  })
  it('never recommends an artist the user keeps skipping', () => {
    const now = Date.now()
    const skips = Array.from({ length: 4 }, (_, i) => ({ trackId: 's' + i, title: 't', artist: 'Skipped Band', source: 'x', startedAt: now - i * 1000, listened: 4, counted: false, skipped: true }))
    const out = pickAutoTracks(base({ aff: buildAffinity(skips, [], [], now), pool: [T('bad', 'Skipped Band'), T('good', 'Other')] }))
    expect(ids(out)).toEqual(['good'])
  })
})

describe('pickAutoTracks: what is preferred', () => {
  it('ranks the same genre, favourites and listened-to artists above unrelated songs', () => {
    const pool = [T('rock', 'R', { genre: 'rock' }), T('jazz', 'J', { genre: 'jazz' }), T('fav', 'F', { genre: 'rock' })]
    const out = pickAutoTracks(base({ pool, favouriteIds: new Set(['fav']) }))
    expect(ids(out)).toEqual(['jazz', 'fav', 'rock'])
  })
  it('prefers artists you have been listening to', () => {
    const now = Date.now()
    const hist = Array.from({ length: 5 }, (_, i) => ({ trackId: 'h' + i, title: 't' + i, artist: 'Loved', source: 'x', startedAt: now - i * 1000, listened: 200, duration: 200, counted: true, skipped: false }))
    const out = pickAutoTracks(base({ aff: buildAffinity(hist, [], [], now), pool: [T('meh', 'Meh'), T('loved', 'Loved')] }))
    expect(ids(out)[0]).toBe('loved')
  })
  it('spreads the batch over different artists first, and never plays the same artist twice in a row when it can avoid it', () => {
    const pool = [...Array.from({ length: 6 }, (_, i) => T('a' + i, 'Artist A', { genre: 'jazz' })), T('b', 'Artist B'), T('c', 'Artist C'), T('d', 'Artist D')]
    const out = pickAutoTracks(base({ pool, limit: 4 }))
    expect(new Set(out.map((t) => t.artist)).size).toBe(4)
    const seq = pickAutoTracks(base({ pool, limit: 6 }))
    for (let i = 1; i < seq.length; i++) expect(seq[i].artist === seq[i - 1].artist && seq.some((t, k) => k > i && t.artist !== seq[i].artist)).toBe(false)
  })
  it('does not start with the artist that just played', () => {
    const out = pickAutoTracks(base({ pool: [T('same', 'Seed Artist', { genre: 'jazz' }), T('other', 'Other', { genre: 'jazz' })] }))
    expect(out[0].id).toBe('other')
  })
  it('still fills the queue from a tiny library, by relaxing variety rather than going silent', () => {
    const pool = Array.from({ length: 5 }, (_, i) => T('a' + i, 'Only Artist'))
    expect(pickAutoTracks(base({ pool, limit: 5 })).length).toBe(3) // up to three per artist, then it stops rather than looping on one artist
  })
})

describe('generateAutoTracks: data and network use', () => {
  const seed = T('seed', 'Seed Artist', { genre: 'jazz' })
  const req = (over = {}) => ({ seed, queue: [seed], index: 0, failed: new Set<string>(), ...over })
  const put = async (n: number, prefix = 'lib') => { await db.tracks.bulkPut(Array.from({ length: n }, (_, i) => ({ ...T(`${prefix}${i}`, `Artist ${prefix}${i}`, { genre: 'jazz', source: 'local', availability: 'local' as const, streamUrl: undefined, blobKey: `${prefix}${i}` }) }))) }

  beforeEach(async () => {
    await Promise.all([db.tracks.clear(), db.history.clear(), db.favourites.clear(), db.playlists.clear(), db.catalog.clear(), db.follows.clear()])
    resetAutoplayNetwork()
    useSettings.getState().set({ autoPlayAvoidRecent: 25 })
  })

  it('uses what is on this device and makes no request when that is enough', async () => {
    await put(20)
    const fetchMore = vi.fn(async () => []), tagsFor = vi.fn(async () => [])
    const out = await generateAutoTracks(req(), { fetchMore, tagsFor })
    expect(out).toHaveLength(BATCH)
    expect(fetchMore).not.toHaveBeenCalled()
  })

  it('leaves out what was played recently, within the window the user chose', async () => {
    await put(8)
    const now = Date.now()
    await db.history.bulkAdd(Array.from({ length: 5 }, (_, i) => ({ trackId: `lib${i}`, title: 'x', artist: `Artist lib${i}`, source: 'local', startedAt: now - i * 1000, listened: 100, counted: true, skipped: false })))
    const out = await generateAutoTracks(req(), { fetchMore: async () => [], tagsFor: async () => [] })
    expect(ids(out).sort()).toEqual(['lib5', 'lib6', 'lib7'])
    useSettings.getState().set({ autoPlayAvoidRecent: 2 }) // a shorter window lets older plays come back (lib2..lib4 were 3-5 plays ago)
    const out2 = await generateAutoTracks(req(), { fetchMore: async () => [], tagsFor: async () => [] })
    expect(ids(out2)).toEqual(expect.arrayContaining(['lib2', 'lib3', 'lib4']))
    expect(ids(out2)).not.toContain('lib0')
  })

  it('asks the free sources by genre when the device has too little, at most once per cooldown', async () => {
    await put(2)
    let clock = 1_000_000
    const fetchMore = vi.fn(async (_s: Track, _g: string[]) => [T('net1', 'N1', { genre: 'jazz' }), T('net2', 'N2', { genre: 'jazz' })])
    const deps = { fetchMore, tagsFor: async () => [], now: () => clock }
    const out = await generateAutoTracks(req(), deps)
    expect(fetchMore).toHaveBeenCalledTimes(1)
    expect(fetchMore.mock.calls[0][1]).toEqual(['jazz'])
    expect(ids(out)).toEqual(expect.arrayContaining(['net1', 'net2']))
    await generateAutoTracks(req(), deps) // straight away again: no new request
    expect(fetchMore).toHaveBeenCalledTimes(1)
    clock += NET_COOLDOWN_MS + 1
    await generateAutoTracks(req(), deps)
    expect(fetchMore).toHaveBeenCalledTimes(2)
  })

  it('a failing source is not hammered: after a failure it waits, and the local result still comes back', async () => {
    await put(2)
    let clock = 5_000_000
    const fetchMore = vi.fn(async () => { throw new Error('down') })
    const deps = { fetchMore, tagsFor: async () => [], now: () => clock }
    const out = await generateAutoTracks(req(), deps)
    expect(ids(out).sort()).toEqual(['lib0', 'lib1'])
    clock += NET_COOLDOWN_MS + 1
    await generateAutoTracks(req(), deps)
    expect(fetchMore).toHaveBeenCalledTimes(1) // still paused
    clock += NET_FAIL_PAUSE_MS
    await generateAutoTracks(req(), deps)
    expect(fetchMore).toHaveBeenCalledTimes(2)
  })

  it('a song from the user\'s own files with no genre is never sent anywhere', async () => {
    await put(1)
    const local = T('mine', 'My Band', { source: 'local', availability: 'local', blobKey: 'k', streamUrl: undefined })
    const fetchMore = vi.fn(async () => []), tagsFor = vi.fn(async () => ['jazz'])
    await generateAutoTracks({ seed: local, queue: [local], index: 0, failed: new Set() }, { fetchMore, tagsFor })
    expect(tagsFor).not.toHaveBeenCalled()
    expect(fetchMore).not.toHaveBeenCalled()
  })

  it('a streamed song with no genre gets its genre from a metadata source, and only that is used to look for songs', async () => {
    const s = T('s', 'Web Band')
    const fetchMore = vi.fn(async (_s: Track, _g: string[]) => [T('n1', 'N1')]), tagsFor = vi.fn(async () => ['Ambient'])
    const out = await generateAutoTracks({ seed: s, queue: [s], index: 0, failed: new Set() }, { fetchMore, tagsFor })
    expect(tagsFor).toHaveBeenCalledWith('Web Band', undefined)
    expect(fetchMore.mock.calls[0][1]).toEqual(['ambient'])
    expect(ids(out)).toEqual(['n1'])
  })

  it('does not ask the network while offline', async () => {
    await put(1)
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const fetchMore = vi.fn(async () => [])
    await generateAutoTracks(req(), { fetchMore, tagsFor: async () => [] })
    expect(fetchMore).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('leaves out songs that failed earlier', async () => {
    await put(7)
    const out = await generateAutoTracks(req({ failed: new Set(['lib0']) }), { fetchMore: async () => [], tagsFor: async () => [] })
    expect(ids(out)).not.toContain('lib0')
  })
})
