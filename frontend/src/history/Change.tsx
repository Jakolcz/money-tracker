import { formatChange, formatChangeSize, formatPercentChange } from '../amount.ts'

type Props = {
  amount: number
  /** Null when it is counted from 0. */
  percent: number | null
  /** Without the visible word, for a list. */
  short?: boolean
}

/** `přibylo 10 000,00 Kč (+10,00 %)`. The word and the sign tell a gain from a loss, the colour only helps. */
export function Change({ amount, percent, short }: Props) {
  if (amount === 0) return 'beze změny'
  const gain = amount > 0
  return (
    <span className={`tabular-nums ${gain ? 'text-teal-800' : 'text-red-800'}`}>
      <span className={short ? 'sr-only' : undefined}>{gain ? 'přibylo' : 'ubylo'} </span>
      {short ? formatChange(amount) : formatChangeSize(amount)}
      {percent !== null && ` (${formatPercentChange(percent)})`}
    </span>
  )
}
