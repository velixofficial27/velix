import { createHash, randomBytes, randomUUID } from "node:crypto";
import { requireAdminSession } from "@/lib/authz";
import { DATABASE_MIGRATION_HINT, isRecord, isSchemaMismatchError } from "@/lib/supabase";

export const runtime = "nodejs";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateCodeValue() {
  const chars = Array.from(randomBytes(8), (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]);
  return `VX-${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}

export async function GET() {
  const session = await requireAdminSession();
  if (!session.ok) return session.response;
  const selectCodes = (columns: string) => session.supabase
    .from("access_codes")
    .select(columns)
    .order("created_at", { ascending: false });
  let { data, error } = await selectCodes("id, training_id, code_value, redeemed_by, redeemed_at, created_at");
  if (error && isSchemaMismatchError(error)) {
    ({ data, error } = await selectCodes("id, training_id, redeemed_by, redeemed_at, created_at"));
  }
  if (error) {
    return Response.json({ error: "We couldn't load registration codes." }, { status: 500 });
  }
  return Response.json({ codes: data });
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
    return Response.json({ error: "A valid code-generation request is required." }, { status: 400 });
  }
  const trainingId = typeof payload.trainingId === "string" ? payload.trainingId : "";
  const count = payload.count;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(trainingId)) {
    return Response.json({ error: "Choose an online training." }, { status: 400 });
  }
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > 100) {
    return Response.json({ error: "Generate between 1 and 100 codes at a time." }, { status: 400 });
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

  const generated = Array.from({ length: count }, () => ({
    id: randomUUID(),
    value: generateCodeValue(),
  }));
  const rows = generated.map(({ id, value }) => ({
    id,
    training_id: trainingId,
    code_value: value,
    code_hash: createHash("sha256").update(value).digest("hex"),
  }));
  const { error } = await session.supabase.from("access_codes").insert(rows);
  if (error) {
    console.error("codes insert failed:", error.code, error.message);
    if (isSchemaMismatchError(error)) {
      return Response.json({ error: DATABASE_MIGRATION_HINT }, { status: 500 });
    }
    if (error.code === "42501") {
      return Response.json({ error: "صلاحيات قاعدة البيانات غير مكتملة: شغّل ملفات الترحيل في Supabase SQL Editor ثم أعد المحاولة." }, { status: 500 });
    }
    return Response.json({ error: "We couldn't save the generated codes. Try again." }, { status: 500 });
  }
  return Response.json({
    codes: generated.map(({ id, value }) => ({ id, trainingId, value })),
  }, { status: 201 });
}

export async function DELETE(request: Request) {
  const session = await requireAdminSession();
  if (!session.ok) return session.response;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload) || typeof payload.id !== "string" || !/^[0-9a-f-]{36}$/i.test(payload.id)) {
    return Response.json({ error: "Choose a valid registration code." }, { status: 400 });
  }
  const { error } = await session.supabase.from("access_codes").delete().eq("id", payload.id);
  if (error) {
    return Response.json({ error: "We couldn't delete the registration code." }, { status: 500 });
  }
  return Response.json({ deleted: true });
}
