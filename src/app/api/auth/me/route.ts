import { createSupabaseRequestClient } from "@/lib/supabase";

export async function GET() {
  const supabase = await createSupabaseRequestClient();
  if (!supabase) {
    return Response.json({ configured: false }, { status: 503 });
  }

  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return Response.json({ user: null });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("display_name, user_id, username, email, role")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (profileError) {
    return Response.json({ error: "We couldn't load your profile." }, { status: 500 });
  }
  if (!profile) {
    return Response.json({ error: "Your learner profile is not available yet." }, { status: 404 });
  }

  return Response.json({
    user: {
      name: profile.display_name,
      userId: profile.user_id,
      username: profile.username,
      email: profile.email,
      preview: false,
      role: profile.role,
    },
  });
}

export async function PATCH(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return Response.json({ error: "A valid profile update is required." }, { status: 400 });
  }
  const name = "name" in payload && typeof payload.name === "string" ? payload.name.trim() : "";
  if (name.length < 2 || name.length > 80) {
    return Response.json({ error: "Display name must be between 2 and 80 characters." }, { status: 400 });
  }

  const supabase = await createSupabaseRequestClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured. Profile updates are unavailable." }, { status: 503 });
  }
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return Response.json({ error: "Sign in to update your profile." }, { status: 401 });
  }
  const { error } = await supabase.from("profiles").update({ display_name: name }).eq("id", userData.user.id);
  if (error) {
    return Response.json({ error: "We couldn't update your profile. Try again." }, { status: 500 });
  }
  return Response.json({ updated: true });
}
