import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TeamRole } from "@teamplaner/shared";
import { api, type TeamMemberDTO } from "../lib/api";
import { TeamManagePage } from "./TeamManagePage";

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: { id: "player" } }),
}));

const player: TeamMemberDTO = {
  id: "membership",
  userId: "player",
  displayName: "Marco",
  role: "MEMBER",
  isTrainer: false,
  joinedAt: "2026-01-01T10:00:00.000Z",
};

function renderMembers(role: TeamRole, isTrainer: boolean) {
  vi.spyOn(api, "getTeam").mockResolvedValue({
    team: {
      id: "team",
      name: "VC Smash",
      sport: "volleyball",
      role,
      memberCount: 1,
      createdAt: player.joinedAt,
    },
  });
  const member = { ...player, isTrainer };
  const getMembers = vi.spyOn(api, "getMembers").mockResolvedValue({ members: [member] });
  vi.spyOn(api, "getInvites").mockResolvedValue({ invites: [] });

  render(
    <MemoryRouter initialEntries={["/teams/team/manage"]}>
      <Routes>
        <Route path="/teams/:teamId/manage" element={<TeamManagePage />} />
      </Routes>
    </MemoryRouter>
  );
  return getMembers;
}

afterEach(() => vi.restoreAllMocks());

describe("Trainer label in the team member list", () => {
  it("lets an admin assign the label and shows it immediately after the name", async () => {
    const getMembers = renderMembers("ADMIN", false);
    const assign = await screen.findByRole("button", { name: "Make Trainer" });
    const member = { ...player, isTrainer: true };
    const updateMember = vi.spyOn(api, "updateMember").mockResolvedValue({ member });
    getMembers.mockResolvedValue({ members: [member] });

    fireEvent.click(assign);

    const row = await screen.findByRole("listitem");
    const label = await within(row).findByText("Trainer");
    expect(updateMember).toHaveBeenCalledWith("team", "player", { isTrainer: true });
    expect(label.previousElementSibling).toBe(within(row).getByText("Marco"));
    expect(within(row).getByText("Member")).toBeTruthy();
  });

  it("shows a trainer without admin rights the label without assignment controls", async () => {
    renderMembers("MEMBER", true);
    const row = await screen.findByRole("listitem");
    expect(within(row).getByText("Trainer")).toBeTruthy();
    expect(within(row).queryByRole("button", { name: /trainer/i })).toBeNull();
  });
});
