import type { Metadata } from "next";
import { AppShell } from "../components/app-shell";
import { SettingsTabs } from "./settings-tabs";

export const metadata: Metadata = {
  title: "Settings | SenangLead",
  description: "Workspace, CRM, integration, and appearance settings for SenangLead.",
};

export default function SettingsPage() {
  return (
    <AppShell title="Settings" description="Workspace defaults, CRM behavior, security, and appearance." eyebrow="Workspace Settings">
      <SettingsTabs />
    </AppShell>
  );
}
