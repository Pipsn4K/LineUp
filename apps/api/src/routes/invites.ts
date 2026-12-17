import type { FastifyInstance } from "fastify";
import { createInviteSchema } from "@teamplaner/shared";
import { prisma } from "../db.js";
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
      const invite = await prisma.inviteLink.create({
        data: {
          teamId,
          token,
          createdById: request.authUser!.id,
          expiresAt,
          maxUses: input.maxUses ?? null,
        },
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

      const invites = await prisma.inviteLink.findMany({
        where: { teamId },
        orderBy: { createdAt: "desc" },
        include: {
          createdBy: { select: { id: true, displayName: true } },
        },
      });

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

      const invite = await prisma.inviteLink.findFirst({
        where: { id: inviteId, teamId },
      });
      if (!invite) {
        return reply.code(404).send({ error: "Invite link not found" });
      }

      const updated = await prisma.inviteLink.update({
        where: { id: invite.id },
        data: { revokedAt: invite.revokedAt ?? new Date() },
      });

      return { invite: updated };
    }
  );

  // Public preview without authentication
  app.get<{ Params: { token: string } }>("/invites/:token", async (request, reply) => {
    const invite = await prisma.inviteLink.findUnique({
      where: { token: request.params.token },
      include: {
        team: {
          select: {
            id: true,
            name: true,
            sport: true,
            _count: { select: { memberships: true } },
          },
        },
      },
    });

    if (!invite) {
      return reply.code(404).send({ error: "Invite link not found" });
    }

    const status = evaluateInviteStatus(invite);
    return {
      invite: {
        token: invite.token,
        teamId: invite.team.id,
        teamName: invite.team.name,
        sport: invite.team.sport,
        memberCount: invite.team._count.memberships,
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

      const invite = await prisma.inviteLink.findUnique({
        where: { token },
        include: {
          team: { select: { id: true, name: true, sport: true } },
        },
      });

      if (!invite) {
        return reply.code(404).send({ error: "Invite link not found" });
      }

      const existingMembership = await prisma.membership.findUnique({
        where: { userId_teamId: { userId, teamId: invite.teamId } },
      });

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

      const membership = await prisma.$transaction(async (tx) => {
        const freshInvite = await tx.inviteLink.findUniqueOrThrow({ where: { id: invite.id } });
        const freshStatus = evaluateInviteStatus(freshInvite);
        if (!freshStatus.valid) {
          throw new Error(freshStatus.reason ?? "Invite link is no longer valid");
        }

        const created = await tx.membership.create({
          data: {
            userId,
            teamId: invite.teamId,
            role: "MEMBER",
          },
        });

        await tx.inviteLink.update({
          where: { id: invite.id },
          data: { usesCount: { increment: 1 } },
        });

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
