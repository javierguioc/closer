// The moment between a tap and the app: the empty ring, where the full one will be.
export function Opening() {
  return (
    <div role="status" className="mx-auto grid min-h-[70vh] max-w-lg place-items-center px-4">
      <span className="opening-ring" aria-hidden />
      <span className="sr-only">Closer…</span>
    </div>
  )
}
