"use client";

import { useEffect, useMemo, useState } from "react";
import { Bot, LayoutGrid, List, Settings2, Zap } from "lucide-react";
import { AppShell } from "../components/app-shell";
import { CardListSkeleton, CompactMetricPill, CompactMetricRail, MetricCard, SectionCard, TableRowsSkeleton } from "../components/crm-widgets";
import { FilterSelect, SearchControl, TableToolbar } from "../components/table-controls";
import { TablePagination } from "../components/table-pagination";
import { api, type User } from "../lib/api";
import { useToast } from "../lib/toast";
import { useDebouncedValue } from "../lib/use-debounced-value";
import { useWorkspaceSettings } from "../lib/workspace-settings";

function readInitialParam(key: string) {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(key);
}

export default function AgentsPage() {
  const general = useWorkspaceSettings();
  const [agents, setAgents] = useState<User[]>([]);
  const [agentQuery, setAgentQuery] = useState(readInitialParam("search") ?? "");
  const debouncedAgentQuery = useDebouncedValue(agentQuery);
  const [loadFilter, setLoadFilter] = useState<"all" | "available" | "busy" | "full">("all");
  const [viewMode, setViewMode] = useState<"auto" | "table" | "cards">("auto");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(general.recordsPerPage);
  const [totalRows, setTotalRows] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  useEffect(() => {
    setLoading(true);
    api.agentsWithLoad({ page, limit, search: debouncedAgentQuery, load: loadFilter })
      .then((rows) => {
        setAgents(rows.items);
        setTotalRows(rows.total);
        setTotalPages(rows.totalPages);
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [page, limit, debouncedAgentQuery, loadFilter]);

  useEffect(() => {
    setPage(1);
  }, [limit, debouncedAgentQuery, loadFilter]);

  const totalAssigned = agents.reduce((sum, agent) => sum + (agent.assignedCount ?? 0), 0);
  const avgLoad = agents.length ? Math.round(agents.reduce((sum, agent) => sum + (agent.loadPercent ?? 0), 0) / agents.length) : 0;
  const visibleAgents = agents;

  return (
    <AppShell title="Agents" description="Monitor sales agents and how many leads each person owns.">
      <CompactMetricRail>
        <CompactMetricPill label="Agents" value={String(agents.length)} tone="bg-info/15" loading={loading} />
        <CompactMetricPill label="Assigned" value={String(totalAssigned)} tone="bg-success/15" loading={loading} />
        <CompactMetricPill label="Avg Load" value={`${avgLoad}%`} tone="bg-warning/15" loading={loading} />
      </CompactMetricRail>
      <div className="hidden gap-4 md:grid lg:grid-cols-3">
        <MetricCard label="Active Agents" value={String(agents.length)} delta="Live" icon={Bot} loading={loading} />
        <MetricCard label="Assigned Leads" value={String(totalAssigned)} delta="Owned" icon={Zap} loading={loading} />
        <MetricCard label="Avg Load" value={`${avgLoad}%`} delta="Capacity" icon={Settings2} loading={loading} />
      </div>
      <SectionCard title="Agent Load" description="Use this view to decide who should receive the next lead.">
        <TableToolbar pagination={{ page, limit, total: totalRows, totalPages, onPageChange: setPage, onLimitChange: setLimit }}>
          <SearchControl value={agentQuery} placeholder="Search agents..." onChange={setAgentQuery} />
          <FilterSelect value={loadFilter} onChange={setLoadFilter} label="Load">
            <option value="all">All load</option>
            <option value="available">Available</option>
            <option value="busy">Busy</option>
            <option value="full">Full</option>
          </FilterSelect>
          <div className="join">
            <button type="button" className={`btn join-item btn-sm ${viewMode === "table" ? "btn-primary" : "btn-ghost bg-base-100"}`} onClick={() => setViewMode("table")}>
              <List size={16} />Table
            </button>
            <button type="button" className={`btn join-item btn-sm ${viewMode === "cards" ? "btn-primary" : "btn-ghost bg-base-100"}`} onClick={() => setViewMode("cards")}>
              <LayoutGrid size={16} />Cards
            </button>
          </div>
        </TableToolbar>
        <div className="hidden md:block">
          <TablePagination page={page} limit={limit} total={totalRows} totalPages={totalPages} onPageChange={setPage} onLimitChange={setLimit} position="top" />
        </div>
        <div className={`mt-4 overflow-x-auto rounded-box border border-base-300 ${viewMode === "cards" ? "hidden" : viewMode === "auto" ? "hidden md:block" : "block"}`}>
          <table className="table">
            <thead><tr><th>Agent</th><th>Email</th><th>Assigned</th><th>Free</th><th>Load</th></tr></thead>
            <tbody>
              {loading ? <TableRowsSkeleton rows={limit > 10 ? 6 : limit} columns={5} /> : null}
              {!loading && visibleAgents.map((agent) => (
                <tr key={agent.id}>
                  <td className="font-medium">{agent.name}</td>
                  <td>{agent.email}</td>
                  <td>{agent.assignedCount ?? 0}</td>
                  <td>{agent.remainingCapacity ?? 0}</td>
                  <td className="min-w-44">
                    <div className="flex items-center gap-2">
                      <progress className="progress progress-primary w-full" value={agent.loadPercent ?? 0} max="100" />
                      <span className="text-xs font-medium">{agent.loadPercent ?? 0}%</span>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && visibleAgents.length === 0 ? <tr><td colSpan={5} className="py-8 text-center text-base-content/60">No agents found.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <div className={`mt-1 grid gap-px md:mt-4 md:gap-2 ${viewMode === "table" ? "hidden" : viewMode === "auto" ? "md:hidden" : "md:grid-cols-2 xl:grid-cols-4"}`}>
          {loading ? <CardListSkeleton rows={4} /> : null}
          {!loading && visibleAgents.map((agent) => (
            <div className="rounded-box border border-base-300 bg-base-100 p-2 shadow-sm md:bg-base-200 md:p-4" key={agent.id}>
              <div className="flex items-center justify-between">
                <div className="flex min-w-0 items-center gap-2">
                  <Bot size={18} className="shrink-0 text-primary" />
                  <p className="truncate text-sm font-semibold md:text-base">{agent.name}</p>
                </div>
                <span className="badge badge-outline">{agent.loadPercent ?? 0}%</span>
              </div>
              <p className="mt-1 truncate text-xs text-base-content/60 md:text-sm">{agent.email}</p>
              <progress className="progress progress-primary mt-3 w-full" value={agent.loadPercent ?? 0} max="100" />
              <div className="mt-2 flex justify-between text-xs text-base-content/60 md:text-sm">
                <span>{agent.assignedCount ?? 0} assigned</span>
                <span>{agent.remainingCapacity ?? 0} free</span>
              </div>
            </div>
          ))}
          {!loading && visibleAgents.length === 0 ? <div className="rounded-box bg-base-200 p-4 text-sm text-base-content/60">No agents found.</div> : null}
        </div>
        <div className="hidden md:block">
          <TablePagination page={page} limit={limit} total={totalRows} totalPages={totalPages} onPageChange={setPage} onLimitChange={setLimit} />
        </div>
      </SectionCard>
    </AppShell>
  );
}
