import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { EventLocation } from "./EventLocation";

it("uses the full venue as the Google Maps navigation destination", () => {
  const location = "Müller Sports Hall & Fitness, Court #2";
  render(<EventLocation location={location} />);

  expect(screen.getByText(location)).toBeTruthy();
  const link = screen.getByRole<HTMLAnchorElement>("link", { name: "Google Maps" });
  const url = new URL(link.href);
  expect(url.origin + url.pathname).toBe("https://www.google.com/maps/dir/");
  expect(Object.fromEntries(url.searchParams)).toEqual({
    api: "1",
    destination: location,
    dir_action: "navigate",
  });
});

it.each([null, "", "   "])("hides navigation for an empty venue (%j)", (location) => {
  render(<EventLocation location={location} />);

  expect(screen.queryByRole("link", { name: "Google Maps" })).toBeNull();
});
