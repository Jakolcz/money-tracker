import { NotLoaded } from '../editing/NotLoaded.tsx'
import { useSaved } from '../editing/useSaved.ts'
import { useTitle } from '../useTitle.ts'
import type { Portfolio } from './api.ts'
import { PortfolioView } from './PortfolioView.tsx'

export function PortfolioPage() {
  useTitle('Portfolio')
  const { data, error, saving, failures, outdated, reload, refresh, save } = useSaved<Portfolio>('/api/portfolio')

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">Portfolio</h1>
      {data ? (
        <PortfolioView
          portfolio={data}
          saving={saving}
          failures={failures}
          outdated={outdated}
          save={save}
          refresh={refresh}
        />
      ) : (
        <NotLoaded what="Portfolio" error={error} reload={reload} />
      )}
    </div>
  )
}
