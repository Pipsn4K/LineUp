export interface AppConfig {
  port: number;
  host: string;
  nodeEnv: string;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  corsOrigin: string[];
  cookieSecure: boolean;
  cookieSameSite: "lax" | "strict" | "none";
  rollingWeeks: number;
}

export function loadConfig(): AppConfig {
  const corsRaw = process.env.CORS_ORIGIN ?? "http://localhost:5173";
  const corsOrigin = corsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const sameSiteRaw = (process.env.COOKIE_SAME_SITE ?? "lax").toLowerCase();
  const cookieSameSite =
    sameSiteRaw === "none" || sameSiteRaw === "strict" ? sameSiteRaw : "lax";

  return {
    port: Number(process.env.PORT ?? 3000),
    host: process.env.HOST ?? "0.0.0.0",
    nodeEnv: process.env.NODE_ENV ?? "development",
    jwtAccessSecret:
      process.env.JWT_ACCESS_SECRET ?? "dev-only-access-secret-change-in-production-32chars",
    jwtRefreshSecret:
      process.env.JWT_REFRESH_SECRET ?? "dev-only-refresh-secret-change-in-production-32chars",
    corsOrigin,
    cookieSecure: process.env.COOKIE_SECURE === "true",
    cookieSameSite,
    rollingWeeks: Number(process.env.ROLLING_WEEKS ?? 10),
  };
}
