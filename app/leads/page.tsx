"use client";

import { type CSSProperties, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, CalendarDays, CheckCircle2, CircleDollarSign, Edit3, ExternalLink, Eye, Filter, FolderKanban, LayoutGrid, List, Mail, Medal, MessageSquareText, Phone, Plus, Search, Send, SlidersHorizontal, TimerReset, UserRoundCheck, UsersRound, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { AppShell, TeamAvatar } from "../components/app-shell";
import { CompactMetricPill, CompactMetricRail, MetricCard, SectionCard } from "../components/crm-widgets";
import { SystemDialogPanel } from "../components/system-dialog";
import { DropdownSelect, FilterSelect, SearchControl } from "../components/table-controls";
import { TablePagination } from "../components/table-pagination";
import { WhatsAppIcon } from "../components/whatsapp-icon";
import { api, getStoredUser, getToken, isTokenExpired, type AssignmentPerformance, type Lead, type LeadClientHistory, type LeadRemark, type LeadTimelineEvent, type Project, type Role, type User } from "../lib/api";
import { getLeadRealtimeUrl } from "../lib/env";
import { useToast } from "../lib/toast";
import { useDebouncedValue } from "../lib/use-debounced-value";
import { buildLeadWhatsappUrl, defaultWhatsappPreMessageTemplate, renderLeadWhatsappMessage } from "../lib/whatsapp";
import { formatCompactMoney, formatMoney, formatWorkspaceDateTime, useWorkspaceSettings, type GeneralSettings } from "../lib/workspace-settings";

function isSameLocalDay(value: string) {
  const date = new Date(value);
  const now = new Date();
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
}

function isWithinLast30Days(value: string) {
  const date = new Date(value).getTime();
  const now = Date.now();
  return now - date <= 30 * 24 * 60 * 60 * 1000 && date <= now;
}

function statusBadge(status: Lead["status"], temperature: Lead["temperature"]) {
  if (temperature === "hot") return "badge-error";
  if (temperature === "warm") return "badge-warning";
  if (status === "won") return "badge-success";
  if (status === "lost") return "badge-ghost";
  return "badge-outline";
}

function agentStatusBadge(status: Lead["status"]) {
  if (status === "new" || status === "qualified") return "badge-warning";
  if (status === "contacted") return "badge-info";
  if (status === "won") return "badge-success";
  if (status === "lost") return "badge-neutral";
  return "badge-outline";
}

function displayStatusBadge(status: Lead["status"], temperature: Lead["temperature"], isAgent: boolean) {
  return isAgent ? agentStatusBadge(status) : statusBadge(status, temperature);
}

function WhatsAppForwardBadge({ lead }: { lead: Lead }) {
  if (!lead.whatsappForwardedAt) {
    return <span className="badge badge-outline whitespace-nowrap">Not forwarded</span>;
  }

  return (
    <span className="badge badge-success whitespace-nowrap text-success-content" title={new Date(lead.whatsappForwardedAt).toLocaleString()}>
      WhatsApp sent
    </span>
  );
}

function getAgentLoad(agent?: User | null) {
  return agent?.activeAssigned ?? agent?.assignedCount ?? 0;
}

function getLeadProject(lead: Lead, projects: Project[]) {
  return lead.project ?? projects.find((project) => project.id === lead.projectId) ?? null;
}

function getLeadValue(lead: Lead, projects: Project[]) {
  return Number(getLeadProject(lead, projects)?.value ?? 0);
}

function compactLeadName(name: string) {
  return name.length > 16 ? `${name.slice(0, 13).trimEnd()}...` : name;
}

function hoursSince(value: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / (60 * 60 * 1000)));
}

function durationLabel(hours: number) {
  if (hours < 1) return "<1h";
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

function leadSlaState(lead: Lead) {
  if (lead.status === "won" || lead.status === "lost") return null;
  if (!lead.assignedAgentId) {
    const hours = hoursSince(lead.createdAt);
    return {
      label: `${durationLabel(hours)} unassigned`,
      className: hours >= 24 ? "badge-error" : hours >= 4 ? "badge-warning" : "badge-outline"
    };
  }
  const untouchedHours = hoursSince(lead.updatedAt ?? lead.createdAt);
  if (untouchedHours >= 24) {
    return { label: `${durationLabel(untouchedHours)} no update`, className: "badge-warning" };
  }
  return null;
}

function followUpState(lead: Lead) {
  if (!lead.followUpAt || lead.status === "won" || lead.status === "lost") return null;
  const dueAt = new Date(lead.followUpAt);
  const diffMinutes = Math.floor((dueAt.getTime() - Date.now()) / (60 * 1000));
  if (diffMinutes <= 0) return { label: "Appointment due", className: "badge-error" };
  if (diffMinutes < 60) return { label: `Appointment upcoming ${diffMinutes}m`, className: "badge-warning" };
  if (diffMinutes < 24 * 60) return { label: `Appointment upcoming ${Math.floor(diffMinutes / 60)}h`, className: "badge-info" };
  return { label: `Appointment upcoming ${Math.floor(diffMinutes / (24 * 60))}d`, className: "badge-outline" };
}

function LeadSignalBadges({ lead, compact = false }: { lead: Lead; compact?: boolean }) {
  const sla = leadSlaState(lead);
  const followUp = followUpState(lead);
  if (!sla && !followUp) return null;

  return (
    <div className={`mt-1 flex min-w-0 flex-wrap gap-1 ${compact ? "text-[10px]" : ""}`}>
      {sla ? <span className={`badge badge-sm whitespace-nowrap ${sla.className}`}>{sla.label}</span> : null}
      {followUp ? <span className={`badge badge-sm whitespace-nowrap ${followUp.className}`}>{followUp.label}</span> : null}
    </div>
  );
}

function toDatetimeLocal(value?: string | null) {
  const date = value ? new Date(value) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60 * 1000);
  return local.toISOString().slice(0, 16);
}

function LeadContactBlock({ lead, compact = false }: { lead: Lead; compact?: boolean }) {
  return (
    <div className="grid min-w-0 gap-0.5 text-xs leading-tight text-base-content/60">
      <span className={`inline-flex min-w-0 items-center gap-1.5 ${compact ? "text-[11px]" : ""}`}>
        <Mail size={compact ? 11 : 12} className="shrink-0 text-base-content/40" />
        <span className="truncate">{lead.email || "No email"}</span>
      </span>
      <span className={`inline-flex min-w-0 items-center gap-1.5 ${compact ? "text-[11px]" : ""}`}>
        <Phone size={compact ? 11 : 12} className="shrink-0 text-base-content/40" />
        <span className="truncate">{lead.phone || "No phone"}</span>
      </span>
    </div>
  );
}

function agentStatusLabel(status: Lead["status"]) {
  if (status === "new" || status === "qualified") return "Open";
  if (status === "contacted") return "Accepted";
  if (status === "won") return "Complete";
  if (status === "lost") return "Closed";
  return status;
}

const agentStatusOptions: Array<{ label: string; value: Lead["status"] }> = [
  { label: "Open", value: "qualified" },
  { label: "Accepted", value: "contacted" },
  { label: "Complete", value: "won" },
  { label: "Closed", value: "lost" }
];

type IntegrationSettings = {
  wasapbotEnabled: boolean;
  whatsappPreMessageTemplate: string;
  wasapbotLeadTemplate: string;
  wasapbotAssignmentTemplate: string;
};

const defaultIntegrationSettings: IntegrationSettings = {
  wasapbotEnabled: false,
  whatsappPreMessageTemplate: defaultWhatsappPreMessageTemplate,
  wasapbotLeadTemplate: "Hi {name}, your enquiry for {project} has been received. Lead owner: {agent}.",
  wasapbotAssignmentTemplate: "New lead assigned: {name} ({phone}) for {project}. Sector: {sector}. Net income: {net_income}. Commitments: {commitments}. Value: {value}."
};

type LeadStatusFilter = "all" | "open" | "accepted" | Lead["status"];
type TemperatureFilter = "all" | Lead["temperature"];
type ValueRangeFilter = "all" | "under_250k" | "250k_500k" | "500k_1m" | "1m_plus";

const leadStatusValues = ["all", "open", "accepted", "new", "qualified", "contacted", "won", "lost"] as const;
const temperatureFilterValues = ["all", "hot", "warm", "cold"] as const;
const valueRangeFilterValues = ["all", "under_250k", "250k_500k", "500k_1m", "1m_plus"] as const;

function readLeadStatusParam(value: string | null): LeadStatusFilter {
  return leadStatusValues.includes(value as LeadStatusFilter) ? value as LeadStatusFilter : "all";
}

function readTemperatureParam(value: string | null): TemperatureFilter {
  return temperatureFilterValues.includes(value as TemperatureFilter) ? value as TemperatureFilter : "all";
}

function readValueRangeParam(value: string | null): ValueRangeFilter {
  return valueRangeFilterValues.includes(value as ValueRangeFilter) ? value as ValueRangeFilter : "all";
}

function readInitialParam(key: string) {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(key);
}

function mergeIntegrationSettings(value: Record<string, unknown> | undefined | null): IntegrationSettings {
  return {
    ...defaultIntegrationSettings,
    ...(value ?? {}),
    wasapbotEnabled: Boolean(value?.wasapbotEnabled ?? defaultIntegrationSettings.wasapbotEnabled),
    whatsappPreMessageTemplate: String(value?.whatsappPreMessageTemplate ?? defaultIntegrationSettings.whatsappPreMessageTemplate),
    wasapbotLeadTemplate: String(value?.wasapbotLeadTemplate ?? defaultIntegrationSettings.wasapbotLeadTemplate),
    wasapbotAssignmentTemplate: String(value?.wasapbotAssignmentTemplate ?? defaultIntegrationSettings.wasapbotAssignmentTemplate)
  };
}

function withSelfAssignmentOption(agentRows: User[], currentUser: User | null) {
  if (!currentUser || currentUser.role === "agent" || currentUser.active === false) {
    return agentRows;
  }

  if (agentRows.some((agent) => agent.id === currentUser.id)) {
    return agentRows;
  }

  return [
    {
      ...currentUser,
      activeAssigned: currentUser.activeAssigned ?? currentUser.assignedCount ?? 0,
      assignedCount: currentUser.assignedCount ?? currentUser.activeAssigned ?? 0,
      remainingCapacity: currentUser.remainingCapacity ?? Math.max(currentUser.leadCapacity - (currentUser.activeAssigned ?? currentUser.assignedCount ?? 0), 0),
      loadPercent: currentUser.loadPercent ?? Math.min(Math.round(((currentUser.activeAssigned ?? currentUser.assignedCount ?? 0) / currentUser.leadCapacity) * 100), 100)
    },
    ...agentRows
  ];
}

function clampPercent(value: number | null | undefined) {
  if (!Number.isFinite(Number(value))) return 0;
  return Math.max(0, Math.min(Math.round(Number(value)), 100));
}

function WinRateCircle({ value, size = "2.6rem", label = "Won" }: { value: number; size?: string; label?: string }) {
  const percent = clampPercent(value);
  return (
    <div
      className="radial-progress shrink-0 text-primary"
      style={{ "--value": percent, "--size": size, "--thickness": "3px" } as CSSProperties}
      role="progressbar"
      aria-label={`${label} ${percent}%`}
    >
      <span className="text-[10px] font-bold">{percent}%</span>
    </div>
  );
}

function AgentRankMedal({ rank }: { rank?: number }) {
  const styles = [
    "border-amber-300 bg-amber-100 text-amber-700",
    "border-slate-300 bg-slate-100 text-slate-600",
    "border-orange-300 bg-orange-100 text-orange-700"
  ];
  if (!rank || rank > 3) return null;

  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold ${styles[rank - 1]}`} title={`Project performance rank ${rank}`}>
      <Medal size={13} />
      {rank}
    </span>
  );
}

function RepeatClientBadge({ lead, onOpen, compact = false }: { lead: Lead; onOpen: (lead: Lead) => void; compact?: boolean }) {
  const summary = lead.clientSummary;
  if (!summary || summary.leadCount <= 1) return null;

  return (
    <button
      type="button"
      className={`badge badge-info gap-1 whitespace-nowrap text-info-content hover:brightness-95 ${compact ? "badge-xs" : "badge-sm"}`}
      onClick={(event) => {
        event.stopPropagation();
        onOpen(lead);
      }}
      title={`${summary.leadCount} enquiries across ${summary.projectCount} project${summary.projectCount === 1 ? "" : "s"}`}
    >
      Repeat client
      <span className="font-bold">{summary.leadCount}</span>
    </button>
  );
}

function AgentStatusAction({
  lead,
  updating,
  onChange,
  compact = false
}: {
  lead: Lead;
  updating: boolean;
  onChange: (lead: Lead, status: Lead["status"]) => Promise<void>;
  compact?: boolean;
}) {
  const value = lead.status === "new" ? "qualified" : lead.status;
  const status = agentStatusLabel(value).toLowerCase();

  return (
    <div className={`agent-status-control flex items-center gap-2 rounded-box border border-base-300 bg-base-100 shadow-sm ${compact ? "min-w-0 flex-1 px-2 py-0.5" : "min-w-36 px-2 py-1.5"}`} data-agent-status={status}>
      <span className="agent-status-dot size-2.5 rounded-full" />
      <DropdownSelect
        label="Lead progress"
        options={agentStatusOptions}
        value={value}
        disabled={updating}
        compact={compact}
        className="min-w-0 flex-1"
        buttonClassName={`border-0 bg-transparent px-0 font-semibold shadow-none hover:bg-transparent ${compact ? "text-xs" : "h-8 min-h-8 text-sm"}`}
        onChange={(nextValue) => onChange(lead, nextValue as Lead["status"])}
      />
    </div>
  );
}

function AgentWhatsappLink({
  lead,
  template,
  general,
  projects,
  compact = false
}: {
  lead: Lead;
  template: string;
  general: GeneralSettings;
  projects: Project[];
  compact?: boolean;
}) {
  const whatsappUrl = buildLeadWhatsappUrl(lead, template, general, projects);

  if (!whatsappUrl) {
    return (
      <button type="button" className={`btn text-base-content/30 ${compact ? "btn-sm btn-square" : "btn-ghost btn-xs"}`} disabled title="Lead has no WhatsApp number">
        <WhatsAppIcon size={compact ? 22 : 17} />
        {compact ? null : "No WhatsApp"}
      </button>
    );
  }

  return (
    <a
      className={`btn text-success hover:bg-success/10 ${compact ? "btn-sm btn-square" : "btn-ghost btn-xs"}`}
      href={whatsappUrl}
      target="_blank"
      rel="noreferrer"
      title="Open WhatsApp chat"
      aria-label={`Open WhatsApp chat with ${lead.fullName}`}
    >
      <WhatsAppIcon size={compact ? 22 : 17} />
      {compact ? null : "WhatsApp"}
      {compact ? null : <ExternalLink size={12} />}
    </a>
  );
}

function AgentLeadMobileItem({
  lead,
  projects,
  updating,
  template,
  general,
  onStatusChange,
  onRemarks,
  onFollowUp,
  onClientHistory,
  onView,
  isFresh = false,
  isFocused = false
}: {
  lead: Lead;
  projects: Project[];
  updating: boolean;
  template: string;
  general: GeneralSettings;
  onStatusChange: (lead: Lead, status: Lead["status"]) => Promise<void>;
  onRemarks: (lead: Lead) => void;
  onFollowUp: (lead: Lead) => void;
  onClientHistory: (lead: Lead) => void;
  onView: (lead: Lead) => void;
  isFresh?: boolean;
  isFocused?: boolean;
}) {
  const projectName = lead.project?.name || projects.find((project) => project.id === lead.projectId)?.name || "No project";
  const leadValue = getLeadValue(lead, projects);
  const highlighted = isFresh || isFocused;

  return (
    <article data-lead-id={lead.id} className={`rounded-box border px-2 py-1.5 shadow-sm transition-all duration-500 ${highlighted ? "animate-pulse border-primary bg-primary/10 ring-1 ring-primary/30" : "border-base-300 bg-base-100"}`}>
      <div className="flex items-start justify-between gap-px">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <h3 className="truncate text-sm font-semibold" title={lead.fullName}>{compactLeadName(lead.fullName)}</h3>
            {isFresh ? <span className="badge badge-primary badge-xs shrink-0">New</span> : null}
            {isFocused ? <span className="badge badge-primary badge-xs shrink-0">Selected</span> : null}
            <RepeatClientBadge lead={lead} onOpen={onClientHistory} compact />
          </div>
          <LeadSignalBadges lead={lead} compact />
        </div>
        <p className="max-w-[45%] shrink-0 truncate text-right text-xs font-semibold" title={formatMoney(leadValue, general)}>
          {formatCompactMoney(leadValue, general)}
        </p>
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-px text-xs text-base-content/60">
        <span className="min-w-0 truncate">{projectName}</span>
        <span className="capitalize">{lead.source || "manual"}</span>
      </div>
      <div className="mt-1.5 flex items-center gap-px">
        <AgentStatusAction lead={lead} updating={updating} onChange={onStatusChange} compact />
        <div className="flex shrink-0 justify-end gap-px">
        <button type="button" className="btn btn-square btn-sm btn-ghost" onClick={() => onView(lead)} aria-label={`View details for ${lead.fullName}`}>
          <Eye size={22} />
        </button>
        <button type="button" className="btn btn-square btn-sm btn-ghost" onClick={() => onRemarks(lead)} aria-label={`Open remarks for ${lead.fullName}`}>
          <MessageSquareText size={22} />
        </button>
        <button type="button" className="btn btn-square btn-sm btn-ghost" onClick={() => onFollowUp(lead)} aria-label={`Set appointment for ${lead.fullName}`}>
          <CalendarDays size={22} />
        </button>
        <AgentWhatsappLink lead={lead} template={template} general={general} projects={projects} compact />
        </div>
      </div>
    </article>
  );
}

function ManagerLeadMobileItem({
  lead,
  agents,
  projects,
  general,
  integrations,
  sending,
  onAssign,
  onUnassign,
  onRemarks,
  onFollowUp,
  onClientHistory,
  onWhatsapp,
  onView,
  isFresh = false,
  isFocused = false
}: {
  lead: Lead;
  agents: User[];
  projects: Project[];
  general: GeneralSettings;
  integrations: IntegrationSettings;
  sending: boolean;
  onAssign: (leadId: string, agentId: string) => Promise<void>;
  onUnassign: (leadId: string) => Promise<void>;
  onRemarks: (lead: Lead) => void;
  onFollowUp: (lead: Lead) => void;
  onClientHistory: (lead: Lead) => void;
  onWhatsapp: (lead: Lead) => void;
  onView: (lead: Lead) => void;
  isFresh?: boolean;
  isFocused?: boolean;
}) {
  const projectName = lead.project?.name || projects.find((project) => project.id === lead.projectId)?.name || "No project";
  const leadValue = getLeadValue(lead, projects);
  const highlighted = isFresh || isFocused;

  return (
    <article data-lead-id={lead.id} className={`rounded-box border px-2 py-1.5 shadow-sm transition-all duration-500 ${highlighted ? "animate-pulse border-primary bg-primary/10 ring-1 ring-primary/30" : "border-base-300 bg-base-100"}`}>
      <div className="flex items-start justify-between gap-px">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <h3 className="truncate text-sm font-semibold" title={lead.fullName}>{compactLeadName(lead.fullName)}</h3>
            {isFresh ? <span className="badge badge-primary badge-xs shrink-0">New</span> : null}
            {isFocused ? <span className="badge badge-primary badge-xs shrink-0">Selected</span> : null}
            <RepeatClientBadge lead={lead} onOpen={onClientHistory} compact />
          </div>
          <LeadSignalBadges lead={lead} compact />
        </div>
        <p className="max-w-[45%] shrink-0 truncate text-right text-xs font-semibold" title={formatMoney(leadValue, general)}>
          {formatCompactMoney(leadValue, general)}
        </p>
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-px text-xs text-base-content/60">
        <span className="min-w-0 truncate">{projectName}</span>
        <span className={`badge badge-sm capitalize ${displayStatusBadge(lead.status, lead.temperature, false)}`}>{lead.status}</span>
      </div>
      <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] items-center gap-px">
        <AgentPicker lead={lead} agents={agents} onAssign={onAssign} onUnassign={onUnassign} onClientHistory={onClientHistory} />
        <button type="button" className="btn btn-square btn-sm btn-ghost" onClick={() => onView(lead)} aria-label={`View details for ${lead.fullName}`}>
          <Eye size={22} />
        </button>
        <button type="button" className="btn btn-square btn-sm btn-ghost" onClick={() => onRemarks(lead)} aria-label={`Open remarks for ${lead.fullName}`}>
          <MessageSquareText size={22} />
        </button>
        <button type="button" className="btn btn-square btn-sm btn-ghost" onClick={() => onFollowUp(lead)} aria-label={`Set appointment for ${lead.fullName}`}>
          <CalendarDays size={22} />
        </button>
        <button
          type="button"
          className="btn btn-square btn-sm btn-ghost text-success hover:bg-success/10"
          disabled={!integrations.wasapbotEnabled || !lead.assignedAgentId || !lead.assignedAgent?.phone || sending}
          onClick={() => onWhatsapp(lead)}
          aria-label={`Send WhatsApp for ${lead.fullName}`}
        >
          {sending ? <span className="loading loading-spinner loading-xs" /> : <WhatsAppIcon size={22} />}
        </button>
      </div>
    </article>
  );
}

function AgentPicker({
  lead,
  agents,
  onAssign,
  onUnassign,
  onClientHistory,
}: {
  lead: Lead;
  agents: User[];
  onAssign: (leadId: string, agentId: string) => Promise<void>;
  onUnassign: (leadId: string) => Promise<void>;
  onClientHistory?: (lead: Lead) => void;
}) {
  const selectedAgent = agents.find((agent) => agent.id === lead.assignedAgentId) ?? lead.assignedAgent ?? null;
  const [open, setOpen] = useState(false);
  const [agentQuery, setAgentQuery] = useState("");
  const debouncedAgentQuery = useDebouncedValue(agentQuery);
  const [agentSort, setAgentSort] = useState<"load" | "name">("load");
  const [performance, setPerformance] = useState<AssignmentPerformance | null>(null);
  const [performanceLoading, setPerformanceLoading] = useState(false);

  const performanceByAgent = useMemo(() => {
    return new Map((performance?.agents ?? []).map((agentPerformance) => [agentPerformance.agentId, agentPerformance]));
  }, [performance]);

  const visibleAgents = useMemo(() => {
    const query = debouncedAgentQuery.trim().toLowerCase();
    return agents
      .filter((agent) => !query || agent.name.toLowerCase().includes(query))
      .sort((a, b) => {
        if (agentSort === "name") return a.name.localeCompare(b.name);
        return getAgentLoad(a) - getAgentLoad(b) || a.name.localeCompare(b.name);
      });
  }, [agents, debouncedAgentQuery, agentSort]);
  const projectRankByAgent = useMemo(() => {
    return new Map(
      [...(performance?.agents ?? [])]
        .sort((a, b) => b.wonRate - a.wonRate || b.won - a.won || b.handled - a.handled)
        .slice(0, 3)
        .map((agent, index) => [agent.agentId, index + 1])
    );
  }, [performance?.agents]);

  async function chooseAgent(agentId: string) {
    await onAssign(lead.id, agentId);
    closePicker();
  }

  async function chooseUnassigned() {
    await onUnassign(lead.id);
    closePicker();
  }

  function closePicker() {
    setOpen(false);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  useEffect(() => {
    if (!open) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closePicker();
      }
    }

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  useEffect(() => {
    if (!open || !lead.projectId) {
      setPerformance(null);
      setPerformanceLoading(false);
      return;
    }

    let cancelled = false;
    setPerformanceLoading(true);
    api.assignmentPerformance(lead.projectId)
      .then((result) => {
        if (!cancelled) setPerformance(result);
      })
      .catch(() => {
        if (!cancelled) setPerformance(null);
      })
      .finally(() => {
        if (!cancelled) setPerformanceLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, lead.projectId]);

  return (
    <div>
      <button type="button" className="btn btn-sm h-auto min-h-10 w-full justify-start gap-2 px-2 text-left" onClick={() => setOpen(true)}>
        {selectedAgent ? <TeamAvatar name={selectedAgent.name} /> : <div className="grid size-8 place-items-center rounded-box bg-base-200 text-xs font-medium">NA</div>}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm">{selectedAgent?.name ?? "Choose agent"}</span>
          <span className="block truncate text-xs font-normal text-base-content/60">
            {selectedAgent ? `${getAgentLoad(selectedAgent)} leads on hand` : "No owner assigned"}
          </span>
        </span>
      </button>
      {open ? <div className="modal modal-open" onMouseDown={(event) => event.stopPropagation()}>
        <SystemDialogPanel className="p-0" onMouseDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
          <div className="border-b border-base-300 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-lg">Assign lead</h3>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <p className="text-sm text-base-content/60">{lead.fullName}</p>
                  {onClientHistory ? <RepeatClientBadge lead={lead} onOpen={(historyLead) => {
                    closePicker();
                    onClientHistory(historyLead);
                  }} /> : null}
                </div>
              </div>
              <button type="button" className="btn btn-circle btn-ghost btn-sm" onClick={closePicker}>x</button>
            </div>
          </div>
          <div className="p-4">
            <p className="text-xs text-base-content/60">Pick the agent with the right current load and project history.</p>
            <label className="input input-sm input-bordered mt-3 flex items-center gap-2">
              <Search size={15} className="text-base-content/50" />
              <input className="grow" placeholder="Search agent name" value={agentQuery} onChange={(event) => setAgentQuery(event.target.value)} />
              {agentQuery ? (
                <button
                  type="button"
                  className="btn btn-circle btn-ghost btn-xs text-base-content/55 hover:text-error"
                  onClick={() => setAgentQuery("")}
                  aria-label="Clear agent search"
                  title="Clear agent search"
                >
                  <X size={14} />
                </button>
              ) : null}
            </label>
            <div className="join mt-3 w-full">
              <button type="button" className={`btn join-item btn-xs flex-1 ${agentSort === "load" ? "btn-primary" : ""}`} onClick={() => setAgentSort("load")}>
                Lowest leads
              </button>
              <button type="button" className={`btn join-item btn-xs flex-1 ${agentSort === "name" ? "btn-primary" : ""}`} onClick={() => setAgentSort("name")}>
                Name
              </button>
            </div>
            <div className="mt-3 rounded-box border border-base-300 bg-base-200/60 p-3">
              {lead.projectId ? (
                performanceLoading ? (
                  <div className="flex items-center gap-3">
                    <div className="skeleton size-11 rounded-full" />
                    <div className="grid flex-1 gap-2">
                      <div className="skeleton h-3 w-2/3" />
                      <div className="skeleton h-3 w-1/2" />
                    </div>
                  </div>
                ) : performance?.project ? (
                  <div className="flex items-center gap-3">
                    <WinRateCircle value={performance.project.wonRate} size="2.9rem" label="Project won rate" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{performance.project.name}</p>
                      <p className="text-xs text-base-content/60">
                        Project won rate: {performance.project.wonLeadCount}/{performance.project.leadCount} leads won
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-base-content/60">Project performance is not available yet.</p>
                )
              ) : (
                <p className="text-xs text-base-content/60">Assign a project to this lead to compare project performance.</p>
              )}
            </div>
          </div>
          <div className="max-h-[55vh] overflow-y-auto px-4 pb-4">
            <button
              type="button"
              className={`mb-2 flex w-full items-center gap-3 rounded-box p-3 text-left hover:bg-base-200 ${!lead.assignedAgentId ? "bg-primary/10" : "bg-base-100"}`}
              onClick={chooseUnassigned}
            >
              <div className="grid size-9 place-items-center rounded-box bg-base-200 text-xs font-medium">NA</div>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">Unassigned</span>
                  {!lead.assignedAgentId ? <span className="badge badge-primary badge-sm">Current</span> : null}
                </span>
                <span className="text-xs text-base-content/60">No agent owner</span>
              </span>
            </button>
            {visibleAgents.map((agent) => {
              const load = getAgentLoad(agent);
              const loadPercent = agent.loadPercent ?? 0;
              const selected = agent.id === lead.assignedAgentId;
              const agentPerformance = performanceByAgent.get(agent.id);
              const rank = projectRankByAgent.get(agent.id);
              return (
                <button
                  key={agent.id}
                  type="button"
                  className={`mb-2 flex w-full items-center gap-3 rounded-box p-3 text-left hover:bg-base-200 ${selected ? "bg-primary/10" : "bg-base-100"}`}
                  onClick={() => chooseAgent(agent.id)}
                >
                  <TeamAvatar name={agent.name} sizeClass="size-9" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <AgentRankMedal rank={rank} />
                        <span className="truncate font-medium">{agent.name}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        {selected ? <span className="badge badge-primary badge-sm">Current</span> : null}
                        {lead.projectId ? (
                          <span className="flex items-center gap-1.5">
                            <span className="text-[10px] font-medium uppercase tracking-wide text-base-content/45">Won rate</span>
                            <WinRateCircle value={agentPerformance?.wonRate ?? 0} size="2.25rem" label={`${agent.name} project won rate`} />
                          </span>
                        ) : null}
                      </span>
                    </span>
                    <span className="mt-1 grid gap-1">
                      <span className="flex justify-between gap-2 text-xs text-base-content/60">
                        <span>{load} leads on hand</span>
                        <span>{agent.remainingCapacity ?? 0} free</span>
                      </span>
                      <progress className="progress progress-primary h-1.5 w-full" value={loadPercent} max="100" />
                      <span className="flex items-center justify-between gap-2 text-[11px] text-base-content/55">
                        {lead.projectId ? (
                          agentPerformance ? (
                            <>
                              <span>{agentPerformance.handled} project leads handled</span>
                              <span>{agentPerformance.won} won</span>
                            </>
                          ) : (
                            <span>No project history yet</span>
                          )
                        ) : (
                          <span>Project history unavailable</span>
                        )}
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
            {visibleAgents.length === 0 ? <div className="rounded-box bg-base-200 p-3 text-sm text-base-content/60">No agents found.</div> : null}
          </div>
        </SystemDialogPanel>
        <button
          type="button"
          className="modal-backdrop"
          onMouseDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            closePicker();
          }}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          Close
        </button>
      </div> : null}
    </div>
  );
}

function timelineStyle(type: string) {
  if (type === "won") return { icon: CheckCircle2, dot: "bg-success text-success-content", badge: "badge-success" };
  if (type === "lost") return { icon: X, dot: "bg-neutral text-neutral-content", badge: "badge-neutral" };
  if (type === "assigned") return { icon: UserRoundCheck, dot: "bg-primary text-primary-content", badge: "badge-primary" };
  if (type === "remark") return { icon: MessageSquareText, dot: "bg-info text-info-content", badge: "badge-info" };
  if (type === "appointment" || type === "appointment_done" || type === "appointment_cleared") return { icon: CalendarDays, dot: "bg-warning text-warning-content", badge: "badge-warning" };
  if (type === "whatsapp") return { icon: Send, dot: "bg-success text-success-content", badge: "badge-success" };
  if (type === "webhook_created") return { icon: Activity, dot: "bg-secondary text-secondary-content", badge: "badge-secondary" };
  if (type === "temperature") return { icon: TimerReset, dot: "bg-error text-error-content", badge: "badge-error" };
  return { icon: Plus, dot: "bg-base-300 text-base-content", badge: "badge-ghost" };
}

function SmartLeadTimeline({
  events,
  loading,
  general
}: {
  events: LeadTimelineEvent[];
  loading: boolean;
  general: GeneralSettings;
}) {
  const latest = events.slice(0, 8);

  return (
    <section className="mt-3 rounded-box border border-base-300 bg-base-100 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="font-semibold">Lead Timeline</h4>
          <p className="mt-1 text-xs text-base-content/55">Smart activity history from creation, assignment, remarks, appointments, WhatsApp, and status changes.</p>
        </div>
        <span className="badge badge-outline shrink-0 whitespace-nowrap">{loading ? "Loading" : `${events.length} events`}</span>
      </div>

      <div className="mt-4 grid gap-3">
        {loading ? (
          Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="flex gap-3">
              <div className="skeleton size-9 rounded-box" />
              <div className="min-w-0 flex-1">
                <div className="skeleton h-4 w-44" />
                <div className="skeleton mt-2 h-3 w-full" />
              </div>
            </div>
          ))
        ) : latest.length ? (
          latest.map((event, index) => {
            const style = timelineStyle(event.type);
            const Icon = style.icon;
            return (
              <div key={event.id} className="relative grid grid-cols-[2.25rem_minmax(0,1fr)] gap-3">
                {index < latest.length - 1 ? <span className="absolute left-[1.125rem] top-10 h-[calc(100%_-_1rem)] w-px bg-base-300" /> : null}
                <span className={`relative z-10 grid size-9 place-items-center rounded-box ${style.dot}`}>
                  <Icon size={17} />
                </span>
                <div className="min-w-0 rounded-box bg-base-200/70 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{event.title}</p>
                      <p className="mt-0.5 text-xs text-base-content/55">
                        {event.actorName} - {formatWorkspaceDateTime(event.createdAt, general)}
                      </p>
                    </div>
                    <span className={`badge badge-sm capitalize ${style.badge}`}>{event.type.replace(/_/g, " ")}</span>
                  </div>
                  {event.description ? (
                    <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-base-content/70">{event.description}</p>
                  ) : null}
                </div>
              </div>
            );
          })
        ) : (
          <div className="rounded-box border border-dashed border-base-300 bg-base-200/60 p-4 text-center text-sm text-base-content/60">
            No timeline activity yet.
          </div>
        )}
      </div>
    </section>
  );
}

function LeadDetailDialog({
  lead,
  projects,
  general,
  isAgent,
  timeline,
  timelineLoading,
  onClose,
  onRemarks,
  onClientHistory
}: {
  lead: Lead | null;
  projects: Project[];
  general: GeneralSettings;
  isAgent: boolean;
  timeline: LeadTimelineEvent[];
  timelineLoading: boolean;
  onClose: () => void;
  onRemarks: (lead: Lead) => void;
  onClientHistory: (lead: Lead) => void;
}) {
  if (!lead) return null;
  const project = getLeadProject(lead, projects);
  const value = getLeadValue(lead, projects);
  const financing = lead.metadata && typeof lead.metadata === "object" ? (lead.metadata as Record<string, unknown>).financing : null;
  const financingRows = financing && typeof financing === "object" ? Object.entries(financing as Record<string, unknown>) : [];

  return (
    <dialog className="modal modal-open">
      <SystemDialogPanel scroll className="p-0">
        <div className="border-b border-base-300 bg-base-100 p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className={`badge capitalize ${displayStatusBadge(lead.status, lead.temperature, isAgent)}`}>{isAgent ? agentStatusLabel(lead.status) : lead.status}</span>
                <span className="badge badge-outline capitalize">{lead.source || "manual"}</span>
              </div>
              <h3 className="truncate text-xl font-semibold">{lead.fullName}</h3>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <p className="text-sm text-base-content/60">{project?.name || "No project assigned"}</p>
                <RepeatClientBadge lead={lead} onOpen={onClientHistory} />
              </div>
            </div>
            <button type="button" className="btn btn-circle btn-ghost btn-sm" onClick={onClose} aria-label="Close lead details">x</button>
          </div>
        </div>

        <div className="max-h-[calc(88vh-9rem)] overflow-y-auto bg-base-200/60 p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-box border border-base-300 bg-base-100 p-3">
              <p className="text-xs font-medium text-base-content/55">Project Value</p>
              <p className="mt-1 text-lg font-semibold">{formatMoney(value, general)}</p>
            </div>
            <div className="rounded-box border border-base-300 bg-base-100 p-3">
              <p className="text-xs font-medium text-base-content/55">Agent</p>
              <p className="mt-1 truncate font-semibold">{lead.assignedAgent?.name || "Unassigned"}</p>
            </div>
            <div className="rounded-box border border-base-300 bg-base-100 p-3">
              <p className="text-xs font-medium text-base-content/55">Created</p>
              <p className="mt-1 truncate font-semibold">{new Date(lead.createdAt).toLocaleDateString()}</p>
            </div>
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <section className="rounded-box border border-base-300 bg-base-100 p-4">
              <h4 className="font-semibold">Contact</h4>
              <div className="mt-3 grid gap-2 text-sm">
                <a className="flex min-w-0 items-center gap-2 rounded-box bg-base-200 p-2" href={lead.email ? `mailto:${lead.email}` : undefined}>
                  <Mail size={16} className="shrink-0 text-base-content/45" />
                  <span className="truncate">{lead.email || "No email"}</span>
                </a>
                <a className="flex min-w-0 items-center gap-2 rounded-box bg-base-200 p-2" href={lead.phone ? `tel:${lead.phone}` : undefined}>
                  <Phone size={16} className="shrink-0 text-base-content/45" />
                  <span className="truncate">{lead.phone || "No phone"}</span>
                </a>
              </div>
            </section>

            <section className="rounded-box border border-base-300 bg-base-100 p-4">
              <h4 className="font-semibold">Project</h4>
              <div className="mt-3 grid gap-2 text-sm">
                <div className="rounded-box bg-base-200 p-2">
                  <p className="text-xs text-base-content/55">Name</p>
                  <p className="truncate font-medium">{project?.name || "No project"}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-box bg-base-200 p-2">
                    <p className="text-xs text-base-content/55">Status</p>
                    <p className="capitalize font-medium">{project?.status || "-"}</p>
                  </div>
                  <div className="rounded-box bg-base-200 p-2">
                    <p className="text-xs text-base-content/55">Progress</p>
                    <p className="font-medium">{project?.progress ?? 0}%</p>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {financingRows.length ? (
            <section className="mt-3 rounded-box border border-base-300 bg-base-100 p-4">
              <h4 className="font-semibold">Form Details</h4>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {financingRows.map(([key, item]) => (
                  <div key={key} className="rounded-box bg-base-200 p-2 text-sm">
                    <p className="text-xs capitalize text-base-content/55">{key.replace(/([A-Z])/g, " $1")}</p>
                    <p className="truncate font-medium">{item === null || item === undefined || item === "" ? "-" : String(item)}</p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <SmartLeadTimeline events={timeline} loading={timelineLoading} general={general} />
        </div>

        <div className="flex justify-end gap-2 border-t border-base-300 bg-base-100 p-4 sm:p-6">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
          <button type="button" className="btn btn-primary" onClick={() => { onClose(); onRemarks(lead); }}>
            <MessageSquareText size={16} />
            Remarks
          </button>
        </div>
      </SystemDialogPanel>
      <form method="dialog" className="modal-backdrop">
        <button type="button" onClick={onClose}>close</button>
      </form>
    </dialog>
  );
}

function ClientHistoryDialog({
  lead,
  history,
  loading,
  onClose
}: {
  lead: Lead | null;
  history: LeadClientHistory | null;
  loading: boolean;
  onClose: () => void;
}) {
  if (!lead) return null;

  return (
    <dialog className="modal modal-open">
      <SystemDialogPanel scroll className="p-0">
        <div className="border-b border-base-300 bg-base-100 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-lg font-semibold">Client history</h3>
              <p className="mt-1 truncate text-sm text-base-content/60">{history?.client?.fullName || lead.fullName}</p>
            </div>
            <button type="button" className="btn btn-circle btn-ghost btn-sm" onClick={onClose} aria-label="Close client history">x</button>
          </div>
        </div>

        <div className="max-h-[calc(88vh-8rem)] overflow-y-auto bg-base-200/60 p-4">
          {loading ? (
            <div className="grid gap-3">
              <div className="skeleton h-20 rounded-box" />
              <div className="skeleton h-16 rounded-box" />
              <div className="skeleton h-16 rounded-box" />
            </div>
          ) : history ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-box border border-base-300 bg-base-100 p-3 text-center">
                  <p className="text-lg font-bold">{history.summary.leadCount}</p>
                  <p className="text-[11px] text-base-content/55">Enquiries</p>
                </div>
                <div className="rounded-box border border-base-300 bg-base-100 p-3 text-center">
                  <p className="text-lg font-bold">{history.summary.projectCount}</p>
                  <p className="text-[11px] text-base-content/55">Projects</p>
                </div>
                <div className="rounded-box border border-base-300 bg-base-100 p-3 text-center">
                  <p className="text-lg font-bold">{history.summary.wonCount}</p>
                  <p className="text-[11px] text-base-content/55">Won</p>
                </div>
              </div>

              <div className="mt-3 grid gap-2">
                {history.leads.map((item) => (
                  <div key={item.id} className={`rounded-box border p-3 ${item.id === lead.id ? "border-primary bg-primary/10" : "border-base-300 bg-base-100"}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{item.projectName || "No project"}</p>
                        <p className="mt-0.5 text-xs text-base-content/60">
                          {item.assignedAgentName || "Unassigned"} - {new Date(item.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap justify-end gap-1">
                        <span className={`badge badge-sm capitalize ${agentStatusBadge(item.status)}`}>{item.status}</span>
                        {item.duplicateOfLeadId ? <span className="badge badge-warning badge-sm">Duplicate</span> : null}
                        {item.id === lead.id ? <span className="badge badge-primary badge-sm">Current</span> : null}
                      </div>
                    </div>
                    <div className="mt-2 grid gap-1 text-xs text-base-content/60 sm:grid-cols-2">
                      <span className="truncate">{item.phone || "No phone"}</span>
                      <span className="truncate">{item.email || "No email"}</span>
                    </div>
                  </div>
                ))}
                {history.leads.length === 0 ? <div className="rounded-box bg-base-100 p-4 text-sm text-base-content/60">No history found.</div> : null}
              </div>
            </>
          ) : (
            <div className="rounded-box bg-base-100 p-4 text-sm text-base-content/60">Client history is not available.</div>
          )}
        </div>

        <div className="flex justify-end border-t border-base-300 bg-base-100 p-4">
          <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
        </div>
      </SystemDialogPanel>
      <form method="dialog" className="modal-backdrop">
        <button type="button" onClick={onClose}>close</button>
      </form>
    </dialog>
  );
}

function RemarkDialog({
  lead,
  currentUser,
  remarks,
  loading,
  saving,
  editingRemarkId,
  editingBody,
  newRemark,
  onClose,
  onNewRemarkChange,
  onEditingBodyChange,
  onStartEdit,
  onCancelEdit,
  onSubmit,
  onSubmitEdit
}: {
  lead: Lead | null;
  currentUser: User | null;
  remarks: LeadRemark[];
  loading: boolean;
  saving: boolean;
  editingRemarkId: string | null;
  editingBody: string;
  newRemark: string;
  onClose: () => void;
  onNewRemarkChange: (value: string) => void;
  onEditingBodyChange: (value: string) => void;
  onStartEdit: (remark: LeadRemark) => void;
  onCancelEdit: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onSubmitEdit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  if (!lead) return null;

  return (
    <dialog className="modal modal-open">
      <SystemDialogPanel scroll className="p-0">
        <div className="border-b border-base-300 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold">{lead.fullName}</h3>
              <p className="text-sm text-base-content/60">{lead.email || lead.phone || "Lead remarks"}</p>
            </div>
            <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>Close</button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-base-200 p-4">
          {loading ? <div className="loading loading-spinner mx-auto block" /> : null}
          {!loading && remarks.length === 0 ? (
            <div className="rounded-box bg-base-100 p-4 text-center text-sm text-base-content/60">No remarks yet. Add the first manual action note.</div>
          ) : null}
          {remarks.map((remark) => {
            const isMine = remark.authorId === currentUser?.id;
            const isEditing = editingRemarkId === remark.id;
            return (
              <div key={remark.id} className={`chat ${isMine ? "chat-end" : "chat-start"}`}>
                <div className="chat-header mb-1 text-xs text-base-content/60">
                  {remark.author?.name || "Unknown user"}
                  <time className="ms-2">{new Date(remark.createdAt).toLocaleString()}</time>
                  {remark.updatedAt !== remark.createdAt ? <span className="ms-2">edited</span> : null}
                </div>
                <div className={`chat-bubble max-w-[86%] whitespace-pre-wrap break-words ${isMine ? "chat-bubble-primary" : "bg-base-100 text-base-content"}`}>
                  {isEditing ? (
                    <form className="grid min-w-64 gap-2" onSubmit={onSubmitEdit}>
                      <textarea className="textarea textarea-bordered min-h-28" value={editingBody} onChange={(event) => onEditingBodyChange(event.target.value)} autoFocus />
                      <div className="flex justify-end gap-2">
                        <button type="button" className="btn btn-ghost btn-xs" onClick={onCancelEdit}>Cancel</button>
                        <button className="btn btn-primary btn-xs" disabled={saving}>Save</button>
                      </div>
                    </form>
                  ) : (
                    remark.body
                  )}
                </div>
                {isMine && !isEditing ? (
                  <div className="chat-footer mt-1">
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => onStartEdit(remark)}>
                      <Edit3 size={13} /> Edit
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <form className="border-t border-base-300 bg-base-100 p-4" onSubmit={onSubmit}>
          <div className="flex gap-2">
            <textarea
              className="textarea textarea-bordered min-h-12 flex-1"
              placeholder="Add a manual remark or action history note..."
              value={newRemark}
              onChange={(event) => onNewRemarkChange(event.target.value)}
            />
            <button className="btn btn-primary self-end" disabled={saving || !newRemark.trim()}>
              Add
            </button>
          </div>
        </form>
      </SystemDialogPanel>
      <form method="dialog" className="modal-backdrop">
        <button type="button" onClick={onClose}>close</button>
      </form>
    </dialog>
  );
}

function FollowUpDialog({
  lead,
  general,
  saving,
  onClose,
  onSave,
  onClear
}: {
  lead: Lead | null;
  general: GeneralSettings;
  saving: boolean;
  onClose: () => void;
  onSave: (lead: Lead, followUpAt: string, followUpNote: string) => Promise<void>;
  onClear: (lead: Lead) => Promise<void>;
}) {
  const [followUpAt, setFollowUpAt] = useState("");
  const [followUpNote, setFollowUpNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);

  useEffect(() => {
    if (!lead) return;
    setFollowUpAt(toDatetimeLocal(lead.followUpAt));
    setFollowUpNote(lead.followUpNote ?? "");
    setEditing(false);
    setConfirmingClear(false);
  }, [lead]);

  if (!lead) return null;

  const hasAppointment = Boolean(lead.followUpAt);

  return (
    <dialog className="modal modal-open">
      <SystemDialogPanel>
        <div className="flex items-start gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-box bg-primary/15 text-primary">
            <CalendarDays size={22} />
          </div>
          <div>
            <h3 className="text-lg font-semibold">Appointment</h3>
            <p className="mt-1 text-sm text-base-content/60">{lead.fullName}</p>
          </div>
        </div>
        {confirmingClear ? (
          <>
            <div className="mt-4 rounded-box border border-warning/30 bg-warning/10 p-4">
              <p className="font-semibold">Clear this appointment?</p>
              <p className="mt-1 text-sm leading-6 text-base-content/65">
                This removes the appointment time and note from {lead.fullName}. The lead will no longer appear in the appointment schedule.
              </p>
            </div>
            <div className="modal-action flex-wrap">
              <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => setConfirmingClear(false)}>Cancel</button>
              <button type="button" className="btn btn-warning" disabled={saving} onClick={() => onClear(lead)}>
                {saving ? <span className="loading loading-spinner loading-sm" /> : null}
                Clear Appointment
              </button>
            </div>
          </>
        ) : editing ? (
          <>
            <div className="mt-4 grid gap-3">
              <label className="grid gap-1.5">
                <span className="text-sm font-medium">Appointment time</span>
                <input className="input input-bordered" type="datetime-local" value={followUpAt} onChange={(event) => setFollowUpAt(event.target.value)} />
              </label>
              <label className="grid gap-1.5">
                <span className="text-sm font-medium">Appointment note</span>
                <textarea className="textarea textarea-bordered min-h-24" value={followUpNote} maxLength={300} onChange={(event) => setFollowUpNote(event.target.value)} placeholder="Call back, send brochure, confirm documents..." />
              </label>
            </div>
            <div className="modal-action flex-wrap">
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={saving || !followUpAt} onClick={() => onSave(lead, followUpAt, followUpNote)}>
                {saving ? <span className="loading loading-spinner loading-sm" /> : <CalendarDays size={18} />}
                Save Appointment
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="mt-4 grid gap-3">
              {hasAppointment ? (
                <>
                  <div className="rounded-box border border-base-300 bg-base-200/60 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-base-content/50">Appointment time</p>
                    <p className="mt-1 font-semibold">{formatWorkspaceDateTime(lead.followUpAt!, general)}</p>
                  </div>
                  <div className="rounded-box border border-base-300 bg-base-200/60 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-base-content/50">Appointment note</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm">{lead.followUpNote || "No note added."}</p>
                  </div>
                </>
              ) : (
                <div className="rounded-box border border-dashed border-base-300 bg-base-200/60 p-4 text-center">
                  <p className="font-semibold">No appointment set</p>
                  <p className="mt-1 text-sm text-base-content/60">Add an appointment time and note for this lead.</p>
                </div>
              )}
            </div>
            <div className="modal-action flex-wrap">
              <button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
              {hasAppointment ? <button type="button" className="btn btn-outline" disabled={saving} onClick={() => setConfirmingClear(true)}>Clear</button> : null}
              <button type="button" className="btn btn-primary" onClick={() => setEditing(true)}>
                <CalendarDays size={18} />
                {hasAppointment ? "Edit Appointment" : "Add Appointment"}
              </button>
            </div>
          </>
        )}
      </SystemDialogPanel>
      <form method="dialog" className="modal-backdrop">
        <button type="button" onClick={onClose}>close</button>
      </form>
    </dialog>
  );
}

export default function LeadsPage() {
  const general = useWorkspaceSettings();
  const searchParams = useSearchParams();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [agents, setAgents] = useState<User[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationSettings>(defaultIntegrationSettings);
  const [viewMode, setViewMode] = useState<"auto" | "table" | "cards">("auto");
  const [leadQuery, setLeadQuery] = useState(readInitialParam("search") ?? "");
  const debouncedLeadQuery = useDebouncedValue(leadQuery);
  const [statusFilter, setStatusFilter] = useState<LeadStatusFilter>(readLeadStatusParam(readInitialParam("status")));
  const [temperatureFilter, setTemperatureFilter] = useState<TemperatureFilter>(readTemperatureParam(readInitialParam("temperature")));
  const [valueRangeFilter, setValueRangeFilter] = useState<ValueRangeFilter>(readValueRangeParam(readInitialParam("valueRange")));
  const [projectFilter, setProjectFilter] = useState(readInitialParam("projectId") ?? "all");
  const [whatsappFilter, setWhatsappFilter] = useState<"all" | "sent" | "not_sent">(() => {
    const value = readInitialParam("whatsapp");
    return value === "sent" || value === "not_sent" ? value : "all";
  });
  const [assignedFilter, setAssignedFilter] = useState(() => {
    const value = readInitialParam("assigned");
    return value === "unassigned" || value === "assigned" ? value : "all";
  });
  const [followUpFilter, setFollowUpFilter] = useState(readInitialParam("followUp") === "due" ? "due" : "all");
  const [staleFilter, setStaleFilter] = useState(readInitialParam("stale") === "true" ? "true" : "false");
  const [activeFilter, setActiveFilter] = useState(readInitialParam("active") === "true" ? "true" : "false");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(general.recordsPerPage);
  const [totalRows, setTotalRows] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [sendingLeadId, setSendingLeadId] = useState<string | null>(null);
  const [updatingLeadId, setUpdatingLeadId] = useState<string | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [detailLead, setDetailLead] = useState<Lead | null>(null);
  const [detailTimeline, setDetailTimeline] = useState<LeadTimelineEvent[]>([]);
  const [loadingTimeline, setLoadingTimeline] = useState(false);
  const [remarkLead, setRemarkLead] = useState<Lead | null>(null);
  const [followUpLead, setFollowUpLead] = useState<Lead | null>(null);
  const [whatsappLead, setWhatsappLead] = useState<Lead | null>(null);
  const [clientHistoryLead, setClientHistoryLead] = useState<Lead | null>(null);
  const [clientHistory, setClientHistory] = useState<LeadClientHistory | null>(null);
  const [loadingClientHistory, setLoadingClientHistory] = useState(false);
  const [remarks, setRemarks] = useState<LeadRemark[]>([]);
  const [loadingRemarks, setLoadingRemarks] = useState(false);
  const [savingRemark, setSavingRemark] = useState(false);
  const [savingFollowUp, setSavingFollowUp] = useState(false);
  const [newRemark, setNewRemark] = useState("");
  const [editingRemarkId, setEditingRemarkId] = useState<string | null>(null);
  const [editingRemarkBody, setEditingRemarkBody] = useState("");
  const [leadFiltersOpen, setLeadFiltersOpen] = useState(false);
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const loadInFlightRef = useRef(false);
  const visibleLeadIdsRef = useRef<Set<string>>(new Set());
  const highlightTimeoutsRef = useRef<number[]>([]);
  const [freshLeadIds, setFreshLeadIds] = useState<Set<string>>(new Set());
  const [focusedLeadId, setFocusedLeadId] = useState(readInitialParam("focusLeadId"));
  const isAgent = role === "agent";

  useEffect(() => {
    const nextFocusLeadId = searchParams.get("focusLeadId");
    if (!nextFocusLeadId) return;

    setFocusedLeadId(nextFocusLeadId);
    setLeadQuery(searchParams.get("search") ?? "");
    setStatusFilter("all");
    setTemperatureFilter("all");
    setValueRangeFilter("all");
    setProjectFilter("all");
    setWhatsappFilter("all");
    setAssignedFilter("all");
    setFollowUpFilter("all");
    setStaleFilter("false");
    setActiveFilter("false");
    setPage(1);
    setLeadFiltersOpen(false);
  }, [searchParams]);

  const load = useCallback(async (options: { silent?: boolean; highlightLeadId?: string | null } = {}) => {
    if (loadInFlightRef.current && options.silent) return;
    loadInFlightRef.current = true;

    try {
      const storedUser = getStoredUser();
      const currentRole = storedUser?.role ?? null;
      const [leadRows, agentRows, projectRows, settingsRows] = await Promise.all([
        api.leads({
          page,
          limit,
          search: debouncedLeadQuery,
          status: statusFilter,
          temperature: temperatureFilter,
          valueRange: valueRangeFilter,
          projectId: projectFilter,
          whatsapp: currentRole === "agent" ? "all" : whatsappFilter,
          assigned: assignedFilter,
          followUp: followUpFilter,
          stale: staleFilter,
          active: activeFilter
        }),
        currentRole === "agent" ? Promise.resolve([]) : api.recommendedAgents(),
        api.projects({ page: 1, limit: 100 }),
        api.settings()
      ]);
      const previousLeadIds = visibleLeadIdsRef.current;
      const currentLeadIds = leadRows.items.map((lead) => lead.id);
      const currentLeadIdSet = new Set(currentLeadIds);
      const newLeadIds = options.highlightLeadId
        ? currentLeadIdSet.has(options.highlightLeadId) ? [options.highlightLeadId] : []
        : [];

      if (options.silent && newLeadIds.length > 0) {
        setFreshLeadIds((current) => {
          const next = new Set(current);
          for (const id of next) {
            if (!currentLeadIdSet.has(id)) next.delete(id);
          }
          newLeadIds.forEach((id) => next.add(id));
          return next;
        });
        toast.info(newLeadIds.length === 1 ? "New lead received" : `${newLeadIds.length} new leads received`);
        const timeoutId = window.setTimeout(() => {
          setFreshLeadIds((current) => {
            const next = new Set(current);
            newLeadIds.forEach((id) => next.delete(id));
            return next;
          });
        }, 8000);
        highlightTimeoutsRef.current.push(timeoutId);
      }

      visibleLeadIdsRef.current = currentLeadIdSet;
      setCurrentUser(storedUser);
      setRole(currentRole);
      setLeads(leadRows.items);
      setAgents(withSelfAssignmentOption(agentRows, storedUser));
      setProjects(projectRows.items);
      setTotalRows(leadRows.total);
      setTotalPages(leadRows.totalPages);
      setIntegrations(mergeIntegrationSettings(settingsRows.integrations));
      setDetailLead((current) => current ? leadRows.items.find((lead) => lead.id === current.id) ?? current : current);
      setRemarkLead((current) => current ? leadRows.items.find((lead) => lead.id === current.id) ?? current : current);
      setFollowUpLead((current) => current ? leadRows.items.find((lead) => lead.id === current.id) ?? current : current);
      setWhatsappLead((current) => current ? leadRows.items.find((lead) => lead.id === current.id) ?? current : current);
      setClientHistoryLead((current) => current ? leadRows.items.find((lead) => lead.id === current.id) ?? current : current);
    } catch (err) {
      if (!options.silent) {
        toast.error(err instanceof Error ? err.message : "Failed to load leads");
      }
    } finally {
      loadInFlightRef.current = false;
    }
  }, [page, limit, debouncedLeadQuery, statusFilter, temperatureFilter, valueRangeFilter, projectFilter, whatsappFilter, assignedFilter, followUpFilter, staleFilter, activeFilter, toast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!detailLead) {
      setDetailTimeline([]);
      setLoadingTimeline(false);
      return;
    }

    let cancelled = false;
    setLoadingTimeline(true);
    api.leadTimeline(detailLead.id)
      .then((events) => {
        if (!cancelled) setDetailTimeline(events);
      })
      .catch((err) => {
        if (!cancelled) {
          setDetailTimeline([]);
          toast.error(err instanceof Error ? err.message : "Failed to load lead timeline");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingTimeline(false);
      });

    return () => {
      cancelled = true;
    };
  }, [detailLead?.id, toast]);

  useEffect(() => {
    const token = getToken();
    if (!token || isTokenExpired(token)) return;

    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let fallbackTimer: number | null = null;
    let reconnectAttempts = 0;
    let closedByComponent = false;

    const connect = async () => {
      const { ticket } = await api.realtimeTicket();
      if (closedByComponent) return;
      socket = new WebSocket(getLeadRealtimeUrl(ticket));

      socket.onopen = () => {
        reconnectAttempts = 0;
        if (fallbackTimer) {
          window.clearInterval(fallbackTimer);
          fallbackTimer = null;
        }
      };

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as { type?: string; leadId?: string };
          if (payload.type?.startsWith("lead.")) {
            load({ silent: true, highlightLeadId: payload.type === "lead.created" ? payload.leadId ?? null : null });
          }
        } catch {
          // Ignore non-JSON keepalive or proxy messages.
        }
      };

      socket.onclose = () => {
        if (closedByComponent) return;
        if (reconnectAttempts >= 5) {
          if (!fallbackTimer) {
            fallbackTimer = window.setInterval(() => {
              if (document.visibilityState === "visible") {
                load({ silent: true });
              }
            }, 30000);
          }
          return;
        }
        const delay = Math.min(30000, 1000 * 2 ** reconnectAttempts);
        reconnectAttempts += 1;
        reconnectTimer = window.setTimeout(() => {
          connect().catch(() => undefined);
        }, delay);
      };
    };

    connect().catch(() => undefined);

    return () => {
      closedByComponent = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (fallbackTimer) window.clearInterval(fallbackTimer);
      socket?.close();
    };
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [limit, debouncedLeadQuery, statusFilter, temperatureFilter, valueRangeFilter, projectFilter, whatsappFilter, assignedFilter, followUpFilter, staleFilter, activeFilter]);

  useEffect(() => {
    if (!focusedLeadId) return;
    const leadExists = leads.some((lead) => lead.id === focusedLeadId);
    if (!leadExists) return;

    const timeoutId = window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>(`[data-lead-id="${CSS.escape(focusedLeadId)}"]`);
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 150);

    const clearId = window.setTimeout(() => {
      setFocusedLeadId(null);
      const params = new URLSearchParams(window.location.search);
      params.delete("focusLeadId");
      const query = params.toString();
      window.history.replaceState(null, "", query ? `/leads?${query}` : "/leads");
    }, 3000);

    return () => {
      window.clearTimeout(timeoutId);
      window.clearTimeout(clearId);
    };
  }, [focusedLeadId, leads]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const applyDefaultView = () => setViewMode((current) => (current === "auto" ? (media.matches ? "table" : "cards") : current));
    applyDefaultView();
    media.addEventListener("change", applyDefaultView);
    return () => media.removeEventListener("change", applyDefaultView);
  }, []);

  useEffect(() => {
    return () => {
      highlightTimeoutsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
    };
  }, []);

  async function createLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setCreating(true);
    try {
      await api.createLead({
        fullName: String(form.get("fullName")),
        email: String(form.get("email") || ""),
        phone: String(form.get("phone") || ""),
        source: "manual",
        projectId: String(form.get("projectId") || "") || null
      });
      formElement.reset();
      toast.success("Lead created");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create lead");
    } finally {
      setCreating(false);
    }
  }

  async function assignLead(leadId: string, agentId: string) {
    if (!agentId) return;
    try {
      await api.assignLead(leadId, agentId);
      toast.success("Lead assigned");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to assign lead");
    }
  }

  async function unassignLead(leadId: string) {
    try {
      await api.unassignLead(leadId);
      toast.success("Lead unassigned");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to unassign lead");
    }
  }

  async function updateLeadStatus(lead: Lead, status: Lead["status"]) {
    setUpdatingLeadId(lead.id);
    try {
      await api.updateLead(lead.id, { status });
      toast.success(`Lead moved to ${agentStatusLabel(status)}`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update lead");
    } finally {
      setUpdatingLeadId(null);
    }
  }

  async function saveFollowUp(lead: Lead, followUpAt: string, followUpNote: string) {
    setSavingFollowUp(true);
    try {
      await api.updateLead(lead.id, {
        followUpAt: new Date(followUpAt).toISOString(),
        followUpNote: followUpNote.trim() || null
      });
      toast.success("Appointment saved");
      setFollowUpLead(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save appointment");
    } finally {
      setSavingFollowUp(false);
    }
  }

  async function clearFollowUp(lead: Lead) {
    setSavingFollowUp(true);
    try {
      await api.updateLead(lead.id, { followUpAt: null, followUpNote: null });
      toast.success("Appointment cleared");
      setFollowUpLead(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to clear appointment");
    } finally {
      setSavingFollowUp(false);
    }
  }

  async function sendLeadWhatsapp(lead: Lead) {
    if (!lead.assignedAgentId) {
      toast.error("Assign the lead before sending WhatsApp");
      return;
    }
    if (!lead.assignedAgent?.phone) {
      toast.error("Assigned agent has no WhatsApp number");
      return;
    }

    setSendingLeadId(lead.id);
    try {
      await api.sendWasapbotMessage({
        leadId: lead.id,
        number: lead.assignedAgent.phone,
        message: renderLeadWhatsappMessage(integrations.wasapbotAssignmentTemplate, lead, general, projects)
      });
      toast.success("WhatsApp message sent");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send WhatsApp message");
    } finally {
      setSendingLeadId(null);
      setWhatsappLead(null);
    }
  }

  async function openRemarks(lead: Lead) {
    setRemarkLead(lead);
    setRemarks([]);
    setNewRemark("");
    setEditingRemarkId(null);
    setEditingRemarkBody("");
    setLoadingRemarks(true);
    try {
      setRemarks(await api.leadRemarks(lead.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load remarks");
    } finally {
      setLoadingRemarks(false);
    }
  }

  async function openClientHistory(lead: Lead) {
    setClientHistoryLead(lead);
    setClientHistory(null);
    setLoadingClientHistory(true);
    try {
      setClientHistory(await api.leadClientHistory(lead.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load client history");
    } finally {
      setLoadingClientHistory(false);
    }
  }

  function closeClientHistory() {
    setClientHistoryLead(null);
    setClientHistory(null);
    setLoadingClientHistory(false);
  }

  function closeRemarks() {
    setRemarkLead(null);
    setRemarks([]);
    setNewRemark("");
    setEditingRemarkId(null);
    setEditingRemarkBody("");
  }

  async function submitRemark(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!remarkLead || !newRemark.trim()) return;
    setSavingRemark(true);
    try {
      const saved = await api.createLeadRemark(remarkLead.id, newRemark);
      setRemarks((current) => [...current, saved]);
      setNewRemark("");
      toast.success("Remark added");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add remark");
    } finally {
      setSavingRemark(false);
    }
  }

  async function submitRemarkEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!remarkLead || !editingRemarkId || !editingRemarkBody.trim()) return;
    setSavingRemark(true);
    try {
      const saved = await api.updateLeadRemark(remarkLead.id, editingRemarkId, editingRemarkBody);
      setRemarks((current) => current.map((remark) => remark.id === saved.id ? saved : remark));
      setEditingRemarkId(null);
      setEditingRemarkBody("");
      toast.success("Remark updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update remark");
    } finally {
      setSavingRemark(false);
    }
  }

  const metrics = useMemo(() => {
    const totalEstimatedValue = leads.reduce((sum, lead) => sum + getLeadValue(lead, projects), 0);
    const activeLeads = leads.filter((lead) => lead.status !== "won" && lead.status !== "lost");
    const openLeads = leads.filter((lead) => lead.status === "new" || lead.status === "qualified");
    const inProgressLeads = leads.filter((lead) => lead.status === "contacted");
    const completedLast30Days = leads.filter((lead) => lead.status === "won" && isWithinLast30Days(lead.updatedAt || lead.createdAt));
    return {
      totalEstimatedValue,
      unassignedLeads: leads.filter((lead) => !lead.assignedAgentId).length,
      leadsToday: leads.filter((lead) => isSameLocalDay(lead.createdAt)).length,
      leadsLast30Days: leads.filter((lead) => isWithinLast30Days(lead.createdAt)).length,
      activeLeads: activeLeads.length,
      openLeads: openLeads.length,
      inProgressLeads: inProgressLeads.length,
      completedLast30Days: completedLast30Days.length
    };
  }, [leads, projects]);

  const visibleLeads = leads;

  return (
    <AppShell
      title={isAgent ? "Manage Leads" : "Leads"}
      description={isAgent ? "Work your assigned leads from open to accepted and complete." : "Prioritize, qualify, assign projects, and route inbound accounts to the right agent."}
      actions={
        isAgent ? null : <>

          <button className="btn btn-primary" onClick={() => document.getElementById("new-lead-modal")?.click()}>
            <Plus size={18} />
            New Lead
          </button>
        </>
      }
    >
      <input type="checkbox" id="new-lead-modal" className="modal-toggle" />
      <div className="modal">
        <div className="modal-box">
          <h3 className="font-bold text-lg">New Lead</h3>
          <form className="mt-4 grid gap-3" onSubmit={createLead}>
            <input name="fullName" className="input input-bordered" placeholder="Full name" required />
            <input name="email" className="input input-bordered" placeholder="Email" type="email" />
            <input name="phone" className="input input-bordered" placeholder="Phone" />
            <select name="projectId" className="select select-bordered">
              <option value="">No project</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>{project.name}</option>
              ))}
            </select>
            <div className="modal-action">
              <label htmlFor="new-lead-modal" className="btn">Cancel</label>
              <button className="btn btn-primary" disabled={creating}>Create</button>
            </div>
          </form>
        </div>
        <label className="modal-backdrop" htmlFor="new-lead-modal">Close</label>
      </div>

      <CompactMetricRail>
        {isAgent ? (
          <>
            <CompactMetricPill label="Open" value={String(metrics.openLeads)} tone="bg-warning/15" />
            <CompactMetricPill label="In Progress" value={String(metrics.inProgressLeads)} tone="bg-info/15" />
            <CompactMetricPill label="Done 30d" value={String(metrics.completedLast30Days)} tone="bg-success/15" />
            <CompactMetricPill label="Active" value={String(metrics.activeLeads)} />
          </>
        ) : (
          <>
            <CompactMetricPill label="Value" value={formatCompactMoney(metrics.totalEstimatedValue, general)} tone="bg-success/15" />
            <CompactMetricPill label="Unassigned" value={String(metrics.unassignedLeads)} tone="bg-warning/15" />
            <CompactMetricPill label="Today" value={String(metrics.leadsToday)} tone="bg-info/15" />
            <CompactMetricPill label="30 Days" value={String(metrics.leadsLast30Days)} />
          </>
        )}
      </CompactMetricRail>

      <div className="hidden gap-4 md:grid md:grid-cols-2 xl:grid-cols-4">
        {isAgent ? (
          <>
            <MetricCard label="Current Open" value={String(metrics.openLeads)} delta="Needs action" tone="text-warning" icon={TimerReset} />
            <MetricCard label="In Progress" value={String(metrics.inProgressLeads)} delta="Accepted" icon={Activity} />
            <MetricCard label="Completed 30 Days" value={String(metrics.completedLast30Days)} delta="Rolling month" icon={CheckCircle2} />
            <MetricCard label="Active Workload" value={String(metrics.activeLeads)} delta="On hand" icon={UsersRound} />
          </>
        ) : (
          <>
            <MetricCard label="Estimated Value" value={formatMoney(metrics.totalEstimatedValue, general)} delta="Total" icon={CircleDollarSign} />
            <MetricCard label="Unassigned Leads" value={String(metrics.unassignedLeads)} delta="Needs owner" tone="text-warning" icon={UserRoundCheck} />
            <MetricCard label="Leads Today" value={String(metrics.leadsToday)} delta="Today" icon={CalendarDays} />
            <MetricCard label="Last 30 Days" value={String(metrics.leadsLast30Days)} delta="Rolling month" icon={UsersRound} />
          </>
        )}
      </div>

      <SectionCard title={isAgent ? "Assigned Lead Workspace" : "Lead Workspace"} description={isAgent ? "Accept, contact, complete, or close your assigned leads." : "Mobile-friendly cards for project routing and agent assignment."}>
        <div className="sticky top-0 z-[120] -mx-3 mt-2 border-y border-base-300 bg-base-100/95 px-3 py-2 shadow-sm backdrop-blur md:hidden">
          <div className="grid grid-cols-[minmax(0,1fr)_3rem] gap-2">
            <SearchControl value={leadQuery} placeholder="Search leads..." onChange={setLeadQuery} className="max-w-none" />
            <button type="button" className="btn btn-square btn-primary" aria-label="Open filters" onClick={() => setLeadFiltersOpen(true)}>
              <SlidersHorizontal size={18} />
            </button>
          </div>
          <TablePagination
            page={page}
            limit={limit}
            total={totalRows}
            totalPages={totalPages}
            onPageChange={setPage}
            onLimitChange={setLimit}
            position="top"
            mobileInline
          />
        </div>

        <div className={`hidden rounded-box border border-base-300 bg-base-200/40 shadow-sm md:block ${isAgent ? "mt-3 p-2 md:mt-5 md:p-3" : "mt-5 p-3"}`}>
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
              <div className={`shrink-0 place-items-center rounded-box bg-primary/10 text-primary ${isAgent ? "hidden size-10 md:grid" : "grid size-10"}`}>
                <Search size={18} />
              </div>
              <SearchControl value={leadQuery} placeholder={isAgent ? "Search leads..." : "Search by lead, phone, project, agent..."} onChange={setLeadQuery} className="max-w-none sm:max-w-xl" />
            </div>
            <div className={`flex-wrap items-center gap-2 ${isAgent ? "hidden md:flex" : "flex"}`}>
              <span className="hidden text-xs font-semibold uppercase tracking-wide text-base-content/50 sm:inline">View</span>
              <div className="join">
                <button className={`btn join-item btn-sm ${viewMode === "table" ? "btn-primary" : "btn-ghost bg-base-100"}`} onClick={() => setViewMode("table")} type="button">
                  <List size={16} />
                  Table
                </button>
                <button className={`btn join-item btn-sm ${viewMode === "cards" ? "btn-primary" : "btn-ghost bg-base-100"}`} onClick={() => setViewMode("cards")} type="button">
                  <LayoutGrid size={16} />
                  Cards
                </button>
              </div>
            </div>
          </div>

          <div className={`flex flex-col gap-2 border-t border-base-300 lg:flex-row lg:items-center lg:justify-between ${isAgent ? "mt-2 pt-2 md:mt-3 md:pt-3" : "mt-3 pt-3"}`}>
            <div className={`items-center gap-2 text-xs font-semibold uppercase tracking-wide text-base-content/55 ${isAgent ? "hidden md:inline-flex" : "inline-flex"}`}>
              <SlidersHorizontal size={15} />
              Filters
            </div>
            <div className={`grid gap-2 ${isAgent ? "grid-cols-2" : "sm:grid-cols-2"} lg:flex lg:flex-wrap lg:justify-end`}>
              <FilterSelect value={statusFilter} onChange={setStatusFilter} label="Status" className="w-full lg:w-44">
                <option value="all">All statuses</option>
                <option value="open">Open work</option>
                <option value="accepted">Accepted</option>
                <option value="new">New</option>
                <option value="qualified">{isAgent ? "Open" : "Qualified"}</option>
                <option value="contacted">{isAgent ? "Accepted" : "Contacted"}</option>
                <option value="won">{isAgent ? "Complete" : "Won"}</option>
                <option value="lost">{isAgent ? "Closed" : "Lost"}</option>
              </FilterSelect>
              <FilterSelect value={temperatureFilter} onChange={setTemperatureFilter} label="Temperature" icon={TimerReset} className="w-full lg:w-44">
                <option value="all">All temperatures</option>
                <option value="hot">Hot</option>
                <option value="warm">Warm</option>
                <option value="cold">Cold</option>
              </FilterSelect>
              <FilterSelect value={valueRangeFilter} onChange={setValueRangeFilter} label="Value range" icon={CircleDollarSign} className="w-full lg:w-48">
                <option value="all">All values</option>
                <option value="under_250k">Under 250k</option>
                <option value="250k_500k">250k - 500k</option>
                <option value="500k_1m">500k - 1m</option>
                <option value="1m_plus">1m+</option>
              </FilterSelect>
              <FilterSelect value={projectFilter} onChange={setProjectFilter} label="Project" icon={FolderKanban} className="w-full lg:w-52">
                <option value="all">All projects</option>
                <option value="none">No project</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>{project.name}</option>
                ))}
              </FilterSelect>
              {!isAgent ? (
                <FilterSelect value={whatsappFilter} onChange={setWhatsappFilter} label="WhatsApp" icon={Send} className="w-full lg:w-48">
                  <option value="all">All WhatsApp</option>
                  <option value="sent">Forwarded</option>
                  <option value="not_sent">Not forwarded</option>
                </FilterSelect>
              ) : null}
            </div>
          </div>
        </div>

        {leadFiltersOpen ? (
          <dialog className="modal modal-open md:hidden">
            <div className="modal-box max-h-[80vh] max-w-sm overflow-visible p-0">
              <div className="flex items-center justify-between border-b border-base-300 p-4">
                <h3 className="text-base font-semibold">Filters</h3>
                <button type="button" className="btn btn-circle btn-ghost btn-sm" onClick={() => setLeadFiltersOpen(false)}>x</button>
              </div>
              <div className="grid gap-3 overflow-visible p-4">
                <FilterSelect value={statusFilter} onChange={setStatusFilter} label="Status" className="w-full">
                  <option value="all">All statuses</option>
                  <option value="open">Open work</option>
                  <option value="accepted">Accepted</option>
                  <option value="new">New</option>
                  <option value="qualified">{isAgent ? "Open" : "Qualified"}</option>
                  <option value="contacted">{isAgent ? "Accepted" : "Contacted"}</option>
                  <option value="won">{isAgent ? "Complete" : "Won"}</option>
                  <option value="lost">{isAgent ? "Closed" : "Lost"}</option>
                </FilterSelect>
                <FilterSelect value={temperatureFilter} onChange={setTemperatureFilter} label="Temperature" icon={TimerReset} className="w-full">
                  <option value="all">All temperatures</option>
                  <option value="hot">Hot</option>
                  <option value="warm">Warm</option>
                  <option value="cold">Cold</option>
                </FilterSelect>
                <FilterSelect value={valueRangeFilter} onChange={setValueRangeFilter} label="Value range" icon={CircleDollarSign} className="w-full">
                  <option value="all">All values</option>
                  <option value="under_250k">Under 250k</option>
                  <option value="250k_500k">250k - 500k</option>
                  <option value="500k_1m">500k - 1m</option>
                  <option value="1m_plus">1m+</option>
                </FilterSelect>
                <FilterSelect value={projectFilter} onChange={setProjectFilter} label="Project" icon={FolderKanban} className="w-full">
                  <option value="all">All projects</option>
                  <option value="none">No project</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>{project.name}</option>
                  ))}
                </FilterSelect>
                {!isAgent ? (
                  <FilterSelect value={whatsappFilter} onChange={setWhatsappFilter} label="WhatsApp" icon={Send} className="w-full">
                    <option value="all">All WhatsApp</option>
                    <option value="sent">Forwarded</option>
                    <option value="not_sent">Not forwarded</option>
                  </FilterSelect>
                ) : null}
                {!isAgent ? (
                  <div className="join w-full">
                    <button className={`btn join-item btn-sm flex-1 ${viewMode === "table" ? "btn-primary" : "btn-ghost bg-base-100"}`} onClick={() => setViewMode("table")} type="button">
                      <List size={16} />
                      Table
                    </button>
                    <button className={`btn join-item btn-sm flex-1 ${viewMode === "cards" ? "btn-primary" : "btn-ghost bg-base-100"}`} onClick={() => setViewMode("cards")} type="button">
                      <LayoutGrid size={16} />
                      Cards
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
            <form method="dialog" className="modal-backdrop">
              <button type="button" onClick={() => setLeadFiltersOpen(false)}>close</button>
            </form>
          </dialog>
        ) : null}

        <div className="hidden md:block">
          <TablePagination
            page={page}
            limit={limit}
            total={totalRows}
            totalPages={totalPages}
            onPageChange={setPage}
            onLimitChange={setLimit}
            position="top"
          />
        </div>

        {isAgent ? (
          <div className="mt-1 grid gap-px md:hidden">
            {visibleLeads.map((lead) => (
              <AgentLeadMobileItem
                key={lead.id}
                lead={lead}
                projects={projects}
                updating={updatingLeadId === lead.id}
                template={integrations.whatsappPreMessageTemplate}
                general={general}
                onStatusChange={updateLeadStatus}
                onRemarks={openRemarks}
                onFollowUp={setFollowUpLead}
                onClientHistory={openClientHistory}
                onView={setDetailLead}
                isFresh={freshLeadIds.has(lead.id)}
                isFocused={focusedLeadId === lead.id}
              />
            ))}
            {visibleLeads.length === 0 ? <div className="rounded-box bg-base-200 p-4 text-center text-sm text-base-content/60">No assigned leads found.</div> : null}
          </div>
        ) : null}

        <div className={isAgent ? "hidden md:block" : ""}>
        {viewMode === "cards" ? null : (
          <div className={`mt-4 overflow-x-auto rounded-box border border-base-300 ${viewMode === "auto" ? "hidden md:block" : "block"}`}>
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th><th>Project</th>
                  {!isAgent ? <th>Status</th> : null}
                  {!isAgent ? <th>WhatsApp</th> : null}
                  <th>Value</th><th>Created</th><th>Remark</th>
                  {isAgent ? <><th>Progress</th><th>Action</th></> : <><th>Assign</th><th>Action</th></>}
                </tr>
              </thead>
              <tbody>
                {visibleLeads.map((lead) => {
                  const isFocused = focusedLeadId === lead.id;
                  const isHighlighted = freshLeadIds.has(lead.id) || isFocused;
                  return (
                  <tr key={lead.id} data-lead-id={lead.id} className={`transition-colors duration-500 ${isHighlighted ? "bg-primary/10 ring-1 ring-inset ring-primary/30" : ""}`}>
                    <td className="font-medium">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate" title={lead.fullName}>{compactLeadName(lead.fullName)}</span>
                        {freshLeadIds.has(lead.id) ? <span className="badge badge-primary badge-sm shrink-0 animate-pulse">New</span> : null}
                        {isFocused ? <span className="badge badge-primary badge-sm shrink-0 animate-pulse">Selected</span> : null}
                        <RepeatClientBadge lead={lead} onOpen={openClientHistory} />
                      </div>
                      <LeadSignalBadges lead={lead} />
                    </td>
                    <td>
                      <span className="block max-w-52 truncate text-sm" title={lead.project?.name || projects.find((project) => project.id === lead.projectId)?.name || "No project"}>
                        {lead.project?.name || projects.find((project) => project.id === lead.projectId)?.name || "No project"}
                      </span>
                    </td>
                    {!isAgent ? <td><span className={`badge capitalize ${displayStatusBadge(lead.status, lead.temperature, isAgent)}`}>{lead.status}</span></td> : null}
                    {!isAgent ? <td><WhatsAppForwardBadge lead={lead} /></td> : null}
                    <td className="whitespace-nowrap text-right text-sm font-medium">{formatMoney(getLeadValue(lead, projects), general)}</td>
                    <td className="whitespace-nowrap text-xs text-base-content/70">{formatWorkspaceDateTime(lead.createdAt, general)}</td>
                    <td>
                      <div className="flex gap-1">
                        <button type="button" className="btn btn-sm btn-ghost btn-square" onClick={() => setDetailLead(lead)} aria-label={`View details for ${lead.fullName}`}>
                          <Eye size={17} />
                        </button>
                        <button type="button" className="btn btn-sm btn-ghost btn-square" onClick={() => openRemarks(lead)} aria-label={`Open remarks for ${lead.fullName}`}>
                          <MessageSquareText size={17} />
                        </button>
                        <button type="button" className="btn btn-sm btn-ghost btn-square" onClick={() => setFollowUpLead(lead)} aria-label={`Set appointment for ${lead.fullName}`}>
                          <CalendarDays size={17} />
                        </button>
                      </div>
                    </td>
                    {isAgent ? (
                      <>
                        <td>
                          <AgentStatusAction lead={lead} updating={updatingLeadId === lead.id} onChange={updateLeadStatus} />
                        </td>
                        <td>
                          <AgentWhatsappLink lead={lead} template={integrations.whatsappPreMessageTemplate} general={general} projects={projects} />
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="min-w-72">
                          <AgentPicker lead={lead} agents={agents} onAssign={assignLead} onUnassign={unassignLead} onClientHistory={openClientHistory} />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm btn-square text-success hover:bg-success/10"
                            title="Send WhatsApp message"
                            aria-label="Send WhatsApp message"
                            disabled={!integrations.wasapbotEnabled || !lead.assignedAgentId || !lead.assignedAgent?.phone || sendingLeadId === lead.id}
                            onClick={() => setWhatsappLead(lead)}
                          >
                            {sendingLeadId === lead.id ? <span className="loading loading-spinner loading-xs" /> : <WhatsAppIcon size={28} />}
                          </button>
                        </td>
                      </>
                    )}
                  </tr>
                );})}
              </tbody>
            </table>
          </div>
        )}
        {viewMode !== "table" ? (
          <div className={`mt-1 grid gap-px md:mt-4 md:gap-2 ${viewMode === "auto" ? "md:hidden" : "md:grid-cols-2 xl:grid-cols-3"}`}>
          {visibleLeads.map((lead) => (
            !isAgent ? (
              <ManagerLeadMobileItem
                key={lead.id}
                lead={lead}
                agents={agents}
                projects={projects}
                general={general}
                integrations={integrations}
                sending={sendingLeadId === lead.id}
                onAssign={assignLead}
                onUnassign={unassignLead}
                onRemarks={openRemarks}
                onFollowUp={setFollowUpLead}
                onClientHistory={openClientHistory}
                onWhatsapp={setWhatsappLead}
                onView={setDetailLead}
                isFresh={freshLeadIds.has(lead.id)}
                isFocused={focusedLeadId === lead.id}
              />
            ) : (
            <article data-lead-id={lead.id} className={`rounded-box border p-3 shadow-sm transition-all duration-500 md:p-4 ${freshLeadIds.has(lead.id) || focusedLeadId === lead.id ? "animate-pulse border-primary bg-primary/10 ring-1 ring-primary/30" : "border-base-300 bg-base-100 md:bg-base-200"}`} key={lead.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <h3 className="truncate text-sm font-semibold md:text-base" title={lead.fullName}>{compactLeadName(lead.fullName)}</h3>
                    {freshLeadIds.has(lead.id) ? <span className="badge badge-primary badge-sm shrink-0">New</span> : null}
                    {focusedLeadId === lead.id ? <span className="badge badge-primary badge-sm shrink-0">Selected</span> : null}
                    <RepeatClientBadge lead={lead} onOpen={openClientHistory} />
                  </div>
                  <LeadSignalBadges lead={lead} />
                </div>
                {!isAgent ? <span className={`badge capitalize ${displayStatusBadge(lead.status, lead.temperature, isAgent)}`}>{lead.status}</span> : null}
              </div>
              {!isAgent ? (
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-base-content/60">Forward status</span>
                  <WhatsAppForwardBadge lead={lead} />
                </div>
              ) : null}

              <div className="mt-3 grid grid-cols-2 gap-2 text-sm md:mt-4">
                <div className="rounded-box bg-base-100 p-3">
                  <p className="text-xs text-base-content/55">Value</p>
                  <p className="truncate text-sm font-medium" title={formatMoney(getLeadValue(lead, projects), general)}>
                    {formatCompactMoney(getLeadValue(lead, projects), general)}
                  </p>
                </div>
                <div className="rounded-box bg-base-100 p-3">
                  <p className="text-xs text-base-content/55">Source</p>
                  <p className="truncate font-medium capitalize">{lead.source || "manual"}</p>
                </div>
              </div>

              <div className="mt-4 grid gap-3">
                <button type="button" className="btn btn-outline btn-sm justify-start" onClick={() => setDetailLead(lead)}>
                  <Eye size={16} />
                  View Details
                </button>
                <button type="button" className="btn btn-outline btn-sm justify-start" onClick={() => openRemarks(lead)}>
                  <MessageSquareText size={16} />
                  View Remarks
                </button>
                <button type="button" className="btn btn-outline btn-sm justify-start" onClick={() => setFollowUpLead(lead)}>
                  <CalendarDays size={16} />
                  Appointment
                </button>
                {isAgent ? (
                  <div className="grid gap-1.5">
                    <span className="text-xs font-medium text-base-content/60">Progress</span>
                    <AgentStatusAction lead={lead} updating={updatingLeadId === lead.id} onChange={updateLeadStatus} />
                    <AgentWhatsappLink lead={lead} template={integrations.whatsappPreMessageTemplate} general={general} projects={projects} />
                  </div>
                ) : (
                  <>
                    <div className="grid gap-1.5">
                  <span className="text-xs font-medium text-base-content/60">Project</span>
                  <span className="rounded-box border border-base-300 bg-base-100 px-3 py-2 text-sm font-medium">
                    {lead.project?.name || projects.find((project) => project.id === lead.projectId)?.name || "No project"}
                  </span>
                </div>

                <label className="grid gap-1.5">
                  <span className="text-xs font-medium text-base-content/60">Assigned Agent</span>
                  <AgentPicker lead={lead} agents={agents} onAssign={assignLead} onUnassign={unassignLead} onClientHistory={openClientHistory} />
                </label>
                  </>
                )}
                {!isAgent ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm justify-start gap-2 px-1 text-success hover:bg-success/10"
                    disabled={!integrations.wasapbotEnabled || !lead.assignedAgentId || !lead.assignedAgent?.phone || sendingLeadId === lead.id}
                    onClick={() => setWhatsappLead(lead)}
                  >
                    {sendingLeadId === lead.id ? <span className="loading loading-spinner loading-xs" /> : <WhatsAppIcon size={30} />}
                  </button>
                ) : null}
              </div>
            </article>
            )
          ))}
          </div>
        ) : null}
        </div>
        <div className="hidden md:block">
          <TablePagination
            page={page}
            limit={limit}
            total={totalRows}
            totalPages={totalPages}
            onPageChange={setPage}
            onLimitChange={setLimit}
          />
        </div>
      </SectionCard>
      <LeadDetailDialog
        lead={detailLead}
        projects={projects}
        general={general}
        isAgent={isAgent}
        timeline={detailTimeline}
        timelineLoading={loadingTimeline}
        onClose={() => setDetailLead(null)}
        onRemarks={openRemarks}
        onClientHistory={openClientHistory}
      />
      <ClientHistoryDialog
        lead={clientHistoryLead}
        history={clientHistory}
        loading={loadingClientHistory}
        onClose={closeClientHistory}
      />
      <RemarkDialog
        lead={remarkLead}
        currentUser={currentUser}
        remarks={remarks}
        loading={loadingRemarks}
        saving={savingRemark}
        editingRemarkId={editingRemarkId}
        editingBody={editingRemarkBody}
        newRemark={newRemark}
        onClose={closeRemarks}
        onNewRemarkChange={setNewRemark}
        onEditingBodyChange={setEditingRemarkBody}
        onStartEdit={(remark) => {
          setEditingRemarkId(remark.id);
          setEditingRemarkBody(remark.body);
        }}
        onCancelEdit={() => {
          setEditingRemarkId(null);
          setEditingRemarkBody("");
        }}
        onSubmit={submitRemark}
        onSubmitEdit={submitRemarkEdit}
      />
      <FollowUpDialog
        lead={followUpLead}
        general={general}
        saving={savingFollowUp}
        onClose={() => setFollowUpLead(null)}
        onSave={saveFollowUp}
        onClear={clearFollowUp}
      />
      {whatsappLead ? (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-lg">
            <div className="flex items-start gap-3">
              <div className="grid size-11 shrink-0 place-items-center rounded-box bg-success text-success-content">
                <WhatsAppIcon size={24} />
              </div>
              <div>
                <h3 className="text-lg font-semibold">Send WhatsApp message?</h3>
                <p className="mt-1 text-sm text-base-content/60">
                  This will send the configured template to assigned agent {whatsappLead.assignedAgent?.name || "Unknown agent"} at {whatsappLead.assignedAgent?.phone || "no number"}.
                </p>
              </div>
            </div>
            <div className="mt-4 rounded-box border border-base-300 bg-base-200 p-3 text-sm">
              {renderLeadWhatsappMessage(integrations.wasapbotAssignmentTemplate, whatsappLead, general, projects)}
            </div>
            <div className="modal-action">
              <button type="button" className="btn btn-ghost" onClick={() => setWhatsappLead(null)}>Cancel</button>
              <button type="button" className="btn btn-success text-success-content" disabled={sendingLeadId === whatsappLead.id} onClick={() => sendLeadWhatsapp(whatsappLead)}>
                {sendingLeadId === whatsappLead.id ? <span className="loading loading-spinner loading-sm" /> : <WhatsAppIcon size={18} />}
                Send
              </button>
            </div>
          </div>
          <form method="dialog" className="modal-backdrop">
            <button type="button" onClick={() => setWhatsappLead(null)}>close</button>
          </form>
        </dialog>
      ) : null}
    </AppShell>
  );
}
