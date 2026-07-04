import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

type MetricCardProps = {
  label: string;
  value: string;
  delta: string;
  tone?: string;
  icon: LucideIcon;
  loading?: boolean;
  href?: string;
};

type SectionCardProps = {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
};

type CompactMetricPillProps = {
  label: string;
  value: string;
  tone?: string;
  loading?: boolean;
  href?: string;
};

export function SkeletonLine({ className = "h-4 w-full" }: { className?: string }) {
  return <div className={`skeleton ${className}`} />;
}

export function MetricCardSkeleton() {
  return (
    <div className="card border border-base-300 bg-base-100 shadow-sm">
      <div className="card-body gap-3 p-4 sm:gap-4 sm:p-5">
        <div className="flex items-center justify-between">
          <SkeletonLine className="h-4 w-24" />
          <SkeletonLine className="size-9 rounded-box" />
        </div>
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
          <SkeletonLine className="h-7 w-28" />
          <SkeletonLine className="h-4 w-16" />
        </div>
      </div>
    </div>
  );
}

export function TableRowsSkeleton({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <tr key={rowIndex}>
          {Array.from({ length: columns }).map((__, columnIndex) => (
            <td key={columnIndex}>
              <SkeletonLine className={`h-4 ${columnIndex === 0 ? "w-32" : "w-20"}`} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function CardListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, index) => (
        <div className="rounded-box border border-base-300 bg-base-100 p-2 shadow-sm" key={index}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <SkeletonLine className="h-4 w-32" />
              <SkeletonLine className="h-3 w-24" />
            </div>
            <SkeletonLine className="h-5 w-16 rounded-full" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-px">
            <SkeletonLine className="h-12 rounded-box" />
            <SkeletonLine className="h-12 rounded-box" />
          </div>
        </div>
      ))}
    </>
  );
}

export function MetricCard({ label, value, delta, tone = "text-success", icon: Icon, loading = false, href }: MetricCardProps) {
  if (loading) return <MetricCardSkeleton />;

  const content = (
    <div className={`card border border-base-300 bg-base-100 shadow-sm ${href ? "transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" : ""}`}>
      <div className="card-body gap-3 p-4 sm:gap-4 sm:p-5">
        <div className="flex items-center justify-between">
          <span className="text-sm text-base-content/60">{label}</span>
          <div className="grid size-9 place-items-center rounded-box bg-base-200">
            <Icon size={19} />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
          <span className="min-w-0 break-all text-xl font-semibold leading-tight sm:text-2xl">{value}</span>
          <span className={`inline-flex items-center gap-1 text-sm font-medium ${tone}`}>
            {delta.startsWith("-") ? <ArrowDownRight size={16} /> : <ArrowUpRight size={16} />}
            {delta}
          </span>
        </div>
      </div>
    </div>
  );

  return href ? <Link href={href} className="block rounded-box">{content}</Link> : content;
}

export function CompactMetricPill({ label, value, tone = "bg-base-100", loading = false, href }: CompactMetricPillProps) {
  const content = (
    <div className={`min-w-0 rounded-box border border-base-300 px-1.5 py-1 text-center shadow-sm ${href ? "transition active:scale-[0.98]" : ""} ${tone}`}>
      {loading ? (
        <>
          <SkeletonLine className="mx-auto h-3.5 w-10" />
          <SkeletonLine className="mx-auto mt-1 h-2.5 w-12" />
        </>
      ) : (
        <>
          <p className="truncate text-sm font-semibold leading-none" title={value}>{value}</p>
          <p className="mt-0.5 truncate text-[10px] font-medium text-base-content/60">{label}</p>
        </>
      )}
    </div>
  );

  return href ? <Link href={href} className="min-w-0 rounded-box">{content}</Link> : content;
}

export function CompactMetricRail({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-2 grid grid-cols-[repeat(auto-fit,minmax(0,1fr))] gap-px px-2 pb-1 md:hidden">
      {children}
    </div>
  );
}

export function SectionCard({ title, description, action, children }: SectionCardProps) {
  return (
    <section className="card border border-base-300 bg-base-100 shadow-sm max-md:-mx-3 max-md:rounded-none max-md:border-x-0">
      <div className="card-body p-2 sm:p-6">
        <div className="flex flex-col gap-2 px-1 pb-2 md:flex-row md:items-center md:justify-between md:px-0 md:pb-0">
          <div className="min-w-0">
            <h2 className="card-title text-base sm:text-lg">{title}</h2>
            {description ? <p className="text-sm text-base-content/60">{description}</p> : null}
          </div>
          {action}
        </div>
        {children}
      </div>
    </section>
  );
}

export function MiniBarChart({ values }: { values: number[] }) {
  return (
    <div className="mt-6 flex h-72 items-end gap-3 rounded-box bg-base-200 p-4">
      {values.map((height, index) => (
        <div className="flex h-full flex-1 flex-col items-center gap-2" key={`${height}-${index}`}>
          <div className="flex min-h-0 w-full flex-1 items-end">
            <div className="w-full rounded-t-box bg-primary" style={{ height: `${height}%`, opacity: 0.42 + index * 0.04 }} />
          </div>
          <span className="text-xs text-base-content/50">{index + 1}</span>
        </div>
      ))}
    </div>
  );
}

export function PipelineTable() {
  const rows = [
    { name: "Edge Sync", owner: "Maya Chen", status: "Healthy", usage: 86 },
    { name: "Billing Mesh", owner: "Jon Bell", status: "Review", usage: 64 },
    { name: "Identity Graph", owner: "Ari Singh", status: "Healthy", usage: 92 },
    { name: "Partner API", owner: "Nora West", status: "Queued", usage: 41 },
  ];

  return (
    <div className="mt-4 overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <th>Pipeline</th>
            <th>Owner</th>
            <th>Status</th>
            <th>Capacity</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <td className="font-medium">{row.name}</td>
              <td>{row.owner}</td>
              <td>
                <span className={`badge ${row.status === "Healthy" ? "badge-success" : row.status === "Review" ? "badge-warning" : "badge-ghost"}`}>
                  {row.status}
                </span>
              </td>
              <td className="min-w-40">
                <progress className="progress progress-primary w-full" value={row.usage} max="100" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
