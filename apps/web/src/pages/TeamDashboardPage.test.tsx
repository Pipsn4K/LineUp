import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { api, type EventSummaryDTO } from "../lib/api";
import { TeamDashboardPage } from "./TeamDashboardPage";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderDashboard(role: "ADMIN" | "MEMBER") {
  const weeklyTraining: EventSummaryDTO = {
    id: "weekly-training",
    teamId: "team-1",
    seriesId: "weekly-series",
    type: "TRAINING",
    title: "Weekly training",
    startsAt: "2026-07-14T18:00:00.000Z",
    endsAt: "2026-07-14T19:00:00.000Z",
    location: null,
    description: null,
    responseDeadline: null,
    allowsLateResponses: false,
    minParticipants: null,
    cancelled: false,
    counts: { yes: 0, no: 0, maybe: 0, open: 1, guests: 0, totalConfirmed: 0, memberCount: 1 },
    belowMinParticipants: false,
    myAttendance: null,
  };
  const pastMatch: EventSummaryDTO = {
    ...weeklyTraining,
    id: "past-match",
    seriesId: null,
    type: "MATCH",
    title: "Past match",
    startsAt: "2026-07-07T18:00:00.000Z",
    endsAt: "2026-07-07T19:00:00.000Z",
  };
  vi.spyOn(api, "getTeam").mockResolvedValue({
    team: {
      id: "team-1",
      name: "VC Smash",
      sport: "volleyball",
      createdAt: "2026-01-01T10:00:00.000Z",
      role,
      memberCount: 1,
      hasLogo: false,
    },
  });
  const getTeamEvents = vi.spyOn(api, "getTeamEvents").mockImplementation(async (_teamId, includePast) => ({
    events: includePast ? [pastMatch, weeklyTraining] : [weeklyTraining],
  }));

  render(
    <MemoryRouter initialEntries={["/teams/team-1"]}>
      <Routes>
        <Route path="/teams/:teamId" element={<TeamDashboardPage />} />
      </Routes>
    </MemoryRouter>,
  );

  return getTeamEvents;
}

it("lets admins switch time ranges and combine them with the one-off filter", async () => {
  renderDashboard("ADMIN");
  await screen.findByRole("heading", { name: "Weekly training" });
  expect(screen.getByRole("button", { name: "Upcoming", pressed: true })).toBeTruthy();
  const filter = screen.getByRole("button", { name: "One-off Events Only", pressed: false });
  fireEvent.click(filter);
  expect(filter.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText("0 events")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "No one-off events in this view" })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "All Events" }));
  await screen.findByRole("heading", { name: "Past match" });
  expect(screen.getByText("1 event")).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Weekly training" })).toBeNull();

  fireEvent.click(filter);
  expect(filter.getAttribute("aria-pressed")).toBe("false");
  expect(screen.getByText("2 events")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Weekly training" })).toBeTruthy();
});

it("shows members the upcoming view and keeps the one-off filter available", async () => {
  const getTeamEvents = renderDashboard("MEMBER");
  await screen.findByRole("heading", { name: "Weekly training" });

  expect(getTeamEvents).toHaveBeenCalledWith("team-1", false);
  expect(screen.getByText("Upcoming")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "All Events" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Past match" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "One-off Events Only", pressed: false }));
  expect(screen.getByRole("heading", { name: "No one-off events in this view" })).toBeTruthy();
});
