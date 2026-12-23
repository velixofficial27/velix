import { requireAdminSession } from "@/lib/authz";
import { createSupabaseRequestClient, DATABASE_MIGRATION_HINT, isRecord, isSchemaMismatchError } from "@/lib/supabase";

export async function GET(request: Request) {
  const supabase = await createSupabaseRequestClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured." }, { status: 503 });
  }
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind");
  if (kind && kind !== "interactive" && kind !== "online") {
    return Response.json({ error: "Training type must be interactive or online." }, { status: 400 });
  }

  let query = supabase
    .from("trainings")
    .select("id, slug, kind, title, category, description, duration_minutes, lesson_count, registration_url, contact_phone")
    .order("created_at", { ascending: false });
  if (kind) query = query.eq("kind", kind);

  const { data, error } = await query;
  if (error) {
    return Response.json({ error: "We couldn't load the training catalog." }, { status: 500 });
  }
  return Response.json({ trainings: data });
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
    return Response.json({ error: "A valid training record is required." }, { status: 400 });
  }

  const kind = payload.kind;
  const slug = typeof payload.slug === "string" ? payload.slug.trim().toLowerCase() : "";
  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const category = typeof payload.category === "string" ? payload.category.trim() : "";
  const description = typeof payload.description === "string" ? payload.description.trim() : "";
  const duration = typeof payload.durationMinutes === "string" ? payload.durationMinutes.trim() : typeof payload.durationMinutes === "number" ? String(payload.durationMinutes) : "";
  const registrationUrl = typeof payload.registrationUrl === "string" ? payload.registrationUrl.trim() : "";
  const contactPhone = typeof payload.contactPhone === "string" ? payload.contactPhone.trim() : "";

  if (kind !== "interactive" && kind !== "online") {
    return Response.json({ error: "Training type must be interactive or online." }, { status: 400 });
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    return Response.json({ error: "Use a short lowercase URL slug with letters, numbers, and hyphens." }, { status: 400 });
  }
  if (title.length < 2 || title.length > 140 || category.length < 2 || category.length > 80 || description.length < 10 || description.length > 4000) {
    return Response.json({ error: "Enter a valid title, category, and description." }, { status: 400 });
  }
  if (duration.length > 120) {
    return Response.json({ error: "Keep the duration under 120 characters." }, { status: 400 });
  }
  if (kind === "interactive") {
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
    .insert({
      kind,
      slug,
      title,
      category,
      description,
      duration_minutes: duration || null,
      registration_url: kind === "interactive" ? registrationUrl : null,
      contact_phone: kind === "online" ? contactPhone || null : null,
      status: "published",
    })
    .select("id, slug, kind, title, category, description, duration_minutes, lesson_count, registration_url, contact_phone")
    .single();
  if (error) {
    if (error.code === "23505") {
      return Response.json({ error: "That training URL already exists. Choose a different title or slug." }, { status: 409 });
    }
    console.error("trainings insert failed:", error.code, error.message);
    if (isSchemaMismatchError(error)) {
      return Response.json({ error: DATABASE_MIGRATION_HINT }, { status: 500 });
    }
    if (error.code === "42501") {
      return Response.json({ error: "صلاحيات قاعدة البيانات غير مكتملة: شغّل ملفات الترحيل في Supabase SQL Editor ثم أعد المحاولة." }, { status: 500 });
    }
    return Response.json({ error: "We couldn't save the training. Check its details and try again." }, { status: 500 });
  }
  return Response.json({ training: data }, { status: 201 });
}
