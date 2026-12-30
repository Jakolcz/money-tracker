import { useRef } from 'react'
import { NotLoaded } from '../editing/NotLoaded.tsx'
import { useSaved } from '../editing/useSaved.ts'
import { useTitle } from '../useTitle.ts'
import type { StockRanges } from './api.ts'
import { RangesView } from './RangesView.tsx'

export function RangesPage() {
  useTitle('Pásma')
  const { data, error, saving, outdated, reload, refresh, save } = useSaved<StockRanges>('/api/stock-ranges')
  const title = useRef<HTMLHeadingElement>(null)

  return (
    <div className="max-w-2xl">
      <h1 ref={title} tabIndex={-1} className="w-fit text-2xl font-semibold">
        Pásma
      </h1>
      {data ? (
        <RangesView
          stocks={data.stocks}
          saving={saving}
          outdated={outdated}
          save={save}
          refresh={refresh}
          focusTitle={() => title.current?.focus({ preventScroll: true })}
        />
      ) : (
        <NotLoaded what="Pásma" error={error} reload={reload} />
      )}
    </div>
  )
}
