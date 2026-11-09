-- Add QR Sacas to the existing versioned snapshot mechanism.
-- Existing module data remains local until the user explicitly selects a sync action.

alter table public.module_snapshots
  drop constraint if exists module_snapshots_module_name_check;

alter table public.module_snapshots
  add constraint module_snapshots_module_name_check
  check (module_name in ('nex', 'xpt', 'intervalos', 'qr-sacas'));

create or replace function public.get_module_snapshot(p_module_name text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, auth
as $function$
declare
  v_snapshot public.module_snapshots%rowtype;
begin
  perform app_private.assert_active_employee();
  if p_module_name is null or p_module_name not in ('nex', 'xpt', 'intervalos', 'qr-sacas') then
    raise exception using errcode = '22023', message = 'Modulo invalido';
  end if;
  select * into v_snapshot from public.module_snapshots where module_name = p_module_name;
  if not found then
    return jsonb_build_object('module', p_module_name, 'version', 0, 'payload', null, 'updatedAt', null);
  end if;
  return jsonb_build_object('module', v_snapshot.module_name, 'version', v_snapshot.version, 'payload', v_snapshot.payload, 'updatedAt', v_snapshot.updated_at);
end;
$function$;
alter function public.get_module_snapshot(text) owner to postgres;
revoke all on function public.get_module_snapshot(text) from public, anon, service_role;
grant execute on function public.get_module_snapshot(text) to authenticated;

create or replace function public.save_module_snapshot(
  p_module_name text,
  p_expected_version integer,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, auth
as $function$
declare
  v_actor uuid;
  v_version integer;
  v_updated_at timestamptz;
begin
  v_actor := app_private.assert_active_employee();
  if p_module_name is null or p_module_name not in ('nex', 'xpt', 'intervalos', 'qr-sacas') then
    raise exception using errcode = '22023', message = 'Modulo invalido';
  end if;
  if p_expected_version is null or p_expected_version < 0 then
    raise exception using errcode = '22023', message = 'Versao esperada invalida';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = '22023', message = 'Dados do modulo invalidos';
  end if;
  if octet_length(p_payload::text) > 10000000 then
    raise exception using errcode = '22023', message = 'O snapshot excede o limite de 10 MB';
  end if;

  if p_module_name = 'nex' and (
       jsonb_typeof(p_payload -> 'versao') is distinct from 'number'
       or not (p_payload ? 'currentSession')
       or jsonb_typeof(p_payload -> 'history') is distinct from 'array'
     ) then
    raise exception using errcode = '22023', message = 'Estrutura NEX invalida';
  elsif p_module_name = 'xpt' and (
       jsonb_typeof(p_payload -> 'versao') is distinct from 'number'
       or jsonb_typeof(p_payload -> 'rev') is distinct from 'number'
       or jsonb_typeof(p_payload -> 'operacoes') is distinct from 'array'
     ) then
    raise exception using errcode = '22023', message = 'Estrutura XPT invalida';
  elsif p_module_name = 'intervalos' and (
       jsonb_typeof(p_payload -> 'versao') is distinct from 'number'
       or jsonb_typeof(p_payload -> 'funcionarios') is distinct from 'array'
       or jsonb_typeof(p_payload -> 'intervalos') is distinct from 'array'
       or jsonb_typeof(p_payload -> 'setores') is distinct from 'array'
     ) then
    raise exception using errcode = '22023', message = 'Estrutura Intervalos invalida';
  elsif p_module_name = 'qr-sacas' and (
       p_payload -> 'versao' is distinct from '1'::jsonb
       or jsonb_typeof(p_payload -> 'rotas') is distinct from 'array'
     ) then
    raise exception using errcode = '22023', message = 'Estrutura QR Sacas invalida';
  end if;

  if p_expected_version = 0 then
    begin
      insert into public.module_snapshots (module_name, payload, updated_by)
      values (p_module_name, p_payload, v_actor)
      returning version, updated_at into v_version, v_updated_at;
    exception when unique_violation then
      raise exception using errcode = '40001', message = 'CONFLICT: o modulo ja foi salvo em outro dispositivo';
    end;
  else
    update public.module_snapshots
       set payload = p_payload, updated_by = v_actor
     where module_name = p_module_name and version = p_expected_version
    returning version, updated_at into v_version, v_updated_at;
    if not found then
      raise exception using errcode = '40001', message = 'CONFLICT: os dados mudaram em outro dispositivo; recarregue antes de salvar';
    end if;
  end if;
  return jsonb_build_object('module', p_module_name, 'version', v_version, 'updatedAt', v_updated_at);
end;
$function$;
alter function public.save_module_snapshot(text, integer, jsonb) owner to postgres;
revoke all on function public.save_module_snapshot(text, integer, jsonb) from public, anon, service_role;
grant execute on function public.save_module_snapshot(text, integer, jsonb) to authenticated;
comment on function public.save_module_snapshot(text, integer, jsonb) is
  'Saves versioned module snapshots for NEX, XPT, Intervalos and QR Sacas; requires an active identity and expected version.';