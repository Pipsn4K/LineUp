import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import sharp from "sharp";

const testDbPath = path.resolve(process.cwd(), "prisma/test.db");

describe("TeamPlaner API MVP E2E", () => {
  let app: FastifyInstance;
  let disconnectDb: () => Promise<void>;

  beforeAll(async () => {
    process.env.DATABASE_URL = `file:${testDbPath}`;
    process.env.NODE_ENV = "test";
    process.env.JWT_ACCESS_SECRET = "test-access-secret-at-least-32-characters";
    process.env.JWT_REFRESH_SECRET = "test-refresh-secret-at-least-32-characters";

    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    fs.writeFileSync(testDbPath, "");
    execSync("npx prisma db push --skip-generate", {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: `file:${testDbPath}` },
      stdio: "pipe",
    });
    const [{ buildApp }, { prisma }] = await Promise.all([
      import("./app.js"),
      import("./db.js"),
    ]);
    disconnectDb = () => prisma.$disconnect();
    const built = await buildApp({ nodeEnv: "test" });
    app = built.app;
  });

  afterAll(async () => {
    if (app) await app.close();
    if (disconnectDb) await disconnectDb();
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  it("lets team admins manage a logo and lets only team members read it", async () => {
    const register = async (name: string) => {
      const response = await app.inject({
        method: "POST",
        url: "/auth/register",
        payload: { email: `${name}@volleyball.test`, password: "password123", displayName: name },
      });
      expect(response.statusCode).toBe(201);
      return { authorization: `Bearer ${response.json().accessToken}` };
    };
    const admin = await register("logo-admin");
    const member = await register("logo-member");
    const outsider = await register("logo-outsider");
    const created = await app.inject({
      method: "POST",
      url: "/teams",
      headers: admin,
      payload: { name: "Team with a logo", sport: "volleyball" },
    });
    expect(created.statusCode).toBe(201);
    const teamId = created.json().team.id as string;
    const teamUrl = `/teams/${teamId}`;
    const logoUrl = `${teamUrl}/logo`;
    const invite = await app.inject({
      method: "POST",
      url: `${teamUrl}/invites`,
      headers: admin,
      payload: { maxUses: 1 },
    });
    expect(invite.statusCode).toBe(201);
    const joined = await app.inject({
      method: "POST",
      url: `/invites/${invite.json().invite.token}/accept`,
      headers: member,
    });
    expect(joined.statusCode).toBe(201);

    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mMwnlkOAAJGAUSREjh9AAAAAElFTkSuQmCC",
      "base64"
    );
    const webp = Buffer.from(
      "UklGRi4AAABXRUJQVlA4ICIAAAAwAQCdASoBAAEAAUAmJaAAA3AA/t9+P//n5n/8D/+6e4AA",
      "base64"
    );
    const readLogo = (headers: { authorization: string }) =>
      app.inject({ url: logoUrl, headers });
    const upload = (headers: { authorization: string }, contentType: string, payload: Buffer) =>
      app.inject({
        method: "PUT",
        url: logoUrl,
        headers: { ...headers, "content-type": contentType },
        payload,
      });
    const remove = (headers: { authorization: string }) =>
      app.inject({ method: "DELETE", url: logoUrl, headers });

    expect((await readLogo(member)).statusCode).toBe(404);
    expect((await upload(member, "image/png", png)).statusCode).toBe(403);
    expect((await upload(admin, "image/png", png)).statusCode).toBe(204);

    const detail = await app.inject({ url: teamUrl, headers: member });
    expect(detail.json().team).toMatchObject({ hasLogo: true });
    const list = await app.inject({ url: "/teams", headers: member });
    expect(list.json().teams).toContainEqual(expect.objectContaining({ id: teamId, hasLogo: true }));
    expect((await app.inject({ url: logoUrl })).statusCode).toBe(401);
    expect((await readLogo(outsider)).statusCode).toBe(403);
    expect((await remove(member)).statusCode).toBe(403);

    expect((await upload(admin, "image/svg+xml", Buffer.from("<svg/>"))).statusCode).toBe(415);
    expect((await upload(admin, "image/png", webp)).statusCode).toBe(400);
    expect((await upload(admin, "image/png", png.subarray(0, 40))).statusCode).toBe(400);
    expect((await upload(admin, "image/png", Buffer.alloc(1_000_001))).statusCode).toBe(413);
    const original = await readLogo(member);
    expect(original.statusCode).toBe(200);
    expect(original.headers["content-type"]).toBe("image/png");
    expect(original.rawPayload).toEqual(png);

    expect((await upload(admin, "image/webp", webp)).statusCode).toBe(204);
    const replacement = await readLogo(member);
    expect(replacement.headers["content-type"]).toBe("image/webp");
    expect(replacement.rawPayload).toEqual(webp);

    const members = await app.inject({ url: `${teamUrl}/members`, headers: admin });
    const memberId = members.json().members.find((entry: { role: string }) => entry.role === "MEMBER").userId;
    const adminId = members.json().members.find((entry: { role: string }) => entry.role === "ADMIN").userId;
    const promote = await app.inject({
      method: "PATCH",
      url: `${teamUrl}/members/${memberId}`,
      headers: admin,
      payload: { role: "ADMIN" },
    });
    expect(promote.statusCode).toBe(200);
    const stats = sharp.prototype.stats;
    let demotionStatus: number | undefined;
    const decode = vi.spyOn(sharp.prototype, "stats").mockImplementationOnce(async function (this: sharp.Sharp) {
      const result = await stats.call(this);
      const demote = await app.inject({
        method: "PATCH",
        url: `${teamUrl}/members/${adminId}`,
        headers: member,
        payload: { role: "MEMBER" },
      });
      demotionStatus = demote.statusCode;
      return result;
    });
    try {
      const revokedUpload = await upload(admin, "image/png", png);
      expect(demotionStatus).toBe(200);
      expect(revokedUpload.statusCode).toBe(403);
      expect((await readLogo(member)).rawPayload).toEqual(webp);
    } finally {
      decode.mockRestore();
    }

    expect((await remove(member)).statusCode).toBe(204);
    expect((await readLogo(member)).statusCode).toBe(404);
    expect((await app.inject({ url: teamUrl, headers: member })).json().team.hasLogo).toBe(false);
  });

  it("supports full MVP flow: auth, team, invite, role rules, events, attendance, guests", async () => {
    // 1. Register user 1 (creator / admin)
    const reg1 = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: {
        email: "captain@volleyball.test",
        password: "password123",
        displayName: "Captain Lena",
        playerPosition: "SETTER",
      },
    });
    expect(reg1.statusCode).toBe(201);
    const body1 = reg1.json();
    expect(body1.user.playerPosition).toBe("SETTER");
    const token1 = body1.accessToken as string;
    const user1Id = body1.user.id as string;

    // 2. Register user 2
    const reg2 = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: {
        email: "player2@volleyball.test",
        password: "password123",
        displayName: "Marco",
      },
    });
    expect(reg2.statusCode).toBe(201);
    const body2 = reg2.json();
    expect(body2.user.playerPosition).toBeNull();
    const token2 = body2.accessToken as string;
    const user2Id = body2.user.id as string;

    // 3. Refresh token rotation works
    const refreshRes = await app.inject({
      method: "POST",
      url: "/auth/refresh",
      payload: { refreshToken: body1.refreshToken },
    });
    expect(refreshRes.statusCode).toBe(200);
    expect(refreshRes.json().accessToken).toBeTruthy();
    expect(refreshRes.json().user.playerPosition).toBe("SETTER");

    const profileHeaders = { authorization: `Bearer ${token2}` };
    const changedProfile = await app.inject({
      method: "PATCH",
      url: "/me",
      headers: profileHeaders,
      payload: { displayName: "Marco", playerPosition: "OUTSIDE" },
    });
    expect(changedProfile.statusCode).toBe(200);
    expect(changedProfile.json().user.playerPosition).toBe("OUTSIDE");
    const renamedProfile = await app.inject({
      method: "PATCH",
      url: "/me",
      headers: profileHeaders,
      payload: { displayName: "Marco" },
    });
    expect(renamedProfile.statusCode).toBe(200);
    expect(renamedProfile.json().user.playerPosition).toBe("OUTSIDE");

    // 4. Create team -> creator becomes ADMIN
    const teamRes = await app.inject({
      method: "POST",
      url: "/teams",
      headers: { authorization: `Bearer ${token1}` },
      payload: { name: "VC Test Smash", sport: "volleyball" },
    });
    expect(teamRes.statusCode).toBe(201);
    const teamId = teamRes.json().team.id as string;
    expect(teamRes.json().team.role).toBe("ADMIN");

    // 5. Create invite link (admin) & preview without auth
    const invRes = await app.inject({
      method: "POST",
      url: `/teams/${teamId}/invites`,
      headers: { authorization: `Bearer ${token1}` },
      payload: { maxUses: 5, expiresInDays: 7 },
    });
    expect(invRes.statusCode).toBe(201);
    const inviteToken = invRes.json().invite.token as string;

    const previewRes = await app.inject({
      method: "GET",
      url: `/invites/${inviteToken}`,
    });
    expect(previewRes.statusCode).toBe(200);
    expect(previewRes.json().invite.teamName).toBe("VC Test Smash");
    expect(previewRes.json().invite.valid).toBe(true);

    // 6. User 2 joins via invite
    const joinRes = await app.inject({
      method: "POST",
      url: `/invites/${inviteToken}/accept`,
      headers: { authorization: `Bearer ${token2}` },
    });
    expect(joinRes.statusCode).toBe(201);
    expect(joinRes.json().team.role).toBe("MEMBER");

    // 7. Member list must not expose email addresses
    const membersRes = await app.inject({
      method: "GET",
      url: `/teams/${teamId}/members`,
      headers: { authorization: `Bearer ${token2}` },
    });
    expect(membersRes.statusCode).toBe(200);
    const members = membersRes.json().members as Array<Record<string, unknown>>;
    expect(members).toMatchObject([
      { userId: user1Id, role: "ADMIN", isTrainer: false },
      { userId: user2Id, role: "MEMBER", isTrainer: false },
    ]);
    expect(members[0].email).toBeUndefined();

    // Admin can label both members without changing their roles.
    const setTrainer = (userId: string, token: string, isTrainer: boolean) =>
      app.inject({
        method: "PATCH",
        url: `/teams/${teamId}/members/${userId}`,
        headers: { authorization: `Bearer ${token}` },
        payload: { isTrainer },
      });

    const labelMember = await setTrainer(user2Id, token1, true);
    expect(labelMember.statusCode).toBe(200);
    expect(labelMember.json().member).toMatchObject({ role: "MEMBER", isTrainer: true });

    const labelAdmin = await setTrainer(user1Id, token1, true);
    expect(labelAdmin.statusCode).toBe(200);
    expect(labelAdmin.json().member).toMatchObject({ role: "ADMIN", isTrainer: true });

    const forbiddenTrainerUpdate = await setTrainer(user2Id, token2, false);
    expect(forbiddenTrainerUpdate.statusCode).toBe(403);

    const trainers = await app.inject({
      method: "GET",
      url: `/teams/${teamId}/members`,
      headers: { authorization: `Bearer ${token2}` },
    });
    expect(trainers.statusCode).toBe(200);
    expect(trainers.json().members).toMatchObject([
      { userId: user1Id, role: "ADMIN", isTrainer: true },
      { userId: user2Id, role: "MEMBER", isTrainer: true },
    ]);

    // 8. Member with the Trainer label still cannot create events (403)
    const forbiddenEvent = await app.inject({
      method: "POST",
      url: `/teams/${teamId}/events`,
      headers: { authorization: `Bearer ${token2}` },
      payload: {
        type: "CUP",
        title: "Unauthorized Cup",
        startsAt: "2027-01-10T14:00:00.000Z",
        endsAt: "2027-01-10T17:00:00.000Z",
      },
    });
    expect(forbiddenEvent.statusCode).toBe(403);

    // 9. Last admin cannot demote themselves
    const demoteLastAdmin = await app.inject({
      method: "PATCH",
      url: `/teams/${teamId}/members/${user1Id}`,
      headers: { authorization: `Bearer ${token1}` },
      payload: { role: "MEMBER" },
    });
    expect(demoteLastAdmin.statusCode).toBe(400);

    // 10. Create weekly training series -> materializes occurrences
    const today = new Date().toISOString().slice(0, 10);
    const seriesRes = await app.inject({
      method: "POST",
      url: `/teams/${teamId}/series`,
      headers: { authorization: `Bearer ${token1}` },
      payload: {
        title: "Weekly Training",
        weekday: 2,
        startTime: "19:30",
        endTime: "21:30",
        location: "Sporthalle Mitte",
        minParticipants: 6,
        validFrom: today,
      },
    });
    expect(seriesRes.statusCode).toBe(201);
    expect(seriesRes.json().materializedCount).toBeGreaterThanOrEqual(8);

    // 11. Create one-off Cup Game event
    const futureDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    futureDate.setUTCHours(13, 0, 0, 0);
    const futureStart = futureDate.toISOString();
    const futureEnd = new Date(futureDate.getTime() + 3 * 3600 * 1000).toISOString();
    const overnightCup = await app.inject({
      method: "POST",
      url: `/teams/${teamId}/events`,
      headers: { authorization: `Bearer ${token1}` },
      payload: {
        type: "CUP",
        title: "Overnight Cup",
        startsAt: "2027-01-10T22:00:00.000Z",
        endsAt: "2027-01-10T23:00:00.000Z",
      },
    });
    expect(overnightCup.statusCode).toBe(400);
    expect(overnightCup.json().error).toBe("One-off events must start and end on the same day");

    const cupRes = await app.inject({
      method: "POST",
      url: `/teams/${teamId}/events`,
      headers: { authorization: `Bearer ${token1}` },
      payload: {
        type: "CUP",
        title: "Pokalspiel Round 1",
        startsAt: futureStart,
        endsAt: futureEnd,
        location: "Arena Nord",
        minParticipants: 6,
      },
    });
    expect(cupRes.statusCode).toBe(201);
    const cupEventId = cupRes.json().event.id as string;
    const overnightUpdate = await app.inject({
      method: "PATCH",
      url: `/events/${cupEventId}`,
      headers: { authorization: `Bearer ${token1}` },
      payload: { endsAt: new Date(futureDate.getTime() + 24 * 3600 * 1000).toISOString() },
    });
    expect(overnightUpdate.statusCode).toBe(400);
    expect(overnightUpdate.json().error).toBe("One-off events must start and end on the same day");

    const pastCup = await app.inject({
      method: "POST",
      url: `/teams/${teamId}/events`,
      headers: { authorization: `Bearer ${token1}` },
      payload: {
        type: "CUP",
        title: "Past cup game",
        startsAt: "2020-06-01T12:00:00.000Z",
        endsAt: "2020-06-01T15:00:00.000Z",
      },
    });
    expect(pastCup.statusCode).toBe(201);
    const pastCupEventId = pastCup.json().event.id as string;
    const listEventIds = async (token: string, query = "") => {
      const response = await app.inject({
        url: `/teams/${teamId}/events${query}`,
        headers: { authorization: `Bearer ${token}` },
      });
      expect(response.statusCode).toBe(200);
      return response.json().events.map((event: { id: string }) => event.id);
    };

    expect(await listEventIds(token1)).not.toContain(pastCupEventId);
    expect(await listEventIds(token1, "?includePast=true")).toContain(pastCupEventId);
    expect(await listEventIds(token2)).not.toContain(pastCupEventId);
    const memberEventIds = await listEventIds(token2, "?includePast=true");
    expect(memberEventIds).toContain(cupEventId);
    expect(memberEventIds).toContain(pastCupEventId);
    const pastDateRange = "?from=2020-06-01&to=2020-06-02";
    expect(await listEventIds(token1, pastDateRange)).toEqual([pastCupEventId]);
    expect(await listEventIds(token2, pastDateRange)).toEqual([]);

    // 12. User 2 responds YES with comment
    const attRes = await app.inject({
      method: "PUT",
      url: `/events/${cupEventId}/attendance`,
      headers: { authorization: `Bearer ${token2}` },
      payload: { status: "YES", comment: "I can drive 3 people" },
    });
    expect(attRes.statusCode).toBe(200);

    // 13. Admin adds a guest player
    const guestRes = await app.inject({
      method: "POST",
      url: `/events/${cupEventId}/guests`,
      headers: { authorization: `Bearer ${token1}` },
      payload: { name: "Alex (Guest)", note: "Outside hitter" },
    });
    expect(guestRes.statusCode).toBe(201);
    const guestId = guestRes.json().guest.id as string;

    // 14. User 2 cannot delete admin's guest (403)
    const delGuestForbidden = await app.inject({
      method: "DELETE",
      url: `/events/${cupEventId}/guests/${guestId}`,
      headers: { authorization: `Bearer ${token2}` },
    });
    expect(delGuestForbidden.statusCode).toBe(403);

    // 15. Overview shows 1 YES, 1 OPEN, 1 GUEST
    const overviewRes = await app.inject({
      method: "GET",
      url: `/events/${cupEventId}/attendance`,
      headers: { authorization: `Bearer ${token1}` },
    });
    expect(overviewRes.statusCode).toBe(200);
    const overview = overviewRes.json();
    expect(overview.yes).toMatchObject([{ userId: user2Id, playerPosition: "OUTSIDE" }]);
    expect(overview.open).toMatchObject([{ userId: user1Id, playerPosition: "SETTER" }]);
    expect(overview.counts.yes).toBe(1);
    expect(overview.counts.open).toBe(1);
    expect(overview.counts.guests).toBe(1);
    expect(overview.counts.totalConfirmed).toBe(2);

    const clearedProfile = await app.inject({
      method: "PATCH",
      url: "/me",
      headers: profileHeaders,
      payload: { displayName: "Marco", playerPosition: null },
    });
    expect(clearedProfile.statusCode).toBe(200);
    expect(clearedProfile.json().user.playerPosition).toBeNull();
    const updatedOverview = await app.inject({
      url: `/events/${cupEventId}/attendance`,
      headers: profileHeaders,
    });
    expect(updatedOverview.json().yes).toMatchObject([{ userId: user2Id, playerPosition: null }]);

    // 16. Admin promotes user 2 to ADMIN
    const promoteRes = await app.inject({
      method: "PATCH",
      url: `/teams/${teamId}/members/${user2Id}`,
      headers: { authorization: `Bearer ${token1}` },
      payload: { role: "ADMIN" },
    });
    expect(promoteRes.statusCode).toBe(200);
    expect(promoteRes.json().member).toMatchObject({ role: "ADMIN", isTrainer: true });

    const removeTrainerLabel = await setTrainer(user2Id, token1, false);
    expect(removeTrainerLabel.statusCode).toBe(200);
    expect(removeTrainerLabel.json().member).toMatchObject({ role: "ADMIN", isTrainer: false });

    // 17. Now user 2 (as admin) can delete the guest & cancel the event
    const delGuestOk = await app.inject({
      method: "DELETE",
      url: `/events/${cupEventId}/guests/${guestId}`,
      headers: { authorization: `Bearer ${token2}` },
    });
    expect(delGuestOk.statusCode).toBe(200);

    const cancelRes = await app.inject({
      method: "POST",
      url: `/events/${cupEventId}/cancel`,
      headers: { authorization: `Bearer ${token2}` },
    });
    expect(cancelRes.statusCode).toBe(200);
    expect(cancelRes.json().event.cancelled).toBe(true);
  });
  it("edits a weekly series in place and preserves occurrence exceptions and responses", async () => {
    const { prisma } = await import("./db.js");
    const { DateTime } = await import("luxon");
    const zone = "Europe/Berlin";
    const registered = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: {
        email: "weekly-series-admin@volleyball.test",
        password: "password123",
        displayName: "Series Admin",
      },
    });
    const headers = { authorization: `Bearer ${registered.json().accessToken}` };
    const created = await app.inject({
      method: "POST",
      url: "/teams",
      headers,
      payload: { name: "Weekly Series Test", sport: "volleyball" },
    });
    expect(created.statusCode).toBe(201);
    const teamId = created.json().team.id;
    const validFrom = DateTime.now().setZone(zone).startOf("week").plus({ weeks: 2 }).toISODate()!;
    const createdSeries = await app.inject({
      method: "POST",
      url: `/teams/${teamId}/series`,
      headers,
      payload: {
        title: "Weekly Training",
        weekday: 2,
        startTime: "19:30",
        endTime: "21:30",
        location: "Old Hall",
        validFrom,
        timezone: zone,
      },
    });
    expect(createdSeries.statusCode).toBe(201);
    const seriesId = createdSeries.json().series.id;
    const seriesUrl = `/series/${seriesId}`;
    const list = () => prisma.event.findMany({ where: { seriesId }, orderBy: { startsAt: "asc" } });
    const originals = await list();
    const [regular, exception, manualCancellation, later] = originals;
    const localStart = (date: Date) => DateTime.fromJSDate(date, { zone });

    const movedStart = localStart(exception.startsAt).plus({ days: 4 }).toISO()!;
    const movedEnd = localStart(exception.endsAt).plus({ days: 4 }).toISO()!;

    const moved = await app.inject({
      method: "PATCH",
      url: `/events/${exception.id}`,
      headers,
      payload: {
        startsAt: new Date(movedStart).toISOString(),
        endsAt: new Date(movedEnd).toISOString(),
        location: "Replacement Hall",
        description: "Individual description",
      },
    });
    expect(moved.statusCode).toBe(200);
    expect(moved.json().event.scheduleOverride).toBe(true);
    expect((await app.inject({
      method: "POST",
      url: `/events/${manualCancellation.id}/cancel`,
      headers,
      payload: { cancelled: true },
    })).statusCode).toBe(200);
    expect((await app.inject({
      method: "PUT",
      url: `/events/${regular.id}/attendance`,
      headers,
      payload: { status: "YES" },
    })).statusCode).toBe(200);

    const patch = (payload: Record<string, unknown>) =>
      app.inject({ method: "PATCH", url: seriesUrl, headers, payload });
    const updated = await patch({ location: "New Hall", weekday: 4, startTime: "18:00" });
    expect(updated.statusCode).toBe(200);
    const refreshedLists = await Promise.all([
      app.inject({ url: `/teams/${teamId}/events`, headers }),
      app.inject({ url: `/teams/${teamId}/events`, headers }),
    ]);
    expect(refreshedLists.map(({ statusCode }) => statusCode)).toEqual([200, 200]);

    const updatedRows = await list();
    expect(updatedRows.map((event) => event.id).sort()).toEqual(originals.map((event) => event.id).sort());
    const updatedRegular = updatedRows.find((event) => event.id === regular.id)!;
    expect(localStart(updatedRegular.startsAt).weekday).toBe(4);
    expect(localStart(updatedRegular.startsAt).toFormat("HH:mm")).toBe("18:00");
    const updatedException = updatedRows.find((event) => event.id === exception.id)!;
    expect(updatedException.startsAt.toISOString()).toBe(new Date(movedStart).toISOString());
    expect(updatedException).toMatchObject({
      location: "New Hall",
      description: "Individual description",
    });
    expect(await prisma.attendance.findFirst({ where: { eventId: regular.id } }))
      .toMatchObject({ status: "YES" });

    expect((await patch({ validUntil: localStart(updatedRegular.startsAt).toISODate() })).statusCode)
      .toBe(200);
    expect(await prisma.event.findUnique({ where: { id: later.id } }))
      .toMatchObject({ cancelled: true, cancelledBySeriesEnd: true });
    expect((await app.inject({
      method: "POST",
      url: `/events/${later.id}/cancel`,
      headers,
      payload: { cancelled: false },
    })).statusCode).toBe(409);

    expect((await app.inject({
      method: "POST",
      url: `/events/${manualCancellation.id}/cancel`,
      headers,
      payload: { cancelled: false },
    })).statusCode).toBe(409);

    expect((await patch({ validUntil: null })).statusCode).toBe(200);
    expect(await prisma.event.findUnique({ where: { id: later.id } }))
      .toMatchObject({ cancelled: false, cancelledBySeriesEnd: false });
    expect(await prisma.event.findUnique({ where: { id: manualCancellation.id } }))
      .toMatchObject({ cancelled: true, cancelledBySeriesEnd: false });

    // Simulate an existing exception created before occurrence weeks were stored.
    await prisma.event.update({
      where: { id: exception.id },
      data: { occurrenceWeek: null, scheduleOverride: false },
    });
    const conflicted = await patch({ weekday: 5, location: "Third Hall" });
    expect(conflicted.statusCode).toBe(409);
    expect(conflicted.json().conflicts).toContainEqual(expect.objectContaining({ id: exception.id }));
    expect(await prisma.eventSeries.findUnique({ where: { id: seriesId } }))
      .toMatchObject({ location: "New Hall", weekday: 4 });
    expect((await patch({ location: "Third Hall" })).statusCode).toBe(200);
    expect((await patch({
      weekday: 5,
      occurrenceWeeks: { [exception.id]: exception.occurrenceWeek },
    })).statusCode).toBe(200);
    expect(await prisma.event.findUnique({ where: { id: exception.id } })).toMatchObject({
      occurrenceWeek: exception.occurrenceWeek,
      startsAt: new Date(movedStart),
      location: "Third Hall",
    });

    await prisma.event.update({
      where: { id: exception.id },
      data: { occurrenceWeek: null, scheduleOverride: true },
    });
    const occupiedWeek = (await prisma.event.findUnique({ where: { id: regular.id } }))!.occurrenceWeek;
    expect((await patch({
      weekday: 6,
      occurrenceWeeks: { [exception.id]: occupiedWeek },
    })).statusCode).toBe(409);
    expect((await patch({
      weekday: 6,
      occurrenceWeeks: { [exception.id]: null },
    })).statusCode).toBe(200);
    expect(await prisma.event.findUnique({ where: { id: exception.id } })).toMatchObject({
      seriesId: null,
      startsAt: new Date(movedStart),
    });
  });

  it("accepts and marks late series responses while enforcing one-off deadlines", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-03-27T17:29:59Z"));
    try {
      const account = await app.inject({
        method: "POST",
        url: "/auth/register",
        payload: {
          email: "deadline-admin@volleyball.test",
          password: "password123",
          displayName: "Deadline Admin",
        },
      });
      const headers = { authorization: `Bearer ${account.json().accessToken}` };
      const team = await app.inject({
        method: "POST",
        url: "/teams",
        headers,
        payload: { name: "Deadline Team", sport: "volleyball" },
      });
      const teamId = team.json().team.id;
      const created = await app.inject({
        method: "POST",
        url: `/teams/${teamId}/series`,
        headers,
        payload: {
          title: "Sunday Training",
          weekday: 0,
          startTime: "19:30",
          endTime: "21:30",
          validFrom: "2027-03-28",
          timezone: "Europe/Berlin",
          responseDeadlineHours: 24,
        },
      });
      expect(created.statusCode).toBe(201);
      const seriesId = created.json().series.id;
      const events = () => app.inject({ url: `/teams/${teamId}/events`, headers });
      const [first, next] = (await events()).json().events;
      expect(first).toMatchObject({
        startsAt: "2027-03-28T17:30:00.000Z",
        responseDeadline: "2027-03-27T17:30:00.000Z",
        allowsLateResponses: true,
      });
      expect(next.responseDeadline).toBe("2027-04-03T17:30:00.000Z");

      const respond = (id: string, status: string) => app.inject({
        method: "PUT",
        url: `/events/${id}/attendance`,
        headers,
        payload: { status },
      });
      expect((await respond(first.id, "YES")).json().attendance).toMatchObject({ isLate: false });

      vi.setSystemTime(new Date("2027-03-27T17:30:01Z"));
      const updated = await respond(first.id, "NO");
      expect(updated.statusCode).toBe(200);
      expect(updated.json().attendance).toMatchObject({ status: "NO", isLate: true });
      const overview = await app.inject({ url: `/events/${first.id}/attendance`, headers });
      expect(overview.json().no).toEqual([expect.objectContaining({ isLate: true })]);
      expect((await events()).json().events[0].myAttendance).toMatchObject({ isLate: true });

      const standalone = await app.inject({
        method: "POST",
        url: `/teams/${teamId}/events`,
        headers,
        payload: {
          type: "TRAINING",
          title: "One-off Training",
          startsAt: "2027-04-05T17:30:00Z",
          endsAt: "2027-04-05T19:30:00Z",
          responseDeadline: first.responseDeadline,
        },
      });
      expect(standalone.statusCode).toBe(201);
      expect((await respond(standalone.json().event.id, "YES")).statusCode).toBe(400);

      const patchDeadline = (responseDeadlineHours: number | null) => app.inject({
        method: "PATCH",
        url: `/series/${seriesId}`,
        headers,
        payload: { responseDeadlineHours },
      });
      expect((await patchDeadline(12)).statusCode).toBe(200);
      const detail = () => app.inject({ url: `/events/${first.id}`, headers });
      expect((await detail()).json().event.responseDeadline).toBe("2027-03-28T05:30:00.000Z");
      expect((await events()).json().events[0].myAttendance).toMatchObject({ isLate: true });

      const moved = await app.inject({
        method: "PATCH",
        url: `/events/${first.id}`,
        headers,
        payload: { startsAt: "2027-03-28T18:30:00Z" },
      });
      expect(moved.statusCode).toBe(200);
      expect(moved.json().event.responseDeadline).toBe("2027-03-28T06:30:00.000Z");
      expect((await patchDeadline(null)).statusCode).toBe(200);
      expect((await detail()).json().event).toMatchObject({
        responseDeadline: null,
        allowsLateResponses: false,
      });
    } finally {
      vi.useRealTimers();
    }
  });

});
