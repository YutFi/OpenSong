import { ListPlus, Loader2 } from 'lucide-react'
import { isAuto } from '../lib/queueLogic'
import { usePlayer } from '../store/player'
import { useSettings } from '../store/settings'
import { useUI } from '../store/ui'
import { Artwork } from './Artwork'

/** The next few songs under the player, each marked as yours or recommended. */
export function UpNext() {
  const queue = usePlayer((s) => s.queue)
  const index = usePlayer((s) => s.index)
  const loading = usePlayer((s) => s.autoLoading)
  const note = usePlayer((s) => s.autoNote)
  const autoOn = useSettings((s) => s.autoPlay)
  const next = queue.slice(index + 1, index + 4)
  return (
    <section aria-label="Up next" className="space-y-1">
      <div className="flex items-center justify-between"><h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Up next</h3><button className="text-xs text-accent hover:underline" onClick={() => { useUI.getState().setNowPlaying(false); useUI.getState().setQueue(true) }}>Open queue</button></div>
      {next.length === 0 && !loading && <p className="text-sm text-muted">{autoOn ? (note ?? 'Nothing queued. Auto-play will pick songs for you.') : 'Nothing queued. Auto-play is off, so playback stops after this song.'}</p>}
      <ul className="space-y-0.5">
        {next.map((t, k) => (
          <li key={`${t.id}-${k}`} className="flex items-center gap-3 rounded-xl p-1">
            <Artwork src={t.artworkUrl} blobKey={t.artworkBlobKey} title={t.title} className="h-10 w-10" rounded="rounded-lg" />
            <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{t.title}</div><div className="truncate text-xs text-muted">{t.artist}</div></div>
            {isAuto(t)
              ? <><span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-accent">Auto</span><button aria-label={`Add ${t.title} to my queue`} title="Add to my queue" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface2 hover:text-fg pointer-coarse:h-11 pointer-coarse:w-11" onClick={() => usePlayer.getState().addAutoToManual(index + 1 + k)}><ListPlus size={16} /></button></>
              : <span className="shrink-0 rounded-full bg-surface2 px-2 py-0.5 text-[10px] font-semibold uppercase text-muted">Yours</span>}
          </li>
        ))}
      </ul>
      {loading && <p role="status" className="flex items-center gap-2 text-xs text-muted"><Loader2 size={14} className="animate-spin" />Finding more music…</p>}
    </section>
  )
}
