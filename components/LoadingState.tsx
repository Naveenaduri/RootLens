export function LoadingState({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 py-2 text-[13px] text-[var(--rl-muted)]" role="status" aria-live="polite">
      <span className="h-3.5 w-3.5 animate-spin rounded-full border border-[var(--rl-border-strong)] border-t-[var(--rl-accent)]" />
      <span>{label}</span>
    </div>
  );
}

export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-2" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="rl-panel animate-pulse p-3">
          <div className="mb-2 h-3 w-24 bg-white/10" />
          <div className="h-3 w-full bg-white/5" />
        </div>
      ))}
    </div>
  );
}
