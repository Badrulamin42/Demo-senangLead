"use client";

import type { Lead, Project } from "./api";

type MessageSettings = {
  currency: string;
  language: string;
};

export const defaultWhatsappPreMessageTemplate =
  "Hi {name}, thanks for your interest in {project}. Our team will contact you soon.";

export const leadWhatsappPlaceholders = [
  { token: "{name}", label: "Lead name" },
  { token: "{phone}", label: "Lead phone" },
  { token: "{email}", label: "Lead email" },
  { token: "{project}", label: "Project" },
  { token: "{agent}", label: "Assigned agent" },
  { token: "{value}", label: "Project value" },
  { token: "{sector}", label: "Sector" },
  { token: "{net_income}", label: "Net income" },
  { token: "{spouse_income}", label: "Spouse income" },
  { token: "{commitments}", label: "Commitments" }
] as const;

export function normalizeWhatsappLinkNumber(value?: string | null) {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0")) return `6${digits}`;
  return digits;
}

export function renderLeadWhatsappMessage(
  template: string,
  lead: Lead,
  general: MessageSettings,
  projects: Project[] = []
) {
  const project = lead.project ?? projects.find((item) => item.id === lead.projectId) ?? null;
  const projectName = project?.name ?? "your selected project";
  const agentName = lead.assignedAgent?.name ?? "our team";
  const financing = lead.metadata?.financing as Record<string, unknown> | undefined;
  const formatNumber = (value: unknown) => {
    const numeric = Number(value ?? 0);
    if (!Number.isFinite(numeric) || numeric === 0) return "";
    return new Intl.NumberFormat(general.language, { maximumFractionDigits: 2 }).format(numeric);
  };
  const replacements: Record<string, string> = {
    name: lead.fullName,
    phone: lead.phone ?? "",
    email: lead.email ?? "",
    project: projectName,
    agent: agentName,
    value: new Intl.NumberFormat(general.language, { style: "currency", currency: general.currency, maximumFractionDigits: 0 }).format(Number(project?.value || 0)),
    sector: String(financing?.sector ?? ""),
    net_income: formatNumber(financing?.netIncome),
    spouse_income: formatNumber(financing?.spouseNetIncome),
    commitments: formatNumber(financing?.commitments)
  };

  return template.replace(/\{(name|phone|email|project|agent|value|sector|net_income|spouse_income|commitments)\}/gi, (_, key: string) => replacements[key.toLowerCase()] ?? "").trim();
}

export function buildLeadWhatsappUrl(
  lead: Lead,
  template: string,
  general: MessageSettings,
  projects: Project[] = []
) {
  const number = normalizeWhatsappLinkNumber(lead.phone);
  if (!number) return "";
  const message = renderLeadWhatsappMessage(template || defaultWhatsappPreMessageTemplate, lead, general, projects);
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
