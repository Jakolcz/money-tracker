import { useRef, useState } from 'react'
import { useBeforeUnload, useBlocker } from 'react-router'
import { formatCzk } from '../amount.ts'
import { Button } from '../Button.tsx'
import { addLine, type Budget, updateBudget } from './api.ts'
import { BalanceForm } from './BalanceForm.tsx'
import { LineForm } from './LineForm.tsx'
import { LineRow } from './LineRow.tsx'
import { Stepper } from './Stepper.tsx'
import type { Save } from './useBudget.ts'

/** Forms mark themselves with `data-unsaved` while they hold something that is not on the server. */
const hasUnsaved = () => document.querySelector('[data-unsaved]') !== null

/** One month, or the template, which has no payments and no balance. */
export function BudgetView({ budget, saving, save }: { budget: Budget; saving: boolean; save: Save }) {
  const template = budget.key === 'template'
  /** Undefined while no line is being added, otherwise grows with every added line to start with an empty form. */
  const [adding, setAdding] = useState<number>()
  const [addClosed, setAddClosed] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  useBlocker(() => (saving || hasUnsaved()) && !window.confirm('Některé změny ještě nejsou uložené. Opravdu odejít?'))
  useBeforeUnload((event) => {
    if (saving || hasUnsaved()) event.preventDefault()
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

  return (
    <>
      {!template && (
        <div className="sticky top-0 z-10 -mx-4 mt-2 flex items-baseline justify-between gap-2 border-b border-neutral-200 bg-white px-4 py-3">
          <p role="status">
            Po zaplacení zbude{' '}
            <strong className="block text-3xl font-semibold tabular-nums">
              {budget.leftAfterPayments == null ? 'doplňte zůstatek' : formatCzk(budget.leftAfterPayments)}
            </strong>
          </p>
          {/* The delay keeps it from flashing when the answer is quick. */}
          <span
            aria-hidden="true"
            className={`text-sm text-neutral-600 ${saving ? 'opacity-100 transition-opacity delay-300' : 'opacity-0'}`}
          >
            Přepočítávám…
          </span>
        </div>
      )}

      <div className="mt-4 max-w-md space-y-3">
        {!template && (
          <>
            <BalanceForm
              balance={budget.balance}
              onSave={(balance) => save((current) => updateBudget(current, { balance }))}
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
      {budget.items.length === 0 ? (
        <p className="py-4">
          {template
            ? 'Šablona je prázdná. Přidejte řádky, které se opakují každý měsíc, třeba výplatu a nájem.'
            : 'V tomhle měsíci není žádný řádek. Přidejte první.'}
        </p>
      ) : (
        <ul className="divide-y divide-neutral-200">
          {budget.items.map((line) => (
            <LineRow key={line.id} line={line} template={template} save={save} onDeleted={() => heading.current?.focus()} />
          ))}
        </ul>
      )}

      <div className="mt-3">
        {adding === undefined ? (
          <Button autoFocus={addClosed} onClick={() => setAdding(0)}>
            Přidat řádek
          </Button>
        ) : (
          <LineForm
            key={adding}
            onSave={async (fields) => {
              await save(({ key }) => addLine(key, { ...fields, paid: false }))
              setAdding(adding + 1)
            }}
            onClose={() => {
              setAdding(undefined)
              setAddClosed(true)
            }}
          />
        )}
      </div>
      {/* Set once a month at most, so on a phone it must not push the lines down. */}
      {!template && <div className="mt-8 max-w-md">{weeksInMonth}</div>}
    </>
  )
}
