import { CheckCircle2, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { validateYouTubeKey, type KeyCheck } from '../providers/youtube'
import { getQuota, onQuotaChange } from '../providers/youtubeQuota'
import { Button } from './ui'

/** Key check button plus the local quota estimate shown under the YouTube API key field in Settings. */
export function YouTubeKeyCheck({ apiKey }: { apiKey: string }) {
  const [, tick] = useState(0)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<KeyCheck | null>(null)
  useEffect(() => onQuotaChange(() => tick((n) => n + 1)), [])
  useEffect(() => setResult(null), [apiKey])
  const q = getQuota()
  const pct = Math.min(100, Math.round((q.used / q.limit) * 100))
  const check = async () => { setBusy(true); try { setResult(await validateYouTubeKey(apiKey)) } finally { setBusy(false) } }
  return (
    <div className="space-y-2 text-xs">
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" disabled={busy || !apiKey.trim()} onClick={() => void check()}>{busy ? 'Checking…' : 'Check key (uses 1 unit)'}</Button>
        {result?.ok && <span role="status" className="inline-flex items-center gap-1 text-ok"><CheckCircle2 size={14} />YouTube accepted this key.</span>}
        {result && !result.ok && <span role="alert" className="inline-flex items-center gap-1 text-danger"><XCircle size={14} />{result.message}</span>}
      </div>
      <div>
        <div className="mb-1 flex justify-between text-muted"><span>Estimated use today: {q.used.toLocaleString()} of {q.limit.toLocaleString()} units</span><span>{q.exhausted ? 'Used up' : `${pct}%`}</span></div>
        <div role="progressbar" aria-label="Estimated YouTube quota used today" aria-valuemin={0} aria-valuemax={q.limit} aria-valuenow={q.used} className="h-1.5 overflow-hidden rounded-full bg-surface2"><div className={q.exhausted || pct >= 90 ? 'h-full bg-danger' : 'h-full bg-accent'} style={{ width: `${pct}%` }} /></div>
        <p className="mt-1 text-muted">This is OpenSong’s own count on this device. A search costs 100 units, so about 100 searches fit in a day. The count resets at midnight Pacific Time. If the same key is used elsewhere, the real quota may be lower.{q.exhausted && ' YouTube searches are paused until it resets; everything else keeps working.'}</p>
      </div>
    </div>
  )
}
