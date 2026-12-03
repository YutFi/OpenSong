import { mergeIntoCatalog } from '../catalog/sync'
import { providerById } from '../providers/registry'
import type { Release, Track } from '../types'
import { useSettings } from '../store/settings'
import { db } from './db'
import { isPlayable } from './queueLogic'
import { activeProviders, providerContext } from './providerCtx'
import { buildAffinity, type Affinity } from './recommend'
import { norm } from './util'

/**
 * Smart auto-play: pick songs to follow the current one, using only what OpenSong already knows (library,
 * favourites, playlists, the discovered catalogue, listening history) and, when that is not enough, a small
 * request to the free sources that stream directly. Nothing here is a model or a paid service; every rule is
 * visible below.
 */

export const BATCH = 6
/** When fewer than this many songs are left after the current one, more are generated in the background. */
export const LOW_WATER = 3

export const trackKey = (t: Pick<Track, 'artist' | 'title'>) => `${norm(t.artist)}|${norm(t.title)}`

export interface PickInput {
  seed: Track
  pool: Track[]
  aff: Affinity
  /** Ids to avoid: queued, recently played, failed. */
  avoidIds: Set<string>
  /** Artist|title keys to avoid (the same song under another id). */
  avoidKeys: Set<string>
  /** Normalised artists of the most recent plays, newest first, one entry per play. */
  recentArtists: string[]
  favouriteIds: Set<string>
  seedGenres: string[]
  limit?: number
  rnd?: () => number
}

/** Highest first. Exported for tests. */
export function scoreAuto(t: Track, i: PickInput, maxA: number): number {
  const a = norm(t.artist)
  const genreSet = new Set(i.seedGenres.map(norm))
  let s = 0
  if (t.genre && genreSet.has(norm(t.genre))) s += 1
  s += 0.6 * Math.max(0, Math.min(1, (i.aff.artists.get(a) ?? 0) / maxA))
  if (a && a === norm(i.seed.artist)) s += 0.25
  if (t.album && i.seed.album && norm(t.album) === norm(i.seed.album)) s += 0.2
  if (i.favouriteIds.has(t.id)) s += 0.4
  s -= Math.min(0.9, 0.3 * i.recentArtists.filter((x) => x === a).length)
  s -= Math.min(0.5, (i.aff.plays.get(t.id) ?? 0) * 0.1)
  return s + (i.rnd ?? Math.random)() * 0.15
}

/** The songs to queue next, best first. Never returns the seed, anything to avoid, an unplayable song or a duplicate. */
export function pickAutoTracks(i: PickInput): Track[] {
  const limit = i.limit ?? BATCH
  const seedIsYouTube = !!i.seed.youtubeId
  const seen = new Set<string>()
  const maxA = Math.max(1, ...i.aff.artists.values())
  const ok = i.pool.filter((t) => {
    if (!isPlayable(t) || t.id === i.seed.id || i.avoidIds.has(t.id)) return false
    // YouTube's embedded player often refuses to start by itself (browser autoplay rules) and has no equaliser,
    // so it joins the automatic queue only when the user is already listening to YouTube.
    if (t.youtubeId && !seedIsYouTube) return false
    const k = trackKey(t)
    if (i.avoidKeys.has(k) || seen.has(t.id) || seen.has(k)) return false
    if ((i.aff.artists.get(norm(t.artist)) ?? 0) < -1) return false // an artist the user keeps skipping
    seen.add(t.id); seen.add(k)
    return true
  })
  const ranked = ok.map((t) => ({ t, s: scoreAuto(t, i, maxA) })).sort((a, b) => b.s - a.s).map((x) => x.t)
  // Variety: first pass takes one song per artist, then up to two, then up to three, only if still short.
  const out: Track[] = []
  const per = new Map<string, number>()
  for (const cap of [1, 2, 3]) {
    for (const t of ranked) {
      if (out.length >= limit) break
      const a = norm(t.artist)
      if (out.includes(t) || (per.get(a) ?? 0) >= cap) continue
      per.set(a, (per.get(a) ?? 0) + 1)
      out.push(t)
    }
  }
  // Never the same artist twice in a row, where the batch allows it (and not right after the seed).
  let prev = norm(i.seed.artist)
  for (let k = 0; k < out.length; k++) {
    if (norm(out[k].artist) === prev) {
      const j = out.findIndex((x, n) => n > k && norm(x.artist) !== prev)
      if (j > 0) [out[k], out[j]] = [out[j], out[k]]
    }
    prev = norm(out[k].artist)
  }
  return out
}

// ---------- gathering data ----------

export interface AutoRequest {
  seed: Track
  /** The queue as it is now and the index of the playing song. */
  queue: Track[]
  index: number
  /** Songs that failed to play this session. */
  failed: Set<string>
  limit?: number
  signal?: AbortSignal
}

export interface AutoDeps {
  /** Free sources that stream directly: genre lookups that may add playable songs. */
  fetchMore: (seed: Track, genres: string[], signal?: AbortSignal) => Promise<Track[]>
  /** Genres/tags a metadata source knows for the artist (not used for local files). */
  tagsFor: (artist: string, signal?: AbortSignal) => Promise<string[]>
  now: () => number
}

let lastNet = 0
let netBlockedUntil = 0
/** Minimum time between refills that use the network, and the pause after a failed one. */
export const NET_COOLDOWN_MS = 30_000
export const NET_FAIL_PAUSE_MS = 120_000

const PREFERRED = ['jamendo', 'archive', 'commons']

async function defaultFetchMore(_seed: Track, genres: string[], signal?: AbortSignal): Promise<Track[]> {
  const ctx = providerContext(signal)
  const genre = genres[0]
  if (!genre) return []
  const ps = activeProviders().filter((p) => p.byGenre && p.id !== 'youtube') // sources that stream audio files themselves
    .sort((a, b) => PREFERRED.indexOf(a.id) - PREFERRED.indexOf(b.id)).slice(0, 3)
  const settled = await Promise.allSettled(ps.map(async (p) => {
    const releases = await p.byGenre!(genre, ctx)
    const tracks: Track[] = []
    let expanded = 0
    for (const r of releases) {
      if (r.tracks?.length) tracks.push(...r.tracks)
      else if (p.expand && expanded < 2) { expanded++; tracks.push(...await p.expand(r, ctx).catch(() => [])) }
    }
    if (releases.length) await mergeIntoCatalog(releases as Release[]).catch(() => undefined)
    return tracks
  }))
  if (settled.every((s) => s.status === 'rejected')) throw new Error('All sources failed')
  return settled.flatMap((s) => (s.status === 'fulfilled' ? s.value : []))
}

async function defaultTagsFor(artist: string, signal?: AbortSignal): Promise<string[]> {
  const mb = providerById('musicbrainz')
  if (!mb?.search || !activeProviders().includes(mb)) return []
  const r = await mb.search(artist, providerContext(signal))
  return (r.artists.find((a) => norm(a.name) === norm(artist)) ?? r.artists[0])?.tags?.slice(0, 3) ?? []
}

const defaultDeps: AutoDeps = { fetchMore: defaultFetchMore, tagsFor: defaultTagsFor, now: () => Date.now() }

export async function generateAutoTracks(req: AutoRequest, deps: Partial<AutoDeps> = {}): Promise<Track[]> {
  const d = { ...defaultDeps, ...deps }
  const st = useSettings.getState()
  const { seed, queue, index } = req
  const [lib, favs, lists, cat, hist, follows] = await Promise.all([db.tracks.toArray(), db.favourites.toArray(), db.playlists.toArray(), db.catalog.toArray(), db.history.orderBy('startedAt').reverse().limit(2000).toArray(), db.follows.toArray()])
  const pool = new Map<string, Track>()
  for (const r of cat) for (const t of r.tracks ?? []) pool.set(t.id, t)
  for (const l of lists) for (const t of l.tracks) pool.set(t.id, t)
  for (const f of favs) pool.set(f.id, f.track)
  for (const t of lib) pool.set(t.id, t)

  const aff = buildAffinity(hist, favs, follows.map((f) => f.name), d.now())
  const window = Math.max(0, st.autoPlayAvoidRecent)
  const recent = hist.slice(0, window)
  const played = queue.slice(0, index + 1)
  const avoidIds = new Set<string>([...recent.map((h) => h.trackId), ...queue.map((t) => t.id), ...req.failed])
  const avoidKeys = new Set<string>([...recent.map((h) => trackKey(h)), ...played.map(trackKey), ...queue.map(trackKey)])
  const recentArtists = [...queue.slice(Math.max(0, index - 4), index + 1).map((t) => norm(t.artist)), ...recent.slice(0, 5).map((h) => norm(h.artist))]
  const favouriteIds = new Set(favs.map((f) => f.id))

  const genres = new Set<string>()
  if (seed.genre) genres.add(norm(seed.genre))
  for (const r of cat) if (norm(r.artist) === norm(seed.artist)) for (const g of [r.genre, ...(r.tags ?? [])]) if (g) genres.add(norm(g))
  const base = { seed, aff, avoidIds, avoidKeys, recentArtists, favouriteIds, limit: req.limit ?? BATCH }
  const run = () => pickAutoTracks({ ...base, pool: [...pool.values()], seedGenres: [...genres] })

  let picks = run()
  if (picks.length >= (req.limit ?? BATCH) || req.signal?.aborted) return picks

  // Not enough from what is already on this device: ask the free sources, politely.
  const now = d.now()
  const online = typeof navigator === 'undefined' || navigator.onLine !== false
  if (!online || now < netBlockedUntil || now - lastNet < NET_COOLDOWN_MS) return picks
  // A song from the user's own files is not sent anywhere: only a genre it already carries is used.
  if (!genres.size && seed.source !== 'local' && seed.artist) {
    try { for (const g of await d.tagsFor(seed.artist, req.signal)) genres.add(norm(g)) } catch { /* optional hint */ }
  }
  if (!genres.size || req.signal?.aborted) return picks
  lastNet = now
  try {
    for (const t of await d.fetchMore(seed, [...genres], req.signal)) if (!pool.has(t.id)) pool.set(t.id, t)
    picks = run()
  } catch {
    netBlockedUntil = d.now() + NET_FAIL_PAUSE_MS
  }
  return picks
}

/** Tests only: forget the network cooldown. */
export function resetAutoplayNetwork() { lastNet = 0; netBlockedUntil = 0 }
