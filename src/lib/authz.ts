import { createSupabaseRequestClient } from "@/lib/supabase";

type AdminSession = {
  ok: true;
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseRequestClient>>>;
  userId: string;
  role: string;
};

type FailedAdminSession = { ok: false; response: Response };

export async function requireAdminSession(): Promise<AdminSession | FailedAdminSession> {
  const supabase = await createSupabaseRequestClient();
  if (!supabase) {
    return { ok: false, response: Response.json({ error: "Supabase is not configured." }, { status: 503 }) };
  }
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return { ok: false, response: Response.json({ error: "Sign in with an admin account." }, { status: 401 }) };
  }
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (profileError) {
    return { ok: false, response: Response.json({ error: "We couldn't verify your administrator permissions." }, { status: 500 }) };
  }
  if (!profile || !["owner", "admin", "editor"].includes(profile.role)) {
    return { ok: false, response: Response.json({ error: "You don't have permission to manage this content." }, { status: 403 }) };
  }
  return { ok: true, supabase, userId: authData.user.id, role: profile.role };
}

export async function requireOwnerSession(): Promise<AdminSession | FailedAdminSession> {
  const session = await requireAdminSession();
  if (!session.ok) return session;
  if (session.role !== "owner") {
    return { ok: false, response: Response.json({ error: "Only the organization owner can manage administrator access." }, { status: 403 }) };
  }
  return session;
}
