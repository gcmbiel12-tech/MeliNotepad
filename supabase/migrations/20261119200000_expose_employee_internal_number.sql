-- Exposição controlada do identificador interno nas consultas de identidade.
-- Mantém o acesso restrito ao próprio funcionário e aos administradores ativos.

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
           'internalNumber', e.internal_number,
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
           'internalNumber', null,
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

-- A função muda o formato de retorno; é necessário recriá-la.
drop function public.list_pending_access_requests();
create function public.list_pending_access_requests()
returns table (
  request_id uuid,
  employee_code text,
  requested_at timestamptz,
  requester_id uuid,
  requester_email text,
  internal_number integer,
  employee_name text
)
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, auth
as $function$
begin
  perform app_private.assert_active_administrator();
  return query
    select ar.id,
           ar.requested_employee_code,
           ar.requested_at,
           ar.requested_by,
           u.email,
           e.internal_number,
           e.full_name
      from public.access_requests ar
      join auth.users u on u.id = ar.requested_by
      left join public.employees e
        on e.employee_code = ar.requested_employee_code
     where ar.status = 'pending' and ar.requested_by is not null
     order by ar.requested_at, ar.id;
end;
$function$;
alter function public.list_pending_access_requests() owner to postgres;
revoke all on function public.list_pending_access_requests()
  from public, anon, service_role;
grant execute on function public.list_pending_access_requests() to authenticated;

comment on function public.get_my_employee_context() is
  'Retorna contexto do funcionário autenticado, incluindo identificador interno, ou rótulo explícito da identidade compartilhada.';
comment on function public.list_pending_access_requests() is
  'Lista solicitações pendentes apenas para administradores ativos; inclui o identificador interno quando o cadastro do funcionário já existe.';
