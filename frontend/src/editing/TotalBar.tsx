import type { ReactNode, Ref } from 'react'

type Props = {
  label: string
  value: string
  saving: boolean
  /** Why the total may not be right yet. */
  note?: ReactNode
  /** Longer messages that must be seen wherever the list is scrolled to. */
  children?: ReactNode
  /** With a ref, the total can take the focus. */
  ref?: Ref<HTMLParagraphElement>
}

/** Keeps a focused control clear of the bar, which grows with a long total or a message. */
function reserveRoom(bar: HTMLDivElement) {
  const { style } = document.documentElement
  const observer = new ResizeObserver(() => {
    style.scrollPaddingTop = `${bar.offsetHeight + 4}px`
  })
  observer.observe(bar)
  return () => {
    observer.disconnect()
    style.scrollPaddingTop = ''
  }
}

/** The number a screen is about. Stays on top while the lines below it are edited. */
export function TotalBar({ label, value, saving, note, children, ref }: Props) {
  return (
    <div ref={reserveRoom} className="sticky top-0 z-10 -mx-4 mt-2 border-b border-neutral-200 bg-white px-4 pt-3 pb-1">
      <div className="flex justify-between gap-2">
        <span aria-hidden="true">{label}</span>
        {/* The delay keeps it from flashing when the answer is quick. */}
        <span
          aria-hidden="true"
          className={`text-sm text-neutral-600 ${saving ? 'opacity-100 transition-opacity delay-300' : 'opacity-0'}`}
        >
          Přepočítávám…
        </span>
      </div>
      <p ref={ref} tabIndex={ref ? -1 : undefined} role="status" className="w-fit text-3xl font-semibold wrap-anywhere tabular-nums">
        <span className="sr-only">{label} </span>
        {value}
      </p>
      {/* Always takes its room, so that the list does not move under a finger. */}
      <p role="status" className="min-h-8 text-sm leading-8">
        {note}
      </p>
      {children}
    </div>
  )
}
