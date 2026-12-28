import { type ComponentType, useEffect, useState } from 'react'
import type { ChartProps } from './HistoryChart.tsx'

/** Downloads the chart only when it is needed. A download that fails must not take the rest of the screen away. */
export function LazyChart(props: ChartProps) {
  const [{ Chart, failed }, setState] = useState<{ Chart?: ComponentType<ChartProps>; failed?: boolean }>({})

  useEffect(() => {
    import('./HistoryChart.tsx').then(
      ({ HistoryChart }) => setState({ Chart: HistoryChart }),
      () => setState({ failed: true }),
    )
  }, [])

  if (Chart) return <Chart {...props} />
  return (
    <p className="flex h-64 items-center justify-center text-center">
      {failed ? 'Graf se nepodařilo načíst. Zkuste načíst celou stránku znovu. Hodnoty jsou i v seznamu níže.' : 'Načítám graf…'}
    </p>
  )
}
