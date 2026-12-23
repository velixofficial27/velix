import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export function getSupabaseEnvironment() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export async function createSupabaseRequestClient(remember = true) {
  const environment = getSupabaseEnvironment();
  if (!environment) return null;
  const cookieStore = await cookies();

  return createServerClient(environment.url, environment.anonKey, {
    cookieOptions: {
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      maxAge: remember ? 30 * 24 * 60 * 60 : undefined,
    },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          cookieStore.set(name, value, options);
        }
      },
    },
  });
}

export function createSupabaseServiceClient() {
  const environment = getSupabaseEnvironment();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!environment || !serviceRoleKey) return null;

  return createClient(environment.url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}

export const DATABASE_MIGRATION_HINT = "قاعدة البيانات لم تُحدَّث بعد: شغّل ملفات الترحيل الموجودة في مجلد supabase/migrations من Supabase SQL Editor ثم أعد المحاولة.";

export function isSchemaMismatchError(error: { code?: string | null; message?: string | null } | null | undefined) {
  if (!error) return false;
  const code = error.code ?? "";
  const message = error.message ?? "";
  return code === "42703" || code === "PGRST204" || code === "22P02" || message.includes("does not exist") || message.includes("invalid input syntax");
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
