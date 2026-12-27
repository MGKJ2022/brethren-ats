import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Verifies the bearer token a client sent (its current Supabase session's
// access token) against Supabase Auth. Used by our own API routes
// (parse-resume, rematch) so they aren't callable by anyone who just finds
// the URL — only by someone with a real, currently-valid staff login.
export async function requireAuth(req: NextRequest): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
  const authHeader = req.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) {
    return { ok: false, status: 401, message: "Sign in required." };
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const supabase = createClient(supabaseUrl, supabaseAnonKey);

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return { ok: false, status: 401, message: "Your session has expired — please sign in again." };
  }
  return { ok: true };
}
