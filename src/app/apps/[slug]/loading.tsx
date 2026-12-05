export default function Loading() {
  return (
    <div role="status" className="max-w-4xl space-y-8">
      <span className="sr-only">Loading guide…</span>
      <div aria-hidden="true" className="flex items-center gap-4">
        <div className="size-14 animate-pulse rounded-sm bg-zinc-200" />
        <div className="space-y-2">
          <div className="h-8 w-56 animate-pulse rounded-sm bg-zinc-200" />
          <div className="h-4 w-80 animate-pulse rounded-sm bg-zinc-100" />
        </div>
      </div>
      <div
        aria-hidden="true"
        className="h-56 animate-pulse rounded-md border border-zinc-200 bg-white"
      />
      <div
        aria-hidden="true"
        className="h-72 animate-pulse rounded-md border border-zinc-200 bg-white"
      />
    </div>
  );
}
