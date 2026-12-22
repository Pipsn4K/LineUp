import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, type EventSeriesDTO } from "../lib/api";
import { SeriesEditPage } from "./SeriesEditPage";

const series: EventSeriesDTO = {
  id: "series",
  teamId: "team",
  title: "Weekly Practice",
  type: "TRAINING",
  weekday: 2,
  startTime: "19:30",
  endTime: "21:30",
  location: "Main Court",
  description: "Bring a ball",
  minParticipants: 8,
  responseDeadlineHours: null,
  validFrom: "2026-01-01",
  validUntil: "2026-12-31",
  timezone: "Europe/Berlin",
};

function renderSeriesEdit() {
  vi.spyOn(api, "getEvent").mockResolvedValue({
    event: {
      id: "event",
      teamId: "team",
      seriesId: series.id,
      type: "MATCH",
      title: "Rescheduled Practice",
      startsAt: "2026-01-08T19:00:00Z",
      endsAt: "2026-01-08T20:00:00Z",
      location: "Side Court",
      description: null,
      responseDeadline: null,
      allowsLateResponses: false,
      minParticipants: null,
      cancelled: false,
      team: { id: "team", name: "Club", sport: "Volleyball" },
      series: null,
    },
    myRole: "ADMIN",
  });
  vi.spyOn(api, "getTeamSeries").mockResolvedValue({ series: [series] });

  render(
    <MemoryRouter initialEntries={["/events/event/series/edit"]}>
      <Routes>
        <Route path="/events/:eventId/series/edit" element={<SeriesEditPage />} />
        <Route path="/teams/:teamId" element={<h1>Team Dashboard</h1>} />
      </Routes>
    </MemoryRouter>
  );
}

function failOnceWithConflict() {
  return vi
    .spyOn(api, "updateSeries")
    .mockRejectedValueOnce(new ApiError(409, "Confirm the original series week.", [{
      id: "event",
      title: "Rescheduled Practice",
      startsAt: "2026-01-08T19:00:00Z",
      suggestedWeek: "2026-01-05",
    }]))
    .mockResolvedValue({ series });
}

afterEach(() => vi.restoreAllMocks());

describe("Series editing", () => {
  it("uses the series template and sends only the changed field", async () => {
    renderSeriesEdit();
    const updateSeries = vi.spyOn(api, "updateSeries").mockResolvedValue({ series });

    expect(await screen.findByDisplayValue("Weekly Practice")).toBeTruthy();
    expect(screen.getByDisplayValue("Main Court")).toBeTruthy();
    expect(screen.getByDisplayValue("Bring a ball")).toBeTruthy();
    expect(screen.getByDisplayValue("8")).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Start Time" }).value).toBe("19:30");
    expect(screen.getByDisplayValue("2026-12-31")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Series End Date (optional)"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Series Changes" }));

    expect(await screen.findByRole("heading", { name: "Team Dashboard" })).toBeTruthy();
    expect(updateSeries).toHaveBeenCalledWith("series", { validUntil: null });
  });

  it("sets the response deadline in hours without changing the schedule", async () => {
    renderSeriesEdit();
    const updateSeries = vi.spyOn(api, "updateSeries").mockResolvedValue({ series });
    const deadline = await screen.findByRole("spinbutton", {
      name: "Response deadline in hours before start (optional)",
    });

    fireEvent.change(deadline, { target: { value: "24" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Series Changes" }));

    expect(await screen.findByRole("heading", { name: "Team Dashboard" })).toBeTruthy();
    expect(updateSeries).toHaveBeenCalledWith("series", { responseDeadlineHours: 24 });
  });

  it("resubmits a schedule edit with the confirmed week", async () => {
    renderSeriesEdit();
    const updateSeries = failOnceWithConflict();

    fireEvent.change(await screen.findByLabelText("Weekday"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Series Changes" }));
    fireEvent.click(await screen.findByRole("button", { name: "Use suggested week (2026-01-05)" }));
    fireEvent.click(screen.getByRole("button", { name: "Save Series Changes" }));

    expect(await screen.findByRole("heading", { name: "Team Dashboard" })).toBeTruthy();
    expect(updateSeries).toHaveBeenNthCalledWith(1, "series", { weekday: 4 });
    expect(updateSeries).toHaveBeenNthCalledWith(2, "series", {
      weekday: 4,
      occurrenceWeeks: { event: "2026-01-05" },
    });
  });

  it("lets an admin keep a conflicting occurrence as a single event", async () => {
    renderSeriesEdit();
    const updateSeries = failOnceWithConflict();

    fireEvent.change(await screen.findByLabelText("Weekday"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Series Changes" }));
    const keepSingle = await screen.findByRole("checkbox", { name: "Keep as a single event" });
    fireEvent.click(keepSingle);
    expect(screen.queryByLabelText("Original series week")).toBeNull();
    fireEvent.click(keepSingle);
    expect(screen.getByLabelText("Original series week")).toBeTruthy();
    fireEvent.click(keepSingle);
    fireEvent.click(screen.getByRole("button", { name: "Save Series Changes" }));

    expect(await screen.findByRole("heading", { name: "Team Dashboard" })).toBeTruthy();
    expect(updateSeries).toHaveBeenNthCalledWith(2, "series", {
      weekday: 4,
      occurrenceWeeks: { event: null },
    });
  });

  it("keeps details when the admin reverts conflicting schedule changes", async () => {
    renderSeriesEdit();
    const updateSeries = failOnceWithConflict();

    fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Updated Practice" } });
    fireEvent.change(screen.getByLabelText("Weekday"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Series Changes" }));
    fireEvent.click(await screen.findByRole("button", { name: "Revert Schedule Changes" }));
    fireEvent.click(screen.getByRole("button", { name: "Save Series Changes" }));

    expect(await screen.findByRole("heading", { name: "Team Dashboard" })).toBeTruthy();
    expect(updateSeries).toHaveBeenNthCalledWith(1, "series", { title: "Updated Practice", weekday: 4 });
    expect(updateSeries).toHaveBeenNthCalledWith(2, "series", { title: "Updated Practice" });
  });
});
