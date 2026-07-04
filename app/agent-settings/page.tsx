"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BellRing, Clock3, MessageCircle, Settings } from "lucide-react";
import { AppShell } from "../components/app-shell";
import { SectionCard } from "../components/crm-widgets";
import { api, getStoredUser, storeUser } from "../lib/api";
import { useToast } from "../lib/toast";

type AppointmentReminderPreference = {
  enabled: boolean;
  inAppEnabled: boolean;
  wasapbotEnabled: boolean;
  minutesBefore: number[];
};

const defaultReminder: AppointmentReminderPreference = {
  enabled: true,
  inAppEnabled: true,
  wasapbotEnabled: false,
  minutesBefore: [60]
};

const reminderOptions = [
  { value: 30, label: "30 minutes before" },
  { value: 60, label: "1 hour before" },
  { value: 120, label: "2 hours before" },
  { value: 480, label: "8 hours before" },
  { value: 1440, label: "1 day before" },
  { value: 4320, label: "3 days before" },
  { value: 10080, label: "1 week before" }
];

const allowedReminderMinutes = new Set(reminderOptions.map((option) => option.value));

function normalizeReminder(value: unknown): AppointmentReminderPreference {
  const reminder = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const rawMinutes = Array.isArray(reminder.minutesBefore) ? reminder.minutesBefore : [reminder.minutesBefore ?? defaultReminder.minutesBefore[0]];
  const minutesBefore = rawMinutes
    .map((item) => Number(item))
    .filter((item) => allowedReminderMinutes.has(item));

  return {
    ...defaultReminder,
    enabled: Boolean(reminder.enabled ?? defaultReminder.enabled),
    inAppEnabled: Boolean(reminder.inAppEnabled ?? defaultReminder.inAppEnabled),
    wasapbotEnabled: Boolean(reminder.wasapbotEnabled ?? defaultReminder.wasapbotEnabled),
    minutesBefore: minutesBefore.length ? Array.from(new Set(minutesBefore)).sort((a, b) => a - b) : defaultReminder.minutesBefore
  };
}

export default function AgentSettingsPage() {
  const router = useRouter();
  const toast = useToast();
  const [reminder, setReminder] = useState<AppointmentReminderPreference>(defaultReminder);
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const stored = getStoredUser();
    if (stored && stored.role !== "agent") {
      router.replace(stored.role === "admin" ? "/settings" : "/dashboard");
      return;
    }

    api.me()
      .then((user) => {
        storeUser(user);
        if (user.role !== "agent") {
          router.replace(user.role === "admin" ? "/settings" : "/dashboard");
          return;
        }
        setPhone(user.phone ?? "");
        setReminder(normalizeReminder(user.preferences?.appointmentReminder));
      })
      .catch((err) => toast.error(err.message));
  }, [router, toast]);

  function updateReminder<K extends keyof AppointmentReminderPreference>(key: K, value: AppointmentReminderPreference[K]) {
    setReminder((current) => ({ ...current, [key]: value }));
  }

  function toggleReminderTime(value: number) {
    setReminder((current) => {
      const selected = new Set(current.minutesBefore);
      if (selected.has(value)) {
        selected.delete(value);
      } else {
        selected.add(value);
      }
      return {
        ...current,
        minutesBefore: selected.size ? Array.from(selected).sort((a, b) => a - b) : current.minutesBefore
      };
    });
  }

  async function saveReminder() {
    setSaving(true);
    try {
      const user = await api.updateMyPreferences({ appointmentReminder: reminder });
      storeUser(user);
      toast.success("Appointment reminder settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save reminder settings");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell title="Agent Settings" description="Choose how you receive appointment reminders for your assigned leads.">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <SectionCard title="Appointment Reminder" description="Works like a calendar reminder before your appointment time.">
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label className="flex items-start justify-between gap-4 rounded-box border border-base-300 bg-base-200/60 p-4">
              <span className="min-w-0">
                <span className="block text-sm font-semibold">Appointment reminders</span>
                <span className="mt-1 block text-xs leading-5 text-base-content/60">Enable reminders for appointments assigned to you.</span>
              </span>
              <input type="checkbox" className="toggle toggle-primary mt-1" checked={reminder.enabled} onChange={(event) => updateReminder("enabled", event.target.checked)} />
            </label>
            <div className="grid gap-2 rounded-box border border-base-300 bg-base-200/60 p-4">
              <span className="inline-flex items-center gap-2 text-sm font-semibold"><Clock3 size={16} />Reminder time</span>
              <div className="grid gap-2">
                {reminderOptions.map((option) => (
                  <label key={option.value} className="flex items-center gap-2 rounded-box bg-base-100 px-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-primary checkbox-sm"
                      checked={reminder.minutesBefore.includes(option.value)}
                      onChange={() => toggleReminderTime(option.value)}
                      disabled={!reminder.enabled}
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
              <span className="text-xs leading-5 text-base-content/60">Select one or more reminder times. Each selected time sends a separate reminder.</span>
            </div>
            <label className="flex items-start justify-between gap-4 rounded-box border border-base-300 bg-base-200/60 p-4">
              <span className="min-w-0">
                <span className="block text-sm font-semibold">System notification</span>
                <span className="mt-1 block text-xs leading-5 text-base-content/60">Show the reminder inside SenangLead.</span>
              </span>
              <input type="checkbox" className="toggle toggle-primary mt-1" checked={reminder.inAppEnabled} onChange={(event) => updateReminder("inAppEnabled", event.target.checked)} disabled={!reminder.enabled} />
            </label>
            <label className="flex items-start justify-between gap-4 rounded-box border border-base-300 bg-base-200/60 p-4">
              <span className="min-w-0">
                <span className="block text-sm font-semibold">WasapBot message</span>
                <span className="mt-1 block text-xs leading-5 text-base-content/60">Send the reminder to your profile phone number using the admin-configured WasapBot account.</span>
              </span>
              <input type="checkbox" className="toggle toggle-primary mt-1" checked={reminder.wasapbotEnabled} onChange={(event) => updateReminder("wasapbotEnabled", event.target.checked)} disabled={!reminder.enabled || !phone} />
            </label>
          </div>

          {!phone ? (
            <div className="alert alert-warning mt-4">
              <MessageCircle size={18} />
              <span>Add a phone number to your profile before enabling WasapBot appointment reminders.</span>
            </div>
          ) : null}

          <div className="mt-4 flex justify-end">
            <button type="button" className="btn btn-primary" onClick={saveReminder} disabled={saving}>
              {saving ? <span className="loading loading-spinner loading-sm" /> : null}
              Save Agent Settings
            </button>
          </div>
        </SectionCard>

        <aside className="card border border-base-300 bg-base-100 shadow-sm">
          <div className="card-body">
            <BellRing className="text-primary" />
            <h2 className="card-title">How It Works</h2>
            <p className="text-sm leading-6 text-base-content/60">
              Admin controls the WasapBot account and appointment reminder message template. Your setting only controls whether you receive it and how early.
            </p>
            <div className="rounded-box bg-base-200 p-3 text-xs leading-5 text-base-content/60">
              Current reminder phone: {phone || "No phone number set"}
            </div>
            <div className="inline-flex items-center gap-2 rounded-box bg-base-200 p-3 text-xs text-base-content/60">
              <Settings size={15} />
              Applies only to your own assigned appointments.
            </div>
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
