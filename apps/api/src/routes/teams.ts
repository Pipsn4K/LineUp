import type { FastifyInstance } from "fastify";
import { createTeamSchema, updateMemberSchema, updateTeamSchema } from "@teamplaner/shared";
import { db } from "../db.js";
import type { AppConfig } from "../env.js";
import { makeRequireAuth } from "../auth.js";
import { parseBody, requireTeamRole } from "../http.js";

export async function registerTeamRoutes(app: FastifyInstance, config: AppConfig) {
  const requireAuth = makeRequireAuth(config);

  app.post("/teams", { preHandler: requireAuth }, async (request, reply) => {
    const input = parseBody(createTeamSchema, request.body, reply);
    if (!input) return;

    const userId = request.authUser!.id;
    const result = await db.transaction(async (tx) => {
      const team = await tx.orm.Team.create({
          name: input.name,
          sport: input.sport,
          createdById: userId,
      });
      const membership = await tx.orm.Membership.create({
          userId,
          teamId: team.id,
          role: "ADMIN",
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
    const memberships = await db.orm.Membership.where({ userId: request.authUser!.id })
      .include("team").orderBy((membership) => membership.joinedAt.asc()).all();
    const teams = await Promise.all(memberships.map(async (m) => {
      const [members, logo, nextEvent] = await Promise.all([
        db.orm.Membership.where({ teamId: m.teamId }).select("id").all(),
        db.orm.TeamLogo.where({ teamId: m.teamId }).select("teamId").first(),
        db.orm.Event.where({ teamId: m.teamId, cancelled: false })
          .where((event) => event.endsAt.gte(new Date()))
          .select("id", "title", "type", "startsAt")
          .orderBy((event) => event.startsAt.asc()).first(),
      ]);
      return {
        id: m.team.id, name: m.team.name, sport: m.team.sport,
        hasLogo: logo !== null, createdById: m.team.createdById, createdAt: m.team.createdAt,
        role: m.role, joinedAt: m.joinedAt, memberCount: members.length, nextEvent,
      };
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

      const team = await db.orm.Team.where({ id: teamId }).first();
      if (!team) {
        return reply.code(404).send({ error: "Team not found" });
      }

      const [members, logo] = await Promise.all([
        db.orm.Membership.where({ teamId }).select("id").all(),
        db.orm.TeamLogo.where({ teamId }).select("teamId").first(),
      ]);
      return {
        team: {
          id: team.id,
          name: team.name,
          sport: team.sport,
          hasLogo: logo !== null,
          createdById: team.createdById,
          createdAt: team.createdAt,
          role: membership.role,
          memberCount: members.length,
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

      const team = await db.orm.Team.where({ id: teamId }).updateFirst({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.sport !== undefined ? { sport: input.sport } : {}),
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

      await db.orm.Team.where({ id: teamId }).deleteFirst();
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

      const members = await db.orm.Membership.where({ teamId })
        .include("user", (user) => user.select("id", "displayName"))
        .orderBy((member) => member.role.asc()).orderBy((member) => member.joinedAt.asc()).all();

      return {
        members: members.map((m) => ({
          id: m.id,
          userId: m.user!.id,
          displayName: m.user!.displayName,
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

      const targetMembership = await db.orm.Membership.where({ userId, teamId }).first();
      if (!targetMembership) {
        return reply.code(404).send({ error: "Member not found in this team" });
      }

      if (targetMembership.role === "ADMIN" && input.role === "MEMBER") {
        const adminCount = (await db.orm.Membership.where({ teamId, role: "ADMIN" }).select("id").all()).length;
        if (adminCount <= 1) {
          return reply
            .code(400)
            .send({ error: "Cannot demote the last admin. Promote another member first." });
        }
      }

      const updated = await db.orm.Membership.where({ id: targetMembership.id }).updateFirst(input);
      if (!updated) return reply.code(404).send({ error: "Member not found in this team" });
      const user = await db.orm.User.where({ id: updated.userId }).select("id", "displayName").firstOrThrow();

      return {
        member: {
          id: updated.id,
          userId: user.id,
          displayName: user.displayName,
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

      const targetMembership = await db.orm.Membership.where({ userId, teamId }).first();
      if (!targetMembership) {
        return reply.code(404).send({ error: "Member not found in this team" });
      }

      if (targetMembership.role === "ADMIN") {
        const adminCount = (await db.orm.Membership.where({ teamId, role: "ADMIN" }).select("id").all()).length;
        if (adminCount <= 1) {
          return reply.code(400).send({
            error: "Cannot remove the last admin. Promote another member or delete the team.",
          });
        }
      }

      await db.orm.Membership.where({ id: targetMembership.id }).deleteFirst();

      return { ok: true };
    }
  );
}
