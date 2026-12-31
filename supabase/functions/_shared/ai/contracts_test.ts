import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import { AIProviderError, parseClassification } from "./contracts.ts";

Deno.test("accepts a valid bounded classification", () => {
  const result = parseClassification({
    labels: ["spam"],
    confidence: 0.92,
    summary: "Repeated promotional text with an external link.",
    evidence: ["Repeated promotional wording."],
  });
  assertEquals(result.labels, ["spam"]);
  assertEquals(result.confidence, 0.92);
});

Deno.test("rejects labels outside the allowlist", () => {
  assertThrows(() => parseClassification({
    labels: ["ban_user"], confidence: 0.9, summary: "Unsupported action.", evidence: [],
  }), AIProviderError);
});

Deno.test("rejects out-of-range confidence", () => {
  assertThrows(() => parseClassification({
    labels: ["spam"], confidence: 1.2, summary: "Invalid confidence.", evidence: [],
  }), AIProviderError);
});

Deno.test("rejects oversized evidence", () => {
  assertThrows(() => parseClassification({
    labels: ["spam"], confidence: 0.8, summary: "Too much evidence.",
    evidence: ["x".repeat(141)],
  }), AIProviderError);
});
