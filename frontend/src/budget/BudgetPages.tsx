import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { ApiError } from '../api/client.ts'
import { Button } from '../Button.tsx'
import { buttonClass } from '../buttonClass.ts'
import { errorText } from '../errorText.ts'
import { useTitle } from '../useTitle.ts'
import { createMonth } from './api.ts'
import { BudgetView } from './BudgetView.tsx'
import { ErrorNote } from './ErrorNote.tsx'
import { currentMonth, isMonth, monthName, shiftMonth } from './month.ts'
import { hasUnsaved } from './unsaved.ts'
import { type Save, useBudget, useChoice, useOnReturn } from './useBudget.ts'

export function MonthPage() {
  const { month = currentMonth() } = useParams()
  // Only to render again in a new month. An unsaved text would go away with the old one, so then it has to wait.
  const [, setCurrent] = useState(currentMonth)
  useOnReturn(() => {
    if (!hasUnsaved()) setCurrent(currentMonth())
  })
  return isMonth(month) ? <Month month={month} /> : <Navigate to="/" replace />
}

function Month({ month }: { month: string }) {
  useTitle(`Rozpočet ${monthName(month)}`)
  const previous = shiftMonth(month, -1)
  const next = shiftMonth(month, 1)

  return (
    <div className="max-w-2xl">
      <div className="flex items-center justify-between gap-2">
        <Link to={`/rozpocet/${previous}`} aria-label={`Předchozí měsíc, ${monthName(previous)}`} className={buttonClass()}>
          ‹
        </Link>
        <h1 className="text-2xl font-semibold first-letter:uppercase">{monthName(month)}</h1>
        <Link to={`/rozpocet/${next}`} aria-label={`Další měsíc, ${monthName(next)}`} className={buttonClass()}>
          ›
        </Link>
      </div>
      <MonthBudget key={month} month={month} />
      <p className="mt-8">
        <Link to="/rozpocet/sablona" className="inline-block py-2 text-teal-800 underline">
          Upravit šablonu měsíce
        </Link>
      </p>
    </div>
  )
}

function MonthBudget({ month }: { month: string }) {
  const { budget, error, saving, outdated, reload, refresh, save } = useBudget(month)

  if (budget) return <BudgetView budget={budget} saving={saving} outdated={outdated} save={save} refresh={refresh} />
  if (error instanceof ApiError && error.status === 404) return <MissingMonth month={month} save={save} reload={reload} />
  return <NotLoaded error={error} reload={reload} />
}

function MissingMonth({ month, save, reload }: { month: string; save: Save; reload: () => void }) {
  const template = useBudget('template')
  const creation = useChoice(false, async () => {
    try {
      await save(() => createMonth(month))
    } catch (failure) {
      // It was created in the meantime, for example in another window.
      if (failure instanceof ApiError && failure.status === 409) return reload()
      throw failure
    }
  })

  if (!template.budget) return <NotLoaded error={template.error} reload={template.reload} />
  if (template.budget.items.length === 0) {
    return (
      <div className="mt-6 space-y-4">
        <p>
          Měsíc se zakládá ze šablony a ta je zatím prázdná. Nejdřív do ní přidejte řádky, které se opakují každý měsíc,
          třeba výplatu a nájem.
        </p>
        <Link to="/rozpocet/sablona" className={buttonClass('primary')}>
          Vyplnit šablonu
        </Link>
      </div>
    )
  }
  return (
    <div className="mt-6 space-y-4">
      <p>Tenhle měsíc ještě nemá rozpočet.</p>
      <Button look="primary" onClick={() => !creation.value && void creation.choose(true)}>
        {creation.value ? 'Zakládám…' : 'Založit z šablony'}
      </Button>
      {creation.error !== undefined && <ErrorNote>Nezaloženo. {errorText(creation.error)}</ErrorNote>}
    </div>
  )
}

export function TemplatePage() {
  useTitle('Šablona měsíce')
  const { budget, error, saving, outdated, reload, refresh, save } = useBudget('template')

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">Šablona měsíce</h1>
      <p className="mt-3 text-neutral-600">
        Každý nový měsíc začíná jako kopie šablony. Měsíce, které už existují, se její úpravou nezmění.
      </p>
      {budget ? <BudgetView budget={budget} saving={saving} outdated={outdated} save={save} refresh={refresh} /> : <NotLoaded error={error} reload={reload} />}
      <p className="mt-8">
        <Link to="/" className="inline-block py-2 text-teal-800 underline">
          Přejít na aktuální měsíc
        </Link>
      </p>
    </div>
  )
}

function NotLoaded({ error, reload }: { error: unknown; reload: () => void }) {
  if (error === undefined) {
    return (
      <p role="status" className="mt-6">
        Načítám…
      </p>
    )
  }
  return (
    <div className="mt-6 space-y-4">
      <ErrorNote>Rozpočet se nepodařilo načíst. {errorText(error)}</ErrorNote>
      <Button onClick={reload}>Zkusit znovu</Button>
    </div>
  )
}
