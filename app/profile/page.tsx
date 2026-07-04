"use client";

import { useEffect, useState } from "react";
import { Bell, KeyRound, UserCircle } from "lucide-react";
import { AppShell } from "../components/app-shell";
import { SectionCard } from "../components/crm-widgets";
import { api, getStoredUser, type User } from "../lib/api";
import { useToast } from "../lib/toast";

function initials(name: string) {
  return name.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

export default function ProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const toast = useToast();

  useEffect(() => {
    setUser(getStoredUser());
    api.me().then(setUser).catch((err) => toast.error(err.message));
  }, []);

  const displayName = user?.name ?? "Workspace User";
  const role = user?.role ?? "agent";

  return (
    <AppShell title="Profile" description="Your CRM identity, preferences, and access settings." eyebrow="Personal Workspace">
      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <section className="card border border-base-300 bg-base-100 shadow-sm">
          <div className="card-body items-center text-center">
            <div className="avatar">
              <div className="relative grid size-24 place-items-center overflow-hidden rounded-full bg-primary text-primary-content">
                <span className="absolute inset-0 grid place-items-center text-3xl/none font-medium">{initials(displayName)}</span>
              </div>
            </div>
            <h2 className="card-title mt-3">{displayName}</h2>
            <p className="text-sm text-base-content/60 capitalize">{role}</p>
            <span className="badge badge-primary badge-outline mt-2">{role === "admin" ? "All access" : role === "manager" ? "Team and lead routing" : "Assigned work only"}</span>
          </div>
        </section>
        <SectionCard title="Preferences" description="Profile-level CRM defaults.">
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="rounded-box border border-base-300 bg-base-200 p-4">
              <UserCircle className="text-primary" />
              <p className="mt-3 font-medium">Personal Details</p>
              <p className="text-sm text-base-content/60">{user?.email ?? "Sign in to load profile details."}</p>
            </div>
            <div className="rounded-box border border-base-300 bg-base-200 p-4">
              <Bell className="text-primary" />
              <p className="mt-3 font-medium">Notifications</p>
              <p className="text-sm text-base-content/60">Lead, project, and agent alerts are role aware.</p>
            </div>
            <div className="rounded-box border border-base-300 bg-base-200 p-4">
              <KeyRound className="text-primary" />
              <p className="mt-3 font-medium">Security</p>
              <p className="text-sm text-base-content/60">JWT session, RBAC guards, and audit logging enabled.</p>
            </div>
          </div>
        </SectionCard>
      </div>
    </AppShell>
  );
}
