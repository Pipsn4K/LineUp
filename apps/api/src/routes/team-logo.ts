import { Prisma } from "@prisma/client";
import { MAX_TEAM_LOGO_BYTES, TEAM_LOGO_CONTENT_TYPES } from "@teamplaner/shared";
import type { FastifyInstance } from "fastify";
import sharp from "sharp";
import { makeRequireAuth } from "../auth.js";
import { prisma } from "../db.js";
import type { AppConfig } from "../env.js";
import { requireTeamRole } from "../http.js";

type LogoRoute = { Params: { teamId: string } };
const logoPath = "/teams/:teamId/logo";
const maxLogoPixels = 16_000_000;
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const jpegSignature = Buffer.from([0xff, 0xd8, 0xff]);

function detectLogoContentType(image: Buffer) {
  if (image.subarray(0, pngSignature.length).equals(pngSignature)) return "image/png";
  if (image.subarray(0, jpegSignature.length).equals(jpegSignature)) return "image/jpeg";
  if (image.toString("latin1", 0, 4) === "RIFF" && image.toString("latin1", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

export async function registerTeamLogoRoutes(app: FastifyInstance, config: AppConfig) {
  const requireAuth = makeRequireAuth(config);

  app.addContentTypeParser([...TEAM_LOGO_CONTENT_TYPES], { parseAs: "buffer" }, (_request, body, done) => {
    done(null, body);
  });

  app.get<LogoRoute>(logoPath, { onRequest: requireAuth }, async (request, reply) => {
    const { teamId } = request.params;
    if (!(await requireTeamRole(request, reply, teamId))) return;

    const logo = await prisma.teamLogo.findUnique({ where: { teamId } });
    if (!logo) return reply.code(404).send({ error: "Team logo not found" });

    return reply
      .header("Cache-Control", "private, no-store")
      .type(logo.contentType)
      .send(Buffer.from(logo.image));
  });

  app.put<LogoRoute>(
    logoPath,
    { onRequest: requireAuth, bodyLimit: MAX_TEAM_LOGO_BYTES },
    async (request, reply) => {
      const { teamId } = request.params;
      const membership = await requireTeamRole(request, reply, teamId, "ADMIN");
      if (!membership) return;

      const image = request.body;
      if (!Buffer.isBuffer(image)) {
        return reply.code(415).send({ error: "Choose a PNG, JPG, or WebP image." });
      }

      const contentType = detectLogoContentType(image);
      if (!contentType || contentType !== request.headers["content-type"]?.split(";")[0].trim()) {
        return reply.code(400).send({ error: "The image does not match its file type." });
      }

      try {
        // The byte limit alone does not bound the memory needed to decode an image.
        await sharp(image, { limitInputPixels: maxLogoPixels }).stats();
      } catch {
        return reply.code(400).send({ error: "The image could not be decoded or its dimensions are too large." });
      }

      const logo = { contentType, image: new Uint8Array(image) };
      try {
        await prisma.team.update({
          where: {
            id: teamId,
            memberships: { some: { userId: membership.userId, role: "ADMIN" } },
          },
          data: { logo: { upsert: { create: logo, update: logo } } },
          select: { id: true },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
          return reply.code(403).send({ error: "Admin role required" });
        }
        throw error;
      }

      return reply.code(204).send();
    }
  );

  app.delete<LogoRoute>(logoPath, { onRequest: requireAuth }, async (request, reply) => {
    const { teamId } = request.params;
    const membership = await requireTeamRole(request, reply, teamId, "ADMIN");
    if (!membership) return;

    await prisma.teamLogo.deleteMany({
      where: { teamId, team: { memberships: { some: { userId: membership.userId, role: "ADMIN" } } } },
    });
    return reply.code(204).send();
  });
}
