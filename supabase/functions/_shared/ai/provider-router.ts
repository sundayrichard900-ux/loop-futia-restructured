import {
  AIProviderError,
  type ClassificationInput,
  type ClassificationProvider,
  type ContentClassification,
  type ProviderUsage,
} from "./contracts.ts";

export interface RoutedClassification {
  provider: string;
  classification: ContentClassification;
  usage: ProviderUsage | null;
}

function isRetryableProviderFailure(error: unknown): error is AIProviderError {
  return error instanceof AIProviderError &&
    (error.code === "unavailable" || error.code === "timeout");
}

/**
 * Tries providers in the configured order.
 *
 * Fallback is deliberately limited to transient availability failures. Quota,
 * rate-limit, configuration and invalid-response errors fail closed so that
 * routing cannot bypass provider/account limits or conceal unsafe output.
 */
export async function classifyWithFallback(
  providers: readonly ClassificationProvider[],
  input: ClassificationInput,
): Promise<RoutedClassification> {
  if (providers.length === 0) {
    throw new AIProviderError("configuration", "No AI classification provider is configured.");
  }

  const names = new Set<string>();
  for (const provider of providers) {
    if (!provider.name || names.has(provider.name)) {
      throw new AIProviderError("configuration", "AI provider names must be present and unique.");
    }
    names.add(provider.name);
  }

  let lastTransientError: AIProviderError | null = null;
  for (const provider of providers) {
    try {
      return {
        provider: provider.name,
        classification: await provider.classify(input),
        usage: provider.usage ?? null,
      };
    } catch (error) {
      if (!isRetryableProviderFailure(error)) throw error;
      lastTransientError = error;
    }
  }

  throw lastTransientError ??
    new AIProviderError("unavailable", "No AI classification provider is available.");
}
