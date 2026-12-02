import type { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";

export function getBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get("authorization");
  if (!auth) return null;
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  const token = match?.[1]?.trim();
  return token || null;
}

export type AuthenticatedUser = { id: string; email: string | null };

/** Resolve the user only after Supabase verifies the JWT signature. */
export async function getAuthenticatedUser(req: NextRequest): Promise<AuthenticatedUser | null> {
  const token = getBearerToken(req);
  if (!token) return null;
  const url = process.env.SUPABASE_URL?.trim();
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !publishableKey) return null;
  try {
    const supabase = createClient(url, publishableKey);
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user?.id) return null;
    return { id: user.id, email: user.email?.trim() ?? null };
  } catch {
    return null;
  }
}
