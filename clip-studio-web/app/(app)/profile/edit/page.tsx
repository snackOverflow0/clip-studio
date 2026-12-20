"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import Avatar from "@/components/Avatar";
import { useAuth } from "@/lib/auth";
import { updateProfile } from "@/lib/data";
import { me as sampleMe } from "@/lib/mock";

// Edit name, username and bio. Saved to your Supabase profile when signed in.
export default function EditProfilePage() {
  const router = useRouter();
  const { session, user, refreshProfile } = useAuth();
  const me = user ?? sampleMe;
  const [form, setForm] = useState({ displayName: me.displayName, username: me.username, bio: me.bio });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const usernameOk = /^[a-z0-9_.]{3,24}$/.test(form.username);

  // When the real profile arrives (after sign-in loads), fill the form with it.
  const [filledFor, setFilledFor] = useState(user);
  if (user && user !== filledFor) {
    setFilledFor(user);
    setForm({ displayName: user.displayName, username: user.username, bio: user.bio });
  }

  const save = async () => {
    if (!usernameOk) return;
    if (!session) { router.push("/profile"); return; }
    setBusy(true); setError("");
    try {
      await updateProfile(session.user.id, { display_name: form.displayName.trim(), username: form.username, bio: form.bio.trim() });
      await refreshProfile();
      router.push("/profile");
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Edit profile" back />
      <main className="no-scrollbar flex-1 overflow-y-auto px-5 py-6 lg:mx-auto lg:w-full lg:max-w-lg">
        <div className="flex flex-col items-center">
          <Avatar user={{ ...me, displayName: form.displayName || me.displayName }} size={88} />
          <button className="mt-2 text-sm font-semibold text-coral-ink">Change photo</button>
        </div>
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => { e.preventDefault(); save(); }}
        >
          <Field label="Name">
            <input value={form.displayName} maxLength={40} onChange={(e) => setForm({ ...form, displayName: e.target.value })} className="input" />
          </Field>
          <Field label="Username" hint={usernameOk ? "3–24 characters: lowercase letters, numbers, _ and ." : "Use 3–24 lowercase letters, numbers, _ or ."} error={!usernameOk}>
            <input value={form.username} maxLength={24} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })} className="input" />
          </Field>
          <Field label="Bio" hint={`${form.bio.length}/160`}>
            <textarea value={form.bio} maxLength={160} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="input h-24 resize-none py-2.5" />
          </Field>
          {error && <p className="text-sm text-coral-ink">{error}</p>}
          <button type="submit" disabled={!usernameOk || busy} className="coral-gradient h-11 w-full rounded-full text-sm font-semibold text-white disabled:opacity-40">Save</button>
        </form>
      </main>
    </>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold text-muted">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className={`mt-1 block text-xs ${error ? "text-coral-ink" : "text-muted"}`}>{hint}</span>}
    </label>
  );
}
