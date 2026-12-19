import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import { LanguageProvider } from "../i18n/translations";
import { api, type AttendanceParticipantDTO } from "../lib/api";
import { EventDetailPage } from "./EventDetailPage";

afterEach(() => vi.restoreAllMocks());

it("shows position labels and counts separately for each attendance group", async () => {
  const updatedAt = "2026-12-01T10:00:00.000Z";
  const response = (
    name: string,
    status: AttendanceParticipantDTO["status"],
    playerPosition: AttendanceParticipantDTO["playerPosition"],
  ): AttendanceParticipantDTO => ({
    userId: name,
    displayName: name,
    status,
    playerPosition,
    comment: null,
    updatedAt,
    isLate: name === "Sam",
  });

  vi.spyOn(api, "getEvent").mockResolvedValue({
    myRole: "MEMBER",
    event: {
      id: "event",
      teamId: "team",
      seriesId: null,
      type: "TRAINING",
      title: "Evening training",
      startsAt: "2027-01-10T18:00:00.000Z",
      endsAt: "2027-01-10T20:00:00.000Z",
      location: null,
      description: null,
      responseDeadline: null,
      allowsLateResponses: false,
      minParticipants: null,
      cancelled: false,
      team: { id: "team", name: "Team", sport: "volleyball" },
      series: null,
    },
  });
  vi.spyOn(api, "getAttendance").mockResolvedValue({
    yes: [
      response("Alex", "YES", "SETTER"),
      response("Sam", "YES", "SETTER"),
      response("Drew", "YES", "OUTSIDE"),
      response("Lee", "YES", null),
    ],
    maybe: [response("Robin", "MAYBE", "MIDDLE")],
    no: [response("Charlie", "NO", "OUTSIDE")],
    open: [{ userId: "jules", displayName: "Jules", role: "MEMBER", playerPosition: "LIBERO" }],
    guests: [],
    counts: { yes: 4, maybe: 1, no: 1, open: 1, guests: 0, totalConfirmed: 4, memberCount: 7 },
  });

  render(
    <LanguageProvider initialLanguage="de">
      <MemoryRouter initialEntries={["/events/event"]}>
        <AuthProvider>
          <Routes>
            <Route path="/events/:eventId" element={<EventDetailPage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </LanguageProvider>,
  );

  await screen.findByRole("heading", { name: "Evening training" });
  for (const [group, player, label, summary] of [
    ["Dabei (4)", "Alex", "Steller", "Außen 1, Steller 2"],
    ["Vielleicht (1)", "Robin", "Mitte", "Mitte 1"],
    ["Abgesagt (1)", "Charlie", "Außen", "Außen 1"],
    ["Noch offen (1)", "Jules", "Libero", "Libero 1"],
  ] as const) {
    const region = screen.getByRole("region", { name: group });
    const row = within(region).getByText(player).closest("li")!;
    expect(within(row).getByText(label)).toBeTruthy();
    expect(within(region).getByText(summary)).toBeTruthy();
  }
  expect(screen.getByText("Sam").closest("li")?.textContent).toContain("Verspätet");
  expect(screen.getByText("Lee").closest("li")?.textContent).toBe("Lee");
});
