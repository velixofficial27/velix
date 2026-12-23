import { requireAdminSession } from "@/lib/authz";
import { uuidPattern } from "@/lib/admin-files";
import { isRecord } from "@/lib/supabase";

const resourceColumns = "id, training_id, title, object_key, file_name, content_type, after_video_order";

function parseAfterVideo(value: unknown): number | "invalid" {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 999) return "invalid";
  return value;
}

export async function GET(request: Request) {
  const session = await requireAdminSession();
  if (!session.ok) return session.response;

  const trainingId = new URL(request.url).searchParams.get("trainingId");
  if (trainingId && !uuidPattern.test(trainingId)) {
    return Response.json({ error: "Choose a valid training." }, { status: 400 });
  }

  let query = session.supabase
    .from("work_resources")
    .select(resourceColumns)
    .order("after_video_order", { ascending: true });
  if (trainingId) query = query.eq("training_id", trainingId);

  const { data, error } = await query;
  if (error) {
    return Response.json({ error: "We couldn't load the work resources." }, { status: 500 });
  }
  return Response.json({ resources: data });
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
    return Response.json({ error: "A valid resource record is required." }, { status: 400 });
  }

  const trainingId = typeof payload.trainingId === "string" ? payload.trainingId : "";
  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const afterVideo = parseAfterVideo(payload.afterVideo);
  const objectKey = typeof payload.objectKey === "string" ? payload.objectKey : "";
  const fileName = typeof payload.fileName === "string" ? payload.fileName.trim() : "";
  const contentType = typeof payload.contentType === "string" ? payload.contentType.trim() : "";

  if (!uuidPattern.test(trainingId)) {
    return Response.json({ error: "Choose a valid online training." }, { status: 400 });
  }
  if (title.length < 2 || title.length > 140) {
    return Response.json({ error: "Enter a resource name between 2 and 140 characters." }, { status: 400 });
  }
  if (afterVideo === "invalid") {
    return Response.json({ error: "Lesson number must be a whole number between 1 and 999." }, { status: 400 });
  }
  if (!objectKey.startsWith(`resource/${trainingId}/`) || objectKey.length > 200) {
    return Response.json({ error: "Upload the resource file before saving its record." }, { status: 400 });
  }
  if (fileName.length < 1 || fileName.length > 255 || /[\r\n]/.test(fileName)) {
    return Response.json({ error: "Enter a valid file name." }, { status: 400 });
  }
  if (contentType.length < 1 || contentType.length > 150 || /[\r\n]/.test(contentType)) {
    return Response.json({ error: "The file type could not be determined." }, { status: 400 });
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
    .from("work_resources")
    .insert({
      training_id: trainingId,
      title,
      object_key: objectKey,
      file_name: fileName,
      content_type: contentType,
      after_video_order: afterVideo,
    })
    .select(resourceColumns)
    .single();
  if (error) {
    if (error.code === "23503") {
      return Response.json({ error: "This training no longer exists." }, { status: 404 });
    }
    return Response.json({ error: "We couldn't save the resource record. Try again." }, { status: 500 });
  }
  return Response.json({ resource: data }, { status: 201 });
}
