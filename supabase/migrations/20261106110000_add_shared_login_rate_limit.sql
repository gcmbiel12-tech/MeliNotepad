-- Limite persistente de tentativas inválidas do acesso compartilhado.
-- A chave de IP é armazenada somente como hash com pepper mantido no servidor.

create table app_private.shared_login_attempts (
  ip_hash text primary key,
  window_started_at timestamptz not null default now(),
  failed_attempts smallint not null default 0,
  blocked_until timestamptz,
  updated_at timestamptz not null default now(),
  constraint shared_login_ip_hash_format check (ip_hash ~ '^[0-9a-f]{64}$'),
  constraint shared_login_attempts_range check (failed_attempts between 0 and 10)
);

alter table app_private.shared_login_attempts enable row level security;
revoke all on table app_private.shared_login_attempts
  from public, anon, authenticated, service_role;

create or replace function public.register_shared_login_attempt(
  p_ip_hash text,
  p_failed boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, auth
as $function$
declare
  v_attempts smallint;
  v_window timestamptz;
  v_blocked_until timestamptz;
  v_now timestamptz := clock_timestamp();
begin
  if coalesce(auth.role(), '') <> 'service_role'
     or p_ip_hash is null
     or p_ip_hash !~ '^[0-9a-f]{64}$'
     or p_failed is null then
    raise exception using errcode = '42501', message = 'Ação não autorizada';
  end if;

  if p_failed then
    insert into app_private.shared_login_attempts
      (ip_hash, window_started_at, failed_attempts, updated_at)
    values (p_ip_hash, v_now, 0, v_now)
    on conflict (ip_hash) do nothing;
  end if;

  select failed_attempts, window_started_at, blocked_until
    into v_attempts, v_window, v_blocked_until
    from app_private.shared_login_attempts
   where ip_hash = p_ip_hash
   for update;

  if not found then
    return true;
  end if;

  if v_blocked_until is not null and v_blocked_until > v_now then
    return false;
  end if;

  if v_window <= v_now - interval '15 minutes' then
    if p_failed then
      update app_private.shared_login_attempts
         set window_started_at = v_now,
             failed_attempts = 1,
             blocked_until = null,
             updated_at = v_now
       where ip_hash = p_ip_hash;
    else
      update app_private.shared_login_attempts
         set window_started_at = v_now,
             failed_attempts = 0,
             blocked_until = null,
             updated_at = v_now
       where ip_hash = p_ip_hash;
    end if;
    return true;
  end if;

  if not p_failed then
    return true;
  end if;

  v_attempts := v_attempts + 1;
  update app_private.shared_login_attempts
     set failed_attempts = v_attempts,
         blocked_until = case
           when v_attempts >= 10 then v_now + interval '15 minutes'
           else null
         end,
         updated_at = v_now
   where ip_hash = p_ip_hash;

  delete from app_private.shared_login_attempts
   where updated_at < v_now - interval '1 day'
     and ip_hash <> p_ip_hash;

  return v_attempts < 10;
end;
$function$;
alter function public.register_shared_login_attempt(text, boolean) owner to postgres;
revoke all on function public.register_shared_login_attempt(text, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.register_shared_login_attempt(text, boolean)
  to service_role;

comment on function public.register_shared_login_attempt(text, boolean) is
  'Rate limit persistente para senha compartilhada: 10 falhas por IP em 15 minutos; somente Edge Function com service_role pode chamar.';
