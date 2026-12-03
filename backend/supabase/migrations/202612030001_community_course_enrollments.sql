-- Matriculas de alunos em cursos publicados por instrutores da comunidade.
create table if not exists public.course_enrollments (
  student_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.instructor_drafts (id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  primary key (student_id, course_id)
);

create or replace function public.is_student(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_user_id
      and p.role = 'aluno'
  );
$$;

revoke all on function public.is_student(uuid) from public;
grant execute on function public.is_student(uuid) to authenticated;

alter table public.course_enrollments enable row level security;
grant select, insert, delete on table public.course_enrollments to authenticated;

drop policy if exists "Students read their community enrollments"
  on public.course_enrollments;
drop policy if exists "Students enroll in published community courses"
  on public.course_enrollments;
drop policy if exists "Students withdraw from their community courses"
  on public.course_enrollments;

create policy "Students read their community enrollments"
  on public.course_enrollments
  for select
  to authenticated
  using (
    student_id = (select auth.uid())
    and public.is_student((select auth.uid()))
  );

create policy "Students enroll in published community courses"
  on public.course_enrollments
  for insert
  to authenticated
  with check (
    student_id = (select auth.uid())
    and public.is_student((select auth.uid()))
    and exists (
      select 1
      from public.instructor_drafts d
      where d.id = course_id
        and d.status = 'publicado'
    )
  );

create policy "Students withdraw from their community courses"
  on public.course_enrollments
  for delete
  to authenticated
  using (
    student_id = (select auth.uid())
    and public.is_student((select auth.uid()))
  );
