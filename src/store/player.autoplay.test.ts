import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Track } from '../types'

// The audio backends are replaced by fakes that behave like the real ones at the level the store sees them:
// `load` starts a song, and the test fires the same `ended` / `nearEnd` events the real engine fires.
// The recommendation generator is replaced where a test needs to control it. This tests the QUEUE and PLAYBACK LOGIC,
// not real audio output (the browser tests do that) and not real provider responses.
const fake = vi.hoisted(() => {
  const engine = {
    events: {} as Record<string, (...a: unknown[]) => void>,
    loads: [] as { url: string; fade?: number }[],
    failUrls: new Set<string>(),
    ensureContext: () => undefined, pause: () => undefined, stop: () => undefined, seek: () => undefined,
    play: async () => undefined, setCrossfade: () => undefined, setVolume: () => undefined, setRate: () => undefined, duration: 200,
    async load(url: string, o: { fade?: number }) { engine.loads.push({ url, fade: o.fade }); if (engine.failUrls.has(url)) throw new Error('boom'); return 'processed' },
  }
  const yt = { events: {}, load: async () => undefined, stop: () => undefined, pause: () => undefined, play: async () => undefined, seek: () => undefined, setVolume: () => undefined, duration: 0 }
  return { engine, yt, gen: { fn: undefined as unknown as (req: unknown) => Promise<Track[]> } }
})
vi.mock('../audio/engine', () => ({ engine: fake.engine }))
vi.mock('../audio/ytPlayer', () => ({ yt: fake.yt, useYT: { setState: () => undefined, getState: () => ({ visible: false }) } }))
vi.mock('../lib/autoplay', async (orig) => ({ ...(await orig<typeof import('../lib/autoplay')>()), generateAutoTracks: (req: unknown) => fake.gen.fn(req) }))

import { isAuto } from '../lib/queueLogic'
import { useSettings } from './settings'
import { usePlayer } from './player'

const T = (id: string, extra: Partial<Track> = {}): Track => ({ id, title: id, artist: 'Artist ' + id, source: 'jamendo', availability: 'full', streamUrl: `https://x.test/${id}.mp3`, ...extra })
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0)) }
const ended = async () => { fake.engine.events.ended?.(); await flush() }
const loaded = () => fake.engine.loads.map((l) => l.url.replace('https://x.test/', '').replace('.mp3', ''))
const player = () => usePlayer.getState()
const ids = () => player().queue.map((t) => t.id)
let generate: ReturnType<typeof vi.fn>

beforeEach(async () => {
  fake.engine.loads.length = 0
  fake.engine.failUrls.clear()
  useSettings.getState().set({ autoPlay: true, crossfade: 0, autoPlayAvoidRecent: 25 })
  generate = vi.fn(async () => [T('r1'), T('r2'), T('r3')])
  fake.gen.fn = generate as unknown as (req: unknown) => Promise<Track[]>
  usePlayer.setState({ queue: [], index: 0, originalIds: null, status: 'idle', repeat: 'off', shuffle: false, autoLoading: false, autoNote: undefined })
  await player().clearQueue()
})

describe('auto-play next', () => {
  it('press play on one song and the next recommended song starts by itself when it ends', async () => {
    await player().playTrack(T('seed'))
    await flush()
    expect(loaded()).toEqual(['seed'])
    await ended()
    expect(generate).toHaveBeenCalled()
    expect(loaded()).toEqual(['seed', 'r1'])
    expect(player().queue[player().index].id).toBe('r1')
    expect(isAuto(player().queue[player().index])).toBe(true)
    await ended()
    expect(loaded()).toEqual(['seed', 'r1', 'r2'])
  })

  it('an empty queue triggers generation, seeded with the song that was playing', async () => {
    await player().playTrack(T('seed'))
    await flush()
    const req = generate.mock.calls[0][0] as { seed: Track; index: number }
    expect(req.seed.id).toBe('seed')
    expect(req.index).toBe(0)
  })

  it('tops the queue up in the background while songs play, before it runs out', async () => {
    await player().playTrack(T('seed'))
    await flush()
    expect(ids().slice(0, 4)).toEqual(['seed', 'r1', 'r2', 'r3']) // already queued before the first song ends
    expect(player().queue.slice(1).every(isAuto)).toBe(true)
  })

  it('the user\'s queue plays before recommendations, and songs added later never end up behind them', async () => {
    await player().playTrack(T('seed'))
    await flush()
    player().enqueue([T('mine1')])
    player().playNext([T('mine0')])
    player().enqueue([T('mine2')])
    expect(ids()).toEqual(['seed', 'mine0', 'mine1', 'mine2', 'r1', 'r2', 'r3'])
    await ended(); await ended(); await ended(); await ended()
    expect(loaded()).toEqual(['seed', 'mine0', 'mine1', 'mine2', 'r1'])
  })

  it('background top-ups never reorder or overwrite the user\'s songs, and only start when the queue runs low', async () => {
    await player().playQueue([T('a'), T('b'), T('c'), T('d'), T('e')], 0)
    await flush()
    expect(generate).not.toHaveBeenCalled() // four songs still waiting: no need yet
    await ended(); await ended() // now on 'c': two left, which is low
    await flush()
    expect(generate).toHaveBeenCalledTimes(1)
    expect(ids().slice(0, 5)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(player().queue.slice(0, 5).every((t) => !isAuto(t))).toBe(true)
    expect(ids().slice(5)).toEqual(['r1', 'r2', 'r3'])
  })

  it('does nothing when auto-play is off: no generation, and playback stops after the last queued song', async () => {
    player().setAutoPlay(false)
    await player().playQueue([T('a'), T('b')], 0)
    await flush()
    await ended(); await ended()
    expect(generate).not.toHaveBeenCalled()
    expect(loaded()).toEqual(['a', 'b'])
    expect(player().status).toBe('paused')
  })

  it('switching it off removes waiting recommendations but keeps the user\'s songs, which still play', async () => {
    await player().playTrack(T('seed'))
    await flush()
    player().enqueue([T('mine')])
    expect(ids()).toEqual(['seed', 'mine', 'r1', 'r2', 'r3'])
    player().setAutoPlay(false)
    expect(ids()).toEqual(['seed', 'mine'])
    expect(useSettings.getState().autoPlay).toBe(false)
    await ended(); await ended()
    expect(loaded()).toEqual(['seed', 'mine'])
    expect(player().status).toBe('paused')
  })

  it('skips a song that cannot be played and carries on with the next, and never recommends it again', async () => {
    fake.engine.failUrls.add('https://x.test/r1.mp3')
    await player().playTrack(T('seed'))
    await flush()
    await ended()
    expect(loaded()).toEqual(['seed', 'r1', 'r2'])
    expect(player().queue[player().index].id).toBe('r2')
    generate.mockClear()
    player().clearAuto(); await ended()
    const req = generate.mock.calls.at(-1)?.[0] as { failed: Set<string> }
    expect(req.failed.has('r1')).toBe(true)
  })

  it('does not get stuck when the last queued song fails: it asks for more and carries on', async () => {
    fake.engine.failUrls.add('https://x.test/bad.mp3')
    generate.mockResolvedValueOnce([T('bad')]).mockResolvedValueOnce([T('good')])
    await player().playTrack(T('seed'))
    await flush()
    await ended()
    expect(loaded()).toEqual(['seed', 'bad', 'good'])
    expect(player().queue[player().index].id).toBe('good')
    expect(player().status).toBe('playing')
  })

  it('ignores duplicates: a recommendation already in the queue is not added twice', async () => {
    generate.mockResolvedValue([T('seed'), T('r1'), T('r1'), T('r2')])
    await player().playTrack(T('seed'))
    await flush()
    expect(ids()).toEqual(['seed', 'r1', 'r2']) // not the playing song, and r1 only once
    await ended() // another top-up returns the same songs again: still no duplicates
    await flush()
    expect(new Set(ids()).size).toBe(ids().length)
  })

  it('a failing source does not stop playback: the song ends, playback pauses cleanly, and the next press works', async () => {
    generate.mockRejectedValue(new Error('provider down'))
    await player().playTrack(T('seed'))
    await flush()
    await ended()
    expect(player().status).toBe('paused')
    expect(player().autoNote).toMatch(/Could not find more/)
    expect(player().autoLoading).toBe(false)
    generate.mockResolvedValue([T('after')])
    await ended()
    expect(loaded()).toContain('after')
  })

  it('does not fire a second advance when "near the end" and "ended" both arrive', async () => {
    await player().playQueue([T('a'), T('b'), T('c'), T('d')], 0)
    await flush()
    useSettings.getState().set({ crossfade: 3 })
    fake.engine.events.nearEnd?.(); fake.engine.events.ended?.(); fake.engine.events.ended?.()
    await flush()
    expect(loaded()).toEqual(['a', 'b'])
    expect(loaded().length).toBe(2)
  })

  it('only one generation runs at a time, even if several songs end quickly', async () => {
    let release!: (t: Track[]) => void
    generate.mockImplementationOnce(() => new Promise<Track[]>((r) => { release = r }))
    await player().playTrack(T('seed'))
    await flush()
    fake.engine.events.ended?.(); fake.engine.events.ended?.(); fake.engine.events.ended?.()
    await flush()
    expect(generate).toHaveBeenCalledTimes(1)
    release([T('x1')])
    await flush()
    expect(loaded()).toEqual(['seed', 'x1'])
  })

  it('discards recommendations that arrive after the user started something else', async () => {
    let release!: (t: Track[]) => void
    generate.mockImplementationOnce(() => new Promise<Track[]>((r) => { release = r }))
    await player().playTrack(T('seed'))
    await flush()
    generate.mockImplementation(async () => [T('fresh')])
    await player().playQueue([T('other1'), T('other2'), T('other3'), T('other4')], 0) // the user picks a new list
    await flush()
    release([T('stale1'), T('stale2')])
    await flush()
    expect(ids()).toEqual(['other1', 'other2', 'other3', 'other4'])
    expect(ids()).not.toContain('stale1')
  })

  it('a manual skip while recommendations are loading does not get overridden', async () => {
    let release!: (t: Track[]) => void
    generate.mockImplementationOnce(() => new Promise<Track[]>((r) => { release = r }))
    await player().playTrack(T('seed'))
    await flush()
    fake.engine.events.ended?.()
    await flush()
    expect(player().autoLoading).toBe(true)
    await player().playQueue([T('chosen')], 0) // the user picks another song right now
    release([T('late')])
    await flush()
    expect(loaded().at(-1)).toBe('chosen')
    expect(loaded()).not.toContain('late')
  })
})

describe('existing playback behaviour is unchanged', () => {
  it('repeat all loops the queue and does not ask for recommendations', async () => {
    usePlayer.setState({ repeat: 'all' })
    await player().playQueue([T('a'), T('b')], 0)
    await flush()
    await ended(); await ended()
    expect(loaded()).toEqual(['a', 'b', 'a'])
    expect(generate).not.toHaveBeenCalled()
  })
  it('repeat one replays the same song', async () => {
    usePlayer.setState({ repeat: 'one' })
    await player().playQueue([T('a'), T('b')], 0)
    await flush()
    await ended()
    expect(loaded()).toEqual(['a'])
    expect(generate).not.toHaveBeenCalled()
  })
  it('crossfade still passes the fade time to the engine when moving to the next song', async () => {
    useSettings.getState().set({ crossfade: 4 })
    await player().playQueue([T('a'), T('b'), T('c'), T('d')], 0)
    await flush()
    fake.engine.events.nearEnd?.()
    await flush()
    expect(fake.engine.loads.at(-1)).toMatchObject({ fade: 4 })
  })
  it('shuffle keeps the user\'s songs ahead of recommendations, and turning it off restores the order', async () => {
    await player().playTrack(T('seed'))
    await flush()
    player().enqueue([T('m1'), T('m2'), T('m3')])
    player().toggleShuffle()
    const q = player().queue
    expect(q.slice(1, 4).every((t) => !isAuto(t))).toBe(true)
    expect(q.slice(4).every(isAuto)).toBe(true)
    player().toggleShuffle()
    expect(ids().slice(0, 4)).toEqual(['seed', 'm1', 'm2', 'm3'])
  })
  it('the previous button and Next still work by hand', async () => {
    await player().playQueue([T('a'), T('b'), T('c')], 0)
    await flush()
    await player().next(); await player().next(); await player().prev()
    expect(loaded()).toEqual(['a', 'b', 'c', 'b'])
  })
  it('reordering works inside a section only: your songs cannot be dragged below recommendations', async () => {
    await player().playTrack(T('seed'))
    await flush()
    player().enqueue([T('m1'), T('m2')])
    player().moveInQueue(2, 1)
    expect(ids().slice(0, 3)).toEqual(['seed', 'm2', 'm1'])
    player().moveInQueue(2, 4) // m1 below a recommendation: refused
    expect(ids().slice(0, 5)).toEqual(['seed', 'm2', 'm1', 'r1', 'r2'])
  })
  it('"add to my queue" turns a recommendation into one of your songs', async () => {
    await player().playTrack(T('seed'))
    await flush()
    player().enqueue([T('m1')])
    player().addAutoToManual(3) // r2
    expect(ids()).toEqual(['seed', 'm1', 'r2', 'r1', 'r3'])
    expect(isAuto(player().queue[2])).toBe(false)
  })
})
