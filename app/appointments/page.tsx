"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CalendarCheck2, CalendarClock, CalendarDays, CheckCircle2, Clock3, Edit3, ExternalLink, Eye, Search, TimerReset, Trash2, UserRound, X, type LucideIcon } from "lucide-react";
import { AppShell, TeamAvatar } from "../components/app-shell";
import { SectionCard } from "../components/crm-widgets";
import { SystemDialogPanel } from "../components/system-dialog";
import { FilterSelect, SearchControl, TableToolbar } from "../components/table-controls";
import { TablePagination } from "../components/table-pagination";
import { api, getStoredUser, type Lead, type User } from "../lib/api";
import { leadFocusHref } from "../lib/lead-links";
import { useDebouncedValue } from "../lib/use-debounced-value";
import { useToast } from "../lib/toast";
import { formatMoney, formatWorkspaceDateTime, useWorkspaceSettings } from "../lib/workspace-settings";

type AppointmentRange = "scheduled" | "due" | "today" | "tomorrow" | "week" | "month";
type AppointmentStatus = "all" | "new" | "qualified" | "contacted";
type AppointmentState = "all" | "not_done" | "done";

const rangeLabels: Record<AppointmentRange, string> = {
  scheduled: "All appointments",
  due: "Overdue",
  today: "Today",
  tomorrow: "Tomorrow",
  week: "This week",
  month: "This month"
};

function readInitialParam(key: string) {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(key);
}

function readRange(value: string | null): AppointmentRange {
  return value === "due" || value === "today" || value === "tomorrow" || value === "week" || value === "month" ? value : "scheduled";
}

function readStatus(value: string | null): AppointmentStatus {
  return value === "new" || value === "qualified" || value === "contacted" ? value : "all";
}

function readAppointmentState(value: string | null): AppointmentState {
  return value === "not_done" || value === "done" ? value : "all";
}

function isAppointmentDone(lead: Lead) {
  return Boolean(lead.metadata?.appointmentDoneAt);
}

function appointmentBadge(lead: Lead) {
  if (isAppointmentDone(lead)) return { label: "Done", className: "badge-success" };
  if (!lead.followUpAt) return { label: "No appointment", className: "badge-outline" };
  const diffMinutes = Math.floor((new Date(lead.followUpAt).getTime() - Date.now()) / 60000);
  if (diffMinutes < 0) return { label: "Overdue", className: "badge-error" };
  if (diffMinutes < 60) return { label: `${Math.max(diffMinutes, 0)}m`, className: "badge-warning" };
  if (diffMinutes < 24 * 60) return { label: `${Math.floor(diffMinutes / 60)}h`, className: "badge-info" };
  return { label: `${Math.floor(diffMinutes / (24 * 60))}d`, className: "badge-outline" };
}

function leadStatusLabel(status: Lead["status"]) {
  if (status === "new") return "New";
  if (status === "qualified") return "Qualified";
  if (status === "contacted") return "Contacted";
  if (status === "won") return "Won";
  if (status === "lost") return "Lost";
  return status;
}

function leadStatusBadge(status: Lead["status"]) {
  if (status === "contacted") return "badge-info";
  if (status === "qualified") return "badge-warning";
  if (status === "new") return "badge-outline";
  return "badge-ghost";
}

function compactLeadName(name: string) {
  return name.length > 16 ? `${name.slice(0, 13).trimEnd()}...` : name;
}

function compactAppointmentTime(value: string | null, general: ReturnType<typeof useWorkspaceSettings>) {
  if (!value) return "-";
  return new Intl.DateTimeFormat(general.language, {
    timeZone: general.timezone,
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: general.timeFormat === "12h"
  }).format(new Date(value));
}

function toDatetimeLocal(value?: string | null) {
  const date = value ? new Date(value) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60 * 1000);
  return local.toISOString().slice(0, 16);
}

function SummaryRangeCard({
  label,
  value,
  hint,
  icon: Icon,
  active,
  onClick
}: {
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`rounded-box border text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:card ${
        active ? "border-primary bg-primary text-primary-content" : "border-base-300 bg-base-100"
      }`}
      onClick={onClick}
    >
      <div className="grid gap-1.5 p-2 sm:card-body sm:gap-3 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className={`truncate text-[11px] font-medium sm:text-sm ${active ? "text-primary-content/80" : "text-base-content/60"}`}>{label}</span>
          <span className={`grid size-7 shrink-0 place-items-center rounded-box sm:size-9 ${active ? "bg-primary-content/15" : "bg-base-200"}`}>
            <Icon size={15} className="sm:hidden" />
            <Icon size={19} className="hidden sm:block" />
          </span>
        </div>
        <div>
          <p className="text-lg font-semibold leading-none sm:text-2xl sm:leading-tight">{value}</p>
          <p className={`mt-0.5 truncate text-[10px] sm:mt-1 sm:text-sm ${active ? "text-primary-content/75" : "text-base-content/55"}`}>{hint}</p>
        </div>
      </div>
    </button>
  );
}

function DetailTile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-box bg-base-200 px-2.5 py-2">
      <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-base-content/45">{label}</p>
      <div className="mt-0.5 min-w-0 truncate text-xs font-medium sm:text-sm">{children}</div>
    </div>
  );
}

function formatLeadFormAmount(value: unknown, general: ReturnType<typeof useWorkspaceSettings>) {
  if (value === null || value === undefined || value === "") return "-";
  const numeric = Number(value);
  return Number.isFinite(numeric) ? formatMoney(numeric, general) : String(value);
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function normalizeMetaKey(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function pickMetadataValue(metadata: Record<string, unknown>, directKeys: string[], rawAliases: string[]) {
  const financing = asRecord(metadata.financing);
  for (const key of directKeys) {
    const value = financing[key] ?? metadata[key];
    if (value !== null && value !== undefined && value !== "") return value;
  }

  const rawFields = asRecord(metadata.rawFields);
  const normalizedAliases = new Set(rawAliases.map(normalizeMetaKey));
  for (const [key, value] of Object.entries(rawFields)) {
    if (normalizedAliases.has(normalizeMetaKey(key)) && value !== null && value !== undefined && value !== "") {
      return value;
    }
  }
  return null;
}

function AppointmentDetailsDialog({
  lead,
  general,
  isAgent,
  saving,
  onClose,
  onSave,
  onClear,
  onDone
}: {
  lead: Lead | null;
  general: ReturnType<typeof useWorkspaceSettings>;
  isAgent: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (lead: Lead, followUpAt: string, followUpNote: string) => Promise<void>;
  onClear: (lead: Lead) => Promise<void>;
  onDone: (lead: Lead) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [followUpAt, setFollowUpAt] = useState("");
  const [followUpNote, setFollowUpNote] = useState("");
  const [confirmAction, setConfirmAction] = useState<"clear" | "done" | null>(null);

  useEffect(() => {
    setEditing(false);
    setConfirmAction(null);
    setFollowUpAt(toDatetimeLocal(lead?.followUpAt));
    setFollowUpNote(lead?.followUpNote ?? "");
  }, [lead]);

  if (!lead) return null;
  const badge = appointmentBadge(lead);
  const contact = [lead.phone, lead.email].filter(Boolean).join(" / ") || "No contact";
  const value = Number(lead.project?.value ?? lead.estimatedValue ?? 0);
  const metadata = lead.metadata ?? {};
  const income = pickMetadataValue(metadata, ["netIncome", "income"], ["gaji bersih lepas tolak epf socso", "gaji bersih", "net income", "income"]);
  const spouseIncome = pickMetadataValue(metadata, ["spouseNetIncome", "spouseIncome"], ["gaji bersih pasangan lepas tolak epf socso", "gaji bersih pasangan", "spouse net income", "spouse income"]);
  const commitments = pickMetadataValue(metadata, ["commitments", "commitment"], ["jumlah komitment ptptn motor kereta pinjaman peribadi dll", "jumlah komitment", "komitment", "commitment", "commitments"]);
  const sector = pickMetadataValue(metadata, ["sector"], ["sektor", "sector"]);
  const formDetails = [
    { label: "Income", value: formatLeadFormAmount(income, general) },
    { label: "Spouse Income", value: formatLeadFormAmount(spouseIncome, general) },
    { label: "Commitment", value: formatLeadFormAmount(commitments, general) },
    { label: "Sector", value: sector ? String(sector) : "-" }
  ];

  return (
    <dialog className="modal modal-open">
      <SystemDialogPanel>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-primary">Appointment Details</p>
            <h3 className="mt-1 text-lg font-semibold">{lead.fullName}</h3>
          </div>
          <button type="button" className="btn btn-circle btn-ghost btn-sm" onClick={onClose} aria-label="Close appointment details">
            <X size={18} />
          </button>
        </div>

        {confirmAction ? (
          <>
            <div className="mt-4 rounded-box border border-warning/30 bg-warning/10 p-4">
              <p className="font-semibold">{confirmAction === "done" ? "Mark appointment as done?" : "Clear this appointment?"}</p>
              <p className="mt-1 text-sm leading-6 text-base-content/65">
                {confirmAction === "done"
                  ? `This removes ${lead.fullName} from the active appointment schedule.`
                  : `This removes the appointment time and note from ${lead.fullName}.`}
              </p>
            </div>
            <div className="modal-action grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
              <button type="button" className="btn btn-ghost w-full sm:w-auto" disabled={saving} onClick={() => setConfirmAction(null)}>Cancel</button>
              <button
                type="button"
                className={`${confirmAction === "done" ? "btn btn-success" : "btn btn-warning"} w-full sm:w-auto`}
                disabled={saving}
                onClick={() => confirmAction === "done" ? onDone(lead) : onClear(lead)}
              >
                {saving ? <span className="loading loading-spinner loading-sm" /> : confirmAction === "done" ? <CheckCircle2 size={17} /> : <Trash2 size={17} />}
                {confirmAction === "done" ? "Mark Done" : "Clear Appointment"}
              </button>
            </div>
          </>
        ) : (
          <>
        <div className="mt-3 grid gap-2">
          {editing ? (
            <>
              <label className="grid gap-2 rounded-box bg-base-200 p-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-base-content/50">Appointment time</span>
                <input className="input input-bordered" type="datetime-local" value={followUpAt} onChange={(event) => setFollowUpAt(event.target.value)} />
              </label>
              <label className="grid gap-2 rounded-box bg-base-200 p-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-base-content/50">Appointment note</span>
                <textarea className="textarea textarea-bordered min-h-24" value={followUpNote} maxLength={300} onChange={(event) => setFollowUpNote(event.target.value)} placeholder="Call back, send brochure, confirm documents..." />
              </label>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <DetailTile label="Appointment">
                  {lead.followUpAt ? formatWorkspaceDateTime(lead.followUpAt, general) : "-"}
                </DetailTile>
                <DetailTile label="Reminder">
                  <span className={`badge badge-sm whitespace-nowrap ${badge.className}`}>{badge.label}</span>
                </DetailTile>
              </div>
              <div className="rounded-box bg-base-200 px-2.5 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-base-content/45">Appointment note</p>
                <p className="mt-0.5 whitespace-pre-wrap text-xs leading-5 sm:text-sm">{lead.followUpNote || "No appointment note."}</p>
              </div>
            </>
          )}
          <div className="rounded-box border border-base-300 bg-base-100 p-2">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-base-content/45">Lead details</p>
            <div className="grid grid-cols-2 gap-2">
              <DetailTile label="Client">{lead.fullName}</DetailTile>
              <DetailTile label="Contact">{contact}</DetailTile>
              <DetailTile label="Project">{lead.project?.name || "No project"}</DetailTile>
              <DetailTile label="Value">{formatMoney(value, general)}</DetailTile>
              {!isAgent ? <DetailTile label="Agent">{lead.assignedAgent?.name || "Unassigned"}</DetailTile> : null}
              <DetailTile label="Source">{lead.source || "manual"}</DetailTile>
              <DetailTile label="Status">
                <span className={`badge badge-sm ${leadStatusBadge(lead.status)}`}>{leadStatusLabel(lead.status)}</span>
              </DetailTile>
              <DetailTile label="Created">{formatWorkspaceDateTime(lead.createdAt, general)}</DetailTile>
              <DetailTile label="Updated">{lead.updatedAt ? formatWorkspaceDateTime(lead.updatedAt, general) : "-"}</DetailTile>
            </div>
          </div>
          <div className="rounded-box border border-base-300 bg-base-100 p-2">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-base-content/45">Lead form details</p>
            <div className="grid grid-cols-2 gap-2">
              {formDetails.map((item) => (
                <DetailTile key={item.label} label={item.label}>{item.value}</DetailTile>
              ))}
            </div>
          </div>
        </div>

        <div className="modal-action grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
          {editing ? (
            <>
              <button type="button" className="btn btn-ghost w-full sm:w-auto" disabled={saving} onClick={() => setEditing(false)}>Cancel</button>
              <button type="button" className="btn btn-primary w-full sm:w-auto" disabled={saving || !followUpAt} onClick={() => onSave(lead, followUpAt, followUpNote)}>
                {saving ? <span className="loading loading-spinner loading-sm" /> : null}
                Save Appointment
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-ghost w-full sm:w-auto" onClick={onClose}>Close</button>
              <button type="button" className="btn btn-outline btn-warning w-full sm:w-auto" disabled={saving} onClick={() => setConfirmAction("clear")}>
                <Trash2 size={15} />
                Clear
              </button>
              <button type="button" className="btn btn-outline btn-success w-full sm:w-auto" disabled={saving} onClick={() => setConfirmAction("done")}>
                <CheckCircle2 size={15} />
                Done
              </button>
              <button type="button" className="btn btn-outline w-full sm:w-auto" onClick={() => setEditing(true)}>
                <Edit3 size={15} />
                Edit
              </button>
              <Link href={leadFocusHref(lead)} className="btn btn-primary w-full sm:w-auto">
                Lead
                <ExternalLink size={15} />
              </Link>
            </>
          )}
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

function AppointmentMobileCard({ lead, general, isAgent, onDetails }: { lead: Lead; general: ReturnType<typeof useWorkspaceSettings>; isAgent: boolean; onDetails: (lead: Lead) => void }) {
  const badge = appointmentBadge(lead);
  const contact = [lead.phone, lead.email].filter(Boolean).join(" / ") || "No contact";
  const agentName = lead.assignedAgent?.name || "Unassigned";

  return (
    <article className="rounded-box border border-base-300 bg-base-100 px-2 py-1 shadow-sm">
      <div className="flex items-start justify-between gap-px">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <h3 className="truncate text-sm font-semibold" title={`Client: ${lead.fullName}`}>{compactLeadName(lead.fullName)}</h3>
            <span className={`badge badge-xs shrink-0 ${badge.className}`}>{badge.label}</span>
          </div>
          <p className="truncate text-[10px] leading-4 text-base-content/55" title={contact}>Contact: {contact}</p>
        </div>
        <p className="max-w-[48%] shrink-0 truncate text-right text-xs font-semibold" title={lead.followUpAt ? formatWorkspaceDateTime(lead.followUpAt, general) : "-"}>
          {compactAppointmentTime(lead.followUpAt, general)}
        </p>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1 text-[11px] leading-4 text-base-content/60">
        <span className="min-w-0 truncate" title={lead.project?.name || "No project"}>Project: {lead.project?.name || "No project"}</span>
        <span className={`badge badge-sm capitalize ${leadStatusBadge(lead.status)}`}>{leadStatusLabel(lead.status)}</span>
      </div>
      {!isAgent ? (
        <div className="grid grid-cols-2 gap-1 text-[10px] leading-4 text-base-content/55">
          <span className="min-w-0 truncate" title={agentName}>Agent: {agentName}</span>
          <span className="min-w-0 truncate text-right capitalize" title={lead.source || "manual"}>Source: {lead.source || "manual"}</span>
        </div>
      ) : (
        <div className="text-[10px] leading-4 text-base-content/55">
          <span className="min-w-0 truncate capitalize" title={lead.source || "manual"}>Source: {lead.source || "manual"}</span>
        </div>
      )}
      <div className="mt-0.5 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-px">
        <p className="min-w-0 truncate text-[11px] leading-4 text-base-content/60" title={lead.followUpNote || "No appointment note."}>Note: {lead.followUpNote || "No appointment note."}</p>
        <div className="contents">
          <button type="button" className="btn btn-square btn-xs h-8 min-h-8 w-8 btn-ghost" onClick={() => onDetails(lead)} aria-label={`View appointment details for ${lead.fullName}`}>
            <Eye size={19} />
          </button>
          <Link href={leadFocusHref(lead)} className="btn btn-square btn-xs h-8 min-h-8 w-8 btn-ghost" aria-label={`Open lead for ${lead.fullName}`}>
            <ExternalLink size={19} />
          </Link>
        </div>
      </div>
    </article>
  );
}

export default function AppointmentsPage() {
  const general = useWorkspaceSettings();
  const toast = useToast();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [appointments, setAppointments] = useState<Lead[]>([]);
  const [query, setQuery] = useState(readInitialParam("search") ?? "");
  const debouncedQuery = useDebouncedValue(query);
  const [range, setRange] = useState<AppointmentRange>(() => readRange(readInitialParam("range")));
  const [status, setStatus] = useState<AppointmentStatus>(() => readStatus(readInitialParam("status")));
  const [appointmentState, setAppointmentState] = useState<AppointmentState>(() => readAppointmentState(readInitialParam("appointmentState")));
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(general.recordsPerPage);
  const [totalRows, setTotalRows] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({ today: 0, tomorrow: 0, week: 0, month: 0 });
  const [detailsLead, setDetailsLead] = useState<Lead | null>(null);
  const [savingAppointment, setSavingAppointment] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    setCurrentUser(getStoredUser());
  }, []);

  useEffect(() => {
    setLimit(general.recordsPerPage);
  }, [general.recordsPerPage]);

  useEffect(() => {
    setLoading(true);
    api.leads({
      page,
      limit,
      search: debouncedQuery,
      followUp: range,
      status,
      appointmentState
    })
      .then((rows) => {
        const appointmentRows = currentUser?.role === "agent" ? rows.items.filter((lead) => Boolean(lead.followUpAt)) : rows.items;
        setAppointments(appointmentRows);
        setTotalRows(currentUser?.role === "agent" ? appointmentRows.length : rows.total);
        setTotalPages(rows.totalPages);
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [page, limit, debouncedQuery, range, status, appointmentState, toast, currentUser?.role, refreshToken]);

  useEffect(() => {
    Promise.all([
      api.leads({ page: 1, limit: 1, followUp: "today", status, appointmentState }),
      api.leads({ page: 1, limit: 1, followUp: "tomorrow", status, appointmentState }),
      api.leads({ page: 1, limit: 1, followUp: "week", status, appointmentState }),
      api.leads({ page: 1, limit: 1, followUp: "month", status, appointmentState })
    ])
      .then(([today, tomorrow, week, month]) => {
        setCounts({
          today: today.total,
          tomorrow: tomorrow.total,
          week: week.total,
          month: month.total
        });
      })
      .catch(() => undefined);
  }, [status, appointmentState, refreshToken]);

  useEffect(() => {
    setPage(1);
  }, [limit, debouncedQuery, range, status, appointmentState]);

  const description = currentUser?.role === "agent"
    ? "Only your assigned leads with appointments set, ordered by nearest appointment time."
    : "All lead appointments across the workspace, ordered by nearest appointment time.";
  const isAgent = currentUser?.role === "agent";

  const emptyText = useMemo(() => {
    if (loading) return "Loading appointments...";
    if (debouncedQuery) return "No appointments match your search.";
    return `No appointments for ${rangeLabels[range].toLowerCase()}.`;
  }, [debouncedQuery, loading, range]);

  function applyRange(nextRange: AppointmentRange) {
    setRange(nextRange);
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      params.set("range", nextRange);
      window.history.replaceState(null, "", `/appointments?${params.toString()}`);
    }
  }

  function applyAppointmentState(nextState: AppointmentState) {
    setAppointmentState(nextState);
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      params.set("appointmentState", nextState);
      window.history.replaceState(null, "", `/appointments?${params.toString()}`);
    }
  }

  async function saveAppointment(lead: Lead, followUpAt: string, followUpNote: string) {
    setSavingAppointment(true);
    try {
      const updated = await api.updateLead(lead.id, {
        followUpAt: new Date(followUpAt).toISOString(),
        followUpNote: followUpNote.trim() || null,
        metadata: { ...(lead.metadata ?? {}), appointmentDoneAt: null }
      });
      setDetailsLead(updated);
      setAppointments((current) => current.map((item) => item.id === updated.id ? updated : item).filter((item) => Boolean(item.followUpAt)));
      setRefreshToken((value) => value + 1);
      toast.success("Appointment updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update appointment");
    } finally {
      setSavingAppointment(false);
    }
  }

  async function clearAppointment(lead: Lead, done = false) {
    setSavingAppointment(true);
    try {
      if (done) {
        const updated = await api.updateLead(lead.id, {
          metadata: { ...(lead.metadata ?? {}), appointmentDoneAt: new Date().toISOString() }
        });
        setDetailsLead(updated);
        setAppointments((current) => current.map((item) => item.id === updated.id ? updated : item));
      } else {
        await api.updateLead(lead.id, {
          followUpAt: null,
          followUpNote: null,
          metadata: { ...(lead.metadata ?? {}), appointmentDoneAt: null }
        });
        setDetailsLead(null);
        setAppointments((current) => current.filter((item) => item.id !== lead.id));
        setTotalRows((current) => Math.max(current - 1, 0));
      }
      setRefreshToken((value) => value + 1);
      toast.success(done ? "Appointment marked done" : "Appointment cleared");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : done ? "Failed to mark appointment done" : "Failed to clear appointment");
    } finally {
      setSavingAppointment(false);
    }
  }

  return (
    <AppShell title="Appointments" description={description}>
      <div className="grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4">
        <SummaryRangeCard label="Today" value={counts.today} hint="Due today" icon={CalendarCheck2} active={range === "today"} onClick={() => applyRange("today")} />
        <SummaryRangeCard label="Tomorrow" value={counts.tomorrow} hint="Next day" icon={Clock3} active={range === "tomorrow"} onClick={() => applyRange("tomorrow")} />
        <SummaryRangeCard label="This Week" value={counts.week} hint="Next 7 days" icon={CalendarDays} active={range === "week"} onClick={() => applyRange("week")} />
        <SummaryRangeCard label="This Month" value={counts.month} hint="Next 30 days" icon={CalendarClock} active={range === "month"} onClick={() => applyRange("month")} />
      </div>

      <SectionCard title="Appointment Schedule" description="Track upcoming and overdue lead appointments.">
        <TableToolbar pagination={{ page, limit, total: totalRows, totalPages, onPageChange: setPage, onLimitChange: setLimit }}>
          <SearchControl value={query} placeholder="Search appointments..." onChange={setQuery} />
          <FilterSelect value={range} onChange={applyRange} label="Appointment range" icon={TimerReset}>
            <option value="scheduled">All appointments</option>
            <option value="due">Overdue</option>
            <option value="today">Today</option>
            <option value="tomorrow">Tomorrow</option>
            <option value="week">This week</option>
            <option value="month">This month</option>
          </FilterSelect>
          <FilterSelect value={status} onChange={setStatus} label="Lead status" icon={Search}>
            <option value="all">All open status</option>
            <option value="new">New</option>
            <option value="qualified">Qualified</option>
            <option value="contacted">Contacted</option>
          </FilterSelect>
          <FilterSelect value={appointmentState} onChange={applyAppointmentState} label="Appointment status" icon={CheckCircle2}>
            <option value="all">All appointments</option>
            <option value="not_done">Not done</option>
            <option value="done">Done</option>
          </FilterSelect>
        </TableToolbar>

        <div className="hidden md:block">
          <TablePagination page={page} limit={limit} total={totalRows} totalPages={totalPages} onPageChange={setPage} onLimitChange={setLimit} position="top" />
        </div>

        <div className="mt-2 grid gap-1.5 md:hidden">
          {appointments.map((lead) => (
            <AppointmentMobileCard key={lead.id} lead={lead} general={general} isAgent={isAgent} onDetails={setDetailsLead} />
          ))}
          {appointments.length === 0 ? (
            <div className="rounded-box border border-dashed border-base-300 bg-base-100 p-6 text-center text-sm text-base-content/60">{emptyText}</div>
          ) : null}
        </div>

        <div className="mt-4 hidden max-w-[calc(100vw-2rem)] overflow-x-auto rounded-box border border-base-300 sm:max-w-none md:block">
          <table className="table">
            <thead>
              <tr>
                <th>Appointment</th>
                <th>Lead</th>
                <th>Project</th>
                {!isAgent ? <th>Agent</th> : null}
                <th>Status</th>
                <th>Note</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {appointments.map((lead) => {
                const badge = appointmentBadge(lead);
                return (
                  <tr key={lead.id}>
                    <td>
                      <div className="font-medium">{lead.followUpAt ? formatWorkspaceDateTime(lead.followUpAt, general) : "-"}</div>
                      <span className={`badge badge-sm mt-1 ${badge.className}`}>{badge.label}</span>
                    </td>
                    <td>
                      <div className="font-medium">{lead.fullName}</div>
                      <div className="text-xs text-base-content/55">{lead.phone || lead.email || "No contact"}</div>
                    </td>
                    <td>{lead.project?.name || "No project"}</td>
                    {!isAgent ? (
                      <td>
                        {lead.assignedAgent ? (
                          <div className="inline-flex items-center gap-2">
                            <TeamAvatar name={lead.assignedAgent.name} sizeClass="size-7" />
                            <span className="text-sm">{lead.assignedAgent.name}</span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-sm text-base-content/50">
                            <UserRound size={14} />
                            Unassigned
                          </span>
                        )}
                      </td>
                    ) : null}
                    <td><span className={`badge badge-sm ${leadStatusBadge(lead.status)}`}>{leadStatusLabel(lead.status)}</span></td>
                    <td className="max-w-xs">
                      <p className="line-clamp-2 text-sm text-base-content/65">{lead.followUpNote || "No appointment note."}</p>
                    </td>
                    <td className="text-right">
                      <div className="inline-flex justify-end gap-1">
                        <button type="button" className="btn btn-sm btn-ghost" onClick={() => setDetailsLead(lead)}>
                          Details
                          <Eye size={14} />
                        </button>
                        <Link href={leadFocusHref(lead)} className="btn btn-sm btn-ghost">
                          Lead
                          <ExternalLink size={14} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {appointments.length === 0 ? (
                <tr>
                  <td colSpan={isAgent ? 6 : 7} className="py-8 text-center text-base-content/60">{emptyText}</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <TablePagination page={page} limit={limit} total={totalRows} totalPages={totalPages} onPageChange={setPage} onLimitChange={setLimit} />
      </SectionCard>
      <AppointmentDetailsDialog
        lead={detailsLead}
        general={general}
        isAgent={isAgent}
        saving={savingAppointment}
        onClose={() => setDetailsLead(null)}
        onSave={saveAppointment}
        onClear={(lead) => clearAppointment(lead, false)}
        onDone={(lead) => clearAppointment(lead, true)}
      />
    </AppShell>
  );
}
