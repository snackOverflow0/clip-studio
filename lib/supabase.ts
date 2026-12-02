import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// The browser client. It is null until both environment variables are set (in .env.local
// for Docker, and in Vercel → Settings → Environment Variables for the live site);
// until then the app runs on the sample data in lib/mock.ts.
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

export const hasSupabase = supabase !== null;
