import { useEffect, useState } from "react";
import { Modal, useAdmin } from "./core";

type CostChange = { label: string; from: number; to: number };
// up / down / changes come from a server that compares the supplier's cost with the cost saved at the last Load; an older server sends none.
type ParentItem = { name: string; plans: number; loaded: boolean; off: boolean; up?: number; down?: number; changes?: CostChange[] };
const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
/** Products whose supplier cost went up since the last Load come first; the rest keep their order. */
export function risenFirst<T extends { up?: number }>(items: T[]): T[] {
  return [...items.filter((p) => (p.up ?? 0) > 0), ...items.filter((p) => !((p.up ?? 0) > 0))];
}
type Synced = { created: number; updated: number; total: number };

/** What the admin is told after a Load from the parent shop. */
export function parentLoadedText(products: number, r: Synced) {
  return `${products} product${products === 1 ? "" : "s"} loaded · ${r.created} new plan${r.created === 1 ? "" : "s"}, ${r.updated} updated`;
}

/** Admin → Sources: every product a supplier offers (the Parent Admin Shop unless `base` names another); only the ticked ones are loaded, the rest stay as they are. */
export function ParentLoadBox({ onDone, base = "/sources/upstream", shop = "parent shop" }: { onDone: () => void; base?: string; shop?: string }) {
  const { call, closeModal, toast } = useAdmin();
  const [items, setItems] = useState<ParentItem[] | null>(null);
  const [problem, setProblem] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const list = await call<{ products: ParentItem[] }>("GET", `${base}/catalog`);
        if (live) setItems(risenFirst(list.products));
      } catch (error) {
        // A server without this feature yet answers 404.
        const old = (error as { status?: number } | null)?.status === 404;
        if (live) setProblem(old ? "Your Railway server doesn't have this feature yet. Redeploy it on Railway, then open Load again." : error instanceof Error ? error.message : `Could not read the ${shop}'s products`);
      }
    })();
    return () => { live = false; };
  }, [call, base, shop]);
  const title = <>📦 Load products</>;
  if (problem) return <Modal title={title}><div className="note" style={{ color: "#fca5a5", marginBottom: 12 }}>{problem}</div><button className="btn ghost sm" onClick={closeModal}>Close</button></Modal>;
  if (!items) return <Modal title={title}>Loading…</Modal>;
  const term = search.trim().toLowerCase();
  const shown = items.filter((p) => !term || p.name.toLowerCase().includes(term));
  const allOn = shown.length > 0 && shown.every((p) => picked.has(p.name));
  const flip = (name: string) => { const next = new Set(picked); if (next.has(name)) next.delete(name); else next.add(name); setPicked(next); };
  const risen = items.filter((p) => (p.up ?? 0) > 0);
  const pickRisen = () => { const next = new Set(picked); for (const p of risen) next.add(p.name); setPicked(next); };
  const flipAll = () => { const next = new Set(picked); for (const p of shown) { if (allOn) next.delete(p.name); else next.add(p.name); } setPicked(next); };
  async function load() {
    setBusy(true);
    try {
      const r = await call<Synced>("POST", `${base}/sync`, { body: { names: [...picked] } });
      toast(parentLoadedText(picked.size, r), "ok");
      onDone();
      closeModal();
    } catch (error) { toast(error instanceof Error ? error.message : "Failed", "bad"); setBusy(false); }
  }
  return <Modal title={title}>
    <div className="note" style={{ marginBottom: 8 }}>Tick the products to load, or choose Select all. Only the ticked products are added or get new prices; every other product stays as it is.</div>
    {risen.length ? <div className="note" data-testid="price-risen" style={{ marginBottom: 8, padding: 8, border: "1px solid rgba(248,113,113,.45)", borderRadius: 8, color: "#fca5a5" }}>
      🔺 {risen.length} product{risen.length === 1 ? "" : "s"} in your shop cost{risen.length === 1 ? "s" : ""} more at the {shop} now. Loading one replaces its cost and sets its selling prices again from your margins.
      <button type="button" className="btn ghost sm" style={{ display: "block", marginTop: 6 }} onClick={pickRisen}>SELECT PRICE INCREASED ({risen.length})</button></div> : null}
    <input className="tx" placeholder="Search products" aria-label="Search products to load" autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} />
    <label className="sw" style={{ cursor: "pointer", marginTop: 6 }}><b>Select all{term ? " shown" : ""} ({shown.length})</b>
      <input type="checkbox" aria-label="Select all" style={{ width: 20, height: 20, flex: "none" }} checked={allOn} disabled={!shown.length} onChange={flipAll} /></label>
    <div style={{ maxHeight: "46vh", overflow: "auto" }}>{items.length ? shown.length ? shown.map((p) => <label className="sw" style={{ cursor: "pointer" }} key={p.name}>
      <span style={{ minWidth: 0, overflowWrap: "anywhere" }}><b style={{ fontSize: 13 }}>{p.name}</b>
        <span className="note" style={{ display: "block" }}>{p.plans} plan{p.plans === 1 ? "" : "s"}{p.loaded ? " · already in your shop" : " · new"}{p.off ? " · under maintenance" : ""}</span>
        {(p.changes ?? []).slice(0, 4).map((c) => <span key={c.label} style={{ display: "block", fontSize: 12, color: c.to > c.from ? "#fca5a5" : "#86efac" }}>{c.to > c.from ? "🔺" : "🔻"} {c.label}: cost {usd(c.from)} → {usd(c.to)}</span>)}
        {(p.up ?? 0) + (p.down ?? 0) > 4 ? <span className="note" style={{ display: "block" }}>+{(p.up ?? 0) + (p.down ?? 0) - 4} more plans changed</span> : null}</span>
      <input type="checkbox" aria-label={p.name} style={{ width: 20, height: 20, flex: "none" }} checked={picked.has(p.name)} onChange={() => flip(p.name)} /></label>)
      : <div className="note">No product found. Try a different word.</div> : <div className="note">The {shop} has no products right now.</div>}</div>
    <div className="note" style={{ margin: "8px 0" }}>{picked.size} of {items.length} selected</div>
    <div className="row"><button className="btn ghost sm" disabled={busy} onClick={closeModal}>Cancel</button>
      <button className="btn sm" disabled={busy || !picked.size} onClick={() => void load()}>{busy ? "Loading…" : `LOAD ${picked.size || ""} PRODUCT${picked.size === 1 ? "" : "S"}`}</button></div>
  </Modal>;
}
