"use client";

import { useEffect, useMemo, useState } from "react";
import { Bell, CheckCheck, Eye, Inbox, Search } from "lucide-react";
import Link from "next/link";
import { AppShell } from "../components/app-shell";
import { CardListSkeleton, CompactMetricPill, CompactMetricRail, MetricCard, SectionCard, TableRowsSkeleton } from "../components/crm-widgets";
import { FilterSelect, SearchControl, TableToolbar } from "../components/table-controls";
import { TablePagination } from "../components/table-pagination";
import { api, type Notification } from "../lib/api";
import { leadFocusHref } from "../lib/lead-links";
import { useToast } from "../lib/toast";
import { useDebouncedValue } from "../lib/use-debounced-value";
import { formatWorkspaceDateTime, useWorkspaceSettings } from "../lib/workspace-settings";

type NotificationFilter = "all" | "unread";

function leadHref(notification: Notification) {
  if (notification.lead) return leadFocusHref(notification.lead);
  const leadName = notification.metadata?.leadName;
  const leadId = notification.leadId;
  return leadFocusHref({ id: leadId, fullName: leadName ? String(leadName) : null });
}

function NotificationStatus({ notification }: { notification: Notification }) {
  return notification.readAt ? (
    <span className="badge badge-ghost">Read</span>
  ) : (
    <span className="badge badge-primary">New</span>
  );
}

export default function NotificationsPage() {
  const general = useWorkspaceSettings();
  const toast = useToast();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [summary, setSummary] = useState({ total: 0, unread: 0 });
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(general.recordsPerPage);
  const [totalRows, setTotalRows] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [rows, summaryRows] = await Promise.all([
        api.notifications({ page, limit, search: debouncedQuery, unread: filter === "unread" }),
        api.notificationSummary()
      ]);
      setNotifications(rows.items);
      setTotalRows(rows.total);
      setTotalPages(rows.totalPages);
      setSummary(summaryRows);
      window.dispatchEvent(new Event("notifications-updated"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load notifications");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [page, limit, debouncedQuery, filter]);

  useEffect(() => {
    setPage(1);
  }, [limit, debouncedQuery, filter]);

  const visibleNotifications = notifications;
  const readCount = useMemo(() => Math.max(summary.total - summary.unread, 0), [summary]);

  async function markRead(notification: Notification) {
    if (notification.readAt) return;
    setUpdatingId(notification.id);
    try {
      await api.markNotificationRead(notification.id);
      await load();
      toast.success("Notification marked as read");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update notification");
    } finally {
      setUpdatingId(null);
    }
  }

  async function markAllRead() {
    setUpdatingId("all");
    try {
      const nextSummary = await api.markAllNotificationsRead();
      setSummary(nextSummary);
      await load();
      toast.success("All notifications marked as read");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update notifications");
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <AppShell
      title="Notifications"
      description="Lead assignment alerts and important CRM updates for your workspace."
      actions={
        <button className="btn btn-primary" type="button" onClick={markAllRead} disabled={summary.unread === 0 || updatingId === "all"}>
          {updatingId === "all" ? <span className="loading loading-spinner loading-sm" /> : <CheckCheck size={18} />}
          Mark all read
        </button>
      }
    >
      <CompactMetricRail>
        <CompactMetricPill label="Unread" value={String(summary.unread)} tone="bg-primary/15" loading={loading} />
        <CompactMetricPill label="Read" value={String(readCount)} tone="bg-success/15" loading={loading} />
        <CompactMetricPill label="Total" value={String(summary.total)} tone="bg-base-100" loading={loading} />
      </CompactMetricRail>

      <div className="hidden gap-4 md:grid lg:grid-cols-3">
        <MetricCard label="Unread Notifications" value={String(summary.unread)} delta="New" icon={Bell} loading={loading} />
        <MetricCard label="Read Notifications" value={String(readCount)} delta="Handled" icon={CheckCheck} loading={loading} />
        <MetricCard label="Total Notifications" value={String(summary.total)} delta="All" icon={Inbox} loading={loading} />
      </div>

      <SectionCard title="Notification Inbox" description="Assignment notifications are removed automatically when a lead is unassigned.">
        <TableToolbar pagination={{ page, limit, total: totalRows, totalPages, onPageChange: setPage, onLimitChange: setLimit }}>
          <SearchControl value={query} placeholder="Search notifications..." onChange={setQuery} />
          <FilterSelect value={filter} onChange={setFilter} label="Status" icon={Search}>
            <option value="all">All notifications</option>
            <option value="unread">Unread only</option>
          </FilterSelect>
        </TableToolbar>

        <div className="hidden md:block">
          <TablePagination page={page} limit={limit} total={totalRows} totalPages={totalPages} onPageChange={setPage} onLimitChange={setLimit} position="top" />
        </div>

        <div className="mt-1 grid gap-px md:hidden">
          {loading ? <CardListSkeleton rows={4} /> : null}
          {!loading && visibleNotifications.map((notification) => (
            <div className={`rounded-box border border-base-300 bg-base-100 p-2 shadow-sm ${notification.readAt ? "opacity-75" : ""}`} key={notification.id}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{notification.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-base-content/65">{notification.body}</p>
                </div>
                <NotificationStatus notification={notification} />
              </div>
              <div className="mt-2 grid grid-cols-2 gap-px text-xs">
                <div className="rounded-box bg-base-200 p-1.5">
                  <p className="text-base-content/55">Lead</p>
                  <p className="truncate font-medium">{notification.lead?.fullName ?? String(notification.metadata?.leadName ?? "Lead")}</p>
                </div>
                <div className="rounded-box bg-base-200 p-1.5">
                  <p className="text-base-content/55">Assigned by</p>
                  <p className="truncate font-medium">{notification.actor?.name ?? "System"}</p>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-base-content/55">{formatWorkspaceDateTime(notification.createdAt, general)}</p>
              <div className="mt-2 grid grid-cols-2 gap-px">
                <Link className="btn btn-sm btn-ghost" href={leadHref(notification)} onClick={() => markRead(notification)}>
                  <Eye size={16} />
                  Open lead
                </Link>
                <button className="btn btn-sm btn-ghost" type="button" disabled={Boolean(notification.readAt) || updatingId === notification.id} onClick={() => markRead(notification)}>
                  {updatingId === notification.id ? <span className="loading loading-spinner loading-xs" /> : <CheckCheck size={16} />}
                  Read
                </button>
              </div>
            </div>
          ))}
          {!loading && visibleNotifications.length === 0 ? (
            <div className="rounded-box bg-base-200 p-4 text-center text-sm text-base-content/60">No notifications found.</div>
          ) : null}
        </div>

        <div className="mt-4 hidden overflow-x-auto rounded-box border border-base-300 md:block">
          <table className="table">
            <thead>
              <tr><th>Notification</th><th>Lead</th><th>Assigned By</th><th>Status</th><th>Time</th><th></th></tr>
            </thead>
            <tbody>
              {loading ? <TableRowsSkeleton rows={limit > 10 ? 6 : limit} columns={6} /> : null}
              {!loading && visibleNotifications.map((notification) => (
                <tr key={notification.id} className={notification.readAt ? "opacity-75" : ""}>
                  <td>
                    <p className="font-medium">{notification.title}</p>
                    <p className="max-w-md truncate text-sm text-base-content/60">{notification.body}</p>
                  </td>
                  <td>{notification.lead?.fullName ?? String(notification.metadata?.leadName ?? "Lead")}</td>
                  <td>{notification.actor?.name ?? "System"}</td>
                  <td><NotificationStatus notification={notification} /></td>
                  <td>{formatWorkspaceDateTime(notification.createdAt, general)}</td>
                  <td>
                    <div className="join">
                      <Link className="btn join-item btn-ghost btn-sm" href={leadHref(notification)} onClick={() => markRead(notification)}>
                        <Eye size={16} />
                        Open
                      </Link>
                      <button className="btn join-item btn-ghost btn-sm" type="button" disabled={Boolean(notification.readAt) || updatingId === notification.id} onClick={() => markRead(notification)}>
                        {updatingId === notification.id ? <span className="loading loading-spinner loading-xs" /> : <CheckCheck size={16} />}
                        Read
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && visibleNotifications.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-base-content/60">No notifications found.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="hidden md:block">
          <TablePagination page={page} limit={limit} total={totalRows} totalPages={totalPages} onPageChange={setPage} onLimitChange={setLimit} />
        </div>
      </SectionCard>
    </AppShell>
  );
}
