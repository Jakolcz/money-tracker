import { formatCzk, formatPercent } from '../amount.ts'
import { Button } from '../Button.tsx'
import { formatDay, formatDaysFromToday } from '../day.ts'
import { useLineEditor } from '../editing/useLineEditor.ts'
import type { Save } from '../editing/useSaved.ts'
import { deleteGoal, type Goal, type GoalRequest, type History, saveGoal } from './api.ts'
import { GoalForm } from './GoalForm.tsx'

export function GoalSection({ goal, save }: { goal: Goal | null; save: Save<History> }) {
  const { editing, refocus, edit, form } = useLineEditor<Partial<GoalRequest>, GoalRequest>({
    line: goal ?? {},
    // What was not changed comes from the latest goal. When that one is gone, from the one that was being edited.
    update: (change) => save((history) => saveGoal({ ...(history.goal ?? goal), ...change } as GoalRequest)),
    remove: () => save(deleteGoal),
    // Unlike a line in a list, this section stays, and gives the focus to its button by itself.
    onDeleted: () => {},
    onGone: () => {},
  })

  async function remove() {
    await form.onDelete()
    form.onClose()
  }

  if (editing) return <GoalForm {...form} onDelete={goal ? remove : undefined} />
  if (!goal) {
    return (
      <div className="mt-3 flex items-center justify-between gap-2">
        <p>Cíl zatím není nastavený.</p>
        <Button autoFocus={refocus} onClick={edit}>
          Nastavit cíl
        </Button>
      </div>
    )
  }

  const { amount, targetDate, progressPercent, missing, daysLeft } = goal
  const reached = progressPercent !== null && progressPercent >= 100
  const deadline = `${daysLeft < 0 ? 'byl' : 'je'} ${formatDaysFromToday(daysLeft)}`

  return (
    <section aria-label="Cíl" className="mt-3">
      <div className="flex items-center justify-between gap-2">
        <p className="wrap-anywhere">
          Cíl <strong className="font-semibold">{formatCzk(amount)}</strong> do {formatDay(targetDate)}
        </p>
        <Button aria-label="Upravit cíl" autoFocus={refocus} onClick={edit}>
          <span aria-hidden="true">✎</span>
        </Button>
      </div>
      {progressPercent === null ? (
        <p>Termín {deadline}. Kolik chybí, uvidíte po uložení prvního stavu.</p>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <div aria-hidden="true" className="h-3 flex-1 overflow-hidden rounded border border-neutral-500">
              <div className="h-full bg-teal-800" style={{ width: `${progressPercent}%` }} />
            </div>
            <span className="tabular-nums">
              <span className="sr-only">Splněno </span>
              {formatPercent(progressPercent)}
            </span>
          </div>
          <p>{reached ? 'Cíl je splněný.' : `Chybí ${formatCzk(missing!)}, termín ${deadline}.`}</p>
        </>
      )}
    </section>
  )
}
