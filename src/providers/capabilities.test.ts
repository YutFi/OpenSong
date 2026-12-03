import { describe, expect, it } from 'vitest'
import { providers } from './registry'

describe('provider capabilities', () => {
  it('every provider declares them, and they agree with the rest of what the provider declares', () => {
    for (const p of providers) {
      const c = p.capabilities
      expect(c, p.id).toBeDefined()
      expect(!!p.keyRequired, `${p.id}: key`).toBe(c.key === 'required')
      expect(c.offline, `${p.id}: remote audio is never stored offline`).toBe(false)
    }
  })
  it('only direct audio files can go through the equaliser and visualiser; the YouTube embed never can', () => {
    for (const p of providers) {
      if (p.capabilities.playback !== 'direct') expect(p.capabilities.audioProcessing, p.id).toBe(false)
    }
    expect(providers.find((p) => p.id === 'youtube')!.capabilities).toMatchObject({ playback: 'embed', audioProcessing: false })
  })
  it('metadata-only sources cannot resolve a stream', () => {
    for (const p of providers.filter((p) => p.capabilities.playback === 'metadata')) expect(p.resolveTrack, p.id).toBeUndefined()
  })
  it('every source that talks to the network says which hosts it contacts', () => {
    for (const p of providers) expect(p.hosts.length, p.id).toBeGreaterThan(0)
  })
})
