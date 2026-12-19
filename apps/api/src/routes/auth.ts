import type { FastifyInstance } from "fastify";
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from "@teamplaner/shared";
import { prisma } from "../db.js";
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

const publicUserSelect = {
  id: true,
  email: true,
  displayName: true,
  playerPosition: true,
  createdAt: true,
} as const;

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
    const existing = await prisma.user.findUnique({ where: { email: emailNormalized } });
    if (existing) {
      return reply.code(409).send({ error: "An account with this email already exists" });
    }

    const passwordHash = await hashPassword(input.password);
    const user = await prisma.user.create({
      data: {
        email: emailNormalized,
        passwordHash,
        displayName: input.displayName,
        playerPosition: input.playerPosition,
      },
      select: publicUserSelect,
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
    const user = await prisma.user.findUnique({ where: { email: emailNormalized } });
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

    const record = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
      include: {
        user: {
          select: publicUserSelect,
        },
      },
    });

    if (!record || record.revokedAt || record.expiresAt <= new Date()) {
      clearRefreshCookie(reply, config);
      return reply.code(401).send({ error: "Refresh token is invalid or expired" });
    }

    // Rotate refresh token
    await prisma.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: new Date() },
    });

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
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(rawToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    clearRefreshCookie(reply, config);
    return reply.send({ ok: true });
  });

  app.get("/me", { preHandler: requireAuth }, async (request) => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: request.authUser!.id },
      select: publicUserSelect,
    });
    return { user };
  });

  app.patch("/me", { preHandler: requireAuth }, async (request, reply) => {
    const input = parseBody(updateProfileSchema, request.body, reply);
    if (!input) return;

    const user = await prisma.user.update({
      where: { id: request.authUser!.id },
      data: input,
      select: publicUserSelect,
    });
    return { user };
  });

  app.post("/me/password", { preHandler: requireAuth }, async (request, reply) => {
    const input = parseBody(changePasswordSchema, request.body, reply);
    if (!input) return;

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: request.authUser!.id },
    });

    const valid = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!valid) {
      return reply.code(400).send({ error: "Current password is incorrect" });
    }

    const passwordHash = await hashPassword(input.newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    return { ok: true };
  });
}
