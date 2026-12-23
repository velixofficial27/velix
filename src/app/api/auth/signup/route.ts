import { createSupabaseRequestClient, createSupabaseServiceClient } from "@/lib/supabase";

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return Response.json({ error: "A valid account request is required." }, { status: 400 });
  }

  const body = payload as Record<string, unknown>;
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const userId = typeof body.userId === "string" ? body.userId.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!/^[a-z][a-z0-9_]{2,29}$/.test(username)) {
    return Response.json({ error: "Username must be 3–30 English letters, numbers, or underscores." }, { status: 400 });
  }
  if (!/^\d{4,12}$/.test(userId)) {
    return Response.json({ error: "User ID must contain 4–12 digits." }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (password.length < 8 || password.length > 128) {
    return Response.json({ error: "Password must be between 8 and 128 characters." }, { status: 400 });
  }

  const supabase = await createSupabaseRequestClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured. Account creation is unavailable." }, { status: 503 });
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { username, user_id: userId, display_name: username } },
  });

  if (error) {
    if (error.code === "user_already_exists" || error.code === "email_exists") {
      return Response.json({ error: "An account with that email already exists. Sign in or use another address." }, { status: 409 });
    }
    return Response.json({ error: "We couldn't create the account. Check the email and user ID, then try again." }, { status: 400 });
  }

  if (data.user) {
    const serviceClient = createSupabaseServiceClient();
    if (serviceClient) {
      const { data: invite } = await serviceClient
        .from("admin_invites")
        .select("id, role")
        .eq("email", email)
        .is("accepted_at", null)
        .maybeSingle();
      if (invite) {
        const { error: roleError } = await serviceClient.from("profiles").update({ role: invite.role }).eq("id", data.user.id);
        if (!roleError) {
          await serviceClient.from("admin_invites").update({ accepted_at: new Date().toISOString() }).eq("id", invite.id);
        }
      }
    }
  }

  return Response.json({
    created: true,
    emailConfirmationRequired: !data.session,
    message: data.session
      ? "Your account is ready."
      : "Check your email to confirm the account before signing in.",
  }, { status: 201 });
}
