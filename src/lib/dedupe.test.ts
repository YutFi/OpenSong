import { describe, expect, it } from 'vitest'
import type { Track } from '../types'
import { groupRecordings } from './dedupe'

const t = (id: string, over: Partial<Track> = {}): Track => ({ id, title: 'Aurora', artist: 'Nova', source: id.split(':')[0], availability: 'full', duration: 200, ...over })

describe('groupRecordings', () => {
  it('merges the same id and keeps the order of first appearance', () => {
    const g = groupRecordings([t('jamendo:1', { title: 'A', artist: 'X' }), t('jamendo:2', { title: 'B', artist: 'X' }), t('jamendo:1', { title: 'A', artist: 'X' })])
    expect(g.map((x) => x.track.id)).toEqual(['jamendo:1', 'jamendo:2'])
  })
  it('merges the same song found in two places when the lengths agree, and prefers your own file, then a non-YouTube stream', () => {
    const g = groupRecordings([t('youtube:AAAAAAAAAAA', { duration: 201 }), t('jamendo:9', { duration: 200 }), t('local:f', { duration: 199.5, availability: 'local' })])
    expect(g).toHaveLength(1)
    expect(g[0].track.id).toBe('local:f')
    expect(g[0].alsoOn.sort()).toEqual(['jamendo', 'youtube'])
    expect(groupRecordings([t('youtube:AAAAAAAAAAA', { duration: 201 }), t('jamendo:9', { duration: 200 })])[0].track.id).toBe('jamendo:9')
  })
  it('does NOT merge matching titles with clearly different lengths (live, radio edit, other song)', () => {
    expect(groupRecordings([t('jamendo:1', { duration: 200 }), t('archive:2', { duration: 340 })])).toHaveLength(2)
  })
  it('does NOT merge when either length is unknown, or when the artist differs', () => {
    expect(groupRecordings([t('jamendo:1', { duration: undefined }), t('archive:2', { duration: 200 })])).toHaveLength(2)
    expect(groupRecordings([t('jamendo:1'), t('archive:2', { artist: 'Someone Else' })])).toHaveLength(2)
  })
  it('ignores case, accents and punctuation in names', () => {
    expect(groupRecordings([t('jamendo:1', { artist: 'Növa', title: 'Aurora!' }), t('archive:2', { artist: 'nova', title: 'aurora' })])).toHaveLength(1)
  })
  it('never merges two tracks with empty names', () => {
    expect(groupRecordings([t('jamendo:1', { artist: '', title: '' }), t('archive:2', { artist: '', title: '' })])).toHaveLength(2)
  })
})
