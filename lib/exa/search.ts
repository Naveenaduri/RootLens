import type { Evidence, EvidenceSourceType, Hypothesis, ResearchQuery } from "@/types/investigation";
import { getExaClient, isExaConfigured } from "@/lib/exa/client";
import type { ExaSearchHit } from "@/lib/exa/types";
import { AppError, logSafeError } from "@/lib/errors";
import { hostnameFromUrl, truncate } from "@/lib/format";
import { stableId } from "@/lib/ids";
import { getMockEvidence } from "@/lib/investigation/mockData";
import { isValidHttpUrl, normalizeConfidence } from "@/lib/validation";

export interface ResearchProvider {
  searchTechnicalEvidence(input: {
    queries: ResearchQuery[];
    incident: string;
    hypotheses: Hypothesis[];
  }): Promise<{ evidence: Evidence[]; mode: "exa" | "mock" }>;
}

function classifySource(url: string): EvidenceSourceType {
  const host = hostnameFromUrl(url).toLowerCase();
  if (host.includes("github")) {
    return "github";
  }
  if (host.includes("stackoverflow") || host.includes("stackexchange")) {
    return "stackoverflow";
  }
  if (
    host.startsWith("docs.") ||
    host.includes("developer.") ||
    host.includes("readthedocs") ||
    host.includes("rfc-editor") ||
    host.includes("datatracker.ietf.org") ||
    host.includes("learn.microsoft.com") ||
    host.includes("postgresql.org") ||
    host.includes("node-postgres") ||
    host.includes("developer.mozilla.org")
  ) {
    return "documentation";
  }
  if (
    host.includes("dev.to") ||
    host.includes("hashnode") ||
    host.includes("medium.com") ||
    host.includes("blog") ||
    host.includes("engineering")
  ) {
    return "engineering_blog";
  }
  if (host.endsWith(".io") || host.endsWith(".dev") || host.includes("docs")) {
    return "article";
  }
  return "other";
}

function excerptFromHit(hit: ExaSearchHit): string {
  if (Array.isArray(hit.highlights) && hit.highlights.length > 0) {
    return truncate(hit.highlights.filter(Boolean).join(" "), 420);
  }
  return "";
}

function normalizeHit(hit: ExaSearchHit, query: ResearchQuery): Evidence | null {
  const url = typeof hit.url === "string" ? hit.url.trim() : "";
  if (!isValidHttpUrl(url)) {
    return null;
  }
  const title = (hit.title || hostnameFromUrl(url)).trim();
  const excerpt = excerptFromHit(hit);
  if (!title || !excerpt) {
    return null;
  }
  return {
    id: stableId("ev", url),
    title: title.slice(0, 240),
    url,
    source: hostnameFromUrl(url),
    excerpt,
    relevance: normalizeConfidence((hit.score ?? 0.7) > 1 ? hit.score : (hit.score ?? 0.72) * 100),
    sourceType: classifySource(url),
    query: query.query,
    hypothesisId: query.hypothesisId || undefined,
    hypothesisIds: query.hypothesisId ? [query.hypothesisId] : [],
  };
}

async function searchQuery(query: ResearchQuery): Promise<Evidence[]> {
  const exa = getExaClient();
  // Canonical coding-agent search: type auto + highlights only.
  // https://docs.exa.ai/reference/search-api-guide-for-coding-agents
  const result = await exa.search(query.query, {
    type: "auto",
    numResults: 5,
    contents: {
      highlights: true,
    },
  });

  const hits = (result.results ?? []) as ExaSearchHit[];
  return hits
    .map((hit) => normalizeHit(hit, query))
    .filter((item): item is Evidence => Boolean(item));
}

function dedupeEvidence(items: Evidence[]): Evidence[] {
  const seen = new Set<string>();
  const unique: Evidence[] = [];
  for (const item of items) {
    if (seen.has(item.url)) {
      continue;
    }
    seen.add(item.url);
    unique.push(item);
  }
  return unique.sort((a, b) => b.relevance - a.relevance);
}

export class ExaResearchProvider implements ResearchProvider {
  async searchTechnicalEvidence(input: {
    queries: ResearchQuery[];
    incident: string;
    hypotheses: Hypothesis[];
  }): Promise<{ evidence: Evidence[]; mode: "exa" }> {
    const queries = input.queries
      .map((item) => ({
        query: item.query.trim(),
        hypothesisId: item.hypothesisId,
      }))
      .filter((item) => item.query)
      .slice(0, 6);
    if (queries.length === 0) {
      throw new AppError("Research queries are required.", "EMPTY_QUERIES", 400);
    }

    try {
      const outcomes = await Promise.allSettled(queries.map((query) => searchQuery(query)));
      const groups: Evidence[][] = [];
      let failed = 0;
      for (const outcome of outcomes) {
        if (outcome.status === "fulfilled") {
          groups.push(outcome.value);
          continue;
        }
        failed += 1;
        logSafeError("exa.query", outcome.reason);
      }
      if (failed === queries.length) {
        throw new AppError(
          "Technical research failed. Retry to search again.",
          "EXA_FAILED",
          502,
        );
      }
      const evidence = dedupeEvidence(groups.flat()).slice(0, 12);
      return { evidence, mode: "exa" };
    } catch (error) {
      logSafeError("exa", error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(
        "Technical research failed. Retry to search again.",
        "EXA_FAILED",
        502,
      );
    }
  }
}

export class MockResearchProvider implements ResearchProvider {
  async searchTechnicalEvidence(input: {
    queries: ResearchQuery[];
    incident: string;
    hypotheses: Hypothesis[];
  }): Promise<{ evidence: Evidence[]; mode: "mock" }> {
    return {
      mode: "mock",
      evidence: getMockEvidence(input),
    };
  }
}

export function getResearchProvider(): ResearchProvider {
  if (isExaConfigured()) {
    return new ExaResearchProvider();
  }
  return new MockResearchProvider();
}

export async function searchTechnicalEvidence(input: {
  queries: ResearchQuery[];
  incident: string;
  hypotheses: Hypothesis[];
}): Promise<{ evidence: Evidence[]; mode: "exa" | "mock" }> {
  return getResearchProvider().searchTechnicalEvidence(input);
}
