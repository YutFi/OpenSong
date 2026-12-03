import type { Track } from '../types'
import { shuffled } from './util'

export type RepeatMode = 'off' | 'all' | 'one'

/** Index of the next track, or null at the end of the queue. `auto` = natural end-of-track (vs. user pressing Next). */
export function nextIndex(len: number, index: number, repeat: RepeatMode, auto: boolean): number | null {
  if (len === 0) return null
  if (auto && repeat === 'one') return index
  if (index + 1 < len) return index + 1
  return repeat === 'off' ? null : 0
}

export function prevIndex(len: number, index: number, repeat: RepeatMode): number | null {
  if (len === 0) return null
  if (index > 0) return index - 1
  return repeat === 'off' ? null : len - 1
}

/** Shuffle everything AFTER the current track; tracks already played stay where they are. */
export function shuffleUpcoming(queue: Track[], index: number, rnd?: () => number): Track[] {
  return [...queue.slice(0, index + 1), ...shuffled(queue.slice(index + 1), rnd)]
}

/** Put the queue back in its pre-shuffle order. Tracks added since go to the end (stable). */
export function restoreOrder(queue: Track[], originalIds: string[]): Track[] {
  const rank = new Map(originalIds.map((id, i) => [id, i]))
  return queue
    .map((t, i) => ({ t, i, r: rank.get(t.id) ?? Number.MAX_SAFE_INTEGER }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.t)
}

export function moveItem<T>(arr: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= arr.length || to >= arr.length) return arr
  const a = [...arr]
  const [x] = a.splice(from, 1)
  a.splice(to, 0, x)
  return a
}

/** Where the currently-playing index ends up after moving `from` → `to`. */
export function indexAfterMove(index: number, from: number, to: number): number {
  if (index === from) return to
  if (from < index && to >= index) return index - 1
  if (from > index && to <= index) return index + 1
  return index
}

export function removeAt(queue: Track[], index: number, i: number): { queue: Track[]; index: number; removedCurrent: boolean } {
  if (i < 0 || i >= queue.length) return { queue, index, removedCurrent: false }
  const q = queue.filter((_, k) => k !== i)
  if (i < index) return { queue: q, index: index - 1, removedCurrent: false }
  if (i === index) return { queue: q, index: Math.min(index, q.length - 1), removedCurrent: true }
  return { queue: q, index, removedCurrent: false }
}

export const isPlayable = (t: Track | undefined): boolean =>
  !!t && (t.availability === 'local' ? !!t.blobKey : (t.availability === 'full' || t.availability === 'preview') && (!!t.streamUrl || !!t.needsResolve || !!t.youtubeId))

// ---------- manual queue vs. automatic (recommended) queue ----------
//
// The queue is one array: [already played…, current, upcoming…]. Upcoming entries are always ordered
// "manual first, then automatic", so priority is: current song, the user's queue, then recommendations.
// An entry is automatic only if it carries `queueOrigin: 'auto'`.

export const isAuto = (t: Track | undefined): boolean => t?.queueOrigin === 'auto'
export const markAuto = (t: Track): Track => (t.queueOrigin === 'auto' ? t : { ...t, queueOrigin: 'auto' })
export const asManual = (t: Track): Track => { if (t.queueOrigin !== 'auto') return t; const { queueOrigin: _o, ...rest } = t; void _o; return rest }

/** Stable-partition the upcoming part: the user's songs first (their order untouched), recommendations after. */
export function normalizeUpcoming(queue: Track[], index: number): Track[] {
  const up = queue.slice(index + 1)
  const firstAuto = up.findIndex(isAuto)
  if (firstAuto === -1 || !up.slice(firstAuto).some((t) => !isAuto(t))) return queue // already manual-then-automatic
  return [...queue.slice(0, index + 1), ...up.filter((t) => !isAuto(t)), ...up.filter(isAuto)]
}

/** Where a song the user adds goes: after the last manual upcoming song, before any recommendation. */
export function manualInsertIndex(queue: Track[], index: number): number {
  const firstAuto = queue.findIndex((t, i) => i > index && isAuto(t))
  return firstAuto === -1 ? queue.length : firstAuto
}

export function upcomingCounts(queue: Track[], index: number): { manual: number; auto: number } {
  const up = queue.slice(index + 1)
  const auto = up.filter(isAuto).length
  return { manual: up.length - auto, auto }
}

/** Add recommendations at the very end, skipping anything already queued. */
export function appendAuto(queue: Track[], tracks: Track[]): { queue: Track[]; added: Track[] } {
  const have = new Set(queue.map((t) => t.id))
  const added: Track[] = []
  for (const t of tracks) { if (have.has(t.id)) continue; have.add(t.id); added.push(markAuto(t)) }
  return { queue: added.length ? [...queue, ...added] : queue, added }
}

/** Remove the recommendations that have not played yet. The user's queue is not touched. */
export function dropUpcomingAuto(queue: Track[], index: number): Track[] {
  return queue.filter((t, i) => i <= index || !isAuto(t))
}

/** Remove the user's own upcoming songs; recommendations stay. */
export function dropUpcomingManual(queue: Track[], index: number): Track[] {
  return queue.filter((t, i) => i <= index || isAuto(t))
}

/** "Add to my queue" on a recommendation: it becomes the user's song, at the end of their queue. */
export function promoteToManual(queue: Track[], index: number, i: number): { queue: Track[]; to: number } {
  const t = queue[i]
  if (!t || i <= index || !isAuto(t)) return { queue, to: i }
  const without = queue.filter((_, k) => k !== i)
  const to = manualInsertIndex(without, index)
  const q = [...without]
  q.splice(to, 0, asManual(t))
  return { queue: q, to }
}

/** Move within one section only (manual or automatic), never across the boundary. Returns the same array if the move is not allowed. */
export function moveWithinSection(queue: Track[], index: number, from: number, to: number): Track[] {
  if (from <= index || to <= index || from === to || from >= queue.length || to >= queue.length) return queue
  if (isAuto(queue[from]) !== isAuto(queue[to])) return queue
  return moveItem(queue, from, to)
}
