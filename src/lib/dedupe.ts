import type { Track } from '../types'
import { norm } from './util'

/** Two tracks are only treated as the same recording when their lengths agree this closely. */
export const SAME_LENGTH_SECONDS = 3

const rank = (t: Track) => (t.source === 'local' ? 0 : t.availability === 'full' && t.source !== 'youtube' ? 1 : t.availability === 'full' ? 2 : 3)

export interface Grouped { track: Track; /** Other places the same recording was found. */ alsoOn: string[] }

/**
 * Collapse search results that are the same recording found in several places.
 *
 * Deliberately conservative: matching titles are NOT enough. Two tracks are merged only when the id is the same,
 * or artist and title match after normalisation AND both lengths are known and within 3 seconds. A missing length
 * means "cannot tell", so they stay separate (a radio edit, a live version or a different song with the same name must not vanish).
 * The best copy is shown (your own file, then a full stream, then YouTube, then the rest); the others are reported in `alsoOn`.
 */
export function groupRecordings(tracks: Track[]): Grouped[] {
  const groups: Track[][] = []
  const byId = new Map<string, Track[]>()
  const byKey = new Map<string, Track[][]>()
  for (const t of tracks) {
    const same = byId.get(t.id)
    if (same) { same.push(t); continue }
    const key = `${norm(t.artist)}|${norm(t.title)}`
    let home: Track[] | undefined
    if (t.duration != null && key !== '|') {
      home = (byKey.get(key) ?? []).find((g) => g.some((m) => m.duration != null && Math.abs(m.duration - t.duration!) <= SAME_LENGTH_SECONDS))
    }
    if (home) { home.push(t); byId.set(t.id, home); continue }
    const g = [t]
    groups.push(g)
    byId.set(t.id, g)
    if (key !== '|') byKey.set(key, [...(byKey.get(key) ?? []), g])
  }
  return groups.map((g) => {
    const best = g.reduce((a, b) => (rank(b) < rank(a) ? b : a))
    const alsoOn = [...new Set(g.filter((m) => m.id !== best.id && m.source !== best.source).map((m) => m.source))]
    return { track: best, alsoOn }
  })
}
