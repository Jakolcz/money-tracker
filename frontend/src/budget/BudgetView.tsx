import { type ReactNode, useRef, useState } from 'react'
import { formatAmount, formatCzk } from '../amount.ts'
import { AddNew } from '../editing/AddNew.tsx'
import { ErrorNote } from '../editing/ErrorNote.tsx'
import { mayMoveFocus } from '../editing/focus.ts'
import { OutdatedNote } from '../editing/OutdatedNote.tsx'
import { TotalBar } from '../editing/TotalBar.tsx'
import { useLeaveQuestion } from '../editing/unsaved.ts'
import type { Save } from '../editing/useSaved.ts'
import { addLine, type Budget, type LineRequest, updateBudget } from './api.ts'
import { BalanceForm } from './BalanceForm.tsx'
import { LineForm } from './LineForm.tsx'
import { LineRow } from './LineRow.tsx'
import { Stepper } from './Stepper.tsx'

type Props = { budget: Budget; saving: boolean; outdated: boolean; save: Save<Budget>; refresh: () => Promise<void> }

/** One month, or the template, which has no payments and no balance. */
export function BudgetView({ budget, saving, outdated, save, refresh }: Props) {
  const template = budget.key === 'template'
  const [balanceDraft, setBalanceDraft] = useState<string>()
  /** Something was ticked since the balance was last saved. */
  const [balanceOld, setBalanceOld] = useState(false)
  /** Name of a line that turned out to be deleted elsewhere. */
  const [gone, setGone] = useState<string>()
  const balanceInput = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useLeaveQuestion()

  const weeksInMonth = (
    <Stepper
      label="Týdnů v měsíci"
      value={budget.weeks}
      max={6}
      onSave={(weeks) =>
        save((current) =>
          updateBudget(current, { weeks, weeksLeft: template ? weeks : Math.min(current.weeksLeft, weeks) }),
        )
      }
    />
  )

  const outdatedNote = outdated && <OutdatedNote refresh={refresh} />

  let balanceNote: ReactNode
  if (balanceDraft !== undefined) balanceNote = 'Nový zůstatek zatím není uložený.'
  else if (balanceOld) {
    balanceNote = (
      <button type="button" className="underline" onClick={() => balanceInput.current?.focus()}>
        Zkontrolujte i zůstatek na účtu
      </button>
    )
  }

  return (
    <div data-unsaved={saving || undefined}>
      {template ? (
        <p role="status">{outdatedNote}</p>
      ) : (
        <TotalBar
          label="Po zaplacení zbude"
          value={budget.leftAfterPayments == null ? 'doplňte zůstatek' : formatCzk(budget.leftAfterPayments)}
          saving={saving}
          note={outdatedNote || balanceNote}
        />
      )}

      <div className="mt-4 max-w-md space-y-3">
        {!template && (
          <>
            <BalanceForm
              saved={budget.balance == null ? '' : formatAmount(budget.balance)}
              draft={balanceDraft}
              onDraft={setBalanceDraft}
              onSave={async (balance) => {
                await save((current) => updateBudget(current, { balance }))
                setBalanceOld(false)
              }}
              onConfirm={() => setBalanceOld(false)}
              inputRef={balanceInput}
            />
            <Stepper
              label="Zbývá týdnů"
              value={budget.weeksLeft}
              max={budget.weeks}
              onSave={(weeksLeft) =>
                save((current) => updateBudget(current, { weeksLeft: Math.min(weeksLeft, current.weeks) }))
              }
            />
          </>
        )}
        {template && weeksInMonth}
        <p className="flex justify-between gap-2">
          Výsledek měsíce podle plánu <strong className="font-semibold tabular-nums">{formatCzk(budget.result)}</strong>
        </p>
      </div>

      <div className="mt-6 flex items-baseline justify-between gap-2 border-b border-neutral-200 pb-2">
        <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold">
          {template ? 'Řádky šablony' : 'Příjmy a výdaje'}
        </h2>
        <span className="text-sm text-neutral-600">{template ? 'plán, Kč' : 'zbývá, Kč'}</span>
      </div>
      {gone !== undefined && <ErrorNote>Řádek „{gone}“ už na serveru není, nejspíš ho někdo smazal.</ErrorNote>}
      {budget.items.length === 0 ? (
        <p className="py-4">
          {template
            ? 'Šablona je prázdná. Přidejte řádky, které se opakují každý měsíc, třeba výplatu a nájem.'
            : 'V tomhle měsíci není žádný řádek. Přidejte první.'}
        </p>
      ) : (
        <ul className="divide-y divide-neutral-200">
          {budget.items.map((line) => (
            <LineRow
              key={line.id}
              line={line}
              template={template}
              save={save}
              onTicked={() => setBalanceOld(budget.balance != null)}
              onDeleted={() => heading.current?.focus()}
              onGone={() => {
                // The row may be going away with the whole page.
                if (!heading.current) return
                setGone(line.name)
                if (mayMoveFocus(document.getElementById(line.id))) heading.current.focus()
                refresh().catch(() => {})
              }}
            />
          ))}
        </ul>
      )}

      <div className="mt-3">
        <AddNew
          what="řádek"
          add={(line: LineRequest) => save(({ key }) => addLine(key, line))}
          refresh={refresh}
          form={({ onSave, ...props }) => (
            <LineForm {...props} onSave={(fields) => onSave({ ...fields, paid: false })} />
          )}
        />
      </div>
      {/* Set once a month at most, so on a phone it must not push the lines down. */}
      {!template && <div className="mt-8 max-w-md">{weeksInMonth}</div>}
    </div>
  )
}
