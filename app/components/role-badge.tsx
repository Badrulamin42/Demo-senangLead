"use client";

import { useEffect, useState } from "react";
import { getStoredUser, type Role } from "../lib/api";

const roleText: Record<Role, string> = {
  admin: "Admin: all access",
  manager: "Manager: team and lead routing",
  agent: "Agent: assigned work only"
};

export function RoleBadge() {
  const [role, setRole] = useState<Role>("agent");

  useEffect(() => {
    setRole(getStoredUser()?.role ?? "agent");
  }, []);

  return <span className="badge badge-primary badge-outline capitalize">{roleText[role]}</span>;
}
