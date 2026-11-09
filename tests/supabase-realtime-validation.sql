-- Validação estrutural do Realtime para os snapshots compartilhados.
-- Executar no SQL Editor do projeto Supabase após aplicar a migration correspondente.

do $validation$
declare
  v_policy record;
begin
  if to_regclass('public.module_snapshots') is null then
    raise exception 'Tabela public.module_snapshots não encontrada.';
  end if;

  if not has_table_privilege('authenticated', 'public.module_snapshots', 'SELECT') then
    raise exception 'A role authenticated não possui SELECT em module_snapshots.';
  end if;

  select *
    into v_policy
    from pg_policies
   where schemaname = 'public'
     and tablename = 'module_snapshots'
     and policyname = 'active employees read module snapshots';

  if not found then
    raise exception 'Política RLS de leitura para funcionários ativos não encontrada.';
  end if;

  if not ('authenticated' = any(v_policy.roles)) then
    raise exception 'A política RLS não está atribuída à role authenticated.';
  end if;

  if position('get_my_employee_context' in coalesce(v_policy.qual, '')) = 0 then
    raise exception 'A política RLS não valida o contexto operacional do usuário.';
  end if;

  if not exists (
    select 1
      from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'module_snapshots'
  ) then
    raise exception 'module_snapshots não está na publicação supabase_realtime.';
  end if;

  raise notice 'OK: SELECT restrito por RLS e publicação Realtime configurada.';
end;
$validation$;
