import { ArrowDown, ArrowUp, ListPlus, Loader2, Trash2, X } from 'lucide-react'
import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { isAuto, upcomingCounts } from '../lib/queueLogic'
import { formatDuration } from '../lib/util'
import { usePlayer } from '../store/player'
import { useSettings } from '../store/settings'
import { useUI } from '../store/ui'
import type { Track } from '../types'
import { Artwork } from './Artwork'
import { AutoPlayToggle } from './AutoPlayToggle'
import { Button, IconButton } from './ui'

/** The queue: the song playing now, then the user's own songs ("Your queue"), then recommendations ("Auto-play"). */
export function QueueDrawer() {
  const open = useUI((s) => s.queueOpen)
  const queue = usePlayer((s) => s.queue)
  const index = usePlayer((s) => s.index)
  const status = usePlayer((s) => s.status)
  const loading = usePlayer((s) => s.autoLoading)
  const note = usePlayer((s) => s.autoNote)
  const autoOn = useSettings((s) => s.autoPlay)
  const drag = useRef<number | null>(null)
  const p = usePlayer.getState
  if (!open) return null
  const counts = upcomingCounts(queue, index)
  const played = queue.slice(0, index)
  const current = queue[index] as Track | undefined
  const manual = queue.map((t, i) => ({ t, i })).filter(({ t, i }) => i > index && !isAuto(t))
  const auto = queue.map((t, i) => ({ t, i })).filter(({ t, i }) => i > index && isAuto(t))
  const total = queue.slice(index).reduce((s, t) => s + (t.duration ?? 0), 0)

  const row = (t: Track, i: number, section: 'manual' | 'auto', first: boolean, last: boolean) => (
    <li key={`${t.id}-${i}`} draggable onDragStart={() => (drag.current = i)} onDragOver={(e) => e.preventDefault()}
      onDrop={() => { if (drag.current != null) p().moveInQueue(drag.current, i); drag.current = null }}
      className="group flex items-center gap-1 rounded-xl p-1.5 hover:bg-surface2">
      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => void p().jumpTo(i)} aria-label={`Play ${t.title}`}>
        <Artwork src={t.artworkUrl} blobKey={t.artworkBlobKey} title={t.title} className="h-10 w-10" rounded="rounded-lg" />
        <div className="min-w-0"><div className="truncate text-sm font-medium">{t.title}</div><div className="truncate text-xs text-muted">{t.artist}</div></div>
      </button>
      {section === 'auto' && <IconButton label={`Add ${t.title} to my queue`} onClick={() => p().addAutoToManual(i)}><ListPlus size={16} /></IconButton>}
      <IconButton label="Move up" disabled={first} onClick={() => p().moveInQueue(i, i - 1)}><ArrowUp size={15} /></IconButton>
      <IconButton label="Move down" disabled={last} onClick={() => p().moveInQueue(i, i + 1)}><ArrowDown size={15} /></IconButton>
      <IconButton label={`Remove ${t.title} from queue`} onClick={() => p().removeFromQueue(i)}><Trash2 size={15} /></IconButton>
    </li>
  )

  return createPortal(
    <div className="fixed inset-0 z-[95]" onMouseDown={(e) => e.target === e.currentTarget && useUI.getState().setQueue(false)}>
      <aside role="dialog" aria-label="Queue" className="absolute inset-x-0 bottom-0 top-16 flex flex-col rounded-t-3xl border border-line bg-surface shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:w-96 md:rounded-none">
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div><h2 className="font-semibold">Queue</h2><p className="text-xs text-muted">{queue.length - index} left{total > 0 ? ` · ${formatDuration(total)}` : ''}</p></div>
          <div className="flex items-center gap-1"><AutoPlayToggle labelled /><IconButton label="Close queue" onClick={() => useUI.getState().setQueue(false)}><X size={18} /></IconButton></div>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {queue.length === 0 && <p className="p-6 text-center text-sm text-muted">Your queue is empty. Play a song and auto-play will keep the music going.</p>}

          {played.length > 0 && (
            <details className="mb-1">
              <summary className="cursor-pointer select-none px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Played ({played.length})</summary>
              <ol className="space-y-0.5">{played.map((t, i) => (
                <li key={`${t.id}-${i}`}><button className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left hover:bg-surface2" onClick={() => void p().jumpTo(i)} aria-label={`Play ${t.title}`}>
                  <Artwork src={t.artworkUrl} blobKey={t.artworkBlobKey} title={t.title} className="h-9 w-9" rounded="rounded-lg" />
                  <div className="min-w-0"><div className="truncate text-sm">{t.title}</div><div className="truncate text-xs text-muted">{t.artist}</div></div>
                </button></li>))}</ol>
            </details>
          )}

          {current && (
            <section aria-label="Now playing" className="mb-2">
              <h3 className="px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Now playing</h3>
              <div className="flex items-center gap-3 rounded-xl bg-surface2 p-1.5">
                <Artwork src={current.artworkUrl} blobKey={current.artworkBlobKey} title={current.title} className="h-10 w-10" rounded="rounded-lg" />
                <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-accent">{current.title}{status === 'playing' ? ' ▶' : ''}</div><div className="truncate text-xs text-muted">{current.artist}</div></div>
                {isAuto(current) && <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-accent">Auto</span>}
              </div>
            </section>
          )}

          <section aria-label="Your queue" className="mb-2">
            <div className="flex items-center justify-between px-2 py-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Your queue{counts.manual ? ` · ${counts.manual}` : ''}</h3>
              <Button size="sm" variant="ghost" disabled={!counts.manual} onClick={() => p().clearManual()}>Clear</Button>
            </div>
            {manual.length === 0 ? <p className="px-2 pb-2 text-xs text-muted">Songs you add with “Add to queue” or “Play next” appear here and always play first.</p>
              : <ol className="space-y-0.5">{manual.map(({ t, i }, k) => row(t, i, 'manual', k === 0, k === manual.length - 1))}</ol>}
          </section>

          <section aria-label="Auto-play" className="mb-2">
            <div className="flex items-center justify-between px-2 py-1.5">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Auto-play{counts.auto ? ` · ${counts.auto}` : ''}<span className="rounded-full bg-accent/15 px-1.5 py-0.5 text-[10px] text-accent">Recommended</span></h3>
              <Button size="sm" variant="ghost" disabled={!counts.auto} onClick={() => p().clearAuto()}>Clear</Button>
            </div>
            {!autoOn && <p className="px-2 pb-2 text-xs text-muted">Auto-play is off. Playback stops when your queue ends.</p>}
            {autoOn && auto.length === 0 && !loading && <p className="px-2 pb-2 text-xs text-muted">{note ?? 'Recommended songs will appear here as you listen.'}</p>}
            {auto.length > 0 && <ol className="space-y-0.5">{auto.map(({ t, i }, k) => row(t, i, 'auto', k === 0, k === auto.length - 1))}</ol>}
            {loading && <p role="status" className="flex items-center gap-2 px-2 py-2 text-xs text-muted"><Loader2 size={14} className="animate-spin" />Finding more music…</p>}
          </section>
        </div>
      </aside>
    </div>, document.body)
}
