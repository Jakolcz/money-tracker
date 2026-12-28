import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { formatCzk } from '../amount.ts'
import { formatDay, formatDaysFromToday } from '../day.ts'
import { AddNew } from '../editing/AddNew.tsx'
import { mayMoveFocus } from '../editing/focus.ts'
import { ErrorNote } from '../editing/ErrorNote.tsx'
import { GoneNote } from '../editing/GoneNote.tsx'
import { OutdatedNote } from '../editing/OutdatedNote.tsx'
import { TotalBar } from '../editing/TotalBar.tsx'
import { useLeaveQuestion } from '../editing/unsaved.ts'
import type { Save } from '../editing/useSaved.ts'
import { type History, loadHistory, type SavedToday, saveToday, serverToday, type Snapshot } from './api.ts'
import { Change } from './Change.tsx'
import { GoalSection } from './GoalSection.tsx'
import { LazyChart } from './LazyChart.tsx'
import { saveByHand } from './saveByHand.ts'
import { SaveToday } from './SaveToday.tsx'
import { SnapshotForm } from './SnapshotForm.tsx'
import { SnapshotRow } from './SnapshotRow.tsx'

type Props = {
  history: History
  saving: boolean
  outdated: boolean
  save: Save<History>
  refresh: () => Promise<void>
}

export function HistoryView({ history, saving, outdated, save, refresh }: Props) {
  /** Dates of snapshots that turned out to be deleted elsewhere. */
  const [gone, setGone] = useState<string[]>([])
  const page = useRef<HTMLDivElement>(null)
  const total = useRef<HTMLParagraphElement>(null)

  useLeaveQuestion()

  const { snapshots, summary, goal } = history
  const [latest, previous] = snapshots
  const inFuture = ({ date }: Snapshot) => date > serverToday(history)!
  const focusTotal = () => total.current?.focus({ preventScroll: true })
  const outdatedNote = outdated && <OutdatedNote refresh={refresh} />
  const goneNote = (
    <GoneNote
      names={gone.map((date) => `stav z ${formatDay(date)}`)}
      onHide={() => {
        setGone([])
        focusTotal()
      }}
    />
  )

  return (
    <div ref={page} data-unsaved={saving || undefined}>
      {latest ? (
        <TotalBar
          ref={total}
          label={`Celkem k ${formatDay(latest.date)}`}
          value={formatCzk(latest.total)}
          saving={saving}
          note={
            previous && latest.change !== null ? (
              <>
                Od {formatDay(previous.date)} <Change amount={latest.change} percent={latest.changePercent} />
              </>
            ) : (
              'První uložený stav'
            )
          }
        >
          {inFuture(latest) && (
            <ErrorNote>Tenhle stav je v budoucnosti. Smažte ho v seznamu, jinak přehled nesedí.</ErrorNote>
          )}
          {outdated && <p className="pb-1 text-sm">{outdatedNote}</p>}
          {goneNote}
        </TotalBar>
      ) : (
        <div className="mt-6 space-y-3">
          <p>
            Zatím tu není žádný uložený stav. Uložte dnešní součet portfolia a za čas ho uložte znovu, třeba po každé
            úpravě portfolia. Tady pak uvidíte, jak se částka mění.
          </p>
          {outdatedNote}
          {goneNote}
        </div>
      )}

      {summary && previous && (
        <p className="mt-3">
          Od {formatDay(summary.firstDate)} do {formatDay(latest.date)}{' '}
          <Change amount={summary.gain} percent={summary.growthPercent} />. Historie začala{' '}
          {formatDaysFromToday(-summary.days)}.
        </p>
      )}
      <GoalSection goal={goal} save={save} />

      <div className="mt-4">
        <SaveToday
          history={history}
          save={async () => {
            let saved!: SavedToday
            await save(async () => {
              saved = await saveToday(await loadHistory())
              return saved.history
            })
            return saved
          }}
        >
          Zapíše součet, který je teď v{' '}
          <Link to="/portfolio" className="text-teal-800 underline">
            Portfoliu
          </Link>
          .
        </SaveToday>
      </div>

      {latest && (
        <>
          <h2 className="mt-8 text-lg font-semibold">Vývoj v čase, Kč</h2>
          <LazyChart snapshots={snapshots} goal={goal?.amount} />
        </>
      )}

      <h2 className="mt-8 mb-3 text-lg font-semibold">Uložené stavy</h2>
      <AddNew
        what="starší stav"
        add={(added: Pick<Snapshot, 'date' | 'total'>) =>
          saveByHand(save, added.date, added.total, (latest) => (latest ? 409 : undefined))
        }
        refresh={refresh}
        form={(props) => <SnapshotForm {...props} taken={(day) => snapshots.some(({ date }) => date === day)} />}
      />
      {latest && (
        <ul className="mt-2 divide-y divide-neutral-200">
          {snapshots.map((snapshot) => (
            <SnapshotRow
              key={snapshot.date}
              snapshot={snapshot}
              future={inFuture(snapshot)}
              save={save}
              onDeleted={focusTotal}
              onGone={() => {
                // The row may be going away with the whole page.
                if (!page.current) return
                setGone((dates) => (dates.includes(snapshot.date) ? dates : [...dates, snapshot.date]))
                if (mayMoveFocus(document.getElementById(snapshot.date))) focusTotal()
                refresh().catch(() => {})
              }}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
