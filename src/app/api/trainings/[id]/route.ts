import { DeleteObjectsCommand } from "@aws-sdk/client-s3";
import { requireAdminSession } from "@/lib/authz";
import { getR2Client } from "@/lib/r2";
import { createSupabaseRequestClient, DATABASE_MIGRATION_HINT, isRecord, isSchemaMismatchError } from "@/lib/supabase";

type TrainingRouteContext = { params: Promise<{ id: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const trainingColumns = "id, slug, kind, title, category, description, duration_minutes, lesson_count, registration_url, contact_phone";

export async function GET(_request: Request, context: TrainingRouteContext) {
  const { id } = await context.params;
  if (!uuidPattern.test(id)) {
    return Response.json({ error: "This training was not found." }, { status: 404 });
  }
  const supabase = await createSupabaseRequestClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const { data: training, error: trainingError } = await supabase
    .from("trainings")
    .select(trainingColumns)
    .eq("id", id)
    .maybeSingle();
  if (trainingError) {
    return Response.json({ error: "We couldn't load this training." }, { status: 500 });
  }
  if (!training) {
    return Response.json({ error: "This training was not found." }, { status: 404 });
  }

  const { data: authData } = await supabase.auth.getUser();
  const userId = authData.user?.id ?? null;
  if (!userId) {
    return Response.json({ training, enrolled: false });
  }

  const { data: enrollment, error: enrollmentError } = await supabase
    .from("enrollments")
    .select("id")
    .eq("user_id", userId)
    .eq("training_id", id)
    .maybeSingle();
  if (enrollmentError) {
    return Response.json({ error: "We couldn't verify your enrollment." }, { status: 500 });
  }
  if (!enrollment) {
    return Response.json({ training, enrolled: false });
  }

  const [videos, resources, progress] = await Promise.all([
    supabase
      .from("training_videos")
      .select("id, title, object_key, display_order, duration_seconds")
      .eq("training_id", id)
      .order("display_order", { ascending: true }),
    supabase
      .from("work_resources")
      .select("id, title, object_key, file_name, content_type, after_video_order")
      .eq("training_id", id)
      .order("after_video_order", { ascending: true }),
    supabase
      .from("training_progress")
      .select("video_id, seconds_watched, completed_at")
      .eq("user_id", userId),
  ]);
  if (videos.error || resources.error || progress.error) {
    return Response.json({ error: "We couldn't load the training content." }, { status: 500 });
  }
  return Response.json({
    training,
    enrolled: true,
    videos: videos.data,
    resources: resources.data,
    progress: progress.data,
  });
}

export async function PATCH(request: Request, context: TrainingRouteContext) {
  const session = await requireAdminSession();
  if (!session.ok) return session.response;
  const { id } = await context.params;
  if (!uuidPattern.test(id)) {
    return Response.json({ error: "Choose a valid training." }, { status: 400 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload)) {
    return Response.json({ error: "A valid training update is required." }, { status: 400 });
  }
  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const category = typeof payload.category === "string" ? payload.category.trim() : "";
  const description = typeof payload.description === "string" ? payload.description.trim() : "";
  const duration = typeof payload.durationMinutes === "string" ? payload.durationMinutes.trim() : typeof payload.durationMinutes === "number" ? String(payload.durationMinutes) : "";
  const registrationUrl = typeof payload.registrationUrl === "string" ? payload.registrationUrl.trim() : "";
  const contactPhone = typeof payload.contactPhone === "string" ? payload.contactPhone.trim() : "";
  const status = payload.status;

  if (title.length < 2 || title.length > 140 || category.length < 2 || category.length > 80 || description.length < 10 || description.length > 4000) {
    return Response.json({ error: "Enter a valid title, category, and description." }, { status: 400 });
  }
  if (duration.length > 120) {
    return Response.json({ error: "Keep the duration under 120 characters." }, { status: 400 });
  }
  if (status !== undefined && status !== "draft" && status !== "published" && status !== "archived") {
    return Response.json({ error: "Choose a valid training status." }, { status: 400 });
  }
  const { data: current, error: currentError } = await session.supabase
    .from("trainings")
    .select("kind")
    .eq("id", id)
    .maybeSingle();
  if (currentError) {
    return Response.json({ error: "We couldn't load this training." }, { status: 500 });
  }
  if (!current) {
    return Response.json({ error: "This training was not found." }, { status: 404 });
  }

  if (current.kind === "interactive") {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(registrationUrl);
    } catch {
      return Response.json({ error: "Enter a valid Google Forms registration URL." }, { status: 400 });
    }
    if (parsedUrl.protocol !== "https:" || !["docs.google.com", "forms.google.com"].includes(parsedUrl.hostname)) {
      return Response.json({ error: "Registration must use a secure Google Forms link." }, { status: 400 });
    }
  }

  const { data, error } = await session.supabase
    .from("trainings")
    .update({
      title,
      category,
      description,
      duration_minutes: duration || null,
      registration_url: current.kind === "interactive" ? registrationUrl : null,
      contact_phone: current.kind === "online" ? contactPhone || null : null,
      ...(status ? { status } : {}),
    })
    .eq("id", id)
    .select("id, slug, kind, title, category, description, duration_minutes, lesson_count, registration_url, contact_phone, status")
    .single();
  if (error) {
    console.error("trainings update failed:", error.code, error.message);
    if (isSchemaMismatchError(error)) {
      return Response.json({ error: DATABASE_MIGRATION_HINT }, { status: 500 });
    }
    if (error.code === "42501") {
      return Response.json({ error: "صلاحيات قاعدة البيانات غير مكتملة: شغّل ملفات الترحيل في Supabase SQL Editor ثم أعد المحاولة." }, { status: 500 });
    }
    return Response.json({ error: "We couldn't update this training. Try again." }, { status: 500 });
  }
  return Response.json({ training: data });
}

export async function DELETE(_request: Request, context: TrainingRouteContext) {
  const session = await requireAdminSession();
  if (!session.ok) return session.response;
  const { id } = await context.params;
  if (!uuidPattern.test(id)) {
    return Response.json({ error: "Choose a valid training." }, { status: 400 });
  }

  const [videos, resources] = await Promise.all([
    session.supabase.from("training_videos").select("object_key").eq("training_id", id),
    session.supabase.from("work_resources").select("object_key").eq("training_id", id),
  ]);
  if (videos.error || resources.error) {
    return Response.json({ error: "We couldn't prepare the training files for deletion." }, { status: 500 });
  }
  const objectKeys = [...(videos.data ?? []), ...(resources.data ?? [])].map((item) => item.object_key);
  if (objectKeys.length > 0) {
    const r2 = getR2Client();
    if (!r2) {
      return Response.json({ error: "Configure Cloudflare R2 before deleting training that has stored files." }, { status: 503 });
    }
    const deleted = await r2.client.send(new DeleteObjectsCommand({
      Bucket: r2.bucket,
      Delete: { Objects: objectKeys.map((Key) => ({ Key })), Quiet: true },
    }));
    if (deleted.Errors?.length) {
      return Response.json({ error: "Some training files could not be removed. The training was not deleted." }, { status: 502 });
    }
  }

  const { error } = await session.supabase.from("trainings").delete().eq("id", id);
  if (error) {
    return Response.json({ error: "Training files were removed, but the training record could not be deleted. Contact an administrator." }, { status: 500 });
  }
  return Response.json({ deleted: true });
}
