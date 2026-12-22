import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { createSupabaseRequestClient, isRecord } from "@/lib/supabase";
import { getR2Client } from "@/lib/r2";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 5 * 1024 * 1024 * 1024;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload)) {
    return Response.json({ error: "A valid upload request is required." }, { status: 400 });
  }

  const trainingId = typeof payload.trainingId === "string" ? payload.trainingId : "";
  const kind = payload.kind;
  const contentType = typeof payload.contentType === "string" ? payload.contentType.trim() : "";
  const size = payload.size;
  if (!uuidPattern.test(trainingId) || (kind !== "video" && kind !== "resource")) {
    return Response.json({ error: "Choose a valid training and upload type." }, { status: 400 });
  }
  if (!contentType || contentType.length > 150 || /[\r\n]/.test(contentType)) {
    return Response.json({ error: "A valid file content type is required." }, { status: 400 });
  }
  if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 1 || size > MAX_FILE_BYTES) {
    return Response.json({ error: "Files must be between 1 byte and 5 GB." }, { status: 400 });
  }

  const supabase = await createSupabaseRequestClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured. Uploads are unavailable." }, { status: 503 });
  }
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return Response.json({ error: "Sign in with an admin account to upload training files." }, { status: 401 });
  }
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (profileError) {
    return Response.json({ error: "We couldn't verify your administrator permissions." }, { status: 500 });
  }
  if (!profile || !["owner", "admin", "editor"].includes(profile.role)) {
    return Response.json({ error: "You don't have permission to upload training files." }, { status: 403 });
  }

  const r2 = getR2Client();
  if (!r2) {
    return Response.json({ error: "Cloudflare R2 is not configured. Uploads are unavailable." }, { status: 503 });
  }

  const objectKey = `${kind}/${trainingId}/${randomUUID()}`;
  const command = new PutObjectCommand({
    Bucket: r2.bucket,
    Key: objectKey,
    ContentType: contentType,
    ContentLength: size,
  });
  const uploadUrl = await getSignedUrl(r2.client, command, { expiresIn: 300 });
  return Response.json({
    uploadUrl,
    objectKey,
    method: "PUT",
    headers: { "Content-Type": contentType },
    expiresIn: 300,
  });
}
