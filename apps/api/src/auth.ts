import crypto from "node:crypto";
import argon2 from "argon2";
import { SignJWT, jwtVerify } from "jose";
import type { FastifyReply, FastifyRequest } from "fastify";
import { prisma } from "./db.js";
import type { AppConfig } from "./env.js";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
}

declare module "fastify" {
  interface FastifyRequest {
    authUser?: AuthUser;
  }
}

const ACCESS_TTL_SECONDS = 15 * 60; // 15 minutes
const REFRESH_TTL_DAYS = 30;

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export async function signAccessToken(user: AuthUser, secret: string): Promise<string> {
  const key = new TextEncoder().encode(secret);
  return new SignJWT({
    email: user.email,
    displayName: user.displayName,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TTL_SECONDS}s`)
    .sign(key);
}

export async function verifyAccessToken(token: string, secret: string): Promise<AuthUser | null> {
  try {
    const key = new TextEncoder().encode(secret);
    const { payload } = await jwtVerify(token, key);
    if (!payload.sub || typeof payload.email !== "string" || typeof payload.displayName !== "string") {
      return null;
    }
    return {
      id: payload.sub,
      email: payload.email,
      displayName: payload.displayName,
    };
  } catch {
    return null;
  }
}

export async function createRefreshTokenRecord(userId: string): Promise<string> {
  const rawToken = generateOpaqueToken(32);
  const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(rawToken),
      expiresAt,
    },
  });
  return rawToken;
}

export function setRefreshCookie(reply: FastifyReply, rawToken: string, config: AppConfig): void {
  reply.setCookie("tp_refresh", rawToken, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    path: "/",
    maxAge: REFRESH_TTL_DAYS * 24 * 60 * 60,
  });
}

export function clearRefreshCookie(reply: FastifyReply, config: AppConfig): void {
  reply.clearCookie("tp_refresh", {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    path: "/",
  });
}

export function makeRequireAuth(config: AppConfig) {
  return async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      reply.code(401).send({ error: "Authentication required" });
      return;
    }
    const token = authHeader.slice(7).trim();
    const payload = await verifyAccessToken(token, config.jwtAccessSecret);
    if (!payload) {
      reply.code(401).send({ error: "Invalid or expired access token" });
      return;
    }
    // Load latest user display name / existence check
    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { id: true, email: true, displayName: true },
    });
    if (!user) {
      reply.code(401).send({ error: "User no longer exists" });
      return;
    }
    request.authUser = user;
  };
}

export async function getTeamMembership(userId: string, teamId: string) {
  return prisma.membership.findUnique({
    where: {
      userId_teamId: { userId, teamId },
    },
  });
}
