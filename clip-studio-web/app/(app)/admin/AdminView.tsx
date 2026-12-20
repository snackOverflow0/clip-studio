"use client";

import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import Avatar from "@/components/Avatar";
import { SearchIcon } from "@/components/icons";
import { creators } from "@/lib/mock";
import { EFFECTS, type Effect } from "@/lib/effects";
import { compact } from "@/lib/format";

type Role = "user" | "moderator" | "admin";
type Tab = "accounts" | "effects";
interface CatalogEffect extends Effect { active: boolean; web: boolean; mobile: boolean; fallback: "overlay" | "color_grade" | "none" }

// Administration (behind the scenes): accounts and roles, and the AR effect catalog.
export default function AdminView() {
  const [tab, setTab] = useState<Tab>("accounts");
  const [q, setQ] = useState("");
  const [roles, setRoles] = useState<Record<string, Role>>({ u1: "admin", u6: "moderator" });
  const [suspended, setSuspended] = useState<Record<string, boolean>>({});
  const [catalog, setCatalog] = useState<CatalogEffect[]>(
    EFFECTS.filter((e) => e.slug !== "none").map((e) => ({ ...e, active: true, web: true, mobile: true, fallback: e.kind === "face_filter" ? "overlay" : "color_grade" }))
  );
  const [form, setForm] = useState({ name: "", kind: "face_filter" as Effect["kind"], sticker: "✨" });

  const list = creators.filter((u) => !q || u.username.includes(q.toLowerCase()) || u.displayName.toLowerCase().includes(q.toLowerCase()));
  const patch = (slug: string, p: Partial<CatalogEffect>) => setCatalog((c) => c.map((e) => (e.slug === slug ? { ...e, ...p } : e)));

  const addEffect = () => {
    const name = form.name.trim();
    if (!name) return;
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (catalog.some((e) => e.slug === slug)) return;
    setCatalog((c) => [...c, {
      slug, name, kind: form.kind, sticker: form.kind === "face_filter" ? form.sticker : undefined, anchor: "eyes",
      swatch: "#ff5b64", active: true, web: true, mobile: true, fallback: form.kind === "face_filter" ? "overlay" : "color_grade",
    }]);
    setForm({ name: "", kind: "face_filter", sticker: "✨" });
  };

  return (
    <>
      <PageHeader title="Admin" back />
      <div className="flex shrink-0 gap-2 px-4 py-3">
        {([["accounts", "Accounts and roles"], ["effects", "AR effect catalog"]] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${tab === id ? "bg-fg text-bg" : "bg-surface text-muted"}`}>{label}</button>
        ))}
      </div>

      <main className="no-scrollbar flex-1 overflow-y-auto lg:mx-auto lg:w-full lg:max-w-3xl px-4 pb-6">
        {tab === "accounts" && (
          <>
            <label className="flex h-10 items-center gap-2 rounded-full bg-surface px-4">
              <SearchIcon width={16} height={16} className="text-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search accounts" aria-label="Search accounts" className="flex-1 bg-transparent text-sm outline-none" />
            </label>
            <ul className="mt-3 divide-y divide-line rounded-2xl bg-surface">
              {list.map((u) => {
                const role = roles[u.id] ?? "user";
                const off = !!suspended[u.id];
                return (
                  <li key={u.id} className="flex items-center gap-3 p-3">
                    <Avatar user={u} size={38} />
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-sm font-semibold ${off ? "line-through opacity-60" : ""}`}>@{u.username}</p>
                      <p className="text-xs text-muted">{compact(u.followers)} followers{off ? " · suspended" : ""}</p>
                    </div>
                    <select value={role} onChange={(e) => setRoles((r) => ({ ...r, [u.id]: e.target.value as Role }))} aria-label={`Role for ${u.username}`}
                      className="h-8 rounded-lg bg-bg px-2 text-xs font-semibold outline-none">
                      <option value="user">User</option>
                      <option value="moderator">Moderator</option>
                      <option value="admin">Admin</option>
                    </select>
                    <button onClick={() => setSuspended((s) => ({ ...s, [u.id]: !off }))}
                      className={`h-8 rounded-lg px-2.5 text-xs font-semibold ${off ? "bg-emerald-500/15 text-emerald-500" : "bg-coral/15 text-coral-ink"}`}>
                      {off ? "Restore" : "Suspend"}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-center text-[11px] text-muted">Suspended accounts can&apos;t publish. Only admins can change roles (enforced by the database).</p>
          </>
        )}

        {tab === "effects" && (
          <>
            <ul className="space-y-2">
              {catalog.map((e) => (
                <li key={e.slug} className={`rounded-2xl bg-surface p-3 ${e.active ? "" : "opacity-60"}`}>
                  <div className="flex items-center gap-3">
                    <span className="grid size-11 place-items-center rounded-xl text-xl" style={{ background: e.swatch }}>{e.sticker ?? (e.overlay === "sparkles" ? "✨" : "")}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{e.name}</p>
                      <p className="text-xs text-muted">{e.kind.replace("_", " ")} · fallback: {e.fallback.replace("_", " ")}</p>
                    </div>
                    <button onClick={() => patch(e.slug, { active: !e.active })}
                      className={`h-8 rounded-lg px-2.5 text-xs font-semibold ${e.active ? "bg-emerald-500/15 text-emerald-500" : "bg-bg text-muted"}`}>
                      {e.active ? "Active" : "Disabled"}
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    <Chip on={e.web} onClick={() => patch(e.slug, { web: !e.web })}>2D on web</Chip>
                    <Chip on={e.mobile} onClick={() => patch(e.slug, { mobile: !e.mobile })}>Live AR on mobile</Chip>
                    <select value={e.fallback} onChange={(ev) => patch(e.slug, { fallback: ev.target.value as CatalogEffect["fallback"] })} aria-label={`Fallback for ${e.name}`}
                      className="h-7 rounded-full bg-bg px-2 text-xs outline-none">
                      <option value="overlay">Fallback: overlay</option>
                      <option value="color_grade">Fallback: color grade</option>
                      <option value="none">No fallback</option>
                    </select>
                  </div>
                </li>
              ))}
            </ul>

            <form onSubmit={(ev) => { ev.preventDefault(); addEffect(); }} className="mt-4 rounded-2xl bg-surface p-4">
              <p className="text-sm font-semibold">Add an effect</p>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={30} placeholder="Effect name" className="input mt-2 bg-bg" />
              <div className="mt-2 flex gap-2">
                <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as Effect["kind"] })} aria-label="Effect type" className="input flex-1 bg-bg">
                  <option value="face_filter">Face filter (AR)</option>
                  <option value="overlay">Overlay</option>
                  <option value="color_grade">Color grade</option>
                </select>
                {form.kind === "face_filter" && (
                  <input value={form.sticker} onChange={(e) => setForm({ ...form, sticker: e.target.value.slice(0, 4) })} aria-label="Sticker emoji" className="input w-16 bg-bg text-center text-lg" />
                )}
              </div>
              <button type="submit" disabled={!form.name.trim()} className="coral-gradient mt-3 h-10 w-full rounded-full text-sm font-semibold text-white disabled:opacity-40">Add to catalog</button>
            </form>
          </>
        )}
      </main>
    </>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`rounded-full px-2.5 py-1 font-medium ${on ? "bg-coral/15 text-coral-ink" : "bg-bg text-muted line-through"}`}>{children}</button>
  );
}
