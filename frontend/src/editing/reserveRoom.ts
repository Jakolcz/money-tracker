/** Keeps a focused control clear of a bar that stays on top and grows with a long total or a message. For its `ref`. */
export function reserveRoom(bar: HTMLDivElement) {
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
