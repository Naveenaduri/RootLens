"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { LoadingState } from "@/components/LoadingState";
import { loadingLabel } from "@/lib/investigation/selectors";
import type { InvestigationState } from "@/types/investigation";

export function InvestigationChat({
  state,
  busy,
  onSubmit,
  onRetry,
}: {
  state: InvestigationState;
  busy: boolean;
  onSubmit: (message: string) => void;
  onRetry?: () => void;
}) {
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const waiting = Boolean(state.awaitingUser) && !busy;
  const verificationOpen = state.experiments.some(
    (item) => item.status === "proposed" || item.status === "running",
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [state.messages.length, busy, state.currentStep]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const value = draft.trim();
    if (!value) {
      return;
    }
    setDraft("");
    onSubmit(value);
  }

  return (
    <section className="flex min-h-0 flex-col" aria-labelledby="conversation-heading">
      <h2 id="conversation-heading" className="rl-kicker mb-4">
        Investigation
      </h2>
      <div className="rl-scroll min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
        {state.messages.map((message) => (
          <div key={message.id} className="rl-enter">
            <p className="rl-kicker mb-1">
              {message.role === "user" ? "You" : "RootLens"}
            </p>
            <p className="text-[14px] leading-6 text-[var(--rl-text)]">{message.content}</p>
            {message.userFacingReason ? (
              <p className="mt-2 text-[12px] leading-5 text-[var(--rl-muted)]">
                {message.kind === "question" ? "Why this question?" : "Why this matters:"}{" "}
                {message.userFacingReason}
              </p>
            ) : null}
          </div>
        ))}
        {busy ? <LoadingState label={loadingLabel(state)} /> : null}
        {state.status === "FAILED" && state.error ? (
          <div className="rl-panel p-3">
            <p className="text-[13px] text-[var(--rl-red)]">{state.error}</p>
            {onRetry ? (
              <button type="button" className="rl-btn rl-btn-ghost mt-3" onClick={onRetry}>
                Retry
              </button>
            ) : null}
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>
      <form className="mt-4 border-t border-[var(--rl-border)] pt-3" onSubmit={handleSubmit}>
        <label htmlFor="investigation-reply" className="rl-kicker mb-2 block">
          Response
        </label>
        <textarea
          id="investigation-reply"
          className="min-h-[88px] w-full resize-none bg-transparent text-[14px] leading-6 text-[var(--rl-text)] placeholder:text-[var(--rl-faint)]"
          placeholder={
            verificationOpen
              ? "Report the observed test result in the verification card…"
              : waiting
                ? "Answer the investigator…"
                : "Waiting for the next question…"
          }
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          disabled={!waiting || verificationOpen}
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className="rl-btn rl-btn-primary" type="submit" disabled={!waiting || verificationOpen || !draft.trim()}>
            Send
          </button>
        </div>
      </form>
    </section>
  );
}
