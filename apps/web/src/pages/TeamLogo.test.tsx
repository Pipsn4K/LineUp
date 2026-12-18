import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TeamDashboardPage } from "./TeamDashboardPage";
import { TeamManagePage } from "./TeamManagePage";
import { TeamsPage } from "./TeamsPage";

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: { id: "player" } }),
}));

function renderTeamRoutes(
  role: "ADMIN" | "MEMBER",
  { path = "/teams/test-team/manage", hasLogo = false } = {}
) {
  const team = {
    id: "test-team",
    name: "VC Smash",
    sport: "volleyball",
    createdAt: "2026-01-01T10:00:00.000Z",
    role,
    memberCount: 1,
  };
  const fetchApi = vi.fn(async (url: string, options?: RequestInit) => {
    const path = new URL(url, "http://localhost").pathname;
    switch (path) {
      case "/api/teams":
        return Response.json({ teams: [{ ...team, hasLogo }] });
      case "/api/teams/test-team":
        return Response.json({ team: { ...team, hasLogo } });
      case "/api/teams/test-team/events":
        return Response.json({ events: [] });
      case "/api/teams/test-team/members":
        return Response.json({ members: [] });
      case "/api/teams/test-team/invites":
        return Response.json({ invites: [] });
      case "/api/teams/test-team/logo":
        if (options?.method === "PUT") {
          expect(new Headers(options.headers).get("Content-Type")).toBe("image/png");
          expect(options.body).toBeInstanceOf(File);
          hasLogo = true;
          return new Response(null, { status: 204 });
        }
        if (options?.method === "DELETE") {
          hasLogo = false;
          return new Response(null, { status: 204 });
        }
        return new Response("PNG", { headers: { "Content-Type": "image/png" } });
      default:
        throw new Error(`Unexpected request: ${url}`);
    }
  });
  vi.stubGlobal("fetch", fetchApi);
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = () => "blob:http://localhost/team-logo";
    static revokeObjectURL = () => {};
  });

  const { container } = render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/teams" element={<TeamsPage />} />
        <Route path="/teams/:teamId" element={<TeamDashboardPage />} />
        <Route path="/teams/:teamId/manage" element={<TeamManagePage />} />
      </Routes>
    </MemoryRouter>
  );
  return { container, fetchApi };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Team logo settings", () => {
  it("shows a saved logo and lets the admin remove it", async () => {
    const { fetchApi } = renderTeamRoutes("ADMIN");
    const file = new File(["example"], "logo.png");
    const input = await screen.findByLabelText("Team logo");
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Upload Logo" }));

    expect(await screen.findByRole("img", { name: "Current team logo" })).toBeTruthy();
    expect(fetchApi).toHaveBeenCalledWith(
      expect.stringMatching(/\/teams\/test-team\/logo$/),
      expect.objectContaining({ method: "PUT", body: file })
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove Logo" }));
    await waitFor(() => expect(screen.queryByRole("img", { name: "Current team logo" })).toBeNull());
    expect(screen.queryByRole("button", { name: "Remove Logo" })).toBeNull();
  });

  it("does not show upload controls to members", async () => {
    renderTeamRoutes("MEMBER");
    await screen.findByRole("heading", { name: "Team Members" });
    expect(screen.queryByLabelText("Team logo")).toBeNull();
  });

  it("shows a team logo to a member on the team list and dashboard", async () => {
    const { container } = renderTeamRoutes("MEMBER", { path: "/teams", hasLogo: true });
    const teamLink = await screen.findByRole("link", { name: /VC Smash/ });
    await waitFor(() => expect(teamLink.querySelector("img")?.getAttribute("src")).toContain("blob:"));

    fireEvent.click(teamLink);

    await screen.findByRole("heading", { name: "VC Smash", level: 1 });
    await waitFor(() => expect(container.querySelector("img")?.getAttribute("src")).toContain("blob:"));
  });
});
