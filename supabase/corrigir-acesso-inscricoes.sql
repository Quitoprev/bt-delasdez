-- =====================================================================
-- BT DELAS: fechar o acesso das atletas do Clube às inscrições do Super 8
-- Rodar no Supabase -> SQL Editor (projeto bt-delas).
--
-- Por quê: as regras antigas liberam TUDO para qualquer usuário logado.
-- Desde que o Clube abriu cadastro, toda atleta logada consegue ler
-- nome, telefone e e-mail de todas as inscritas, e alterar ou apagar
-- inscrições, grupos e resultados.
-- =====================================================================

-- 0) Tabela e função de admins (o mesmo que está no clube_gamificacao.sql).
--    Se já existirem, nada muda.
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

drop policy if exists "admin ve admins" on public.admins;
create policy "admin ve admins" on public.admins
  for select using (public.is_admin());

-- 1) ANTES de tudo: garanta que o seu login do painel é admin
--    (troque pelo e-mail que você usa no /painel). Se já fez, não repete.
insert into public.admins (user_id)
select id from auth.users where email = 'SEU_EMAIL_DO_PAINEL'
on conflict (user_id) do nothing;

-- Confira: deve aparecer pelo menos uma linha com o seu e-mail.
select u.email from public.admins a join auth.users u on u.id = a.user_id;

-- 2) Inscrições: só a organização (admins) lê e altera.
--    A página pública continua funcionando, porque usa funções próprias
--    (reservar_vaga, vagas, status_inscricao).
drop policy if exists "org acesso total inscricoes" on public.inscricoes;
drop policy if exists "admin acesso total inscricoes" on public.inscricoes;
create policy "admin acesso total inscricoes" on public.inscricoes
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 3) Estado (grupos e resultados): todos continuam lendo, só admin altera.
drop policy if exists "estado escrita org" on public.estado;
drop policy if exists "estado escrita admin" on public.estado;
create policy "estado escrita admin" on public.estado
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
