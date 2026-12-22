create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  user_id text not null unique,
  username text not null unique,
  display_name text not null,
  role text not null default 'learner'
    check (role in ('owner', 'admin', 'editor', 'learner')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.trainings (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  kind text not null check (kind in ('interactive', 'online')),
  title text not null,
  category text not null,
  description text not null,
  duration_minutes integer check (duration_minutes is null or duration_minutes > 0),
  lesson_count integer not null default 0 check (lesson_count >= 0),
  registration_url text,
  contact_phone text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (kind = 'interactive' and registration_url is not null)
    or (kind = 'online' and registration_url is null)
  )
);

create table public.training_videos (
  id uuid primary key default gen_random_uuid(),
  training_id uuid not null references public.trainings (id) on delete cascade,
  title text not null,
  object_key text not null unique,
  display_order integer not null check (display_order > 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds > 0),
  created_at timestamptz not null default now(),
  unique (training_id, display_order)
);

create table public.work_resources (
  id uuid primary key default gen_random_uuid(),
  training_id uuid not null references public.trainings (id) on delete cascade,
  title text not null,
  object_key text not null unique,
  file_name text not null,
  content_type text not null,
  after_video_order integer not null check (after_video_order > 0),
  created_at timestamptz not null default now()
);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  training_id uuid not null references public.trainings (id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  unique (user_id, training_id)
);

create table public.access_codes (
  id uuid primary key default gen_random_uuid(),
  training_id uuid not null references public.trainings (id) on delete cascade,
  code_hash text not null unique,
  redeemed_by uuid references public.profiles (id) on delete set null,
  redeemed_at timestamptz,
  created_at timestamptz not null default now(),
  check (redeemed_by is null or redeemed_at is not null)
);

create table public.training_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  video_id uuid not null references public.training_videos (id) on delete cascade,
  seconds_watched integer not null default 0 check (seconds_watched >= 0),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, video_id)
);

create table public.admin_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  role text not null check (role in ('admin', 'editor')),
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger trainings_set_updated_at
before update on public.trainings
for each row execute function public.set_updated_at();

create trigger training_progress_set_updated_at
before update on public.training_progress
for each row execute function public.set_updated_at();

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  assigned_user_id text;
  assigned_username text;
begin
  assigned_username := lower(coalesce(
    nullif(new.raw_user_meta_data ->> 'username', ''),
    'learner_' || substr(replace(new.id::text, '-', ''), 1, 10)
  ));
  assigned_user_id := coalesce(
    nullif(new.raw_user_meta_data ->> 'user_id', ''),
    lpad(floor(random() * 100000000)::bigint::text, 8, '0')
  );

  insert into public.profiles (id, email, user_id, username, display_name)
  values (
    new.id,
    lower(new.email),
    assigned_user_id,
    assigned_username,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), assigned_username)
  );
  return new;
end;
$$;

create trigger auth_user_created_profile
after insert on auth.users
for each row execute function public.create_profile_for_new_user();

create or replace function public.is_velix_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role in ('owner', 'admin', 'editor')
  );
$$;

create or replace function public.has_training_enrollment(target_training_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.enrollments
    where user_id = (select auth.uid())
      and training_id = target_training_id
  );
$$;

revoke all on function public.is_velix_admin() from public;
revoke all on function public.has_training_enrollment(uuid) from public;
grant execute on function public.is_velix_admin() to authenticated;
grant execute on function public.has_training_enrollment(uuid) to authenticated;

create or replace function public.redeem_training_code(target_training_id uuid, submitted_code text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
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

revoke all on function public.redeem_training_code(uuid, text) from public;
grant execute on function public.redeem_training_code(uuid, text) to authenticated;

alter table public.profiles enable row level security;
alter table public.trainings enable row level security;
alter table public.training_videos enable row level security;
alter table public.work_resources enable row level security;
alter table public.enrollments enable row level security;
alter table public.access_codes enable row level security;
alter table public.training_progress enable row level security;
alter table public.admin_invites enable row level security;

grant select on public.profiles to authenticated;
grant update (display_name, username) on public.profiles to authenticated;
grant select on public.trainings to anon, authenticated;
grant insert, update, delete on public.trainings to authenticated;
grant select on public.training_videos to authenticated;
grant insert, update, delete on public.training_videos to authenticated;
grant select on public.work_resources to authenticated;
grant insert, update, delete on public.work_resources to authenticated;
grant select on public.enrollments to authenticated;
grant select, insert, update on public.training_progress to authenticated;
grant select, insert, update, delete on public.access_codes to authenticated;
grant select, insert, update, delete on public.admin_invites to authenticated;

create policy "Profiles are visible to their owner and admins"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_velix_admin()));

create policy "Learners can update their own profile details"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "Published training is visible in the catalog"
on public.trainings for select to anon, authenticated
using (status = 'published' or (select public.is_velix_admin()));

create policy "Admins can create training"
on public.trainings for insert to authenticated
with check ((select public.is_velix_admin()));

create policy "Admins can update training"
on public.trainings for update to authenticated
using ((select public.is_velix_admin()))
with check ((select public.is_velix_admin()));

create policy "Admins can delete training"
on public.trainings for delete to authenticated
using ((select public.is_velix_admin()));

create policy "Enrolled learners and admins can read training videos"
on public.training_videos for select to authenticated
using (
  (select public.is_velix_admin())
  or (select public.has_training_enrollment(training_id))
);

create policy "Admins can manage training videos"
on public.training_videos for all to authenticated
using ((select public.is_velix_admin()))
with check ((select public.is_velix_admin()));

create policy "Enrolled learners and admins can read work resources"
on public.work_resources for select to authenticated
using (
  (select public.is_velix_admin())
  or (select public.has_training_enrollment(training_id))
);

create policy "Admins can manage work resources"
on public.work_resources for all to authenticated
using ((select public.is_velix_admin()))
with check ((select public.is_velix_admin()));

create policy "Learners can see their enrollments and admins can see all"
on public.enrollments for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_velix_admin()));

create policy "Admins can view access codes"
on public.access_codes for select to authenticated
using ((select public.is_velix_admin()));

create policy "Admins can manage access codes"
on public.access_codes for all to authenticated
using ((select public.is_velix_admin()))
with check ((select public.is_velix_admin()));

create policy "Learners can view their own progress and admins can view all"
on public.training_progress for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_velix_admin()));

create policy "Learners can add their own progress for enrolled videos"
on public.training_progress for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.training_videos v
    where v.id = video_id
      and (select public.has_training_enrollment(v.training_id))
  )
);

create policy "Learners can update their own progress for enrolled videos"
on public.training_progress for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.training_videos v
    where v.id = video_id
      and (select public.has_training_enrollment(v.training_id))
  )
);

create policy "Owners can manage admin invitations"
on public.admin_invites for all to authenticated
using (
  exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'owner'
  )
)
with check (
  exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'owner'
  )
);
