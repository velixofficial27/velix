import { requireAdminSession } from "@/lib/authz";
import { uuidPattern } from "@/lib/admin-files";
import { DATABASE_MIGRATION_HINT, isRecord, isSchemaMismatchError } from "@/lib/supabase";

const videoColumns = "id, training_id, title, object_key, display_order, duration_seconds";

function parseDurationText(value: unknown): string | null | "invalid" {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return String(value);
  if (typeof value !== "string") return "invalid";
  const text = value.trim();
  if (!text) return null;
  return text.length > 120 ? "invalid" : text;
}

export async function GET(request: Request) {
  const session = await requireAdminSession();
  if (!session.ok) return session.response;

  const trainingId = new URL(request.url).searchParams.get("trainingId");
  if (trainingId && !uuidPattern.test(trainingId)) {
    return Response.json({ error: "Choose a valid training." }, { status: 400 });
  }

  let query = session.supabase
    .from("training_videos")
    .select(videoColumns)
    .order("display_order", { ascending: true });
  if (trainingId) query = query.eq("training_id", trainingId);

  const { data, error } = await query;
  if (error) {
    return Response.json({ error: "We couldn't load the training videos." }, { status: 500 });
  }
  return Response.json({ videos: data });
}

export async function POST(request: Request) {
  const session = await requireAdminSession();
  if (!session.ok) return session.response;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload)) {
    return Response.json({ error: "A valid video record is required." }, { status: 400 });
  }

  const trainingId = typeof payload.trainingId === "string" ? payload.trainingId : "";
  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const displayOrder = payload.displayOrder;
  const durationText = parseDurationText(payload.durationSeconds);
  const objectKey = typeof payload.objectKey === "string" ? payload.objectKey : "";

  if (!uuidPattern.test(trainingId)) {
    return Response.json({ error: "Choose a valid online training." }, { status: 400 });
  }
  if (title.length < 2 || title.length > 140) {
    return Response.json({ error: "Enter a video title between 2 and 140 characters." }, { status: 400 });
  }
  if (typeof displayOrder !== "number" || !Number.isInteger(displayOrder) || displayOrder < 1 || displayOrder > 999) {
    return Response.json({ error: "Display order must be a whole number between 1 and 999." }, { status: 400 });
  }
  if (durationText === "invalid") {
    return Response.json({ error: "Enter a video duration up to 120 characters." }, { status: 400 });
  }
  if (!objectKey.startsWith(`video/${trainingId}/`) || objectKey.length > 200) {
    return Response.json({ error: "Upload the video file before saving its record." }, { status: 400 });
  }

  const { data: training, error: trainingError } = await session.supabase
    .from("trainings")
    .select("kind")
    .eq("id", trainingId)
    .maybeSingle();
  if (trainingError) {
    return Response.json({ error: "We couldn't verify the selected training." }, { status: 500 });
  }
  if (!training || training.kind !== "online") {
    return Response.json({ error: "Choose an available online training." }, { status: 404 });
  }

  const { data, error } = await session.supabase
    .from("training_videos")
    .insert({
      training_id: trainingId,
      title,
      object_key: objectKey,
      display_order: displayOrder,
      duration_seconds: durationText,
    })
    .select(videoColumns)
    .single();
  if (error) {
    if (error.code === "23505") {
      return Response.json({ error: "That display order is already used in this training." }, { status: 409 });
    }
    if (error.code === "23503") {
      return Response.json({ error: "This training no longer exists." }, { status: 404 });
    }
    console.error("videos insert failed:", error.code, error.message);
    if (isSchemaMismatchError(error)) {
      return Response.json({ error: DATABASE_MIGRATION_HINT }, { status: 500 });
    }
    return Response.json({ error: "We couldn't save the video record. Try again." }, { status: 500 });
  }
  return Response.json({ video: data }, { status: 201 });
}
