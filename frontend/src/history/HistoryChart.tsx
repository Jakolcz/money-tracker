import { CartesianGrid, Line, LineChart, ReferenceLine, Tooltip, type TooltipContentProps, XAxis, YAxis } from 'recharts'
import { formatCzk, formatRough } from '../amount.ts'
import { formatDay } from '../day.ts'
import type { Snapshot } from './api.ts'
import { amountScale, timeScale, toPoints } from './chartScale.ts'

/** With more points than this, their dots would hide the line. */
const MAX_DOTS = 30

export type ChartProps = { snapshots: Snapshot[]; goal?: number }

/** Import it only through `LazyChart`. Recharts is almost as big as the rest of the app. */
export function HistoryChart({ snapshots, goal }: ChartProps) {
  const points = toPoints(snapshots)
  const time = timeScale(points[0].time, points[points.length - 1].time)
  const { ticks, goalInside } = amountScale(points.map(({ total }) => total), goal)
  const text = { fontSize: 12, fill: 'var(--color-neutral-600)' }
  const line = 'var(--color-teal-800)'

  return (
    <>
      {/* Not at the line itself, where the curve would go through the text. */}
      {goal !== undefined && (
        <p className="text-sm text-neutral-600">
          {goalInside && (
            <span aria-hidden="true" className="mr-2 inline-block w-6 border-t-2 border-dashed border-neutral-600 align-middle" />
          )}
          Cíl {formatCzk(goal)}
          {!goalInside && ' je vysoko nad grafem'}
        </p>
      )}
      <LineChart
        responsive
        data={points}
        margin={{ top: 12, right: 8, bottom: 0, left: 0 }}
        className="h-64 w-full"
        aria-label="Graf celkové částky v čase. Šipkami doleva a doprava projdete hodnoty, všechny jsou i v seznamu pod grafem."
      >
        <CartesianGrid vertical={false} stroke="var(--color-neutral-200)" />
        <XAxis
          dataKey="time"
          type="number"
          domain={time.domain}
          ticks={time.ticks}
          tickFormatter={time.format}
          interval="preserveStartEnd"
          tick={text}
          stroke="var(--color-neutral-400)"
        />
        <YAxis
          domain={[0, ticks[ticks.length - 1]]}
          ticks={ticks}
          tickFormatter={formatRough}
          interval={0}
          width="auto"
          tick={text}
          axisLine={false}
          tickLine={false}
        />
        {goalInside && (
          <ReferenceLine
            y={goal}
            stroke="var(--color-neutral-600)"
            strokeWidth={1.5}
            strokeDasharray="6 4"
          />
        )}
        <Tooltip content={Reading} isAnimationActive={false} />
        <Line
          dataKey="total"
          type="linear"
          stroke={line}
          strokeWidth={2}
          dot={points.length <= MAX_DOTS && { r: 4, fill: line, stroke: 'white', strokeWidth: 2 }}
          activeDot={{ r: 5, fill: line, stroke: 'white', strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </LineChart>
    </>
  )
}

/** The point under a finger or a mouse. */
function Reading({ active, payload }: TooltipContentProps) {
  const point: ReturnType<typeof toPoints>[number] | undefined = payload[0]?.payload
  if (!active || !point) return null
  return (
    <p role="status" className="rounded border border-neutral-400 bg-white px-3 py-2 text-sm">
      <strong className="block font-semibold tabular-nums">{formatCzk(point.total)}</strong>
      {formatDay(point.date)}
    </p>
  )
}
