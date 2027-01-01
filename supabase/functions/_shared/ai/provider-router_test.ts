import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import {
  AIProviderError,
  type ClassificationInput,
  type ClassificationProvider,
  type ContentClassification,
} from "./contracts.ts";
import { classifyWithFallback } from "./provider-router.ts";

const input: ClassificationInput = { content: "Synthetic test post." };
const classification: ContentClassification = {
  labels: ["spam"],
  confidence: 0.9,
  summary: "Synthetic spam signal.",
  evidence: ["Repeated promotional wording."],
};

function provider(
  name: string,
  classify: (value: ClassificationInput) => Promise<ContentClassification>,
): ClassificationProvider {
  return { name, classify };
}

Deno.test("uses the first available provider", async () => {
  let fallbackCalls = 0;
  const result = await classifyWithFallback([
    provider("primary", async () => classification),
    provider("secondary", async () => {
      fallbackCalls += 1;
      return classification;
    }),
  ], input);

  assertEquals(result.provider, "primary");
  assertEquals(result.classification, classification);
  assertEquals(fallbackCalls, 0);
});

Deno.test("falls back after a transient provider outage", async () => {
  const result = await classifyWithFallback([
    provider("primary", async () => {
      throw new AIProviderError("unavailable", "Synthetic outage.");
    }),
    provider("secondary", async () => classification),
  ], input);

  assertEquals(result.provider, "secondary");
  assertEquals(result.classification, classification);
});

Deno.test("falls back after a provider timeout", async () => {
  const result = await classifyWithFallback([
    provider("primary", async () => {
      throw new AIProviderError("timeout", "Synthetic timeout.");
    }),
    provider("secondary", async () => classification),
  ], input);

  assertEquals(result.provider, "secondary");
});

Deno.test("does not use fallback to bypass rate limits or quota exhaustion", async () => {
  let fallbackCalls = 0;
  const error = await assertRejects(
    () => classifyWithFallback([
      provider("primary", async () => {
        throw new AIProviderError("rate_limited", "Synthetic rate limit.");
      }),
      provider("secondary", async () => {
        fallbackCalls += 1;
        return classification;
      }),
    ], input),
    AIProviderError,
  );

  assertEquals((error as AIProviderError).code, "rate_limited");
  assertEquals(fallbackCalls, 0);
});

Deno.test("fails closed on invalid provider output without fallback", async () => {
  let fallbackCalls = 0;
  await assertRejects(
    () => classifyWithFallback([
      provider("primary", async () => {
        throw new AIProviderError("invalid_response", "Synthetic malformed output.");
      }),
      provider("secondary", async () => {
        fallbackCalls += 1;
        return classification;
      }),
    ], input),
    AIProviderError,
  );
  assertEquals(fallbackCalls, 0);
});

Deno.test("rejects empty and duplicate provider configurations", async () => {
  await assertRejects(
    () => classifyWithFallback([], input),
    AIProviderError,
    "No AI classification provider",
  );
  await assertRejects(
    () => classifyWithFallback([
      provider("duplicate", async () => classification),
      provider("duplicate", async () => classification),
    ], input),
    AIProviderError,
    "unique",
  );
});

Deno.test("returns the final transient error when every provider is unavailable", async () => {
  const error = await assertRejects(
    () => classifyWithFallback([
      provider("primary", async () => {
        throw new AIProviderError("unavailable", "Primary outage.");
      }),
      provider("secondary", async () => {
        throw new AIProviderError("timeout", "Secondary timeout.");
      }),
    ], input),
    AIProviderError,
  );
  assertEquals((error as AIProviderError).code, "timeout");
});
