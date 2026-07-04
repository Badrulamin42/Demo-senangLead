"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BriefcaseBusiness, CheckCircle2, Eye, Mail, Phone, Search, UserRound } from "lucide-react";
import { AppShell } from "../components/app-shell";
import { SectionCard } from "../components/crm-widgets";
import { SystemDialogPanel } from "../components/system-dialog";
import { SearchControl, TableToolbar } from "../components/table-controls";
import { TablePagination } from "../components/table-pagination";
import { api, getStoredUser, type ClientListItem, type LeadClientHistory, type Role } from "../lib/api";
import { leadFocusHref } from "../lib/lead-links";
import { useDebouncedValue } from "../lib/use-debounced-value";
import { useToast } from "../lib/toast";
import { formatWorkspaceDateTime, useWorkspaceSettings } from "../lib/workspace-settings";

function statusBadge(status: LeadClientHistory["leads"][number]["status"]) {
  if (status === "won") return "badge-success";
  if (status === "lost") return "badge-neutral";
  if (status === "contacted") return "badge-info";
  if (status === "qualified") return "badge-warning";
  return "badge-outline";
}

function ClientStats({ client, compact = false }: { client: ClientListItem; compact?: boolean }) {
  return (
    <div className={`grid grid-cols-3 gap-1.5 ${compact ? "text-center" : ""}`}>
      <div className="rounded-box bg-base-200 px-2 py-1.5">
        <p className="text-sm font-bold">{client.leadCount}</p>
        <p className="text-[10px] text-base-content/55">Leads</p>
      </div>
      <div className="rounded-box bg-base-200 px-2 py-1.5">
        <p className="text-sm font-bold">{client.projectCount}</p>
        <p className="text-[10px] text-base-content/55">Projects</p>
      </div>
      <div className="rounded-box bg-base-200 px-2 py-1.5">
        <p className="text-sm font-bold">{client.wonCount}</p>
        <p className="text-[10px] text-base-content/55">Won</p>
      </div>
    </div>
  );
}

function ClientHistoryDialog({
  client,
  history,
  loading,
  onClose
}: {
  client: ClientListItem | null;
  history: LeadClientHistory | null;
  loading: boolean;
  onClose: () => void;
}) {
  const general = useWorkspaceSettings();
  if (!client) return null;

  return (
    <dialog className="modal modal-open">
      <SystemDialogPanel scroll className="p-0">
        <div className="shrink-0 border-b border-base-300 bg-base-100 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate text-lg font-semibold">{client.fullName}</h3>
              <p className="mt-1 truncate text-sm text-base-content/60">{client.phone || client.email || "No contact"}</p>
            </div>
            <button type="button" className="btn btn-circle btn-ghost btn-sm" onClick={onClose} aria-label="Close client details">x</button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-base-200/60 p-4 sm:p-5">
          {loading ? (
            <div className="grid gap-3">
              <div className="skeleton h-20 rounded-box" />
              <div className="skeleton h-16 rounded-box" />
              <div className="skeleton h-16 rounded-box" />
            </div>
          ) : history ? (
            <>
              <div className="grid gap-2 sm:grid-cols-3">
                <div className="rounded-box border border-base-300 bg-base-100 p-3">
                  <p className="text-xs text-base-content/55">Total leads</p>
                  <p className="mt-1 text-2xl font-semibold">{history.summary.leadCount}</p>
                </div>
                <div className="rounded-box border border-base-300 bg-base-100 p-3">
                  <p className="text-xs text-base-content/55">Projects</p>
                  <p className="mt-1 text-2xl font-semibold">{history.summary.projectCount}</p>
                </div>
                <div className="rounded-box border border-base-300 bg-base-100 p-3">
                  <p className="text-xs text-base-content/55">Won leads</p>
                  <p className="mt-1 text-2xl font-semibold">{history.summary.wonCount}</p>
                </div>
              </div>

              <div className="mt-4 grid gap-2">
                {history.leads.map((lead) => (
                  <div key={lead.id} className="rounded-box border border-base-300 bg-base-100 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{lead.projectName || "No project"}</p>
                        <p className="mt-0.5 text-xs text-base-content/60">
                          {lead.assignedAgentName || "Unassigned"} - {formatWorkspaceDateTime(lead.createdAt, general)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap justify-end gap-1">
                        <span className={`badge badge-sm capitalize ${statusBadge(lead.status)}`}>{lead.status}</span>
                        {lead.duplicateOfLeadId ? <span className="badge badge-warning badge-sm">Duplicate</span> : null}
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-base-content/60">
                      <span className="truncate">{lead.phone || "No phone"}</span>
                      <Link className="btn btn-ghost btn-xs" href={leadFocusHref(lead)}>
                        <Eye size={14} />
                        Open lead
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="rounded-box bg-base-100 p-4 text-sm text-base-content/60">Client details are not available.</div>
          )}
        </div>

        <div className="shrink-0 border-t border-base-300 bg-base-100 p-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] sm:p-4">
          <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={onClose}>Done</button>
        </div>
      </SystemDialogPanel>
      <form method="dialog" className="modal-backdrop">
        <button type="button" onClick={onClose}>close</button>
      </form>
    </dialog>
  );
}

export default function ClientsPage() {
  const general = useWorkspaceSettings();
  const toast = useToast();
  const [role, setRole] = useState<Role | null>(null);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(general.recordsPerPage);
  const [clients, setClients] = useState<ClientListItem[]>([]);
  const [totalRows, setTotalRows] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [detailClient, setDetailClient] = useState<ClientListItem | null>(null);
  const [history, setHistory] = useState<LeadClientHistory | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.clients({ page, limit, search: debouncedQuery });
      setClients(rows.items);
      setTotalRows(rows.total);
      setTotalPages(rows.totalPages);
      setRole(getStoredUser()?.role ?? null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load clients");
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, limit, page, toast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery]);

  async function openClient(client: ClientListItem) {
    setDetailClient(client);
    setHistory(null);
    setLoadingHistory(true);
    try {
      setHistory(await api.clientHistory(client.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load client details");
    } finally {
      setLoadingHistory(false);
    }
  }

  const title = role === "agent" ? "My Clients" : "Clients";
  const description = role === "agent"
    ? "Clients connected to your assigned leads only."
    : "All client records grouped by phone number across lead enquiries.";

  return (
    <AppShell title={title} description={description}>
      <div className="mb-3 grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-box border border-base-300 bg-base-100 p-3 sm:p-4">
          <p className="text-xs text-base-content/55">Clients</p>
          <p className="mt-1 text-xl font-semibold">{totalRows}</p>
        </div>
        <div className="rounded-box border border-base-300 bg-base-100 p-3 sm:p-4">
          <p className="text-xs text-base-content/55">Visible leads</p>
          <p className="mt-1 text-xl font-semibold">{clients.reduce((sum, item) => sum + item.leadCount, 0)}</p>
        </div>
        <div className="rounded-box border border-base-300 bg-base-100 p-3 sm:p-4">
          <p className="text-xs text-base-content/55">Won</p>
          <p className="mt-1 text-xl font-semibold">{clients.reduce((sum, item) => sum + item.wonCount, 0)}</p>
        </div>
      </div>

      <SectionCard title={title} description="Search by name, phone, email, or project.">
        <TableToolbar>
          <SearchControl value={query} placeholder="Search clients..." onChange={setQuery} />
        </TableToolbar>

        <div className="mt-3 grid gap-2 md:hidden">
          {loading ? (
            Array.from({ length: 4 }).map((_, index) => <div key={index} className="skeleton h-28 rounded-box" />)
          ) : clients.length ? clients.map((client) => (
            <article key={client.id} className="rounded-box border border-base-300 bg-base-100 p-3 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="grid size-8 shrink-0 place-items-center rounded-box bg-primary/10 text-primary">
                      <UserRound size={17} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold">{client.fullName}</h3>
                      <p className="truncate text-xs text-base-content/60">{client.phone || client.email || "No contact"}</p>
                    </div>
                  </div>
                </div>
                <button type="button" className="btn btn-square btn-sm btn-ghost" onClick={() => openClient(client)} aria-label={`View ${client.fullName}`}>
                  <Eye size={20} />
                </button>
              </div>
              <div className="mt-3">
                <ClientStats client={client} compact />
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-xs text-base-content/55">
                <span>{client.lastLeadAt ? formatWorkspaceDateTime(client.lastLeadAt, general) : "No recent lead"}</span>
                <span className="badge badge-outline badge-sm">{client.projectCount > 1 ? "Repeat client" : "Single project"}</span>
              </div>
            </article>
          )) : (
            <div className="rounded-box bg-base-200 p-4 text-center text-sm text-base-content/60">No clients found.</div>
          )}
        </div>

        <div className="mt-4 hidden overflow-x-auto rounded-box border border-base-300 md:block">
          <table className="table">
            <thead>
              <tr>
                <th>Client</th>
                <th>Contact</th>
                <th>Activity</th>
                <th>Last Lead</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={index}>
                    <td><div className="skeleton h-5 w-40" /></td>
                    <td><div className="skeleton h-5 w-48" /></td>
                    <td><div className="skeleton h-10 w-56" /></td>
                    <td><div className="skeleton h-5 w-36" /></td>
                    <td><div className="ml-auto skeleton h-8 w-20" /></td>
                  </tr>
                ))
              ) : clients.length ? clients.map((client) => (
                <tr key={client.id}>
                  <td>
                    <div className="flex items-center gap-2">
                      <span className="grid size-9 place-items-center rounded-box bg-primary/10 text-primary">
                        <UserRound size={18} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{client.fullName}</p>
                        <p className="text-xs text-base-content/55">{client.projectCount > 1 ? "Repeat client" : "Client"}</p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="grid gap-1 text-xs text-base-content/65">
                      <span className="inline-flex items-center gap-1.5"><Phone size={12} />{client.phone || "-"}</span>
                      <span className="inline-flex items-center gap-1.5"><Mail size={12} />{client.email || "-"}</span>
                    </div>
                  </td>
                  <td><ClientStats client={client} /></td>
                  <td className="whitespace-nowrap text-sm">{client.lastLeadAt ? formatWorkspaceDateTime(client.lastLeadAt, general) : "-"}</td>
                  <td className="text-right">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openClient(client)}>
                      <Eye size={16} />
                      Details
                    </button>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-base-content/60">No clients found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          page={page}
          limit={limit}
          total={totalRows}
          totalPages={totalPages}
          onPageChange={setPage}
          onLimitChange={setLimit}
        />
      </SectionCard>

      <ClientHistoryDialog
        client={detailClient}
        history={history}
        loading={loadingHistory}
        onClose={() => {
          setDetailClient(null);
          setHistory(null);
        }}
      />
    </AppShell>
  );
}
