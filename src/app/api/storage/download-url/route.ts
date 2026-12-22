import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createSupabaseRequestClient, isRecord } from "@/lib/supabase";
import { getR2Client } from "@/lib/r2";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload)) {
    return Response.json({ error: "A valid download request is required." }, { status: 400 });
  }

  const objectKey = typeof payload.objectKey === "string" ? payload.objectKey : "";
  const kind = payload.kind;
  if (objectKey.length < 8 || objectKey.length > 512 || (kind !== "video" && kind !== "resource")) {
    return Response.json({ error: "Choose a valid training file." }, { status: 400 });
  }

  const supabase = await createSupabaseRequestClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured. File access is unavailable." }, { status: 503 });
  }
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return Response.json({ error: "Sign in to access training files." }, { status: 401 });
  }

  const table = kind === "video" ? "training_videos" : "work_resources";
  const { data: fileRecord, error: fileError } = await supabase
    .from(table)
    .select("object_key")
    .eq("object_key", objectKey)
    .maybeSingle();
  if (fileError) {
    return Response.json({ error: "We couldn't verify access to this file." }, { status: 500 });
  }
  if (!fileRecord) {
    return Response.json({ error: "This file is unavailable or you don't have access to it." }, { status: 404 });
  }

  const r2 = getR2Client();
  if (!r2) {
    return Response.json({ error: "Cloudflare R2 is not configured. File access is unavailable." }, { status: 503 });
  }

  const command = new GetObjectCommand({
    Bucket: r2.bucket,
    Key: objectKey,
    ResponseContentDisposition: kind === "resource" ? "attachment" : "inline",
  });
  const downloadUrl = await getSignedUrl(r2.client, command, { expiresIn: 300 });
  return Response.json({ downloadUrl, expiresIn: 300 });
}
