import { formatDuration } from "@/lib/format";
import type { InvestigationState } from "@/types/investigation";

export function buildReportText(state: InvestigationState): string {
  const root = state.rootCause;
  const duration = formatDuration(state.metrics.duration);
  const experiment = [...state.experiments].reverse().find((item) => item.completedAt) ??
    state.experiments[state.experiments.length - 1];
  const lines = [
    "ROOTLENS INCIDENT REPORT",
    state.id,
    "",
    "INCIDENT",
    state.incident,
    "",
  ];

  if (root) {
    lines.push(
      "ROOT CAUSE VERIFIED",
      `${root.title} (${root.confidence}% confidence)`,
      "",
      "WHAT HAPPENED",
      root.whatHappened,
      "",
    );
    if (root.trigger) {
      lines.push("TRIGGER", root.trigger, "");
    }
    if (root.impact) {
      lines.push("IMPACT", root.impact, "");
    }
    lines.push(
      "USER-PROVIDED FACTS",
      ...(root.userFacts && root.userFacts.length > 0
        ? root.userFacts.map((item) => `• ${item}`)
        : ["• (none recorded)"]),
      "",
      "EXTERNAL EVIDENCE",
      ...(root.externalEvidence && root.externalEvidence.length > 0
        ? root.externalEvidence.map((item) => `• ${item}`)
        : state.evidence
            .filter((item) => item.evidenceRelationship === "supporting" && !item.suppressed)
            .slice(0, 5)
            .map((item) => `• ${item.title}`)),
      "",
    );
    if (experiment) {
      lines.push(
        "VERIFICATION",
        `Test performed: ${experiment.title}`,
        `Expected: ${experiment.expectedResult}`,
        `Observed: ${experiment.actualResult || "(not recorded)"}`,
        `Result: ${experiment.status}`,
        "",
      );
    }
    if (root.inference && root.inference.length > 0) {
      lines.push("INFERENCE", ...root.inference.map((item) => `• ${item}`), "");
    }
    lines.push(
      "WHY ROOTLENS BELIEVES THIS",
      ...root.whyBelieved.map((item) => `• ${item}`),
      "",
      "RECOMMENDED FIX",
      root.recommendedFix,
      "",
      "NEXT STEPS",
      ...root.nextSteps.map((item, index) => `${index + 1}. ${item}`),
      "",
    );
  }

  lines.push(
    "HYPOTHESES TESTED",
    ...state.hypotheses.map(
      (item) => `- ${item.title}: ${item.confidence}% (${item.status})`,
    ),
    "",
    "INVESTIGATION METRICS",
    `Duration: ${duration}`,
    `Questions asked: ${state.metrics.questionsAsked}`,
    `Hypotheses tested: ${state.metrics.hypothesesTested}`,
    `Evidence reviewed: ${state.metrics.evidenceReviewed}`,
    `Verification tests: ${state.metrics.verificationTests}`,
  );

  return lines.join("\n");
}
