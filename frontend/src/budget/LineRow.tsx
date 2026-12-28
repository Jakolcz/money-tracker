import { useState } from 'react'
import { formatAmount } from '../amount.ts'
import { Button } from '../Button.tsx'
import { errorText } from '../errorText.ts'
import { deleteLine, type Line, type LineRequest, updateLine } from './api.ts'
import { ErrorNote } from './ErrorNote.tsx'
import { LineForm } from './LineForm.tsx'
import { type Save, useChoice } from './useBudget.ts'

type Props = { line: Line; template: boolean; save: Save; onDeleted: () => void }

export function LineRow({ line, template, save, onDeleted }: Props) {
  /** Undefined until the first edit, so that the focus returns to the button only after one. */
  const [editing, setEditing] = useState<boolean>()

  const update = (change: Partial<LineRequest>) =>
    save((budget) => updateLine(budget.items.find(({ id }) => id === line.id) ?? line, change))
  const paid = useChoice(line.paid, (value) => update({ paid: value }))

  if (editing) {
    return (
      <li>
        <LineForm
          line={line}
          onSave={async (fields) => {
            await update(fields)
            setEditing(false)
          }}
          onDelete={async () => {
            await save(() => deleteLine(line.id))
            onDeleted()
          }}
          onClose={() => setEditing(false)}
        />
      </li>
    )
  }

  const details = [line.weekly && 'každý týden', line.note].filter(Boolean).join(' · ')
  const text = (
    <span className="min-w-0 break-words">
      <span className={paid.value ? 'text-neutral-600 line-through' : ''}>{line.name}</span>
      {details && <span className="block text-sm text-neutral-600">{details}</span>}
    </span>
  )

  return (
    <li className="py-1">
      <div className="flex items-center gap-2">
        {template ? (
          <div className="flex min-h-11 min-w-0 flex-1 items-center">{text}</div>
        ) : (
          <label className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={paid.value}
              onChange={(event) => void paid.choose(event.target.checked)}
              className="size-6 shrink-0 accent-teal-800"
            />
            {text}
          </label>
        )}
        <div className="shrink-0 text-right tabular-nums">
          {!template && (
            <div className="font-semibold">
              <span className="sr-only">Zbývá </span>
              {formatAmount(line.remaining)}
            </div>
          )}
          <div className={template ? '' : 'text-sm text-neutral-600'}>
            <span className={template ? 'sr-only' : ''}>plán </span>
            {formatAmount(line.planned)}
          </div>
        </div>
        <Button aria-label={`Upravit řádek ${line.name}`} autoFocus={editing === false} onClick={() => setEditing(true)}>
          <span aria-hidden="true">✎</span>
        </Button>
      </div>
      {!template && line.amount > 0 && !paid.value && (
        <p className="pb-2 pl-9 text-sm text-neutral-600">Až výplata dorazí, odškrtněte ji.</p>
      )}
      {paid.error !== undefined && <ErrorNote>Neuloženo. {errorText(paid.error)}</ErrorNote>}
    </li>
  )
}
