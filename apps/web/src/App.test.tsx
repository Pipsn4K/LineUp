import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { api, setStoredTokens } from "./lib/api";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  document.documentElement.lang = "en";
});

it("switches the app language from the profile and restores the preference on reload", async () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.spyOn(api, "me").mockResolvedValue({
    user: {
      id: "player",
      displayName: "Alex",
      playerPosition: null,
      email: "alex@example.com",
      createdAt: "2026-01-01T10:00:00.000Z",
    },
  });
  vi.spyOn(api, "getTeams").mockResolvedValue({ teams: [] });
  setStoredTokens("access-token", null);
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
