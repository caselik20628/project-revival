import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { COMPLAINT } from "./complaints";
import { forgetGuestTicket, readGuestTicket, sendGuestMessage, startGuestTicket } from "./guest-ticket.server";

const body = z.string().trim().min(1).max(COMPLAINT.bodyMax);
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("read") }),
  z.object({ action: z.literal("forget") }),
  z.object({ action: z.literal("send"), body }),
  z.object({
    action: z.literal("start"), body,
    name: z.string().trim().min(COMPLAINT.nameMin).max(COMPLAINT.nameMax),
    telegram: z.string().trim().min(COMPLAINT.telegramMin).max(COMPLAINT.telegramMax),
    phone: z.string().trim().min(COMPLAINT.phoneMin).max(COMPLAINT.phoneMax),
  }),
]);

// The sign-in page's complaint chat. Open to visitors who are not signed in: it only ever returns the one ticket
// whose secret this browser's cookie holds, and the API server limits how often a chat can be started.
export const guestChat = createServerFn({ method: "POST" })
  .inputValidator((data) => input.parse(data))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (data.action === "read") return readGuestTicket();
    if (data.action === "forget") return forgetGuestTicket();
    if (data.action === "send") return sendGuestMessage(data.body);
    return startGuestTicket({ name: data.name, telegram: data.telegram, phone: data.phone, body: data.body });
  });
