const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const env = {
  SUPABASE_URL: 'https://project.example.supabase.co',
  SUPABASE_ANON_KEY: 'anon-public-key',
  SHARED_ACCESS_PASSWORD: 'senha-compartilhada-forte',
  SHARED_AUTH_EMAIL: 'shared@example.invalid',
  SHARED_AUTH_PASSWORD: 'senha-tecnica-forte',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-secret',
  SHARED_ACCESS_RATE_LIMIT_PEPPER: 'pepper-secreto-com-mais-de-32-caracteres'
};

let handler;
globalThis.Deno = {
  serve(fn) { handler = fn; },
  env: { get(name) { return env[name] || undefined; } }
};

const functionPath = path.resolve(__dirname, '../../supabase/functions/shared-login/index.ts');
let importError = null;
const functionLoaded = import(pathToFileURL(functionPath).href).catch((error) => { importError = error; });

function request(body, headers = {}) {
  return new Request('https://project.example.supabase.co/functions/v1/shared-login', {
    method: 'POST',
    headers: { apikey: 'anon-public-key', 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

test('Edge Function shared-login', async (t) => {
  await functionLoaded;
  assert.equal(typeof handler, 'function');

  const originalFetch = globalThis.fetch;
  const originalEnv = { ...env };

  t.after(() => {
    globalThis.fetch = originalFetch;
    Object.assign(env, originalEnv);
  });

  await t.test('responde preflight CORS sem acessar serviços', async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls += 1; return jsonResponse({}); };
    const response = await handler(new Request('https://project.example.supabase.co/functions/v1/shared-login', { method: 'OPTIONS' }));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(calls, 0);
  });

  await t.test('recusa método diferente de POST', async () => {
    const response = await handler(new Request('https://project.example.supabase.co/functions/v1/shared-login', { method: 'GET' }));
    assert.equal(response.status, 405);
  });

  await t.test('recusa chave pública diferente da configurada', async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls += 1; return jsonResponse({}); };
    const response = await handler(request({ password: 'senha-compartilhada-forte' }, { apikey: 'chave-errada' }));
    assert.equal(response.status, 401);
    assert.equal(calls, 0);
  });

  await t.test('aceita chave publishable quando configurada e a utiliza na autenticação técnica', async () => {
    env.SHARED_LOGIN_PUBLIC_API_KEY = 'sb_publishable_test';
    const calls = [];
    globalThis.fetch = async (url, options) => {
      calls.push({ url: String(url), options });
      if (String(url).includes('/register_shared_login_attempt')) return jsonResponse(true);
      return jsonResponse({ access_token: 'publishable-session', refresh_token: 'refresh', expires_in: 3600 });
    };
    const response = await handler(request(
      { password: 'senha-compartilhada-forte' },
      { apikey: 'sb_publishable_test' }
    ));
    assert.equal(response.status, 200);
    assert.equal(calls[1].options.headers.apikey, 'sb_publishable_test');
    delete env.SHARED_LOGIN_PUBLIC_API_KEY;
  });
  await t.test('aceita senha compartilhada tempor?ria de quatro d?gitos', async () => {
    env.SHARED_ACCESS_PASSWORD = '1234';
    globalThis.fetch = async (url) => {
      if (String(url).includes('/register_shared_login_attempt')) return jsonResponse(true);
      return jsonResponse({ access_token: 'access', refresh_token: 'refresh', expires_in: 3600 });
    };
    const response = await handler(request({ password: '1234' }));
    assert.equal(response.status, 200);
    env.SHARED_ACCESS_PASSWORD = originalEnv.SHARED_ACCESS_PASSWORD;
  });

  await t.test('falha fechada quando a senha configurada tem menos de quatro caracteres', async () => {
    env.SHARED_ACCESS_PASSWORD = '123';
    const response = await handler(request({ password: '123' }));
    assert.equal(response.status, 503);
    env.SHARED_ACCESS_PASSWORD = originalEnv.SHARED_ACCESS_PASSWORD;
  });

  await t.test('falha fechada quando secrets estão incompletos', async () => {
    env.SHARED_ACCESS_RATE_LIMIT_PEPPER = '';
    const response = await handler(request({ password: 'senha-compartilhada-forte' }));
    assert.equal(response.status, 503);
    env.SHARED_ACCESS_RATE_LIMIT_PEPPER = originalEnv.SHARED_ACCESS_RATE_LIMIT_PEPPER;
  });

  await t.test('registra tentativa inválida e não autentica a identidade técnica', async () => {
    const calls = [];
    globalThis.fetch = async (url, options) => {
      calls.push({ url: String(url), options });
      return jsonResponse(true);
    };
    const response = await handler(request({ password: 'senha-incorreta' }));
    assert.equal(response.status, 401);
    assert.deepEqual(calls.map((call) => JSON.parse(call.options.body).p_failed), [false, true]);
    assert.equal(calls.some((call) => call.url.includes('/auth/v1/token')), false);
    assert.equal(calls[0].options.headers.Authorization, 'Bearer service-role-secret');
  });

  await t.test('bloqueia antes de comparar senha quando o IP atingiu o limite', async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls += 1; return jsonResponse(false); };
    const response = await handler(request({ password: 'senha-compartilhada-forte' }));
    assert.equal(response.status, 429);
    assert.equal(calls, 1);
  });

  await t.test('emite sessão técnica somente após senha correta e rate limit disponível', async () => {
    const calls = [];
    const session = {
      access_token: 'jwt-access-tecnico',
      refresh_token: 'jwt-refresh-tecnico',
      expires_in: 3600,
      user: { id: 'shared-user-id', email: 'shared@example.invalid' }
    };
    globalThis.fetch = async (url, options) => {
      calls.push({ url: String(url), options });
      if (String(url).includes('/register_shared_login_attempt')) return jsonResponse(true);
      if (String(url).includes('/auth/v1/token?grant_type=password')) return jsonResponse(session);
      throw new Error('URL inesperada: ' + url);
    };

    const response = await handler(request({ password: 'senha-compartilhada-forte' }));
    assert.equal(response.status, 200);
    const returnedSession = await response.json();
    assert.deepEqual(returnedSession, session);
    assert.equal(calls.length, 2);
    assert.deepEqual(JSON.parse(calls[0].options.body), {
      p_ip_hash: JSON.parse(calls[0].options.body).p_ip_hash,
      p_failed: false
    });
    assert.match(JSON.parse(calls[0].options.body).p_ip_hash, /^[0-9a-f]{64}$/);
    assert.equal(calls[1].options.headers.apikey, 'anon-public-key');
    assert.equal(JSON.parse(calls[1].options.body).email, 'shared@example.invalid');
    assert.equal(JSON.parse(calls[1].options.body).password, 'senha-tecnica-forte');
    assert.equal(JSON.stringify(returnedSession).includes('service-role-secret'), false);
  });

  await t.test('não autentica quando o serviço de rate limit falha', async () => {
    let authCalls = 0;
    globalThis.fetch = async (url) => {
      if (String(url).includes('/auth/v1/token')) authCalls += 1;
      return new Response('indisponível', { status: 500 });
    };
    const originalConsoleError = console.error;
    console.error = () => {};
    let response;
    try {
      response = await handler(request({ password: 'senha-compartilhada-forte' }));
    } finally {
      console.error = originalConsoleError;
    }
    assert.equal(response.status, 503);
    assert.equal(authCalls, 0);
  });

  await t.test('recusa senha ausente ou excessivamente longa', async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls += 1; return jsonResponse(true); };
    const empty = await handler(request({ password: '' }));
    const long = await handler(request({ password: 'x'.repeat(1025) }));
    assert.equal(empty.status, 400);
    assert.equal(long.status, 400);
    assert.equal(calls, 0);
  });
});