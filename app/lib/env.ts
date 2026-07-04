"use client";

const defaultApiUrl = "http://localhost:4000/api/v1";

export function getApiBaseUrl() {
  const rawValue = process.env.NEXT_PUBLIC_API_URL?.trim() || defaultApiUrl;
  return rawValue.replace(/\/+$/, "");
}

function getRealtimeBaseUrl() {
  const rawValue = process.env.NEXT_PUBLIC_WS_URL?.trim() || getApiBaseUrl();
  const socketUrl = new URL(rawValue.replace(/\/+$/, ""));
  socketUrl.protocol = socketUrl.protocol === "https:" || socketUrl.protocol === "wss:" ? "wss:" : "ws:";
  return socketUrl;
}

export function getLeadRealtimeUrl(ticket: string) {
  const socketUrl = getRealtimeBaseUrl();
  socketUrl.pathname = `${socketUrl.pathname.replace(/\/+$/, "")}/live/leads`;
  socketUrl.search = new URLSearchParams({ ticket }).toString();
  return socketUrl.toString();
}

export function getNotificationRealtimeUrl(ticket: string) {
  const socketUrl = getRealtimeBaseUrl();
  socketUrl.pathname = `${socketUrl.pathname.replace(/\/+$/, "")}/live/notifications`;
  socketUrl.search = new URLSearchParams({ ticket }).toString();
  return socketUrl.toString();
}
