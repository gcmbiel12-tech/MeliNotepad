-- Validação transacional do limite de tentativas da senha compartilhada; somente Supabase local.
-- Get-Content -Raw -Encoding UTF8 tests\supabase-shared-login-rate-limit-validation.sql | docker exec -i supabase_db_MeliNotepad psql -U postgres -d postgres -v ON_ERROR_STOP=1
begin;

do $test$
declare
  v_ip_hash constant text := repeat('a', 64);
  v_allowed boolean;
  v_attempt integer;
begin
  perform set_config('request.jwt.claim.role', 'service_role', true);

  v_allowed := public.register_shared_login_attempt(v_ip_hash, false);
  if v_allowed is not true then
    raise exception 'Falha: primeiro acesso sem histórico deveria ser permitido.';
  end if;

  for v_attempt in 1..9 loop
    v_allowed := public.register_shared_login_attempt(v_ip_hash, true);
    if v_allowed is not true then
      raise exception 'Falha: bloqueio ocorreu antes da décima tentativa inválida.';
    end if;
  end loop;

  v_allowed := public.register_shared_login_attempt(v_ip_hash, true);
  if v_allowed is not false then
    raise exception 'Falha: décima tentativa inválida deveria bloquear o IP.';
  end if;

  v_allowed := public.register_shared_login_attempt(v_ip_hash, false);
  if v_allowed is not false then
    raise exception 'Falha: IP bloqueado ainda recebeu autorização.';
  end if;

  update app_private.shared_login_attempts
     set window_started_at = now() - interval '16 minutes',
         blocked_until = now() - interval '1 minute'
   where ip_hash = v_ip_hash;

  v_allowed := public.register_shared_login_attempt(v_ip_hash, false);
  if v_allowed is not true then
    raise exception 'Falha: janela expirada não foi liberada.';
  end if;

  if has_table_privilege('service_role', 'app_private.shared_login_attempts', 'SELECT')
     or has_table_privilege('authenticated', 'app_private.shared_login_attempts', 'SELECT')
     or has_function_privilege('authenticated', 'public.register_shared_login_attempt(text, boolean)', 'EXECUTE')
     or has_function_privilege('anon', 'public.register_shared_login_attempt(text, boolean)', 'EXECUTE') then
    raise exception 'Falha de segurança: tabela ou função de rate limit com grants incorretos.';
  end if;

  raise notice 'OK: 10 falhas por IP bloqueiam por 15 minutos; grants restritos ao backend.';
end
$test$;

rollback;
