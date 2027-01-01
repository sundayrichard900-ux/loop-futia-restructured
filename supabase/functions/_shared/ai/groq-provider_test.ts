import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { AIProviderError } from "./contracts.ts";
import { GroqClassificationProvider } from "./groq-provider.ts";

Deno.test("normalizes a valid Groq response", async () => {
  const provider = new GroqClassificationProvider({
    apiKey: "test-key",
    model: "synthetic-test-model",
    fetcher: async () => new Response(JSON.stringify({
      choices: [{
        message: {
          content: JSON.stringify({
            labels: ["spam"],
            confidence: 0.87,
            summary: "Repeated unsolicited promotion.",
            evidence: ["Repeated promotional wording."],
          }),
        },
      }],
      usage: { prompt_tokens: 37, completion_tokens: 19, total_tokens: 56 },
    }), { status: 200 }),
  });
  const result = await provider.classify({ content: "Synthetic promotional post." });
  assertEquals(result.labels, ["spam"]);
  assertEquals(result.confidence, 0.87);
  assertEquals(provider.usage, { inputTokens: 37, outputTokens: 19 });
});

Deno.test("fails closed when provider configuration is missing", async () => {
  const provider = new GroqClassificationProvider({
    apiKey: "", model: "", fetcher: async () => new Response("unexpected", { status: 200 }),
  });
  await assertRejects(
    () => provider.classify({ content: "Synthetic test content." }),
    AIProviderError,
    "not configured",
  );
});

Deno.test("distinguishes free-quota exhaustion from a temporary rate limit", async () => {
  const quotaProvider = new GroqClassificationProvider({
    apiKey: "test-key",
    model: "synthetic-test-model",
    fetcher: async () => new Response("daily quota exceeded", { status: 429 }),
  });
  const quotaError = await assertRejects(
    () => quotaProvider.classify({ content: "Synthetic test content." }),
    AIProviderError,
  );
  assertEquals((quotaError as AIProviderError).code, "quota_exhausted");

  const rateProvider = new GroqClassificationProvider({
    apiKey: "test-key",
    model: "synthetic-test-model",
    fetcher: async () => new Response("too many requests", { status: 429 }),
  });
  const rateError = await assertRejects(
    () => rateProvider.classify({ content: "Synthetic test content." }),
    AIProviderError,
  );
  assertEquals((rateError as AIProviderError).code, "rate_limited");
});
