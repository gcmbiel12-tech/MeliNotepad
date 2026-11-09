-- Habilita notificações Realtime para snapshots dos módulos.
-- A leitura continua restrita a identidades operacionais autorizadas pela RPC já existente.

grant select on table public.module_snapshots to authenticated;

drop policy if exists "active employees read module snapshots" on public.module_snapshots;
create policy "active employees read module snapshots"
on public.module_snapshots
for select
to authenticated
using (
  coalesce((public.get_my_employee_context() ->> 'authorized')::boolean, false)
);

do $publication$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'module_snapshots'
  ) then
    alter publication supabase_realtime add table public.module_snapshots;
  end if;
end;
$publication$;

comment on policy "active employees read module snapshots" on public.module_snapshots is
  'Permite receber snapshots via Realtime somente a identidades operacionais autorizadas.';
