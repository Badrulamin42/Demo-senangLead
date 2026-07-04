"use client";

import { useEffect, useMemo, useState } from "react";
import { Archive, CheckCircle2, CircleDollarSign, History, LockKeyhole, XCircle } from "lucide-react";
import { AppShell } from "../components/app-shell";
import { MetricCard, SectionCard } from "../components/crm-widgets";
import { FilterSelect, SearchControl, TableToolbar } from "../components/table-controls";
import { TablePagination } from "../components/table-pagination";
import { api, type Lead } from "../lib/api";
import { useToast } from "../lib/toast";
import { useDebouncedValue } from "../lib/use-debounced-value";
import { formatMoney, formatWorkspaceDateTime, useWorkspaceSettings } from "../lib/workspace-settings";

function readInitialParam(key: string) {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(key);
}

function historyLabel(status: Lead["status"]) {
  if (status === "won") return "Complete";
  if (status === "lost") return "Closed";
  return status;
}

function getLeadProjectValue(lead: Lead) {
  return Number(lead.project?.value ?? 0);
}

export default function LeadHistoryPage() {
  const general = useWorkspaceSettings();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [historyQuery, setHistoryQuery] = useState(readInitialParam("search") ?? "");
  const debouncedHistoryQuery = useDebouncedValue(historyQuery);
  const [statusFilter, setStatusFilter] = useState<"all" | "won" | "lost">(() => {
    const value = readInitialParam("status");
    return value === "won" || value === "lost" ? value : "all";
  });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(general.recordsPerPage);
  const [totalRows, setTotalRows] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const toast = useToast();

  useEffect(() => {
    api.leads({ page, limit, search: debouncedHistoryQuery, status: statusFilter, history: true })
      .then((rows) => {
        setLeads(Array.isArray(rows.items) ? rows.items : []);
        setTotalRows(Number(rows.total ?? 0));
        setTotalPages(Number(rows.totalPages ?? 1));
      })
      .catch((err) => toast.error(err.message));
  }, [page, limit, debouncedHistoryQuery, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [limit, debouncedHistoryQuery, statusFilter]);

  const history = Array.isArray(leads) ? leads : [];
  const completed = history.filter((lead) => lead.status === "won").length;
  const closed = history.filter((lead) => lead.status === "lost").length;
  const completedValue = history
    .filter((lead) => lead.status === "won")
    .reduce((sum, lead) => sum + getLeadProjectValue(lead), 0);

  return (
    <AppShell title="Lead History" description="Read-only archive for leads that are already completed or closed." eyebrow="Agent Archive">
      <div className="grid gap-4 lg:grid-cols-3">
        <MetricCard label="Completed" value={String(completed)} delta="Done" icon={CheckCircle2} />
        <MetricCard label="Closed" value={String(closed)} delta="Not moving" tone="text-error" icon={XCircle} />
        <MetricCard label="Completed Value" value={formatMoney(completedValue, general)} delta="Won" icon={CircleDollarSign} />
      </div>

      <SectionCard title="Archived Outcomes" description="No active progress controls here; use Manage Leads for current work.">
        <div className="mt-4 flex flex-col gap-3 rounded-box border border-dashed border-base-300 bg-base-200/60 p-4 text-sm text-base-content/70 md:flex-row md:items-center md:justify-between">
          <span className="inline-flex items-center gap-2">
            <LockKeyhole size={16} className="text-primary" />
            Archived leads are kept for review, reporting, and outcome tracking.
          </span>
          <span className="badge badge-outline gap-1"><Archive size={13} />Read-only</span>
        </div>
        <TableToolbar pagination={{ page, limit, total: totalRows, totalPages, onPageChange: setPage, onLimitChange: setLimit }}>
          <SearchControl value={historyQuery} placeholder="Search archived leads..." onChange={setHistoryQuery} />
          <FilterSelect value={statusFilter} onChange={setStatusFilter} label="Outcome" icon={History}>
            <option value="all">All outcomes</option>
            <option value="won">Complete</option>
            <option value="lost">Closed</option>
          </FilterSelect>
        </TableToolbar>
        <div className="hidden md:block">
          <TablePagination page={page} limit={limit} total={totalRows} totalPages={totalPages} onPageChange={setPage} onLimitChange={setLimit} position="top" />
        </div>
        <div className="mt-4 max-w-[calc(100vw-2rem)] overflow-x-auto rounded-box border border-base-300 sm:max-w-none">
          <table className="table">
            <thead>
              <tr>
                <th>Lead</th>
                <th>Contact</th>
                <th>Project</th>
                <th>Outcome</th>
                <th>Final Value</th>
                <th>Archived At</th>
              </tr>
            </thead>
            <tbody>
              {history.map((lead) => (
                <tr key={lead.id}>
                  <td className="font-medium">{lead.fullName}</td>
                  <td>{lead.email || lead.phone || "-"}</td>
                  <td>{lead.project?.name || "No project"}</td>
                  <td>
                    <span className={`badge ${lead.status === "won" ? "badge-success" : "badge-ghost"}`}>
                      {historyLabel(lead.status)}
                    </span>
                  </td>
                  <td>{formatMoney(getLeadProjectValue(lead), general)}</td>
                  <td>{formatWorkspaceDateTime(lead.updatedAt || lead.createdAt, general)}</td>
                </tr>
              ))}
              {history.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-base-content/60">No archived leads yet.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <TablePagination page={page} limit={limit} total={totalRows} totalPages={totalPages} onPageChange={setPage} onLimitChange={setLimit} />
      </SectionCard>
    </AppShell>
  );
}
