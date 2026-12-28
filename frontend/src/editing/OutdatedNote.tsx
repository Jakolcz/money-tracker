export function OutdatedNote({ refresh }: { refresh: () => Promise<void> }) {
  return (
    <button type="button" className="underline" onClick={() => void refresh().catch(() => {})}>
      Možná není aktuální, načíst znovu
    </button>
  )
}
