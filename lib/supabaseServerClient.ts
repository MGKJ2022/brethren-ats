import { createClient } from "@supabase/supabase-js";

// Builds a server-side Supabase client that carries a specific user's
// access token on every request, so RLS policies requiring
// auth.role() = 'authenticated' actually see this as a logged-in user —
// instead of the 'anon' role a bare anon-key client resolves to, which
// would get silently filtered down to zero rows by those same policies.
export function supabaseAsUser(accessToken: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}
