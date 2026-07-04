"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bot,
  CalendarDays,
  CheckCircle2,
  ChartNoAxesCombined,
  CircleDollarSign,
  ExternalLink,
  FolderKanban,
  Info,
  ShieldCheck,
  TimerReset,
  Trophy,
  UsersRound,
  Zap
} from "lucide-react";
import Link from "next/link";
import { AppShell } from "../components/app-shell";
import { CompactMetricPill, CompactMetricRail, MetricCard, SectionCard } from "../components/crm-widgets";
import { FilterSelect, SearchControl, TableToolbar } from "../components/table-controls";
import { TablePagination } from "../components/table-pagination";
import { WhatsAppIcon } from "../components/whatsapp-icon";
import { api, getStoredUser, type AnalyticsSummary, type DashboardSummary, type Lead, type ProjectHealth, type Role, type User, type WebhookHealthSummary } from "../lib/api";
import { leadFocusHref } from "../lib/lead-links";
import { useToast } from "../lib/toast";
import { useDebouncedValue } from "../lib/use-debounced-value";
import { buildLeadWhatsappUrl, defaultWhatsappPreMessageTemplate } from "../lib/whatsapp";
import { formatCompactMoney, formatMoney, formatWorkspaceDateTime, useWorkspaceSettings, type GeneralSettings } from "../lib/workspace-settings";

type IntegrationSettings = {
  whatsappPreMessageTemplate: string;
};

const defaultIntegrationSettings: IntegrationSettings = {
  whatsappPreMessageTemplate: defaultWhatsappPreMessageTemplate
};

function mergeIntegrationSettings(value: Record<string, unknown> | undefined | null): IntegrationSettings {
  return {
    ...defaultIntegrationSettings,
    ...(value ?? {}),
    whatsappPreMessageTemplate: String(value?.whatsappPreMessageTemplate ?? defaultIntegrationSettings.whatsappPreMessageTemplate)
  };
}

function AgentWhatsappButton({ lead, template, general }: { lead: Lead; template: string; general: { currency: string; language: string } }) {
  const whatsappUrl = buildLeadWhatsappUrl(lead, template, general);

  if (!whatsappUrl) {
    return (
      <button type="button" className="btn btn-ghost btn-xs text-base-content/30" disabled title="Lead has no WhatsApp number">
        <WhatsAppIcon size={17} />
        No WhatsApp
      </button>
    );
  }

  return (
    <a className="btn btn-ghost btn-xs text-success hover:bg-success/10" href={whatsappUrl} target="_blank" rel="noreferrer">
      <WhatsAppIcon size={17} />
      WhatsApp
      <ExternalLink size={12} />
    </a>
  );
}

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dashboardTrendLabel(value: string, fallback: number) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(fallback + 1);
  return String(date.getDate());
}

function dashboardPeriodChange(current: number, previous: number) {
  if (!previous && !current) return 0;
  if (!previous) return 100;
  return Math.round(((current - previous) / previous) * 100);
}

function getLeadProjectValue(lead: Lead) {
  return Number(lead.project?.value ?? 0);
}

function leadStatusLabel(status: Lead["status"]) {
  if (status === "contacted") return "Accepted";
  if (status === "qualified") return "Qualified";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function temperatureBadgeClass(temperature: Lead["temperature"]) {
  if (temperature === "hot") return "badge-error";
  if (temperature === "warm") return "badge-warning";
  return "badge-info";
}

function shortDateLabel(value: string | null | undefined, general: GeneralSettings) {
  return value ? formatWorkspaceDateTime(value, general) : "No follow-up";
}

function leadNeedsAttentionScore(lead: Lead) {
  const now = Date.now();
  const followUpAt = lead.followUpAt ? new Date(lead.followUpAt).getTime() : 0;
  const updatedAt = lead.updatedAt ? new Date(lead.updatedAt).getTime() : new Date(lead.createdAt).getTime();
  const hoursSinceUpdate = Number.isFinite(updatedAt) ? (now - updatedAt) / 36e5 : 0;
  let score = 0;

  if (lead.temperature === "hot") score += 60;
  if (lead.temperature === "warm") score += 30;
  if (followUpAt && followUpAt <= now) score += 55;
  if (lead.status === "new") score += 45;
  if (lead.status === "qualified") score += 25;
  if (lead.status === "contacted") score += 10;
  if (hoursSinceUpdate >= 24) score += 20;
  score += Math.min(getLeadProjectValue(lead) / 1000, 25);

  return score;
}

function healthBadgeClass(status?: string) {
  if (status === "healthy" || status === "sent") return "badge-success";
  if (status === "attention" || status === "failed") return "badge-error";
  return "badge-ghost";
}

function eventTime(event: { createdAt: string } | null | undefined, general: GeneralSettings) {
  return event ? formatWorkspaceDateTime(event.createdAt, general) : "No activity";
}

function payloadPreview(event: { metadata?: Record<string, unknown>; summary: string | null } | null) {
  if (!event) return "No failed payloads recorded.";
  const value = event.metadata?.newValue ?? event.metadata?.error ?? event.summary ?? "-";
  return typeof value === "string" ? value : JSON.stringify(value).slice(0, 220);
}

const assignmentReadinessTooltip = "Shows the recommended agent with the lowest current load. Formula: active assigned leads divided by lead capacity, multiplied by 100. Active leads are New, Qualified, or Contacted leads.";

export default function DashboardPage() {
  const general = useWorkspaceSettings();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [webhookHealth, setWebhookHealth] = useState<WebhookHealthSummary | null>(null);
  const [projectSummary, setProjectSummary] = useState({ activeProjects: 0, inactiveProjects: 0, totalProjects: 0 });
  const [routingLeads, setRoutingLeads] = useState<Lead[]>([]);
  const [topProjects, setTopProjects] = useState<ProjectHealth[]>([]);
  const [agentLeads, setAgentLeads] = useState<Lead[]>([]);
  const [agentWonStats, setAgentWonStats] = useState({ count: 0, value: 0 });
  const [agentLoad, setAgentLoad] = useState<User[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationSettings>(defaultIntegrationSettings);
  const [role, setRole] = useState<Role | null>(null);
  const [leadQuery, setLeadQuery] = useState("");
  const debouncedLeadQuery = useDebouncedValue(leadQuery);
  const [leadStatusFilter, setLeadStatusFilter] = useState<"all" | "open" | "accepted">("all");
  const [agentQuery, setAgentQuery] = useState("");
  const debouncedAgentQuery = useDebouncedValue(agentQuery);
  const [loadFilter, setLoadFilter] = useState<"all" | "available" | "busy" | "full">("all");
  const [leadPage, setLeadPage] = useState(1);
  const [leadLimit, setLeadLimit] = useState(general.recordsPerPage);
  const [leadTotal, setLeadTotal] = useState(0);
  const [leadTotalPages, setLeadTotalPages] = useState(1);
  const [agentPage, setAgentPage] = useState(1);
  const [agentLimit, setAgentLimit] = useState(general.recordsPerPage);
  const [agentTotal, setAgentTotal] = useState(0);
  const [agentTotalPages, setAgentTotalPages] = useState(1);
  const toast = useToast();
  const isAgent = role === "agent";
  const dashboardRange = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return {
      startDate: toDateInputValue(start),
      endDate: toDateInputValue(now),
      monthLabel: now.toLocaleDateString(undefined, { month: "long", year: "numeric" })
    };
  }, []);

  useEffect(() => {
    const currentRole = getStoredUser()?.role ?? null;
    setRole(currentRole);
    api.summary().then(setSummary).catch((err) => toast.error(`API unavailable: ${err.message}`));
    if (currentRole === "admin") {
      api.webhookHealth()
        .then(setWebhookHealth)
        .catch((err) => toast.error(err instanceof Error ? err.message : "Failed to load webhook health"));
    } else {
      setWebhookHealth(null);
    }
    if (currentRole === "agent") {
      Promise.all([
        api.leads({ page: leadPage, limit: leadLimit, search: debouncedLeadQuery, status: leadStatusFilter, active: true }),
        api.leads({ page: 1, limit: 1000, status: "won", history: true }),
        api.settings()
      ])
        .then(([leadRows, wonRows, settingsRows]) => {
          setAgentLeads(leadRows.items);
          setLeadTotal(leadRows.total);
          setLeadTotalPages(leadRows.totalPages);
          setAgentWonStats({
            count: wonRows.total,
            value: wonRows.items.reduce((sum, lead) => sum + getLeadProjectValue(lead), 0)
          });
          setIntegrations(mergeIntegrationSettings(settingsRows.integrations));
        })
        .catch((err) => toast.error(err.message));
    } else {
      Promise.all([
        api.agentsWithLoad({ page: agentPage, limit: agentLimit, search: debouncedAgentQuery, load: loadFilter }),
        api.analytics({ preset: "custom", startDate: dashboardRange.startDate, endDate: dashboardRange.endDate, groupBy: "day" }),
        api.projectSummary(),
        api.leads({ page: 1, limit: 6, status: "open" }),
        api.projectHealth(5)
      ])
        .then(([rows, analyticsRows, projectSummaryRows, leadRows, projectRows]) => {
          setAgentLoad(rows.items);
          setAgentTotal(rows.total);
          setAgentTotalPages(rows.totalPages);
          setAnalytics(analyticsRows);
          setProjectSummary(projectSummaryRows);
          setRoutingLeads(leadRows.items);
          setTopProjects(projectRows);
        })
        .catch((err) => toast.error(err.message));
    }
  }, [leadPage, leadLimit, debouncedLeadQuery, leadStatusFilter, agentPage, agentLimit, debouncedAgentQuery, loadFilter, dashboardRange.startDate, dashboardRange.endDate]);

  useEffect(() => {
    setLeadPage(1);
  }, [leadLimit, debouncedLeadQuery, leadStatusFilter]);

  useEffect(() => {
    setAgentPage(1);
  }, [agentLimit, debouncedAgentQuery, loadFilter]);

  const activeLeadsHref = "/leads?active=true";
  const unassignedLeadsHref = "/leads?active=true&assigned=unassigned";
  const followUpsDueHref = "/appointments?range=due";
  const agentFollowUpsHref = "/appointments?range=week";
  const staleLeadsHref = "/leads?active=true&stale=true";
  const metrics = [
    { label: "Leads This Month", value: String(analytics?.metrics?.totalLeads ?? summary?.totalLeads ?? 0), delta: `${analytics?.metrics?.leadDelta ?? 0}%`, icon: UsersRound, href: "/analytics" },
    { label: "Open Workload", value: String(analytics?.metrics?.openLeads ?? summary?.openLeads ?? 0), delta: "Active", icon: Zap, href: activeLeadsHref },
    { label: "Pipeline Value", value: formatMoney(analytics?.metrics?.estimatedValue ?? 0, general), delta: `${analytics?.metrics?.estimatedValueDelta ?? 0}%`, icon: CircleDollarSign, href: "/analytics" },
    { label: "Unassigned Leads", value: String(summary?.unassignedLeads ?? 0), delta: "Needs owner", tone: "text-warning", icon: ShieldCheck, href: unassignedLeadsHref }
  ];
  const visibleAgentLoad = agentLoad;
  const trendRows = analytics?.trend ?? [];
  const maxTrend = Math.max(...trendRows.map((row) => typeof row === "number" ? row : row.total), 1);
  const trendTotal = trendRows.reduce<number>((sum, row) => sum + (typeof row === "number" ? row : row.total), 0);
  const trendWon = trendRows.reduce<number>((sum, row) => sum + (typeof row === "number" ? 0 : row.won), 0);
  const trendToday = trendRows.length ? trendRows[trendRows.length - 1] : 0;
  const trendTodayTotal = typeof trendToday === "number" ? trendToday : trendToday.total;
  const mostAvailableAgent = visibleAgentLoad[0];
  const projectTotal = Math.max(projectSummary.totalProjects, 1);
  const activeProjectPercent = Math.round((projectSummary.activeProjects / projectTotal) * 100);
  const inactiveProjectPercent = Math.round((projectSummary.inactiveProjects / projectTotal) * 100);
  const agentStats = useMemo(() => {
    const assigned = agentLeads.filter((lead) => lead.status !== "won" && lead.status !== "lost");
    const open = agentLeads.filter((lead) => lead.status === "new" || lead.status === "qualified");
    const accepted = agentLeads.filter((lead) => lead.status === "contacted");
    const hot = agentLeads.filter((lead) => lead.temperature === "hot" && lead.status !== "won" && lead.status !== "lost");
    const now = Date.now();
    const followUpWindowEnd = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const due = agentLeads.filter((lead) => {
      const followUpAt = lead.followUpAt ? new Date(lead.followUpAt).getTime() : 0;
      return followUpAt && followUpAt >= now && followUpAt <= followUpWindowEnd && lead.status !== "won" && lead.status !== "lost";
    });
    const activeValue = assigned.reduce((sum, lead) => sum + getLeadProjectValue(lead), 0);
    const conversionRate = assigned.length ? Math.round((accepted.length / assigned.length) * 100) : 0;
    return { assigned: assigned.length, open: open.length, accepted: accepted.length, complete: agentWonStats.count, hot: hot.length, due: due.length, completeValue: agentWonStats.value, activeValue, conversionRate };
  }, [agentLeads, agentWonStats]);
  const activeAgentLeads = agentLeads;
  const agentStatusTotal = Math.max(agentStats.open + agentStats.accepted + agentStats.complete, 1);
  const acceptedPercent = Math.round((agentStats.accepted / agentStatusTotal) * 100);
  const openPercent = Math.round((agentStats.open / agentStatusTotal) * 100);
  const completePercent = Math.round((agentStats.complete / agentStatusTotal) * 100);
  const attentionLeads = useMemo(
    () => [...agentLeads].sort((a, b) => leadNeedsAttentionScore(b) - leadNeedsAttentionScore(a)).slice(0, 5),
    [agentLeads]
  );
  const agentDailyRows = useMemo(() => {
    const today = new Date();
    const rows = Array.from({ length: 7 }).map((_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - (6 - index));
      return {
        key: toDateInputValue(date),
        label: date.toLocaleDateString(undefined, { weekday: "short" }),
        total: 0
      };
    });
    const rowMap = new Map(rows.map((row) => [row.key, row]));
    agentLeads.forEach((lead) => {
      const key = toDateInputValue(new Date(lead.createdAt));
      const row = rowMap.get(key);
      if (row) row.total += 1;
    });
    return rows;
  }, [agentLeads]);
  const maxAgentDaily = Math.max(...agentDailyRows.map((row) => row.total), 1);

  if (isAgent) {
    return (
      <AppShell title="Agent Dashboard" description="Your mobile CRM cockpit for today: priority leads, follow-ups, pipeline health, and quick actions." eyebrow="Agent Workspace">
        <div className="grid gap-3 md:hidden">
          <section className="rounded-box bg-neutral p-4 text-neutral-content shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide opacity-70">Today's CRM</p>
                <h2 className="mt-1 text-2xl font-semibold">{agentStats.assigned} active leads</h2>
                <p className="mt-1 text-sm opacity-70">{formatCompactMoney(agentStats.activeValue, general)} active pipeline value</p>
              </div>
              <div className="radial-progress text-success [--size:4.25rem] [--thickness:0.42rem]" style={{ "--value": acceptedPercent } as React.CSSProperties} role="progressbar">
                <span className="text-sm font-bold">{acceptedPercent}%</span>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <Link href="/leads?active=true&status=open" className="rounded-box bg-neutral-content/10 p-2">
                <p className="text-lg font-semibold">{agentStats.open}</p>
                <p className="text-[11px] opacity-65">Open</p>
              </Link>
              <Link href="/leads?active=true&status=accepted" className="rounded-box bg-neutral-content/10 p-2">
                <p className="text-lg font-semibold">{agentStats.accepted}</p>
                <p className="text-[11px] opacity-65">Accepted</p>
              </Link>
              <Link href="/lead-history?status=won" className="rounded-box bg-neutral-content/10 p-2">
                <p className="text-lg font-semibold">{agentStats.complete}</p>
                <p className="text-[11px] opacity-65">Won</p>
              </Link>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-2">
            <Link href={agentFollowUpsHref} className="rounded-box border border-base-300 bg-base-100 p-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <CalendarDays size={18} className="text-error" />
                <span className="badge badge-error badge-sm">{agentStats.due}</span>
              </div>
              <p className="mt-3 text-sm font-semibold">Follow-ups</p>
              <p className="text-xs text-base-content/60">Next 7 days</p>
            </Link>
            <Link href="/leads?active=true" className="rounded-box border border-base-300 bg-base-100 p-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <Zap size={18} className="text-warning" />
                <span className="badge badge-warning badge-sm">{agentStats.hot}</span>
              </div>
              <p className="mt-3 text-sm font-semibold">Hot leads</p>
              <p className="text-xs text-base-content/60">Highest intent</p>
            </Link>
            <Link href="/leads?active=true&status=open" className="rounded-box border border-base-300 bg-base-100 p-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <TimerReset size={18} className="text-info" />
                <span className="badge badge-info badge-sm">{agentStats.open}</span>
              </div>
              <p className="mt-3 text-sm font-semibold">Need action</p>
              <p className="text-xs text-base-content/60">Accept or qualify</p>
            </Link>
            <Link href="/lead-history?status=won" className="rounded-box border border-base-300 bg-base-100 p-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <Trophy size={18} className="text-success" />
                <span className="badge badge-success badge-sm">{agentStats.complete}</span>
              </div>
              <p className="mt-3 text-sm font-semibold">Closed won</p>
              <p className="text-xs text-base-content/60">{formatCompactMoney(agentStats.completeValue, general)}</p>
            </Link>
          </section>

          <section className="rounded-box border border-base-300 bg-base-100 p-3 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Lead pulse</p>
                <p className="text-xs text-base-content/60">Last 7 days</p>
              </div>
              <ChartNoAxesCombined size={18} className="text-primary" />
            </div>
            <div className="mt-3 flex h-20 items-end gap-1.5 rounded-box bg-base-200 p-2">
              {agentDailyRows.map((row) => (
                <div className="flex h-full flex-1 flex-col items-center justify-end gap-1" key={row.key}>
                  <div className="flex min-h-0 w-full flex-1 items-end">
                    <div className="w-full rounded-t-box bg-primary" style={{ height: `${Math.max((row.total / maxAgentDaily) * 100, row.total ? 9 : 3)}%` }} />
                  </div>
                  <span className="text-[9px] font-medium text-base-content/55">{row.label.slice(0, 3)}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-base-200">
              <div className="flex h-full">
                <span className="bg-warning" style={{ width: `${openPercent}%` }} />
                <span className="bg-success" style={{ width: `${acceptedPercent}%` }} />
                <span className="bg-primary" style={{ width: `${completePercent}%` }} />
              </div>
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-base-content/60">
              <span>Open {agentStats.open}</span>
              <span>Accepted {agentStats.accepted}</span>
              <span>Won {agentStats.complete}</span>
            </div>
          </section>

          <section className="rounded-box border border-base-300 bg-base-100 p-3 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Needs attention</p>
                <p className="text-xs text-base-content/60">Top priority leads</p>
              </div>
              <Link className="btn btn-ghost btn-xs" href={activeLeadsHref}>All</Link>
            </div>
            <div className="mt-3 grid gap-2">
              {attentionLeads.slice(0, 2).map((lead, index) => (
                <div className="rounded-box bg-base-200 p-2.5" key={lead.id}>
                  <div className="flex items-start gap-2">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-content">{index + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link className="block truncate text-sm font-semibold hover:text-primary" href={leadFocusHref(lead)}>{lead.fullName}</Link>
                          <p className="mt-0.5 truncate text-xs text-base-content/60">{lead.project?.name || lead.phone || lead.email || "No project"}</p>
                        </div>
                        <span className="shrink-0 text-xs font-semibold">{formatCompactMoney(getLeadProjectValue(lead), general)}</span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap gap-1">
                          <span className={`badge badge-xs ${temperatureBadgeClass(lead.temperature)} capitalize`}>{lead.temperature}</span>
                          <span className="badge badge-outline badge-xs">{leadStatusLabel(lead.status)}</span>
                        </div>
                        <AgentWhatsappButton lead={lead} template={integrations.whatsappPreMessageTemplate} general={general} />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              {attentionLeads.length === 0 ? <div className="rounded-box bg-base-200 p-4 text-center text-sm text-base-content/60">No priority leads right now.</div> : null}
            </div>
          </section>

          <section className="grid grid-cols-3 gap-2 pb-1">
            <Link href={activeLeadsHref} className="rounded-box bg-primary p-3 text-center text-primary-content shadow-sm">
              <UsersRound className="mx-auto" size={18} />
              <p className="mt-1 text-xs font-semibold">Leads</p>
            </Link>
            <Link href="/appointments" className="rounded-box border border-base-300 bg-base-100 p-3 text-center shadow-sm">
              <CalendarDays className="mx-auto text-primary" size={18} />
              <p className="mt-1 text-xs font-semibold">Calendar</p>
            </Link>
            <Link href="/lead-history" className="rounded-box border border-base-300 bg-base-100 p-3 text-center shadow-sm">
              <CheckCircle2 className="mx-auto text-primary" size={18} />
              <p className="mt-1 text-xs font-semibold">History</p>
            </Link>
          </section>
        </div>

        <div className="hidden gap-3 sm:grid-cols-2 sm:gap-4 md:grid xl:grid-cols-5">
          <MetricCard label="Assigned Active" value={String(agentStats.assigned)} delta="On hand" icon={UsersRound} href={activeLeadsHref} />
          <MetricCard label="Not Accepted" value={String(agentStats.open)} delta="Needs action" tone="text-warning" icon={TimerReset} href="/leads?active=true&status=open" />
          <MetricCard label="7-Day Follow-Ups" value={String(agentStats.due)} delta="Upcoming" tone="text-error" icon={CalendarDays} href={agentFollowUpsHref} />
          <MetricCard label="Accepted Rate" value={`${agentStats.conversionRate}%`} delta="Working" icon={CheckCircle2} href="/leads?active=true&status=accepted" />
          <MetricCard label="Active Value" value={formatMoney(agentStats.activeValue, general)} delta="Pipeline" icon={CircleDollarSign} href={activeLeadsHref} />
        </div>

        <div className="mt-1 hidden gap-px md:mt-4 md:grid md:gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
          <section className="card overflow-hidden border border-base-300 bg-base-100 shadow-sm max-md:-mx-3 max-md:rounded-none max-md:border-x-0">
            <div className="card-body p-3 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary">Today Focus</p>
                  <h2 className="mt-1 text-lg font-semibold">Top 5 Needs Attention</h2>
                  <p className="mt-1 text-sm text-base-content/60">Prioritized by hot leads, due follow-ups, new status, stale updates, and value.</p>
                </div>
                <Link className="btn btn-sm btn-primary shrink-0" href={activeLeadsHref}>Open</Link>
              </div>
              <div className="mt-3 grid gap-2">
                {attentionLeads.map((lead, index) => (
                  <Link className={`${index > 2 ? "hidden md:block" : "block"} rounded-box border border-base-300 bg-base-100 p-3 shadow-sm transition hover:border-primary/40 hover:bg-base-200`} href={leadFocusHref(lead)} key={lead.id}>
                    <div className="flex items-start gap-3">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{index + 1}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{lead.fullName}</p>
                            <p className="mt-0.5 truncate text-xs text-base-content/60">{lead.project?.name || lead.source || "No project"}</p>
                          </div>
                          <span className="shrink-0 text-sm font-semibold">{formatCompactMoney(getLeadProjectValue(lead), general)}</span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className={`badge badge-sm ${temperatureBadgeClass(lead.temperature)} capitalize`}>{lead.temperature}</span>
                          <span className="badge badge-outline badge-sm">{leadStatusLabel(lead.status)}</span>
                          {lead.followUpAt ? <span className="badge badge-ghost badge-sm">{shortDateLabel(lead.followUpAt, general)}</span> : null}
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
                {attentionLeads.length === 0 ? <div className="rounded-box bg-base-200 p-5 text-center text-sm text-base-content/60">No priority leads right now.</div> : null}
              </div>
              {attentionLeads.length > 3 ? (
                <Link className="btn btn-ghost btn-sm mt-2 w-full md:hidden" href={activeLeadsHref}>
                  View all priority leads
                </Link>
              ) : null}
            </div>
          </section>

          <section className="card border border-base-300 bg-base-100 shadow-sm max-md:-mx-3 max-md:rounded-none max-md:border-x-0">
            <div className="card-body p-3 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">Pipeline Mix</h2>
                  <p className="text-sm text-base-content/60">Open, accepted, and won progress.</p>
                </div>
                <div className="radial-progress text-success [--size:5rem] [--thickness:0.45rem]" style={{ "--value": acceptedPercent } as React.CSSProperties} role="progressbar">
                  <span className="text-sm font-bold">{acceptedPercent}%</span>
                </div>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-base-200">
                <div className="flex h-full">
                  <span className="bg-warning" style={{ width: `${openPercent}%` }} />
                  <span className="bg-success" style={{ width: `${acceptedPercent}%` }} />
                  <span className="bg-primary" style={{ width: `${completePercent}%` }} />
                </div>
              </div>
              <div className="mt-4 flex h-28 items-end gap-1.5 rounded-box bg-base-200 p-3">
                {agentDailyRows.map((row) => (
                  <div className="flex h-full flex-1 flex-col items-center justify-end gap-1" key={row.key} title={`${row.label}: ${row.total} leads`}>
                    <div className="flex min-h-0 w-full flex-1 items-end">
                      <div className="w-full rounded-t-box bg-primary" style={{ height: `${Math.max((row.total / maxAgentDaily) * 100, row.total ? 8 : 3)}%` }} />
                    </div>
                    <span className="text-[10px] font-medium text-base-content/55">{row.label}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
                <Link href="/leads?active=true&status=open" className="rounded-box bg-warning/10 p-2">
                  <p className="font-semibold">{agentStats.open}</p>
                  <p className="text-xs text-base-content/60">Open</p>
                </Link>
                <Link href="/leads?active=true&status=accepted" className="rounded-box bg-success/10 p-2">
                  <p className="font-semibold">{agentStats.accepted}</p>
                  <p className="text-xs text-base-content/60">Accepted</p>
                </Link>
                <Link href="/lead-history?status=won" className="rounded-box bg-base-200 p-2">
                  <p className="font-semibold">{agentStats.complete}</p>
                  <p className="text-xs text-base-content/60">Won</p>
                </Link>
              </div>
            </div>
          </section>
        </div>

        <div className="hidden md:block">
        <SectionCard title="My Active Leads" description="Start with open leads, then accept and complete them from Manage Leads." action={<Link className="btn btn-sm btn-ghost" href={activeLeadsHref}>Open Leads</Link>}>
          <TableToolbar pagination={{ page: leadPage, limit: leadLimit, total: leadTotal, totalPages: leadTotalPages, onPageChange: setLeadPage, onLimitChange: setLeadLimit }}>
            <SearchControl value={leadQuery} placeholder="Search active leads..." onChange={setLeadQuery} />
            <FilterSelect value={leadStatusFilter} onChange={setLeadStatusFilter} label="Status">
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="accepted">Accepted</option>
            </FilterSelect>
          </TableToolbar>
          <div className="hidden md:block">
            <TablePagination page={leadPage} limit={leadLimit} total={leadTotal} totalPages={leadTotalPages} onPageChange={setLeadPage} onLimitChange={setLeadLimit} position="top" />
          </div>
          <div className="mt-1 grid gap-px md:hidden">
            {activeAgentLeads.map((lead) => (
              <div className="rounded-box border border-base-300 bg-base-100 p-2" key={lead.id}>
                <div className="flex items-start justify-between gap-px">
                  <div className="min-w-0">
                    <Link className="truncate font-medium hover:text-primary" href={leadFocusHref(lead)}>{lead.fullName}</Link>
                    <p className="mt-1 truncate text-sm text-base-content/60">{lead.phone || lead.email || "-"}</p>
                  </div>
                  <span className="badge badge-outline shrink-0">{leadStatusLabel(lead.status)}</span>
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-px text-sm">
                  <div className="rounded-box bg-base-200 p-1.5">
                    <p className="text-xs text-base-content/55">Project</p>
                    <p className="truncate font-medium">{lead.project?.name || "No project"}</p>
                  </div>
                  <div className="rounded-box bg-base-200 p-1.5">
                    <p className="text-xs text-base-content/55">Value</p>
                    <p className="truncate font-medium">{formatCompactMoney(getLeadProjectValue(lead), general)}</p>
                  </div>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  <span className={`badge badge-sm ${temperatureBadgeClass(lead.temperature)} capitalize`}>{lead.temperature}</span>
                  {lead.followUpAt ? <span className="badge badge-ghost badge-sm">{shortDateLabel(lead.followUpAt, general)}</span> : null}
                </div>
                <div className="mt-1.5"><AgentWhatsappButton lead={lead} template={integrations.whatsappPreMessageTemplate} general={general} /></div>
              </div>
            ))}
            {activeAgentLeads.length === 0 ? <div className="rounded-box bg-base-200 p-4 text-center text-sm text-base-content/60">No active assigned leads.</div> : null}
          </div>
          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="table">
              <thead><tr><th>Lead</th><th>Contact</th><th>Project</th><th>Status</th><th>Value</th><th>Action</th></tr></thead>
              <tbody>
                {activeAgentLeads.map((lead) => (
                  <tr key={lead.id}>
                    <td className="font-medium"><Link className="hover:text-primary" href={leadFocusHref(lead)}>{lead.fullName}</Link></td>
                    <td>{lead.phone || lead.email || "-"}</td>
                    <td>{lead.project?.name || "No project"}</td>
                    <td><span className="badge badge-outline">{leadStatusLabel(lead.status)}</span></td>
                    <td>{formatMoney(getLeadProjectValue(lead), general)}</td>
                    <td><AgentWhatsappButton lead={lead} template={integrations.whatsappPreMessageTemplate} general={general} /></td>
                  </tr>
                ))}
                {activeAgentLeads.length === 0 ? (
                  <tr><td colSpan={6} className="py-8 text-center text-base-content/60">No active assigned leads.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <div className="hidden md:block">
            <TablePagination page={leadPage} limit={leadLimit} total={leadTotal} totalPages={leadTotalPages} onPageChange={setLeadPage} onLimitChange={setLeadLimit} />
          </div>
        </SectionCard>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="CRM Command Dashboard"
      description="Live operating view for inbound leads, assignment load, and team capacity."
      actions={
        <>
          {/* <button className="btn btn-primary">
            <ChartNoAxesCombined size={18} />
            Analyze
          </button>
          <button className="btn">
            <CalendarDays size={18} />
            Today
          </button> */}
        </>
      }
    >
      <CompactMetricRail>
        <CompactMetricPill label="Leads" value={String(analytics?.metrics?.totalLeads ?? summary?.totalLeads ?? 0)} tone="bg-info/15" href="/analytics" />
        <CompactMetricPill label="Open" value={String(analytics?.metrics?.openLeads ?? summary?.openLeads ?? 0)} tone="bg-success/15" href={activeLeadsHref} />
        <CompactMetricPill label="Value" value={formatCompactMoney(analytics?.metrics?.estimatedValue ?? 0, general)} tone="bg-success/15" href="/analytics" />
        <CompactMetricPill label="Unassigned" value={String(summary?.unassignedLeads ?? 0)} tone="bg-warning/15" href={unassignedLeadsHref} />
        <CompactMetricPill label="Due" value={String(summary?.overdueFollowUps ?? 0)} tone="bg-error/15" href={followUpsDueHref} />
      </CompactMetricRail>
      <div className="hidden gap-3 sm:grid-cols-2 sm:gap-4 md:grid lg:grid-cols-4">
        {metrics.map((metric) => (
          <MetricCard key={metric.label} {...metric} />
        ))}
      </div>

      <div className="mt-1 grid min-w-0 gap-px overflow-visible md:mt-4 md:gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.85fr)]">
        <SectionCard title="Month-to-Date Lead Flow" description={`Daily lead volume for ${dashboardRange.monthLabel}. Green bars show leads already won.`} action={<Link className="btn btn-sm btn-ghost" href="/analytics">View Analytics</Link>}>
          <div className="mt-1 grid grid-cols-3 gap-px text-center text-xs sm:mt-4 sm:gap-2">
            <div className="rounded-box bg-base-200 p-2">
              <p className="font-semibold">{trendTotal}</p>
              <p className="text-base-content/55">MTD leads</p>
            </div>
            <div className="rounded-box bg-base-200 p-2">
              <p className="font-semibold text-success">{trendWon}</p>
              <p className="text-base-content/55">Won</p>
            </div>
            <div className="rounded-box bg-base-200 p-2">
              <p className="font-semibold">{trendTodayTotal}</p>
              <p className="text-base-content/55">Today</p>
            </div>
          </div>
          <div className="mt-1 flex h-40 w-full min-w-0 items-end gap-px overflow-hidden rounded-box bg-base-200 p-1.5 sm:mt-3 sm:h-72 sm:gap-2 sm:overflow-visible sm:p-4">
            {trendRows.length === 0 ? <div className="grid size-full place-items-center text-sm text-base-content/60">No lead activity yet.</div> : null}
            {trendRows.map((row, index) => {
              const total = typeof row === "number" ? row : row.total;
              const won = typeof row === "number" ? 0 : row.won;
              const previousRow = trendRows[index - 1];
              const previousTotal = previousRow === undefined ? total : typeof previousRow === "number" ? previousRow : previousRow.total;
              const change = index === 0 ? 0 : dashboardPeriodChange(total, previousTotal);
              const label = typeof row === "number" ? String(index + 1) : dashboardTrendLabel(row.label, index);
              return (
                <div className="flex h-full min-w-0 flex-1 flex-col items-center gap-px sm:min-w-8 sm:gap-2" key={`${label}-${index}`} title={`Day ${label}: ${total} leads, ${won} won, ${index === 0 ? "first day" : `${change >= 0 ? "+" : ""}${change}% vs previous day`}`}>
                  <span className={`hidden text-[10px] font-semibold leading-none sm:block ${change > 0 ? "text-success" : change < 0 ? "text-error" : "text-base-content/50"}`}>
                    {index === 0 ? "-" : `${change >= 0 ? "+" : ""}${change}%`}
                  </span>
                  <div className="flex min-h-0 w-full flex-1 items-end gap-px sm:gap-1">
                    <div className="w-full rounded-t-box bg-primary" style={{ height: `${Math.max((total / maxTrend) * 100, total ? 3 : 0)}%` }} />
                    <div className="w-2 rounded-t-box bg-success" style={{ height: `${Math.max((won / maxTrend) * 100, won ? 3 : 0)}%` }} />
                  </div>
                  <span className="hidden text-[10px] font-semibold leading-none sm:block">{total}</span>
                  <span className="max-w-10 truncate text-[10px] leading-none text-base-content/50 sm:max-w-14 sm:text-xs">{label}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-base-content/60 sm:text-xs">
            <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-primary" />Total leads</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-success" />Won leads</span>
            <span>Day numbers run from the 1st of this month through today.</span>
          </div>
        </SectionCard>

        <section className="card min-w-0 overflow-visible border border-base-300 bg-neutral text-neutral-content shadow-sm">
          <div className="card-body p-2 sm:p-6">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="card-title min-w-0 truncate text-base sm:text-lg">Assignment Readiness</h2>
                <div className="tooltip tooltip-bottom z-50 before:max-w-72 before:whitespace-normal before:text-left" data-tip={assignmentReadinessTooltip}>
                  <button type="button" className="btn btn-circle btn-ghost btn-xs text-neutral-content/75" aria-label={assignmentReadinessTooltip}>
                    <Info size={15} />
                  </button>
                </div>
              </div>
              <Bot size={22} className="shrink-0" />
            </div>
            <div className="my-2 flex items-center justify-center sm:my-5">
              <div className="radial-progress text-accent [--size:min(7rem,38vw)] [--thickness:0.45rem] sm:[--size:min(11rem,52vw)] sm:[--thickness:0.65rem]" style={{ "--value": mostAvailableAgent?.loadPercent ?? 0 } as React.CSSProperties} role="progressbar">
                <span className="text-2xl font-semibold sm:text-3xl">{mostAvailableAgent?.loadPercent ?? 0}%</span>
              </div>
            </div>
            <p className="truncate text-center text-sm opacity-75">{mostAvailableAgent ? `${mostAvailableAgent.name} current load` : "No active agents yet"}</p>
            <p className="mt-1 text-center text-xs opacity-60">Active assigned leads / lead capacity x 100</p>
            <div className="grid grid-cols-2 gap-px sm:gap-3">
              <div className="rounded-box bg-neutral-content/10 p-2 sm:p-3">
                <p className="text-xs opacity-70">Active Agents</p>
                <p className="text-xl font-semibold">{summary?.activeAgents ?? 0}</p>
              </div>
              <div className="rounded-box bg-neutral-content/10 p-2 sm:p-3">
                <p className="text-xs opacity-70">Unassigned Leads</p>
                <p className="text-xl font-semibold">{summary?.unassignedLeads ?? 0}</p>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="mt-1 grid gap-px md:mt-4 md:gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <SectionCard title="Unassigned Queue" description="Open leads that still need an owner." action={<Link className="btn btn-sm btn-ghost" href={unassignedLeadsHref}>Manage Queue</Link>}>
          <div className="mt-1 grid gap-px md:hidden">
            {routingLeads.map((lead) => (
              <div className="rounded-box border border-base-300 bg-base-100 p-2" key={lead.id}>
                <div className="flex items-start justify-between gap-px">
                  <div className="min-w-0">
                    <Link className="truncate font-medium hover:text-primary" href={leadFocusHref(lead)}>{lead.fullName}</Link>
                    <p className="mt-1 truncate text-sm text-base-content/60">{lead.project?.name || "No project"}</p>
                  </div>
                  <span className="max-w-[38%] shrink-0 truncate text-right text-xs font-semibold" title={formatMoney(getLeadProjectValue(lead), general)}>{formatCompactMoney(getLeadProjectValue(lead), general)}</span>
                </div>
                <div className="mt-1 text-sm text-base-content/70">
                  {lead.assignedAgent?.name || <span className="badge badge-warning">Unassigned</span>}
                </div>
              </div>
            ))}
            {routingLeads.length === 0 ? <div className="rounded-box bg-base-200 p-4 text-center text-sm text-base-content/60">No open leads waiting.</div> : null}
          </div>
          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="table">
              <thead><tr><th>Lead</th><th>Project</th><th>Value</th><th>Owner</th></tr></thead>
              <tbody>
                {routingLeads.map((lead) => (
                  <tr key={lead.id}>
                    <td className="font-medium"><Link className="hover:text-primary" href={leadFocusHref(lead)}>{lead.fullName}</Link></td>
                    <td>{lead.project?.name || "No project"}</td>
                    <td>{formatMoney(getLeadProjectValue(lead), general)}</td>
                    <td>{lead.assignedAgent?.name || <span className="badge badge-warning">Unassigned</span>}</td>
                  </tr>
                ))}
                {routingLeads.length === 0 ? <tr><td colSpan={4} className="py-8 text-center text-base-content/60">No open leads waiting.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard title="Project Snapshot" description="Top 5 projects by linked leads. Circles show won leads as a percentage of total project leads." action={<Link className="btn btn-sm btn-ghost" href="/projects">View Projects</Link>}>
          <div className="mt-1 grid grid-cols-3 gap-px sm:mt-4 sm:gap-3">
            <Link href="/projects?status=active" className="grid place-items-center rounded-box bg-base-200 p-2 text-center transition hover:bg-base-300 sm:p-3">
              <div className="radial-progress text-success [--size:3.35rem] [--thickness:0.3rem]" style={{ "--value": activeProjectPercent } as React.CSSProperties} role="progressbar">
                <span className="text-xs font-bold">{activeProjectPercent}%</span>
              </div>
              <p className="mt-2 text-xs text-base-content/55">Active</p>
              <p className="text-sm font-semibold">{projectSummary.activeProjects}</p>
            </Link>
            <Link href="/projects?status=inactive" className="grid place-items-center rounded-box bg-base-200 p-2 text-center transition hover:bg-base-300 sm:p-3">
              <div className="radial-progress text-warning [--size:3.35rem] [--thickness:0.3rem]" style={{ "--value": inactiveProjectPercent } as React.CSSProperties} role="progressbar">
                <span className="text-xs font-bold">{inactiveProjectPercent}%</span>
              </div>
              <p className="mt-2 text-xs text-base-content/55">Inactive</p>
              <p className="text-sm font-semibold">{projectSummary.inactiveProjects}</p>
            </Link>
            <Link href="/projects" className="grid place-items-center rounded-box bg-base-200 p-2 text-center transition hover:bg-base-300 sm:p-3">
              <div className="grid size-[3.35rem] place-items-center rounded-full border-4 border-base-300 bg-base-100">
                <span className="text-sm font-bold">{projectSummary.totalProjects}</span>
              </div>
              <p className="mt-2 text-xs text-base-content/55">Total</p>
              <p className="text-sm font-semibold">Projects</p>
            </Link>
          </div>
          <div className="mt-1 grid gap-px sm:mt-4 sm:gap-2">
            {topProjects.map((project) => (
              <Link className="flex items-center gap-3 rounded-box bg-base-200 p-2 transition hover:bg-base-300 sm:p-3" href={`/projects?search=${encodeURIComponent(project.name)}`} key={project.id}>
                <div className={`radial-progress shrink-0 ${project.wonLeadPercent > 0 ? "text-success" : "text-base-content/40"} [--size:3rem] [--thickness:0.28rem]`} style={{ "--value": project.wonLeadPercent } as React.CSSProperties} role="progressbar" title={`Won leads: ${project.wonLeadCount}/${project.leadCount} (${project.wonLeadPercent}%)`}>
                  <span className="text-[10px] font-bold">{project.wonLeadPercent}%</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-medium">{project.name}</span>
                    <span className="badge badge-outline badge-sm shrink-0 capitalize">{project.status.replace("_", " ")}</span>
                  </div>
                  <p className="mt-1 text-xs text-base-content/60">
                    {project.leadCount} {project.leadCount === 1 ? "lead" : "leads"} linked · {project.wonLeadCount} won
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </SectionCard>
      </div>

      <div className="mt-1 grid gap-px md:mt-4 md:gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.85fr)]">
        <SectionCard title="Recommended Assignment Order" description="Agents with the most remaining capacity appear first." action={<Link className="btn btn-sm btn-ghost" href="/agents">View Agents</Link>}>
          <TableToolbar pagination={{ page: agentPage, limit: agentLimit, total: agentTotal, totalPages: agentTotalPages, onPageChange: setAgentPage, onLimitChange: setAgentLimit }}>
            <SearchControl value={agentQuery} placeholder="Search agents..." onChange={setAgentQuery} />
            <FilterSelect value={loadFilter} onChange={setLoadFilter} label="Load">
              <option value="all">All load</option>
              <option value="available">Available</option>
              <option value="busy">Busy</option>
              <option value="full">Full</option>
            </FilterSelect>
          </TableToolbar>
          <div className="hidden md:block">
            <TablePagination page={agentPage} limit={agentLimit} total={agentTotal} totalPages={agentTotalPages} onPageChange={setAgentPage} onLimitChange={setAgentLimit} position="top" />
          </div>
          <div className="mt-1 grid gap-px md:hidden">
            {visibleAgentLoad.map((agent) => (
              <div className="rounded-box border border-base-300 bg-base-100 p-2" key={agent.id}>
                <div className="flex items-center justify-between gap-px">
                  <Link className="truncate font-medium hover:text-primary" href={`/agents?search=${encodeURIComponent(agent.name)}`}>{agent.name}</Link>
                  <span className="badge badge-outline">{agent.loadPercent ?? 0}%</span>
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-px text-sm">
                  <div className="rounded-box bg-base-200 p-1.5">
                    <p className="text-xs text-base-content/55">Active Leads</p>
                    <p className="font-medium">{agent.activeAssigned ?? 0}</p>
                  </div>
                  <div className="rounded-box bg-base-200 p-1.5">
                    <p className="text-xs text-base-content/55">Capacity</p>
                    <p className="font-medium">{agent.leadCapacity}</p>
                  </div>
                </div>
                <progress className="progress progress-primary mt-1.5 w-full" value={agent.loadPercent ?? 0} max="100" />
              </div>
            ))}
          </div>
          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="table">
              <thead><tr><th>Agent</th><th>Active Leads</th><th>Capacity</th><th>Load</th></tr></thead>
              <tbody>
                {visibleAgentLoad.map((agent) => (
                  <tr key={agent.id}>
                    <td className="font-medium"><Link className="hover:text-primary" href={`/agents?search=${encodeURIComponent(agent.name)}`}>{agent.name}</Link></td>
                    <td>{agent.activeAssigned ?? 0}</td>
                    <td>{agent.leadCapacity}</td>
                    <td className="min-w-40"><progress className="progress progress-primary w-full" value={agent.loadPercent ?? 0} max="100" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="hidden md:block">
            <TablePagination page={agentPage} limit={agentLimit} total={agentTotal} totalPages={agentTotalPages} onPageChange={setAgentPage} onLimitChange={setAgentLimit} />
          </div>
        </SectionCard>

        <SectionCard title="Manager Focus" description="High-signal checks for daily CRM operations.">
          <div className="mt-1 grid gap-px sm:mt-4 sm:gap-3">
            <Link href={unassignedLeadsHref} className="flex items-center justify-between rounded-box bg-base-200 p-2 transition hover:bg-base-300 sm:p-3">
              <span className="inline-flex items-center gap-2"><TimerReset size={16} />Unassigned queue</span>
              <span className="badge badge-warning">{summary?.unassignedLeads ?? 0}</span>
            </Link>
            <Link href={followUpsDueHref} className="flex items-center justify-between rounded-box bg-base-200 p-2 transition hover:bg-base-300 sm:p-3">
              <span className="inline-flex items-center gap-2"><CalendarDays size={16} />Appointments due</span>
              <span className="badge badge-error">{summary?.overdueFollowUps ?? 0}</span>
            </Link>
            <Link href={staleLeadsHref} className="flex items-center justify-between rounded-box bg-base-200 p-2 transition hover:bg-base-300 sm:p-3">
              <span className="inline-flex items-center gap-2"><Zap size={16} />No update 24h</span>
              <span className="badge badge-warning">{summary?.staleLeads ?? 0}</span>
            </Link>
            <Link href="/projects?status=inactive" className="flex items-center justify-between rounded-box bg-base-200 p-2 transition hover:bg-base-300 sm:p-3">
              <span className="inline-flex items-center gap-2"><FolderKanban size={16} />Inactive projects</span>
              <span className="badge badge-outline">{projectSummary.inactiveProjects}</span>
            </Link>
            <Link href="/analytics" className="flex items-center justify-between rounded-box bg-base-200 p-2 transition hover:bg-base-300 sm:p-3">
              <span className="inline-flex items-center gap-2"><Trophy size={16} />Win rate</span>
              <span className="badge badge-success text-success-content">{analytics?.metrics?.winRate ?? 0}%</span>
            </Link>
          </div>
        </SectionCard>

        {role === "admin" ? (
          <SectionCard title="Webhook Intake Health" description="Admin-only view of webhook intake, failed payloads, and WasapBot delivery." action={<Link className="btn btn-sm btn-ghost" href="/audit-log">View Audit Log</Link>}>
            <div className="mt-1 grid gap-px sm:mt-4 sm:gap-3">
              <div className="grid grid-cols-3 gap-px sm:gap-2">
                <div className="rounded-box bg-base-200 p-2">
                  <p className="text-xs text-base-content/55">Received 24h</p>
                  <p className="text-xl font-semibold">{webhookHealth?.received24h ?? 0}</p>
                </div>
                <div className="rounded-box bg-base-200 p-2">
                  <p className="text-xs text-base-content/55">Failed 24h</p>
                  <p className="text-xl font-semibold text-error">{webhookHealth?.failed24h ?? 0}</p>
                </div>
                <div className="rounded-box bg-base-200 p-2">
                  <p className="text-xs text-base-content/55">Status</p>
                  <span className={`badge badge-sm capitalize ${healthBadgeClass(webhookHealth?.status)}`}>{webhookHealth?.status ?? "idle"}</span>
                </div>
              </div>
              <div className="rounded-box bg-base-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">Last webhook</span>
                  <span className="text-xs text-base-content/55">{eventTime(webhookHealth?.lastWebhook, general)}</span>
                </div>
                <p className="mt-1 truncate text-xs text-base-content/60">{webhookHealth?.lastWebhook?.summary ?? "No webhook received yet."}</p>
              </div>
              <div className="grid gap-px sm:grid-cols-2 sm:gap-2">
                <div className="rounded-box bg-base-200 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">Auto-reply</span>
                    <span className={`badge badge-sm capitalize ${healthBadgeClass(webhookHealth?.autoReply.status)}`}>{webhookHealth?.autoReply.status ?? "unknown"}</span>
                  </div>
                  <p className="mt-1 truncate text-xs text-base-content/60">{webhookHealth?.autoReply.lastEvent?.summary ?? "No auto-reply event yet."}</p>
                </div>
                <div className="rounded-box bg-base-200 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">WasapBot</span>
                    <span className={`badge badge-sm capitalize ${healthBadgeClass(webhookHealth?.wasapbot.status)}`}>{webhookHealth?.wasapbot.status ?? "unknown"}</span>
                  </div>
                  <p className="mt-1 truncate text-xs text-base-content/60">{webhookHealth?.wasapbot.lastEvent?.summary ?? "No delivery event yet."}</p>
                </div>
              </div>
              <div className="rounded-box bg-base-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">Latest failed payload</span>
                  <span className="text-xs text-base-content/55">{eventTime(webhookHealth?.lastFailure, general)}</span>
                </div>
                <p className="mt-1 line-clamp-3 break-words text-xs text-base-content/60">{payloadPreview(webhookHealth?.lastFailure ?? null)}</p>
              </div>
            </div>
          </SectionCard>
        ) : null}
      </div>
    </AppShell>
  );
}
