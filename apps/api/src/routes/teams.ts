import type { FastifyInstance } from "fastify";
import { createTeamSchema, updateMemberSchema, updateTeamSchema } from "@teamplaner/shared";
import { prisma } from "../db.js";
import type { AppConfig } from "../env.js";
import { makeRequireAuth } from "../auth.js";
import { parseBody, requireTeamRole } from "../http.js";

export async function registerTeamRoutes(app: FastifyInstance, config: AppConfig) {
  const requireAuth = makeRequireAuth(config);

  app.post("/teams", { preHandler: requireAuth }, async (request, reply) => {
    const input = parseBody(createTeamSchema, request.body, reply);
    if (!input) return;

    const userId = request.authUser!.id;
    const result = await prisma.$transaction(async (tx) => {
      const team = await tx.team.create({
        data: {
          name: input.name,
          sport: input.sport,
          createdById: userId,
        },
      });
      const membership = await tx.membership.create({
        data: {
          userId,
          teamId: team.id,
          role: "ADMIN",
        },
      });
      return { team, membership };
    });

    return reply.code(201).send({
      team: {
        ...result.team,
        hasLogo: false,
        role: result.membership.role,
        memberCount: 1,
      },
    });
  });

  app.get("/teams", { preHandler: requireAuth }, async (request) => {
    const memberships = await prisma.membership.findMany({
      where: { userId: request.authUser!.id },
      include: {
        team: {
          include: {
            _count: { select: { memberships: true } },
            logo: { select: { teamId: true } },
            events: {
              where: {
                cancelled: false,
                endsAt: { gte: new Date() },
              },
              orderBy: { startsAt: "asc" },
              take: 1,
              select: {
                id: true,
                title: true,
                type: true,
                startsAt: true,
              },
            },
          },
        },
      },
      orderBy: { joinedAt: "asc" },
    });

    const teams = memberships.map((m) => ({
      id: m.team.id,
      name: m.team.name,
      sport: m.team.sport,
      hasLogo: m.team.logo !== null,
      createdById: m.team.createdById,
      createdAt: m.team.createdAt,
      role: m.role,
      joinedAt: m.joinedAt,
      memberCount: m.team._count.memberships,
      nextEvent: m.team.events[0] ?? null,
    }));

    return { teams };
  });

  app.get<{ Params: { teamId: string } }>(
    "/teams/:teamId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { teamId } = request.params;
      const membership = await requireTeamRole(request, reply, teamId);
      if (!membership) return;

      const team = await prisma.team.findUnique({
        where: { id: teamId },
        include: {
          _count: { select: { memberships: true } },
          logo: { select: { teamId: true } },
        },
      });
      if (!team) {
        return reply.code(404).send({ error: "Team not found" });
      }

      return {
        team: {
          id: team.id,
          name: team.name,
          sport: team.sport,
          hasLogo: team.logo !== null,
          createdById: team.createdById,
          createdAt: team.createdAt,
          role: membership.role,
          memberCount: team._count.memberships,
        },
      };
    }
  );

  app.patch<{ Params: { teamId: string } }>(
    "/teams/:teamId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { teamId } = request.params;
      const membership = await requireTeamRole(request, reply, teamId, "ADMIN");
      if (!membership) return;

      const input = parseBody(updateTeamSchema, request.body, reply);
      if (!input) return;

      const team = await prisma.team.update({
        where: { id: teamId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.sport !== undefined ? { sport: input.sport } : {}),
        },
      });

      return { team };
    }
  );

  app.delete<{ Params: { teamId: string } }>(
    "/teams/:teamId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { teamId } = request.params;
      const membership = await requireTeamRole(request, reply, teamId, "ADMIN");
      if (!membership) return;

      await prisma.team.delete({ where: { id: teamId } });
      return { ok: true };
    }
  );

  app.get<{ Params: { teamId: string } }>(
    "/teams/:teamId/members",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { teamId } = request.params;
      const membership = await requireTeamRole(request, reply, teamId);
      if (!membership) return;

      const members = await prisma.membership.findMany({
        where: { teamId },
        include: {
          user: {
            select: {
              id: true,
              displayName: true,
            },
          },
        },
        orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
      });

      return {
        members: members.map((m) => ({
          id: m.id,
          userId: m.user.id,
          displayName: m.user.displayName,
          role: m.role,
          isTrainer: m.isTrainer,
          joinedAt: m.joinedAt,
        })),
      };
    }
  );

  app.patch<{ Params: { teamId: string; userId: string } }>(
    "/teams/:teamId/members/:userId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { teamId, userId } = request.params;
      const requesterMembership = await requireTeamRole(request, reply, teamId, "ADMIN");
      if (!requesterMembership) return;

      const input = parseBody(updateMemberSchema, request.body, reply);
      if (!input) return;

      const targetMembership = await prisma.membership.findUnique({
        where: { userId_teamId: { userId, teamId } },
      });
      if (!targetMembership) {
        return reply.code(404).send({ error: "Member not found in this team" });
      }

      if (targetMembership.role === "ADMIN" && input.role === "MEMBER") {
        const adminCount = await prisma.membership.count({
          where: { teamId, role: "ADMIN" },
        });
        if (adminCount <= 1) {
          return reply
            .code(400)
            .send({ error: "Cannot demote the last admin. Promote another member first." });
        }
      }

      const updated = await prisma.membership.update({
        where: { id: targetMembership.id },
        data: input,
        include: {
          user: { select: { id: true, displayName: true } },
        },
      });

      return {
        member: {
          id: updated.id,
          userId: updated.user.id,
          displayName: updated.user.displayName,
          role: updated.role,
          isTrainer: updated.isTrainer,
          joinedAt: updated.joinedAt,
        },
      };
    }
  );

  app.delete<{ Params: { teamId: string; userId: string } }>(
    "/teams/:teamId/members/:userId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { teamId, userId } = request.params;
      const requesterMembership = await requireTeamRole(request, reply, teamId);
      if (!requesterMembership) return;

      const isSelf = request.authUser!.id === userId;
      if (!isSelf && requesterMembership.role !== "ADMIN") {
        return reply.code(403).send({ error: "Only admins can remove other members" });
      }

      const targetMembership = await prisma.membership.findUnique({
        where: { userId_teamId: { userId, teamId } },
      });
      if (!targetMembership) {
        return reply.code(404).send({ error: "Member not found in this team" });
      }

      if (targetMembership.role === "ADMIN") {
        const adminCount = await prisma.membership.count({
          where: { teamId, role: "ADMIN" },
        });
        if (adminCount <= 1) {
          return reply.code(400).send({
            error: "Cannot remove the last admin. Promote another member or delete the team.",
          });
        }
      }

      await prisma.membership.delete({
        where: { id: targetMembership.id },
      });

      return { ok: true };
    }
  );
}
