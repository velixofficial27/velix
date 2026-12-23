import { requireAdminSession } from "@/lib/authz";
import { deleteStoredObject, uuidPattern } from "@/lib/admin-files";
import { isRecord } from "@/lib/supabase";

export const runtime = "nodejs";

type ResourceRouteContext = { params: Promise<{ id: string }> };
const resourceColumns = "id, training_id, title, object_key, file_name, content_type, after_video_order";

export async function PATCH(request: Request, context: ResourceRouteContext) {
  const session = await requireAdminSession();
  if (!session.ok) return session.response;
  const { id } = await context.params;
  if (!uuidPattern.test(id)) {
    return Response.json({ error: "Choose a valid resource." }, { status: 400 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload)) {
    return Response.json({ error: "A valid resource update is required." }, { status: 400 });
  }

  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const afterVideo = payload.afterVideo;
  const nextObjectKey = typeof payload.objectKey === "string" ? payload.objectKey : "";
  const fileName = typeof payload.fileName === "string" ? payload.fileName.trim() : "";
  const contentType = typeof payload.contentType === "string" ? payload.contentType.trim() : "";

  if (title.length < 2 || title.length > 140) {
    return Response.json({ error: "Enter a resource name between 2 and 140 characters." }, { status: 400 });
  }
  if (typeof afterVideo !== "number" || !Number.isInteger(afterVideo) || afterVideo < 1 || afterVideo > 999) {
    return Response.json({ error: "Lesson number must be a whole number between 1 and 999." }, { status: 400 });
  }

  const { data: current, error: currentError } = await session.supabase
    .from("work_resources")
    .select("id, training_id, object_key")
    .eq("id", id)
    .maybeSingle();
  if (currentError) {
    return Response.json({ error: "We couldn't load this resource." }, { status: 500 });
  }
  if (!current) {
    return Response.json({ error: "This resource was not found." }, { status: 404 });
  }

  const replaceFile = nextObjectKey.length > 0 && nextObjectKey !== current.object_key;
  if (replaceFile) {
    if (!nextObjectKey.startsWith(`resource/${current.training_id}/`) || nextObjectKey.length > 200) {
      return Response.json({ error: "Upload the replacement file before saving." }, { status: 400 });
    }
    if (fileName.length < 1 || fileName.length > 255 || /[\r\n]/.test(fileName)) {
      return Response.json({ error: "Enter a valid file name." }, { status: 400 });
    }
    if (contentType.length < 1 || contentType.length > 150 || /[\r\n]/.test(contentType)) {
      return Response.json({ error: "The file type could not be determined." }, { status: 400 });
    }
  }

  const { data, error } = await session.supabase
    .from("work_resources")
    .update({
      title,
      after_video_order: afterVideo,
      ...(replaceFile ? { object_key: nextObjectKey, file_name: fileName, content_type: contentType } : {}),
    })
    .eq("id", id)
    .select(resourceColumns)
    .single();
  if (error) {
    return Response.json({ error: "We couldn't update the resource record. Try again." }, { status: 500 });
  }
  if (replaceFile) await deleteStoredObject(current.object_key);
  return Response.json({ resource: data });
}

export async function DELETE(_request: Request, context: ResourceRouteContext) {
  const session = await requireAdminSession();
  if (!session.ok) return session.response;
  const { id } = await context.params;
  if (!uuidPattern.test(id)) {
    return Response.json({ error: "Choose a valid resource." }, { status: 400 });
  }

  const { data: current, error: currentError } = await session.supabase
    .from("work_resources")
    .select("id, object_key")
    .eq("id", id)
    .maybeSingle();
  if (currentError) {
    return Response.json({ error: "We couldn't load this resource." }, { status: 500 });
  }
  if (!current) {
    return Response.json({ error: "This resource was not found." }, { status: 404 });
  }

  const { error } = await session.supabase.from("work_resources").delete().eq("id", id);
  if (error) {
    return Response.json({ error: "We couldn't delete the resource record. Try again." }, { status: 500 });
  }
  await deleteStoredObject(current.object_key);
  return Response.json({ deleted: true });
}
