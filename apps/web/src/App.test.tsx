import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { api, setStoredTokens, type TeamSummaryDTO, type UserDTO } from "./lib/api";

const user: UserDTO = {
  id: "player",
  displayName: "Alex",
  playerPosition: null,
  email: "alex@example.com",
  createdAt: "2026-01-01T10:00:00.000Z",
};

const team: TeamSummaryDTO = {
  id: "team-1",
  name: "Morning Setters",
  sport: "Volleyball",
  role: "MEMBER",
  memberCount: 6,
  createdAt: "2026-01-01T10:00:00.000Z",
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  document.documentElement.lang = "en";
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

function mockSession() {
  vi.spyOn(api, "me").mockResolvedValue({ user });
  setStoredTokens("access-token", null);
}

it("opens the only team on launch and allows returning to all teams", async () => {
  mockSession();
  vi.spyOn(api, "getTeams").mockResolvedValue({ teams: [team] });
  vi.spyOn(api, "getTeam").mockResolvedValue({ team });
  vi.spyOn(api, "getTeamEvents").mockResolvedValue({ events: [] });

  render(<App />);

  await screen.findByRole("heading", { level: 1, name: team.name });
  expect(window.location.pathname).toBe(`/teams/${team.id}`);

  fireEvent.click(screen.getByRole("link", { name: "All Teams" }));

  await screen.findByRole("heading", { level: 2, name: team.name });
  expect(window.location.pathname).toBe("/teams");
});

it("keeps the explicit team overview destination after login", async () => {
  vi.spyOn(api, "login").mockResolvedValue({ user, accessToken: "access-token", refreshToken: "refresh-token" });
  vi.spyOn(api, "getTeams").mockResolvedValue({ teams: [team] });
  window.history.replaceState(null, "", "/teams");

  render(<App />);

  const email = await screen.findByPlaceholderText("lena@volleyball.local");
  fireEvent.change(email, { target: { value: user.email } });
  fireEvent.change(screen.getByPlaceholderText("Your password"), { target: { value: "password" } });
  fireEvent.click(screen.getByRole("button", { name: "Log in" }));

  await screen.findByRole("heading", { level: 2, name: team.name });
  expect(window.location.pathname).toBe("/teams");
});

it.each([
  { count: 0, teams: [] },
  { count: 2, teams: [team, { ...team, id: "team-2", name: "Evening Setters" }] },
])("shows the team overview when there are $count teams on launch", async ({ teams }) => {
  mockSession();
  vi.spyOn(api, "getTeams").mockResolvedValue({ teams });

  render(<App />);

  await screen.findByRole("heading", { level: 1, name: "My Teams" });
  const headings = teams.length ? teams.map((team) => team.name) : ["No teams yet"];
  for (const name of headings) {
    await screen.findByRole("heading", { level: 2, name });
  }
  expect(window.location.pathname).toBe("/");
});

it("switches the app language from the profile and restores the preference on reload", async () => {
  mockSession();
  vi.spyOn(api, "getTeams").mockResolvedValue({ teams: [] });
  window.history.replaceState(null, "", "/profile");

  const app = render(<App />);
  const language = await screen.findByRole<HTMLSelectElement>("combobox", { name: "Language" });
  expect(language.value).toBe("en");
  expect(screen.getByRole("heading", { name: "My Profile" })).toBeTruthy();

  fireEvent.change(language, { target: { value: "de" } });
  expect(screen.getByRole("heading", { name: "Mein Profil" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Abmelden" })).toBeTruthy();
  expect(document.documentElement.lang).toBe("de");

  fireEvent.click(screen.getByRole("link", { name: "Teams" }));
  expect(await screen.findByRole("heading", { name: "Meine Teams" })).toBeTruthy();

  app.unmount();
  window.history.replaceState(null, "", "/profile");
  render(<App />);
  const savedLanguage = await screen.findByRole<HTMLSelectElement>("combobox", { name: "Sprache" });
  expect(savedLanguage.value).toBe("de");

  fireEvent.change(savedLanguage, { target: { value: "en" } });
  expect(screen.getByRole("heading", { name: "My Profile" })).toBeTruthy();
  expect(document.documentElement.lang).toBe("en");
  expect(localStorage.getItem("tp_language")).toBe("en");
});
