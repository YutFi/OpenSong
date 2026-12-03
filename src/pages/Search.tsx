import { Clock, Search as SearchIcon, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ReleaseCard } from '../components/ReleaseCard'
import { PlaylistCard } from '../components/PlaylistCard'
import { PageHeader, Section, Shelf } from '../components/Section'
import { TrackList, useFavouriteIds } from '../components/TrackRow'
import { Chip, EmptyState, Input, Skeleton } from '../components/ui'
import { Artwork } from '../components/Artwork'
import { useCatalog, useFavourites, useLibrary, usePlaylists } from '../lib/data'
import { useDebounced, useAsync, useOnline } from '../lib/hooks'
import { addSearch, clearSearches } from '../lib/library'
import { useLive } from '../lib/useLive'
import { db } from '../lib/db'
import { activeProviders, providerContext } from '../lib/providerCtx'
import { norm } from '../lib/util'
import { groupRecordings } from '../lib/dedupe'
import { sourceName } from '../components/Badges'
import { Button } from '../components/ui'
import { searchChannels, searchVideos } from '../providers/youtube'
import { YouTubeError } from '../providers/youtubeQuota'
import type { ArtistResult, SearchResults } from '../providers/types'
import type { Track } from '../types'
import { mergeIntoCatalog } from '../catalog/sync'

type Scope = 'all' | 'tracks' | 'albums' | 'artists' | 'playlists'
/** 'all', 'local' (your own files and saved items) or a provider id. */
type SourceFilter = string
interface Failure { id: string; message: string }
type Remote = SearchResults & { failures: Failure[]; ytNext?: string }
const match = (q: string, ...fields: (string | undefined)[]) => { const n = norm(q); return fields.some((f) => f && norm(f).includes(n)) }

export default function Search() {
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState(params.get('q') ?? '')
  const q = useDebounced(text.trim(), 350)
  const [scope, setScope] = useState<Scope>('all')
  const [source, setSource] = useState<SourceFilter>('all')
  const sources = activeProviders().filter((p) => p.search)
  const inSource = (t: { source: string }) => source === 'all' || t.source === source
  const online = useOnline()
  const favIds = useFavouriteIds()
  const [library] = useLibrary()
  const [favs] = useFavourites()
  const [catalog] = useCatalog()
  const [playlists] = usePlaylists()
  const [recent] = useLive(() => db.searches.orderBy('at').reverse().limit(10).toArray(), [])

  useEffect(() => { if (q) { setParams({ q }, { replace: true }); void addSearch(q) } else setParams({}, { replace: true }) }, [q]) // eslint-disable-line react-hooks/exhaustive-deps

  const localTracks = useMemo<Track[]>(() => {
    if (!q) return []
    const pool = new Map<string, Track>()
    for (const t of library ?? []) pool.set(t.id, t)
    for (const f of favs ?? []) pool.set(f.id, f.track)
    for (const p of playlists ?? []) for (const t of p.tracks) pool.set(t.id, t)
    for (const r of catalog ?? []) for (const t of r.tracks ?? []) pool.set(t.id, t)
    return [...pool.values()].filter((t) => inSource(t) && match(q, t.title, t.artist, t.album, t.genre))
  }, [q, source, library, favs, playlists, catalog]) // eslint-disable-line react-hooks/exhaustive-deps
  const localAlbums = useMemo(() => q && source !== 'local' ? (catalog ?? []).filter((r) => inSource(r) && match(q, r.title, r.artist, r.genre, ...(r.tags ?? []))).slice(0, 40) : [], [q, source, catalog]) // eslint-disable-line react-hooks/exhaustive-deps
  const localPlaylists = useMemo(() => q && (source === 'all' || source === 'local') ? (playlists ?? []).filter((p) => match(q, p.name, p.description)) : [], [q, source, playlists])

  const remote = useAsync<Remote>(q && online && source !== 'local' ? `s:${q}:${source}` : null, async (signal) => {
    const ctx = providerContext(signal)
    const chosen = sources.filter((p) => source === 'all' || p.id === source)
    const out: Remote = { tracks: [], albums: [], artists: [], failures: [] }
    const fail = (id: string, e: unknown) => out.failures.push({ id, message: e instanceof YouTubeError ? e.message : 'Could not be reached right now.' })
    await Promise.all(chosen.map(async (p) => {
      try {
        // With only YouTube selected we use the paged call so "Load more" can continue from the same place.
        if (p.id === 'youtube' && source === 'youtube') {
          if (q.length < 3) return
          const r = await searchVideos(q, ctx)
          out.tracks.push(...r.tracks); out.ytNext = r.nextPageToken
        } else {
          const r = await p.search!(q, ctx)
          out.tracks.push(...r.tracks); out.albums.push(...r.albums); out.artists.push(...r.artists)
        }
      } catch (e) { if (!signal.aborted) fail(p.id, e) }
    }))
    if (out.albums.length) await mergeIntoCatalog(out.albums)
    return out
  })
  // YouTube-only extras. Both cost quota (100 units each), so they run only on request.
  const [more, setMore] = useState<{ tracks: Track[]; next?: string; busy: boolean; error?: string }>({ tracks: [], busy: false })
  useEffect(() => setMore({ tracks: [], busy: false }), [q, source])
  const next = more.tracks.length || more.error ? more.next : remote.data?.ytNext
  const loadMore = async () => {
    setMore((m) => ({ ...m, busy: true, error: undefined }))
    try {
      const r = await searchVideos(q, providerContext(), next)
      setMore((m) => ({ tracks: [...m.tracks, ...r.tracks], next: r.nextPageToken, busy: false }))
    } catch (e) { setMore((m) => ({ ...m, busy: false, next, error: e instanceof YouTubeError ? e.message : 'Could not load more.' })) }
  }
  const channels = useAsync<ArtistResult[]>(source === 'youtube' && scope === 'artists' && q.length >= 3 && online ? `yc:${q}` : null, (signal) => searchChannels(q, providerContext(signal)))

  const grouped = useMemo(() => groupRecordings([...localTracks, ...(remote.data?.tracks ?? []).filter(inSource), ...more.tracks]).slice(0, 120), [localTracks, remote.data, more.tracks])
  const tracks = useMemo(() => grouped.map((g) => g.track), [grouped])
  const metaFor = useMemo(() => { const m = new Map(grouped.map((g) => [g.track.id, g])); return (t: Track) => { const g = m.get(t.id); return [sourceName(t.source), t.license, g?.alsoOn.length ? `also on ${g.alsoOn.map(sourceName).join(', ')}` : undefined].filter(Boolean).join(' · ') } }, [grouped])
  const albums = useMemo(() => dedupe([...localAlbums, ...(remote.data?.albums ?? []).filter(inSource)], (r) => r.id).slice(0, 40), [localAlbums, remote.data]) // eslint-disable-line react-hooks/exhaustive-deps
  const artists = useMemo(() => {
    const m = new Map<string, ArtistResult | { name: string; source: string; id: string; tags?: string[] }>()
    for (const a of [...(remote.data?.artists ?? []), ...(channels.data ?? [])]) if (!m.has(norm(a.name))) m.set(norm(a.name), a)
    for (const r of [...albums, ...tracks.map((t) => ({ artist: t.artist, source: t.source, id: t.id }))]) if (r.artist && !m.has(norm(r.artist)) && match(q, r.artist)) m.set(norm(r.artist), { name: r.artist, source: r.source, id: r.id })
    return [...m.values()].slice(0, 24)
  }, [remote.data, channels.data, albums, tracks, q])

  const none = q && !remote.loading && !tracks.length && !albums.length && !artists.length && !localPlaylists.length
  const show = (s: Scope) => scope === 'all' || scope === s

  return (
    <div className="space-y-6">
      <PageHeader title="Search" subtitle="Your library, playlists and catalogue — plus every enabled source." />
      <div className="relative">
        <SearchIcon size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <Input autoFocus aria-label="Search music" placeholder="Songs, albums, artists, genres…" value={text} onChange={(e) => setText(e.target.value)} className="h-12 pl-11 pr-10 text-base" />
        {text && <button aria-label="Clear search" onClick={() => setText('')} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted hover:text-fg"><X size={16} /></button>}
      </div>

      {!q ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-sm font-semibold text-muted"><Clock size={14} />Recent searches</h2>{(recent?.length ?? 0) > 0 && <button onClick={() => void clearSearches()} className="text-xs text-muted hover:text-fg">Clear</button>}</div>
          {(recent?.length ?? 0) === 0 ? <p className="text-sm text-muted">Nothing yet. Searches stay on this device.</p> : <div className="flex flex-wrap gap-2">{recent!.map((s) => <Chip key={s.query} onClick={() => setText(s.query)}>{s.query}</Chip>)}</div>}
        </section>
      ) : (
        <>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Source">
            {[{ id: 'all', label: 'All sources' }, { id: 'local', label: 'My library' }, ...sources.map((p) => ({ id: p.id, label: sourceName(p.id) }))].map((o) => <Chip key={o.id} active={source === o.id} onClick={() => setSource(o.id)}>{o.label}</Chip>)}
          </div>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Result type">
            {(['all', 'tracks', 'albums', 'artists', 'playlists'] as Scope[]).map((s) => <Chip key={s} role="tab" aria-selected={scope === s} active={scope === s} onClick={() => setScope(s)} className="capitalize">{s}</Chip>)}
          </div>
          {!online && <p className="text-sm text-muted">You’re offline — searching what’s already on this device.</p>}
          {remote.data?.failures.map((f) => <p key={f.id} role="status" className="rounded-xl border border-line bg-surface2 px-3 py-2 text-xs text-muted"><b className="text-fg">{sourceName(f.id)}:</b> {f.message}</p>)}
          {remote.loading && <div className="flex items-center gap-2 text-xs text-muted"><Skeleton className="h-2 w-16" />Searching online sources…</div>}
          {none && <EmptyState icon={<SearchIcon />} title={`No results for “${q}”`}>Try fewer words or a different spelling. Sources that were unavailable are listed in Settings.</EmptyState>}

          {show('tracks') && tracks.length > 0 && <Section title="Songs">
            <TrackList tracks={tracks.slice(0, scope === 'tracks' ? 120 : 8)} favourites={favIds} metaFor={metaFor} />
            {source === 'youtube' && next && scope === 'tracks' && (
              <div className="mt-3 space-y-2 text-center">
                <Button disabled={more.busy} onClick={() => void loadMore()}>{more.busy ? 'Loading…' : 'Load more from YouTube'}</Button>
                <p className="text-xs text-muted">Each page uses about 101 of your free YouTube quota units.</p>
                {more.error && <p role="alert" className="text-xs text-danger">{more.error}</p>}
              </div>
            )}</Section>}
          {show('albums') && albums.length > 0 && <Section title="Albums & releases"><Shelf>{albums.slice(0, scope === 'albums' ? 40 : 12).map((r) => <ReleaseCard key={r.id} release={r} />)}</Shelf></Section>}
          {show('artists') && artists.length > 0 && (
            <Section title="Artists">
              <div className="flex flex-wrap gap-2">{artists.map((a) => <Link key={a.id + a.name} to={`/artist/${encodeURIComponent(a.name)}`} className="flex items-center gap-2 rounded-full border border-line py-1.5 pl-1.5 pr-4 text-sm hover:border-accent"><Artwork title={a.name} className="h-8 w-8" rounded="rounded-full" />{a.name}</Link>)}</div>
            </Section>
          )}
          {show('playlists') && localPlaylists.length > 0 && <Section title="Your playlists"><Shelf>{localPlaylists.map((p) => <PlaylistCard key={p.id} playlist={p} />)}</Shelf></Section>}
        </>
      )}
    </div>
  )
}

function dedupe<T>(arr: T[], key: (x: T) => string): T[] { const s = new Set<string>(); return arr.filter((x) => { const k = key(x); if (s.has(k)) return false; s.add(k); return true }) }
