export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-[1480px] px-4 py-10 sm:px-6">
      <div className="h-3 w-32 animate-pulse rounded bg-line" />
      <div className="mt-4 h-9 w-72 animate-pulse rounded bg-line" />
      <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <div className="h-48 animate-pulse rounded-xl border border-line bg-panel" />
          <div className="h-20 animate-pulse rounded-xl border border-line bg-panel" />
          <div className="h-72 animate-pulse rounded-xl border border-line bg-panel" />
        </div>
        <div className="space-y-3">
          <div className="h-48 animate-pulse rounded-xl border border-line bg-panel" />
          <div className="h-48 animate-pulse rounded-xl border border-line bg-panel" />
        </div>
      </div>
      <p className="mt-6 font-mono text-[9px] uppercase tracking-[0.14em] text-faint">
        Recomputing exits from the snapshot…
      </p>
    </div>
  );
}
