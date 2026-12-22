import { createSupabaseRequestClient } from "@/lib/supabase";

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return Response.json({ error: "A valid password update is required." }, { status: 400 });
  }
  const password = "password" in payload && typeof payload.password === "string" ? payload.password : "";
  if (password.length < 8 || password.length > 128) {
    return Response.json({ error: "Password must be between 8 and 128 characters." }, { status: 400 });
  }

  const supabase = await createSupabaseRequestClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured. Password updates are unavailable." }, { status: 503 });
  }
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return Response.json({ error: "Sign in to change your password." }, { status: 401 });
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return Response.json({ error: "We couldn't update your password. Try again." }, { status: 400 });
  }
  return Response.json({ updated: true });
}
