import { ErrorNote } from './ErrorNote.tsx'

/** Names what was being edited and turned out to be deleted elsewhere. */
export function GoneNote({ names, onHide }: { names: string[]; onHide: () => void }) {
  if (names.length === 0) return null
  return (
    <div className="flex items-start justify-between gap-2 pb-1 text-sm wrap-anywhere">
      <ErrorNote>Na serveru už chybí {names.join(', ')}.</ErrorNote>
      <button
        type="button"
        aria-label="Skrýt zprávu o chybějících řádcích"
        className="min-h-7 shrink-0 underline"
        onClick={onHide}
      >
        Skrýt
      </button>
    </div>
  )
}
