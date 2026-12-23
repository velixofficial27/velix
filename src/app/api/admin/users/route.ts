import { requireAdminSession } from "@/lib/authz";
import { uuidPattern } from "@/lib/admin-files";
import { createSupabaseServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";

export async function GET() {
  const session = await requireAdminSession();
  if (!session.ok) return session.response;

  const [profilesResult, enrollmentsResult, videosResult, progressResult] = await Promise.all([
    session.supabase
      .from("profiles")
      .select("id, user_id, username, display_name, email, role, created_at")
      .order("created_at", { ascending: false }),
    session.supabase.from("enrollments").select("user_id, training_id"),
    session.supabase.from("training_videos").select("id, training_id"),
    session.supabase.from("training_progress").select("user_id, video_id, completed_at"),
  ]);
  if (profilesResult.error || enrollmentsResult.error || videosResult.error || progressResult.error) {
    return Response.json({ error: "We couldn't load registered accounts." }, { status: 500 });
  }

  const lessonsByTraining = new Map<string, number>();
  const trainingByVideo = new Map<string, string>();
  for (const video of videosResult.data) {
    lessonsByTraining.set(video.training_id, (lessonsByTraining.get(video.training_id) ?? 0) + 1);
    trainingByVideo.set(video.id, video.training_id);
  }

  const enrollmentsByUser = new Map<string, Set<string>>();
  for (const enrollment of enrollmentsResult.data) {
    const trainings = enrollmentsByUser.get(enrollment.user_id) ?? new Set<string>();
    trainings.add(enrollment.training_id);
    enrollmentsByUser.set(enrollment.user_id, trainings);
  }

  const completedByUser = new Map<string, Set<string>>();
  for (const item of progressResult.data) {
    if (!item.completed_at) continue;
    const trainingId = trainingByVideo.get(item.video_id);
    if (!trainingId || !enrollmentsByUser.get(item.user_id)?.has(trainingId)) continue;
    const completed = completedByUser.get(item.user_id) ?? new Set<string>();
    completed.add(item.video_id);
    completedByUser.set(item.user_id, completed);
  }

  const users = profilesResult.data.map((profile) => {
    const enrolledTrainings = enrollmentsByUser.get(profile.id) ?? new Set<string>();
    let totalLessons = 0;
    for (const trainingId of enrolledTrainings) totalLessons += lessonsByTraining.get(trainingId) ?? 0;
    const completed = completedByUser.get(profile.id)?.size ?? 0;
    return {
      id: profile.id,
      userId: profile.user_id,
      username: profile.username,
      name: profile.display_name,
      email: profile.email,
      role: profile.role,
      courses: enrolledTrainings.size,
      progress: totalLessons > 0 ? Math.round((completed / totalLessons) * 100) : 0,
      createdAt: profile.created_at,
    };
  });

  return Response.json({ users });
}

export async function DELETE(request: Request) {
  const session = await requireAdminSession();
  if (!session.ok) return session.response;

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!uuidPattern.test(id)) {
    return Response.json({ error: "Choose a valid account." }, { status: 400 });
  }
  if (id === session.userId) {
    return Response.json({ error: "You can't remove the account you're signed in with." }, { status: 400 });
  }

  const { data: target, error: targetError } = await session.supabase
    .from("profiles")
    .select("id, role")
    .eq("id", id)
    .maybeSingle();
  if (targetError) {
    return Response.json({ error: "We couldn't load this account." }, { status: 500 });
  }
  if (!target) {
    return Response.json({ error: "This account was not found." }, { status: 404 });
  }
  if (target.role === "owner") {
    return Response.json({ error: "The organization owner account can't be removed." }, { status: 403 });
  }
  if (target.role !== "learner" && session.role !== "owner") {
    return Response.json({ error: "Only the owner can remove administrator accounts." }, { status: 403 });
  }

  const service = createSupabaseServiceClient();
  if (!service) {
    return Response.json({ error: "Account removal requires the server-side Supabase service key." }, { status: 503 });
  }
  const { error } = await service.auth.admin.deleteUser(id);
  if (error) {
    return Response.json({ error: "We couldn't remove this account. Try again." }, { status: 500 });
  }
  return Response.json({ deleted: true });
}
