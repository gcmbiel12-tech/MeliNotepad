const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
function resposta(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}
async function compararSegredo(recebido: string, esperado: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(recebido)),
    crypto.subtle.digest("SHA-256", encoder.encode(esperado)),
  ]);
  const bytesA = new Uint8Array(a);
  const bytesB = new Uint8Array(b);
  let diferenca = 0;
  for (let i = 0; i < bytesA.length; i++) diferenca |= bytesA[i] ^ bytesB[i];
  return diferenca === 0;
}
async function verificarLimite(
  url: string,
  serviceRoleKey: string,
  pepper: string,
  request: Request,
  falhou: boolean,
): Promise<boolean> {
  const ip = request.headers.get("cf-connecting-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0].trim()
    || "unknown";
  const input = new TextEncoder().encode(ip + ":" + pepper);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", input));
  const ipHash = Array.from(digest).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const response = await fetch(url.replace(/\/$/, "") + "/rest/v1/rpc/register_shared_login_attempt", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: serviceRoleKey,
      Authorization: "Bearer " + serviceRoleKey,
    },
    body: JSON.stringify({ p_ip_hash: ipHash, p_failed: falhou }),
  });
  if (!response.ok) {
    console.error("Falha ao verificar limite de tentativas:", response.status);
    throw new Error("Rate limit indisponível");
  }
  return (await response.json()) === true;
}
Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return resposta(405, { message: "Método não permitido." });
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const publicApiKey = Deno.env.get("SHARED_LOGIN_PUBLIC_API_KEY") || anonKey;
  const senhaCompartilhada = Deno.env.get("SHARED_ACCESS_PASSWORD");
  const emailTecnico = Deno.env.get("SHARED_AUTH_EMAIL");
  const senhaTecnica = Deno.env.get("SHARED_AUTH_PASSWORD");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const rateLimitPepper = Deno.env.get("SHARED_ACCESS_RATE_LIMIT_PEPPER");
  if (request.headers.get("apikey") !== publicApiKey) return resposta(401, { message: "Chave pública inválida." });
  if (!url || !publicApiKey || !senhaCompartilhada || senhaCompartilhada.length < 12 || !emailTecnico || !senhaTecnica || !serviceRoleKey || !rateLimitPepper || rateLimitPepper.length < 32) {
    return resposta(503, { message: "Acesso compartilhado ainda não configurado no servidor." });
  }
  let body: { password?: unknown };
  try { body = await request.json(); }
  catch { return resposta(400, { message: "Solicitação inválida." }); }
  const senhaRecebida = typeof body.password === "string" ? body.password : "";
  if (!senhaRecebida || senhaRecebida.length > 1024) {
    return resposta(400, { message: "Informe a senha de acesso." });
  }
  try {
    if (!(await verificarLimite(url, serviceRoleKey, rateLimitPepper, request, false))) {
      return resposta(429, { message: "Muitas tentativas. Aguarde 15 minutos antes de tentar novamente." });
    }
  } catch {
    return resposta(503, { message: "Não foi possível validar o limite de tentativas." });
  }

  if (!(await compararSegredo(senhaRecebida, senhaCompartilhada))) {
    try {
      const permitido = await verificarLimite(url, serviceRoleKey, rateLimitPepper, request, true);
      if (!permitido) return resposta(429, { message: "Muitas tentativas. Aguarde 15 minutos antes de tentar novamente." });
    } catch {
      return resposta(503, { message: "Não foi possível registrar a tentativa." });
    }
    return resposta(401, { message: "Senha de acesso inválida." });
  }
  try {
    const authResponse = await fetch(
      url.replace(/\/$/, "") + "/auth/v1/token?grant_type=password",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: publicApiKey },
        body: JSON.stringify({ email: emailTecnico, password: senhaTecnica }),
      },
    );
    const session = await authResponse.json().catch(() => null);
    if (!authResponse.ok || !session?.access_token || !session?.refresh_token) {
      console.error("Falha ao autenticar identidade técnica:", authResponse.status);
      return resposta(503, { message: "Não foi possível iniciar a sessão compartilhada." });
    }
    return resposta(200, session);
  } catch (error) {
    console.error("Falha no serviço de acesso compartilhado:", error);
    return resposta(503, { message: "Serviço de acesso temporariamente indisponível." });
  }
});
