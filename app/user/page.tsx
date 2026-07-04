"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Edit3, Eye, EyeOff, LayoutGrid, List, Mail, Plus, ShieldCheck, Trash2, UserCircle, UsersRound } from "lucide-react";
import { AppShell, TeamAvatar } from "../components/app-shell";
import { CompactMetricPill, CompactMetricRail, MetricCard, SectionCard } from "../components/crm-widgets";
import { FilterSelect, SearchControl, TableToolbar } from "../components/table-controls";
import { TablePagination } from "../components/table-pagination";
import { api, getStoredUser, type Role, type User } from "../lib/api";
import { useToast } from "../lib/toast";
import { useDebouncedValue } from "../lib/use-debounced-value";
import { useWorkspaceSettings } from "../lib/workspace-settings";

type UserFormMode = "create" | "edit";
type UserFormPayload = {
  name: string;
  email: string;
  phone?: string | null;
  password?: string;
  role: Role;
  leadCapacity: number;
  active?: boolean;
};

const SYSTEM_DEFAULT_TEMP_PASSWORD = "ChangeMe123!";

function FormField({
  label,
  helper,
  children
}: {
  label: string;
  helper?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-sm font-semibold text-base-content/80">{label}</span>
      {children}
      {helper ? <span className="text-xs leading-5 text-base-content/55">{helper}</span> : null}
    </label>
  );
}

function UserForm({
  mode,
  user,
  saving,
  onSubmit,
  onCancel
}: {
  mode: UserFormMode;
  user?: User;
  saving: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel?: () => void;
}) {
  const [passwordVisible, setPasswordVisible] = useState(false);

  return (
    <form className="mt-4 grid gap-3" onSubmit={onSubmit}>
      <FormField label="Full Name" helper="Shown in assignment, audit logs, and team directory.">
        <input name="name" className="input input-bordered w-full" placeholder="Nexus Admin" defaultValue={user?.name ?? ""} required />
      </FormField>
      <FormField label="Email Address" helper="Used for login and account recovery.">
        <input name="email" className="input input-bordered w-full" placeholder="user@company.com" type="email" defaultValue={user?.email ?? ""} required />
      </FormField>
      <FormField label="WhatsApp Number" helper="Use Malaysia format when possible, for example 60123456789.">
        <input name="phone" className="input input-bordered w-full" placeholder="60123456789" defaultValue={user?.phone ?? ""} required={mode === "create"} />
      </FormField>
      <FormField label={mode === "edit" ? "New Password" : "Temporary Password"} helper={mode === "edit" ? "Leave blank to keep the current password." : `Minimum 8 characters. System default is ${SYSTEM_DEFAULT_TEMP_PASSWORD}. User can reset it later.`}>
        <div className="join w-full">
          <input
            name="password"
            className="input join-item input-bordered w-full"
            placeholder={mode === "edit" ? "Optional" : "Temporary password"}
            type={passwordVisible ? "text" : "password"}
            minLength={8}
            required={mode === "create"}
          />
          <button
            type="button"
            className="btn join-item border-base-300 bg-base-100 px-3"
            onClick={() => setPasswordVisible((current) => !current)}
            aria-label={passwordVisible ? "Hide password" : "Show password"}
            title={passwordVisible ? "Hide password" : "Show password"}
          >
            {passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
          {mode === "create" ? (
            <button
              type="button"
              className="btn join-item border-base-300 bg-base-100"
              onClick={(event) => {
                const input = event.currentTarget.form?.elements.namedItem("password");
                if (input instanceof HTMLInputElement) {
                  input.value = SYSTEM_DEFAULT_TEMP_PASSWORD;
                  input.focus();
                }
              }}
            >
              Use system default
            </button>
          ) : null}
        </div>
      </FormField>
      <FormField label="System Role" helper="Admin has full access, manager routes leads, agent works assigned leads.">
        <select name="role" className="select select-bordered w-full" defaultValue={user?.role ?? "agent"}>
          <option value="agent">Agent</option>
          <option value="manager">Manager</option>
          <option value="admin">Admin</option>
        </select>
      </FormField>
      <FormField label="Lead Capacity" helper="Recommended maximum active leads for assignment balancing.">
        <input name="leadCapacity" className="input input-bordered w-full" placeholder="50" type="number" min="1" defaultValue={user?.leadCapacity ?? 50} />
      </FormField>
      {mode === "edit" ? (
        <label className="flex items-center justify-between gap-3 rounded-box border border-base-300 px-3 py-2">
          <span>
            <span className="block text-sm font-semibold">Account Status</span>
            <span className="block text-xs text-base-content/55">Inactive users cannot receive new work.</span>
          </span>
          <input name="active" type="checkbox" className="toggle toggle-primary" defaultChecked={user?.active ?? true} />
        </label>
      ) : null}
      <div className="flex gap-2">
        <button className="btn btn-primary flex-1" disabled={saving}>{mode === "edit" ? "Save Changes" : "Create"}</button>
        {onCancel ? <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button> : null}
      </div>
    </form>
  );
}

export default function UserPage() {
  const general = useWorkspaceSettings();
  const [users, setUsers] = useState<User[]>([]);
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userQuery, setUserQuery] = useState("");
  const debouncedUserQuery = useDebouncedValue(userQuery);
  const [roleFilter, setRoleFilter] = useState<"all" | Role>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive" | "verified" | "unverified">("all");
  const [viewMode, setViewMode] = useState<"auto" | "table" | "cards">("auto");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(general.recordsPerPage);
  const [totalRows, setTotalRows] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  async function load() {
    try {
      const rows = await api.users({ page, limit, search: debouncedUserQuery, role: roleFilter, status: statusFilter });
      setUsers(rows.items);
      setTotalRows(rows.total);
      setTotalPages(rows.totalPages);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load users");
    }
  }

  useEffect(() => {
    setCurrentUser(getStoredUser());
    load();
  }, [page, limit, debouncedUserQuery, roleFilter, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [limit, debouncedUserQuery, roleFilter, statusFilter]);

  function readUserForm(formElement: HTMLFormElement, mode: UserFormMode): UserFormPayload {
    const form = new FormData(formElement);
    const password = String(form.get("password") || "");
    return {
      name: String(form.get("name")),
      email: String(form.get("email")),
      phone: String(form.get("phone") || "") || null,
      ...(password ? { password } : {}),
      role: String(form.get("role")) as Role,
      leadCapacity: Number(form.get("leadCapacity") || 50),
      ...(mode === "edit" ? { active: form.get("active") === "on" } : {})
    };
  }

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setSaving(true);
    try {
      const payload = readUserForm(formElement, "create");
      if (!payload.password) {
        throw new Error("Temporary password is required");
      }
      await api.createUser({ ...payload, password: payload.password });
      formElement.reset();
      setCreatingUser(false);
      toast.success("User created");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create user");
    } finally {
      setSaving(false);
    }
  }

  async function updateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingUser) return;

    setSaving(true);
    try {
      await api.updateUser(editingUser.id, readUserForm(event.currentTarget, "edit"));
      setEditingUser(null);
      toast.success("User updated");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update user");
    } finally {
      setSaving(false);
    }
  }

  async function deleteUser() {
    if (!deletingUser) return;

    setSaving(true);
    try {
      await api.deleteUser(deletingUser.id);
      setDeletingUser(null);
      toast.success("User deactivated");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to deactivate user");
    } finally {
      setSaving(false);
    }
  }

  const admins = useMemo(() => users.filter((user) => user.role === "admin").length, [users]);
  const agents = useMemo(() => users.filter((user) => user.role === "agent").length, [users]);
  const visibleUsers = users;
  const canDeleteUsers = currentUser?.role === "admin";

  return (
    <AppShell
      title="User"
      description="Manage CRM users, roles, and assignment coverage."
      eyebrow="Workspace Admin"
      actions={
        <button type="button" className="btn btn-primary" onClick={() => setCreatingUser(true)}>
          <Plus size={18} />
          New User
        </button>
      }
    >
      <CompactMetricRail>
        <CompactMetricPill label="Users" value={String(users.length)} tone="bg-info/15" />
        <CompactMetricPill label="Admins" value={String(admins)} tone="bg-warning/15" />
        <CompactMetricPill label="Agents" value={String(agents)} tone="bg-success/15" />
      </CompactMetricRail>
      <div className="hidden gap-4 md:grid lg:grid-cols-3">
        <MetricCard label="Users" value={String(users.length)} delta="Live" icon={UsersRound} />
        <MetricCard label="Admins" value={String(admins)} delta="Access" icon={ShieldCheck} />
        <MetricCard label="Agents" value={String(agents)} delta="Team" icon={Mail} />
      </div>

      <div className="mt-4">
        <SectionCard title="Team Directory" description="CRM workspace access and lead ownership roles.">
          <TableToolbar pagination={{ page, limit, total: totalRows, totalPages, onPageChange: setPage, onLimitChange: setLimit }}>
            <SearchControl value={userQuery} placeholder="Search users..." onChange={setUserQuery} />
            <FilterSelect value={roleFilter} onChange={setRoleFilter} label="Role" icon={UserCircle}>
              <option value="all">All roles</option>
              <option value="admin">Admin</option>
              <option value="manager">Manager</option>
              <option value="agent">Agent</option>
            </FilterSelect>
            <FilterSelect value={statusFilter} onChange={setStatusFilter} label="Status">
              <option value="all">All status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="verified">Verified phone</option>
              <option value="unverified">Unverified phone</option>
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
              <thead><tr><th>User</th><th>Phone</th><th>Role</th><th>Status</th><th>Phone</th><th>Capacity</th><th>Actions</th></tr></thead>
              <tbody>
                {visibleUsers.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <TeamAvatar name={user.name} sizeClass="size-9" />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{user.name}</p>
                          <p className="truncate text-sm text-base-content/60">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td>{user.phone || "-"}</td>
                    <td><span className="badge badge-outline capitalize">{user.role}</span></td>
                    <td><span className={`badge ${user.active ? "badge-success" : "badge-ghost"}`}>{user.active ? "active" : "inactive"}</span></td>
                    <td><span className={`badge ${user.phoneVerifiedAt ? "badge-info" : "badge-outline"}`}>{user.phoneVerifiedAt ? "verified" : "unverified"}</span></td>
                    <td>{user.leadCapacity}</td>
                    <td>
                      <div className="flex gap-1">
                        <button type="button" className="btn btn-sm btn-ghost btn-square" onClick={() => setEditingUser(user)} aria-label={`Edit ${user.name}`}>
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost btn-square text-error"
                          disabled={!canDeleteUsers || currentUser?.id === user.id || !user.active}
                          onClick={() => setDeletingUser(user)}
                          aria-label={`Deactivate ${user.name}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {visibleUsers.length === 0 ? <tr><td colSpan={7} className="py-8 text-center text-base-content/60">No users found.</td></tr> : null}
              </tbody>
            </table>
          </div>
          <div className={`mt-1 grid gap-px md:mt-4 md:gap-2 ${viewMode === "table" ? "hidden" : viewMode === "auto" ? "md:hidden" : "md:grid-cols-2 xl:grid-cols-3"}`}>
            {visibleUsers.map((user) => (
              <div className="rounded-box border border-base-300 bg-base-100 p-2 shadow-sm md:bg-base-200 md:p-3" key={user.id}>
                <div className="flex items-center gap-3">
                  <TeamAvatar name={user.name} sizeClass="size-10" />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{user.name}</p>
                    <p className="truncate text-sm text-base-content/60">{user.email}</p>
                    <p className="truncate text-xs text-base-content/50">{user.phone || "No WhatsApp number"}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <span className="badge badge-sm capitalize">{user.role}</span>
                      <span className={`badge badge-sm ${user.active ? "badge-success" : "badge-ghost"}`}>{user.active ? "active" : "inactive"}</span>
                      <span className={`badge badge-sm ${user.phoneVerifiedAt ? "badge-info" : "badge-outline"}`}>{user.phoneVerifiedAt ? "verified" : "unverified"}</span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => setEditingUser(user)}>
                    <Edit3 size={15} />Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost text-error"
                    disabled={!canDeleteUsers || currentUser?.id === user.id || !user.active}
                    onClick={() => setDeletingUser(user)}
                  >
                    <Trash2 size={15} />Delete
                  </button>
                </div>
              </div>
            ))}
            {visibleUsers.length === 0 ? <div className="rounded-box bg-base-200 p-4 text-sm text-base-content/60">No users found.</div> : null}
          </div>
          <div className="hidden md:block">
            <TablePagination page={page} limit={limit} total={totalRows} totalPages={totalPages} onPageChange={setPage} onLimitChange={setLimit} />
          </div>
        </SectionCard>
      </div>

      <button
        type="button"
        className="btn btn-primary btn-circle fixed bottom-24 right-4 z-[90] shadow-xl lg:hidden"
        aria-label="Create user"
        onClick={() => setCreatingUser(true)}
      >
        <Plus size={22} />
      </button>

      {creatingUser ? (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-lg">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold">Create User</h3>
                <p className="text-sm text-base-content/60">Add a team member and assign their system role.</p>
              </div>
              <button type="button" className="btn btn-circle btn-ghost btn-sm" onClick={() => setCreatingUser(false)}>x</button>
            </div>
            <UserForm mode="create" saving={saving} onSubmit={createUser} onCancel={() => setCreatingUser(false)} />
          </div>
          <form method="dialog" className="modal-backdrop">
            <button type="button" onClick={() => setCreatingUser(false)}>close</button>
          </form>
        </dialog>
      ) : null}

      {editingUser ? (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-lg">
            <h3 className="text-lg font-semibold">Edit User</h3>
            <p className="text-sm text-base-content/60">Update role, access status, capacity, or reset the password.</p>
            <UserForm mode="edit" user={editingUser} saving={saving} onSubmit={updateUser} onCancel={() => setEditingUser(null)} />
          </div>
          <form method="dialog" className="modal-backdrop">
            <button type="button" onClick={() => setEditingUser(null)}>close</button>
          </form>
        </dialog>
      ) : null}

      {deletingUser ? (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-md">
            <h3 className="text-lg font-semibold">Deactivate User</h3>
            <p className="mt-2 text-sm text-base-content/70">
              Deactivate {deletingUser.name}? They will no longer be active in the workspace, but their audit history remains intact.
            </p>
            <div className="modal-action">
              <button type="button" className="btn btn-ghost" onClick={() => setDeletingUser(null)}>Cancel</button>
              <button type="button" className="btn btn-error" disabled={saving} onClick={deleteUser}>Deactivate</button>
            </div>
          </div>
          <form method="dialog" className="modal-backdrop">
            <button type="button" onClick={() => setDeletingUser(null)}>close</button>
          </form>
        </dialog>
      ) : null}
    </AppShell>
  );
}
