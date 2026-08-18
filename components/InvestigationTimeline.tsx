import type { TimelineEvent } from "@/types/investigation";

export function InvestigationTimeline({ events }: { events: TimelineEvent[] }) {
  return (
    <section aria-labelledby="timeline-heading" className="flex min-h-0 flex-col">
      <h2 id="timeline-heading" className="rl-kicker mb-4">
        Investigation timeline
      </h2>
      <ol className="rl-scroll min-h-0 space-y-0 overflow-y-auto pr-1">
        {events.map((event, index) => (
          <li key={event.id} className="relative flex gap-3 pb-4">
            {index < events.length - 1 ? (
              <span className="absolute top-3 left-[3px] h-[calc(100%-6px)] w-px bg-[var(--rl-border)]" />
            ) : null}
            <span
              className={`rl-dot relative z-[1] mt-1 ${
                event.status === "complete"
                  ? "rl-dot-complete"
                  : event.status === "active"
                    ? "rl-dot-active"
                    : ""
              }`}
            />
            <div>
              <p
                className={`text-[13px] leading-5 ${
                  event.status === "pending" ? "text-[var(--rl-faint)]" : "text-[var(--rl-text)]"
                }`}
              >
                {event.label}
              </p>
              {event.detail ? (
                <p className="mt-1 text-[11px] tracking-[0.08em] uppercase text-[var(--rl-muted)]">
                  {event.detail}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
