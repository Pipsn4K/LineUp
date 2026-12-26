import type { FastifyInstance } from "fastify";
import { createInviteSchema } from "@teamplaner/shared";
import { db } from "../db.js";
import type { AppConfig } from "../env.js";
import { generateOpaqueToken, makeRequireAuth } from "../auth.js";
import { parseBody, requireTeamRole } from "../http.js";

function evaluateInviteStatus(invite: {
  revokedAt: Date | null;
  expiresAt: Date | null;
  maxUses: number | null;
  usesCount: number;
}): { valid: boolean; reason?: string } {
  if (invite.revokedAt) {
    return { valid: false, reason: "This invite link has been revoked." };
  }
  if (invite.expiresAt && invite.expiresAt <= new Date()) {
    return { valid: false, reason: "This invite link has expired." };
  }
  if (invite.maxUses !== null && invite.usesCount >= invite.maxUses) {
    return { valid: false, reason: "This invite link has reached its maximum uses." };
  }
  return { valid: true };
}

export async function registerInviteRoutes(app: FastifyInstance, config: AppConfig) {
  const requireAuth = makeRequireAuth(config);

  app.post<{ Params: { teamId: string } }>(
    "/teams/:teamId/invites",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { teamId } = request.params;
      const membership = await requireTeamRole(request, reply, teamId, "ADMIN");
      if (!membership) return;

      const input = parseBody(createInviteSchema, request.body ?? {}, reply);
      if (!input) return;

      let expiresAt: Date | null = null;
      if (input.expiresAt) {
        expiresAt = new Date(input.expiresAt);
      } else if (input.expiresInDays) {
        expiresAt = new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000);
      }

      const token = generateOpaqueToken(24);
      const invite = await db.orm.InviteLink.create({
          teamId,
          token,
          createdById: request.authUser!.id,
          expiresAt,
          maxUses: input.maxUses ?? null,
      });

      return reply.code(201).send({ invite });
    }
  );

  app.get<{ Params: { teamId: string } }>(
    "/teams/:teamId/invites",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { teamId } = request.params;
      const membership = await requireTeamRole(request, reply, teamId, "ADMIN");
      if (!membership) return;

      const invites = await db.orm.InviteLink.where({ teamId })
        .include("createdBy", (user) => user.select("id", "displayName"))
        .orderBy((invite) => invite.createdAt.desc()).all();

      return {
        invites: invites.map((inv) => ({
          ...inv,
          ...evaluateInviteStatus(inv),
        })),
      };
    }
  );

  app.delete<{ Params: { teamId: string; inviteId: string } }>(
    "/teams/:teamId/invites/:inviteId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { teamId, inviteId } = request.params;
      const membership = await requireTeamRole(request, reply, teamId, "ADMIN");
      if (!membership) return;

      const invite = await db.orm.InviteLink.where({ id: inviteId, teamId }).first();
      if (!invite) {
        return reply.code(404).send({ error: "Invite link not found" });
      }

      const updated = await db.orm.InviteLink.where({ id: invite.id })
        .updateFirst({ revokedAt: invite.revokedAt ?? new Date() });

      return { invite: updated };
    }
  );

  // Public preview without authentication
  app.get<{ Params: { token: string } }>("/invites/:token", async (request, reply) => {
    const invite = await db.orm.InviteLink.where({ token: request.params.token })
      .include("team", (team) => team.select("id", "name", "sport")
        .include("memberships", (memberships) => memberships.count()))
      .first();

    if (!invite || !invite.team) {
      return reply.code(404).send({ error: "Invite link not found" });
    }

    const status = evaluateInviteStatus(invite);
    return {
      invite: {
        token: invite.token,
        teamId: invite.team.id,
        teamName: invite.team.name,
        sport: invite.team.sport,
        memberCount: invite.team.memberships,
        expiresAt: invite.expiresAt,
        valid: status.valid,
        reason: status.reason ?? null,
      },
    };
  });

  app.post<{ Params: { token: string } }>(
    "/invites/:token/accept",
    {
      preHandler: requireAuth,
      config: {
        rateLimit: {
          max: 20,
          timeWindow: "1 minute",
        },
      },
    },
    async (request, reply) => {
      const userId = request.authUser!.id;
      const token = request.params.token;

      const invite = await db.orm.InviteLink.where({ token })
        .include("team", (team) => team.select("id", "name", "sport")).first();

      if (!invite || !invite.team) {
        return reply.code(404).send({ error: "Invite link not found" });
      }

      const existingMembership = await db.orm.Membership.where({ userId, teamId: invite.teamId }).first();

      if (existingMembership) {
        return {
          team: {
            ...invite.team,
            role: existingMembership.role,
          },
          alreadyMember: true,
        };
      }

      const status = evaluateInviteStatus(invite);
      if (!status.valid) {
        return reply.code(400).send({ error: status.reason ?? "Invite link is no longer valid" });
      }

      const membership = await db.transaction(async (tx) => {
        const freshInvite = await tx.orm.InviteLink.where({ id: invite.id }).firstOrThrow();
        const freshStatus = evaluateInviteStatus(freshInvite);
        if (!freshStatus.valid) {
          throw new Error(freshStatus.reason ?? "Invite link is no longer valid");
        }

        const created = await tx.orm.Membership.create({
            userId,
            teamId: invite.teamId,
            role: "MEMBER",
        });

        await tx.orm.InviteLink.where({ id: invite.id }).updateFirst({ usesCount: freshInvite.usesCount + 1 });

        return created;
      });

      return reply.code(201).send({
        team: {
          ...invite.team,
          role: membership.role,
        },
        alreadyMember: false,
      });
    }
  );
}
