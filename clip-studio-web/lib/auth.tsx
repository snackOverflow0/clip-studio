"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { openedFromReset, supabase } from "./supabase";
import { creatorFromProfile, type ProfileRow } from "./data";
import type { Creator } from "./mock";

// Who is signed in, plus a way for any screen to open the login modal.
// Without Supabase configured, nobody is signed in and the modal explains how to connect it.

export type AuthView = "methods" | "email" | "link" | "signup" | "newPassword";

interface AuthValue {
  ready: boolean;
  session: Session | null;
  user: Creator | null;           // the signed-in profile, shaped like the sample creators
  role: "user" | "moderator" | "admin";
  modal: AuthView | null;
  openLogin: (view?: AuthView) => void;
  closeLogin: () => void;
  /** Runs `fn` when signed in; otherwise opens the login modal. */
  requireAuth: (fn: () => void) => void;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!supabase);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [modal, setModal] = useState<AuthView | null>(null);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!supabase || !s) { setProfile(null); return; }
    const { data } = await supabase
      .from("profiles")
      .select("id, username, display_name, bio, avatar_url, role")
      .eq("id", s.user.id)
      .maybeSingle();
    setProfile((data as ProfileRow | null) ?? null);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadProfile(data.session);
      setReady(true);
    });
    let resetting = openedFromReset;
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      // Supabase reports the same sign-in again each time you come back to the tab. Keeping the
      // object as it is saves every screen from loading again.
      setSession((old) => (old && s && old.access_token === s.access_token ? old : s));
      loadProfile(s);
      if (!s) return;
      // A reset link signs the person in, so ask for the new password right away.
      if (resetting || event === "PASSWORD_RECOVERY") setModal("newPassword");
      else setModal((m) => (m === "newPassword" ? m : null));
      resetting = false;
    });
    return () => data.subscription.unsubscribe();
  }, [loadProfile]);

  const value = useMemo<AuthValue>(() => ({
    ready,
    session,
    user: profile ? creatorFromProfile(profile) : null,
    role: (profile?.role as AuthValue["role"]) ?? "user",
    modal,
    openLogin: (view = "methods") => setModal(view),
    closeLogin: () => setModal(null),
    requireAuth: (fn) => (session ? fn() : setModal("methods")),
    refreshProfile: () => loadProfile(session),
    signOut: async () => {
      await supabase?.auth.signOut();
      setProfile(null);
    },
  }), [ready, session, profile, modal, loadProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
