"use client";

import { FormEvent, useEffect, useState } from "react";
import { Eye, FolderKanban, LayoutGrid, List, Plus, Power, Trophy, UsersRound, X } from "lucide-react";
import { AppShell, TeamAvatar } from "../components/app-shell";
import { CardListSkeleton, CompactMetricPill, CompactMetricRail, MetricCard, SectionCard, TableRowsSkeleton } from "../components/crm-widgets";
import { SystemDialogPanel } from "../components/system-dialog";
import { FilterSelect, SearchControl, TableToolbar } from "../components/table-controls";
import { TablePagination } from "../components/table-pagination";
import { api, getStoredUser, type AssignmentPerformance, type Project, type Role } from "../lib/api";
import { useToast } from "../lib/toast";
import { useDebouncedValue } from "../lib/use-debounced-value";
import { formatMoney, useWorkspaceSettings } from "../lib/workspace-settings";

function readInitialParam(key: string) {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(key);
}

function readProjectStatusParam(value: string | null): "all" | Project["status"] {
  return value === "active" || value === "inactive" ? value : "all";
}

function formatGroupedNumber(value: number | string) {
  const numeric = Number(String(value || 0).replace(/,/g, ""));
  if (!Number.isFinite(numeric)) return "";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(numeric);
}

function parseGroupedNumber(value: string) {
  return value.replace(/,/g, "");
}

function formatGroupedDraft(value: string) {
  const clean = value.replace(/,/g, "").replace(/[^\d.]/g, "");
  if (!clean) return "";
  const [rawInteger, ...decimalParts] = clean.split(".");
  const integer = (rawInteger || "0").replace(/^0+(?=\d)/, "");
  const groupedInteger = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (!decimalParts.length) return groupedInteger;
  const decimal = decimalParts.join("").slice(0, 2);
  return clean.endsWith(".") ? `${groupedInteger}.` : `${groupedInteger}.${decimal}`;
}

function ProjectValueInput({
  project,
  currency,
  disabled,
  onSave
}: {
  project: Project;
  currency: string;
  disabled: boolean;
  onSave: (project: Project, value: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState(formatGroupedNumber(project.value || 0));

  useEffect(() => {
    setDraft(formatGroupedNumber(project.value || 0));
  }, [project.value]);

  async function commit() {
    const rawValue = parseGroupedNumber(draft);
    const next = Number(rawValue || 0);
    const current = Number(project.value || 0);
    setDraft(formatGroupedNumber(next));
    if (next !== current) {
      await onSave(project, String(next));
    }
  }

  return (
    <label className="input input-bordered input-sm flex items-center gap-2">
      <span className="text-xs text-base-content/50">{currency}</span>
      <input
        className="w-full min-w-0"
        inputMode="decimal"
        value={draft}
        disabled={disabled}
        onChange={(event) => {
          setDraft(formatGroupedDraft(event.target.value));
        }}
        onBlur={commit}
      />
    </label>
  );
}

const projectProgressTooltip = "Project progress is calculated from linked lead statuses: New 0%, Open 25%, Contacted 60%, Won or Closed 100%. The displayed value is the average across this project's leads.";

function ProjectAdminInsight({
  performance,
  loading
}: {
  performance?: AssignmentPerformance;
  loading: boolean;
}) {
  const project = performance?.project;
  const agents = performance?.agents ?? [];

  if (loading) {
    return (
      <div className="mt-3 grid gap-2 rounded-box bg-base-200 p-3">
        <div className="skeleton h-4 w-28" />
        <div className="grid grid-cols-2 gap-2">
          <div className="skeleton h-12 rounded-box" />
          <div className="skeleton h-12 rounded-box" />
        </div>
      </div>
    );
  }

  return (
    <div className="mt-3 min-w-0 rounded-box bg-base-200 p-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="min-w-0 rounded-box bg-base-100 p-2">
          <p className="flex min-w-0 items-center gap-1.5 text-xs text-base-content/55"><UsersRound size={13} className="shrink-0" /><span className="truncate">Project leads</span></p>
          <p className="mt-1 text-lg font-semibold">{project?.leadCount ?? 0}</p>
        </div>
        <div className="min-w-0 rounded-box bg-base-100 p-2">
          <p className="flex min-w-0 items-center gap-1.5 text-xs text-base-content/55"><Trophy size={13} className="shrink-0" /><span className="truncate">Won rate</span></p>
          <p className="mt-1 text-lg font-semibold">{project?.wonRate ?? 0}%</p>
        </div>
      </div>
      <div className="mt-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-base-content/70">Agents on hand</p>
          <span className="badge badge-outline badge-sm">{agents.length}</span>
        </div>
        <div className="mt-2 grid gap-1.5">
          {agents.slice(0, 4).map((agent) => (
            <div className="flex min-w-0 items-center justify-between gap-2 rounded-box bg-base-100 px-2 py-1.5" key={agent.agentId}>
              <div className="flex min-w-0 items-center gap-2">
                <TeamAvatar name={agent.agentName ?? "Agent"} sizeClass="size-9" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{agent.agentName ?? "Unknown agent"}</p>
                  <p className="truncate text-[11px] text-base-content/55">{agent.agentEmail ?? `${agent.active ?? 0} active / ${agent.handled} total leads`}</p>
                  <p className="text-[11px] text-base-content/55">{agent.active ?? 0} active / {agent.handled} total leads</p>
                </div>
              </div>
              <span className="badge badge-success badge-sm shrink-0 whitespace-nowrap">{agent.wonRate}% won</span>
            </div>
          ))}
          {agents.length > 4 ? <p className="text-xs text-base-content/55">+{agents.length - 4} more agents</p> : null}
          {agents.length === 0 ? <p className="rounded-box bg-base-100 p-2 text-xs text-base-content/60">No agents currently hold leads for this project.</p> : null}
        </div>
      </div>
    </div>
  );
}

export default function ProjectsPage() {
  const general = useWorkspaceSettings();
  const [projects, setProjects] = useState<Project[]>([]);
  const [summary, setSummary] = useState({ activeProjects: 0, inactiveProjects: 0, totalProjects: 0 });
  const [role, setRole] = useState<Role | null>(null);
  const [projectQuery, setProjectQuery] = useState(readInitialParam("search") ?? "");
  const debouncedProjectQuery = useDebouncedValue(projectQuery);
  const [statusFilter, setStatusFilter] = useState<"all" | Project["status"]>(readProjectStatusParam(readInitialParam("status")));
  const [viewMode, setViewMode] = useState<"auto" | "table" | "cards">("auto");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(general.recordsPerPage);
  const [totalRows, setTotalRows] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [performanceByProject, setPerformanceByProject] = useState<Record<string, AssignmentPerformance>>({});
  const [performanceLoading, setPerformanceLoading] = useState(false);
  const [detailsProject, setDetailsProject] = useState<Project | null>(null);
  const toast = useToast();
  const canManage = role === "admin" || role === "manager";
  const isAdmin = role === "admin";
  const visibleProjects = projects;
  const [updatingProjectId, setUpdatingProjectId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [projectRows, summaryRow] = await Promise.all([
        api.projects({ page, limit, search: debouncedProjectQuery, status: statusFilter }),
        api.projectSummary()
      ]);
      setProjects(projectRows.items);
      setTotalRows(projectRows.total);
      setTotalPages(projectRows.totalPages);
      setSummary(summaryRow);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load projects");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setRole(getStoredUser()?.role ?? null);
    load();
  }, [page, limit, debouncedProjectQuery, statusFilter]);

  useEffect(() => {
    if (!isAdmin || loading || projects.length === 0) {
      setPerformanceByProject({});
      setPerformanceLoading(false);
      return;
    }

    let cancelled = false;
    setPerformanceLoading(true);
    Promise.all(projects.map((project) => api.assignmentPerformance(project.id).then((performance) => [project.id, performance] as const)))
      .then((rows) => {
        if (!cancelled) setPerformanceByProject(Object.fromEntries(rows));
      })
      .catch(() => {
        if (!cancelled) setPerformanceByProject({});
      })
      .finally(() => {
        if (!cancelled) setPerformanceLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAdmin, loading, projects]);

  useEffect(() => {
    setPage(1);
  }, [limit, debouncedProjectQuery, statusFilter]);

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await api.createProject({
        name: String(form.get("name")),
        value: Number(parseGroupedNumber(String(form.get("value") || "0")) || 0)
      });
      formElement.reset();
      toast.success("Project created");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create project");
    }
  }

  async function updateProjectValue(project: Project, value: string) {
    setUpdatingProjectId(project.id);
    try {
      await api.updateProject(project.id, { value });
      toast.success("Project value updated");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update project value");
    } finally {
      setUpdatingProjectId(null);
    }
  }

  async function updateProjectStatus(project: Project, status: Project["status"]) {
    setUpdatingProjectId(project.id);
    try {
      await api.updateProject(project.id, { status });
      toast.success("Project status updated");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update project status");
    } finally {
      setUpdatingProjectId(null);
    }
  }

  return (
    <AppShell title="Projects" description="Track revenue projects, onboarding work, and deal-critical deliverables." actions={canManage ? <button className="btn btn-primary" onClick={() => document.getElementById("new-project-modal")?.click()}><Plus size={18} />New Project</button> : null}>
      <input type="checkbox" id="new-project-modal" className="modal-toggle" />
      <div className="modal">
        <div className="modal-box">
          <h3 className="font-bold text-lg">New Project</h3>
          <form className="mt-4 grid gap-3" onSubmit={createProject}>
            <input name="name" className="input input-bordered" placeholder="Project name" required />
            <input name="value" className="input input-bordered" placeholder="Project value" inputMode="decimal" defaultValue="0" />
            <div className="modal-action">
              <label htmlFor="new-project-modal" className="btn">Cancel</label>
              <button className="btn btn-primary">Create</button>
            </div>
          </form>
        </div>
        <label className="modal-backdrop" htmlFor="new-project-modal">Close</label>
      </div>
      {detailsProject ? (
        <div className="modal modal-open">
          <SystemDialogPanel>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate text-lg font-bold">{detailsProject.name}</h3>
                <p className="text-sm text-base-content/60">Project leads, won rate, and agents currently holding leads.</p>
              </div>
              <button type="button" className="btn btn-ghost btn-circle btn-sm" aria-label="Close project details" onClick={() => setDetailsProject(null)}>
                <X size={18} />
              </button>
            </div>
            <ProjectAdminInsight performance={performanceByProject[detailsProject.id]} loading={performanceLoading && !performanceByProject[detailsProject.id]} />
            <div className="modal-action">
              <button type="button" className="btn" onClick={() => setDetailsProject(null)}>Close</button>
            </div>
          </SystemDialogPanel>
          <button type="button" className="modal-backdrop" aria-label="Close project details" onClick={() => setDetailsProject(null)}>Close</button>
        </div>
      ) : null}
      <CompactMetricRail>
        <CompactMetricPill label="Active" value={String(summary.activeProjects)} tone="bg-info/15" loading={loading} />
        <CompactMetricPill label="Inactive" value={String(summary.inactiveProjects)} tone="bg-warning/15" loading={loading} />
        <CompactMetricPill label="Total" value={String(summary.totalProjects)} tone="bg-success/15" loading={loading} />
      </CompactMetricRail>
      <div className="hidden gap-4 md:grid lg:grid-cols-3">
        <MetricCard label="Active Projects" value={String(summary.activeProjects)} delta="Live" icon={FolderKanban} loading={loading} />
        <MetricCard label="Inactive Projects" value={String(summary.inactiveProjects)} delta="Paused" icon={Power} loading={loading} />
        <MetricCard label="Total Projects" value={String(summary.totalProjects)} delta="All" icon={FolderKanban} loading={loading} />
      </div>
      <SectionCard title="Project Board" description="Live project based on leads.">
        <TableToolbar pagination={{ page, limit, total: totalRows, totalPages, onPageChange: setPage, onLimitChange: setLimit }}>
          <SearchControl value={projectQuery} placeholder="Search projects..." onChange={setProjectQuery} />
          <FilterSelect value={statusFilter} onChange={setStatusFilter} label="Status" icon={FolderKanban}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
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
            <thead><tr><th>Project</th><th>Status</th><th>Value</th><th>Progress</th>{isAdmin ? <th className="text-right">Details</th> : null}</tr></thead>
            <tbody>
              {loading ? <TableRowsSkeleton rows={limit > 10 ? 6 : limit} columns={isAdmin ? 5 : 4} /> : null}
              {!loading && visibleProjects.map((project) => (
                <tr key={project.id}>
                  <td className="font-medium">{project.name}</td>
                  <td>
                    {isAdmin ? (
                      <select
                        className="select select-bordered select-sm min-w-32 capitalize"
                        value={project.status}
                        disabled={updatingProjectId === project.id}
                        onChange={(event) => updateProjectStatus(project, event.target.value as Project["status"])}
                      >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    ) : (
                      <span className="badge badge-outline capitalize">{project.status}</span>
                    )}
                  </td>
                  <td className="min-w-44">
                    {isAdmin ? (
                      <ProjectValueInput project={project} currency={general.currency} disabled={updatingProjectId === project.id} onSave={updateProjectValue} />
                    ) : (
                      <span className="font-medium">{formatMoney(project.value || 0, general)}</span>
                    )}
                  </td>
                  <td className="min-w-44">
                    <div className="tooltip tooltip-left flex items-center gap-2" data-tip={projectProgressTooltip}>
                      <progress className="progress progress-primary w-full" value={project.progress} max="100" />
                      <span className="text-xs font-medium">{project.progress}%</span>
                    </div>
                  </td>
                  {isAdmin ? (
                    <td className="text-right">
                      <button type="button" className="btn btn-square btn-ghost btn-sm" aria-label={`View ${project.name} project leads`} onClick={() => setDetailsProject(project)}>
                        <Eye size={17} />
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
              {!loading && visibleProjects.length === 0 ? <tr><td colSpan={isAdmin ? 5 : 4} className="py-8 text-center text-base-content/60">No projects found.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <div className={`mt-1 grid gap-px md:mt-4 md:gap-2 ${viewMode === "table" ? "hidden" : viewMode === "auto" ? "md:hidden" : "md:grid-cols-2 xl:grid-cols-4"}`}>
          {loading ? <CardListSkeleton rows={4} /> : null}
          {!loading && visibleProjects.map((project) => (
            <div className="min-w-0 rounded-box border border-base-300 bg-base-100 p-2 shadow-sm md:bg-base-200 md:p-4" key={project.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold md:text-base">{project.name}</p>
                  <p className="truncate text-xs text-base-content/60 md:text-sm">Progress from linked leads</p>
                </div>
                {isAdmin ? (
                  <select
                    className="select select-bordered select-xs h-7 min-h-7 w-24 shrink-0 capitalize md:w-28"
                    value={project.status}
                    disabled={updatingProjectId === project.id}
                    onChange={(event) => updateProjectStatus(project, event.target.value as Project["status"])}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                ) : (
                  <span className="badge badge-outline capitalize">{project.status}</span>
                )}
              </div>
              <div className="mt-2 rounded-box bg-base-100 p-2 text-sm md:bg-base-100/70">
                <p className="text-xs text-base-content/55">Value</p>
                {isAdmin ? (
                  <div className="mt-1">
                    <ProjectValueInput project={project} currency={general.currency} disabled={updatingProjectId === project.id} onSave={updateProjectValue} />
                  </div>
                ) : (
                  <p className="truncate font-semibold">{formatMoney(project.value || 0, general)}</p>
                )}
              </div>
              <div className="tooltip tooltip-top mt-3 flex items-center gap-2" data-tip={projectProgressTooltip}>
                <progress className="progress progress-primary w-full" value={project.progress} max="100" />
                <span className="text-xs font-semibold">{project.progress}%</span>
              </div>
              {isAdmin ? (
                <button type="button" className="btn btn-sm mt-3 w-full" onClick={() => setDetailsProject(project)}>
                  <Eye size={16} />
                  Project leads
                </button>
              ) : null}
            </div>
          ))}
          {!loading && visibleProjects.length === 0 ? <div className="rounded-box bg-base-200 p-4 text-sm text-base-content/60">No projects found.</div> : null}
        </div>
        <div className="hidden md:block">
          <TablePagination page={page} limit={limit} total={totalRows} totalPages={totalPages} onPageChange={setPage} onLimitChange={setLimit} />
        </div>
      </SectionCard>
    </AppShell>
  );
}
