// Complaint chat for a visitor who is not signed in. The ticket's secret lives only in an encrypted HTTP-only cookie,
// so it never reaches browser code; the owner's API server recognises the visitor by it.
import { useSession } from "@tanstack/react-start/server";
import { backendFetch } from "./admin-backend.server";
import type { GuestStart, GuestTicket } from "./complaints";

export type GuestChatResult = { ok: true; ticket: GuestTicket | null } | { ok: false; error: string };
const TICKET_DAYS = 60;
const ticketSession = () =>
  useSession<{ token?: string }>({
    password: process.env["SESSION_SECRET"]!,
    name: "admin-shops-ticket",
    maxAge: 60 * 60 * 24 * TICKET_DAYS,
    // Same reasoning as the sign-in cookie: the Lovable preview runs inside a frame and needs "none".
    cookie: { httpOnly: true, secure: true, sameSite: process.env["VERCEL"] ? ("lax" as const) : ("none" as const), path: "/" },
  });
const BASE = "/api/public/complaints";
const OFFLINE: GuestChatResult = { ok: false, error: "Complaints are not available right now. Please try again later." };

export async function readGuestTicket(): Promise<GuestChatResult> {
  if (!process.env["SESSION_SECRET"]) return OFFLINE;
  const session = await ticketSession();
  const token = session.data.token;
  if (!token) return { ok: true, ticket: null };
  const result = await backendFetch(`${BASE}/read`, { method: "POST", body: { token } });
  if (result.ok) return { ok: true, ticket: JSON.parse(result.json) as GuestTicket };
  // The ticket no longer exists: forget it so a new chat can start.
  if (result.status === 404) { await session.clear(); return { ok: true, ticket: null }; }
  return { ok: false, error: result.error };
}
export async function startGuestTicket(input: GuestStart): Promise<GuestChatResult> {
  if (!process.env["SESSION_SECRET"]) return OFFLINE;
  const result = await backendFetch(`${BASE}/start`, { method: "POST", body: input });
  // An older server does not know complaints yet.
  if (!result.ok) return result.status === 404 ? OFFLINE : { ok: false, error: result.error };
  const session = await ticketSession();
  await session.update({ token: (JSON.parse(result.json) as { token: string }).token });
  return readGuestTicket();
}
export async function sendGuestMessage(body: string): Promise<GuestChatResult> {
  if (!process.env["SESSION_SECRET"]) return OFFLINE;
  const token = (await ticketSession()).data.token;
  if (!token) return { ok: false, error: "Start a chat first." };
  const result = await backendFetch(`${BASE}/send`, { method: "POST", body: { token, body } });
  if (!result.ok && result.status !== 409) return { ok: false, error: result.error };
  return readGuestTicket();   // 409 = the admin closed it meanwhile; the fresh ticket shows that
}
/** Leaves a solved ticket behind so a new chat can start. */
export async function forgetGuestTicket(): Promise<GuestChatResult> {
  if (!process.env["SESSION_SECRET"]) return OFFLINE;
  await (await ticketSession()).clear();
  return { ok: true, ticket: null };
}
