import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Read before the client starts, because it clears the address once it has signed the person in.
/** True when this page was opened from a password reset email. */
export const openedFromReset = typeof window !== "undefined" && /[#&?]type=recovery(&|$)/.test(window.location.hash);

// The browser client. It is null until both environment variables are set (in .env.local
// for Docker, and in Vercel → Settings → Environment Variables for the live site);
// until then the app runs on the sample data in lib/mock.ts.
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

/** Adds a row even while the page is closing, when a normal request would be cancelled. */
export async function insertWhileLeaving(table: string, row: object, accessToken: string | null) {
  if (!url || !key) return;
  await fetch(`${url}/rest/v1/${table}`, {
    method: "POST",
    keepalive: true,
    headers: {
      apikey: key, "Content-Type": "application/json", Prefer: "return=minimal",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(row),
  });
}

export const hasSupabase = supabase !== null;
