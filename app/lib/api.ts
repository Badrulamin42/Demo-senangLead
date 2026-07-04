"use client";

import { getApiBaseUrl } from "./env";

export type Role = "admin" | "manager" | "agent";

export type User = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  phoneVerifiedAt: string | null;
  role: Role;
  active: boolean;
  leadCapacity: number;
  preferences?: {
    theme?: string;
    sidebarTheme?: "auto" | "light" | "dark";
    appointmentReminder?: {
      enabled?: boolean;
      inAppEnabled?: boolean;
      wasapbotEnabled?: boolean;
      minutesBefore?: number | number[];
    };
    [key: string]: unknown;
  };
  assignedCount?: number;
  activeAssigned?: number;
  remainingCapacity?: number;
  loadPercent?: number;
};

export type ClientSummary = {
  clientId: string;
  leadCount: number;
  projectCount: number;
  wonCount: number;
  lastLeadAt: string | null;
};

export type Lead = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  clientId: string | null;
  client?: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    normalizedPhone: string | null;
  } | null;
  clientSummary?: ClientSummary;
  source: string | null;
  status: "new" | "qualified" | "contacted" | "won" | "lost";
  temperature: "hot" | "warm" | "cold";
  estimatedValue: string;
  assignedAgentId: string | null;
  assignedAgent?: User | null;
  whatsappForwardedAt: string | null;
  whatsappForwardedToId: string | null;
  whatsappForwardedTo?: User | null;
  followUpAt: string | null;
  followUpNote: string | null;
  followUpNotifiedAt: string | null;
  projectId: string | null;
  project?: Project | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt?: string;
};

export type LeadClientHistory = {
  client: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    normalizedPhone: string | null;
  } | null;
  summary: {
    leadCount: number;
    projectCount: number;
    wonCount: number;
  };
  leads: Array<{
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    status: Lead["status"];
    source: string | null;
    projectId: string | null;
    projectName: string | null;
    assignedAgentId: string | null;
    assignedAgentName: string | null;
    followUpAt: string | null;
    createdAt: string;
    duplicateOfLeadId: string | null;
  }>;
};

export type ClientListItem = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  normalizedPhone: string | null;
  leadCount: number;
  projectCount: number;
  wonCount: number;
  lastLeadAt: string | null;
};

export type LeadRemark = {
  id: string;
  leadId: string;
  authorId: string;
  author?: User;
  body: string;
  createdAt: string;
  updatedAt: string;
};

export type LeadTimelineEvent = {
  id: string;
  type: "created" | "webhook_created" | "assigned" | "remark" | "status" | "won" | "lost" | "appointment" | "appointment_cleared" | "appointment_done" | "whatsapp" | "temperature" | string;
  title: string;
  description: string | null;
  actorName: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
};

export type DashboardSummary = {
  totalLeads: number;
  openLeads: number;
  hotLeads: number;
  activeAgents: number;
  unassignedLeads: number;
  overdueFollowUps: number;
  staleLeads: number;
  agentLoad: User[];
};

export type WebhookHealthEvent = {
  id: string;
  action: string;
  area: string;
  summary: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
};

export type WebhookHealthSummary = {
  received24h: number;
  failed24h: number;
  status: "healthy" | "attention" | "idle";
  lastWebhook: WebhookHealthEvent | null;
  lastFailure: WebhookHealthEvent | null;
  recentFailures: WebhookHealthEvent[];
  autoReply: {
    enabled: boolean;
    status: "sent" | "failed" | "unknown";
    lastEvent: WebhookHealthEvent | null;
  };
  wasapbot: {
    status: "sent" | "failed" | "unknown";
    lastEvent: WebhookHealthEvent | null;
  };
};

export type WebhookPreview = {
  source: string;
  valid: boolean;
  errors: string[];
  mappedLead: {
    fullName: string | null;
    email: string | null;
    phone: string | null;
    source: string;
    status: Lead["status"];
    temperature: Lead["temperature"];
    estimatedValue: number;
    projectId: string | null;
    metadata: Record<string, unknown>;
  };
  project: {
    matched: boolean;
    wouldCreate: boolean;
    id: string | null;
    name: string | null;
    existingName: string | null;
    value: number;
  };
  temperature: {
    temperature: Lead["temperature"];
    reason: string;
    signals: {
      projectValue: number | null;
      netIncome: number | null;
      spouseNetIncome: number | null;
      householdIncome: number | null;
    };
    settings: Record<string, unknown>;
  };
  autoReply: {
    enabled: boolean;
    message: string | null;
    number: string;
    reason: string;
  };
  rawFields: Record<string, unknown>;
};

export type Project = {
  id: string;
  name: string;
  status: "active" | "inactive";
  progress: number;
  value: string;
  dueDate: string | null;
  leadCount?: number;
};

export type ProjectHealth = Project & {
  leadCount: number;
  wonLeadCount: number;
  wonLeadPercent: number;
};

export type AssignmentPerformance = {
  project: {
    id: string;
    name: string;
    leadCount: number;
    wonLeadCount: number;
    wonRate: number;
  } | null;
  agents: Array<{
    agentId: string;
    agentName?: string;
    agentEmail?: string;
    agentActive?: boolean;
    leadCapacity?: number;
    handled: number;
    active?: number;
    won: number;
    wonRate: number;
  }>;
};

export type AuditLog = {
  id: string;
  action: string;
  area: string;
  category: "system" | "webhook";
  summary: string | null;
  metadata?: Record<string, unknown>;
  actor?: User | null;
  createdAt: string;
};

export type Notification = {
  id: string;
  recipientId: string;
  actorId: string | null;
  actor?: User | null;
  leadId: string | null;
  lead?: Lead | null;
  type: "lead_assigned" | "lead_follow_up_due" | "unassigned_leads_reminder" | "system_alert";
  title: string;
  body: string | null;
  readAt: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
};

export type NotificationReminderRun = {
  id: string;
  type: string;
  status: "sent" | "skipped" | "failed";
  unassignedCount: number;
  recipientNumber: string | null;
  normalizedNumber: string | null;
  messagePreview: string | null;
  error: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
};

export type AnalyticsSummary = {
  winRate: number;
  leadVelocity: number;
  touches: number;
  accounts: number;
  trend: Array<number | { label: string; total: number; won: number }>;
  signals: { label: string; score: number }[];
  range?: {
    preset: string;
    groupBy?: string;
    year?: number;
    startDate: string;
    endDate: string;
    previousStartDate: string;
    previousEndDate: string;
  };
  metrics?: {
    totalLeads: number;
    leadDelta: number;
    winRate: number;
    winRateDelta: number;
    estimatedValue: number;
    estimatedValueDelta: number;
    unassignedLeads: number;
    openLeads: number;
    wonValue: number;
    activeProjects: number;
    inactiveProjects: number;
    activeUsers: number;
  };
  statusBreakdown?: { label: string; value: number }[];
  sourceBreakdown?: { label: string; value: number }[];
  projectBreakdown?: { label: string; value: number }[];
  topProjects?: { id: string; name: string; status: string; leads: number; wonLeads: number; winRate: number; estimatedValue: number }[];
  agentPerformance?: { id: string; name: string; avatarUrl?: string | null; assigned: number; active: number; completed: number; leadCapacity: number; completionRate: number; winRate: number; loadPercent: number; wonValue: number; averageWonValue: number }[];
};

export type WorkspaceSettings = Record<string, Record<string, unknown>>;

export type PaginatedResponse<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type ListParams = {
  page?: number;
  limit?: number;
  search?: string;
  [key: string]: string | number | boolean | null | undefined;
};

export type WasapbotInstance = {
  instance_id: string;
  name?: string;
  phone?: string;
  status?: string;
};

export type WasapbotFetchResponse = {
  status?: string;
  message?: string;
  data?: WasapbotInstance[];
};

const API_URL = getApiBaseUrl();
const TOKEN_KEY = "senanglead-token";
const USER_KEY = "senanglead-user";
const AUTH_REDIRECT_EVENT = "senanglead-auth-redirect";

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const responseCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();

function makeCacheKey(path: string, params?: ListParams) {
  if (!params) return path;
  const query = new URLSearchParams();
  Object.entries(params)
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        query.set(key, String(value));
      }
    });
  const queryString = query.toString();
  return queryString ? `${path}?${queryString}` : path;
}

export function clearApiCache(prefixes?: string[]) {
  if (!prefixes?.length) {
    responseCache.clear();
    inflightRequests.clear();
    return;
  }

  for (const key of responseCache.keys()) {
    if (prefixes.some((prefix) => key.startsWith(prefix))) {
      responseCache.delete(key);
    }
  }

  for (const key of inflightRequests.keys()) {
    if (prefixes.some((prefix) => key.startsWith(prefix))) {
      inflightRequests.delete(key);
    }
  }
}

function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const cachedEntry = responseCache.get(key) as CacheEntry<T> | undefined;
  if (cachedEntry && cachedEntry.expiresAt > now) {
    return Promise.resolve(cachedEntry.value);
  }

  const inflight = inflightRequests.get(key) as Promise<T> | undefined;
  if (inflight) return inflight;

  const promise = loader()
    .then((value) => {
      if (ttlMs > 0) {
        responseCache.set(key, { value, expiresAt: Date.now() + ttlMs });
      }
      return value;
    })
    .finally(() => {
      inflightRequests.delete(key);
    });

  inflightRequests.set(key, promise);
  return promise;
}

async function invalidateAfter<T>(promise: Promise<T>, prefixes: string[]) {
  const result = await promise;
  clearApiCache(prefixes);
  return result;
}

export function getToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): User | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(USER_KEY);
  return raw ? (JSON.parse(raw) as User) : null;
}

export function storeUser(user: User) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function logout() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
  clearApiCache();
}

function decodeTokenPayload(token: string): { exp?: number } | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
    return JSON.parse(window.atob(padded)) as { exp?: number };
  } catch {
    return null;
  }
}

export function isTokenExpired(token = getToken()) {
  if (!token) return true;
  const payload = decodeTokenPayload(token);
  if (!payload?.exp) return false;
  return payload.exp * 1000 <= Date.now();
}

export function hasValidSession() {
  const token = getToken();
  if (!token || isTokenExpired(token)) {
    logout();
    return false;
  }
  return true;
}

export function redirectToLogin(reason = "expired") {
  if (typeof window === "undefined") return;
  const currentPath = `${window.location.pathname}${window.location.search}`;
  logout();
  window.dispatchEvent(new CustomEvent(AUTH_REDIRECT_EVENT, { detail: { reason } }));
  if (window.location.pathname !== "/login") {
    const params = new URLSearchParams({ reason, next: currentPath });
    window.location.replace(`/login?${params.toString()}`);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  await new Promise((resolve) => setTimeout(resolve, 180));
  return mockRequest<T>(path, options);
}

function withQuery(path: string, params: ListParams = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  });
  const queryString = query.toString();
  return queryString ? `${path}?${queryString}` : path;
}

const now = new Date("2026-07-04T09:00:00.000Z");

function iso(daysOffset: number, hour = 9) {
  const date = new Date(now);
  date.setDate(date.getDate() + daysOffset);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

function mockToken() {
  const payload = window.btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 14 }));
  return `mock.${payload}.token`;
}

const mockUsers: User[] = [
  {
    id: "usr-admin",
    name: "Demo Admin",
    email: "demo.admin@senanglead.local",
    phone: "+6012 300 1001",
    phoneVerifiedAt: iso(-45),
    role: "admin",
    active: true,
    leadCapacity: 100,
    assignedCount: 14,
    activeAssigned: 9,
    remainingCapacity: 86,
    loadPercent: 14,
    preferences: { theme: "light", sidebarTheme: "auto", appointmentReminder: { enabled: true, inAppEnabled: true, wasapbotEnabled: true, minutesBefore: [30, 1440] } }
  },
  {
    id: "usr-manager",
    name: "Demo Manager",
    email: "demo.manager@senanglead.local",
    phone: "+6012 300 1002",
    phoneVerifiedAt: iso(-42),
    role: "manager",
    active: true,
    leadCapacity: 80,
    assignedCount: 30,
    activeAssigned: 22,
    remainingCapacity: 50,
    loadPercent: 38
  },
  {
    id: "usr-agent-a",
    name: "Aisyah Rahman",
    email: "aisyah@senanglead.local",
    phone: "+6012 300 1003",
    phoneVerifiedAt: iso(-35),
    role: "agent",
    active: true,
    leadCapacity: 40,
    assignedCount: 24,
    activeAssigned: 18,
    remainingCapacity: 16,
    loadPercent: 60
  },
  {
    id: "usr-agent-b",
    name: "Daniel Tan",
    email: "daniel@senanglead.local",
    phone: "+6012 300 1004",
    phoneVerifiedAt: iso(-31),
    role: "agent",
    active: true,
    leadCapacity: 35,
    assignedCount: 19,
    activeAssigned: 13,
    remainingCapacity: 16,
    loadPercent: 54
  },
  {
    id: "usr-agent-c",
    name: "Nur Iman",
    email: "iman@senanglead.local",
    phone: "+6012 300 1005",
    phoneVerifiedAt: iso(-28),
    role: "agent",
    active: true,
    leadCapacity: 30,
    assignedCount: 9,
    activeAssigned: 6,
    remainingCapacity: 21,
    loadPercent: 30
  }
];

let mockProjects: Project[] = [
  { id: "prj-cyberjaya", name: "Cyberjaya Lake Residences", status: "active", progress: 68, value: "6800000.00", dueDate: "2026-08-31", leadCount: 23 },
  { id: "prj-subang", name: "Subang Jaya Retail Lots", status: "active", progress: 44, value: "3200000.00", dueDate: "2026-09-20", leadCount: 17 },
  { id: "prj-damansara", name: "Damansara Heights Suites", status: "active", progress: 79, value: "9100000.00", dueDate: "2026-10-10", leadCount: 31 },
  { id: "prj-bangi", name: "Bangi Semi-D Launch", status: "inactive", progress: 100, value: "2400000.00", dueDate: "2026-05-30", leadCount: 8 }
];

let mockLeads: Lead[] = [
  ["lead-001", "Farah Abdullah", "farah@example.com", "+6012 888 1001", "Google Form", "new", "hot", "780000.00", "usr-agent-a", "prj-cyberjaya", -1, 10],
  ["lead-002", "Jason Lim", "jason@example.com", "+6012 888 1002", "Facebook Ads", "qualified", "warm", "540000.00", "usr-agent-b", "prj-subang", -2, 14],
  ["lead-003", "Mei Ling", "mei@example.com", "+6012 888 1003", "Website", "contacted", "hot", "920000.00", "usr-agent-a", "prj-damansara", -3, 16],
  ["lead-004", "Arif Hakim", "arif@example.com", "+6012 888 1004", "WhatsApp", "won", "warm", "650000.00", "usr-agent-c", "prj-cyberjaya", -8, -1],
  ["lead-005", "Priya Nair", "priya@example.com", "+6012 888 1005", "Referral", "lost", "cold", "480000.00", "usr-agent-b", "prj-bangi", -12, null],
  ["lead-006", "Haziq Zain", "haziq@example.com", "+6012 888 1006", "PropertyGuru", "new", "hot", "1100000.00", null, "prj-damansara", 0, 11],
  ["lead-007", "Siti Mariam", "siti@example.com", "+6012 888 1007", "Instagram", "qualified", "warm", "590000.00", "usr-agent-c", "prj-subang", -5, 15],
  ["lead-008", "Kevin Wong", "kevin@example.com", "+6012 888 1008", "Walk-in", "contacted", "cold", "430000.00", null, "prj-cyberjaya", -6, 9],
  ["lead-009", "Nurul Ain", "nurul@example.com", "+6012 888 1009", "TikTok Ads", "new", "hot", "1250000.00", "usr-agent-a", "prj-damansara", 0, 17],
  ["lead-010", "Marcus Lee", "marcus@example.com", "+6012 888 1010", "Google Form", "qualified", "hot", "880000.00", "usr-agent-b", "prj-cyberjaya", -1, 13],
  ["lead-011", "Aminah Yusof", "aminah@example.com", "+6012 888 1011", "Facebook Ads", "contacted", "warm", "520000.00", "usr-agent-c", "prj-subang", -4, 10],
  ["lead-012", "Raj Kumar", "raj@example.com", "+6012 888 1012", "Website", "won", "hot", "970000.00", "usr-agent-a", "prj-damansara", -15, null],
  ["lead-013", "Liyana Sofia", "liyana@example.com", "+6012 888 1013", "WhatsApp", "new", "warm", "610000.00", null, "prj-subang", 0, 16],
  ["lead-014", "Benjamin Chong", "benjamin@example.com", "+6012 888 1014", "PropertyGuru", "qualified", "cold", "390000.00", "usr-agent-b", "prj-bangi", -9, 12],
  ["lead-015", "Syafiq Ismail", "syafiq@example.com", "+6012 888 1015", "Referral", "contacted", "hot", "1340000.00", "usr-agent-a", "prj-damansara", -2, 18],
  ["lead-016", "Elaine Teo", "elaine@example.com", "+6012 888 1016", "Instagram", "lost", "warm", "575000.00", "usr-agent-c", "prj-cyberjaya", -18, null],
  ["lead-017", "Zulhilmi Azman", "zulhilmi@example.com", "+6012 888 1017", "Walk-in", "new", "cold", "360000.00", null, "prj-bangi", -1, 9],
  ["lead-018", "Chloe Ng", "chloe@example.com", "+6012 888 1018", "TikTok Ads", "qualified", "hot", "760000.00", "usr-agent-b", "prj-cyberjaya", -3, 14],
  ["lead-019", "Imran Danish", "imran@example.com", "+6012 888 1019", "Website", "contacted", "warm", "690000.00", "usr-agent-c", "prj-subang", -7, 11],
  ["lead-020", "Tan Sri Wei", "sriwei@example.com", "+6012 888 1020", "Google Form", "won", "hot", "1550000.00", "usr-agent-a", "prj-damansara", -22, null],
  ["lead-021", "Mira Hassan", "mira@example.com", "+6012 888 1021", "Facebook Ads", "new", "warm", "705000.00", "usr-agent-c", "prj-cyberjaya", 1, 10],
  ["lead-022", "Ong Kai Jun", "kaijun@example.com", "+6012 888 1022", "PropertyGuru", "qualified", "warm", "615000.00", "usr-agent-b", "prj-subang", -10, 15],
  ["lead-023", "Nadia Farhana", "nadia@example.com", "+6012 888 1023", "WhatsApp", "contacted", "hot", "830000.00", null, "prj-cyberjaya", -2, 12],
  ["lead-024", "Viknesh Rao", "viknesh@example.com", "+6012 888 1024", "Referral", "lost", "cold", "410000.00", "usr-agent-b", "prj-bangi", -26, null],
  ["lead-025", "Sarah Lim", "sarahlim@example.com", "+6012 888 1025", "Instagram", "new", "hot", "1010000.00", "usr-agent-a", "prj-damansara", 2, 16],
  ["lead-026", "Faizal Ramli", "faizal@example.com", "+6012 888 1026", "Website", "qualified", "cold", "455000.00", "usr-agent-c", "prj-subang", -6, 17],
  ["lead-027", "Grace Chan", "grace@example.com", "+6012 888 1027", "Google Form", "won", "warm", "735000.00", "usr-agent-c", "prj-cyberjaya", -30, null],
  ["lead-028", "Hakim Danish", "hakim@example.com", "+6012 888 1028", "TikTok Ads", "contacted", "hot", "1180000.00", null, "prj-damansara", -1, 19]
].map(([id, fullName, email, phone, source, status, temperature, estimatedValue, assignedAgentId, projectId, createdOffset, followHour]) => {
  const client = { id: `client-${id}`, fullName, email, phone, normalizedPhone: phone };
  const assignedAgent = mockUsers.find((user) => user.id === assignedAgentId) ?? null;
  const project = mockProjects.find((item) => item.id === projectId) ?? null;
  return {
    id,
    fullName,
    email,
    phone,
    clientId: client.id,
    client,
    clientSummary: { clientId: client.id, leadCount: 1, projectCount: project ? 1 : 0, wonCount: status === "won" ? 1 : 0, lastLeadAt: iso(Number(createdOffset)) },
    source,
    status,
    temperature,
    estimatedValue,
    assignedAgentId,
    assignedAgent,
    whatsappForwardedAt: assignedAgentId ? iso(Number(createdOffset) + 1) : null,
    whatsappForwardedToId: assignedAgentId,
    whatsappForwardedTo: assignedAgent,
    followUpAt: followHour === null ? null : iso(Number(createdOffset) + 3, Number(followHour)),
    followUpNote: followHour === null ? null : "Confirm preferred unit and financing timeline.",
    followUpNotifiedAt: null,
    projectId,
    project,
    metadata: { campaign: source, budgetRange: estimatedValue },
    createdAt: iso(Number(createdOffset)),
    updatedAt: iso(Number(createdOffset) + 1)
  } as Lead;
});

let mockRemarks: LeadRemark[] = [
  { id: "rem-001", leadId: "lead-001", authorId: "usr-manager", author: mockUsers[1], body: "Interested in lake-facing units. Wants weekend viewing.", createdAt: iso(-1, 12), updatedAt: iso(-1, 12) },
  { id: "rem-002", leadId: "lead-003", authorId: "usr-agent-a", author: mockUsers[2], body: "Requested brochure and loan eligibility estimate.", createdAt: iso(-2, 17), updatedAt: iso(-2, 17) }
];

const mockSettings: WorkspaceSettings = {
  general: { workspaceName: "senangLead", region: "Malaysia", timezone: "Asia/Kuala_Lumpur", defaultLandingPage: "/dashboard", language: "en" },
  webhooks: { googleFormEnabled: true, webhookSecret: "demo-secret", autoCreateProjects: true, duplicateWindowDays: 30 },
  notifications: { unassignedReminderEnabled: true, reminderTime: "09:00", reminderRecipients: "+60123001001", appointmentReminderEnabled: true },
  integrations: { wasapbotEnabled: true, wasapbotAccessToken: "demo-token", wasapbotInstanceId: "demo-instance" },
  leadScoring: { hotMinValue: 750000, warmMinValue: 450000 }
};

const mockAuditLogs: AuditLog[] = [
  { id: "aud-001", action: "lead.created", area: "leads", category: "webhook", summary: "Google Form created Farah Abdullah", actor: mockUsers[0], createdAt: iso(-1, 9), metadata: { source: "Google Form" } },
  { id: "aud-002", action: "lead.assigned", area: "leads", category: "system", summary: "Assigned Mei Ling to Aisyah Rahman", actor: mockUsers[1], createdAt: iso(-2, 11), metadata: { leadId: "lead-003" } },
  { id: "aud-003", action: "settings.updated", area: "settings", category: "system", summary: "Updated Wasapbot integration", actor: mockUsers[0], createdAt: iso(-3, 15), metadata: {} }
];

let mockNotifications: Notification[] = [
  { id: "not-001", recipientId: "usr-admin", actorId: "usr-manager", actor: mockUsers[1], leadId: "lead-006", lead: mockLeads[5], type: "system_alert", title: "Unassigned hot lead", body: "Haziq Zain is waiting for assignment.", readAt: null, createdAt: iso(0, 8), metadata: {} },
  { id: "not-002", recipientId: "usr-agent-a", actorId: "usr-manager", actor: mockUsers[1], leadId: "lead-001", lead: mockLeads[0], type: "lead_follow_up_due", title: "Follow-up due soon", body: "Farah Abdullah has a viewing confirmation due.", readAt: null, createdAt: iso(0, 7), metadata: {} },
  { id: "not-003", recipientId: "usr-admin", actorId: null, actor: null, leadId: null, lead: null, type: "unassigned_leads_reminder", title: "2 unassigned leads", body: "Review assignment queue.", readAt: iso(-1, 18), createdAt: iso(-1, 9), metadata: {} }
];

const mockReminderRuns: NotificationReminderRun[] = [
  { id: "run-001", type: "unassigned_leads", status: "sent", unassignedCount: 2, recipientNumber: "+60123001001", normalizedNumber: "60123001001", messagePreview: "There are 2 unassigned leads requiring attention.", error: null, createdAt: iso(0, 9), metadata: {} }
];

function parseBody<T>(options: RequestInit): T {
  return options.body ? JSON.parse(String(options.body)) as T : {} as T;
}

function paginate<T>(items: T[], params: URLSearchParams): PaginatedResponse<T> {
  const page = Number(params.get("page") ?? 1);
  const limit = Number(params.get("limit") ?? 25);
  const start = (page - 1) * limit;
  return { items: items.slice(start, start + limit), total: items.length, page, limit, totalPages: Math.max(Math.ceil(items.length / limit), 1) };
}

function filterBySearch<T extends Record<string, unknown>>(items: T[], params: URLSearchParams, keys: Array<keyof T>) {
  const search = params.get("search")?.toLowerCase().trim();
  if (!search) return items;
  return items.filter((item) => keys.some((key) => String(item[key] ?? "").toLowerCase().includes(search)));
}

function leadTimeline(lead: Lead): LeadTimelineEvent[] {
  return [
    { id: `${lead.id}-created`, type: "created", title: "Lead created", description: `${lead.source ?? "Manual"} submitted ${lead.fullName}.`, actorName: "senangLead", createdAt: lead.createdAt, metadata: {} },
    ...(lead.assignedAgent ? [{ id: `${lead.id}-assigned`, type: "assigned", title: "Assigned", description: `Assigned to ${lead.assignedAgent.name}.`, actorName: "Demo Manager", createdAt: lead.updatedAt ?? lead.createdAt, metadata: {} }] : []),
    ...(lead.followUpAt ? [{ id: `${lead.id}-appointment`, type: "appointment", title: "Follow-up scheduled", description: lead.followUpNote, actorName: lead.assignedAgent?.name ?? "Demo Admin", createdAt: lead.followUpAt, metadata: {} }] : [])
  ];
}

function clientHistory(lead: Lead): LeadClientHistory {
  return {
    client: lead.client ?? null,
    summary: { leadCount: 1, projectCount: lead.projectId ? 1 : 0, wonCount: lead.status === "won" ? 1 : 0 },
    leads: [{
      id: lead.id,
      fullName: lead.fullName,
      email: lead.email,
      phone: lead.phone,
      status: lead.status,
      source: lead.source,
      projectId: lead.projectId,
      projectName: lead.project?.name ?? null,
      assignedAgentId: lead.assignedAgentId,
      assignedAgentName: lead.assignedAgent?.name ?? null,
      followUpAt: lead.followUpAt,
      createdAt: lead.createdAt,
      duplicateOfLeadId: null
    }]
  };
}

function analyticsSummary(): AnalyticsSummary {
  const won = mockLeads.filter((lead) => lead.status === "won");
  const totalValue = mockLeads.reduce((sum, lead) => sum + Number(lead.estimatedValue), 0);
  return {
    winRate: Math.round((won.length / mockLeads.length) * 100),
    leadVelocity: 18,
    touches: 126,
    accounts: new Set(mockLeads.map((lead) => lead.clientId)).size,
    trend: [
      { label: "Mon", total: 8, won: 1 },
      { label: "Tue", total: 12, won: 2 },
      { label: "Wed", total: 10, won: 1 },
      { label: "Thu", total: 14, won: 3 },
      { label: "Fri", total: 16, won: 4 }
    ],
    signals: [{ label: "Hot inquiries", score: 82 }, { label: "Fast follow-up", score: 74 }, { label: "Project fit", score: 68 }],
    metrics: {
      totalLeads: mockLeads.length,
      leadDelta: 12,
      winRate: Math.round((won.length / mockLeads.length) * 100),
      winRateDelta: 6,
      estimatedValue: totalValue,
      estimatedValueDelta: 14,
      unassignedLeads: mockLeads.filter((lead) => !lead.assignedAgentId).length,
      openLeads: mockLeads.filter((lead) => !["won", "lost"].includes(lead.status)).length,
      wonValue: won.reduce((sum, lead) => sum + Number(lead.estimatedValue), 0),
      activeProjects: mockProjects.filter((project) => project.status === "active").length,
      inactiveProjects: mockProjects.filter((project) => project.status === "inactive").length,
      activeUsers: mockUsers.filter((user) => user.active).length
    },
    statusBreakdown: ["new", "qualified", "contacted", "won", "lost"].map((status) => ({ label: status, value: mockLeads.filter((lead) => lead.status === status).length })),
    sourceBreakdown: Array.from(new Set(mockLeads.map((lead) => lead.source ?? "Unknown"))).map((source) => ({ label: source, value: mockLeads.filter((lead) => lead.source === source).length })),
    projectBreakdown: mockProjects.map((project) => ({ label: project.name, value: mockLeads.filter((lead) => lead.projectId === project.id).length })),
    topProjects: mockProjects.map((project) => {
      const projectLeads = mockLeads.filter((lead) => lead.projectId === project.id);
      const wonLeads = projectLeads.filter((lead) => lead.status === "won").length;
      return { id: project.id, name: project.name, status: project.status, leads: projectLeads.length, wonLeads, winRate: projectLeads.length ? Math.round((wonLeads / projectLeads.length) * 100) : 0, estimatedValue: Number(project.value) };
    }),
    agentPerformance: mockUsers.filter((user) => user.role === "agent").map((user) => ({
      id: user.id,
      name: user.name,
      assigned: user.assignedCount ?? 0,
      active: user.activeAssigned ?? 0,
      completed: mockLeads.filter((lead) => lead.assignedAgentId === user.id && ["won", "lost"].includes(lead.status)).length,
      leadCapacity: user.leadCapacity,
      completionRate: 58,
      winRate: 21,
      loadPercent: user.loadPercent ?? 0,
      wonValue: mockLeads.filter((lead) => lead.assignedAgentId === user.id && lead.status === "won").reduce((sum, lead) => sum + Number(lead.estimatedValue), 0),
      averageWonValue: 650000
    }))
  };
}

function assignmentPerformance(projectId: string): AssignmentPerformance {
  const project = mockProjects.find((item) => item.id === projectId) ?? null;
  const projectLeads = mockLeads.filter((lead) => lead.projectId === projectId);
  const wonLeadCount = projectLeads.filter((lead) => lead.status === "won").length;
  return {
    project: project ? { id: project.id, name: project.name, leadCount: projectLeads.length, wonLeadCount, wonRate: projectLeads.length ? Math.round((wonLeadCount / projectLeads.length) * 100) : 0 } : null,
    agents: mockUsers.filter((user) => user.role === "agent").map((user) => {
      const handled = projectLeads.filter((lead) => lead.assignedAgentId === user.id);
      const won = handled.filter((lead) => lead.status === "won").length;
      return { agentId: user.id, agentName: user.name, agentEmail: user.email, agentActive: user.active, leadCapacity: user.leadCapacity, handled: handled.length, active: handled.filter((lead) => !["won", "lost"].includes(lead.status)).length, won, wonRate: handled.length ? Math.round((won / handled.length) * 100) : 0 };
    })
  };
}

async function mockRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = new URL(path, "http://mock.local");
  const method = (options.method ?? "GET").toUpperCase();
  const parts = url.pathname.split("/").filter(Boolean);

  if (url.pathname === "/auth/login" || url.pathname === "/auth/verify-login-otp") {
    const user = mockUsers[0];
    window.localStorage.setItem(TOKEN_KEY, mockToken());
    window.localStorage.setItem(USER_KEY, JSON.stringify(user));
    return { accessToken: getToken(), user } as T;
  }
  if (url.pathname === "/auth/forgot-password") return { ok: true, phoneMasked: "+60 ******1001", expiresAt: iso(0, 10) } as T;
  if (url.pathname === "/auth/reset-password") return { ok: true } as T;
  if (url.pathname === "/auth/realtime-ticket") return { ticket: "mock-realtime-ticket" } as T;
  if (url.pathname === "/users/me") return (getStoredUser() ?? mockUsers[0]) as T;
  if (url.pathname === "/users/me/preferences" && method === "PATCH") {
    const payload = parseBody<NonNullable<User["preferences"]>>(options);
    const user = getStoredUser() ?? mockUsers[0];
    const nextUser = { ...user, preferences: { ...user.preferences, ...payload } };
    storeUser(nextUser);
    return nextUser as T;
  }
  if (url.pathname === "/dashboard/summary") {
    return {
      totalLeads: mockLeads.length,
      openLeads: mockLeads.filter((lead) => !["won", "lost"].includes(lead.status)).length,
      hotLeads: mockLeads.filter((lead) => lead.temperature === "hot").length,
      activeAgents: mockUsers.filter((user) => user.role === "agent" && user.active).length,
      unassignedLeads: mockLeads.filter((lead) => !lead.assignedAgentId).length,
      overdueFollowUps: 2,
      staleLeads: 3,
      agentLoad: mockUsers.filter((user) => user.role === "agent")
    } as T;
  }
  if (url.pathname === "/dashboard/webhook-health") {
    return {
      received24h: 18,
      failed24h: 1,
      status: "healthy",
      lastWebhook: mockAuditLogs[0],
      lastFailure: null,
      recentFailures: [],
      autoReply: { enabled: true, status: "sent", lastEvent: mockAuditLogs[0] },
      wasapbot: { status: "sent", lastEvent: mockAuditLogs[2] }
    } as T;
  }
  if (url.pathname === "/analytics/summary") return analyticsSummary() as T;
  if (url.pathname === "/leads/recommend-agents") return mockUsers.filter((user) => user.role === "agent" && user.active).sort((a, b) => (a.loadPercent ?? 0) - (b.loadPercent ?? 0)) as T;
  if (url.pathname === "/leads/assignment-performance") return assignmentPerformance(url.searchParams.get("projectId") ?? "") as T;
  if (url.pathname === "/leads/webhook-preview") {
    const body = parseBody<{ payload?: Record<string, unknown>; source?: string }>(options);
    return {
      source: body.source ?? "google_form",
      valid: true,
      errors: [],
      mappedLead: { fullName: "Preview Lead", email: "preview@example.com", phone: "+60128889999", source: body.source ?? "google_form", status: "new", temperature: "hot", estimatedValue: 750000, projectId: "prj-cyberjaya", metadata: body.payload ?? {} },
      project: { matched: true, wouldCreate: false, id: "prj-cyberjaya", name: "Cyberjaya Lake Residences", existingName: "Cyberjaya Lake Residences", value: 750000 },
      temperature: { temperature: "hot", reason: "Project value meets hot threshold.", signals: { projectValue: 750000, netIncome: 9000, spouseNetIncome: null, householdIncome: 9000 }, settings: mockSettings.leadScoring },
      autoReply: { enabled: true, message: "Thanks for your enquiry. Our team will contact you soon.", number: "+60128889999", reason: "Valid phone number" },
      rawFields: body.payload ?? {}
    } as T;
  }
  if (parts[0] === "leads" && parts.length === 1 && method === "GET") {
    let rows = [...mockLeads];
    const status = url.searchParams.get("status");
    const temperature = url.searchParams.get("temperature");
    const valueRange = url.searchParams.get("valueRange");
    const projectId = url.searchParams.get("projectId");
    const whatsapp = url.searchParams.get("whatsapp");
    const assigned = url.searchParams.get("assigned");
    const followUp = url.searchParams.get("followUp");
    const stale = url.searchParams.get("stale");
    const active = url.searchParams.get("active");

    if (status && status !== "all" && status !== "open") rows = rows.filter((lead) => lead.status === status);
    if (status === "open") rows = rows.filter((lead) => !["won", "lost"].includes(lead.status));
    if (temperature && temperature !== "all") rows = rows.filter((lead) => lead.temperature === temperature);
    if (projectId && projectId !== "all") rows = rows.filter((lead) => lead.projectId === projectId);
    if (whatsapp === "sent") rows = rows.filter((lead) => Boolean(lead.whatsappForwardedAt));
    if (whatsapp === "not_sent") rows = rows.filter((lead) => !lead.whatsappForwardedAt);
    if (assigned === "assigned") rows = rows.filter((lead) => Boolean(lead.assignedAgentId));
    if (assigned === "unassigned") rows = rows.filter((lead) => !lead.assignedAgentId);
    if (followUp === "due") rows = rows.filter((lead) => Boolean(lead.followUpAt) && new Date(lead.followUpAt as string) <= new Date(iso(1, 23)));
    if (stale === "true") rows = rows.filter((lead) => !["won", "lost"].includes(lead.status) && new Date(lead.createdAt) <= new Date(iso(-7)));
    if (active === "true") rows = rows.filter((lead) => !["won", "lost"].includes(lead.status));
    if (valueRange && valueRange !== "all") {
      rows = rows.filter((lead) => {
        const value = Number(lead.estimatedValue);
        if (valueRange === "under_250k") return value < 250000;
        if (valueRange === "250k_500k") return value >= 250000 && value < 500000;
        if (valueRange === "500k_1m") return value >= 500000 && value < 1000000;
        if (valueRange === "1m_plus") return value >= 1000000;
        return true;
      });
    }
    rows = filterBySearch(rows, url.searchParams, ["fullName", "email", "phone", "source"]);
    return paginate(rows, url.searchParams) as T;
  }
  if (parts[0] === "leads" && parts.length === 1 && method === "POST") {
    const payload = parseBody<Partial<Lead>>(options);
    const lead: Lead = { ...mockLeads[0], ...payload, id: `lead-${Date.now()}`, status: "new", temperature: "warm", estimatedValue: "0.00", assignedAgentId: null, assignedAgent: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    mockLeads = [lead, ...mockLeads];
    return lead as T;
  }
  if (parts[0] === "leads" && parts[2] === "assign" && method === "POST") {
    const lead = mockLeads.find((item) => item.id === parts[1]);
    const agent = mockUsers.find((user) => user.id === parseBody<{ agentId: string }>(options).agentId) ?? null;
    if (!lead || !agent) throw new Error("Lead or agent not found");
    Object.assign(lead, { assignedAgentId: agent.id, assignedAgent: agent, updatedAt: new Date().toISOString() });
    return lead as T;
  }
  if (parts[0] === "leads" && parts[2] === "remarks") {
    if (method === "GET") return mockRemarks.filter((remark) => remark.leadId === parts[1]) as T;
    if (method === "POST") {
      const remark: LeadRemark = { id: `rem-${Date.now()}`, leadId: parts[1], authorId: "usr-admin", author: mockUsers[0], body: parseBody<{ body: string }>(options).body, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      mockRemarks = [remark, ...mockRemarks];
      return remark as T;
    }
    if (method === "PATCH") {
      const remark = mockRemarks.find((item) => item.id === parts[3]);
      if (!remark) throw new Error("Remark not found");
      remark.body = parseBody<{ body: string }>(options).body;
      remark.updatedAt = new Date().toISOString();
      return remark as T;
    }
  }
  if (parts[0] === "leads" && parts[2] === "client-history") return clientHistory(mockLeads.find((lead) => lead.id === parts[1]) ?? mockLeads[0]) as T;
  if (parts[0] === "leads" && parts[2] === "timeline") return leadTimeline(mockLeads.find((lead) => lead.id === parts[1]) ?? mockLeads[0]) as T;
  if (parts[0] === "leads" && parts.length === 2 && method === "PATCH") {
    const lead = mockLeads.find((item) => item.id === parts[1]);
    if (!lead) throw new Error("Lead not found");
    const payload = parseBody<Partial<Lead>>(options);
    Object.assign(lead, payload, { updatedAt: new Date().toISOString() });
    lead.assignedAgent = mockUsers.find((user) => user.id === lead.assignedAgentId) ?? null;
    lead.project = mockProjects.find((project) => project.id === lead.projectId) ?? null;
    return lead as T;
  }
  if (url.pathname === "/clients") {
    const clients = mockLeads.map<ClientListItem>((lead) => ({ id: lead.clientId ?? lead.id, fullName: lead.fullName, email: lead.email, phone: lead.phone, normalizedPhone: lead.phone, leadCount: 1, projectCount: lead.projectId ? 1 : 0, wonCount: lead.status === "won" ? 1 : 0, lastLeadAt: lead.createdAt }));
    return paginate(filterBySearch(clients, url.searchParams, ["fullName", "email", "phone"]), url.searchParams) as T;
  }
  if (parts[0] === "clients" && parts[2] === "history") return clientHistory(mockLeads.find((lead) => lead.clientId === parts[1]) ?? mockLeads[0]) as T;
  if (url.pathname === "/users" && method === "GET") {
    let rows = filterBySearch(mockUsers, url.searchParams, ["name", "email", "phone"]);
    const role = url.searchParams.get("role");
    const status = url.searchParams.get("status");
    if (role) rows = rows.filter((user) => user.role === role);
    if (status === "active") rows = rows.filter((user) => user.active);
    if (status === "inactive") rows = rows.filter((user) => !user.active);
    return paginate(rows, url.searchParams) as T;
  }
  if (url.pathname === "/users/agents/load") return paginate(filterBySearch(mockUsers.filter((user) => user.role === "agent"), url.searchParams, ["name", "email"]), url.searchParams) as T;
  if (url.pathname === "/users" && method === "POST") {
    const user = { ...parseBody<User>(options), id: `usr-${Date.now()}`, phoneVerifiedAt: null, active: true, assignedCount: 0, activeAssigned: 0, remainingCapacity: 0, loadPercent: 0 };
    mockUsers.push(user);
    return user as T;
  }
  if (parts[0] === "users" && method === "PATCH") {
    const user = mockUsers.find((item) => item.id === parts[1]);
    if (!user) throw new Error("User not found");
    Object.assign(user, parseBody<Partial<User>>(options));
    return user as T;
  }
  if (parts[0] === "users" && method === "DELETE") {
    const user = mockUsers.find((item) => item.id === parts[1]);
    if (user) user.active = false;
    return user as T;
  }
  if (url.pathname === "/projects/summary") return { activeProjects: mockProjects.filter((project) => project.status === "active").length, inactiveProjects: mockProjects.filter((project) => project.status === "inactive").length, totalProjects: mockProjects.length } as T;
  if (url.pathname === "/projects/health") return mockProjects.slice(0, Number(url.searchParams.get("limit") ?? 5)).map((project) => ({ ...project, leadCount: mockLeads.filter((lead) => lead.projectId === project.id).length, wonLeadCount: mockLeads.filter((lead) => lead.projectId === project.id && lead.status === "won").length, wonLeadPercent: 22 })) as T;
  if (url.pathname === "/projects" && method === "GET") {
    let rows = filterBySearch(mockProjects, url.searchParams, ["name"]);
    const status = url.searchParams.get("status");
    if (status) rows = rows.filter((project) => project.status === status);
    return paginate(rows, url.searchParams) as T;
  }
  if (url.pathname === "/projects" && method === "POST") {
    const project = { id: `prj-${Date.now()}`, progress: 0, leadCount: 0, value: "0.00", status: "active", ...parseBody<Partial<Project>>(options) } as Project;
    mockProjects = [project, ...mockProjects];
    return project as T;
  }
  if (parts[0] === "projects" && method === "PATCH") {
    const project = mockProjects.find((item) => item.id === parts[1]);
    if (!project) throw new Error("Project not found");
    Object.assign(project, parseBody<Partial<Project>>(options));
    return project as T;
  }
  if (url.pathname === "/audit-logs/summary") return { eventsToday: 12, protectedActions: 4, systemEvents: 8, webhookEvents: 4 } as T;
  if (url.pathname === "/audit-logs") return paginate(filterBySearch(mockAuditLogs, url.searchParams, ["action", "area", "summary"]), url.searchParams) as T;
  if (url.pathname === "/notifications/summary") return { total: mockNotifications.length, unread: mockNotifications.filter((item) => !item.readAt).length } as T;
  if (url.pathname === "/notifications") return paginate(filterBySearch(mockNotifications, url.searchParams, ["title", "body"]), url.searchParams) as T;
  if (parts[0] === "notifications" && parts[2] === "read") {
    const notification = mockNotifications.find((item) => item.id === parts[1]);
    if (notification) notification.readAt = new Date().toISOString();
    return notification as T;
  }
  if (url.pathname === "/notifications/read-all") {
    mockNotifications = mockNotifications.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() }));
    return { total: mockNotifications.length, unread: 0 } as T;
  }
  if (url.pathname === "/settings") return mockSettings as T;
  if (parts[0] === "settings" && parts.length === 2 && method === "PUT") {
    mockSettings[parts[1]] = parseBody<{ value: Record<string, unknown> }>(options).value;
    return mockSettings[parts[1]] as T;
  }
  if (url.pathname === "/settings/notification-reminder-runs") return mockReminderRuns as T;
  if (url.pathname === "/settings/notification-reminder-runs/test") return { ok: true, message: "Mock reminder sent", run: mockReminderRuns[0] } as T;
  if (url.pathname === "/settings/wasapbot/instances") return { status: "success", message: "Mock instances loaded", data: [{ instance_id: "demo-instance", name: "senangLead Demo", phone: "+60123001001", status: "connected" }] } as T;
  if (url.pathname === "/settings/wasapbot/send" || url.pathname === "/settings/wasapbot/test") return { ok: true, message: "Mock WhatsApp message sent" } as T;

  throw new Error(`Mock endpoint not implemented: ${method} ${url.pathname}`);
}

export type LoginResult = { accessToken: string; user: User } | { requiresOtp: true; email: string; phoneMasked: string; expiresAt: string };

export async function login(email: string, password: string) {
  clearApiCache();
  const result = await request<LoginResult>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password })
  });
  if ("accessToken" in result) {
    window.localStorage.setItem(TOKEN_KEY, result.accessToken);
    window.localStorage.setItem(USER_KEY, JSON.stringify(result.user));
    clearApiCache();
  }
  return result;
}

export async function verifyLoginOtp(email: string, otp: string) {
  clearApiCache();
  const result = await request<{ accessToken: string; user: User }>("/auth/verify-login-otp", {
    method: "POST",
    body: JSON.stringify({ email, otp })
  });
  window.localStorage.setItem(TOKEN_KEY, result.accessToken);
  window.localStorage.setItem(USER_KEY, JSON.stringify(result.user));
  clearApiCache();
  return result;
}

export async function requestPasswordReset(email: string) {
  return request<{ ok: true; phoneMasked?: string; expiresAt?: string }>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email })
  });
}

export async function resetPassword(email: string, otp: string, password: string) {
  return request<{ ok: true }>("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ email, otp, password })
  });
}

function normalizePaginated<T>(data: PaginatedResponse<T> | T[] | null | undefined, params?: ListParams): PaginatedResponse<T> {
  const fallbackPage = Number(params?.page ?? 1);
  const fallbackLimit = Number(params?.limit ?? 25);

  if (Array.isArray(data)) {
    return {
      items: data,
      total: data.length,
      page: fallbackPage,
      limit: fallbackLimit,
      totalPages: Math.max(Math.ceil(data.length / fallbackLimit), 1)
    };
  }

  const items = Array.isArray(data?.items) ? data.items : [];
  const total = Number(data?.total ?? items.length);
  const limit = Number(data?.limit ?? fallbackLimit);

  return {
    items,
    total,
    page: Number(data?.page ?? fallbackPage),
    limit,
    totalPages: Number(data?.totalPages ?? Math.max(Math.ceil(total / limit), 1))
  };
}

export const api = {
  me: () => cached("me", 30_000, () => request<User>("/users/me")),
  updateMyPreferences: (payload: { theme?: string; sidebarTheme?: "auto" | "light" | "dark"; appointmentReminder?: { enabled?: boolean; inAppEnabled?: boolean; wasapbotEnabled?: boolean; minutesBefore?: number | number[] } }) =>
    invalidateAfter(
      request<User>("/users/me/preferences", { method: "PATCH", body: JSON.stringify(payload) }),
      ["me", "settings"]
    ),
  summary: () => cached("dashboard:summary", 15_000, () => request<DashboardSummary>("/dashboard/summary")),
  webhookHealth: () => cached("dashboard:webhook-health", 15_000, () => request<WebhookHealthSummary>("/dashboard/webhook-health")),
  analytics: (params?: ListParams) => cached(`analytics:${makeCacheKey("/analytics/summary", params)}`, 20_000, () => request<AnalyticsSummary>(withQuery("/analytics/summary", params))),
  leads: async (params?: ListParams) =>
    normalizePaginated(
      await cached(`leads:${makeCacheKey("/leads", params)}`, 3_000, () => request<PaginatedResponse<Lead> | Lead[]>(withQuery("/leads", params))),
      params
    ),
  createLead: (payload: { fullName: string; email?: string; phone?: string; source?: string; projectId?: string | null }) =>
    invalidateAfter(
      request<Lead>("/leads", { method: "POST", body: JSON.stringify(payload) }),
      ["dashboard:", "analytics:", "leads:", "agents:", "users:", "lead-client-history:", "lead-timeline:", "clients:", "client-history:"]
    ),
  updateLead: (id: string, payload: Partial<Lead>) =>
    invalidateAfter(
      request<Lead>(`/leads/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
      ["dashboard:", "analytics:", "leads:", "agents:", "users:", "notifications:", "assignment-performance:", "lead-client-history:", "lead-timeline:", "clients:", "client-history:"]
    ),
  leadRemarks: (leadId: string) =>
    cached(`lead-remarks:${leadId}`, 3_000, () => request<LeadRemark[]>(`/leads/${leadId}/remarks`)),
  leadClientHistory: (leadId: string) =>
    cached(`lead-client-history:${leadId}`, 5_000, () => request<LeadClientHistory>(`/leads/${leadId}/client-history`)),
  leadTimeline: (leadId: string) =>
    cached(`lead-timeline:${leadId}`, 3_000, () => request<LeadTimelineEvent[]>(`/leads/${leadId}/timeline`)),
  clients: async (params?: ListParams) =>
    normalizePaginated(
      await cached(`clients:${makeCacheKey("/clients", params)}`, 5_000, () => request<PaginatedResponse<ClientListItem> | ClientListItem[]>(withQuery("/clients", params))),
      params
    ),
  clientHistory: (clientId: string) =>
    cached(`client-history:${clientId}`, 5_000, () => request<LeadClientHistory>(`/clients/${clientId}/history`)),
  createLeadRemark: (leadId: string, body: string) =>
    invalidateAfter(
      request<LeadRemark>(`/leads/${leadId}/remarks`, { method: "POST", body: JSON.stringify({ body }) }),
      [`lead-remarks:${leadId}`, `lead-timeline:${leadId}`, "dashboard:", "audit:"]
    ),
  updateLeadRemark: (leadId: string, remarkId: string, body: string) =>
    invalidateAfter(
      request<LeadRemark>(`/leads/${leadId}/remarks/${remarkId}`, { method: "PATCH", body: JSON.stringify({ body }) }),
      [`lead-remarks:${leadId}`, `lead-timeline:${leadId}`, "audit:"]
    ),
  assignLead: (leadId: string, agentId: string) =>
    invalidateAfter(
      request<Lead>(`/leads/${leadId}/assign`, { method: "POST", body: JSON.stringify({ agentId }) }),
      ["dashboard:", "analytics:", "leads:", "agents:", "users:", "notifications:", "assignment-performance:", "lead-client-history:", "lead-timeline:", "clients:", "client-history:"]
    ),
  unassignLead: (leadId: string) =>
    invalidateAfter(
      request<Lead>(`/leads/${leadId}`, { method: "PATCH", body: JSON.stringify({ assignedAgentId: null }) }),
      ["dashboard:", "analytics:", "leads:", "agents:", "users:", "notifications:", "assignment-performance:", "lead-client-history:", "lead-timeline:", "clients:", "client-history:"]
    ),
  recommendedAgents: () => cached("agents:recommended", 30_000, () => request<User[]>("/leads/recommend-agents")),
  assignmentPerformance: (projectId: string) =>
    cached(
      `assignment-performance:${projectId}`,
      15_000,
      () => request<AssignmentPerformance>(withQuery("/leads/assignment-performance", { projectId }))
    ),
  previewWebhookLead: (payload: unknown, source = "google_form") =>
    request<WebhookPreview>("/leads/webhook-preview", { method: "POST", body: JSON.stringify({ payload, source }) }),
  users: async (params?: ListParams) =>
    normalizePaginated(
      await cached(`users:${makeCacheKey("/users", params)}`, 30_000, () => request<PaginatedResponse<User> | User[]>(withQuery("/users", params))),
      params
    ),
  agentsWithLoad: async (params?: ListParams) =>
    normalizePaginated(
      await cached(`agents:${makeCacheKey("/users/agents/load", params)}`, 30_000, () => request<PaginatedResponse<User> | User[]>(withQuery("/users/agents/load", params))),
      params
    ),
  createUser: (payload: { name: string; email: string; phone?: string | null; password: string; role: Role; leadCapacity: number }) =>
    invalidateAfter(
      request<User>("/users", { method: "POST", body: JSON.stringify(payload) }),
      ["users:", "agents:", "dashboard:", "analytics:"]
    ),
  updateUser: (id: string, payload: Partial<{ name: string; email: string; phone: string | null; password: string; role: Role; active: boolean; leadCapacity: number; managerId: string | null }>) =>
    invalidateAfter(
      request<User>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
      ["users:", "agents:", "me", "dashboard:", "analytics:", "leads:"]
    ),
  deleteUser: (id: string) =>
    invalidateAfter(
      request<User>(`/users/${id}`, { method: "DELETE" }),
      ["users:", "agents:", "dashboard:", "analytics:", "leads:"]
    ),
  projects: async (params?: ListParams) =>
    normalizePaginated(
      await cached(`projects:${makeCacheKey("/projects", params)}`, 30_000, () => request<PaginatedResponse<Project> | Project[]>(withQuery("/projects", params))),
      params
    ),
  projectSummary: () => cached("projects:summary", 30_000, () => request<{ activeProjects: number; inactiveProjects: number; totalProjects: number }>("/projects/summary")),
  projectHealth: (limit = 5) => cached(`projects:health:${limit}`, 30_000, () => request<ProjectHealth[]>(`/projects/health?limit=${limit}`)),
  createProject: (payload: { name: string; value?: number; status?: Project["status"]; dueDate?: string | null }) =>
    invalidateAfter(
      request<Project>("/projects", { method: "POST", body: JSON.stringify(payload) }),
      ["projects:", "dashboard:", "analytics:", "leads:"]
    ),
  updateProject: (id: string, payload: Partial<Project>) =>
    invalidateAfter(
      request<Project>(`/projects/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
      ["projects:", "dashboard:", "analytics:", "leads:"]
    ),
  auditLogs: async (params?: ListParams) =>
    normalizePaginated(
      await cached(`audit:${makeCacheKey("/audit-logs", params)}`, 5_000, () => request<PaginatedResponse<AuditLog> | AuditLog[]>(withQuery("/audit-logs", params))),
      params
    ),
  auditSummary: () => cached("audit:summary", 30_000, () => request<{ eventsToday: number; protectedActions: number; systemEvents: number; webhookEvents: number }>("/audit-logs/summary")),
  notifications: async (params?: ListParams) =>
    normalizePaginated(
      await cached(`notifications:${makeCacheKey("/notifications", params)}`, 5_000, () => request<PaginatedResponse<Notification> | Notification[]>(withQuery("/notifications", params))),
      params
    ),
  notificationSummary: () => cached("notifications:summary", 5_000, () => request<{ total: number; unread: number }>("/notifications/summary")),
  markNotificationRead: (id: string) =>
    invalidateAfter(
      request<Notification>(`/notifications/${id}/read`, { method: "PATCH" }),
      ["notifications:"]
    ),
  markAllNotificationsRead: () =>
    invalidateAfter(
      request<{ total: number; unread: number }>("/notifications/read-all", { method: "PATCH" }),
      ["notifications:"]
    ),
  settings: () => cached("settings", 60_000, () => request<WorkspaceSettings>("/settings")),
  notificationReminderRuns: () => cached("settings:notification-reminder-runs", 10_000, () => request<NotificationReminderRun[]>("/settings/notification-reminder-runs")),
  testNotificationReminder: () =>
    invalidateAfter(
      request<{ ok: boolean; message?: string; run?: NotificationReminderRun }>("/settings/notification-reminder-runs/test", { method: "POST" }),
      ["settings:notification-reminder-runs", "dashboard:", "notifications:"]
    ),
  updateSetting: (key: string, value: Record<string, unknown>) =>
    invalidateAfter(
      request(`/settings/${key}`, { method: "PUT", body: JSON.stringify({ value }) }),
      ["settings", "dashboard:webhook-health"]
    ),
  fetchWasapbotInstances: (accessToken?: string) =>
    cached(
      `settings:wasapbot-instances:${accessToken ? encodeURIComponent(accessToken) : "saved"}`,
      30_000,
      () => request<WasapbotFetchResponse>(accessToken ? `/settings/wasapbot/instances?accessToken=${encodeURIComponent(accessToken)}` : "/settings/wasapbot/instances")
    ),
  sendWasapbotMessage: (payload: { number: string; message: string; leadId?: string }) =>
    invalidateAfter(
      request("/settings/wasapbot/send", { method: "POST", body: JSON.stringify(payload) }),
      ["dashboard:webhook-health", "audit:", "leads:", "lead-timeline:"]
    ),
  sendWasapbotTest: (payload: { number: string; message: string }) =>
    invalidateAfter(
      request("/settings/wasapbot/test", { method: "POST", body: JSON.stringify(payload) }),
      ["dashboard:webhook-health", "audit:"]
    ),
  realtimeTicket: () => request<{ ticket: string }>("/auth/realtime-ticket", { method: "POST" })
};
