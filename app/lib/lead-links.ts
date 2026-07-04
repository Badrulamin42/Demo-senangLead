export function leadFocusHref(lead: {
  id?: string | null;
  fullName?: string | null;
  phone?: string | null;
  email?: string | null;
} | null | undefined) {
  if (!lead) return "/leads";

  const params = new URLSearchParams();
  if (lead.id) params.set("focusLeadId", lead.id);
  const search = lead.fullName || lead.phone || lead.email;
  if (search) params.set("search", search);

  const query = params.toString();
  return query ? `/leads?${query}` : "/leads";
}
