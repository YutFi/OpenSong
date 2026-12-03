import { Compass, Home, LayoutGrid, Library, Search, Settings } from 'lucide-react'
import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { cn } from '../lib/util'
import { Logo } from './Logo'
import { NAV } from './nav'
import { IconButton, Modal } from './ui'

/** The five phone sections. Everything else stays reachable from the menu in the top bar. */
export const TABS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/library', label: 'Library', icon: Library },
  { to: '/settings', label: 'Settings', icon: Settings },
]

/** Phone navigation: thumb-reach bottom tabs, not a squeezed desktop sidebar. */
export function MobileNav() {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] backdrop-blur md:hidden" style={{ height: 'calc(3.5rem + env(safe-area-inset-bottom))' }}>
      {TABS.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => cn('flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium', isActive ? 'text-accent' : 'text-muted')}>
          <Icon size={21} aria-hidden />{label}
        </NavLink>
      ))}
    </nav>
  )
}

/** Phone top bar: brand plus a menu with every other page (New releases, Trending, Playlists, Equaliser, Statistics…). */
export function MobileTopBar() {
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/90 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
        <div className="flex h-12 items-center gap-2 font-bold"><Logo size={24} />OpenSong</div>
        <IconButton label="All pages" aria-haspopup="dialog" onClick={() => setOpen(true)}><LayoutGrid size={20} /></IconButton>
      </header>
      <Modal open={open} onClose={() => setOpen(false)} title="All pages">
        <div className="grid grid-cols-3 gap-2">
          {NAV.map(({ to, label, icon: Icon }) => (
            <button key={to} onClick={() => { setOpen(false); nav(to) }} className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-2xl bg-surface2 p-3 text-center text-xs font-medium"><Icon size={22} className="text-accent" aria-hidden />{label}</button>
          ))}
        </div>
      </Modal>
    </>
  )
}
