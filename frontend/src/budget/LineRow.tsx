import { formatAmount } from '../amount.ts'
import { Button } from '../Button.tsx'
import { ErrorNote } from '../editing/ErrorNote.tsx'
import { isGone, useLineEditor } from '../editing/useLineEditor.ts'
import { type Save, useChoice } from '../editing/useSaved.ts'
import { saveErrorText } from '../errorText.ts'
import { type Budget, deleteLine, type Line, type LineRequest, updateLine } from './api.ts'
import { LineForm } from './LineForm.tsx'

type Props = {
  line: Line
  template: boolean
  save: Save<Budget>
  onTicked: () => void
  onDeleted: () => void
  /** The line was deleted elsewhere. */
  onGone: () => void
}

export function LineRow({ line, template, save, onTicked, onDeleted, onGone }: Props) {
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
  const { editing, refocus, edit, form } = useLineEditor<Line, Partial<LineRequest>>({
    line,
    update,
    remove: () => save(() => deleteLine(line.id)),
    onDeleted,
    onGone,
  })

  if (editing) {
    return (
      <li id={line.id}>
        <LineForm {...form} />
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
    <li id={line.id} className="py-1">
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
        <Button aria-label={`Upravit řádek ${line.name}`} autoFocus={refocus} onClick={edit}>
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
