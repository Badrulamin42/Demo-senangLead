"use client";

import { useEffect, useMemo, useRef, useState, type TouchEvent } from "react";
import { BarChart3, CalendarDays, Download, FolderKanban, Medal, Settings2, Target, TrendingUp, UsersRound } from "lucide-react";
import { AppShell, TeamAvatar } from "../components/app-shell";
import { MetricCard, SectionCard } from "../components/crm-widgets";
import { ResponsiveSelect } from "../components/table-controls";
import { api, type AnalyticsSummary } from "../lib/api";
import { useToast } from "../lib/toast";
import { formatMoney, formatWorkspaceDate, useWorkspaceSettings } from "../lib/workspace-settings";

type Preset = "daily" | "monthly" | "yearly" | "custom";
type GroupBy = "auto" | "day" | "month" | "year";
type AnalyticsTab = "leads" | "projects" | "agents";

const analyticsTabs: AnalyticsTab[] = ["leads", "projects", "agents"];

function delta(value: number, suffix = "%") {
  const rounded = Math.round(value * 10) / 10;
  return `${rounded >= 0 ? "+" : ""}${rounded}${suffix}`;
}

function labelStatus(value: string) {
  return value.replace("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatTrendLabel(value: string, groupBy?: string) {
  const date = new Date(value);
  if (groupBy === "year") return date.toLocaleDateString(undefined, { year: "numeric" });
  if (groupBy === "month") return date.toLocaleDateString(undefined, { month: "short" });
  return date.toLocaleDateString(undefined, { month: "short", day: "2-digit" });
}

function trendTone(value: number) {
  if (value > 0) return "text-success";
  if (value < 0) return "text-error";
  return "text-base-content/60";
}

function periodChange(current: number, previous: number) {
  if (!previous && !current) return 0;
  if (!previous) return 100;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function avg(values: number[]) {
  const validValues = values.filter((value) => Number.isFinite(value));
  return validValues.length ? Math.round((validValues.reduce((sum, value) => sum + value, 0) / validValues.length) * 10) / 10 : 0;
}

function safeNumber(value: unknown) {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric : 0;
}

function safePercent(value: unknown) {
  return Math.max(0, Math.min(Math.round(safeNumber(value) * 10) / 10, 100));
}

function firstNumber(row: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return 0;
}

function projectLeadCount(project: NonNullable<AnalyticsSummary["topProjects"]>[number]) {
  return firstNumber(project as unknown as Record<string, unknown>, ["leads", "leadCount", "lead_count", "totalLeads", "total_leads"]);
}

function projectWonCount(project: NonNullable<AnalyticsSummary["topProjects"]>[number]) {
  return firstNumber(project as unknown as Record<string, unknown>, ["wonLeads", "wonleads", "won_leads", "won", "completed"]);
}

function projectWinRate(project: NonNullable<AnalyticsSummary["topProjects"]>[number]) {
  const explicit = firstNumber(project as unknown as Record<string, unknown>, ["winRate", "winrate", "win_rate", "wonLeadPercent", "won_lead_percent"]);
  if (explicit) return safePercent(explicit);
  const leads = projectLeadCount(project);
  return leads ? safePercent((projectWonCount(project) / leads) * 100) : 0;
}

function agentAssignedCount(agent: NonNullable<AnalyticsSummary["agentPerformance"]>[number]) {
  return firstNumber(agent as unknown as Record<string, unknown>, ["assigned", "assignedLeads", "assigned_leads", "totalLeads", "total_leads"]);
}

function agentWonCount(agent: NonNullable<AnalyticsSummary["agentPerformance"]>[number]) {
  return firstNumber(agent as unknown as Record<string, unknown>, ["completed", "wonLeads", "wonleads", "won_leads", "won"]);
}

function agentWinRate(agent: NonNullable<AnalyticsSummary["agentPerformance"]>[number]) {
  const explicit = firstNumber(agent as unknown as Record<string, unknown>, ["winRate", "winrate", "win_rate", "completionRate", "completion_rate"]);
  if (explicit) return safePercent(explicit);
  const assigned = agentAssignedCount(agent);
  return assigned ? safePercent((agentWonCount(agent) / assigned) * 100) : 0;
}

function csvCell(value: unknown) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (typeof window === "undefined") return;
  const headers = Object.keys(rows[0] ?? { empty: "" });
  const csv = [
    headers.map(csvCell).join(","),
    ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(","))
  ].join("\r\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function TrendLineChart({ rows, groupBy }: { rows: NonNullable<AnalyticsSummary["trend"]>; groupBy?: string }) {
  const [zoom, setZoom] = useState(1);
  const max = Math.max(...rows.flatMap((row) => typeof row === "number" ? [row] : [row.total, row.won]), 1);
  const chartWidth = 640;
  const chartHeight = 260;
  const padding = { top: 18, right: 22, bottom: 42, left: 34 };
  const plotWidth = chartWidth - padding.left - padding.right;
  const plotHeight = chartHeight - padding.top - padding.bottom;
  const points = rows.map((row, index) => {
    const total = typeof row === "number" ? row : row.total;
    const won = typeof row === "number" ? 0 : row.won;
    const x = padding.left + (rows.length <= 1 ? plotWidth / 2 : (index / (rows.length - 1)) * plotWidth);
    const yTotal = padding.top + plotHeight - (total / max) * plotHeight;
    const yWon = padding.top + plotHeight - (won / max) * plotHeight;
    const label = typeof row === "number" ? String(index + 1) : formatTrendLabel(row.label, groupBy);
    return { x, yTotal, yWon, total, won, label };
  });
  const totalPath = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.yTotal}`).join(" ");
  const wonPath = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.yWon}`).join(" ");
  const yTicks = [max, Math.round(max / 2), 0];

  return (
    <div className="mt-3 rounded-box bg-base-200 p-2 sm:mt-4 sm:p-4">
      <div className="mb-2 flex items-center justify-end gap-1 sm:hidden">
        <button type="button" className="btn btn-xs btn-ghost" onClick={() => setZoom((value) => Math.max(1, Math.round((value - 0.25) * 100) / 100))} disabled={zoom === 1}>
          -
        </button>
        <button type="button" className="btn btn-xs btn-ghost" onClick={() => setZoom(1)}>
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" className="btn btn-xs btn-ghost" onClick={() => setZoom((value) => Math.min(2, Math.round((value + 0.25) * 100) / 100))} disabled={zoom === 2}>
          +
        </button>
      </div>
      {rows.length === 0 ? <div className="grid size-full place-items-center text-sm text-base-content/60">No lead activity in this range.</div> : null}
      {rows.length ? (
        <div className="overflow-x-auto overflow-y-hidden" data-tab-swipe-ignore>
          <svg className="h-auto min-w-full transition-[width] duration-200" style={{ width: `${zoom * 100}%` }} viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label="Lead trend line chart">
            <defs>
              <linearGradient id="leadTrendFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            {yTicks.map((tick, index) => {
              const y = padding.top + plotHeight - (tick / max) * plotHeight;
              return (
                <g key={`${tick}-${index}`}>
                  <line x1={padding.left} x2={chartWidth - padding.right} y1={y} y2={y} className="stroke-base-content/10" />
                  <text x={padding.left - 10} y={y + 4} textAnchor="end" className="fill-base-content/45 text-[10px]">{tick}</text>
                </g>
              );
            })}
            <path d={`${totalPath} L ${points.at(-1)?.x ?? padding.left} ${padding.top + plotHeight} L ${points[0]?.x ?? padding.left} ${padding.top + plotHeight} Z`} className="fill-primary text-primary opacity-30" fill="url(#leadTrendFill)" />
            <path d={totalPath} className="fill-none stroke-primary" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <path d={wonPath} className="fill-none stroke-success" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            {points.map((point, index) => {
              const previous = points[index - 1]?.total ?? point.total;
              const change = index === 0 ? 0 : periodChange(point.total, previous);
              return (
                <g key={`${point.label}-${index}`}>
                  <line x1={point.x} x2={point.x} y1={padding.top} y2={padding.top + plotHeight} className="stroke-base-content/5" />
                  <circle cx={point.x} cy={point.yTotal} r="4" className="fill-primary stroke-base-100" strokeWidth="2">
                    <title>{`${point.label}: ${point.total} leads (${index === 0 ? "first period" : `${delta(change)} vs previous`})`}</title>
                  </circle>
                  <circle cx={point.x} cy={point.yWon} r="4" className="fill-success stroke-base-100" strokeWidth="2">
                    <title>{`${point.label}: ${point.won} won leads`}</title>
                  </circle>
                  <text x={point.x} y={chartHeight - 18} textAnchor="middle" className="fill-base-content/55 text-[10px]">{point.label}</text>
                </g>
              );
            })}
          </svg>
        </div>
      ) : null}
    </div>
  );
}

function BreakdownList({ rows, emptyLabel = "No data" }: { rows: { label: string; value: number }[]; emptyLabel?: string }) {
  const max = Math.max(...rows.map((row) => row.value), 1);

  return (
    <div className="mt-4 space-y-3">
      {rows.map((row) => (
        <div key={row.label}>
          <div className="mb-1 flex items-center justify-between gap-3 text-sm">
            <span className="font-medium capitalize">{labelStatus(row.label)}</span>
            <span className="text-base-content/60">{row.value}</span>
          </div>
          <progress className="progress progress-primary h-2 w-full" value={row.value} max={max} />
        </div>
      ))}
      {rows.length === 0 ? <div className="rounded-box bg-base-200 p-4 text-sm text-base-content/60">{emptyLabel}</div> : null}
    </div>
  );
}

function RadialStat({ label, value, helper, tone = "text-primary" }: { label: string; value: number; helper?: string; tone?: string }) {
  const displayValue = safePercent(value);
  return (
    <div className="grid min-w-0 place-items-center rounded-box bg-base-200 p-2 text-center sm:p-3">
      <div className={`radial-progress ${tone} [--size:4rem] [--thickness:0.4rem] sm:[--size:5rem] sm:[--thickness:0.45rem]`} style={{ "--value": displayValue } as React.CSSProperties} role="progressbar">
        <span className="text-sm font-bold">{displayValue}%</span>
      </div>
      <p className="mt-2 max-w-full truncate text-xs font-semibold sm:text-sm">{label}</p>
      {helper ? <p className="mt-0.5 max-w-full truncate text-[10px] text-base-content/55 sm:text-xs">{helper}</p> : null}
    </div>
  );
}

function RankMedal({ rank }: { rank: number }) {
  const styles = [
    "border-amber-300 bg-amber-100 text-amber-700",
    "border-slate-300 bg-slate-100 text-slate-600",
    "border-orange-300 bg-orange-100 text-orange-700"
  ];
  if (rank > 3) return null;

  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold ${styles[rank - 1]}`}>
      <Medal size={13} />
      {rank}
    </span>
  );
}

function ProjectPerformance({ rows, general }: { rows: NonNullable<AnalyticsSummary["topProjects"]>; general: ReturnType<typeof useWorkspaceSettings> }) {
  const maxLeads = Math.max(...rows.map(projectLeadCount), 1);

  return (
    <div className="mt-4 grid gap-3">
      {rows.map((project, index) => {
        const leads = projectLeadCount(project);
        const won = projectWonCount(project);
        const winRate = projectWinRate(project);
        const rank = index + 1;
        return (
          <div className="grid gap-3 rounded-box bg-base-200 p-3 md:grid-cols-[auto_minmax(0,1fr)_auto]" key={project.id}>
            <RadialStat label="Won" value={winRate} helper={`${won}/${leads} leads`} tone={winRate ? "text-success" : "text-base-content/40"} />
            <div className="min-w-0 self-center">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <RankMedal rank={rank} />
                <p className="truncate font-semibold">{project.name}</p>
                <span className="badge badge-outline badge-sm capitalize">{labelStatus(project.status)}</span>
              </div>
              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between text-xs text-base-content/60">
                  <span>Lead volume</span>
                  <span>{leads}</span>
                </div>
                <progress className="progress progress-primary h-2 w-full" value={leads} max={maxLeads} />
              </div>
            </div>
            <div className="self-center text-left md:text-right">
              <p className="text-xs text-base-content/55">Estimated Value</p>
              <p className="font-semibold">{formatMoney(project.estimatedValue, general)}</p>
            </div>
          </div>
        );
      })}
      {rows.length === 0 ? <div className="rounded-box bg-base-200 p-4 text-sm text-base-content/60">No project activity in this range.</div> : null}
    </div>
  );
}

function AgentPerformance({ rows, general }: { rows: NonNullable<AnalyticsSummary["agentPerformance"]>; general: ReturnType<typeof useWorkspaceSettings> }) {
  const maxAssigned = Math.max(...rows.map(agentAssignedCount), 1);

  return (
    <div className="mt-4 grid gap-3">
      {rows.map((agent, index) => {
        const assigned = agentAssignedCount(agent);
        const won = agentWonCount(agent);
        const winRate = agentWinRate(agent);
        const rank = index + 1;
        return (
          <div className="grid gap-3 rounded-box bg-base-200 p-3 lg:grid-cols-[auto_minmax(0,1fr)_minmax(180px,0.45fr)]" key={agent.id}>
            <RadialStat label="Won Rate" value={winRate} helper={`${won}/${assigned} won`} tone={winRate ? "text-success" : "text-base-content/40"} />
            <div className="min-w-0 self-center">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <TeamAvatar name={agent.name} imageUrl={agent.avatarUrl} sizeClass="size-10" />
                <RankMedal rank={rank} />
                <p className="truncate font-semibold">{agent.name}</p>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs text-base-content/60">
                    <span>Total leads</span>
                    <span>{assigned}</span>
                  </div>
                  <progress className="progress progress-primary h-2 w-full" value={assigned} max={maxAssigned} />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs text-base-content/60">
                    <span>Active load</span>
                    <span>{safePercent(agent.loadPercent)}%</span>
                  </div>
                  <progress className="progress progress-warning h-2 w-full" value={safePercent(agent.loadPercent)} max="100" />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 self-center text-sm">
              <div className="rounded-box bg-base-100 p-2">
                <p className="text-xs text-base-content/55">Won Value</p>
                <p className="font-semibold">{formatMoney(safeNumber(agent.wonValue), general)}</p>
              </div>
              <div className="rounded-box bg-base-100 p-2">
                <p className="text-xs text-base-content/55">Avg Won</p>
                <p className="font-semibold">{formatMoney(safeNumber(agent.averageWonValue), general)}</p>
              </div>
            </div>
          </div>
        );
      })}
      {rows.length === 0 ? <div className="rounded-box bg-base-200 p-4 text-sm text-base-content/60">No agent activity in this range.</div> : null}
    </div>
  );
}

export default function AnalyticsPage() {
  const general = useWorkspaceSettings();
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [activeTab, setActiveTab] = useState<AnalyticsTab>("leads");
  const [preset, setPreset] = useState<Preset>("monthly");
  const [year, setYear] = useState(new Date().getFullYear());
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [groupBy, setGroupBy] = useState<GroupBy>("auto");
  const [projectLimit, setProjectLimit] = useState<5 | 10>(5);
  const [agentLimit, setAgentLimit] = useState<5 | 10>(5);
  const [dateRangeOpen, setDateRangeOpen] = useState(false);
  const dateRangeRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const toast = useToast();

  useEffect(() => {
    const params = preset === "custom" ? { preset, startDate, endDate, groupBy } : preset === "monthly" ? { preset, year } : { preset };
    api.analytics(params).then(setSummary).catch((err) => toast.error(err.message));
  }, [preset, year, startDate, endDate, groupBy]);

  useEffect(() => {
    if (preset !== "custom") setDateRangeOpen(false);
  }, [preset]);

  useEffect(() => {
    if (!dateRangeOpen) return;

    function handleOutsidePointer(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (dateRangeRef.current?.contains(target)) return;
      setDateRangeOpen(false);
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setDateRangeOpen(false);
    }

    document.addEventListener("pointerdown", handleOutsidePointer, true);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointer, true);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [dateRangeOpen]);

  const metrics = summary?.metrics;
  const allProjects = useMemo(() => summary?.topProjects ?? [], [summary?.topProjects]);
  const allAgents = useMemo(() => summary?.agentPerformance ?? [], [summary?.agentPerformance]);
  const topProjects = useMemo(() => allProjects.slice(0, projectLimit), [allProjects, projectLimit]);
  const agentRows = useMemo(() => allAgents.slice(0, agentLimit), [allAgents, agentLimit]);
  const agentAvgWinRate = avg(agentRows.map(agentWinRate));
  const agentWonTotal = agentRows.reduce((sum, agent) => sum + agentWonCount(agent), 0);
  const projectAvgWinRate = avg(topProjects.map(projectWinRate));
  const projectLeadTotal = topProjects.reduce((sum, project) => sum + projectLeadCount(project), 0);
  const yearOptions = useMemo(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: 8 }, (_, index) => current - index);
  }, []);

  function exportLeads() {
    downloadCsv("analytics-leads.csv", [
      { metric: "Total Leads", value: metrics?.totalLeads ?? 0 },
      { metric: "Win Rate", value: `${metrics?.winRate ?? 0}%` },
      { metric: "Open Leads", value: metrics?.openLeads ?? 0 },
      { metric: "Unassigned Leads", value: metrics?.unassignedLeads ?? 0 },
      { metric: "Won Value", value: metrics?.wonValue ?? 0 }
    ]);
  }

  function exportProjects() {
    downloadCsv("analytics-project-performance.csv", topProjects.map((project) => ({
      project: project.name,
      status: labelStatus(project.status),
      leads: projectLeadCount(project),
      won_leads: projectWonCount(project),
      won_rate: `${projectWinRate(project)}%`,
      estimated_value: safeNumber(project.estimatedValue)
    })));
  }

  function exportAgents() {
    downloadCsv("analytics-agent-performance.csv", agentRows.map((agent) => ({
      agent: agent.name,
      assigned_leads: agentAssignedCount(agent),
      active_leads: safeNumber(agent.active),
      won_leads: agentWonCount(agent),
      won_rate: `${agentWinRate(agent)}%`,
      active_load: `${safePercent(agent.loadPercent)}%`,
      won_value: safeNumber(agent.wonValue),
      average_won_value: safeNumber(agent.averageWonValue)
    })));
  }

  function exportCurrentTab() {
    if (activeTab === "projects") exportProjects();
    else if (activeTab === "agents") exportAgents();
    else exportLeads();
  }

  function openAdjacentTab(direction: 1 | -1) {
    const currentIndex = analyticsTabs.indexOf(activeTab);
    const nextIndex = Math.max(0, Math.min(analyticsTabs.length - 1, currentIndex + direction));
    if (nextIndex !== currentIndex) setActiveTab(analyticsTabs[nextIndex]);
  }

  function shouldIgnoreSwipe(target: EventTarget | null) {
    return target instanceof Element && Boolean(target.closest("button, a, input, textarea, select, [role='button'], .dropdown, [data-tab-swipe-ignore]"));
  }

  function handleTabSwipeStart(event: TouchEvent<HTMLDivElement>) {
    if (shouldIgnoreSwipe(event.target)) {
      swipeStartRef.current = null;
      return;
    }
    const touch = event.touches[0];
    swipeStartRef.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  }

  function handleTabSwipeEnd(event: TouchEvent<HTMLDivElement>) {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || shouldIgnoreSwipe(event.target)) return;

    const touch = event.changedTouches[0];
    if (!touch) return;

    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaX) < 56 || Math.abs(deltaX) < Math.abs(deltaY) * 1.4) return;

    openAdjacentTab(deltaX < 0 ? 1 : -1);
  }

  return (
    <AppShell
      title="Analytics"
      description="Compare lead, project, and agent performance across daily, monthly, yearly, or custom ranges."
      eyebrow="Revenue Intelligence"
      actions={
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 lg:w-auto">
          <div className="join max-w-full overflow-x-auto">
            {(["daily", "monthly", "yearly", "custom"] as const).map((item) => (
              <button key={item} type="button" className={`btn join-item btn-sm shrink-0 capitalize ${preset === item ? "btn-primary" : ""}`} onClick={() => setPreset(item)}>
                {item}
              </button>
            ))}
          </div>
          {preset === "monthly" ? (
            <ResponsiveSelect
              label="Year"
              className="w-28 shrink-0"
              options={yearOptions.map((item) => ({ value: String(item), label: item }))}
              value={String(year)}
              onChange={(nextYear) => setYear(Number(nextYear))}
            />
          ) : null}
          {preset === "custom" ? (
            <div ref={dateRangeRef} className={`dropdown dropdown-end ${dateRangeOpen ? "dropdown-open" : ""}`}>
              <button type="button" className="btn btn-sm" onClick={() => setDateRangeOpen((open) => !open)} aria-expanded={dateRangeOpen}>
                <Settings2 size={16} />
                Date Range
              </button>
              {dateRangeOpen ? (
                <div className="dropdown-content z-40 mt-2 w-[calc(100vw-2rem)] max-w-80 rounded-box border border-base-300 bg-base-100 p-4 shadow-xl">
                  <div className="grid gap-3">
                    <label className="grid gap-1.5">
                      <span className="text-sm font-semibold">Start date</span>
                      <input className="input input-bordered input-sm" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
                    </label>
                    <label className="grid gap-1.5">
                      <span className="text-sm font-semibold">End date</span>
                      <input className="input input-bordered input-sm" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
                    </label>
                    <label className="grid gap-1.5">
                      <span className="text-sm font-semibold">Show chart by</span>
                      <ResponsiveSelect
                        label="Show chart by"
                        options={[
                          { value: "auto", label: "Auto" },
                          { value: "day", label: "Day" },
                          { value: "month", label: "Month" },
                          { value: "year", label: "Year" }
                        ]}
                        value={groupBy}
                        onChange={setGroupBy}
                      />
                    </label>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
          <button type="button" className="btn btn-sm btn-outline shrink-0 max-sm:px-2" onClick={exportCurrentTab}>
            <Download size={16} />
            <span className="max-sm:hidden">Export Excel</span>
            <span className="sm:hidden">Export</span>
          </button>
        </div>
      }
    >
      <div className="sticky top-0 z-[80] -mx-3 border-y border-base-300 bg-base-100/95 p-2 shadow-sm backdrop-blur sm:-mx-4 lg:static lg:mx-0 lg:rounded-box lg:border lg:bg-base-100">
        <div className="grid grid-cols-3 gap-1 rounded-box bg-base-200 p-1">
          {analyticsTabs.map((tab) => (
            <button
              key={tab}
              type="button"
              className={`btn btn-sm min-h-10 border-0 capitalize transition-all ${
                activeTab === tab
                  ? "bg-linear-to-r from-primary via-secondary to-accent text-primary-content shadow-md shadow-primary/20 hover:brightness-105"
                  : "btn-ghost bg-transparent text-base-content/65 hover:bg-base-100 hover:text-base-content"
              }`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 rounded-box border border-base-300 bg-base-100 p-3 text-sm text-base-content/65 sm:p-4">
        <span className="inline-flex flex-wrap items-center gap-2">
          <CalendarDays size={16} className="text-primary" />
          Current range: {summary?.range ? `${formatWorkspaceDate(summary.range.startDate, general)} to ${formatWorkspaceDate(summary.range.endDate, general)} - chart by ${summary.range.groupBy ?? "auto"}` : "Loading"}
        </span>
      </div>

      <div onTouchStart={handleTabSwipeStart} onTouchEnd={handleTabSwipeEnd}>
        {activeTab === "leads" ? (
          <>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
            <MetricCard label="Total Leads" value={String(metrics?.totalLeads ?? 0)} delta={delta(metrics?.leadDelta ?? 0)} icon={UsersRound} />
            <MetricCard label="Win Rate" value={`${metrics?.winRate ?? 0}%`} delta={delta(metrics?.winRateDelta ?? 0)} icon={TrendingUp} />
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.85fr)]">
            <SectionCard title="Lead Trend" description="Lead volume with won leads highlighted for the selected date range.">
              <TrendLineChart rows={summary?.trend ?? []} groupBy={summary?.range?.groupBy} />
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-base-content/60">
                <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-primary" />Total leads</span>
                <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-success" />Won leads</span>
              </div>
            </SectionCard>
            <SectionCard title="Lead Funnel" description="Status distribution for leads created in this range.">
              <BreakdownList rows={summary?.statusBreakdown ?? []} />
            </SectionCard>
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <SectionCard title="Source Mix" description="Where leads came from in the selected period.">
              <BreakdownList rows={summary?.sourceBreakdown ?? []} />
            </SectionCard>
            <SectionCard title="Lead Workload" description="Open, won, and unassigned lead health.">
              <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
                <RadialStat label="Won" value={metrics?.winRate ?? 0} helper={`${metrics?.wonValue ? formatMoney(metrics.wonValue, general) : "No won value"}`} tone="text-success" />
                <RadialStat label="Open" value={metrics?.totalLeads ? Math.round(((metrics.openLeads ?? 0) / metrics.totalLeads) * 100) : 0} helper={`${metrics?.openLeads ?? 0} active`} tone="text-warning" />
                <RadialStat label="Unassigned" value={metrics?.totalLeads ? Math.round(((metrics.unassignedLeads ?? 0) / metrics.totalLeads) * 100) : 0} helper={`${metrics?.unassignedLeads ?? 0} queue`} tone="text-error" />
              </div>
            </SectionCard>
          </div>
          </>
        ) : null}

        {activeTab === "projects" ? (
          <>
          <div className="mt-4 grid gap-3 sm:gap-4 md:grid-cols-2">
            <MetricCard label="Project Leads" value={String(projectLeadTotal)} delta="Top projects" icon={FolderKanban} />
            <MetricCard label="Avg Won Rate" value={`${projectAvgWinRate}%`} delta="Won / leads" icon={TrendingUp} />
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.85fr)]">
            <SectionCard
              title="Project Performance By Leads"
              description="Projects ranked by total linked leads. Circles show won leads as a percentage of all project leads."
              action={
                <div className="join">
                  {([5, 10] as const).map((limit) => (
                    <button key={limit} type="button" className={`btn btn-sm join-item ${projectLimit === limit ? "btn-primary" : "btn-ghost bg-base-100"}`} onClick={() => setProjectLimit(limit)}>
                      {limit}
                    </button>
                  ))}
                </div>
              }
            >
              <ProjectPerformance rows={topProjects} general={general} />
            </SectionCard>
            <SectionCard title="Project Status Mix" description="Active versus inactive project distribution.">
              <BreakdownList rows={summary?.projectBreakdown ?? []} />
              <div className="mt-4 grid grid-cols-2 gap-3">
                <RadialStat label="Active" value={(metrics?.activeProjects ?? 0) + (metrics?.inactiveProjects ?? 0) ? Math.round(((metrics?.activeProjects ?? 0) / ((metrics?.activeProjects ?? 0) + (metrics?.inactiveProjects ?? 0))) * 100) : 0} helper={`${metrics?.activeProjects ?? 0} projects`} tone="text-success" />
                <RadialStat label="Inactive" value={(metrics?.activeProjects ?? 0) + (metrics?.inactiveProjects ?? 0) ? Math.round(((metrics?.inactiveProjects ?? 0) / ((metrics?.activeProjects ?? 0) + (metrics?.inactiveProjects ?? 0))) * 100) : 0} helper={`${metrics?.inactiveProjects ?? 0} projects`} tone="text-warning" />
              </div>
            </SectionCard>
          </div>
          </>
        ) : null}

        {activeTab === "agents" ? (
          <>
          <div className="mt-4 grid gap-3 sm:gap-4 md:grid-cols-2">
            <MetricCard label="Total Won Leads" value={String(agentWonTotal)} delta="Agents" icon={Target} />
            <MetricCard label="Avg Agent Win Rate" value={`${agentAvgWinRate}%`} delta="Won / assigned" icon={BarChart3} />
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.85fr)]">
            <SectionCard
              title="Agent Performance"
              description="Won lead percentage, total assigned leads, won count, active load, and average won value."
              action={
                <div className="join">
                  {([5, 10] as const).map((limit) => (
                    <button key={limit} type="button" className={`btn btn-sm join-item ${agentLimit === limit ? "btn-primary" : "btn-ghost bg-base-100"}`} onClick={() => setAgentLimit(limit)}>
                      {limit}
                    </button>
                  ))}
                </div>
              }
            >
              <AgentPerformance rows={agentRows} general={general} />
            </SectionCard>
            <SectionCard title="Agent Load Overview" description="Current active workload by agent capacity.">
              <div className="mt-4 grid gap-3">
                {agentRows.map((agent) => (
                  <div key={agent.id}>
                    <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                      <span className="truncate font-medium">{agent.name}</span>
                      <span className="text-base-content/60">{safeNumber(agent.active)}/{safeNumber(agent.leadCapacity)}</span>
                    </div>
                    <progress className="progress progress-warning h-2 w-full" value={safePercent(agent.loadPercent)} max="100" />
                  </div>
                ))}
                {agentRows.length === 0 ? <div className="rounded-box bg-base-200 p-4 text-sm text-base-content/60">No agent activity in this range.</div> : null}
              </div>
            </SectionCard>
          </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
