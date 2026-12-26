import type { FastifyInstance } from "fastify";
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from "@teamplaner/shared";
import { db } from "../db.js";
import type { AppConfig } from "../env.js";
import {
  clearRefreshCookie,
  createRefreshTokenRecord,
  hashPassword,
  hashToken,
  makeRequireAuth,
  setRefreshCookie,
  signAccessToken,
  verifyPassword,
} from "../auth.js";
import { parseBody } from "../http.js";

const publicUserFields = ["id", "email", "displayName", "playerPosition", "createdAt"] as const;

export async function registerAuthRoutes(app: FastifyInstance, config: AppConfig) {
  const requireAuth = makeRequireAuth(config);

  const authRateLimit = {
    config: {
      rateLimit: {
        max: 20,
        timeWindow: "1 minute",
      },
    },
  };

  app.post("/auth/register", authRateLimit, async (request, reply) => {
    const input = parseBody(registerSchema, request.body, reply);
    if (!input) return;

    const emailNormalized = input.email.toLowerCase();
    const existing = await db.orm.User.where({ email: emailNormalized }).first();
    if (existing) {
      return reply.code(409).send({ error: "An account with this email already exists" });
    }

    const passwordHash = await hashPassword(input.password);
    const user = await db.orm.User.select(...publicUserFields).create({
      email: emailNormalized,
      passwordHash,
      displayName: input.displayName,
      playerPosition: input.playerPosition,
    });

    const accessToken = await signAccessToken(user, config.jwtAccessSecret);
    const refreshToken = await createRefreshTokenRecord(user.id);
    setRefreshCookie(reply, refreshToken, config);

    return reply.code(201).send({ user, accessToken, refreshToken });
  });

  app.post("/auth/login", authRateLimit, async (request, reply) => {
    const input = parseBody(loginSchema, request.body, reply);
    if (!input) return;

    const emailNormalized = input.email.toLowerCase();
    const user = await db.orm.User.where({ email: emailNormalized }).first();
    if (!user) {
      return reply.code(401).send({ error: "Invalid email or password" });
    }

    const valid = await verifyPassword(user.passwordHash, input.password);
    if (!valid) {
      return reply.code(401).send({ error: "Invalid email or password" });
    }

    const publicUser = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      playerPosition: user.playerPosition,
      createdAt: user.createdAt,
    };

    const accessToken = await signAccessToken(publicUser, config.jwtAccessSecret);
    const refreshToken = await createRefreshTokenRecord(user.id);
    setRefreshCookie(reply, refreshToken, config);

    return reply.send({ user: publicUser, accessToken, refreshToken });
  });

  app.post("/auth/refresh", async (request, reply) => {
    const bodyToken =
      typeof (request.body as { refreshToken?: unknown } | undefined)?.refreshToken === "string"
        ? (request.body as { refreshToken: string }).refreshToken
        : undefined;
    const rawToken = request.cookies?.tp_refresh || bodyToken;

    if (!rawToken) {
      return reply.code(401).send({ error: "Refresh token missing" });
    }

    const record = await db.orm.RefreshToken.where({ tokenHash: hashToken(rawToken) })
      .include("user", (user) => user.select(...publicUserFields))
      .first();

    if (!record || !record.user || record.revokedAt || record.expiresAt <= new Date()) {
      clearRefreshCookie(reply, config);
      return reply.code(401).send({ error: "Refresh token is invalid or expired" });
    }

    // Rotate refresh token
    await db.orm.RefreshToken.where({ id: record.id }).updateFirst({ revokedAt: new Date() });

    const newRefreshToken = await createRefreshTokenRecord(record.user.id);
    const accessToken = await signAccessToken(record.user, config.jwtAccessSecret);
    setRefreshCookie(reply, newRefreshToken, config);

    return reply.send({
      user: record.user,
      accessToken,
      refreshToken: newRefreshToken,
    });
  });

  app.post("/auth/logout", async (request, reply) => {
    const bodyToken =
      typeof (request.body as { refreshToken?: unknown } | undefined)?.refreshToken === "string"
        ? (request.body as { refreshToken: string }).refreshToken
        : undefined;
    const rawToken = request.cookies?.tp_refresh || bodyToken;

    if (rawToken) {
      await db.orm.RefreshToken.where({ tokenHash: hashToken(rawToken), revokedAt: null })
        .updateAll({ revokedAt: new Date() });
    }

    clearRefreshCookie(reply, config);
    return reply.send({ ok: true });
  });

  app.get("/me", { preHandler: requireAuth }, async (request) => {
    const user = await db.orm.User.where({ id: request.authUser!.id })
      .select(...publicUserFields).firstOrThrow();
    return { user };
  });

  app.patch("/me", { preHandler: requireAuth }, async (request, reply) => {
    const input = parseBody(updateProfileSchema, request.body, reply);
    if (!input) return;

    const user = await db.orm.User.where({ id: request.authUser!.id })
      .select(...publicUserFields).updateFirst(input);
    return { user };
  });

  app.post("/me/password", { preHandler: requireAuth }, async (request, reply) => {
    const input = parseBody(changePasswordSchema, request.body, reply);
    if (!input) return;

    const user = await db.orm.User.where({ id: request.authUser!.id }).firstOrThrow();

    const valid = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!valid) {
      return reply.code(400).send({ error: "Current password is incorrect" });
    }

    const passwordHash = await hashPassword(input.newPassword);
    await db.orm.User.where({ id: user.id }).updateFirst({ passwordHash });

    return { ok: true };
  });
}
