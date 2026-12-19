import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InstallApp } from "./InstallApp";

const matchMedia = vi.fn();

beforeEach(() => {
  matchMedia.mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal("matchMedia", matchMedia);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("InstallApp", () => {
  it("uses the browser prompt and hides the install control when accepted", async () => {
    render(<InstallApp />);
    const prompt = vi.fn().mockResolvedValue({ outcome: "accepted" });
    const installEvent = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt });

    act(() => { window.dispatchEvent(installEvent); });
    expect(installEvent.defaultPrevented).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Install app" }));

    expect(prompt).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Install app" })).toBeNull());
  });

  it("shows browser instructions when the native prompt is unavailable", () => {
    vi.stubGlobal("isSecureContext", true);
    render(<InstallApp />);

    const button = screen.getByRole("button", { name: "Install app" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/browser menu/).hidden).toBe(false);
  });

  it("omits the install control in standalone mode", () => {
    matchMedia.mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    render(<InstallApp />);

    expect(screen.queryByRole("button", { name: "Install app" })).toBeNull();
  });
});
