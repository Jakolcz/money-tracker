import { NotLoaded } from '../editing/NotLoaded.tsx'
import { useSaved } from '../editing/useSaved.ts'
import { useTitle } from '../useTitle.ts'
import type { History } from './api.ts'
import { HistoryView } from './HistoryView.tsx'

export function HistoryPage() {
  useTitle('Vývoj')
  const { data, error, saving, outdated, reload, refresh, save } = useSaved<History>('/api/history')

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">Vývoj</h1>
      {data ? (
        <HistoryView history={data} saving={saving} outdated={outdated} save={save} refresh={refresh} />
      ) : (
        <NotLoaded what="Vývoj" error={error} reload={reload} />
      )}
    </div>
  )
}
