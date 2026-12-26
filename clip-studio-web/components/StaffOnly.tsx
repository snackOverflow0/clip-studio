"use client";

import type { ReactNode } from "react";
import Loading from "./Loading";
import PageHeader from "./PageHeader";
import { useAuth } from "@/lib/auth";
import type { Role } from "@/lib/data";
import { hasSupabase } from "@/lib/supabase";

// Shows a staff page only to the roles that can use it. This is for tidiness: the database
// checks the role again on every read and decision. Sample mode has no accounts, so it is open.
export default function StaffOnly({ roles, title, children }: { roles: Role[]; title: string; children: ReactNode }) {
  const { ready, session, user, role } = useAuth();
  if (!hasSupabase || roles.includes(role)) return children;
  return (
    <>
      <PageHeader title={title} back />
      {!ready || (session && !user) ? <Loading /> : (
        <main className="flex-1 px-8 py-16 text-center">
          <p className="font-semibold">This page is for Clip Studio staff</p>
          <p className="mt-1 text-sm text-muted">{session ? "Your account doesn't have access to it." : "Log in with a staff account to open it."}</p>
        </main>
      )}
    </>
  );
}
