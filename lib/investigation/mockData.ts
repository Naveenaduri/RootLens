import type { Evidence, Hypothesis, ResearchQuery } from "@/types/investigation";
import { hostnameFromUrl, truncate } from "@/lib/format";
import { stableId } from "@/lib/ids";

type MockSource = {
  title: string;
  url: string;
  excerpt: string;
  keywords: string[];
};

const MOCK_SOURCES: MockSource[] = [
  {
    title: "node-postgres connection pooling",
    url: "https://node-postgres.com/features/pooling",
    excerpt:
      "If the pool is exhausted, new requests wait for a client to be released. Connection acquisition timeouts and multi-second API latency are common when max pool size is too low for concurrent load.",
    keywords: ["pool", "connection", "postgres", "acquisition", "timeout", "latency", "node-postgres"],
  },
  {
    title: "PostgreSQL connection settings",
    url: "https://www.postgresql.org/docs/current/runtime-config-connection.html",
    excerpt:
      "When application pool size is reduced below concurrent demand, backends cannot be obtained quickly. Requests queue on connection acquisition instead of failing with application 5xx errors.",
    keywords: ["pool", "connection", "postgres", "database", "latency", "timeout"],
  },
  {
    title: "Using EXPLAIN and slow query logs",
    url: "https://www.postgresql.org/docs/current/using-explain.html",
    excerpt:
      "A query-plan regression after deploy can increase database time from milliseconds to seconds. This appears as slow queries, not as connection acquisition wait.",
    keywords: ["query", "index", "explain", "slow", "plan", "database", "latency"],
  },
  {
    title: "Troubleshooting authorization request errors",
    url: "https://docs.github.com/en/apps/oauth-apps/maintaining-oauth-apps/troubleshooting-authorization-request-errors",
    excerpt:
      "Redirect URI mismatch errors occur when the callback URL used by the application does not exactly match a redirect URL registered with the OAuth provider.",
    keywords: ["oauth", "401", "redirect", "callback", "auth", "login"],
  },
  {
    title: "Invalid redirect URI",
    url: "https://auth0.com/docs/troubleshoot/authentication-issues/invalid-redirect-uri",
    excerpt:
      "If the callback URL in the application does not match Allowed Callback URLs exactly, login fails. This commonly appears immediately after a deployment that changes environment URLs.",
    keywords: ["oauth", "callback", "redirect", "401", "login", "auth"],
  },
  {
    title: "OAuth 2.0 Authorization Framework",
    url: "https://www.rfc-editor.org/rfc/rfc6749",
    excerpt:
      "The authorization server MUST require the client to pre-register their redirection URI. If the redirection URI does not match, the authorization request must be rejected.",
    keywords: ["oauth", "redirect", "callback", "401", "auth"],
  },
  {
    title: "Retry pattern for transient failures",
    url: "https://learn.microsoft.com/en-us/azure/architecture/patterns/retry",
    excerpt:
      "Intermittent timeouts that appear in one region often indicate load balancer, DNS, or dependency latency rather than a uniform application bug.",
    keywords: ["timeout", "region", "europe", "intermittent", "latency", "network"],
  },
  {
    title: "Handling Stripe errors and timeouts",
    url: "https://docs.stripe.com/error-handling",
    excerpt:
      "A payment SDK upgrade can change timeout, retry, or connection behavior. Blocking calls to the gateway increase request latency even when the application does not return more 5xx responses.",
    keywords: ["payment", "sdk", "stripe", "timeout", "gateway", "latency"],
  },
  {
    title: "Session expiration and unexpected logouts",
    url: "https://owasp.org/www-community/controls/Session_Timeout",
    excerpt:
      "Users being logged out after a release can be caused by cookie domain/path changes, a new session signing secret, or reduced token TTL.",
    keywords: ["logout", "session", "cookie", "login", "release", "auth"],
  },
];

function scoreSource(source: MockSource, haystack: string): number {
  let score = 0;
  for (const keyword of source.keywords) {
    if (haystack.includes(keyword)) {
      score += 16;
    }
  }
  return Math.min(96, score);
}

export function getMockEvidence(input: {
  queries: ResearchQuery[];
  incident: string;
  hypotheses: Hypothesis[];
}): Evidence[] {
  const results: Evidence[] = [];
  const queryList =
    input.queries.length > 0
      ? input.queries
      : input.hypotheses.map((item) => ({ query: item.title, hypothesisId: item.id }));

  for (const query of queryList) {
    const hypothesis = input.hypotheses.find((item) => item.id === query.hypothesisId);
    const haystack = `${query.query} ${hypothesis?.title ?? ""} ${hypothesis?.description ?? ""} ${input.incident}`.toLowerCase();
    const ranked = MOCK_SOURCES.map((source) => ({
      source,
      relevance: scoreSource(source, haystack),
    }))
      .filter((item) => item.relevance >= 32)
      .sort((a, b) => b.relevance - a.relevance)
      .slice(0, 2);

    for (const item of ranked) {
      results.push({
        id: stableId("ev", item.source.url),
        title: item.source.title,
        url: item.source.url,
        source: hostnameFromUrl(item.source.url),
        excerpt: truncate(item.source.excerpt, 420),
        relevance: Math.min(96, item.relevance + 40),
        sourceType: item.source.url.includes("github.com")
          ? "github"
          : item.source.url.includes("owasp")
            ? "article"
            : "documentation",
        query: query.query,
        hypothesisId: query.hypothesisId || undefined,
        hypothesisIds: query.hypothesisId ? [query.hypothesisId] : [],
      });
    }
  }

  const seen = new Set<string>();
  return results.filter((item) => {
    if (seen.has(item.url)) {
      return false;
    }
    seen.add(item.url);
    return true;
  }).slice(0, 8);
}
