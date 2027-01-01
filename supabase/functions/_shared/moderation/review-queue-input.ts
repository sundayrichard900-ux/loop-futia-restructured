export type ReviewDecision = "resolved" | "dismissed";

export interface ReviewQueueRequest {
  action: "list" | "decide";
  limit?: number;
  beforeCreatedAt?: string;
  beforeId?: string;
  reportId?: string;
  decision?: ReviewDecision;
  rationale?: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseReviewQueueRequest(value: unknown): ReviewQueueRequest | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;

  if (input.action === "list") {
    const limit = input.limit === undefined ? 30 : input.limit;
    if (!Number.isInteger(limit) || (limit as number) < 1 || (limit as number) > 50) return null;

    const hasCreatedAt = input.beforeCreatedAt !== undefined;
    const hasId = input.beforeId !== undefined;
    if (hasCreatedAt !== hasId) return null;

    if (hasCreatedAt) {
      if (typeof input.beforeCreatedAt !== "string" ||
          !Number.isFinite(Date.parse(input.beforeCreatedAt)) ||
          typeof input.beforeId !== "string" ||
          !UUID_PATTERN.test(input.beforeId)) return null;
    }

    return {
      action: "list",
      limit: limit as number,
      ...(hasCreatedAt
        ? { beforeCreatedAt: input.beforeCreatedAt as string, beforeId: input.beforeId as string }
        : {}),
    };
  }

  if (input.action === "decide") {
    if (typeof input.reportId !== "string" || !UUID_PATTERN.test(input.reportId) ||
        (input.decision !== "resolved" && input.decision !== "dismissed") ||
        typeof input.rationale !== "string" ||
        input.rationale.trim().length < 8 ||
        input.rationale.trim().length > 500) return null;

    return {
      action: "decide",
      reportId: input.reportId,
      decision: input.decision,
      rationale: input.rationale.trim(),
    };
  }

  return null;
}
