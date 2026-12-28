import { useState } from 'react'
import { formatCzk } from '../amount.ts'
import { Button } from '../Button.tsx'
import { formatDay, today } from '../day.ts'
import { ErrorNote } from '../editing/ErrorNote.tsx'
import { mayMoveFocus } from '../editing/focus.ts'
import { useLineEditor } from '../editing/useLineEditor.ts'
import { type Save, useChoice } from '../editing/useSaved.ts'
import { errorText } from '../errorText.ts'
import { typeNames } from '../portfolio/names.ts'
import { deleteSnapshot, type History, type Snapshot } from './api.ts'
import { Change } from './Change.tsx'
import { saveByHand } from './saveByHand.ts'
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
      saveByHand(save, date, changed.total, (latest) => {
        // The server would add it again instead of saying that it is not there.
        if (!latest) return 404
        // A changed total deletes them, and the form could not warn about it.
        return changed.total !== undefined && latest.types.length > 0 && types.length === 0 ? 409 : undefined
      }),
    remove: () => save(() => deleteSnapshot(date)),
    onDeleted,
    onGone,
  })
  /** Comes from the import, and the server would refuse any correction of it. */
  const future = date > today()
  const removal = useChoice(false, async () => {
    await form.onDelete()
    if (mayMoveFocus(document.getElementById(date))) onDeleted()
  })
  const deleteQuestion = `Opravdu smazat stav z ${formatDay(date)} (${formatCzk(total)})?`

  if (editing) {
    return (
      <li id={date}>
        <SnapshotForm {...form} deleteQuestion={deleteQuestion} />
      </li>
    )
  }

  return (
    <li id={date} className="py-2">
      <div className="flex items-center gap-2">
        <div className="shrink-0">
          {formatDay(date)}
          {types.length === 0 ? (
            <span className="block text-sm text-neutral-600">{future ? 'v budoucnosti' : 'bez typů'}</span>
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
        {future ? (
          <Button
            aria-label={`Smazat stav z ${formatDay(date)}`}
            onClick={() => !removal.value && window.confirm(deleteQuestion) && void removal.choose(true)}
          >
            <span aria-hidden="true">{removal.value ? '…' : '✕'}</span>
          </Button>
        ) : (
          <Button aria-label={`Upravit stav z ${formatDay(date)}`} autoFocus={refocus} onClick={edit}>
            <span aria-hidden="true">✎</span>
          </Button>
        )}
      </div>
      {removal.error !== undefined && <ErrorNote>Nesmazáno. {errorText(removal.error)}</ErrorNote>}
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
