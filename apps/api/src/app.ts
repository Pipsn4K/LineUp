import Fastify from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { loadConfig, type AppConfig } from "./env.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerTeamRoutes } from "./routes/teams.js";
import { registerTeamLogoRoutes } from "./routes/team-logo.js";
import { registerInviteRoutes } from "./routes/invites.js";
import { registerEventRoutes } from "./routes/events.js";
import { registerAttendanceRoutes } from "./routes/attendance.js";

export async function buildApp(overrides?: Partial<AppConfig>) {
  const config: AppConfig = { ...loadConfig(), ...overrides };

  const app = Fastify({
    logger: config.nodeEnv === "development",
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
  });

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (config.corsOrigin.includes("*") || config.corsOrigin.includes(origin)) {
        return cb(null, true);
      }
      return cb(new Error("Origin not allowed by CORS"), false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });

  await app.register(cookie);

  await app.register(rateLimit, {
    max: 300,
    timeWindow: "1 minute",
  });

  app.get("/health", async () => ({ ok: true, service: "teamplaner-api" }));

  await registerAuthRoutes(app, config);
  await registerTeamRoutes(app, config);
  await app.register((routes) => registerTeamLogoRoutes(routes, config));
  await registerInviteRoutes(app, config);
  await registerEventRoutes(app, config);
  await registerAttendanceRoutes(app, config);

  app.setErrorHandler((err, _request, reply) => {
    const statusCode =
      typeof (err as { statusCode?: unknown }).statusCode === "number"
        ? (err as { statusCode: number }).statusCode
        : 500;
    const message = err instanceof Error ? err.message : "Request error";
    if (statusCode >= 500 && config.nodeEnv !== "test") {
      app.log.error(err);
    }
    reply.code(statusCode).send({
      error: statusCode >= 500 ? "Internal server error" : message,
    });
  });

  return { app, config };
}
