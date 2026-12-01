-- EducaIF: esquema inicial para Supabase Auth + PostgreSQL.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role text not null default 'aluno' check (role in ('aluno', 'instrutor')),
  expertise text not null default '',
  bio text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_role text := new.raw_user_meta_data ->> 'role';
begin
  if requested_role is null or requested_role not in ('aluno', 'instrutor') then
    requested_role := 'aluno';
  end if;

  insert into public.profiles (id, full_name, role, expertise, bio)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    requested_role,
    coalesce(new.raw_user_meta_data ->> 'expertise', ''),
    coalesce(new.raw_user_meta_data ->> 'bio', '')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

create table if not exists public.courses (
  slug text primary key,
  title text not null,
  category text not null,
  level text not null default 'Iniciante',
  hours integer not null default 0 check (hours >= 0),
  source_url text not null,
  created_at timestamptz not null default now()
);

insert into public.courses (slug, title, category, hours, source_url) values
  ('impressao-3d', 'Prototipagem, Impressão 3D e Corte a Laser', 'Tecnologia', 30, 'https://mais.ifmg.edu.br/maisifmg/enrol/index.php?id=583'),
  ('design', 'Design Thinking para Educadores', 'Educação', 20, 'https://www.ev.org.br/cursos/design-thinking-para-educadores'),
  ('excel-pratica', 'Excel na Prática', 'Produtividade', 16, 'https://www.ev.org.br/cursos/excel-na-pratica'),
  ('word-pratica', 'Word na Prática', 'Comunicação', 16, 'https://www.ev.org.br/cursos/word-na-pratica'),
  ('powerpoint-pratica', 'PowerPoint na Prática', 'Design', 16, 'https://www.ev.org.br/cursos/powerpoint-na-pratica'),
  ('excel-basico', 'Microsoft Excel 2016 · Básico', 'Produtividade', 15, 'https://www.ev.org.br/cursos/microsoft-excel-2016-basico')
on conflict (slug) do update set
  title = excluded.title,
  category = excluded.category,
  hours = excluded.hours,
  source_url = excluded.source_url;

create table if not exists public.saved_courses (
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_slug text not null references public.courses (slug) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, course_slug)
);

create table if not exists public.course_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_slug text not null references public.courses (slug) on delete cascade,
  progress numeric(5,2) not null default 0 check (progress >= 0 and progress <= 100),
  updated_at timestamptz not null default now(),
  primary key (user_id, course_slug)
);

create table if not exists public.instructor_drafts (
  id uuid primary key default gen_random_uuid(),
  instructor_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  category text not null,
  description text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 120),
  email text not null check (length(email) between 3 and 254),
  subject text not null check (length(subject) between 2 and 120),
  message text not null check (length(message) between 5 and 5000),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.saved_courses enable row level security;
alter table public.course_progress enable row level security;
alter table public.instructor_drafts enable row level security;
alter table public.contact_messages enable row level security;

create policy "Users can read their profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "Anyone can read the course catalog"
  on public.courses for select to anon, authenticated
  using (true);

create policy "Users manage their saved courses"
  on public.saved_courses for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own progress"
  on public.course_progress for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Instructors manage their drafts"
  on public.instructor_drafts for all to authenticated
  using (
    (select auth.uid()) = instructor_id
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'instrutor')
  )
  with check (
    (select auth.uid()) = instructor_id
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'instrutor')
  );

create policy "Visitors can send contact messages"
  on public.contact_messages for insert to anon, authenticated
  with check (true);
