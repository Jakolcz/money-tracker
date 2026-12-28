import { formatCzk } from '../amount.ts'
import type { Portfolio } from './api.ts'
import { typeNames } from './names.ts'

const percent = new Intl.NumberFormat('cs-CZ', { style: 'unit', unit: 'percent', minimumFractionDigits: 1 })

export function TypeHeader({ type, total, share }: Pick<Portfolio['types'][number], 'type' | 'total' | 'share'>) {
  return (
    <li className="pt-8 pb-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h2 className="text-lg font-semibold">{typeNames[type]}</h2>
        {total === null ? (
          <span className="text-neutral-600">bez součtu, chybí kurz</span>
        ) : (
          <span className="text-lg font-semibold tabular-nums">{formatCzk(total)}</span>
        )}
      </div>
      {share !== null && (
        <div className="mt-1 flex items-center gap-2">
          <div aria-hidden="true" className="h-3 flex-1 overflow-hidden rounded border border-neutral-500">
            <div className="h-full bg-teal-800" style={{ width: `${share}%` }} />
          </div>
          <span className="w-16 text-right text-sm tabular-nums">
            <span className="sr-only">Podíl na celku </span>
            {percent.format(share)}
          </span>
        </div>
      )}
    </li>
  )
}
