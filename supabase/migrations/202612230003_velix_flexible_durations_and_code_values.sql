-- Duration labels are free text (numbers, Arabic or English words, clock formats).
alter table public.trainings drop constraint if exists trainings_duration_minutes_check;
alter table public.trainings alter column duration_minutes type text using duration_minutes::text;

alter table public.training_videos drop constraint if exists training_videos_duration_seconds_check;
alter table public.training_videos alter column duration_seconds type text using duration_seconds::text;

-- Keep the readable code next to its hash so admins can revisit and copy it later.
alter table public.access_codes add column if not exists code_value text;

-- Redemption receives a normalized code (VX-XXXX-XXXX or legacy VX-<24 hex>).
-- Include the extensions schema so pgcrypto's digest() resolves regardless of where it lives.
create or replace function public.redeem_training_code(target_training_id uuid, submitted_code text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  redeemed_code_id uuid;
  enrollment_id uuid;
begin
  if current_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED';
  end if;

  if exists (
    select 1 from public.enrollments
    where user_id = current_user_id and training_id = target_training_id
  ) then
    raise exception 'ALREADY_ENROLLED';
  end if;

  update public.access_codes
  set redeemed_by = current_user_id, redeemed_at = now()
  where training_id = target_training_id
    and code_hash = encode(digest(upper(trim(submitted_code)), 'sha256'), 'hex')
    and redeemed_by is null
  returning id into redeemed_code_id;

  if redeemed_code_id is null then
    raise exception 'INVALID_OR_USED_CODE';
  end if;

  insert into public.enrollments (user_id, training_id)
  values (current_user_id, target_training_id)
  returning id into enrollment_id;

  return enrollment_id;
end;
$$;
