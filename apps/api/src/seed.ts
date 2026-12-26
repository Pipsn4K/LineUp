import { DateTime } from "luxon";
import { db } from "./db.js";
import { hashPassword } from "./auth.js";
import { materializeSeriesEvents } from "./series.js";

async function seed() {
  console.log("Seeding TeamPlaner database...");

  const demoPasswordHash = await hashPassword("volleyball123");

  const usersData = [
    { email: "lena@volleyball.local", displayName: "Lena (Captain)" },
    { email: "marco@volleyball.local", displayName: "Marco" },
    { email: "sophie@volleyball.local", displayName: "Sophie" },
    { email: "jonas@volleyball.local", displayName: "Jonas" },
  ];

  const users = [];
  for (const u of usersData) {
    const user = await db.orm.User.where({ email: u.email }).upsert({
      update: { displayName: u.displayName },
      create: {
        email: u.email,
        displayName: u.displayName,
        passwordHash: demoPasswordHash,
      },
      conflictOn: ["email"],
    });
    users.push(user);
  }

  const [lena, marco, sophie, jonas] = users;

  const existingTeam = await db.orm.Team.where({ name: "VC Smash Mixed 1" }).first();

  if (existingTeam) {
    console.log("Seed data already exists, skipping creation.");
    return;
  }

  const team = await db.orm.Team.create({
      name: "VC Smash Mixed 1",
      sport: "volleyball",
      createdById: lena.id,
  });
  for (const [user, role] of [[lena, "ADMIN"], [marco, "MEMBER"], [sophie, "MEMBER"], [jonas, "MEMBER"]] as const) {
    await db.orm.Membership.create({ userId: user.id, teamId: team.id, role });
  }

  const nowBerlin = DateTime.now().setZone("Europe/Berlin");
  const validFrom = nowBerlin.toISODate()!;

  // Weekly training series (Tuesday 19:30-21:30)
  const series = await db.orm.EventSeries.create({
      teamId: team.id,
      title: "Tuesday Hall Training",
      type: "TRAINING",
      weekday: 2, // Tuesday
      startTime: "19:30",
      endTime: "21:30",
      location: "Sporthalle Nord, Court 2",
      description: "Warm-up at 19:30 sharp. Bring indoor shoes & knee pads.",
      minParticipants: 6,
      validFrom,
      timezone: "Europe/Berlin",
      createdById: lena.id,
  });
  await materializeSeriesEvents(series.id, 10);

  // Upcoming league match & cup game
  const nextSaturday = nowBerlin
    .plus({ days: ((6 - nowBerlin.weekday + 7) % 7) || 7 })
    .set({ hour: 15, minute: 0, second: 0, millisecond: 0 });

  const matchEvent = await db.orm.Event.create({
      teamId: team.id,
      type: "MATCH",
      title: "League Matchday vs. TSV Netzroller",
      startsAt: nextSaturday.toJSDate(),
      endsAt: nextSaturday.plus({ hours: 3 }).toJSDate(),
      location: "Max-Schmeling-Halle Nebenfeld",
      description: "Meeting point 14:15 in front of the hall. Blue jerseys.",
      minParticipants: 6,
      responseDeadline: nextSaturday.minus({ days: 2 }).toJSDate(),
  });

  const cupDate = nextSaturday.plus({ weeks: 2 }).set({ hour: 11, minute: 0 });
  await db.orm.Event.create({
      teamId: team.id,
      type: "CUP",
      title: "Regional Cup Quarterfinal",
      startsAt: cupDate.toJSDate(),
      endsAt: cupDate.plus({ hours: 4 }).toJSDate(),
      location: "City Arena South",
      description: "Knockout round! Please respond early so we can plan subs.",
      minParticipants: 6,
  });

  // Add sample attendances & guest player on the match
  for (const attendance of [
      { eventId: matchEvent.id, userId: lena.id, status: "YES", comment: "Bringing jerseys & balls" },
      { eventId: matchEvent.id, userId: marco.id, status: "YES" },
      { eventId: matchEvent.id, userId: sophie.id, status: "MAYBE", comment: "Depends on train" },
    ] as const) await db.orm.Attendance.create(attendance);

  await db.orm.GuestPlayer.create({
      eventId: matchEvent.id,
      name: "Tobi (Guest Setter)",
      note: "From Mixed 2, helps out if needed",
      addedById: lena.id,
  });

  console.log("Seeded demo team 'VC Smash Mixed 1' and 4 users (password: volleyball123).");
}

seed()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await db.close();
  });
