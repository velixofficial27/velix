import { createSupabaseRequestClient, createSupabaseServiceClient, isRecord } from "@/lib/supabase";

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (!isRecord(payload)) {
    return Response.json({ error: "A valid sign-in request is required." }, { status: 400 });
  }

  const identity = typeof payload.identity === "string" ? payload.identity.trim() : "";
  const password = typeof payload.password === "string" ? payload.password : "";
  const remember = payload.remember === true;
  const adminOnly = payload.admin === true;
  if (!identity || !password || identity.length > 254 || password.length > 128) {
    return Response.json({ error: "Enter your email or user ID and password." }, { status: 400 });
  }

  const supabase = await createSupabaseRequestClient(remember);
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured. Sign-in is unavailable." }, { status: 503 });
  }

  let email = identity.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    if (!/^[A-Za-z0-9-]{3,30}$/.test(identity)) {
      return Response.json({ error: "Enter a valid email address or user ID." }, { status: 400 });
    }
    const serviceClient = createSupabaseServiceClient();
    if (!serviceClient) {
      return Response.json({ error: "User ID sign-in requires the server-side Supabase service key." }, { status: 503 });
    }
    const { data: profile, error: lookupError } = await serviceClient
      .from("profiles")
      .select("email")
      .eq("user_id", identity)
      .maybeSingle();

    if (lookupError || !profile?.email) {
      return Response.json({ error: "The sign-in details were not recognized." }, { status: 401 });
    }
    email = profile.email;
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return Response.json({ error: "The sign-in details were not recognized. Check them and try again." }, { status: 401 });
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    await supabase.auth.signOut();
    return Response.json({ error: "We couldn't load your learner profile. Try signing in again." }, { status: 500 });
  }
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("display_name, user_id, role")
    .eq("id", userData.user.id)
    .maybeSingle();
  if (profileError || !profile) {
    await supabase.auth.signOut();
    return Response.json({ error: "We couldn't load your learner profile. Try signing in again." }, { status: 500 });
  }
  if (adminOnly && !["owner", "admin", "editor"].includes(profile.role)) {
    await supabase.auth.signOut();
    return Response.json({ error: "This account doesn't have access to the admin workspace." }, { status: 403 });
  }

  return Response.json({
    signedIn: true,
    user: { name: profile.display_name, userId: profile.user_id, role: profile.role },
  });
}
