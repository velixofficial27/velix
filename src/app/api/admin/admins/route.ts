import { requireAdminSession, requireOwnerSession } from "@/lib/authz";
import { uuidPattern } from "@/lib/admin-files";
import { createSupabaseServiceClient, isRecord } from "@/lib/supabase";

export const runtime = "nodejs";

const adminRoles = ["owner", "admin", "editor"];
const assignableRoles = ["admin", "editor"];
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const privilegeError = "Run the service_role SQL migration in Supabase to enable role changes.";

function mapAdmin(row: Record<string, unknown>) {
  return {
    id: row.id,
    userId: row.user_id,
    username: row.username,
    name: row.display_name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

async function canWriteProfiles() {
  const service = createSupabaseServiceClient();
  if (!service) return false;
  const { error } = await service.from("profiles").select("id").limit(1);
  return !error;
}

export async function GET() {
  const session = await requireAdminSession();
  if (!session.ok) return session.response;

  const { data: admins, error: adminsError } = await session.supabase
    .from("profiles")
    .select("id, user_id, username, display_name, email, role, created_at")
    .in("role", adminRoles)
    .order("created_at", { ascending: true });
  if (adminsError) {
    return Response.json({ error: "We couldn't load the administration accounts." }, { status: 500 });
  }

  let invites: Record<string, unknown>[] = [];
  if (session.role === "owner") {
    const { data: inviteRows, error: invitesError } = await session.supabase
      .from("admin_invites")
      .select("id, email, role, created_at")
      .is("accepted_at", null)
      .order("created_at", { ascending: false });
    if (invitesError) {
      return Response.json({ error: "We couldn't load pending admin invitations." }, { status: 500 });
    }
    invites = inviteRows;
  }

  return Response.json({
    admins: admins.map(mapAdmin),
    invites: invites.map((row) => ({ id: row.id, email: row.email, role: row.role })),
    canAssignRoles: await canWriteProfiles(),
    currentProfileId: session.userId,
  });
}

export async function POST(request: Request) {
  const session = await requireOwnerSession();
  if (!session.ok) return session.response;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload)) {
    return Response.json({ error: "A valid administrator request is required." }, { status: 400 });
  }
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const role = payload.role;
  if (!emailPattern.test(email) || email.length > 254) {
    return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (typeof role !== "string" || !assignableRoles.includes(role)) {
    return Response.json({ error: "Choose a valid administrator role." }, { status: 400 });
  }

  const { data: matches, error: lookupError } = await session.supabase
    .from("profiles")
    .select("id, role")
    .eq("email", email)
    .limit(1);
  if (lookupError) {
    return Response.json({ error: "We couldn't look up this account." }, { status: 500 });
  }
  const profile = matches[0];
  if (profile) {
    if (profile.role === "owner") {
      return Response.json({ error: "The organization owner role can't be changed." }, { status: 400 });
    }
    if (profile.role === role) {
      return Response.json({ error: "That account already has this role." }, { status: 409 });
    }
    const service = createSupabaseServiceClient();
    if (!service) {
      return Response.json({ error: "Granting roles requires the server-side Supabase service key." }, { status: 503 });
    }
    const { error } = await service.from("profiles").update({ role }).eq("id", profile.id);
    if (error) {
      if (error.code === "42501") return Response.json({ error: privilegeError }, { status: 503 });
      return Response.json({ error: "We couldn't update this account's role. Try again." }, { status: 500 });
    }
    return Response.json({ updated: true });
  }

  const { error: inviteError } = await session.supabase
    .from("admin_invites")
    .upsert({ email, role, invited_by: session.userId, accepted_at: null }, { onConflict: "email" });
  if (inviteError) {
    return Response.json({ error: "We couldn't save the administrator invitation." }, { status: 500 });
  }
  return Response.json({ invited: true }, { status: 201 });
}

export async function PATCH(request: Request) {
  const session = await requireOwnerSession();
  if (!session.ok) return session.response;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload) || typeof payload.id !== "string" || !uuidPattern.test(payload.id)) {
    return Response.json({ error: "Choose a valid administrator account." }, { status: 400 });
  }
  const role = payload.role;
  if (typeof role !== "string" || !assignableRoles.includes(role)) {
    return Response.json({ error: "Choose a valid administrator role." }, { status: 400 });
  }
  if (payload.id === session.userId) {
    return Response.json({ error: "You can't change your own role." }, { status: 400 });
  }

  const { data: target, error: targetError } = await session.supabase
    .from("profiles")
    .select("id, role")
    .eq("id", payload.id)
    .maybeSingle();
  if (targetError) {
    return Response.json({ error: "We couldn't load this account." }, { status: 500 });
  }
  if (!target) {
    return Response.json({ error: "This account was not found." }, { status: 404 });
  }
  if (target.role === "owner") {
    return Response.json({ error: "The organization owner role can't be changed." }, { status: 400 });
  }

  const service = createSupabaseServiceClient();
  if (!service) {
    return Response.json({ error: "Changing roles requires the server-side Supabase service key." }, { status: 503 });
  }
  const { error } = await service.from("profiles").update({ role }).eq("id", payload.id);
  if (error) {
    if (error.code === "42501") return Response.json({ error: privilegeError }, { status: 503 });
    return Response.json({ error: "We couldn't update this account's role. Try again." }, { status: 500 });
  }
  return Response.json({ updated: true });
}

export async function DELETE(request: Request) {
  const session = await requireOwnerSession();
  if (!session.ok) return session.response;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload) || typeof payload.id !== "string" || !uuidPattern.test(payload.id)) {
    return Response.json({ error: "Choose a valid administrator entry." }, { status: 400 });
  }

  if (payload.kind === "invite") {
    const { error } = await session.supabase.from("admin_invites").delete().eq("id", payload.id);
    if (error) {
      return Response.json({ error: "We couldn't cancel this invitation." }, { status: 500 });
    }
    return Response.json({ deleted: true });
  }

  if (payload.kind !== "admin") {
    return Response.json({ error: "Choose a valid administrator entry." }, { status: 400 });
  }
  if (payload.id === session.userId) {
    return Response.json({ error: "You can't remove your own administrator access." }, { status: 400 });
  }
  const { data: target, error: targetError } = await session.supabase
    .from("profiles")
    .select("id, role")
    .eq("id", payload.id)
    .maybeSingle();
  if (targetError) {
    return Response.json({ error: "We couldn't load this account." }, { status: 500 });
  }
  if (!target) {
    return Response.json({ error: "This account was not found." }, { status: 404 });
  }
  if (target.role === "owner") {
    return Response.json({ error: "The organization owner role can't be changed." }, { status: 400 });
  }

  const service = createSupabaseServiceClient();
  if (!service) {
    return Response.json({ error: "Removing access requires the server-side Supabase service key." }, { status: 503 });
  }
  const { error } = await service.from("profiles").update({ role: "learner" }).eq("id", payload.id);
  if (error) {
    if (error.code === "42501") return Response.json({ error: privilegeError }, { status: 503 });
    return Response.json({ error: "We couldn't remove this account's access. Try again." }, { status: 500 });
  }
  return Response.json({ deleted: true });
}
