import { assertEquals } from "jsr:@std/assert@1";
import { authorizeLoopModerator, type ModeratorDirectory } from "./moderator-auth.ts";

function directory(overrides: Partial<ModeratorDirectory> = {}): ModeratorDirectory {
  return {
    getUser: async () => ({ userId: "user-123" }),
    getActiveRole: async () => ({ role: "moderator" }),
    ...overrides,
  };
}

Deno.test("rejects a missing or malformed bearer token without querying auth", async () => {
  let calls = 0;
  const result = await authorizeLoopModerator("Basic abc", directory({
    getUser: async () => {
      calls += 1;
      return { userId: "user-123" };
    },
  }));
  assertEquals(result, { status: "unauthorized" });
  assertEquals(calls, 0);
});

Deno.test("rejects a token that Supabase Auth cannot verify", async () => {
  const result = await authorizeLoopModerator(
    "Bearer invalid.jwt.token",
    directory({ getUser: async () => ({ userId: null }) }),
  );
  assertEquals(result, { status: "unauthorized" });
});

Deno.test("denies authenticated users who are not in the moderator registry", async () => {
  const result = await authorizeLoopModerator(
    "Bearer valid.jwt.token",
    directory({ getActiveRole: async () => ({ role: null }) }),
  );
  assertEquals(result, { status: "forbidden" });
});

Deno.test("authorizes an active platform moderator", async () => {
  const result = await authorizeLoopModerator("Bearer valid.jwt.token", directory());
  assertEquals(result, {
    status: "authorized",
    userId: "user-123",
    role: "moderator",
  });
});

Deno.test("authorizes an active platform admin", async () => {
  const result = await authorizeLoopModerator(
    "Bearer valid.jwt.token",
    directory({ getActiveRole: async () => ({ role: "admin" }) }),
  );
  assertEquals(result.status, "authorized");
});

Deno.test("fails closed when the moderator registry cannot be queried", async () => {
  const result = await authorizeLoopModerator(
    "Bearer valid.jwt.token",
    directory({ getActiveRole: async () => ({ role: null, error: new Error("database unavailable") }) }),
  );
  assertEquals(result, { status: "unavailable" });
});

Deno.test("rejects tokens beyond the configured size limit", async () => {
  const result = await authorizeLoopModerator(
    \`Bearer \${"a".repeat(8_193)}\`,
    directory(),
  );
  assertEquals(result, { status: "unauthorized" });
});
