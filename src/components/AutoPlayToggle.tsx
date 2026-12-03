import { Infinity as InfinityIcon } from 'lucide-react'
import { cn } from '../lib/util'
import { usePlayer } from '../store/player'
import { useSettings } from '../store/settings'

/** Auto-play on/off. Same setting as in Settings → Playback. */
export function AutoPlayToggle({ labelled, className }: { labelled?: boolean; className?: string }) {
  const on = useSettings((s) => s.autoPlay)
  const label = on ? 'Auto-play is on: recommended songs follow when your queue ends' : 'Auto-play is off: playback stops when your queue ends'
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label="Auto-play" title={label}
      onClick={() => usePlayer.getState().setAutoPlay(!on)}
      className={cn('inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-accent', labelled ? 'h-9 px-3 pointer-coarse:h-11' : 'h-9 w-9 pointer-coarse:h-11 pointer-coarse:w-11', on ? 'bg-accent/15 text-accent' : 'text-muted hover:bg-surface2 hover:text-fg', className)}
    >
      <InfinityIcon size={18} aria-hidden />{labelled && <span>Auto-play {on ? 'on' : 'off'}</span>}
    </button>
  )
}
