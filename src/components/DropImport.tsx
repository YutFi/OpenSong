import { HardDriveUpload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { extOf, importFiles, SUPPORTED_EXT } from '../lib/library'
import { useUI } from '../store/ui'

const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files')

/**
 * Drop audio files anywhere in the window to add them to the library (desktop browsers).
 * Without this a missed drop would make the browser navigate to the file. The Library page has its own
 * drop target with a detailed result panel; it cancels the event, and this component then stays out of the way.
 */
export function DropImport() {
  const [over, setOver] = useState(false)
  useEffect(() => {
    let depth = 0
    const enter = (e: DragEvent) => { if (hasFiles(e)) { depth++; setOver(true) } }
    const leave = (e: DragEvent) => { if (hasFiles(e) && --depth <= 0) { depth = 0; setOver(false) } }
    const dragover = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault() }
    const drop = async (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth = 0; setOver(false)
      if (e.defaultPrevented) return // the Library page handled it
      e.preventDefault()
      const files = [...(e.dataTransfer?.files ?? [])].filter((f) => SUPPORTED_EXT.includes(extOf(f.name)) || f.type.startsWith('audio/'))
      const ui = useUI.getState()
      if (!files.length) { ui.toast('No supported audio files in that drop. Use Add folder in My Library for folders.', 'info'); return }
      ui.toast(`Adding ${files.length} file${files.length === 1 ? '' : 's'}…`, 'info')
      try {
        const r = await importFiles(files)
        ui.toast(`${r.added.length} added${r.duplicates.length ? ` · ${r.duplicates.length} already in library` : ''}${r.failed.length ? ` · ${r.failed.length} failed` : ''}`, r.added.length ? 'success' : 'info')
      } catch (err) { ui.toast(err instanceof Error ? err.message : 'Import failed', 'error') }
    }
    window.addEventListener('dragenter', enter); window.addEventListener('dragleave', leave); window.addEventListener('dragover', dragover); window.addEventListener('drop', drop)
    return () => { window.removeEventListener('dragenter', enter); window.removeEventListener('dragleave', leave); window.removeEventListener('dragover', dragover); window.removeEventListener('drop', drop) }
  }, [])
  if (!over) return null
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[95] flex items-center justify-center bg-bg/80 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-accent px-12 py-10 text-lg font-semibold"><HardDriveUpload size={36} className="text-accent" />Drop audio files to add them to your library</div>
    </div>
  )
}
