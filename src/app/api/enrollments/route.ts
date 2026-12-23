import { normalizeEnrollmentCode } from "@/lib/enrollment-code";
import { createSupabaseRequestClient, DATABASE_MIGRATION_HINT, isRecord } from "@/lib/supabase";

export async function GET() {
  const supabase = await createSupabaseRequestClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured." }, { status: 503 });
  }
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return Response.json({ error: "Sign in to view your training." }, { status: 401 });
  }
  const { data, error } = await supabase
    .from("enrollments")
    .select("id, training_id, enrolled_at, trainings(id, slug, title, description, duration_minutes, lesson_count)")
    .eq("user_id", authData.user.id)
    .order("enrolled_at", { ascending: false });
  if (error) {
    return Response.json({ error: "We couldn't load your training enrollments." }, { status: 500 });
  }
  return Response.json({ enrollments: data });
}

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload)) {
    return Response.json({ error: "A valid enrollment request is required." }, { status: 400 });
  }
  const trainingId = typeof payload.trainingId === "string" ? payload.trainingId : "";
  const code = typeof payload.code === "string" ? normalizeEnrollmentCode(payload.code) : null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(trainingId) || !code) {
    return Response.json({ error: "Enter a valid training and registration code." }, { status: 400 });
  }
  const supabase = await createSupabaseRequestClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured. Enrollment is unavailable." }, { status: 503 });
  }
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return Response.json({ error: "Sign in before enrolling in online training." }, { status: 401 });
  }
  const { data, error } = await supabase.rpc("redeem_training_code", {
    target_training_id: trainingId,
    submitted_code: code,
  });
  if (error) {
    if (error.message.includes("ALREADY_ENROLLED")) {
      return Response.json({ error: "You are already enrolled in this training." }, { status: 409 });
    }
    if (error.message.includes("INVALID_OR_USED_CODE")) {
      return Response.json({ error: "That registration code is invalid, already used, or belongs to another training." }, { status: 400 });
    }
    if (error.message.includes("AUTHENTICATION_REQUIRED")) {
      return Response.json({ error: "Sign in before enrolling in online training." }, { status: 401 });
    }
    console.error("enrollment redeem failed:", error.code, error.message);
    if (error.message.includes("digest") || error.message.includes("does not exist") || error.code === "42883" || error.code === "42501") {
      return Response.json({ error: DATABASE_MIGRATION_HINT }, { status: 500 });
    }
    return Response.json({ error: "We couldn't complete the enrollment. Try again." }, { status: 500 });
  }
  return Response.json({ enrolled: true, enrollmentId: data }, { status: 201 });
}
