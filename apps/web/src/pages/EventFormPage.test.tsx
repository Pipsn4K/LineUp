import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { api, type EventDetailDTO } from "../lib/api";
import { EventFormPage } from "./EventFormPage";

const existingEvent: EventDetailDTO = {
  id: "event",
  teamId: "team",
  seriesId: null,
  type: "TRAINING",
  title: "Evening training",
  startsAt: "2027-01-10T18:10:00.000Z",
  endsAt: "2027-01-10T20:10:00.000Z",
  location: null,
  description: null,
  responseDeadline: "2027-01-10T17:10:00.000Z",
  allowsLateResponses: false,
  minParticipants: 6,
  cancelled: false,
  team: { id: "team", name: "Team", sport: "Volleyball" },
  series: null,
};

function renderForm(mode: "create" | "edit" = "create") {
  const entry = mode === "create" ? "/teams/team/events/new" : "/events/event/edit";
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/teams/:teamId/events/new" element={<EventFormPage mode="create" />} />
        <Route path="/events/:eventId/edit" element={<EventFormPage mode="edit" />} />
        <Route path="/events/:eventId" element={<p>Event details</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

function timeInput(label: string) {
  return screen.getByLabelText<HTMLInputElement>(label);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("limits the desktop dropdown to quarter hours and saves typed minutes on the selected day", async () => {
  const create = vi.spyOn(api, "createEvent").mockResolvedValue({ event: existingEvent });
  renderForm();

  const date = screen.getByLabelText<HTMLInputElement>("Date");
  const start = timeInput("Start Time");
  const end = timeInput("End Time");
  const minimum = screen.getByRole<HTMLInputElement>("spinbutton", { name: "Min. Participants (optional)" });
  for (const field of [minimum, date, start, end]) {
    expect(field.value).toBe("");
  }

  const options = screen.getByLabelText<HTMLSelectElement>("Start Time · Choose a quarter-hour time");
  const times = Array.from(options.options).slice(1).map((option) => option.value);
  expect(times).toHaveLength(96);
  expect(times[0]).toBe("00:00");
  expect(times.at(-1)).toBe("23:45");
  expect(times.every((time) => /:(00|15|30|45)$/.test(time))).toBe(true);
  fireEvent.change(options, { target: { value: "00:15" } });
  expect(start.value).toBe("00:15");

  fireEvent.click(screen.getByRole("button", { name: "Weekly Training Series" }));
  expect(timeInput("Start Time").type).toBe("text");
  expect(screen.getByLabelText<HTMLSelectElement>("Start Time · Choose a quarter-hour time").options).toHaveLength(97);
  fireEvent.click(screen.getByRole("button", { name: "One-off Event" }));
  expect(timeInput("Start Time").value).toBe("00:15");

  fireEvent.change(screen.getByPlaceholderText("e.g. Cup Quarterfinal"), { target: { value: "Early training" } });
  fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-10" } });
  fireEvent.change(timeInput("Start Time"), { target: { value: "00:17" } });
  fireEvent.change(timeInput("End Time"), { target: { value: "01:23" } });
  expect(timeInput("Start Time").checkValidity()).toBe(true);
  expect(timeInput("End Time").checkValidity()).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Create Event", exact: true }));

  await waitFor(() => expect(create).toHaveBeenCalledWith("team", expect.objectContaining({
    startsAt: "2027-01-09T23:17:00.000Z",
    endsAt: "2027-01-10T00:23:00.000Z",
  })));
});

it("keeps the optional response deadline separate and seeds it when opened", () => {
  renderForm();
  const deadlineDate = screen.getByLabelText<HTMLInputElement>("Response Deadline (optional) · Date");
  const deadlineTime = timeInput("Response Deadline (optional) · Time");
  fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-10" } });
  fireEvent.change(timeInput("Start Time"), { target: { value: "19:17" } });
  expect(deadlineDate.value).toBe("");
  expect(deadlineTime.value).toBe("");

  fireEvent.keyDown(deadlineDate, { key: "ArrowDown", altKey: true });
  expect(deadlineDate.value).toBe("2027-01-10");
  expect(deadlineTime.value).toBe("19:17");
  fireEvent.change(deadlineDate, { target: { value: "2027-01-09" } });
  expect(screen.getByLabelText<HTMLInputElement>("Date").value).toBe("2027-01-10");

  fireEvent.change(deadlineTime, { target: { value: "" } });
  expect(deadlineDate.value).toBe("");
  expect(deadlineTime.value).toBe("");
});

it("rejects an overnight range in the single-day form", () => {
  const create = vi.spyOn(api, "createEvent");
  renderForm();
  fireEvent.change(screen.getByPlaceholderText("e.g. Cup Quarterfinal"), { target: { value: "Training" } });
  fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-10" } });
  fireEvent.change(timeInput("Start Time"), { target: { value: "22:15" } });
  fireEvent.change(timeInput("End Time"), { target: { value: "00:15" } });
  fireEvent.click(screen.getByRole("button", { name: "Create Event", exact: true }));

  expect(screen.getByText("The end time must be after the start time on the same day.")).toBeTruthy();
  expect(create).not.toHaveBeenCalled();
});

it("offers editable HH:MM fields and quarter-hour choices for both event types on touch devices", () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  renderForm();

  expect(timeInput("Start Time").type).toBe("text");
  expect(timeInput("End Time").type).toBe("text");
  expect(timeInput("Response Deadline (optional) · Time").type).toBe("text");
  expect(screen.queryByLabelText("Start Time · Choose a quarter-hour time")).not.toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Weekly Training Series" }));
  expect(timeInput("Start Time").type).toBe("text");
  expect(timeInput("End Time").type).toBe("text");
  fireEvent.change(timeInput("Start Time"), { target: { value: "21:37" } });
  expect(timeInput("Start Time").value).toBe("21:37");

  fireEvent.change(screen.getByLabelText("Start Time · Choose a quarter-hour time"), {
    target: { value: "21:45" },
  });
  expect(timeInput("Start Time").value).toBe("21:45");
});

it("preserves an existing multi-day schedule when editing only event details", async () => {
  const legacyEvent = { ...existingEvent, endsAt: "2027-01-11T00:10:00.000Z" };
  vi.spyOn(api, "getEvent").mockResolvedValue({ event: legacyEvent, myRole: "ADMIN" });
  const update = vi.spyOn(api, "updateEvent").mockResolvedValue({ event: legacyEvent });
  renderForm("edit");

  expect((await screen.findByLabelText<HTMLInputElement>("Start Time")).value).toBe("19:10");
  expect(timeInput("End Time").value).toBe("01:10");
  expect(screen.getByText("Saved end date: 2027-01-11")).toBeTruthy();
  fireEvent.change(screen.getByPlaceholderText("e.g. Cup Quarterfinal"), { target: { value: "Updated training" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

  await waitFor(() => expect(update).toHaveBeenCalledOnce());
  const payload = update.mock.calls[0][1];
  expect(payload.title).toBe("Updated training");
  expect(payload).not.toHaveProperty("startsAt");
  expect(payload).not.toHaveProperty("endsAt");
});

it("sends the weekly response deadline in hours when creating a series", async () => {
  const createSeries = vi.spyOn(api, "createSeries").mockResolvedValue({
    series: {
      id: "series",
      teamId: "team",
      title: "Tuesday Practice",
      type: "TRAINING",
      weekday: 2,
      startTime: "19:30",
      endTime: "21:30",
      location: null,
      description: null,
      minParticipants: null,
      responseDeadlineHours: 24,
      validFrom: "2027-01-01",
      validUntil: null,
      timezone: "Europe/Berlin",
    },
    materializedCount: 10,
  });

  try {
    render(
      <MemoryRouter initialEntries={["/teams/team/events/new"]}>
        <Routes>
          <Route path="/teams/:teamId/events/new" element={<EventFormPage mode="create" />} />
          <Route path="/teams/:teamId" element={<h1>Team Dashboard</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Weekly Training Series" }));
    fireEvent.change(screen.getByPlaceholderText("e.g. Tuesday Hall Training"), {
      target: { value: "Tuesday Practice" },
    });
    fireEvent.change(screen.getByRole("spinbutton", {
      name: "Response deadline in hours before start (optional)",
    }), { target: { value: "24" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Weekly Series" }));

    expect(await screen.findByRole("heading", { name: "Team Dashboard" })).toBeTruthy();
    expect(createSeries).toHaveBeenCalledWith("team", expect.objectContaining({
      responseDeadlineHours: 24,
    }));
  } finally {
    createSeries.mockRestore();
  }
});
