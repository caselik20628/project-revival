import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { ListState, useAction, useAdmin, useAdminQuery, when } from "@/components/admin/core";
import { COMPLAINT, COMPLAINTS_BASE, messageDraft, statusLabel, ticketLabel, type ComplaintMessage, type Ticket } from "@/lib/complaints";

type Thread = Ticket & { id: string; messages: ComplaintMessage[] };

/** One ticket as a chat. The same screen serves the writer and the admin; `admin` only decides whose messages sit on the right. */
export function ComplaintThread({ id, admin = false, back, children }: { id: string; admin?: boolean; back: () => void; children?: (thread: Thread) => ReactNode }) {
  const { call, toast, portal } = useAdmin();
  const { run, busy } = useAction();
  const queryClient = useQueryClient();
  const thread = useAdminQuery<Thread>(`${COMPLAINTS_BASE}/${id}`);
  const [text, setText] = useState("");
  const t = thread.data;
  // Opening a ticket marks it read on the server, so the lists and the unread count are refreshed.
  const loaded = t?.id;
  useEffect(() => {
    if (!loaded) return;
    const scope = portal ? "portal" : "admin";
    void queryClient.invalidateQueries({ queryKey: [scope, COMPLAINTS_BASE] });
    void queryClient.invalidateQueries({ queryKey: [scope, `${COMPLAINTS_BASE}/count`] });
  }, [loaded, portal, queryClient]);
  // A chat: new messages from the other side show up by themselves while it is open.
  const { refetch } = thread;
  useEffect(() => {
    const timer = setInterval(() => void refetch(), 12000);
    return () => clearInterval(timer);
  }, [refetch]);

  async function send() {
    const draft = messageDraft(text);
    if (!draft.ok) return toast(draft.error, "bad");
    if (await run(() => call("POST", `${COMPLAINTS_BASE}/${id}/messages`, { body: { body: draft.body } }))) setText("");
  }
  return (
    <>
      <button className="back" onClick={back}>‹ All chats</button>
      <ListState query={thread} empty={false} emptyTitle="" />
      {t ? (
        <>
          <div className="card">
            <div className="h2"><h3>{ticketLabel(t)}</h3><span className={t.status === "open" ? "tag g" : "tag s"}>{statusLabel(t.status)}</span></div>
            {children ? children(t) : <div className="note">Chat with the main admin. Only the admin reads this.</div>}
          </div>
          <div role="log" aria-label="Messages">
            {t.messages.map((m) => {
              const mine = m.from_admin === admin;
              return (
                <div key={m.id} style={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start", marginBottom: 8 }}>
                  <div className="sub" style={{ maxWidth: "86%", marginBottom: 0, ...(mine ? { borderColor: "var(--acc2)" } : {}) }}>
                    <div className="note" style={{ marginBottom: 4 }}><b>{m.from_admin ? "Admin" : admin ? "User" : "You"}</b> · {when(m.created_at)}</div>
                    <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 14 }}>{m.body}</div>
                  </div>
                </div>
              );
            })}
          </div>
          {t.status === "open" ? (
            <div className="card">
              <textarea className="tx" aria-label="Your message" style={{ height: 70 }} maxLength={COMPLAINT.bodyMax} placeholder={admin ? "Write your answer…" : "Write to the admin…"} value={text} onChange={(e) => setText(e.target.value)} />
              <button className="btn" style={{ marginTop: 8 }} disabled={busy} onClick={() => void send()}>SEND</button>
            </div>
          ) : (
            <div className="note" style={{ textAlign: "center", padding: 12 }}>{admin ? "This chat is closed as solved. Reopen it to write again." : "The admin marked this as solved and closed the chat. Start a new chat if you still need help."}</div>
          )}
        </>
      ) : null}
    </>
  );
}
