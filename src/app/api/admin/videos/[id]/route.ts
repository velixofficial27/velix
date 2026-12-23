import { requireAdminSession } from "@/lib/authz";
import { deleteStoredObject, uuidPattern } from "@/lib/admin-files";
import { DATABASE_MIGRATION_HINT, isRecord, isSchemaMismatchError } from "@/lib/supabase";

export const runtime = "nodejs";

type VideoRouteContext = { params: Promise<{ id: string }> };
const videoColumns = "id, training_id, title, object_key, display_order, duration_seconds";

function parseDurationText(value: unknown): string | null | "invalid" {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return String(value);
  if (typeof value !== "string") return "invalid";
  const text = value.trim();
  if (!text) return null;
  return text.length > 120 ? "invalid" : text;
}

export async function PATCH(request: Request, context: VideoRouteContext) {
  const session = await requireAdminSession();
  if (!session.ok) return session.response;
  const { id } = await context.params;
  if (!uuidPattern.test(id)) {
    return Response.json({ error: "Choose a valid video." }, { status: 400 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload)) {
    return Response.json({ error: "A valid video update is required." }, { status: 400 });
  }

  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const displayOrder = payload.displayOrder;
  const durationText = parseDurationText(payload.durationSeconds);
  const nextObjectKey = typeof payload.objectKey === "string" ? payload.objectKey : "";

  if (title.length < 2 || title.length > 140) {
    return Response.json({ error: "Enter a video title between 2 and 140 characters." }, { status: 400 });
  }
  if (typeof displayOrder !== "number" || !Number.isInteger(displayOrder) || displayOrder < 1 || displayOrder > 999) {
    return Response.json({ error: "Display order must be a whole number between 1 and 999." }, { status: 400 });
  }
  if (durationText === "invalid") {
    return Response.json({ error: "Enter a video duration up to 120 characters." }, { status: 400 });
  }

  const { data: current, error: currentError } = await session.supabase
    .from("training_videos")
    .select("id, training_id, object_key")
    .eq("id", id)
    .maybeSingle();
  if (currentError) {
    return Response.json({ error: "We couldn't load this video." }, { status: 500 });
  }
  if (!current) {
    return Response.json({ error: "This video was not found." }, { status: 404 });
  }

  const replaceFile = nextObjectKey.length > 0 && nextObjectKey !== current.object_key;
  if (replaceFile && (!nextObjectKey.startsWith(`video/${current.training_id}/`) || nextObjectKey.length > 200)) {
    return Response.json({ error: "Upload the replacement video file before saving." }, { status: 400 });
  }

  const { data, error } = await session.supabase
    .from("training_videos")
    .update({
      title,
      display_order: displayOrder,
      duration_seconds: durationText,
      ...(replaceFile ? { object_key: nextObjectKey } : {}),
    })
    .eq("id", id)
    .select(videoColumns)
    .single();
  if (error) {
    if (error.code === "23505") {
      return Response.json({ error: "That display order is already used in this training." }, { status: 409 });
    }
    console.error("videos update failed:", error.code, error.message);
    if (isSchemaMismatchError(error)) {
      return Response.json({ error: DATABASE_MIGRATION_HINT }, { status: 500 });
    }
    return Response.json({ error: "We couldn't update the video record. Try again." }, { status: 500 });
  }
  if (replaceFile) await deleteStoredObject(current.object_key);
  return Response.json({ video: data });
}

export async function DELETE(_request: Request, context: VideoRouteContext) {
  const session = await requireAdminSession();
  if (!session.ok) return session.response;
  const { id } = await context.params;
  if (!uuidPattern.test(id)) {
    return Response.json({ error: "Choose a valid video." }, { status: 400 });
  }

  const { data: current, error: currentError } = await session.supabase
    .from("training_videos")
    .select("id, object_key")
    .eq("id", id)
    .maybeSingle();
  if (currentError) {
    return Response.json({ error: "We couldn't load this video." }, { status: 500 });
  }
  if (!current) {
    return Response.json({ error: "This video was not found." }, { status: 404 });
  }

  const { error } = await session.supabase.from("training_videos").delete().eq("id", id);
  if (error) {
    return Response.json({ error: "We couldn't delete the video record. Try again." }, { status: 500 });
  }
  await deleteStoredObject(current.object_key);
  return Response.json({ deleted: true });
}
