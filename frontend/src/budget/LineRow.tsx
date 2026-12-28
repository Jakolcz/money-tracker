import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { formatAmount } from '../amount.ts'
import { ApiError } from '../api/client.ts'
import { Button } from '../Button.tsx'
import { saveErrorText } from '../errorText.ts'
import { deleteLine, type Line, type LineRequest, updateLine } from './api.ts'
import { ErrorNote } from './ErrorNote.tsx'
import { LineForm } from './LineForm.tsx'
import { type Save, useChoice } from './useBudget.ts'

type Props = {
  line: Line
  template: boolean
  save: Save
  onTicked: () => void
  onDeleted: () => void
  /** The line was deleted elsewhere. */
  onGone: () => void
}

const isGone = (error: unknown) => error instanceof ApiError && error.status === 404

export function LineRow({ line, template, save, onTicked, onDeleted, onGone }: Props) {
  /** Undefined until the first edit, so that the focus returns to the button only after one. */
  const [editing, setEditing] = useState<boolean>()
  const [gone, setGone] = useState(false)
  const deleting = useRef(false)

  // The answer to a change of another line can take this one away, with a form and its text.
  const onRemoved = useEffectEvent(() => {
    if (editing && !deleting.current) onGone()
  })
  useEffect(() => () => onRemoved(), [])

  const update = (change: Partial<LineRequest>) =>
    save((budget) => updateLine(budget.items.find(({ id }) => id === line.id) ?? line, change))
  const paid = useChoice(line.paid, async (value) => {
    try {
      await update({ paid: value })
    } catch (error) {
      if (isGone(error)) return onGone()
      throw error
    }
    if (value) onTicked()
  })

  if (editing) {
    return (
      <li>
        <LineForm
          line={line}
          onSave={async (fields) => {
            // The rest may have been changed on another device since this form was opened.
            const changed = Object.entries(fields).filter(([field, value]) => value !== line[field as keyof typeof fields])
            try {
              await update(Object.fromEntries(changed))
              setEditing(false)
            } catch (error) {
              // Loading the list right away would take the form and its text away with the line.
              setGone(isGone(error))
              throw error
            }
          }}
          onDelete={async () => {
            deleting.current = true
            try {
              await save(() => deleteLine(line.id))
              onDeleted()
            } catch (error) {
              deleting.current = false
              if (!isGone(error)) throw error
              setEditing(false)
              onGone()
            }
          }}
          onClose={() => {
            setEditing(false)
            if (gone) onGone()
          }}
        />
      </li>
    )
  }

  const income = line.amount > 0
  const done = income ? 'Přijato' : 'Zaplaceno'
  const status = paid.value ? done : `Ne${done.toLowerCase()}`
  const details = [!template && status, line.weekly && 'každý týden', line.note].filter(Boolean).join(' · ')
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
              aria-label={`${done}: ${line.name}`}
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
      {!template && income && !paid.value && (
        <p className="pb-2 pl-9 text-sm text-neutral-600">Až peníze přijdou, zaškrtněte řádek.</p>
      )}
      {paid.error !== undefined && <ErrorNote>{saveErrorText(paid.error)}</ErrorNote>}
    </li>
  )
}
