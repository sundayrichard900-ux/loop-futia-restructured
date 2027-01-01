import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { AIProviderError } from "./contracts.ts";
import { CloudflareClassificationProvider } from "./cloudflare-provider.ts";

const options = {
  accountId: "0123456789abcdef0123456789abcdef",
  apiToken: "synthetic-test-token",
  model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
};

const classification = {
  labels: ["spam"],
  confidence: 0.91,
  summary: "Repeated unsolicited promotional content.",
  evidence: ["Repeated promotional wording."],
};

Deno.test("normalizes a valid Cloudflare Workers AI response object", async () => {
  const provider = new CloudflareClassificationProvider({
    ...options,
    fetcher: async () => new Response(JSON.stringify({
      success: true,
      result: { response: classification },
    }), { status: 200 }),
  });
  const result = await provider.classify({ content: "Synthetic public post." });
  assertEquals(result.labels, ["spam"]);
  assertEquals(result.confidence, 0.91);
});

Deno.test("normalizes a JSON-string response and sends the configured model", async () => {
  let requestedUrl = "";
  let requestBody: Record<string, unknown> = {};
  const provider = new CloudflareClassificationProvider({
    ...options,
    fetcher: async (input, init) => {
      requestedUrl = String(input);
      requestBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({
        success: true,
        result: { response: JSON.stringify(classification) },
      }), { status: 200 });
    },
  });
  await provider.classify({ content: "Synthetic public post." });
  assertEquals(
    requestedUrl,
    "https://api.cloudflare.com/client/v4/accounts/" +
      options.accountId + "/ai/run/" + options.model,
  );
  assertEquals(requestBody.temperature, 0);
  assertEquals((requestBody.response_format as { type: string }).type, "json_schema");
});

Deno.test("fails closed when provider credentials or account ID are invalid", async () => {
  const provider = new CloudflareClassificationProvider({
    ...options,
    accountId: "not-an-account-id",
    fetcher: async () => new Response("unexpected", { status: 200 }),
  });
  await assertRejects(
    () => provider.classify({ content: "Synthetic public post." }),
    AIProviderError,
    "not configured correctly",
  );
});

Deno.test("distinguishes Cloudflare usage exhaustion from rate limiting", async () => {
  const quotaProvider = new CloudflareClassificationProvider({
    ...options,
    fetcher: async () => new Response("Daily neuron limit exceeded", { status: 429 }),
  });
  const quotaError = await assertRejects(
    () => quotaProvider.classify({ content: "Synthetic public post." }),
    AIProviderError,
  );
  assertEquals((quotaError as AIProviderError).code, "quota_exhausted");

  const rateProvider = new CloudflareClassificationProvider({
    ...options,
    fetcher: async () => new Response("Too many requests", { status: 429 }),
  });
  const rateError = await assertRejects(
    () => rateProvider.classify({ content: "Synthetic public post." }),
    AIProviderError,
  );
  assertEquals((rateError as AIProviderError).code, "rate_limited");
});

Deno.test("normalizes provider outages and credential rejection", async () => {
  const unavailableProvider = new CloudflareClassificationProvider({
    ...options,
    fetcher: async () => new Response("temporarily unavailable", { status: 503 }),
  });
  const unavailable = await assertRejects(
    () => unavailableProvider.classify({ content: "Synthetic public post." }),
    AIProviderError,
  );
  assertEquals((unavailable as AIProviderError).code, "unavailable");

  const credentialProvider = new CloudflareClassificationProvider({
    ...options,
    fetcher: async () => new Response("unauthorized", { status: 401 }),
  });
  const credential = await assertRejects(
    () => credentialProvider.classify({ content: "Synthetic public post." }),
    AIProviderError,
  );
  assertEquals((credential as AIProviderError).code, "configuration");
});

Deno.test("rejects malformed model output", async () => {
  const provider = new CloudflareClassificationProvider({
    ...options,
    fetcher: async () => new Response(JSON.stringify({
      success: true,
      result: { response: { labels: ["delete_account"], confidence: 0.99, summary: "Invalid.", evidence: [] } },
    }), { status: 200 }),
  });
  const error = await assertRejects(
    () => provider.classify({ content: "Synthetic public post." }),
    AIProviderError,
  );
  assertEquals((error as AIProviderError).code, "invalid_response");
});
