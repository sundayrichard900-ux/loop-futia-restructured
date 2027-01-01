export const CLASSIFICATION_LABELS = [
  "spam", "scam", "harassment", "hate", "violence", "sexual_content",
  "misinformation", "impersonation", "none", "uncertain",
] as const;

export type ClassificationLabel = (typeof CLASSIFICATION_LABELS)[number];

export interface ContentClassification {
  labels: ClassificationLabel[];
  confidence: number;
  summary: string;
  evidence: string[];
}

export interface ClassificationInput {
  content: string;
  reportReason?: string;
}

export interface ProviderUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface ClassificationProvider {
  readonly name: string;
  readonly usage?: ProviderUsage | null;
  classify(input: ClassificationInput): Promise<ContentClassification>;
}

export type AIProviderErrorCode =
  | "configuration" | "rate_limited" | "quota_exhausted"
  | "unavailable" | "timeout" | "invalid_response";

export class AIProviderError extends Error {
  readonly code: AIProviderErrorCode;

  constructor(code: AIProviderErrorCode, message: string) {
    super(message);
    this.name = "AIProviderError";
    this.code = code;
  }
}

const LABEL_SET = new Set<string>(CLASSIFICATION_LABELS);

export function parseClassification(value: unknown): ContentClassification {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AIProviderError("invalid_response", "Classification must be an object.");
  }

  const candidate = value as Record<string, unknown>;
  if (!Array.isArray(candidate.labels) || candidate.labels.length > CLASSIFICATION_LABELS.length) {
    throw new AIProviderError("invalid_response", "Classification labels are invalid.");
  }

  const labels: ClassificationLabel[] = [];
  for (const label of candidate.labels) {
    if (typeof label !== "string" || !LABEL_SET.has(label) || labels.includes(label as ClassificationLabel)) {
      throw new AIProviderError("invalid_response", "Classification contains an unsupported label.");
    }
    labels.push(label as ClassificationLabel);
  }

  if (typeof candidate.confidence !== "number" || !Number.isFinite(candidate.confidence) ||
      candidate.confidence < 0 || candidate.confidence > 1) {
    throw new AIProviderError("invalid_response", "Classification confidence is invalid.");
  }
  if (typeof candidate.summary !== "string" || candidate.summary.length > 280) {
    throw new AIProviderError("invalid_response", "Classification summary is invalid.");
  }
  if (!Array.isArray(candidate.evidence) || candidate.evidence.length > 3 ||
      candidate.evidence.some((item) => typeof item !== "string" || item.length > 140)) {
    throw new AIProviderError("invalid_response", "Classification evidence is invalid.");
  }

  return {
    labels,
    confidence: candidate.confidence,
    summary: candidate.summary,
    evidence: candidate.evidence as string[],
  };
}
