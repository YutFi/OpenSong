import type { ProviderCapabilities } from '../providers/types'

/** Plain-language summary of what a source can do, shown on its card in Settings. */
export function capabilityLabels(c: ProviderCapabilities): { label: string; tone: 'good' | 'limit' }[] {
  return [
    c.playback === 'direct' ? { label: 'Plays full tracks in OpenSong', tone: 'good' } : c.playback === 'embed' ? { label: 'Plays only in the source’s own player', tone: 'limit' } : { label: 'Information only, nothing to play', tone: 'limit' },
    ...(c.playback === 'metadata' ? [] : [c.audioProcessing ? { label: 'Equaliser and visualiser when the host allows it', tone: 'good' as const } : { label: 'No equaliser or visualiser', tone: 'limit' as const }]),
    c.key === 'required' ? { label: 'Needs your own free key', tone: 'limit' } : { label: 'No key needed', tone: 'good' },
    { label: 'Not available offline', tone: 'limit' },
  ]
}

export function CapabilityChips({ caps }: { caps: ProviderCapabilities }) {
  return (
    <ul aria-label="What this source can do" className="flex flex-wrap gap-1.5 pb-1">
      {capabilityLabels(caps).map((x) => <li key={x.label} className={x.tone === 'good' ? 'rounded-full bg-ok/15 px-2 py-0.5 text-[10px] font-semibold text-ok' : 'rounded-full bg-surface2 px-2 py-0.5 text-[10px] font-semibold text-muted'}>{x.label}</li>)}
    </ul>
  )
}
