import { assertEquals } from "jsr:@std/assert@1";
import { parseReviewQueueRequest } from "./review-queue-input.ts";

Deno.test("accepts a bounded review queue page request", () => {
  assertEquals(parseReviewQueueRequest({ action: "list", limit: 25 }), {
    action: "list", limit: 25,
  });
});

Deno.test("rejects partial pagination cursors", () => {
  assertEquals(parseReviewQueueRequest({
    action: "list",
    beforeCreatedAt: "2026-12-31T00:00:00.000Z",
  }), null);
});

Deno.test("rejects invalid report identifiers", () => {
  assertEquals(parseReviewQueueRequest({
    action: "decide",
    reportId: "not-a-uuid",
    decision: "resolved",
    rationale: "Reviewed and handled.",
  }), null);
});

Deno.test("rejects unsupported decisions and short rationale", () => {
  assertEquals(parseReviewQueueRequest({
    action: "decide",
    reportId: "03f6f86a-47c6-4ac0-a3d2-a55e624e2bec",
    decision: "delete_post",
    rationale: "Do it.",
  }), null);
});

Deno.test("accepts a human decision with a valid rationale", () => {
  assertEquals(parseReviewQueueRequest({
    action: "decide",
    reportId: "03f6f86a-47c6-4ac0-a3d2-a55e624e2bec",
    decision: "dismissed",
    rationale: "Reviewed; report does not show a policy violation.",
  }), {
    action: "decide",
    reportId: "03f6f86a-47c6-4ac0-a3d2-a55e624e2bec",
    decision: "dismissed",
    rationale: "Reviewed; report does not show a policy violation.",
  });
});
