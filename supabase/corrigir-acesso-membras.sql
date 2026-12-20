-- =====================================================================
-- BT DELAS: fechar o acesso à lista de membras (tabela atletas antiga)
-- Rodar no Supabase -> SQL Editor. Pode rodar de novo sem problema.
--
-- Por quê: as regras "org le atletas" e "org escreve atletas" liberam
-- tudo (true). Qualquer conta logada lê nome, WhatsApp, e-mail, bairro
-- e aniversário das membras, e pode apagar ou alterar cadastros.
-- O cadastro público (/cadastro) continua funcionando, porque usa a
-- função cadastrar_atleta.
-- =====================================================================

drop policy if exists "org le atletas" on public.atletas;
drop policy if exists "org escreve atletas" on public.atletas;
drop policy if exists "admin le atletas" on public.atletas;
drop policy if exists "admin escreve atletas" on public.atletas;

create policy "admin le atletas" on public.atletas
  for select to authenticated using (public.is_admin());
create policy "admin escreve atletas" on public.atletas
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Confira: devem aparecer só as duas regras novas.
select policyname, cmd, qual from pg_policies
where schemaname = 'public' and tablename = 'atletas';
