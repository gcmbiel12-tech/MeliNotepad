-- Validação transacional da identidade técnica compartilhada; somente Supabase local.
-- Get-Content -Raw -Encoding UTF8 tests\supabase-shared-access-validation.sql | docker exec -i supabase_db_MeliNotepad psql -U postgres -d postgres -v ON_ERROR_STOP=1
begin;

do $test$
declare
  v_actor constant uuid := '10000000-0000-4000-8000-000000000031';
  v_context jsonb;
  v_denied boolean := false;
begin
  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values (
    v_actor, 'authenticated', 'authenticated', 'shared-access-test@melinotepad.invalid',
    '', now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );

  insert into app_private.shared_access_identities (auth_user_id)
  values (v_actor);

  perform set_config('request.jwt.claim.sub', v_actor::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  v_context := public.get_my_employee_context();
  if coalesce((v_context ->> 'authorized')::boolean, false) is not true
     or v_context ->> 'employeeCode' <> 'COMPARTILHADO'
     or v_context ->> 'fullName' <> 'Acesso compartilhado'
     or v_context ->> 'role' <> 'operator'
     or coalesce((v_context ->> 'sharedAccess')::boolean, false) is not true then
    raise exception 'Falha: contexto da identidade compartilhada está incorreto.';
  end if;

  if app_private.assert_active_employee() <> v_actor then
    raise exception 'Falha: guard interno não aceitou a identidade compartilhada ativa.';
  end if;

  update app_private.shared_access_identities
     set is_active = false
   where auth_user_id = v_actor;

  v_context := public.get_my_employee_context();
  if coalesce((v_context ->> 'authorized')::boolean, true) is not false then
    raise exception 'Falha: identidade compartilhada desativada continua autorizada.';
  end if;

  begin
    perform app_private.assert_active_employee();
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'Falha de segurança: guard aceitou identidade compartilhada desativada.';
  end if;

  if has_table_privilege('authenticated', 'app_private.shared_access_identities', 'SELECT')
     or has_table_privilege('authenticated', 'app_private.shared_access_identities', 'INSERT')
     or has_table_privilege('anon', 'app_private.shared_access_identities', 'SELECT')
     or has_table_privilege('service_role', 'app_private.shared_access_identities', 'SELECT')
     or has_function_privilege('authenticated', 'app_private.assert_active_employee()', 'EXECUTE')
     or has_function_privilege('anon', 'public.get_my_employee_context()', 'EXECUTE')
     or has_function_privilege('service_role', 'public.get_my_employee_context()', 'EXECUTE') then
    raise exception 'Falha de segurança: tabela ou funções com grants incorretos.';
  end if;

  raise notice 'OK: identidade compartilhada ativa, bloqueio por desativação e grants fechados.';
end
$test$;

rollback;
