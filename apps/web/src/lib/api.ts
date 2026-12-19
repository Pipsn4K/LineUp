import type {
  AttendanceStatus,
  CreateEventInput,
  CreateGuestInput,
  CreateInviteInput,
  CreateSeriesInput,
  CreateTeamInput,
  EventType,
  LoginInput,
  PlayerPosition,
  RegisterInput,
  TeamRole,
  UpdateEventInput,
  UpdateMemberInput,
  UpdateProfileInput,
  UpdateSeriesInput,
  UpdateTeamInput,
  UpsertAttendanceInput,
} from "@teamplaner/shared";

export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "/api";

const ACCESS_TOKEN_KEY = "tp_access_token";
const REFRESH_TOKEN_KEY = "tp_refresh_token";

export function getStoredTokens() {
  return {
    accessToken: localStorage.getItem(ACCESS_TOKEN_KEY),
    refreshToken: localStorage.getItem(REFRESH_TOKEN_KEY),
  };
}

export function setStoredTokens(accessToken: string | null, refreshToken?: string | null) {
  if (accessToken) {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  } else {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
  }
  if (refreshToken !== undefined) {
    if (refreshToken) {
      localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    } else {
      localStorage.removeItem(REFRESH_TOKEN_KEY);
    }
  }
}

export interface SeriesOccurrenceConflict {
  id: string;
  title: string;
  startsAt: string;
  suggestedWeek: string | null;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly conflicts?: SeriesOccurrenceConflict[]
  ) {
    super(message);
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const { refreshToken } = getStoredTokens();
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      });
      if (!res.ok) {
        setStoredTokens(null, null);
        return null;
      }
      const data = (await res.json()) as { accessToken: string; refreshToken?: string };
      setStoredTokens(data.accessToken, data.refreshToken ?? refreshToken);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

async function apiRequest(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {}
): Promise<Response> {
  const { skipAuth, headers, ...rest } = options;
  const { accessToken } = getStoredTokens();

  const makeHeaders = (token: string | null) => {
    const h = new Headers(headers);
    if (rest.body && !h.has("Content-Type")) {
      h.set("Content-Type", "application/json");
    }
    if (!skipAuth && token) {
      h.set("Authorization", `Bearer ${token}`);
    }
    return h;
  };

  let res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    credentials: "include",
    headers: makeHeaders(accessToken),
  });

  if (res.status === 401 && !skipAuth) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      res = await fetch(`${API_BASE}${path}`, {
        ...rest,
        credentials: "include",
        headers: makeHeaders(newToken),
      });
    }
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let conflicts: SeriesOccurrenceConflict[] | undefined;
    try {
      const errBody = (await res.json()) as { error?: string; conflicts?: SeriesOccurrenceConflict[] };
      if (res.status === 409 && Array.isArray(errBody.conflicts)) conflicts = errBody.conflicts;
      if (errBody.error) message = errBody.error;
    } catch {
      // ignore non-json error bodies
    }
    throw new ApiError(res.status, message, conflicts);
  }

  return res;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {}
): Promise<T> {
  const res = await apiRequest(path, options);
  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export interface UserDTO {
  id: string;
  email: string;
  displayName: string;
  playerPosition: PlayerPosition | null;
  createdAt: string;
}

export interface TeamSummaryDTO {
  id: string;
  name: string;
  sport: string;
  role: TeamRole;
  memberCount: number;
  hasLogo?: boolean;
  createdAt: string;
  nextEvent?: {
    id: string;
    title: string;
    type: EventType;
    startsAt: string;
  } | null;
}

export interface TeamMemberDTO {
  id: string;
  userId: string;
  displayName: string;
  role: TeamRole;
  isTrainer: boolean;
  joinedAt: string;
}

export interface InviteDTO {
  id: string;
  teamId: string;
  token: string;
  expiresAt: string | null;
  maxUses: number | null;
  usesCount: number;
  revokedAt: string | null;
  createdAt: string;
  valid: boolean;
  reason?: string;
  createdBy?: { id: string; displayName: string };
}

export interface InvitePreviewDTO {
  token: string;
  teamId: string;
  teamName: string;
  sport: string;
  memberCount: number;
  expiresAt: string | null;
  valid: boolean;
  reason: string | null;
}

export interface EventSummaryDTO {
  id: string;
  teamId: string;
  seriesId: string | null;
  type: EventType;
  title: string;
  startsAt: string;
  endsAt: string;
  location: string | null;
  description: string | null;
  responseDeadline: string | null;
  allowsLateResponses: boolean;
  minParticipants: number | null;
  cancelled: boolean;
  counts: {
    yes: number;
    no: number;
    maybe: number;
    open: number;
    guests: number;
    totalConfirmed: number;
    memberCount: number;
  };
  belowMinParticipants: boolean;
  myAttendance: {
    status: AttendanceStatus;
    comment: string | null;
    updatedAt: string;
    isLate: boolean;
  } | null;
}

export interface EventDetailDTO {
  cancelledBySeriesEnd?: boolean;
  id: string;
  teamId: string;
  seriesId: string | null;
  type: EventType;
  title: string;
  startsAt: string;
  endsAt: string;
  location: string | null;
  description: string | null;
  responseDeadline: string | null;
  allowsLateResponses: boolean;
  minParticipants: number | null;
  cancelled: boolean;
  team: { id: string; name: string; sport: string };
  series: {
    id: string;
    title: string;
    weekday: number;
    startTime: string;
    endTime: string;
    validFrom: string;
    validUntil: string | null;
  } | null;
}

interface AttendanceMemberDTO {
  userId: string;
  displayName: string;
  playerPosition: PlayerPosition | null;
}

export interface AttendanceParticipantDTO extends AttendanceMemberDTO {
  status: AttendanceStatus;
  comment: string | null;
  updatedAt: string;
  isLate: boolean;
}

export interface GuestPlayerDTO {
  id: string;
  eventId: string;
  name: string;
  note: string | null;
  addedById: string;
  addedByName: string;
  createdAt: string;
}

export interface AttendanceOverviewDTO {
  yes: AttendanceParticipantDTO[];
  maybe: AttendanceParticipantDTO[];
  no: AttendanceParticipantDTO[];
  open: Array<AttendanceMemberDTO & { role: TeamRole }>;
  guests: GuestPlayerDTO[];
  counts: {
    yes: number;
    maybe: number;
    no: number;
    open: number;
    guests: number;
    totalConfirmed: number;
    memberCount: number;
  };
}

export interface EventSeriesDTO {
  id: string;
  teamId: string;
  title: string;
  type: EventType;
  weekday: number;
  startTime: string;
  endTime: string;
  location: string | null;
  description: string | null;
  minParticipants: number | null;
  responseDeadlineHours: number | null;
  validFrom: string;
  validUntil: string | null;
  timezone: string;
}

export const api = {
  register: (input: RegisterInput) =>
    apiFetch<{ user: UserDTO; accessToken: string; refreshToken: string }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
      skipAuth: true,
    }),
  login: (input: LoginInput) =>
    apiFetch<{ user: UserDTO; accessToken: string; refreshToken: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
      skipAuth: true,
    }),
  logout: () => {
    const { refreshToken } = getStoredTokens();
    return apiFetch<{ ok: boolean }>("/auth/logout", {
      method: "POST",
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    });
  },
  me: () => apiFetch<{ user: UserDTO }>("/me"),
  updateProfile: (input: UpdateProfileInput) =>
    apiFetch<{ user: UserDTO }>("/me", {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiFetch<{ ok: boolean }>("/me/password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  getTeams: () => apiFetch<{ teams: TeamSummaryDTO[] }>("/teams"),
  createTeam: (input: CreateTeamInput) =>
    apiFetch<{ team: TeamSummaryDTO }>("/teams", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  getTeam: (teamId: string) => apiFetch<{ team: TeamSummaryDTO }>(`/teams/${teamId}`),
  updateTeam: (teamId: string, input: UpdateTeamInput) =>
    apiFetch<{ team: TeamSummaryDTO }>(`/teams/${teamId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteTeam: (teamId: string) =>
    apiFetch<{ ok: boolean }>(`/teams/${teamId}`, { method: "DELETE" }),
  getTeamLogo: async (teamId: string, signal: AbortSignal) =>
    (await apiRequest(`/teams/${teamId}/logo`, { signal })).blob(),
  uploadTeamLogo: (teamId: string, file: File, contentType: string) =>
    apiFetch<void>(`/teams/${teamId}/logo`, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: file,
    }),
  removeTeamLogo: (teamId: string) =>
    apiFetch<void>(`/teams/${teamId}/logo`, { method: "DELETE" }),

  getMembers: (teamId: string) =>
    apiFetch<{ members: TeamMemberDTO[] }>(`/teams/${teamId}/members`),
  updateMember: (teamId: string, userId: string, input: UpdateMemberInput) =>
    apiFetch<{ member: TeamMemberDTO }>(`/teams/${teamId}/members/${userId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  removeMember: (teamId: string, userId: string) =>
    apiFetch<{ ok: boolean }>(`/teams/${teamId}/members/${userId}`, {
      method: "DELETE",
    }),

  getInvites: (teamId: string) =>
    apiFetch<{ invites: InviteDTO[] }>(`/teams/${teamId}/invites`),
  createInvite: (teamId: string, input: CreateInviteInput) =>
    apiFetch<{ invite: InviteDTO }>(`/teams/${teamId}/invites`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  revokeInvite: (teamId: string, inviteId: string) =>
    apiFetch<{ invite: InviteDTO }>(`/teams/${teamId}/invites/${inviteId}`, {
      method: "DELETE",
    }),
  previewInvite: (token: string) =>
    apiFetch<{ invite: InvitePreviewDTO }>(`/invites/${token}`, { skipAuth: true }),
  acceptInvite: (token: string) =>
    apiFetch<{ team: { id: string; name: string; sport: string; role: TeamRole }; alreadyMember: boolean }>(
      `/invites/${token}/accept`,
      { method: "POST" }
    ),

  getTeamEvents: (teamId: string, includePast = false) =>
    apiFetch<{ events: EventSummaryDTO[] }>(
      `/teams/${teamId}/events?includePast=${includePast ? "true" : "false"}`
    ),
  createEvent: (teamId: string, input: CreateEventInput) =>
    apiFetch<{ event: EventDetailDTO }>(`/teams/${teamId}/events`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  getEvent: (eventId: string) =>
    apiFetch<{ event: EventDetailDTO; myRole: TeamRole }>(`/events/${eventId}`),
  updateEvent: (eventId: string, input: UpdateEventInput) =>
    apiFetch<{ event: EventDetailDTO }>(`/events/${eventId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  cancelEvent: (eventId: string, cancelled?: boolean) =>
    apiFetch<{ event: EventDetailDTO }>(`/events/${eventId}/cancel`, {
      method: "POST",
      body: JSON.stringify(cancelled !== undefined ? { cancelled } : {}),
    }),

  getTeamSeries: (teamId: string) =>
    apiFetch<{ series: EventSeriesDTO[] }>(`/teams/${teamId}/series`),
  createSeries: (teamId: string, input: CreateSeriesInput) =>
    apiFetch<{ series: EventSeriesDTO; materializedCount: number }>(`/teams/${teamId}/series`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  updateSeries: (seriesId: string, input: UpdateSeriesInput) =>
    apiFetch<{ series: EventSeriesDTO }>(`/series/${seriesId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),

  upsertAttendance: (eventId: string, input: UpsertAttendanceInput) =>
    apiFetch<{ attendance: { status: AttendanceStatus; comment: string | null } }>(
      `/events/${eventId}/attendance`,
      {
        method: "PUT",
        body: JSON.stringify(input),
      }
    ),
  getAttendance: (eventId: string) =>
    apiFetch<AttendanceOverviewDTO>(`/events/${eventId}/attendance`),
  addGuest: (eventId: string, input: CreateGuestInput) =>
    apiFetch<{ guest: GuestPlayerDTO }>(`/events/${eventId}/guests`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  removeGuest: (eventId: string, guestId: string) =>
    apiFetch<{ ok: boolean }>(`/events/${eventId}/guests/${guestId}`, {
      method: "DELETE",
    }),
};
