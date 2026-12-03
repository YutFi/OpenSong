import { describe, expect, it } from 'vitest'
import type { Track } from '../types'
import { appendAuto, asManual, dropUpcomingAuto, dropUpcomingManual, isAuto, manualInsertIndex, markAuto, moveWithinSection, normalizeUpcoming, promoteToManual, shuffleUpcoming, upcomingCounts } from './queueLogic'

const t = (id: string, auto = false): Track => ({ id, title: id, artist: 'A', source: 'x', availability: 'full', streamUrl: 'https://x/a.mp3', ...(auto ? { queueOrigin: 'auto' as const } : {}) })
const ids = (q: Track[]) => q.map((x) => x.id).join(',')

describe('manual vs automatic queue', () => {
  const q = [t('played'), t('cur'), t('m1'), t('m2'), t('a1', true), t('a2', true)]
  it('counts and tells the two kinds apart', () => {
    expect(upcomingCounts(q, 1)).toEqual({ manual: 2, auto: 2 })
    expect(isAuto(markAuto(t('x')))).toBe(true)
    expect(isAuto(asManual(markAuto(t('x'))))).toBe(false)
  })
  it('puts songs the user adds after their other songs but before every recommendation', () => {
    expect(manualInsertIndex(q, 1)).toBe(4)
    expect(manualInsertIndex([t('cur'), t('a1', true)], 0)).toBe(1)
    expect(manualInsertIndex([t('cur'), t('m1')], 0)).toBe(2)
  })
  it('normalising keeps the manual order exactly and moves recommendations behind it', () => {
    const messy = [t('cur'), t('a1', true), t('m1'), t('a2', true), t('m2')]
    expect(ids(normalizeUpcoming(messy, 0))).toBe('cur,m1,m2,a1,a2')
    expect(normalizeUpcoming(q, 1)).toBe(q)
  })
  it('shuffling the upcoming part never lets a recommendation jump ahead of a manual song', () => {
    for (let s = 0; s < 20; s++) {
      let n = 0
      const rnd = () => { n = (n * 9301 + 49297 + s) % 233280; return n / 233280 }
      const out = normalizeUpcoming(shuffleUpcoming(q, 1, rnd), 1)
      expect(ids(out.slice(0, 2))).toBe('played,cur')
      expect(out.slice(2, 4).every((x) => !isAuto(x))).toBe(true)
      expect(out.slice(4).every(isAuto)).toBe(true)
    }
  })
  it('appendAuto skips songs that are already queued, including repeats inside the batch', () => {
    const r = appendAuto(q, [t('m1'), t('n1'), t('n1'), t('n2')])
    expect(ids(r.queue)).toBe('played,cur,m1,m2,a1,a2,n1,n2')
    expect(r.added.every(isAuto)).toBe(true)
    expect(appendAuto(q, [t('a1')]).queue).toBe(q)
  })
  it('turning auto-play off drops only upcoming recommendations; clearing manual drops only manual', () => {
    expect(ids(dropUpcomingAuto(q, 1))).toBe('played,cur,m1,m2')
    expect(ids(dropUpcomingAuto([t('a0', true), t('cur', true), t('a9', true)], 1))).toBe('a0,cur') // the playing song stays even if it was a recommendation
    expect(ids(dropUpcomingManual(q, 1))).toBe('played,cur,a1,a2')
  })
  it('adding a recommendation to my queue makes it a manual song at the end of the manual block', () => {
    const r = promoteToManual(q, 1, 5)
    expect(ids(r.queue)).toBe('played,cur,m1,m2,a2,a1')
    expect(isAuto(r.queue[r.to])).toBe(false)
    expect(promoteToManual(q, 1, 2).queue).toBe(q) // already manual: unchanged
  })
  it('reordering only works inside a section', () => {
    expect(ids(moveWithinSection(q, 1, 2, 3))).toBe('played,cur,m2,m1,a1,a2')
    expect(ids(moveWithinSection(q, 1, 4, 5))).toBe('played,cur,m1,m2,a2,a1')
    expect(moveWithinSection(q, 1, 3, 4)).toBe(q)
    expect(moveWithinSection(q, 1, 0, 2)).toBe(q)
  })
})
