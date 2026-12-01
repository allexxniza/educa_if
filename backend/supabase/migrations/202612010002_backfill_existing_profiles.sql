-- Garante um perfil para contas Auth criadas antes do trigger de perfis.
insert into public.profiles (id, full_name, role, expertise, bio)
select
  u.id,
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', split_part(u.email, '@', 1), ''),
  case
    when u.raw_user_meta_data ->> 'role' in ('aluno', 'instrutor') then u.raw_user_meta_data ->> 'role'
    else 'aluno'
  end,
  coalesce(u.raw_user_meta_data ->> 'expertise', ''),
  coalesce(u.raw_user_meta_data ->> 'bio', '')
from auth.users u
on conflict (id) do nothing;
