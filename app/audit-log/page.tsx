"use client";

import { useEffect, useState } from "react";
import { ClipboardList, Download, Eye, RadioTower, ShieldCheck } from "lucide-react";
import { AppShell } from "../components/app-shell";
import { MetricCard, SectionCard, TableRowsSkeleton } from "../components/crm-widgets";
import { SystemDialogPanel } from "../components/system-dialog";
import { FilterSelect, SearchControl, TableToolbar } from "../components/table-controls";
import { TablePagination } from "../components/table-pagination";
import { api, type AuditLog } from "../lib/api";
import { useToast } from "../lib/toast";
import { useDebouncedValue } from "../lib/use-debounced-value";
import { formatWorkspaceDateTime, useWorkspaceSettings, type GeneralSettings } from "../lib/workspace-settings";

type AuditCategoryFilter = "all" | "system" | "webhook";
type AuditTypeFilter = "all" | "create" | "update" | "delete" | "webhook" | "system";
type AuditMetadata = {
  crudType?: string;
  oldValue?: unknown;
  newValue?: unknown;
  [key: string]: unknown;
};

function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function getMetadata(event: AuditLog): AuditMetadata {
  return (event.metadata ?? {}) as AuditMetadata;
}

function getCrudType(event: AuditLog) {
  const metadata = getMetadata(event);
  if (typeof metadata.crudType === "string") return metadata.crudType;
  if (event.category === "webhook") return "webhook";
  return event.action.split(".").at(-1) ?? "system";
}

function JsonBlock({ title, value }: { title: string; value: unknown }) {
  if (value === undefined || value === null) return null;

  return (
    <div className="rounded-box border border-base-300 bg-base-200/60">
      <div className="border-b border-base-300 px-4 py-2 text-sm font-semibold">{title}</div>
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words p-4 text-xs leading-relaxed">
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

function AuditDetailDialog({ event, general, onClose }: { event: AuditLog | null; general: GeneralSettings; onClose: () => void }) {
  if (!event) return null;

  const metadata = getMetadata(event);
  const supportingDetails = Object.fromEntries(
    Object.entries(metadata).filter(([key]) => !["crudType", "oldValue", "newValue"].includes(key))
  );

  return (
    <dialog className="modal modal-open">
      <SystemDialogPanel scroll>
        <div className="flex flex-col gap-3 border-b border-base-300 pb-4 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="mb-2 flex flex-wrap gap-2">
              <span className={`badge ${event.category === "webhook" ? "badge-info" : "badge-ghost"}`}>{event.category}</span>
              <span className="badge badge-outline">{titleCase(getCrudType(event))}</span>
              <span className="badge badge-outline">{event.area}</span>
            </div>
            <h3 className="text-lg font-semibold">{event.summary || event.action}</h3>
            <p className="text-sm text-base-content/60">
              {event.actor?.name || "System"} - {formatWorkspaceDateTime(event.createdAt, general)}
            </p>
          </div>
          <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>Close</button>
        </div>
        <div className="mt-5 grid min-h-0 gap-4 overflow-y-auto">
          <JsonBlock title={event.category === "webhook" ? "Webhook Payload" : "New Value"} value={metadata.newValue} />
          <JsonBlock title="Old Value" value={metadata.oldValue} />
          {Object.keys(supportingDetails).length ? (
            <div>
              <JsonBlock title="Additional Details" value={supportingDetails} />
            </div>
          ) : null}
        </div>
      </SystemDialogPanel>
      <form method="dialog" className="modal-backdrop">
        <button type="button" onClick={onClose}>close</button>
      </form>
    </dialog>
  );
}

export default function AuditLogPage() {
  const general = useWorkspaceSettings();
  const [events, setEvents] = useState<AuditLog[]>([]);
  const [summary, setSummary] = useState({ eventsToday: 0, protectedActions: 0, systemEvents: 0, webhookEvents: 0 });
  const [category, setCategory] = useState<AuditCategoryFilter>("all");
  const [typeFilter, setTypeFilter] = useState<AuditTypeFilter>("all");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(general.recordsPerPage);
  const [totalRows, setTotalRows] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedEvent, setSelectedEvent] = useState<AuditLog | null>(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  const filteredEvents = events;

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.auditLogs({ page, limit, search: debouncedQuery, category, type: typeFilter }),
      api.auditSummary()
    ])
      .then(([logs, row]) => {
        setEvents(logs.items);
        setTotalRows(logs.total);
        setTotalPages(logs.totalPages);
        setSummary(row);
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [page, limit, debouncedQuery, category, typeFilter]);

  useEffect(() => {
    setPage(1);
  }, [limit, debouncedQuery, category, typeFilter]);

  return (
    <AppShell title="Audit Log" description="Review sensitive CRM changes, exports, and automation actions." eyebrow="Compliance" actions={<button className="btn btn-primary"><Download size={18} />Export</button>}>
      <div className="grid gap-4 lg:grid-cols-3">
        <MetricCard label="Events Today" value={String(summary.eventsToday)} delta="Live" icon={ClipboardList} loading={loading} />
        <MetricCard label="Protected Actions" value={String(summary.protectedActions)} delta="RBAC" icon={ShieldCheck} loading={loading} />
        <MetricCard label="Webhook Events" value={String(summary.webhookEvents)} delta="Inbound" icon={RadioTower} loading={loading} />
      </div>
      <SectionCard title="Recent Events" description={`Operational audit trail across the ${general.workspaceName} workspace.`}>
        <TableToolbar pagination={{ page, limit, total: totalRows, totalPages, onPageChange: setPage, onLimitChange: setLimit }}>
          <SearchControl value={query} placeholder="Search events, user, area, JSON..." onChange={setQuery} className="sm:max-w-sm" />
          {(["all", "system", "webhook"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={`btn btn-sm ${category === item ? "btn-primary" : "btn-ghost"}`}
            >
              {item === "all" ? "All" : item.charAt(0).toUpperCase() + item.slice(1)}
            </button>
          ))}
          <FilterSelect value={typeFilter} onChange={setTypeFilter} label="Audit type">
            <option value="all">All types</option>
            <option value="create">Create</option>
            <option value="update">Update</option>
            <option value="delete">Delete</option>
            <option value="webhook">Webhook</option>
            <option value="system">System</option>
          </FilterSelect>
        </TableToolbar>
        <div className="hidden md:block">
          <TablePagination page={page} limit={limit} total={totalRows} totalPages={totalPages} onPageChange={setPage} onLimitChange={setLimit} position="top" />
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="table">
            <thead>
              <tr><th>Event</th><th>Type</th><th>Category</th><th>User</th><th>Time</th><th>Area</th><th></th></tr>
            </thead>
            <tbody>
              {loading ? <TableRowsSkeleton rows={limit > 10 ? 6 : limit} columns={7} /> : null}
              {!loading && filteredEvents.map((event) => (
                <tr key={event.id}>
                  <td className="font-medium">{event.summary || event.action}</td>
                  <td><span className="badge badge-outline">{titleCase(getCrudType(event))}</span></td>
                  <td>
                    <span className={`badge ${event.category === "webhook" ? "badge-info" : "badge-ghost"}`}>
                      {event.category}
                    </span>
                  </td>
                  <td>{event.actor?.name || "System"}</td>
                  <td>{formatWorkspaceDateTime(event.createdAt, general)}</td>
                  <td><span className="badge badge-outline">{event.area}</span></td>
                  <td>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedEvent(event)}>
                      <Eye size={16} />Details
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-base-content/60">No audit events found.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <TablePagination page={page} limit={limit} total={totalRows} totalPages={totalPages} onPageChange={setPage} onLimitChange={setLimit} />
      </SectionCard>
      <AuditDetailDialog event={selectedEvent} general={general} onClose={() => setSelectedEvent(null)} />
    </AppShell>
  );
}
