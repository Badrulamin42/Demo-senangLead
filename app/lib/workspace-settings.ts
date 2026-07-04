"use client";

import { useEffect, useState } from "react";
import { api, getStoredUser, storeUser } from "./api";

export type GeneralSettings = {
  workspaceName: string;
  region: string;
  theme: string;
  language: string;
  timezone: string;
  currency: string;
  dateFormat: string;
  timeFormat: string;
  weekStartsOn: string;
  fiscalYearStart: string;
  fontStyle: string;
  density: string;
  defaultLandingPage: string;
  recordsPerPage: number;
};

export const defaultGeneralSettings: GeneralSettings = {
  workspaceName: "SenangLead",
  region: "Malaysia",
  theme: "nexus",
  language: "en-MY",
  timezone: "Asia/Kuala_Lumpur",
  currency: "MYR",
  dateFormat: "DD/MM/YYYY",
  timeFormat: "24h",
  weekStartsOn: "Monday",
  fiscalYearStart: "January",
  fontStyle: "system",
  density: "comfortable",
  defaultLandingPage: "/dashboard",
  recordsPerPage: 25
};

const GENERAL_KEY = "senanglead-general-settings";

export function mergeGeneralSettings(value: Record<string, unknown> | undefined | null): GeneralSettings {
  return {
    ...defaultGeneralSettings,
    ...(value ?? {}),
    recordsPerPage: Number(value?.recordsPerPage ?? defaultGeneralSettings.recordsPerPage)
  };
}

export function readStoredGeneralSettings() {
  if (typeof window === "undefined") return defaultGeneralSettings;
  const raw = window.localStorage.getItem(GENERAL_KEY);
  if (!raw) return defaultGeneralSettings;
  try {
    return mergeGeneralSettings(JSON.parse(raw));
  } catch {
    return defaultGeneralSettings;
  }
}

export function persistGeneralSettings(general: GeneralSettings) {
  window.localStorage.setItem(GENERAL_KEY, JSON.stringify(general));
  window.localStorage.setItem("nexus-theme", general.theme);
  window.localStorage.setItem("nexus-font-style", general.fontStyle);
  window.localStorage.setItem("nexus-density", general.density);
  document.documentElement.setAttribute("data-theme", general.theme);
  document.body.setAttribute("data-theme", general.theme);
  document.documentElement.setAttribute("data-font-style", general.fontStyle);
  document.documentElement.setAttribute("data-density", general.density);
  document.cookie = `nexus-theme=${encodeURIComponent(general.theme)}; path=/; max-age=31536000; SameSite=Lax`;
  document.cookie = `nexus-font-style=${encodeURIComponent(general.fontStyle)}; path=/; max-age=31536000; SameSite=Lax`;
  document.cookie = `nexus-density=${encodeURIComponent(general.density)}; path=/; max-age=31536000; SameSite=Lax`;
  window.dispatchEvent(new CustomEvent("workspace-settings-changed", { detail: general }));
}

export function persistUserThemePreference(theme: string) {
  const next = { ...readStoredGeneralSettings(), theme };
  persistGeneralSettings(next);
}

export function useWorkspaceSettings() {
  const [general, setGeneral] = useState<GeneralSettings>(defaultGeneralSettings);

  useEffect(() => {
    const stored = readStoredGeneralSettings();
    setGeneral(stored);
    Promise.all([api.settings(), api.me().catch(() => getStoredUser())])
      .then(([settings, user]) => {
        if (user) storeUser(user);
        const workspaceGeneral = mergeGeneralSettings(settings.general);
        const next = mergeGeneralSettings({
          ...workspaceGeneral,
          theme: user?.preferences?.theme ?? workspaceGeneral.theme
        });
        persistGeneralSettings(next);
        setGeneral(next);
      })
      .catch(() => undefined);

    function handleChange(event: Event) {
      setGeneral((event as CustomEvent<GeneralSettings>).detail ?? readStoredGeneralSettings());
    }

    window.addEventListener("workspace-settings-changed", handleChange);
    return () => window.removeEventListener("workspace-settings-changed", handleChange);
  }, []);

  return general;
}

export function formatMoney(value: number | string, general: GeneralSettings) {
  return new Intl.NumberFormat(general.language, {
    style: "currency",
    currency: general.currency,
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

export function formatCompactMoney(value: number | string, general: GeneralSettings) {
  const amount = Number(value || 0);
  const prefix = general.currency === "MYR" ? "RM" : general.currency;
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}${prefix} ${(abs / 1_000_000_000).toFixed(abs >= 10_000_000_000 ? 0 : 1).replace(/\.0$/, "")}B`;
  if (abs >= 1_000_000) return `${sign}${prefix} ${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1).replace(/\.0$/, "")}M`;
  if (abs >= 1_000) return `${sign}${prefix} ${(abs / 1_000).toFixed(abs >= 10_000 ? 0 : 1).replace(/\.0$/, "")}K`;
  return `${sign}${prefix} ${Math.round(abs)}`;
}

export function formatWorkspaceDate(value: string | Date, general: GeneralSettings) {
  const date = typeof value === "string" ? new Date(value) : value;
  const base: Intl.DateTimeFormatOptions = {
    timeZone: general.timezone,
    year: "numeric",
    month: general.dateFormat === "DD MMM YYYY" ? "short" : "2-digit",
    day: "2-digit"
  };
  if (general.dateFormat === "YYYY-MM-DD") {
    return new Intl.DateTimeFormat("en-CA", base).format(date);
  }
  return new Intl.DateTimeFormat(general.language, base).format(date);
}

export function formatWorkspaceDateTime(value: string | Date, general: GeneralSettings) {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat(general.language, {
    timeZone: general.timezone,
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: general.timeFormat === "12h"
  }).format(date);
}
