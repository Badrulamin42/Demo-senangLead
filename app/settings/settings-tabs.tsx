"use client";

import {
  ArrowLeft,
  Bell,
  Bot,
  Building2,
  Check,
  ChevronRight,
  Clock3,
  Database,
  Eye,
  Languages,
  MessageCircle,
  Palette,
  PlugZap,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Type,
  UsersRound,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, getStoredUser, storeUser, type NotificationReminderRun, type Role, type WasapbotInstance, type WebhookPreview, type WorkspaceSettings } from "../lib/api";
import { useToast } from "../lib/toast";
import { useDebouncedValue } from "../lib/use-debounced-value";
import { leadWhatsappPlaceholders } from "../lib/whatsapp";
import { defaultGeneralSettings, mergeGeneralSettings, persistGeneralSettings, persistUserThemePreference, readStoredGeneralSettings, type GeneralSettings } from "../lib/workspace-settings";

const officialThemes = [
  "arsenal",
  "light",
  "dark",
  "cupcake",
  "bumblebee",
  "emerald",
  "corporate",
  "synthwave",
  "retro",
  "cyberpunk",
  "valentine",
  "halloween",
  "garden",
  "forest",
  "aqua",
  "lofi",
  "pastel",
  "fantasy",
  "wireframe",
  "black",
  "luxury",
  "dracula",
  "cmyk",
  "autumn",
  "business",
  "acid",
  "lemonade",
  "night",
  "coffee",
  "winter",
  "dim",
  "nord",
  "sunset",
  "caramellatte",
  "abyss",
  "silk",
];

const tabs = [
  { id: "general", label: "General", icon: SlidersHorizontal },
  { id: "crm", label: "CRM", icon: Building2 },
  { id: "integrations", label: "Integrations", icon: PlugZap },
  { id: "automation", label: "Automation", icon: Bot },
  { id: "team", label: "Team", icon: UsersRound },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "security", label: "Security", icon: ShieldCheck },
] as const;

const tabDescriptions: Record<TabId, string> = {
  general: "Theme, identity, localization, and interface defaults.",
  crm: "Pipeline, routing, currency, and workspace CRM defaults.",
  integrations: "WasapBot, webhook intake, and message templates.",
  automation: "Rules and background workspace automation status.",
  team: "Team-level controls prepared for future CRM settings.",
  notifications: "Unassigned lead reminders and notification logs.",
  security: "Access and security controls prepared for admin use."
};

type TabId = (typeof tabs)[number]["id"];
type GeneralSectionId = "theme" | "identity" | "localization" | "appearance";

const generalSections: Array<{ id: GeneralSectionId; label: string; description: string; icon: typeof Palette }> = [
  { id: "theme", label: "Theme", description: "Personal theme and visual preview.", icon: Palette },
  { id: "identity", label: "Workspace Identity", description: "Name, region, and default language.", icon: SlidersHorizontal },
  { id: "localization", label: "Localization", description: "Timezone, currency, and calendars.", icon: Clock3 },
  { id: "appearance", label: "Appearance", description: "Font, density, landing, and table size.", icon: Type },
];

const currencies = ["MYR", "USD", "SGD", "IDR", "THB", "PHP", "EUR", "GBP", "AUD"];
const timezones = ["Asia/Kuala_Lumpur", "Asia/Singapore", "Asia/Jakarta", "Asia/Bangkok", "Asia/Manila", "UTC"];
const languages = ["en-MY", "ms-MY", "zh-CN", "ta-IN", "id-ID", "th-TH"];
const dateFormats = ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD", "DD MMM YYYY"];
const months = ["January", "April", "July", "October"];
const landingPages = ["/dashboard", "/leads", "/projects", "/analytics", "/audit-log"];
const weekdayOptions = [
  { id: "monday", label: "Mon" },
  { id: "tuesday", label: "Tue" },
  { id: "wednesday", label: "Wed" },
  { id: "thursday", label: "Thu" },
  { id: "friday", label: "Fri" },
  { id: "saturday", label: "Sat" },
  { id: "sunday", label: "Sun" }
];
const reminderPlaceholders = [
  { token: "{unassigned}", label: "Unassigned" },
  { token: "{time}", label: "Time" },
  { token: "{date}", label: "Date" }
];
const appointmentReminderPlaceholders = [
  { token: "{agent}", label: "Agent" },
  { token: "{lead}", label: "Lead" },
  { token: "{phone}", label: "Phone" },
  { token: "{project}", label: "Project" },
  { token: "{appointment_time}", label: "Time" },
  { token: "{note}", label: "Note" }
];

const defaultWebhookPreviewPayload = JSON.stringify({
  "Nama Penuh": "Test Customer",
  "No Telefon": "60123456789",
  "Emel": "customer@example.com",
  "Pilih Rumah Idaman Anda": "Residensi Aman",
  "Gaji Bersih": "6500",
  "Gaji Bersih Pasangan": "2500",
  "Jumlah Komitment": "1200",
  "Sektor": "Private",
  "Harga Rumah": "450000"
}, null, 2);

type IntegrationSettings = {
  wasapbotEnabled: boolean;
  whatsappNumber: string;
  whatsappPreMessageTemplate: string;
  wasapbotInstanceId: string;
  wasapbotAccessToken: string;
  wasapbotLeadAutoReplyEnabled: boolean;
  wasapbotLeadTemplate: string;
  wasapbotAssignmentTemplate: string;
  wasapbotDailyLimit: number;
};

type WebhookSettings = {
  externalIncomingEnabled: boolean;
  allowLocalTesting: boolean;
  leadTemperature: {
    enabled: boolean;
    defaultTemperature: "hot" | "warm" | "cold";
    unknownTemperature: "hot" | "warm" | "cold";
    hot: {
      minProjectValue: number;
      minNetIncome: number;
      minHouseholdIncome: number;
    };
    warm: {
      minProjectValue: number;
      minNetIncome: number;
      minHouseholdIncome: number;
    };
  };
};

type NotificationSettings = {
  unassignedReminder: {
    enabled: boolean;
    inAppEnabled: boolean;
    wasapbotEnabled: boolean;
    recipientNumber: string;
    intervalHours: number;
    startTime: string;
    endTime: string;
    days: string[];
    template: string;
  };
  appointmentReminder: {
    template: string;
  };
};

type MessagePreview = {
  title: string;
  message: string;
  recipient: string;
};

const defaultIntegrationSettings: IntegrationSettings = {
  wasapbotEnabled: false,
  whatsappNumber: "",
  whatsappPreMessageTemplate: "Hi {name}, thanks for your interest in {project}. Our team will contact you soon.",
  wasapbotInstanceId: "",
  wasapbotAccessToken: "",
  wasapbotLeadAutoReplyEnabled: true,
  wasapbotLeadTemplate: "Hi {name}, your enquiry for {project} has been received. Lead owner: {agent}.",
  wasapbotAssignmentTemplate: "New lead assigned: {name} ({phone}) for {project}. Email: {email}. Sector: {sector}. Net income: {net_income}. Spouse income: {spouse_income}. Commitments: {commitments}. Project value: {value}.",
  wasapbotDailyLimit: 100
};

const defaultWebhookSettings: WebhookSettings = {
  externalIncomingEnabled: true,
  allowLocalTesting: true,
  leadTemperature: {
    enabled: true,
    defaultTemperature: "warm",
    unknownTemperature: "warm",
    hot: {
      minProjectValue: 500000,
      minNetIncome: 6000,
      minHouseholdIncome: 9000
    },
    warm: {
      minProjectValue: 250000,
      minNetIncome: 3000,
      minHouseholdIncome: 5000
    }
  }
};

const defaultNotificationSettings: NotificationSettings = {
  unassignedReminder: {
    enabled: false,
    inAppEnabled: true,
    wasapbotEnabled: false,
    recipientNumber: "",
    intervalHours: 1,
    startTime: "08:00",
    endTime: "17:00",
    days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
    template: "Reminder: {unassigned} leads are currently unassigned in SenangLead as of {time}."
  },
  appointmentReminder: {
    template: "Appointment reminder: {lead} is scheduled at {appointment_time}. Project: {project}. Note: {note}"
  }
};

const messagePreviewValues: Record<string, string> = {
  "{name}": "Muhammad Qhoidhor Hanis Bin Rosli",
  "{phone}": "60189440993",
  "{email}": "qhanis944@gmail.com",
  "{project}": "Residensi Aman",
  "{agent}": "Aina Sales",
  "{sector}": "Swasta",
  "{net_income}": "RM 2,700",
  "{spouse_income}": "RM 0",
  "{commitments}": "RM 285",
  "{value}": "RM 450,000",
  "{unassigned}": "7",
  "{time}": "10:30 AM",
  "{date}": "20 Jun 2026",
  "{lead}": "Muhammad Qhoidhor Hanis Bin Rosli",
  "{appointment_time}": "20 Jun 2026, 3:00 PM",
  "{note}": "Bring payslip and IC copy."
};

function renderMessagePreview(template: string) {
  return Object.entries(messagePreviewValues).reduce((message, [token, value]) => message.replaceAll(token, value), template || "No message template configured.");
}

function mergeIntegrationSettings(value: Record<string, unknown> | undefined | null): IntegrationSettings {
  return {
    ...defaultIntegrationSettings,
    ...(value ?? {}),
    wasapbotEnabled: Boolean(value?.wasapbotEnabled ?? defaultIntegrationSettings.wasapbotEnabled),
    wasapbotLeadAutoReplyEnabled: Boolean(value?.wasapbotLeadAutoReplyEnabled ?? defaultIntegrationSettings.wasapbotLeadAutoReplyEnabled),
    wasapbotDailyLimit: Number(value?.wasapbotDailyLimit ?? defaultIntegrationSettings.wasapbotDailyLimit)
  };
}

function mergeWebhookSettings(value: Record<string, unknown> | undefined | null): WebhookSettings {
  const leadTemperature = value?.leadTemperature && typeof value.leadTemperature === "object"
    ? value.leadTemperature as Record<string, unknown>
    : {};
  const hot = leadTemperature.hot && typeof leadTemperature.hot === "object"
    ? leadTemperature.hot as Record<string, unknown>
    : {};
  const warm = leadTemperature.warm && typeof leadTemperature.warm === "object"
    ? leadTemperature.warm as Record<string, unknown>
    : {};
  const normalizeTemperature = (candidate: unknown, fallback: "hot" | "warm" | "cold") =>
    candidate === "hot" || candidate === "warm" || candidate === "cold" ? candidate : fallback;

  return {
    ...defaultWebhookSettings,
    externalIncomingEnabled: Boolean(value?.externalIncomingEnabled ?? defaultWebhookSettings.externalIncomingEnabled),
    allowLocalTesting: Boolean(value?.allowLocalTesting ?? defaultWebhookSettings.allowLocalTesting),
    leadTemperature: {
      ...defaultWebhookSettings.leadTemperature,
      enabled: Boolean(leadTemperature.enabled ?? defaultWebhookSettings.leadTemperature.enabled),
      defaultTemperature: normalizeTemperature(leadTemperature.defaultTemperature, defaultWebhookSettings.leadTemperature.defaultTemperature),
      unknownTemperature: normalizeTemperature(leadTemperature.unknownTemperature, defaultWebhookSettings.leadTemperature.unknownTemperature),
      hot: {
        minProjectValue: Math.max(0, Number(hot.minProjectValue ?? defaultWebhookSettings.leadTemperature.hot.minProjectValue) || 0),
        minNetIncome: Math.max(0, Number(hot.minNetIncome ?? defaultWebhookSettings.leadTemperature.hot.minNetIncome) || 0),
        minHouseholdIncome: Math.max(0, Number(hot.minHouseholdIncome ?? defaultWebhookSettings.leadTemperature.hot.minHouseholdIncome) || 0)
      },
      warm: {
        minProjectValue: Math.max(0, Number(warm.minProjectValue ?? defaultWebhookSettings.leadTemperature.warm.minProjectValue) || 0),
        minNetIncome: Math.max(0, Number(warm.minNetIncome ?? defaultWebhookSettings.leadTemperature.warm.minNetIncome) || 0),
        minHouseholdIncome: Math.max(0, Number(warm.minHouseholdIncome ?? defaultWebhookSettings.leadTemperature.warm.minHouseholdIncome) || 0)
      }
    }
  };
}

function mergeNotificationSettings(value: Record<string, unknown> | undefined | null): NotificationSettings {
  const reminder = value?.unassignedReminder && typeof value.unassignedReminder === "object"
    ? value.unassignedReminder as Record<string, unknown>
    : {};
  const appointmentReminder = value?.appointmentReminder && typeof value.appointmentReminder === "object"
    ? value.appointmentReminder as Record<string, unknown>
    : {};
  return {
    ...defaultNotificationSettings,
    ...(value ?? {}),
    unassignedReminder: {
      ...defaultNotificationSettings.unassignedReminder,
      ...reminder,
      enabled: Boolean(reminder.enabled ?? defaultNotificationSettings.unassignedReminder.enabled),
      inAppEnabled: Boolean(reminder.inAppEnabled ?? defaultNotificationSettings.unassignedReminder.inAppEnabled),
      wasapbotEnabled: Boolean(reminder.wasapbotEnabled ?? defaultNotificationSettings.unassignedReminder.wasapbotEnabled),
      recipientNumber: String(reminder.recipientNumber ?? defaultNotificationSettings.unassignedReminder.recipientNumber),
      intervalHours: Math.max(1, Number(reminder.intervalHours ?? defaultNotificationSettings.unassignedReminder.intervalHours) || 1),
      startTime: String(reminder.startTime ?? defaultNotificationSettings.unassignedReminder.startTime),
      endTime: String(reminder.endTime ?? defaultNotificationSettings.unassignedReminder.endTime),
      days: Array.isArray(reminder.days) ? reminder.days.map(String) : defaultNotificationSettings.unassignedReminder.days,
      template: String(reminder.template ?? defaultNotificationSettings.unassignedReminder.template)
    },
    appointmentReminder: {
      ...defaultNotificationSettings.appointmentReminder,
      ...appointmentReminder,
      template: String(appointmentReminder.template ?? defaultNotificationSettings.appointmentReminder.template)
    }
  };
}

function reminderRunChannelLabel(run: NotificationReminderRun) {
  const channels = run.metadata?.channels && typeof run.metadata.channels === "object"
    ? run.metadata.channels as Record<string, unknown>
    : null;
  const inApp = Boolean(channels?.inApp);
  const wasapbot = Boolean(channels?.wasapbot);
  if (inApp && wasapbot) return "System + WhatsApp";
  if (inApp) return "System";
  if (wasapbot) return "WhatsApp";
  if (run.recipientNumber || run.normalizedNumber) return "WhatsApp";
  return "-";
}

function reminderRunSentUsingLabel(run: NotificationReminderRun) {
  const sentUsing = Array.isArray(run.metadata?.sentUsing)
    ? run.metadata.sentUsing.map(String)
    : [];
  const system = sentUsing.includes("system");
  const whatsapp = sentUsing.includes("whatsapp");
  if (system && whatsapp) return "System + WhatsApp";
  if (system) return "System";
  if (whatsapp) return "WhatsApp";
  if (run.status === "sent") return reminderRunChannelLabel(run);
  return "-";
}

function SettingField({
  label,
  description,
  children
}: {
  label: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid min-w-0 gap-2 rounded-box border border-base-300 bg-base-200/60 p-3">
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block text-xs leading-5 text-base-content/60">{description}</span>
      </span>
      {children}
    </label>
  );
}

function TemplateBuilderField({
  label,
  description,
  value,
  onChange,
  disabled,
  minHeight = "min-h-28",
  onPreview
}: {
  label: string;
  description: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  minHeight?: string;
  onPreview?: () => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  function insertPlaceholder(token: string) {
    if (disabled) return;
    const textarea = textareaRef.current;
    if (!textarea) {
      onChange(`${value}${value.endsWith(" ") || !value ? "" : " "}${token}`);
      return;
    }

    const start = textarea.selectionStart ?? value.length;
    const end = textarea.selectionEnd ?? value.length;
    const prefix = value.slice(0, start);
    const suffix = value.slice(end);
    const next = `${prefix}${token}${suffix}`;
    onChange(next);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(start + token.length, start + token.length);
    });
  }

  return (
    <div className="grid min-w-0 gap-2 rounded-box border border-base-300 bg-base-200/60 p-3">
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{label}</span>
          <span className="block text-xs leading-5 text-base-content/60">{description}</span>
        </span>
        {onPreview ? (
          <button type="button" className="btn btn-xs btn-outline shrink-0" onClick={onPreview}>
            <Eye size={13} />
            Preview
          </button>
        ) : null}
      </div>
      <textarea
        ref={textareaRef}
        className={`textarea textarea-bordered min-w-0 ${minHeight}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      />
      <div className="flex min-w-0 flex-wrap gap-1.5">
        {leadWhatsappPlaceholders.map((placeholder) => (
          <button
            key={placeholder.token}
            type="button"
            className="btn btn-xs border-base-300 bg-base-100"
            onClick={() => insertPlaceholder(placeholder.token)}
            disabled={disabled}
            title={placeholder.token}
          >
            {placeholder.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ReminderTemplateField({
  value,
  onChange,
  disabled,
  title = "Reminder Message",
  description = "Click a field below to insert live reminder data.",
  placeholders = reminderPlaceholders,
  onPreview
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  title?: string;
  description?: string;
  placeholders?: Array<{ token: string; label: string }>;
  onPreview?: () => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  function insertPlaceholder(token: string) {
    if (disabled) return;
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? value.length;
    const next = `${value.slice(0, start)}${token}${value.slice(end)}`;
    onChange(next);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  return (
    <div className="grid min-w-0 gap-2 rounded-box border border-base-300 bg-base-200/60 p-3">
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{title}</span>
          <span className="block text-xs leading-5 text-base-content/60">{description}</span>
        </span>
        {onPreview ? (
          <button type="button" className="btn btn-xs btn-outline shrink-0" onClick={onPreview}>
            <Eye size={13} />
            Preview
          </button>
        ) : null}
      </div>
      <textarea
        ref={textareaRef}
        className="textarea textarea-bordered min-h-28 min-w-0"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      />
      <div className="flex min-w-0 flex-wrap gap-1.5">
        {placeholders.map((placeholder) => (
          <button
            key={placeholder.token}
            type="button"
            className="btn btn-xs border-base-300 bg-base-100"
            onClick={() => insertPlaceholder(placeholder.token)}
            disabled={disabled}
            title={placeholder.token}
          >
            {placeholder.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function MessagePreviewDialog({ preview, onClose }: { preview: MessagePreview | null; onClose: () => void }) {
  if (!preview) return null;

  return (
    <dialog className="modal modal-open">
      <div className="modal-box max-w-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold">{preview.title}</h3>
            <p className="mt-1 text-sm text-base-content/60">WhatsApp message preview in phone mockup.</p>
          </div>
          <button type="button" className="btn btn-circle btn-ghost btn-sm" onClick={onClose} aria-label="Close preview">
            <X size={18} />
          </button>
        </div>

        <div className="mt-3 flex justify-center overflow-hidden rounded-box bg-base-200 px-3 py-4 sm:px-4">
          <div className="relative aspect-[9/19.5] w-[min(15rem,72vw)] rounded-[2.35rem] border-[0.45rem] border-neutral bg-neutral shadow-xl ring-2 ring-base-content/25">
            <div className="absolute left-1/2 top-1.5 z-10 h-4 w-14 -translate-x-1/2 rounded-b-2xl rounded-t-lg bg-black" />
            <div className="absolute inset-[0.32rem] overflow-hidden rounded-[1.75rem] bg-[#efeae2] text-slate-900">
              <div className="flex size-full flex-col overflow-hidden">
                <div className="flex items-center gap-2 bg-[#075e54] px-3 pb-2 pt-8 text-white">
                  <div className="grid size-8 shrink-0 place-items-center rounded-full bg-white/20 text-xs font-bold">SL</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold">SenangLead</p>
                    <p className="truncate text-[11px] text-white/75">{preview.recipient}</p>
                  </div>
                </div>
                <div className="flex min-h-0 flex-1 flex-col justify-end gap-3 overflow-hidden bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.45),transparent_32%),linear-gradient(135deg,#efeae2,#e4ddd4)] p-3">
                  <div className="max-w-[86%] rounded-lg rounded-tl-none bg-white px-3 py-2 text-xs shadow">
                    Hi, this is how your message will appear in WhatsApp.
                    <div className="mt-1 text-right text-[10px] text-slate-500">10:29</div>
                  </div>
                  <div className="min-h-0 overflow-y-auto pr-1">
                    <div className="ml-auto max-w-[88%] whitespace-pre-wrap break-words rounded-lg rounded-tr-none bg-[#dcf8c6] px-3 py-2 text-xs leading-5 shadow">
                      {preview.message}
                      <div className="mt-1 text-right text-[10px] text-slate-500">10:30 read</div>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 bg-[#f0f2f5] p-2">
                  <div className="h-9 flex-1 rounded-full bg-white px-4 py-2 text-xs text-slate-400">Message</div>
                  <div className="grid size-9 shrink-0 place-items-center rounded-full bg-[#00a884] text-white">
                    <Send size={15} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="modal-action">
          <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
        </div>
      </div>
      <form method="dialog" className="modal-backdrop">
        <button type="button" onClick={onClose}>close</button>
      </form>
    </dialog>
  );
}

function previewTemperatureBadge(value: WebhookPreview["temperature"]["temperature"] | undefined) {
  if (value === "hot") return "badge-error";
  if (value === "warm") return "badge-warning";
  if (value === "cold") return "badge-info";
  return "badge-ghost";
}

export function SettingsTabs() {
  const [activeTab, setActiveTab] = useState<TabId>("general");
  const [mobileSectionOpen, setMobileSectionOpen] = useState(false);
  const [activeGeneralSection, setActiveGeneralSection] = useState<GeneralSectionId>("theme");
  const [selectedTheme, setSelectedTheme] = useState("nexus");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query);
  const [settings, setSettings] = useState<WorkspaceSettings>({});
  const [generalDraft, setGeneralDraft] = useState<GeneralSettings>(defaultGeneralSettings);
  const [integrationDraft, setIntegrationDraft] = useState<IntegrationSettings>(defaultIntegrationSettings);
  const [webhookDraft, setWebhookDraft] = useState<WebhookSettings>(defaultWebhookSettings);
  const [notificationDraft, setNotificationDraft] = useState<NotificationSettings>(defaultNotificationSettings);
  const [reminderRuns, setReminderRuns] = useState<NotificationReminderRun[]>([]);
  const [wasapbotInstances, setWasapbotInstances] = useState<WasapbotInstance[]>([]);
  const [fetchingInstances, setFetchingInstances] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [testNumber, setTestNumber] = useState("");
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [savingIntegrations, setSavingIntegrations] = useState(false);
  const [savingWebhooks, setSavingWebhooks] = useState(false);
  const [savingNotifications, setSavingNotifications] = useState(false);
  const [testingReminder, setTestingReminder] = useState(false);
  const [webhookPreviewPayload, setWebhookPreviewPayload] = useState(defaultWebhookPreviewPayload);
  const [webhookPreview, setWebhookPreview] = useState<WebhookPreview | null>(null);
  const [messagePreview, setMessagePreview] = useState<MessagePreview | null>(null);
  const [previewingWebhook, setPreviewingWebhook] = useState(false);
  const [role, setRole] = useState<Role | null>(null);
  const tabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});
  const generalTabRefs = useRef<Partial<Record<GeneralSectionId, HTMLButtonElement | null>>>({});
  const toast = useToast();
  const router = useRouter();
  const canEditSettings = role === "admin";

  useEffect(() => {
    function openRequestedSection(event: Event) {
      const section = (event as CustomEvent<GeneralSectionId>).detail;
      if (section && generalSections.some((item) => item.id === section)) {
        setActiveTab("general");
        setActiveGeneralSection(section);
      }
    }

    const section = new URLSearchParams(window.location.search).get("section");
    if (section && generalSections.some((item) => item.id === section)) {
      setActiveTab("general");
      setActiveGeneralSection(section as GeneralSectionId);
    }

    window.addEventListener("settings-section-requested", openRequestedSection);

    const storedUser = getStoredUser();
    setRole(storedUser?.role ?? null);
    const storedGeneral = readStoredGeneralSettings();
    setGeneralDraft(storedGeneral);
    setSelectedTheme(storedUser?.preferences?.theme ?? storedGeneral.theme);
    persistGeneralSettings(storedGeneral);
    Promise.all([api.settings(), api.me().catch(() => storedUser), api.notificationReminderRuns().catch(() => [])])
      .then(([rows, user, runs]) => {
        if (user?.role !== "admin") {
          router.replace(user?.role === "agent" ? "/agent-settings" : "/dashboard");
          return;
        }
        const general = mergeGeneralSettings(rows.general);
        const userTheme = user?.preferences?.theme ?? general.theme;
        if (user) storeUser(user);
        setSettings(rows);
        setGeneralDraft({ ...general, theme: userTheme });
        setIntegrationDraft(mergeIntegrationSettings(rows.integrations));
        setWebhookDraft(mergeWebhookSettings(rows.webhooks));
        setNotificationDraft(mergeNotificationSettings(rows.notifications));
        setReminderRuns(runs);
        setSelectedTheme(userTheme);
        persistGeneralSettings({ ...general, theme: userTheme });
      })
      .catch((err) => toast.error(err.message));

    return () => window.removeEventListener("settings-section-requested", openRequestedSection);
  }, []);

  const filteredThemes = useMemo(() => {
    const normalizedQuery = debouncedQuery.trim().toLowerCase();
    if (!normalizedQuery) {
      return officialThemes;
    }
    return officialThemes.filter((theme) => theme.includes(normalizedQuery));
  }, [debouncedQuery]);

  function applyTheme(theme: string) {
    const nextGeneral = { ...generalDraft, theme };
    setSelectedTheme(theme);
    setGeneralDraft(nextGeneral);
    persistUserThemePreference(theme);
    api.updateMyPreferences({ theme })
      .then((user) => {
        storeUser(user);
        toast.success("Theme saved to your account");
      })
      .catch((err) => toast.error(err.message));
  }

  function updateGeneralDraft<K extends keyof GeneralSettings>(key: K, value: GeneralSettings[K]) {
    const next = { ...generalDraft, [key]: value };
    setGeneralDraft(next);
    persistGeneralSettings({ ...next, theme: selectedTheme });
  }

  async function saveGeneralSettings() {
    if (!canEditSettings) {
      toast.info("Only admins can save workspace-wide settings");
      return;
    }

    setSavingGeneral(true);
    try {
      const nextGeneral = { ...(settings.general ?? {}), ...generalDraft };
      delete (nextGeneral as Partial<GeneralSettings>).theme;
      await api.updateSetting("general", nextGeneral);
      setSettings((current) => ({ ...current, general: nextGeneral }));
      persistGeneralSettings({ ...mergeGeneralSettings(nextGeneral), theme: selectedTheme });
      toast.success("General settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save general settings");
    } finally {
      setSavingGeneral(false);
    }
  }

  function updateIntegrationDraft<K extends keyof IntegrationSettings>(key: K, value: IntegrationSettings[K]) {
    setIntegrationDraft((current) => ({ ...current, [key]: value }));
  }

  function updateWebhookDraft<K extends keyof WebhookSettings>(key: K, value: WebhookSettings[K]) {
    setWebhookDraft((current) => ({ ...current, [key]: value }));
  }

  function updateWebhookTemperature<K extends keyof WebhookSettings["leadTemperature"]>(
    key: K,
    value: WebhookSettings["leadTemperature"][K]
  ) {
    setWebhookDraft((current) => ({
      ...current,
      leadTemperature: {
        ...current.leadTemperature,
        [key]: value
      }
    }));
  }

  function updateWebhookTemperatureRule(
    temperature: "hot" | "warm",
    key: keyof WebhookSettings["leadTemperature"]["hot"],
    value: number
  ) {
    setWebhookDraft((current) => ({
      ...current,
      leadTemperature: {
        ...current.leadTemperature,
        [temperature]: {
          ...current.leadTemperature[temperature],
          [key]: Math.max(0, value || 0)
        }
      }
    }));
  }

  async function saveWebhookSettings() {
    if (!canEditSettings) {
      toast.info("Only admins can save webhook settings");
      return;
    }

    setSavingWebhooks(true);
    try {
      const nextWebhooks = { ...(settings.webhooks ?? {}), ...webhookDraft };
      await api.updateSetting("webhooks", nextWebhooks);
      setSettings((current) => ({ ...current, webhooks: nextWebhooks }));
      toast.success("Webhook settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save webhook settings");
    } finally {
      setSavingWebhooks(false);
    }
  }

  async function previewWebhookPayload() {
    setPreviewingWebhook(true);
    try {
      const payload = JSON.parse(webhookPreviewPayload);
      const preview = await api.previewWebhookLead(payload, "google_form");
      setWebhookPreview(preview);
      if (preview.valid) {
        toast.success("Webhook preview generated");
      } else {
        toast.error(preview.errors[0] ?? "Webhook payload is missing required fields");
      }
    } catch (err) {
      if (err instanceof SyntaxError) {
        toast.error("Sample payload must be valid JSON");
      } else {
        toast.error(err instanceof Error ? err.message : "Failed to preview webhook payload");
      }
    } finally {
      setPreviewingWebhook(false);
    }
  }

  function updateNotificationDraft<K extends keyof NotificationSettings>(key: K, value: NotificationSettings[K]) {
    setNotificationDraft((current) => ({ ...current, [key]: value }));
  }

  function updateUnassignedReminder<K extends keyof NotificationSettings["unassignedReminder"]>(
    key: K,
    value: NotificationSettings["unassignedReminder"][K]
  ) {
    setNotificationDraft((current) => ({
      ...current,
      unassignedReminder: { ...current.unassignedReminder, [key]: value }
    }));
  }

  function updateAppointmentReminder<K extends keyof NotificationSettings["appointmentReminder"]>(
    key: K,
    value: NotificationSettings["appointmentReminder"][K]
  ) {
    setNotificationDraft((current) => ({
      ...current,
      appointmentReminder: { ...current.appointmentReminder, [key]: value }
    }));
  }

  function toggleReminderDay(day: string) {
    setNotificationDraft((current) => {
      const selected = new Set(current.unassignedReminder.days);
      if (selected.has(day)) {
        selected.delete(day);
      } else {
        selected.add(day);
      }
      return {
        ...current,
        unassignedReminder: {
          ...current.unassignedReminder,
          days: weekdayOptions.map((item) => item.id).filter((item) => selected.has(item))
        }
      };
    });
  }

  async function saveNotificationSettings() {
    if (!canEditSettings) {
      toast.info("Only admins can save notification settings");
      return;
    }

    setSavingNotifications(true);
    try {
      const nextNotifications = { ...(settings.notifications ?? {}), ...notificationDraft };
      await api.updateSetting("notifications", nextNotifications);
      setSettings((current) => ({ ...current, notifications: nextNotifications }));
      setReminderRuns(await api.notificationReminderRuns().catch(() => []));
      toast.success("Notification settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save notification settings");
    } finally {
      setSavingNotifications(false);
    }
  }

  async function refreshReminderRuns() {
    try {
      setReminderRuns(await api.notificationReminderRuns());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load reminder logs");
    }
  }

  async function testReminderNow() {
    if (!canEditSettings) {
      toast.info("Only admins can run reminder tests");
      return;
    }

    setTestingReminder(true);
    try {
      const result = await api.testNotificationReminder();
      setReminderRuns(await api.notificationReminderRuns().catch(() => []));
      if (result.ok) {
        toast.success(result.run?.status === "skipped" ? "Reminder test skipped: no unassigned leads" : "Reminder test sent");
      } else {
        toast.error(result.run?.error || result.message || "Reminder test failed");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reminder test failed");
    } finally {
      setTestingReminder(false);
    }
  }

  async function saveIntegrationSettings() {
    if (!canEditSettings) {
      toast.info("Only admins can save workspace-wide integrations");
      return;
    }

    setSavingIntegrations(true);
    try {
      const nextIntegrations = { ...(settings.integrations ?? {}), ...integrationDraft };
      await api.updateSetting("integrations", nextIntegrations);
      setSettings((current) => ({ ...current, integrations: nextIntegrations }));
      toast.success("Integration settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save integrations");
    } finally {
      setSavingIntegrations(false);
    }
  }

  async function fetchWasapbotInstances() {
    if (!integrationDraft.wasapbotAccessToken.trim()) {
      toast.error("Save or enter the WasapBot access token first");
      return;
    }

    setFetchingInstances(true);
    try {
      const result = await api.fetchWasapbotInstances(integrationDraft.wasapbotAccessToken);
      const rows = Array.isArray(result.data) ? result.data : [];
      setWasapbotInstances(rows);
      if (rows.length === 0) {
        toast.info("No WasapBot instances found for this token");
      } else {
        toast.success("WasapBot instances loaded");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to fetch instances");
    } finally {
      setFetchingInstances(false);
    }
  }

  async function sendWasapbotTest() {
    if (!testNumber.trim()) {
      toast.error("Enter a test WhatsApp number");
      return;
    }

    setSendingTest(true);
    try {
      await api.sendWasapbotTest({
        number: testNumber,
        message: integrationDraft.wasapbotLeadTemplate || "SenangLead WasapBot test message"
      });
      toast.success("Test message sent");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send test message");
    } finally {
      setSendingTest(false);
    }
  }

  const crmSettings = settings.crm ?? {};
  const automationSettings = settings.automation ?? {};

  function scrollToGeneralSection(section: GeneralSectionId) {
    setActiveGeneralSection(section);
    requestAnimationFrame(() => {
      const element = document.getElementById(`general-${section}`);
      if (!element) return;

      let scrollParent: HTMLElement | Window = window;
      let parent = element.parentElement;
      while (parent) {
        const style = window.getComputedStyle(parent);
        if ((style.overflowY === "auto" || style.overflowY === "scroll") && parent.scrollHeight > parent.clientHeight) {
          scrollParent = parent;
          break;
        }
        parent = parent.parentElement;
      }

      const offset = window.innerWidth < 1024 ? 150 : 96;
      if (scrollParent instanceof Window) {
        const top = element.getBoundingClientRect().top + window.scrollY - offset;
        window.scrollTo({ top, behavior: "smooth" });
        return;
      }

      const parentRect = scrollParent.getBoundingClientRect();
      const top = scrollParent.scrollTop + element.getBoundingClientRect().top - parentRect.top - offset;
      scrollParent.scrollTo({ top, behavior: "smooth" });
    });
  }

  function openMessagePreview(title: string, template: string, recipient = "Customer WhatsApp") {
    setMessagePreview({
      title,
      recipient,
      message: renderMessagePreview(template)
    });
  }

  function selectTab(tab: TabId) {
    setActiveTab(tab);
    requestAnimationFrame(() => {
      document.getElementById(`settings-${tab}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function openMobileSection(tab: TabId) {
    setActiveTab(tab);
    setMobileSectionOpen(true);
    requestAnimationFrame(() => {
      document.getElementById("settings-mobile-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function blurClickedButton(event: React.MouseEvent<HTMLButtonElement>) {
    event.currentTarget.blur();
  }

  useEffect(() => {
    if (activeTab !== "general") return;

    const settingsRoot = document.getElementById("settings-general");
    let scrollParent: HTMLElement | Window = window;
    let parent = settingsRoot?.parentElement ?? null;

    while (parent) {
      const overflowY = window.getComputedStyle(parent).overflowY;
      if ((overflowY === "auto" || overflowY === "scroll") && parent.scrollHeight > parent.clientHeight) {
        scrollParent = parent;
        break;
      }
      parent = parent.parentElement;
    }

    let frame = 0;

    function updateActiveFromScroll() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const rootTop = scrollParent instanceof Window ? 0 : scrollParent.getBoundingClientRect().top;
        const activationLine = rootTop + (window.innerWidth >= 1024 ? 150 : 156);
        const scrollTop = scrollParent instanceof Window ? window.scrollY : scrollParent.scrollTop;
        if (scrollTop <= 4) {
          setActiveGeneralSection("theme");
          return;
        }
        const visibleSection = generalSections
          .map(({ id }) => {
            const element = document.getElementById(`general-${id}`);
            if (!element) return null;
            const rect = element.getBoundingClientRect();
            return {
              id,
              distance: Math.abs(rect.top - activationLine),
              containsLine: rect.top <= activationLine && rect.bottom > activationLine,
              beforeLine: rect.top <= activationLine
            };
          })
          .filter(Boolean) as Array<{ id: GeneralSectionId; distance: number; containsLine: boolean; beforeLine: boolean }>;

        const active = visibleSection.find((item) => item.containsLine) ?? [...visibleSection]
          .filter((item) => item.beforeLine)
          .sort((a, b) => {
            const orderA = generalSections.findIndex((section) => section.id === a.id);
            const orderB = generalSections.findIndex((section) => section.id === b.id);
            return orderB - orderA;
          })[0] ?? visibleSection.sort((a, b) => a.distance - b.distance)[0];

        if (active) setActiveGeneralSection(active.id);
      });
    }

    updateActiveFromScroll();
    scrollParent.addEventListener("scroll", updateActiveFromScroll, { passive: true });
    window.addEventListener("resize", updateActiveFromScroll);

    return () => {
      window.cancelAnimationFrame(frame);
      scrollParent.removeEventListener("scroll", updateActiveFromScroll);
      window.removeEventListener("resize", updateActiveFromScroll);
    };
  }, [activeTab]);

  useEffect(() => {
    tabRefs.current[activeTab]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "general") return;
    if (window.innerWidth < 1024) return;
    generalTabRefs.current[activeGeneralSection]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [activeTab, activeGeneralSection]);

  return (
    <>
      <MessagePreviewDialog preview={messagePreview} onClose={() => setMessagePreview(null)} />
      <section className="min-w-0 max-w-full [&_.badge]:max-w-full [&_.card]:min-w-0 [&_.card]:w-full [&_.card]:overflow-hidden [&_.card-body]:min-w-0 [&_.card-body]:p-3 sm:[&_.card-body]:p-4 lg:[&_.card-body]:p-6 [&_.input]:min-w-0 [&_.input]:w-full [&_.join]:min-w-0 [&_.select]:min-w-0 [&_.select]:w-full [&_.textarea]:min-w-0 [&_.textarea]:w-full">
        {!mobileSectionOpen ? (
          <div className="grid gap-2 lg:hidden">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className="flex min-h-16 items-center gap-3 rounded-box border border-base-300 bg-base-100 px-3 py-2 text-left shadow-sm active:scale-[0.99]"
                onClick={() => openMobileSection(id)}
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-box bg-primary/10 text-primary">
                  <Icon size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="mt-0.5 line-clamp-2 block text-xs leading-5 text-base-content/60">{tabDescriptions[id]}</span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-base-content/40" />
              </button>
            ))}
          </div>
        ) : null}

        <div role="tablist" className="tabs tabs-box sticky top-0 z-40 hidden w-auto flex-nowrap overflow-x-auto rounded-box border border-base-300 bg-base-100 p-1 shadow-sm lg:flex lg:w-full">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              role="tab"
              ref={(node) => {
                tabRefs.current[id] = node;
              }}
              className={`tab shrink-0 gap-2 ${activeTab === id ? "tab-active" : ""}`}
              onClick={(event) => {
                selectTab(id);
                blurClickedButton(event);
              }}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>

        <div id="settings-mobile-section" className={mobileSectionOpen ? "min-w-0 lg:contents" : "hidden min-w-0 lg:contents"}>
          <div className="sticky top-0 z-[130] -mx-3 mb-3 flex items-center gap-2 border-y border-base-300 bg-base-100/95 px-3 py-2 shadow-sm backdrop-blur lg:hidden">
            <button type="button" className="btn btn-square btn-ghost btn-sm h-10 min-h-10 w-10" onClick={() => setMobileSectionOpen(false)} aria-label="Back to settings menu">
              <ArrowLeft size={18} />
            </button>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold">{tabs.find((tab) => tab.id === activeTab)?.label ?? "Settings"}</p>
              <p className="truncate text-xs text-base-content/60">Settings</p>
            </div>
          </div>

        {activeTab === "general" ? (
          <div id="settings-general" className="mt-0 grid w-full min-w-0 gap-3 lg:mt-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-4">
            <aside className="sticky top-[3.625rem] z-[125] mb-3 rounded-box border border-base-300 bg-base-100/95 p-2 shadow-sm backdrop-blur lg:hidden">
              <div role="tablist" className="grid w-full min-w-0 grid-cols-2 gap-1">
                  {generalSections.map(({ id, label, description, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      title={description}
                      ref={(node) => {
                        generalTabRefs.current[id] = node;
                      }}
                      className={`btn btn-sm min-w-0 justify-start gap-2 px-2 ${activeGeneralSection === id ? "btn-primary" : "btn-ghost"}`}
                      onClick={(event) => {
                        scrollToGeneralSection(id);
                        blurClickedButton(event);
                      }}
                    >
                      <Icon size={15} className="shrink-0" />
                      <span className="min-w-0 truncate text-xs">{label}</span>
                    </button>
                  ))}
              </div>
            </aside>

            <aside className="hidden self-start lg:sticky lg:top-20 lg:block">
              <div className="card border border-base-300 bg-base-100 shadow-sm">
                <div className="card-body gap-3 p-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-base-content/50">General Settings</p>
                    <h2 className="card-title mt-1 text-lg">Setting Sections</h2>
                    <p className="mt-1 text-sm leading-6 text-base-content/65">Choose a section, or scroll to review all general settings.</p>
                  </div>
                  <div className="divider my-0" />
                  <div className="grid gap-2">
                    {generalSections.map(({ id, label, description, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        className={`rounded-box border p-3 text-left transition hover:border-primary/50 hover:bg-primary/5 ${
                          activeGeneralSection === id ? "border-primary bg-primary text-primary-content" : "border-base-300 bg-base-200/70"
                        }`}
                        onClick={(event) => {
                          scrollToGeneralSection(id);
                          blurClickedButton(event);
                        }}
                      >
                        <span className="flex items-start gap-3">
                          <Icon size={18} className="mt-0.5 shrink-0" />
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold">{label}</span>
                            <span className={`mt-0.5 block text-xs leading-5 ${activeGeneralSection === id ? "text-primary-content/75" : "text-base-content/60"}`}>{description}</span>
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </aside>

            <div className="grid min-w-0 gap-3 lg:gap-4">
              <section id="general-theme" data-general-section="theme" className="card scroll-mt-24 border border-base-300 bg-base-100 shadow-sm lg:scroll-mt-28">
                <div className="card-body">
                  <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,0.65fr)_minmax(0,1.35fr)]">
                    <div className="min-w-0">
                      <h2 className="card-title">Theme Library</h2>
                      <p className="text-sm leading-6 text-base-content/60">Choose one of the official daisyUI themes. Theme choices are saved to your own account and do not affect other users.</p>
                      <div className="mt-4 min-w-0 rounded-box border border-base-300 bg-base-200 p-3">
                        <p className="text-xs font-medium text-base-content/60">Active theme</p>
                        <p className="mt-1 truncate text-xl font-semibold capitalize">{selectedTheme}</p>
                      </div>
                      <button className="btn btn-primary mt-4 w-full" type="button" onClick={() => applyTheme("nexus")}>
                        Reset to Nexus
                      </button>
                    </div>
                      <label className="input input-bordered flex min-w-0 items-center gap-2 md:w-72">
                      <Search size={17} className="text-base-content/50" />
                      <input type="search" className="grow" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search themes" />
                      {query ? (
                        <button
                          type="button"
                          className="btn btn-circle btn-ghost btn-xs text-base-content/55 hover:text-error"
                          onClick={() => setQuery("")}
                          aria-label="Clear theme search"
                          title="Clear theme search"
                        >
                          <X size={14} />
                        </button>
                      ) : null}
                    </label>
                  </div>

                  <div className="mt-4 grid min-w-0 grid-cols-[repeat(auto-fit,minmax(8.25rem,1fr))] gap-2 rounded-box lg:grid-cols-5 lg:gap-4">
                    {filteredThemes.map((theme) => (
                      <button key={theme} type="button" data-set-theme={theme} onClick={() => applyTheme(theme)} aria-pressed={selectedTheme === theme} className={`overflow-hidden rounded-lg border text-left outline-2 outline-offset-2 transition hover:border-base-content/40 ${selectedTheme === theme ? "border-base-content/40 outline-base-content" : "border-base-content/20 outline-transparent"}`}>
                        <div className="bg-base-100 text-base-content w-full cursor-pointer font-sans" data-theme={theme}>
                          <div className="grid min-h-24 grid-cols-5 grid-rows-3 lg:min-h-28">
                            <div className="bg-base-200 col-start-1 row-span-2 row-start-1" />
                            <div className="bg-base-300 col-start-1 row-start-3" />
                            <div className="bg-base-100 col-span-4 col-start-2 row-span-3 row-start-1 flex min-w-0 flex-col justify-between gap-1 p-2">
                              <div className="flex min-w-0 items-start justify-between gap-2">
                                <div className="min-w-0 truncate font-bold">{theme}</div>
                                {selectedTheme === theme ? <span className="grid size-5 place-items-center rounded-full bg-base-content text-base-100"><Check size={13} /></span> : null}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                <div className="bg-primary flex aspect-square w-5 items-center justify-center rounded lg:w-6"><div className="text-primary-content text-sm font-bold">A</div></div>
                                <div className="bg-secondary flex aspect-square w-5 items-center justify-center rounded lg:w-6"><div className="text-secondary-content text-sm font-bold">A</div></div>
                                <div className="bg-accent flex aspect-square w-5 items-center justify-center rounded lg:w-6"><div className="text-accent-content text-sm font-bold">A</div></div>
                                <div className="bg-neutral flex aspect-square w-5 items-center justify-center rounded lg:w-6"><div className="text-neutral-content text-sm font-bold">A</div></div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              <section id="general-identity" data-general-section="identity" className="card scroll-mt-24 border border-base-300 bg-base-100 shadow-sm lg:scroll-mt-28">
                <div className="card-body">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0">
                      <h2 className="card-title">Workspace Identity</h2>
                      <p className="text-sm text-base-content/60">Core labels and regional defaults used throughout the CRM.</p>
                    </div>
                    <button className="btn btn-primary w-full md:w-auto" type="button" disabled={savingGeneral || !canEditSettings} onClick={saveGeneralSettings}>
                      {savingGeneral ? <span className="loading loading-spinner loading-sm" /> : null}
                      Save General
                    </button>
                  </div>
                  <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    <SettingField label="Workspace Name" description="Shown in reports, exports, and team context.">
                      <input className="input input-bordered" value={generalDraft.workspaceName} onChange={(event) => updateGeneralDraft("workspaceName", event.target.value)} disabled={!canEditSettings} />
                    </SettingField>
                    <SettingField label="Operating Region" description="Primary market or business region.">
                      <input className="input input-bordered" value={generalDraft.region} onChange={(event) => updateGeneralDraft("region", event.target.value)} disabled={!canEditSettings} />
                    </SettingField>
                    <SettingField label="Default Language" description="Locale used for workspace copy and formatting.">
                      <select className="select select-bordered" value={generalDraft.language} onChange={(event) => updateGeneralDraft("language", event.target.value)} disabled={!canEditSettings}>
                        {languages.map((language) => <option key={language} value={language}>{language}</option>)}
                      </select>
                    </SettingField>
                  </div>
                </div>
              </section>

              <section id="general-localization" data-general-section="localization" className="card scroll-mt-24 border border-base-300 bg-base-100 shadow-sm lg:scroll-mt-28">
                <div className="card-body">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <Clock3 className="text-primary" />
                      <div className="min-w-0">
                        <h2 className="card-title">Localization</h2>
                        <p className="text-sm text-base-content/60">Timezone, money, dates, and calendar behavior.</p>
                      </div>
                    </div>
                    <button className="btn btn-primary w-full md:w-auto" type="button" disabled={savingGeneral || !canEditSettings} onClick={saveGeneralSettings}>
                      {savingGeneral ? <span className="loading loading-spinner loading-sm" /> : null}
                      Save General
                    </button>
                  </div>
                  <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    <SettingField label="Timezone" description="Used for audit logs, reminders, and dashboards.">
                      <select className="select select-bordered" value={generalDraft.timezone} onChange={(event) => updateGeneralDraft("timezone", event.target.value)} disabled={!canEditSettings}>
                        {timezones.map((timezone) => <option key={timezone} value={timezone}>{timezone}</option>)}
                      </select>
                    </SettingField>
                    <SettingField label="Currency" description="Default currency for lead and project values.">
                      <select className="select select-bordered" value={generalDraft.currency} onChange={(event) => updateGeneralDraft("currency", event.target.value)} disabled={!canEditSettings}>
                        {currencies.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
                      </select>
                    </SettingField>
                    <SettingField label="Date Format" description="How dates appear in tables and exports.">
                      <select className="select select-bordered" value={generalDraft.dateFormat} onChange={(event) => updateGeneralDraft("dateFormat", event.target.value)} disabled={!canEditSettings}>
                        {dateFormats.map((format) => <option key={format} value={format}>{format}</option>)}
                      </select>
                    </SettingField>
                    <SettingField label="Time Format" description="Use 12-hour or 24-hour time displays.">
                      <select className="select select-bordered" value={generalDraft.timeFormat} onChange={(event) => updateGeneralDraft("timeFormat", event.target.value)} disabled={!canEditSettings}>
                        <option value="24h">24h</option>
                        <option value="12h">12h</option>
                      </select>
                    </SettingField>
                    <SettingField label="Week Starts On" description="Calendar and weekly reporting start day.">
                      <select className="select select-bordered" value={generalDraft.weekStartsOn} onChange={(event) => updateGeneralDraft("weekStartsOn", event.target.value)} disabled={!canEditSettings}>
                        <option value="Monday">Monday</option>
                        <option value="Sunday">Sunday</option>
                        <option value="Saturday">Saturday</option>
                      </select>
                    </SettingField>
                    <SettingField label="Fiscal Year Start" description="Quarterly dashboard and export boundaries.">
                      <select className="select select-bordered" value={generalDraft.fiscalYearStart} onChange={(event) => updateGeneralDraft("fiscalYearStart", event.target.value)} disabled={!canEditSettings}>
                        {months.map((month) => <option key={month} value={month}>{month}</option>)}
                      </select>
                    </SettingField>
                  </div>
                </div>
              </section>

              <section id="general-appearance" data-general-section="appearance" className="card scroll-mt-24 border border-base-300 bg-base-100 shadow-sm lg:scroll-mt-28">
                <div className="card-body">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <Type className="text-primary" />
                      <div className="min-w-0">
                        <h2 className="card-title">Appearance</h2>
                        <p className="text-sm text-base-content/60">Readable interface defaults for different teams and devices.</p>
                      </div>
                    </div>
                    <button className="btn btn-primary w-full md:w-auto" type="button" disabled={savingGeneral || !canEditSettings} onClick={saveGeneralSettings}>
                      {savingGeneral ? <span className="loading loading-spinner loading-sm" /> : null}
                      Save General
                    </button>
                  </div>
                  <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    <SettingField label="Font Style" description="Controls the main UI font personality.">
                      <select className="select select-bordered" value={generalDraft.fontStyle} onChange={(event) => updateGeneralDraft("fontStyle", event.target.value)} disabled={!canEditSettings}>
                        <option value="system">System</option>
                        <option value="rounded">Rounded</option>
                        <option value="serif">Serif</option>
                        <option value="mono">Mono</option>
                      </select>
                    </SettingField>
                    <SettingField label="Interface Density" description="Comfortable for touch, compact for high-volume desks.">
                      <select className="select select-bordered" value={generalDraft.density} onChange={(event) => updateGeneralDraft("density", event.target.value)} disabled={!canEditSettings}>
                        <option value="comfortable">Comfortable</option>
                        <option value="compact">Compact</option>
                        <option value="spacious">Spacious</option>
                      </select>
                    </SettingField>
                    <SettingField label="Default Landing Page" description="First page after login for workspace users.">
                      <select className="select select-bordered" value={generalDraft.defaultLandingPage} onChange={(event) => updateGeneralDraft("defaultLandingPage", event.target.value)} disabled={!canEditSettings}>
                        {landingPages.map((page) => <option key={page} value={page}>{page}</option>)}
                      </select>
                    </SettingField>
                    <SettingField label="Records Per Page" description="Default table and directory page size.">
                      <input className="input input-bordered" type="number" min="10" max="100" step="5" value={generalDraft.recordsPerPage} onChange={(event) => updateGeneralDraft("recordsPerPage", Number(event.target.value))} disabled={!canEditSettings} />
                    </SettingField>
                    <div className="min-w-0 rounded-box border border-base-300 bg-base-200/60 p-3 md:col-span-2">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Languages size={16} />
                        Current Operating Defaults
                      </div>
                      <div className="mt-3 grid min-w-0 grid-cols-1 gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                        <span className="badge badge-outline min-w-0 truncate">{generalDraft.currency}</span>
                        <span className="badge badge-outline min-w-0 truncate">{generalDraft.timezone}</span>
                        <span className="badge badge-outline min-w-0 truncate">{generalDraft.dateFormat}</span>
                        <span className="badge badge-outline min-w-0 truncate">{generalDraft.fontStyle}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

            </div>
          </div>
        ) : activeTab === "crm" ? (
          <div id="settings-crm" className="mt-6 grid scroll-mt-28 gap-4 lg:grid-cols-2">
            {[
              ["Default Pipeline", String(crmSettings.defaultPipeline ?? "Inbound Sales"), "New deals start in the configured pipeline."],
              ["Lead Routing", String(crmSettings.leadRouting ?? "capacity_based"), "New leads route using manager-selected rules."],
              ["Deal Currency", generalDraft.currency, "Forecasts and pipeline values use workspace currency."],
              ["Workspace Region", generalDraft.region, "Primary CRM operating region."],
            ].map(([label, value, detail]) => (
              <div className="card border border-base-300 bg-base-100 shadow-sm" key={label}>
                <div className="card-body">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="card-title text-base">{label}</h2>
                      <p className="text-sm text-base-content/60">{detail}</p>
                    </div>
                    <span className="badge badge-primary badge-outline">{value}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : activeTab === "integrations" ? (
          <div id="settings-integrations" className="mt-6 grid w-full min-w-0 scroll-mt-28 gap-3 lg:gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <section className="card border border-base-300 bg-base-100 shadow-sm xl:col-span-2">
              <div className="card-body">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="grid size-11 place-items-center rounded-box bg-primary/15 text-primary">
                      <PlugZap size={22} />
                    </div>
                    <div className="min-w-0">
                      <h2 className="card-title">Webhook Intake</h2>
                      <p className="text-sm leading-6 text-base-content/60">
                        Control whether external systems can submit new leads. Localhost requests stay available for dev testing when enabled.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className={`badge ${webhookDraft.externalIncomingEnabled ? "badge-success" : "badge-error"} badge-outline min-w-0 truncate`}>
                      {webhookDraft.externalIncomingEnabled ? "External enabled" : "External blocked"}
                    </span>
                    <span className={`badge ${webhookDraft.allowLocalTesting ? "badge-info" : "badge-ghost"} badge-outline min-w-0 truncate`}>
                      {webhookDraft.allowLocalTesting ? "Local testing allowed" : "Local testing blocked"}
                    </span>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <label className="flex items-start justify-between gap-4 rounded-box border border-base-300 bg-base-200/60 p-4">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">External incoming webhooks</span>
                      <span className="mt-1 block text-xs leading-5 text-base-content/60">
                        When disabled, public webhook calls are rejected and written to Audit Log.
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      className="toggle toggle-primary mt-1"
                      checked={webhookDraft.externalIncomingEnabled}
                      onChange={(event) => updateWebhookDraft("externalIncomingEnabled", event.target.checked)}
                      disabled={!canEditSettings}
                    />
                  </label>
                  <label className="flex items-start justify-between gap-4 rounded-box border border-base-300 bg-base-200/60 p-4">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">Allow localhost testing</span>
                      <span className="mt-1 block text-xs leading-5 text-base-content/60">
                        Allows Postman requests from localhost or 127.0.0.1 even when external intake is blocked.
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      className="toggle toggle-primary mt-1"
                      checked={webhookDraft.allowLocalTesting}
                      onChange={(event) => updateWebhookDraft("allowLocalTesting", event.target.checked)}
                      disabled={!canEditSettings}
                    />
                  </label>
                </div>

                <div className="mt-4 rounded-box border border-base-300 bg-base-200/60 p-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">Auto temperature rules</span>
                      <span className="mt-1 block text-xs leading-5 text-base-content/60">
                        Webhook leads are tagged hot, warm, or cold from project value and customer income fields.
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      className="toggle toggle-primary mt-1"
                      checked={webhookDraft.leadTemperature.enabled}
                      onChange={(event) => updateWebhookTemperature("enabled", event.target.checked)}
                      disabled={!canEditSettings}
                    />
                  </div>

                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <SettingField label="Default Temperature" description="Used when automatic rules are disabled.">
                      <select
                        className="select select-bordered"
                        value={webhookDraft.leadTemperature.defaultTemperature}
                        onChange={(event) => updateWebhookTemperature("defaultTemperature", event.target.value as "hot" | "warm" | "cold")}
                        disabled={!canEditSettings}
                      >
                        <option value="hot">Hot</option>
                        <option value="warm">Warm</option>
                        <option value="cold">Cold</option>
                      </select>
                    </SettingField>
                    <SettingField label="Unknown Data Temperature" description="Used when the webhook has no value or income signal.">
                      <select
                        className="select select-bordered"
                        value={webhookDraft.leadTemperature.unknownTemperature}
                        onChange={(event) => updateWebhookTemperature("unknownTemperature", event.target.value as "hot" | "warm" | "cold")}
                        disabled={!canEditSettings || !webhookDraft.leadTemperature.enabled}
                      >
                        <option value="hot">Hot</option>
                        <option value="warm">Warm</option>
                        <option value="cold">Cold</option>
                      </select>
                    </SettingField>
                  </div>

                  <div className="mt-3 grid gap-3 lg:grid-cols-2">
                    {(["hot", "warm"] as const).map((temperature) => (
                      <div className="rounded-box border border-base-300 bg-base-100 p-3" key={temperature}>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold capitalize">{temperature} lead if any value reaches</p>
                          <span className={`badge ${temperature === "hot" ? "badge-error" : "badge-warning"} capitalize`}>{temperature}</span>
                        </div>
                        <div className="mt-3 grid gap-2">
                          <label className="grid gap-1">
                            <span className="text-xs font-medium text-base-content/70">Project value minimum</span>
                            <input
                              type="number"
                              min={0}
                              className="input input-bordered input-sm"
                              value={webhookDraft.leadTemperature[temperature].minProjectValue}
                              onChange={(event) => updateWebhookTemperatureRule(temperature, "minProjectValue", Number(event.target.value))}
                              disabled={!canEditSettings || !webhookDraft.leadTemperature.enabled}
                            />
                          </label>
                          <label className="grid gap-1">
                            <span className="text-xs font-medium text-base-content/70">Net income minimum</span>
                            <input
                              type="number"
                              min={0}
                              className="input input-bordered input-sm"
                              value={webhookDraft.leadTemperature[temperature].minNetIncome}
                              onChange={(event) => updateWebhookTemperatureRule(temperature, "minNetIncome", Number(event.target.value))}
                              disabled={!canEditSettings || !webhookDraft.leadTemperature.enabled}
                            />
                          </label>
                          <label className="grid gap-1">
                            <span className="text-xs font-medium text-base-content/70">Household income minimum</span>
                            <input
                              type="number"
                              min={0}
                              className="input input-bordered input-sm"
                              value={webhookDraft.leadTemperature[temperature].minHouseholdIncome}
                              onChange={(event) => updateWebhookTemperatureRule(temperature, "minHouseholdIncome", Number(event.target.value))}
                              disabled={!canEditSettings || !webhookDraft.leadTemperature.enabled}
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-xs leading-5 text-base-content/60">
                    Hot rules are checked first. If none match, warm rules are checked. If neither match, the lead becomes cold.
                  </p>
                </div>

                <div className="mt-4 flex flex-col gap-3 rounded-box border border-base-300 bg-base-200/60 p-3 text-sm text-base-content/70 md:flex-row md:items-center md:justify-between">
                  <div className="flex min-w-0 items-center gap-2">
                    <Check size={16} className="text-success" />
                    <span className="min-w-0 break-all">Local test URL: http://localhost:4000/api/v1/webhooks/google-form</span>
                  </div>
                  <button className="btn btn-primary" type="button" disabled={savingWebhooks || !canEditSettings} onClick={saveWebhookSettings}>
                    {savingWebhooks ? <span className="loading loading-spinner loading-sm" /> : null}
                    Save Webhooks
                  </button>
                </div>

                <div className="mt-4 rounded-box border border-base-300 bg-base-200/60 p-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div className="min-w-0">
                      <h3 className="font-semibold">Webhook Testing Panel</h3>
                      <p className="mt-1 text-sm leading-6 text-base-content/60">
                        Paste a sample payload to preview mapped lead fields, project matching, temperature, and customer auto-reply without creating a lead.
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setWebhookPreviewPayload(defaultWebhookPreviewPayload); setWebhookPreview(null); }}>
                        Reset Sample
                      </button>
                      <button type="button" className="btn btn-primary btn-sm" onClick={previewWebhookPayload} disabled={previewingWebhook}>
                        {previewingWebhook ? <span className="loading loading-spinner loading-xs" /> : null}
                        Preview
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <label className="grid gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-base-content/50">Sample JSON Payload</span>
                      <textarea
                        className="textarea textarea-bordered min-h-80 font-mono text-xs leading-5"
                        value={webhookPreviewPayload}
                        onChange={(event) => setWebhookPreviewPayload(event.target.value)}
                        spellCheck={false}
                      />
                    </label>

                    <div className="min-w-0 rounded-box border border-base-300 bg-base-100 p-3">
                      {!webhookPreview ? (
                        <div className="grid min-h-80 place-items-center rounded-box border border-dashed border-base-300 p-6 text-center text-sm text-base-content/60">
                          Paste payload JSON and click Preview to inspect the webhook result.
                        </div>
                      ) : (
                        <div className="grid gap-3">
                          {webhookPreview.errors.length ? (
                            <div className="alert alert-error text-sm">
                              <span>{webhookPreview.errors.join(" ")}</span>
                            </div>
                          ) : null}

                          <div className="grid gap-2 sm:grid-cols-2">
                            <div className="rounded-box bg-base-200 p-3">
                              <p className="text-xs text-base-content/55">Lead</p>
                              <p className="mt-1 truncate font-semibold">{webhookPreview.mappedLead.fullName || "Missing name"}</p>
                              <p className="truncate text-xs text-base-content/60">{webhookPreview.mappedLead.phone || webhookPreview.mappedLead.email || "No contact"}</p>
                            </div>
                            <div className="rounded-box bg-base-200 p-3">
                              <p className="text-xs text-base-content/55">Temperature</p>
                              <span className={`badge mt-2 capitalize ${previewTemperatureBadge(webhookPreview.temperature.temperature)}`}>
                                {webhookPreview.temperature.temperature}
                              </span>
                            </div>
                            <div className="rounded-box bg-base-200 p-3">
                              <p className="text-xs text-base-content/55">Project</p>
                              <p className="mt-1 truncate font-semibold">{webhookPreview.project.name || "No project"}</p>
                              <p className="text-xs text-base-content/60">
                                {webhookPreview.project.matched ? "Matched existing project" : webhookPreview.project.wouldCreate ? "Would create new project" : "No project field found"}
                              </p>
                            </div>
                            <div className="rounded-box bg-base-200 p-3">
                              <p className="text-xs text-base-content/55">Auto Reply</p>
                              <p className="mt-1 font-semibold">{webhookPreview.autoReply.enabled ? "Ready" : "Not ready"}</p>
                              <p className="truncate text-xs text-base-content/60">{webhookPreview.autoReply.number || webhookPreview.autoReply.reason}</p>
                            </div>
                          </div>

                          <div className="rounded-box border border-base-300 p-3">
                            <p className="text-sm font-semibold">Temperature reason</p>
                            <p className="mt-1 text-sm leading-6 text-base-content/65">{webhookPreview.temperature.reason}</p>
                            <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                              {Object.entries(webhookPreview.temperature.signals).map(([key, value]) => (
                                <div key={key} className="rounded-box bg-base-200 p-2">
                                  <p className="capitalize text-base-content/50">{key.replace(/([A-Z])/g, " $1")}</p>
                                  <p className="font-semibold">{value ?? "-"}</p>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="rounded-box border border-base-300 p-3">
                            <p className="text-sm font-semibold">Auto-reply preview</p>
                            <p className="mt-2 whitespace-pre-wrap rounded-box bg-base-200 p-3 text-sm leading-6">
                              {webhookPreview.autoReply.message || webhookPreview.autoReply.reason}
                            </p>
                          </div>

                          <details className="rounded-box border border-base-300 bg-base-100">
                            <summary className="cursor-pointer p-3 text-sm font-semibold">Mapped metadata and raw fields</summary>
                            <pre className="max-h-72 overflow-auto border-t border-base-300 p-3 text-xs leading-5">
                              {JSON.stringify({ mappedLead: webhookPreview.mappedLead, rawFields: webhookPreview.rawFields }, null, 2)}
                            </pre>
                          </details>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="card border border-base-300 bg-base-100 shadow-sm">
              <div className="card-body">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="flex items-center gap-3">
                    <div className="grid size-11 place-items-center rounded-box bg-success/15 text-success">
                      <MessageCircle size={22} />
                    </div>
                    <div className="min-w-0">
                      <h2 className="card-title">WasapBot Setup</h2>
                      <p className="text-sm text-base-content/60">Connect the CRM to dash.wasapbot.my for lead and assignment messages.</p>
                    </div>
                  </div>
                  <label className="flex items-center gap-3 rounded-box border border-base-300 px-3 py-2">
                    <span className="text-sm font-medium">Enabled</span>
                    <input
                      type="checkbox"
                      className="toggle toggle-primary"
                      checked={integrationDraft.wasapbotEnabled}
                      onChange={(event) => updateIntegrationDraft("wasapbotEnabled", event.target.checked)}
                      disabled={!canEditSettings}
                    />
                  </label>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <SettingField label="Access Token" description="Token from WasapBot dashboard. Kept in workspace settings.">
                    <input
                      className="input input-bordered"
                      type="password"
                      value={integrationDraft.wasapbotAccessToken}
                      onChange={(event) => updateIntegrationDraft("wasapbotAccessToken", event.target.value)}
                      disabled={!canEditSettings}
                    />
                  </SettingField>
                  <SettingField label="Instance ID" description="Selected sender instance used by WasapBot API.">
                    <div className="join w-full min-w-0">
                      <input
                        className="input input-bordered join-item min-w-0 flex-1"
                        value={integrationDraft.wasapbotInstanceId}
                        onChange={(event) => updateIntegrationDraft("wasapbotInstanceId", event.target.value)}
                        disabled={!canEditSettings}
                      />
                      <button type="button" className="btn join-item shrink-0" onClick={fetchWasapbotInstances} disabled={fetchingInstances || !canEditSettings}>
                        {fetchingInstances ? <span className="loading loading-spinner loading-sm" /> : null}
                        Fetch
                      </button>
                    </div>
                  </SettingField>
                  <SettingField label="Public WhatsApp Number" description="Fallback contact number for website or manual WhatsApp links.">
                    <input
                      className="input input-bordered"
                      value={integrationDraft.whatsappNumber}
                      onChange={(event) => updateIntegrationDraft("whatsappNumber", event.target.value)}
                      placeholder="60123456789"
                      disabled={!canEditSettings}
                    />
                  </SettingField>
                  <SettingField label="Daily Send Limit" description="Workspace guardrail for future campaign and automation sends.">
                    <input
                      className="input input-bordered"
                      type="number"
                      min="1"
                      max="10000"
                      value={integrationDraft.wasapbotDailyLimit}
                      onChange={(event) => updateIntegrationDraft("wasapbotDailyLimit", Number(event.target.value))}
                      disabled={!canEditSettings}
                    />
                  </SettingField>
                </div>

                {wasapbotInstances.length ? (
                  <div className="mt-4 rounded-box border border-base-300 bg-base-200/60 p-3">
                    <p className="text-sm font-semibold">Available Instances</p>
                    <div className="mt-3 grid gap-2 md:grid-cols-2">
                      {wasapbotInstances.map((item) => {
                        const cleanPhone = (item.phone || "").replace("@s.whatsapp.net", "");
                        const selected = integrationDraft.wasapbotInstanceId === item.instance_id;
                        return (
                          <button
                            key={item.instance_id}
                            type="button"
                            className={`min-w-0 rounded-box border p-3 text-left transition hover:bg-base-100 ${selected ? "border-primary bg-primary/10" : "border-base-300 bg-base-100"}`}
                            onClick={() => updateIntegrationDraft("wasapbotInstanceId", item.instance_id)}
                            disabled={!canEditSettings}
                          >
                            <span className="flex min-w-0 items-center justify-between gap-2">
                              <span className="min-w-0 truncate font-medium">{item.name || cleanPhone || "WasapBot Instance"}</span>
                              <span className={`badge badge-sm shrink-0 ${item.status === "connected" ? "badge-success" : "badge-outline"}`}>{item.status || "unknown"}</span>
                            </span>
                            <span className="mt-1 block truncate text-xs text-base-content/60">{cleanPhone || item.instance_id}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <div className="mt-4 grid gap-3">
                  <TemplateBuilderField
                    label="WhatsApp Link Pre-message"
                    description="Used for manual wa.me links to the lead. Click a field below to insert it."
                    value={integrationDraft.whatsappPreMessageTemplate}
                    onChange={(value) => updateIntegrationDraft("whatsappPreMessageTemplate", value)}
                    disabled={!canEditSettings}
                    minHeight="min-h-24"
                    onPreview={() => openMessagePreview("WhatsApp Link Pre-message", integrationDraft.whatsappPreMessageTemplate, "Customer WhatsApp")}
                  />
                  <label className="flex items-start justify-between gap-4 rounded-box border border-base-300 bg-base-200/60 p-4">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">Lead auto-reply</span>
                      <span className="mt-1 block text-xs leading-5 text-base-content/60">
                        Send the lead auto-reply template to the customer when a webhook creates a new lead.
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      className="toggle toggle-primary mt-1"
                      checked={integrationDraft.wasapbotLeadAutoReplyEnabled}
                      onChange={(event) => updateIntegrationDraft("wasapbotLeadAutoReplyEnabled", event.target.checked)}
                      disabled={!canEditSettings}
                    />
                  </label>
                  <TemplateBuilderField
                    label="Lead Auto-reply Template"
                    description="Message sent to a lead/customer. Click a field below to insert lead details."
                    value={integrationDraft.wasapbotLeadTemplate}
                    onChange={(value) => updateIntegrationDraft("wasapbotLeadTemplate", value)}
                    disabled={!canEditSettings || !integrationDraft.wasapbotLeadAutoReplyEnabled}
                    onPreview={() => openMessagePreview("Lead Auto-reply Template", integrationDraft.wasapbotLeadTemplate, "Customer WhatsApp")}
                  />
                  <TemplateBuilderField
                    label="Agent Assignment Template"
                    description="Message sent to the assigned agent. Includes customer, project, income, sector, and commitment fields."
                    value={integrationDraft.wasapbotAssignmentTemplate}
                    onChange={(value) => updateIntegrationDraft("wasapbotAssignmentTemplate", value)}
                    disabled={!canEditSettings}
                    onPreview={() => openMessagePreview("Agent Assignment Template", integrationDraft.wasapbotAssignmentTemplate, "Agent WhatsApp")}
                  />
                </div>

                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button className="btn btn-primary" type="button" disabled={savingIntegrations || !canEditSettings} onClick={saveIntegrationSettings}>
                    {savingIntegrations ? <span className="loading loading-spinner loading-sm" /> : null}
                    Save Integrations
                  </button>
                </div>
              </div>
            </section>

            <aside className="card border border-base-300 bg-base-100 shadow-sm">
              <div className="card-body">
                <Send className="text-primary" />
                <h2 className="card-title">Send Test</h2>
                <p className="text-sm text-base-content/60">Send the lead auto-reply template to one number to confirm the token and instance are working.</p>
                <label className="mt-2 grid gap-2">
                  <span className="text-sm font-medium">Test Number</span>
                  <input className="input input-bordered" value={testNumber} onChange={(event) => setTestNumber(event.target.value)} placeholder="60123456789" disabled={!canEditSettings} />
                </label>
                <button
                  type="button"
                  className="btn btn-primary mt-2"
                  onClick={sendWasapbotTest}
                  disabled={sendingTest || !canEditSettings || !integrationDraft.wasapbotEnabled || !integrationDraft.wasapbotAccessToken || !integrationDraft.wasapbotInstanceId}
                >
                  {sendingTest ? <span className="loading loading-spinner loading-sm" /> : null}
                  Send Test
                </button>
                <div className="rounded-box bg-base-200 p-3 text-xs leading-5 text-base-content/60">
                  Use full country code without +, like 60123456789 or 6584933313. Malaysia numbers starting with 0 are normalized to 60 automatically.
                </div>
              </div>
            </aside>
          </div>
        ) : activeTab === "automation" ? (
          <div id="settings-automation" className="mt-6 grid scroll-mt-28 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="card border border-base-300 bg-base-100 shadow-sm">
              <div className="card-body">
                <h2 className="card-title">Agent Rules</h2>
                <div className="space-y-3">
                  {([
                    ["Auto assign leads", Boolean(automationSettings.autoAssignLeads)],
                    ["Notify managers", Boolean(automationSettings.notifyManagers)],
                    ["Create audit note on export", Boolean(automationSettings.auditExports)],
                    ["Daily digest enabled", Boolean((settings.notifications ?? {}).dailyDigest)],
                  ] as Array<[string, boolean]>).map(([rule, enabled]) => (
                    <label className="flex items-center justify-between rounded-box bg-base-200 p-3" key={rule}>
                      <span>{rule}</span>
                      <input type="checkbox" className="toggle toggle-primary" checked={Boolean(enabled)} readOnly />
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="card border border-base-300 bg-base-100 shadow-sm">
              <div className="card-body">
                <Database className="text-primary" />
                <h2 className="card-title">Sync Status</h2>
                <p className="text-sm text-base-content/60">CRM, billing, and support systems are synchronized.</p>
                <progress className="progress progress-primary mt-2 w-full" value="88" max="100" />
              </div>
            </div>
          </div>
        ) : activeTab === "notifications" ? (
          <div id="settings-notifications" className="mt-6 grid scroll-mt-28 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <section className="card border border-base-300 bg-base-100 shadow-sm">
              <div className="card-body">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="grid size-11 place-items-center rounded-box bg-primary/15 text-primary">
                      <Bell size={22} />
                    </div>
                    <div>
                      <h2 className="card-title">Unassigned Leads Reminder</h2>
                      <p className="text-sm leading-6 text-base-content/60">
                        Send scheduled reminders when leads are waiting for assignment.
                      </p>
                    </div>
                  </div>
                  <label className="flex items-center gap-3 rounded-box border border-base-300 px-3 py-2">
                    <span className="text-sm font-medium">Enabled</span>
                    <input
                      type="checkbox"
                      className="toggle toggle-primary"
                      checked={notificationDraft.unassignedReminder.enabled}
                      onChange={(event) => updateUnassignedReminder("enabled", event.target.checked)}
                      disabled={!canEditSettings}
                    />
                  </label>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <label className="flex items-start justify-between gap-4 rounded-box border border-base-300 bg-base-200/60 p-4">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">System notification</span>
                      <span className="mt-1 block text-xs leading-5 text-base-content/60">
                        Notify admin users inside SenangLead when unassigned leads need attention.
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      className="toggle toggle-primary mt-1"
                      checked={notificationDraft.unassignedReminder.inAppEnabled}
                      onChange={(event) => updateUnassignedReminder("inAppEnabled", event.target.checked)}
                      disabled={!canEditSettings}
                    />
                  </label>
                  <label className="flex items-start justify-between gap-4 rounded-box border border-base-300 bg-base-200/60 p-4">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">WasapBot message</span>
                      <span className="mt-1 block text-xs leading-5 text-base-content/60">
                        Send the same reminder to the configured WhatsApp recipient number.
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      className="toggle toggle-primary mt-1"
                      checked={notificationDraft.unassignedReminder.wasapbotEnabled}
                      onChange={(event) => updateUnassignedReminder("wasapbotEnabled", event.target.checked)}
                      disabled={!canEditSettings}
                    />
                  </label>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <SettingField label="Recipient Number" description="Number that receives the reminder through WasapBot. Malaysia 01 numbers become 601.">
                    <input
                      className="input input-bordered"
                      value={notificationDraft.unassignedReminder.recipientNumber}
                      onChange={(event) => updateUnassignedReminder("recipientNumber", event.target.value)}
                      placeholder="60123456789"
                      disabled={!canEditSettings || !notificationDraft.unassignedReminder.wasapbotEnabled}
                    />
                  </SettingField>
                  <SettingField label="Interval" description="How often to send inside the active time window.">
                    <select
                      className="select select-bordered"
                      value={notificationDraft.unassignedReminder.intervalHours}
                      onChange={(event) => updateUnassignedReminder("intervalHours", Number(event.target.value))}
                      disabled={!canEditSettings}
                    >
                      {[1, 2, 3, 4, 6, 8, 12].map((hour) => (
                        <option key={hour} value={hour}>{hour} hour{hour > 1 ? "s" : ""}</option>
                      ))}
                    </select>
                  </SettingField>
                  <SettingField label="Start Time" description="Reminder window starts at this time.">
                    <input
                      className="input input-bordered"
                      type="time"
                      value={notificationDraft.unassignedReminder.startTime}
                      onChange={(event) => updateUnassignedReminder("startTime", event.target.value)}
                      disabled={!canEditSettings}
                    />
                  </SettingField>
                  <SettingField label="End Time" description="Reminder window ends at this time.">
                    <input
                      className="input input-bordered"
                      type="time"
                      value={notificationDraft.unassignedReminder.endTime}
                      onChange={(event) => updateUnassignedReminder("endTime", event.target.value)}
                      disabled={!canEditSettings}
                    />
                  </SettingField>
                </div>

                <div className="mt-3 rounded-box border border-base-300 bg-base-200/60 p-3">
                  <p className="text-sm font-semibold">Active Days</p>
                  <p className="text-xs leading-5 text-base-content/60">Choose the days when reminders can be sent.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {weekdayOptions.map((day) => {
                      const active = notificationDraft.unassignedReminder.days.includes(day.id);
                      return (
                        <button
                          key={day.id}
                          type="button"
                          className={`btn btn-sm ${active ? "btn-primary" : "btn-outline"}`}
                          onClick={() => toggleReminderDay(day.id)}
                          disabled={!canEditSettings}
                        >
                          {day.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-3">
                  <ReminderTemplateField
                    value={notificationDraft.unassignedReminder.template}
                    onChange={(value) => updateUnassignedReminder("template", value)}
                    disabled={!canEditSettings}
                    onPreview={() => openMessagePreview("Unassigned Leads Reminder", notificationDraft.unassignedReminder.template, notificationDraft.unassignedReminder.recipientNumber || "Admin WhatsApp")}
                  />
                </div>

                <div className="mt-3">
                  <ReminderTemplateField
                    title="Appointment Reminder Message"
                    description="WasapBot appointment reminders use this admin template and each agent's own reminder timing."
                    value={notificationDraft.appointmentReminder.template}
                    onChange={(value) => updateAppointmentReminder("template", value)}
                    disabled={!canEditSettings}
                    placeholders={appointmentReminderPlaceholders}
                    onPreview={() => openMessagePreview("Appointment Reminder Message", notificationDraft.appointmentReminder.template, "Agent WhatsApp")}
                  />
                </div>

                <div className="mt-4 flex justify-end">
                  <button className="btn btn-primary" type="button" disabled={savingNotifications || !canEditSettings} onClick={saveNotificationSettings}>
                    {savingNotifications ? <span className="loading loading-spinner loading-sm" /> : null}
                    Save Notifications
                  </button>
                </div>
              </div>
            </section>

            <aside className="card min-w-0 border border-base-300 bg-base-100 shadow-sm">
              <div className="card-body">
                <MessageCircle className="text-primary" />
                <h2 className="card-title">Reminder Channels</h2>
                <p className="text-sm leading-6 text-base-content/60">
                  System notifications go to active admin users. WasapBot messages use the configured token and instance only when that channel is enabled.
                </p>
                <div className="rounded-box bg-base-200 p-3 text-xs leading-5 text-base-content/60">
                  Configure WasapBot in the Integrations tab before enabling WhatsApp reminders. Recipient numbers starting with 01 are normalized to 601 automatically.
                </div>
              </div>
            </aside>

            <section className="card border border-base-300 bg-base-100 shadow-sm lg:col-span-2">
              <div className="card-body">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="card-title">Reminder Run Log</h2>
                    <p className="text-sm text-base-content/60">Latest 10 database-tracked reminder runs.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn btn-sm btn-primary" onClick={testReminderNow} disabled={testingReminder || !canEditSettings}>
                      {testingReminder ? <span className="loading loading-spinner loading-xs" /> : <Send size={16} />}
                      Test Send Now
                    </button>
                    <button type="button" className="btn btn-sm" onClick={refreshReminderRuns}>
                      <Clock3 size={16} />
                      Refresh
                    </button>
                  </div>
                </div>
                <div className="mt-3 overflow-x-auto">
                  <table className="table table-sm">
                    <thead>
                      <tr>
                        <th>Status</th>
                        <th>Unassigned</th>
                        <th>Channel</th>
                        <th>Sent Using</th>
                        <th>Recipient</th>
                        <th>Run Time</th>
                        <th>Message / Error</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reminderRuns.length ? reminderRuns.map((run) => (
                        <tr key={run.id}>
                          <td>
                            <span className={`badge badge-sm ${
                              run.status === "sent" ? "badge-success" : run.status === "failed" ? "badge-error" : "badge-ghost"
                            }`}>
                              {run.status}
                            </span>
                          </td>
                          <td>{run.unassignedCount}</td>
                          <td>
                            <span className="badge badge-outline badge-sm whitespace-nowrap">
                              {reminderRunChannelLabel(run)}
                            </span>
                          </td>
                          <td>
                            <span className="badge badge-primary badge-sm whitespace-nowrap">
                              {reminderRunSentUsingLabel(run)}
                            </span>
                          </td>
                          <td>
                            <div className="max-w-36">
                              <p className="truncate text-xs font-medium">{run.normalizedNumber || run.recipientNumber || "-"}</p>
                              {run.recipientNumber && run.normalizedNumber && run.recipientNumber !== run.normalizedNumber ? (
                                <p className="truncate text-[11px] text-base-content/50">from {run.recipientNumber}</p>
                              ) : null}
                            </div>
                          </td>
                          <td className="whitespace-nowrap text-xs">
                            {new Intl.DateTimeFormat(generalDraft.language, {
                              day: "2-digit",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit"
                            }).format(new Date(run.createdAt))}
                          </td>
                          <td>
                            <p className="max-w-xl truncate text-xs text-base-content/70">
                              {run.error || run.messagePreview || String(run.metadata?.reason ?? "-")}
                            </p>
                          </td>
                        </tr>
                      )) : (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-sm text-base-content/60">
                            No reminder runs yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </div>
        ) : (
          <div id={`settings-${activeTab}`} className="card mt-6 scroll-mt-28 border border-base-300 bg-base-100 shadow-sm">
            <div className="card-body">
              <h2 className="card-title capitalize">{activeTab}</h2>
              <p className="text-sm text-base-content/60">This settings section is ready for additional CRM controls.</p>
            </div>
          </div>
        )}
        </div>
      </section>
    </>
  );
}
