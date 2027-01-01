"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import PageHeader from "@/components/PageHeader";
import Avatar from "@/components/Avatar";
import Loading from "@/components/Loading";
import { useAuth } from "@/lib/auth";
import { deleteAvatar, updateProfile, uploadAvatar } from "@/lib/data";
import { me as sampleMe } from "@/lib/mock";
import { squarePhoto } from "@/lib/photo";
import { hasSupabase } from "@/lib/supabase";

// Edit photo, name, username and bio. Saved to your Supabase profile when signed in.
export default function EditProfilePage() {
  const router = useRouter();
  const { ready, session, user, refreshProfile, openLogin } = useAuth();
  const me = user ?? sampleMe;
  const [form, setForm] = useState({ displayName: me.displayName, username: me.username, bio: me.bio });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // undefined: keep the current photo; null: remove it. Nothing is uploaded until Save.
  const [photo, setPhoto] = useState<{ blob: Blob; preview: string } | null | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);
  const avatarUrl = photo ? photo.preview : photo === null ? undefined : me.avatarUrl;
  const usernameOk = /^[a-z0-9_.]{3,24}$/.test(form.username);

  // When the real profile arrives (after sign-in loads), fill the form with it.
  // Only once for each account: the profile also loads again when you come back to the tab, and
  // that must not replace what you typed.
  const [filledFor, setFilledFor] = useState(user?.id);
  if (user && user.id !== filledFor) {
    setFilledFor(user.id);
    setForm({ displayName: user.displayName, username: user.username, bio: user.bio });
  }

  const changePhoto = (next: typeof photo) => {
    if (photo) URL.revokeObjectURL(photo.preview);
    setPhoto(next);
    setError("");
  };

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const blob = await squarePhoto(file);
      changePhoto({ blob, preview: URL.createObjectURL(blob) });
    } catch (e) { setError(e instanceof Error ? e.message : "This photo can't be used."); }
  };

  const save = async () => {
    if (!usernameOk) return;
    if (!session) { router.push("/profile"); return; }
    setBusy(true); setError("");
    try {
      const uid = session.user.id;
      const uploaded = photo ? await uploadAvatar(uid, photo.blob) : null;
      try {
        await updateProfile(uid, {
          display_name: form.displayName.trim(), username: form.username, bio: form.bio.trim(),
          ...(photo !== undefined ? { avatar_url: uploaded } : {}),
        });
      } catch (e) {
        deleteAvatar(uid, uploaded).catch(() => {}); // the profile still uses the old photo
        throw e;
      }
      if (photo !== undefined) deleteAvatar(uid, user?.avatarUrl).catch(() => {});
      await refreshProfile();
      changePhoto(undefined);
      router.push("/profile");
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); } finally { setBusy(false); }
  };

  // The sample account is only for running the app without a database.
  if (hasSupabase && !user) {
    return (
      <>
        <PageHeader title="Edit profile" back />
        {!ready || session ? <Loading /> : (
          <main className="grid flex-1 place-items-center px-8 text-center">
            <div>
              <h2 className="text-lg font-bold">Log in to edit your profile</h2>
              <button onClick={() => openLogin()} className="mt-5 rounded-lg bg-coral-fill px-8 py-2.5 text-sm font-bold text-white hover:bg-coral-fill-hover">Log in</button>
            </div>
          </main>
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader title="Edit profile" back />
      <main className="no-scrollbar flex-1 overflow-y-auto px-5 py-6 lg:mx-auto lg:w-full lg:max-w-lg">
        <div className="flex flex-col items-center">
          <Avatar user={{ ...me, avatarUrl, displayName: form.displayName || me.displayName }} size={88} />
          <div className="mt-1 flex text-sm font-semibold">
            <button type="button" onClick={() => fileInput.current?.click()} disabled={busy} className="px-3 py-2 text-coral-ink disabled:opacity-40">
              {avatarUrl ? "Change photo" : "Add photo"}
            </button>
            {avatarUrl && (
              <button type="button" onClick={() => changePhoto(null)} disabled={busy} className="px-3 py-2 text-muted disabled:opacity-40">Remove</button>
            )}
          </div>
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Profile photo" className="hidden"
            onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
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
