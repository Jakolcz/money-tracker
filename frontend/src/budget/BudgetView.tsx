import { type ReactNode, useRef, useState } from 'react'
import { useBeforeUnload, useBlocker } from 'react-router'
import { formatAmount, formatCzk } from '../amount.ts'
import { AddLine } from './AddLine.tsx'
import { type Budget, updateBudget } from './api.ts'
import { BalanceForm } from './BalanceForm.tsx'
import { ErrorNote } from './ErrorNote.tsx'
import { LineRow } from './LineRow.tsx'
import { Stepper } from './Stepper.tsx'
import { dropDrafts, hasUnsaved, useDraft } from './unsaved.ts'
import type { Save } from './useBudget.ts'

type Props = { budget: Budget; saving: boolean; outdated: boolean; save: Save; refresh: () => Promise<void> }

/** One month, or the template, which has no payments and no balance. */
export function BudgetView({ budget, saving, outdated, save, refresh }: Props) {
  const template = budget.key === 'template'
  const [balanceDraft, setBalanceDraft] = useDraft<string>(`balance:${budget.key}`)
  const savedBalance = budget.balance == null ? '' : formatAmount(budget.balance)
  /** Something was ticked since the balance was last saved. */
  const [balanceOld, setBalanceOld] = useState(false)
  /** Name of a line that turned out to be deleted elsewhere. */
  const [gone, setGone] = useState<string>()
  const balanceInput = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useBlocker(({ currentLocation, nextLocation }) => {
    if (currentLocation.pathname === nextLocation.pathname || !hasUnsaved()) return false
    if (!window.confirm('Některé změny ještě nejsou uložené. Opravdu odejít?')) return true
    dropDrafts()
    return false
  })
  useBeforeUnload((event) => {
    if (hasUnsaved()) event.preventDefault()
  })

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

  const outdatedNote = outdated && (
    <button type="button" className="underline" onClick={() => void refresh().catch(() => {})}>
      Možná není aktuální, načíst znovu
    </button>
  )

  let balanceNote: ReactNode
  if (balanceDraft !== undefined && balanceDraft !== savedBalance) balanceNote = 'Nový zůstatek zatím není uložený.'
  else if (balanceOld) {
    balanceNote = (
      <button type="button" className="underline" onClick={() => balanceInput.current?.focus()}>
        Upravte i zůstatek na účtu
      </button>
    )
  }

  return (
    <div data-unsaved={saving || undefined}>
      {template ? (
        <p role="status">{outdatedNote}</p>
      ) : (
        <div className="sticky top-0 z-10 -mx-4 mt-2 border-b border-neutral-200 bg-white px-4 pt-3 pb-1">
          <div className="flex justify-between gap-2">
            <span aria-hidden="true">Po zaplacení zbude</span>
            {/* The delay keeps it from flashing when the answer is quick. */}
            <span
              aria-hidden="true"
              className={`text-sm text-neutral-600 ${saving ? 'opacity-100 transition-opacity delay-300' : 'opacity-0'}`}
            >
              Přepočítávám…
            </span>
          </div>
          <p role="status" className="text-3xl font-semibold wrap-anywhere tabular-nums">
            <span className="sr-only">Po zaplacení zbude </span>
            {budget.leftAfterPayments == null ? 'doplňte zůstatek' : formatCzk(budget.leftAfterPayments)}
          </p>
          {/* Always takes its room, so that the list does not move under a finger. */}
          <p role="status" className="min-h-8 text-sm leading-8">
            {outdatedNote || balanceNote}
          </p>
        </div>
      )}

      <div className="mt-4 max-w-md space-y-3">
        {!template && (
          <>
            <BalanceForm
              saved={savedBalance}
              draft={balanceDraft}
              onDraft={setBalanceDraft}
              onSave={async (balance) => {
                await save((current) => updateBudget(current, { balance }))
                setBalanceOld(false)
              }}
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
                setGone(line.name)
                heading.current?.focus()
                refresh().catch(() => {})
              }}
            />
          ))}
        </ul>
      )}

      <AddLine budgetKey={budget.key} save={save} refresh={refresh} />
      {/* Set once a month at most, so on a phone it must not push the lines down. */}
      {!template && <div className="mt-8 max-w-md">{weeksInMonth}</div>}
    </div>
  )
}
