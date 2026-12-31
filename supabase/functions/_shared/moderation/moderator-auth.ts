export type LoopModeratorRole = "moderator" | "admin";

export interface ModeratorDirectory {
  getUser(accessToken: string): Promise<{
    userId: string | null;
    error?: unknown;
  }>;
  getActiveRole(userId: string): Promise<{
    role: string | null;
    error?: unknown;
  }>;
}

export type ModeratorAuthorization =
  | { status: "authorized"; userId: string; role: LoopModeratorRole }
  | { status: "unauthorized" | "forbidden" | "unavailable" };

const ALLOWED_ROLES = new Set<LoopModeratorRole>(["moderator", "admin"]);
const MAX_TOKEN_LENGTH = 8_192;

export async function authorizeLoopModerator(
  authorizationHeader: string | null,
  directory: ModeratorDirectory,
): Promise<ModeratorAuthorization> {
  if (!authorizationHeader || authorizationHeader.length > MAX_TOKEN_LENGTH + 7) {
    return { status: "unauthorized" };
  }

  const match = /^Bearer ([A-Za-z0-9._~-]+)$/.exec(authorizationHeader);
  const accessToken = match?.[1];
  if (!accessToken || accessToken.length > MAX_TOKEN_LENGTH) {
    return { status: "unauthorized" };
  }

  let identity: Awaited<ReturnType<ModeratorDirectory["getUser"]>>;
  try {
    identity = await directory.getUser(accessToken);
  } catch {
    return { status: "unavailable" };
  }

  if (identity.error) return { status: "unavailable" };
  if (!identity.userId) return { status: "unauthorized" };

  let membership: Awaited<ReturnType<ModeratorDirectory["getActiveRole"]>>;
  try {
    membership = await directory.getActiveRole(identity.userId);
  } catch {
    return { status: "unavailable" };
  }

  if (membership.error) return { status: "unavailable" };
  if (!membership.role || !ALLOWED_ROLES.has(membership.role as LoopModeratorRole)) {
    return { status: "forbidden" };
  }

  return {
    status: "authorized",
    userId: identity.userId,
    role: membership.role as LoopModeratorRole,
  };
}
