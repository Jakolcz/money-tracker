import { useState } from 'react'
import { formatCzk } from '../amount.ts'
import { ApiError } from '../api/client.ts'
import { Button } from '../Button.tsx'
import { formatDay } from '../day.ts'
import { useLineEditor } from '../editing/useLineEditor.ts'
import type { Save } from '../editing/useSaved.ts'
import { typeNames } from '../portfolio/names.ts'
import { deleteSnapshot, type History, saveSnapshot, type Snapshot } from './api.ts'
import { Change } from './Change.tsx'
import { SnapshotForm } from './SnapshotForm.tsx'

type Props = {
  snapshot: Snapshot
  save: Save<History>
  onDeleted: () => void
  /** The snapshot was deleted elsewhere. */
  onGone: () => void
}

export function SnapshotRow({ snapshot, save, onDeleted, onGone }: Props) {
  const { date, total, change, changePercent, types } = snapshot
  const [showTypes, setShowTypes] = useState(false)
  const { editing, refocus, edit, form } = useLineEditor<Snapshot, Pick<Snapshot, 'date' | 'total'>>({
    line: snapshot,
    update: (changed) =>
      save(({ snapshots }) => {
        const latest = snapshots.find((other) => other.date === date)
        // The server would add it again instead of saying that it is not there.
        if (!latest) throw new ApiError(`${date} was deleted elsewhere`, 404)
        return saveSnapshot(date, changed.total ?? latest.total)
      }),
    remove: () => save(() => deleteSnapshot(date)),
    onDeleted,
    onGone,
  })

  if (editing) {
    return (
      <li id={date}>
        <SnapshotForm {...form} />
      </li>
    )
  }

  return (
    <li id={date} className="py-2">
      <div className="flex items-center gap-2">
        <div className="shrink-0">
          {formatDay(date)}
          {types.length === 0 ? (
            <span className="block text-sm text-neutral-600">bez typů</span>
          ) : (
            <button
              type="button"
              aria-expanded={showTypes}
              className="-mb-2 block min-h-11 text-sm text-teal-800 underline"
              onClick={() => setShowTypes(!showTypes)}
            >
              Podle typů<span className="sr-only"> k {formatDay(date)}</span>{' '}
              <span aria-hidden="true">{showTypes ? '▴' : '▾'}</span>
            </button>
          )}
        </div>
        <div className="min-w-0 flex-1 text-right wrap-anywhere">
          <span className="font-semibold tabular-nums">{formatCzk(total)}</span>
          <span className="block text-sm">
            {change === null ? 'první stav' : <Change short amount={change} percent={changePercent} />}
          </span>
        </div>
        <Button aria-label={`Upravit stav z ${formatDay(date)}`} autoFocus={refocus} onClick={edit}>
          <span aria-hidden="true">✎</span>
        </Button>
      </div>
      {showTypes && types.length > 0 && (
        <dl className="mt-1 mb-2 border-l-4 border-neutral-200 pl-3">
          {types.map(({ type, total: part }) => (
            <div key={type} className="flex flex-wrap justify-between gap-x-2 py-1">
              <dt>{typeNames[type]}</dt>
              <dd className="tabular-nums">{formatCzk(part)}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  )
}
