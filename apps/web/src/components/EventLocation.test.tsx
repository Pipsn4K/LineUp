import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { EventLocation } from "./EventLocation";

it("opens the full venue in Google Maps search", () => {
  const location = "Müller Sports Hall & Fitness, Court #2";
  render(<EventLocation location={location} />);

  expect(screen.getByText(location)).toBeTruthy();
  const link = screen.getByRole<HTMLAnchorElement>("link", { name: "Google Maps" });
  const url = new URL(link.href);
  expect(url.origin + url.pathname).toBe("https://www.google.com/maps/search/");
  expect(Object.fromEntries(url.searchParams)).toEqual({
    api: "1",
    query: location,
  });
});

it.each([null, "", "   "])("hides the Google Maps link for an empty venue (%j)", (location) => {
  render(<EventLocation location={location} />);

  expect(screen.queryByRole("link", { name: "Google Maps" })).toBeNull();
});
