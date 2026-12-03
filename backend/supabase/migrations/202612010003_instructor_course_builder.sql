-- Campos usados pelo construtor de cursos no painel do instrutor.
alter table public.instructor_drafts
  add column if not exists audience text not null default '',
  add column if not exists objective text not null default '',
  add column if not exists modules jsonb not null default '[]'::jsonb,
  add column if not exists status text not null default 'rascunho'
    check (status in ('rascunho', 'publicado'));

-- A função SECURITY DEFINER consulta a função do perfil sem depender das
-- políticas RLS de leitura de profiles ao validar quem pode salvar rascunhos.
create or replace function public.is_instructor(p_user_id uuid)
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
      and p.role = 'instrutor'
  );
$$;

revoke all on function public.is_instructor(uuid) from public;
grant execute on function public.is_instructor(uuid) to authenticated;

alter table public.instructor_drafts enable row level security;
grant select, insert, update, delete on table public.instructor_drafts to authenticated;
grant select on table public.instructor_drafts to anon;

drop policy if exists "Instructors manage their drafts"
  on public.instructor_drafts;
drop policy if exists "Instructors manage their own drafts"
  on public.instructor_drafts;
drop policy if exists "Anyone can read published instructor courses"
  on public.instructor_drafts;

create policy "Instructors manage their drafts"
  on public.instructor_drafts
  for all
  to authenticated
  using (
    instructor_id = (select auth.uid())
    and public.is_instructor((select auth.uid()))
  )
  with check (
    instructor_id = (select auth.uid())
    and public.is_instructor((select auth.uid()))
  );

create policy "Anyone can read published instructor courses"
  on public.instructor_drafts
  for select
  to anon, authenticated
  using (status = 'publicado');
