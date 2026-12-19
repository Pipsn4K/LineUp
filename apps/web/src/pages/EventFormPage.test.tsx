import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, it, vi } from "vitest";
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

function openPicker(field: HTMLElement) {
  fireEvent(field, new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
}

it("initializes empty dependent fields from the start when opened during creation", () => {
  render(
    <MemoryRouter initialEntries={["/teams/team/events/new"]}>
      <Routes>
        <Route path="/teams/:teamId/events/new" element={<EventFormPage mode="create" />} />
      </Routes>
    </MemoryRouter>,
  );

  const startDate = screen.getByLabelText<HTMLInputElement>("Starts · Date");
  const startTime = screen.getByLabelText<HTMLSelectElement>("Starts · Time");
  const endDate = screen.getByLabelText<HTMLInputElement>("Ends · Date");
  const endTime = screen.getByLabelText<HTMLSelectElement>("Ends · Time");
  const deadlineDate = screen.getByLabelText<HTMLInputElement>("Response Deadline (optional) · Date");
  const deadlineTime = screen.getByLabelText<HTMLSelectElement>("Response Deadline (optional) · Time");
  const minimum = screen.getByRole<HTMLInputElement>("spinbutton", { name: "Min. Participants (optional)" });

  for (const field of [minimum, startDate, startTime, endDate, endTime, deadlineDate, deadlineTime]) {
    expect(field.value).toBe("");
  }

  for (const select of [startTime, endTime, deadlineTime]) {
    const times = Array.from(select.options).slice(1).map((option) => option.value);
    expect(times).toHaveLength(96);
    expect(times[0]).toBe("00:00");
    expect(times.at(-1)).toBe("23:45");
    expect(times.every((time) => /:(00|15|30|45)$/.test(time))).toBe(true);
  }

  fireEvent.change(startDate, { target: { value: "2027-01-10" } });
  openPicker(endDate);
  expect(endDate.value).toBe("");

  fireEvent.change(startTime, { target: { value: "19:15" } });
  expect(endDate.value).toBe("");
  expect(deadlineDate.value).toBe("");

  openPicker(endDate);
  expect(endDate.value).toBe("2027-01-10");
  expect(endTime.value).toBe("19:15");
  fireEvent.change(endTime, { target: { value: "20:30" } });

  fireEvent.keyDown(deadlineDate, { key: "ArrowDown", altKey: true });
  expect(deadlineDate.value).toBe("2027-01-10");
  expect(deadlineTime.value).toBe("19:15");

  fireEvent.change(startTime, { target: { value: "19:30" } });
  openPicker(endDate);
  expect(endTime.value).toBe("20:30");
  expect(deadlineTime.value).toBe("19:15");

  fireEvent.change(deadlineTime, { target: { value: "" } });
  expect(deadlineDate.value).toBe("");
  expect(deadlineTime.value).toBe("");
});

it("retains saved times outside the quarter-hour grid when editing", async () => {
  const loadEvent = vi.spyOn(api, "getEvent").mockResolvedValue({
    event: existingEvent,
    myRole: "ADMIN",
  });

  try {
    render(
      <MemoryRouter initialEntries={["/events/event/edit"]}>
        <Routes>
          <Route path="/events/:eventId/edit" element={<EventFormPage mode="edit" />} />
        </Routes>
      </MemoryRouter>,
    );

    const startTime = await screen.findByLabelText<HTMLSelectElement>("Starts · Time");
    const endTime = screen.getByLabelText<HTMLSelectElement>("Ends · Time");
    expect(startTime.value).toBe("19:10");
    expect(endTime.value).toBe("21:10");
    expect(within(startTime).getByRole<HTMLOptionElement>("option", { name: "19:10" }).disabled).toBe(true);

    fireEvent.change(startTime, { target: { value: "19:15" } });
    expect(within(startTime).queryByRole("option", { name: "19:10" })).toBeNull();
  } finally {
    loadEvent.mockRestore();
  }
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
