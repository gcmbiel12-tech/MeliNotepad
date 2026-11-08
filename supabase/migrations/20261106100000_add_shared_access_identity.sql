-- MeliNotepad: identidade técnica explícita para autenticação compartilhada.
-- Não representa um funcionário e não reutiliza a conta administradora pessoal.

create table app_private.shared_access_identities (
  auth_user_id uuid primary key references auth.users(id) on delete restrict,
  display_name text not null default 'Acesso compartilhado',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint shared_access_display_name_nonempty
    check (length(btrim(display_name)) > 0)
);

alter table app_private.shared_access_identities enable row level security;
revoke all on table app_private.shared_access_identities
  from public, anon, authenticated, service_role;

create or replace function app_private.assert_active_employee()
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, auth
as $function$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Ação não autorizada';
  end if;

  perform 1
    from public.employee_accounts ea
    join public.employees e on e.id = ea.employee_id
   where ea.auth_user_id = v_actor
     and ea.status = 'active'
     and e.employment_status = 'active'
   for share of ea, e;

  if found then
    return v_actor;
  end if;

  perform 1
    from app_private.shared_access_identities sai
   where sai.auth_user_id = v_actor
     and sai.is_active = true
   for share;

  if not found then
    raise exception using errcode = '42501', message = 'Ação não autorizada';
  end if;

  return v_actor;
end;
$function$;
alter function app_private.assert_active_employee() owner to postgres;
revoke all on function app_private.assert_active_employee()
  from public, anon, authenticated, service_role;

create or replace function public.get_my_employee_context()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, auth
as $function$
declare
  v_actor uuid := auth.uid();
  v_context jsonb;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Autenticação necessária';
  end if;

  select jsonb_build_object(
           'authorized', true,
           'employeeId', e.id,
           'employeeCode', e.employee_code,
           'fullName', e.full_name,
           'role', ea.access_role,
           'isPrimaryAdmin', ea.is_primary_admin,
           'sharedAccess', false
         )
    into v_context
    from public.employee_accounts ea
    join public.employees e on e.id = ea.employee_id
   where ea.auth_user_id = v_actor
     and ea.status = 'active'
     and e.employment_status = 'active';

  if v_context is not null then
    return v_context;
  end if;

  select jsonb_build_object(
           'authorized', true,
           'employeeId', null,
           'employeeCode', 'COMPARTILHADO',
           'fullName', sai.display_name,
           'role', 'operator',
           'isPrimaryAdmin', false,
           'sharedAccess', true
         )
    into v_context
    from app_private.shared_access_identities sai
   where sai.auth_user_id = v_actor
     and sai.is_active = true;

  if v_context is null then
    return jsonb_build_object(
      'authorized', false,
      'message', 'Acesso ainda não habilitado. Solicite acesso ao administrador.'
    );
  end if;

  return v_context;
end;
$function$;
alter function public.get_my_employee_context() owner to postgres;
revoke all on function public.get_my_employee_context()
  from public, anon, service_role;
grant execute on function public.get_my_employee_context() to authenticated;

comment on table app_private.shared_access_identities is
  'Identidades técnicas autorizadas para acesso compartilhado; não representam funcionários individuais.';
comment on function app_private.assert_active_employee() is
  'Guard interno: exige funcionário ativo ou identidade técnica compartilhada ativa.';
comment on function public.get_my_employee_context() is
  'Retorna contexto do funcionário autenticado ou rótulo explícito da identidade compartilhada.';
