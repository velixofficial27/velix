import { createSupabaseRequestClient } from "@/lib/supabase";

export async function POST() {
  const supabase = await createSupabaseRequestClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured." }, { status: 503 });
  }
  const { error } = await supabase.auth.signOut();
  if (error) {
    return Response.json({ error: "We couldn't end your session. Try again." }, { status: 500 });
  }
  return Response.json({ signedOut: true });
}
