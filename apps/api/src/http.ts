import type { FastifyReply, FastifyRequest } from "fastify";
import type { ZodSchema } from "zod";
import { getTeamMembership } from "./auth.js";

export function parseBody<T>(
  schema: ZodSchema<T>,
  body: unknown,
  reply: FastifyReply
): T | null {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    reply.code(400).send({
      error: parsed.error.issues[0]?.message ?? "Validation error",
      issues: parsed.error.issues,
    });
    return null;
  }
  return parsed.data;
}

export async function requireTeamRole(
  request: FastifyRequest,
  reply: FastifyReply,
  teamId: string,
  requiredRole?: "ADMIN"
) {
  const user = request.authUser;
  if (!user) {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  const membership = await getTeamMembership(user.id, teamId);
  if (!membership) {
    reply.code(403).send({ error: "You are not a member of this team" });
    return null;
  }
  if (requiredRole === "ADMIN" && membership.role !== "ADMIN") {
    reply.code(403).send({ error: "Admin role required" });
    return null;
  }
  return membership;
}
