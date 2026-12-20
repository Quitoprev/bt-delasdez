-- =====================================================================
-- CLUBE BT DELAS — Torneios com prioridade para as atletas do Clube
-- Rodar DEPOIS de clube_gamificacao.sql (usa is_admin() e clube_atletas).
-- Pode rodar de novo sem quebrar.
--
-- Como funciona a prioridade:
--   abertura_clube  -> só atletas com conta no Clube se inscrevem
--   abertura_geral  -> abre para todas (padrão: 24h depois da do Clube)
-- As inscrições continuam na tabela inscricoes (a mesma do painel),
-- agora com o torneio e a atleta do Clube ligados a cada linha.
-- =====================================================================

create table if not exists public.torneios (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null,                     -- ex.: 'Super 8 BT Delas — Janeiro'
  tipo            text not null default 'super8' check (tipo in ('super8','outro')),
  data_hora       timestamptz not null,              -- dia e hora do torneio
  local           text,                              -- ex.: 'Top Sports Academy'
  descricao       text,                              -- regulamento resumido
  valor           numeric(10,2),                     -- inscrição em R$
  vagas_c         int not null default 0,
  vagas_d         int not null default 0,
  abertura_clube  timestamptz,                       -- vazio = sem inscrição pelo Clube
  abertura_geral  timestamptz,                       -- vazio = 24h depois da abertura do Clube
  encerramento    timestamptz,                       -- vazio = até o início do torneio
  link_externo    text,                              -- para torneios de outras organizações
  ativo           boolean not null default true,
  criado_em       timestamptz not null default now()
);
alter table public.torneios enable row level security;

drop policy if exists "todos veem torneios ativos" on public.torneios;
create policy "todos veem torneios ativos" on public.torneios
  for select using (ativo or public.is_admin());

drop policy if exists "admin gerencia torneios" on public.torneios;
create policy "admin gerencia torneios" on public.torneios
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Liga cada inscrição ao torneio e, quando vier do Clube, à atleta
alter table public.inscricoes add column if not exists torneio_id uuid references public.torneios(id) on delete set null;
alter table public.inscricoes add column if not exists atleta_id  uuid references public.clube_atletas(id) on delete set null;
alter table public.inscricoes add column if not exists pelo_clube boolean not null default false;

create unique index if not exists inscricoes_uma_por_atleta
  on public.inscricoes (torneio_id, atleta_id)
  where torneio_id is not null and atleta_id is not null;

-- Situação de um torneio agora: 'em_breve', 'clube', 'geral', 'encerrado' ou 'sem_inscricao'
create or replace function public.fase_torneio(t public.torneios)
returns text language sql stable as $$
  select case
    when t.abertura_clube is null then 'sem_inscricao'
    when now() >= coalesce(t.encerramento, t.data_hora) then 'encerrado'
    when now() >= coalesce(t.abertura_geral, t.abertura_clube + interval '24 hours') then 'geral'
    when now() >= t.abertura_clube then 'clube'
    else 'em_breve'
  end
$$;

-- Lista para a aba Torneios: dados, fase, vagas restantes e a inscrição da atleta logada
create or replace function public.torneios_clube()
returns table (
  id uuid, nome text, tipo text, data_hora timestamptz, local text, descricao text,
  valor numeric, vagas_c int, vagas_d int, restam_c int, restam_d int,
  abertura_clube timestamptz, abertura_geral timestamptz, fase text, link_externo text,
  minha_categoria text, meu_status text
)
language sql stable security definer set search_path = public as $$
  select t.id, t.nome, t.tipo, t.data_hora, t.local, t.descricao, t.valor, t.vagas_c, t.vagas_d,
         greatest(t.vagas_c - (select count(*) from inscricoes i where i.torneio_id = t.id and i.categoria = 'C' and i.status <> 'espera'), 0)::int,
         greatest(t.vagas_d - (select count(*) from inscricoes i where i.torneio_id = t.id and i.categoria = 'D' and i.status <> 'espera'), 0)::int,
         t.abertura_clube,
         coalesce(t.abertura_geral, t.abertura_clube + interval '24 hours'),
         public.fase_torneio(t),
         t.link_externo,
         m.categoria, m.status
  from torneios t
  left join lateral (
    select i.categoria, i.status from inscricoes i
    where i.torneio_id = t.id and i.atleta_id = auth.uid()
    limit 1
  ) m on true
  where t.ativo and t.data_hora > now() - interval '1 day'
  order by t.data_hora
$$;

-- Inscrição pelo Clube: usa nome, WhatsApp e e-mail do perfil da atleta logada
create or replace function public.inscrever_no_torneio(p_torneio uuid, p_cat text)
returns text   -- 'pendente' (vaga garantida, falta pagar) ou 'espera'
language plpgsql security definer set search_path = public as $$
declare
  t torneios;
  a clube_atletas;
  v_fase text; v_limite int; v_usadas int; v_status text;
begin
  if auth.uid() is null then raise exception 'precisa_entrar'; end if;
  select * into a from clube_atletas where id = auth.uid();
  if not found then raise exception 'sem_perfil'; end if;
  if a.whatsapp is null or length(a.whatsapp) < 10 then raise exception 'sem_whatsapp'; end if;

  select * into t from torneios where id = p_torneio and ativo;
  if not found then raise exception 'torneio_nao_encontrado'; end if;
  if p_cat not in ('C','D') then raise exception 'categoria_invalida'; end if;

  v_fase := fase_torneio(t);
  if v_fase = 'em_breve' then raise exception 'inscricoes_fechadas'; end if;
  if v_fase in ('encerrado','sem_inscricao') then raise exception 'inscricoes_encerradas'; end if;

  if exists (select 1 from inscricoes where torneio_id = t.id and atleta_id = a.id) then
    raise exception 'ja_inscrita';
  end if;

  perform pg_advisory_xact_lock(hashtext('vaga_' || t.id::text || '_' || p_cat)::bigint);
  v_limite := case p_cat when 'C' then t.vagas_c else t.vagas_d end;
  select count(*) into v_usadas from inscricoes
   where torneio_id = t.id and categoria = p_cat and status <> 'espera';
  v_status := case when v_usadas < v_limite then 'pendente' else 'espera' end;

  insert into inscricoes (nome, telefone, email, categoria, status, torneio_id, atleta_id, pelo_clube)
  values (a.nome,
          a.whatsapp,
          (select email from auth.users where id = a.id),
          p_cat, v_status, t.id, a.id, true);
  return v_status;
end $$;

revoke all on function public.inscrever_no_torneio(uuid, text) from public, anon;
grant execute on function public.inscrever_no_torneio(uuid, text) to authenticated;
grant execute on function public.torneios_clube() to authenticated;

-- =====================================================================
-- COMO CADASTRAR UM TORNEIO (Table Editor -> torneios, ou SQL):
--
-- insert into public.torneios (nome, data_hora, local, valor, vagas_c, vagas_d, abertura_clube)
-- values ('Super 8 BT Delas — Janeiro', '2027-01-17 15:00-03', 'Top Sports Academy',
--         30, 24, 16, '2027-01-05 12:00-03');
--
-- Com isso as atletas do Clube se inscrevem a partir de 05/01 às 12h e
-- a abertura geral é 24h depois. Para outro prazo, preencha abertura_geral.
-- =====================================================================
