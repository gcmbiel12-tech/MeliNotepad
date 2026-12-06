-- Remove execução pública indevida da função auxiliar criada pelo RLS automático.
-- O event trigger continua executando como owner; clientes não devem chamá-la via RPC.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated, service_role;
