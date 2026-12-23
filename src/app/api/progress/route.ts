import { createSupabaseRequestClient, isRecord } from "@/lib/supabase";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload)) {
    return Response.json({ error: "A valid progress update is required." }, { status: 400 });
  }
  const videoId = typeof payload.videoId === "string" ? payload.videoId : "";
  const completed = payload.completed;
  if (!uuidPattern.test(videoId) || typeof completed !== "boolean") {
    return Response.json({ error: "Choose a valid lesson." }, { status: 400 });
  }

  const supabase = await createSupabaseRequestClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured. Progress is unavailable." }, { status: 503 });
  }
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return Response.json({ error: "Sign in to update your progress." }, { status: 401 });
  }

  const { data: video, error: videoError } = await supabase
    .from("training_videos")
    .select("id")
    .eq("id", videoId)
    .maybeSingle();
  if (videoError) {
    return Response.json({ error: "We couldn't verify this lesson." }, { status: 500 });
  }
  if (!video) {
    return Response.json({ error: "This lesson is unavailable or you don't have access to it." }, { status: 404 });
  }

  const { error } = await supabase
    .from("training_progress")
    .upsert(
      {
        user_id: authData.user.id,
        video_id: videoId,
        completed_at: completed ? new Date().toISOString() : null,
      },
      { onConflict: "user_id,video_id" },
    );
  if (error) {
    return Response.json({ error: "We couldn't save your progress. Try again." }, { status: 500 });
  }
  return Response.json({ completed });
}
