(function (global) {
  'use strict';
  var KEY = 'melinotepad_auth_session_v1';
  var OFFLINE_KEY = 'melinotepad_offline_authorization_v1';
  var cfg = global.MeliNotepadConfig || {};

  function configurado() {
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) return false;
    try {
      var u = new URL(cfg.supabaseUrl);
      return (u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1');
    } catch (e) { return false; }
  }

  function lerSessao() {
    try {
      var s = JSON.parse(global.localStorage.getItem(KEY) || 'null');
      if (s && s.access_token && s.refresh_token) return s;
      var anterior = JSON.parse(global.sessionStorage.getItem(KEY) || 'null');
      if (anterior && anterior.access_token && anterior.refresh_token) {
        global.localStorage.setItem(KEY, JSON.stringify(anterior));
        global.sessionStorage.removeItem(KEY);
        return anterior;
      }
      return null;
    } catch (e) { return null; }
  }

  function guardarSessao(data) {
    if (!data || !data.access_token || !data.refresh_token) return null;
    var sessao = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at || Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600),
      token_type: data.token_type || 'bearer',
      user: data.user || null
    };
    try {
      global.localStorage.setItem(KEY, JSON.stringify(sessao));
      try { global.sessionStorage.removeItem(KEY); } catch (e) { /* migração opcional */ }
    } catch (e) {
      throw new Error('O navegador bloqueou o armazenamento temporário da sessão.');
    }
    return sessao;
  }

  function limparSessao() {
    try { global.localStorage.removeItem(KEY); } catch (e) { /* armazenamento indisponível */ }
    try { global.sessionStorage.removeItem(KEY); } catch (e) { /* armazenamento indisponível */ }
  }

  function salvarAutorizacaoOffline(ctx) {
    if (!ctx || ctx.authorized !== true || !ctx.employeeCode || !ctx.fullName) return false;
    var s = lerSessao();
    var registro = {
      versao: 1,
      userId: s && s.user && s.user.id || null,
      contexto: {
        authorized: true,
        employeeId: ctx.employeeId || null,
        internalNumber: Number.isInteger(Number(ctx.internalNumber)) && Number(ctx.internalNumber) > 0 ? Number(ctx.internalNumber) : null,
        employeeCode: String(ctx.employeeCode),
        fullName: String(ctx.fullName),
        role: String(ctx.role || 'operator'),
        isPrimaryAdmin: ctx.isPrimaryAdmin === true,
        sharedAccess: ctx.sharedAccess === true
      },
      validadoEm: new Date().toISOString()
    };
    try {
      global.localStorage.setItem(OFFLINE_KEY, JSON.stringify(registro));
      return true;
    } catch (e) { return false; }
  }

  function obterAutorizacaoOffline() {
    try {
      var registro = JSON.parse(global.localStorage.getItem(OFFLINE_KEY) || 'null');
      if (!registro || registro.versao !== 1 || !registro.contexto ||
          registro.contexto.authorized !== true || !registro.contexto.employeeCode ||
          !registro.contexto.fullName || !registro.validadoEm) return null;
      var sessao = lerSessao();
      var userId = sessao && sessao.user && sessao.user.id || null;
      if (registro.userId && userId && registro.userId !== userId) return null;
      return Object.assign({}, registro.contexto, {
        offline: true,
        ultimaValidacao: registro.validadoEm
      });
    } catch (e) { return null; }
  }

  function limparAutorizacaoOffline() {
    try { global.localStorage.removeItem(OFFLINE_KEY); } catch (e) { /* armazenamento indisponível */ }
  }

  function erroDaResposta(data, status) {
    var msg = data && (data.msg || data.message || data.error_description || data.error);
    if (status === 429) return 'Muitas tentativas. Aguarde antes de tentar novamente.';
    if (status === 401 || status === 403) return msg || 'Credenciais inválidas ou acesso não autorizado.';
    if (status >= 500) return 'O serviço de autenticação está temporariamente indisponível.';
    return msg || ('A solicitação falhou (HTTP ' + status + ').');
  }

  function enviar(url, options) {
    options = options || {};
    var headers = Object.assign({ apikey: cfg.supabaseAnonKey }, options.headers || {});
    if (options.body !== undefined && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    return global.fetch(cfg.supabaseUrl + url, Object.assign({}, options, { headers: headers }))
      .then(function (res) {
        return res.text().then(function (texto) {
          var data = null;
          if (texto) {
            try { data = JSON.parse(texto); } catch (e) { data = { message: texto }; }
          }
          if (!res.ok) {
            var erro = new Error(erroDaResposta(data, res.status));
            erro.status = res.status;
            throw erro;
          }
          return data;
        });
      });
  }

  function renovar(sessao) {
    if (!sessao || !sessao.refresh_token) return Promise.reject(new Error('Sua sessão expirou. Entre novamente.'));
    return enviar('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: sessao.refresh_token })
    }).then(function (data) {
      return guardarSessao(data);
    }).catch(function (e) {
      if (e && (e.status === 400 || e.status === 401 || e.status === 403)) {
        limparSessao();
        limparAutorizacaoOffline();
      }
      throw e;
    });
  }

  function sessaoValida() {
    var s = lerSessao();
    if (!s) return Promise.resolve(null);
    if (Number(s.expires_at) * 1000 <= Date.now() + 60000) return renovar(s);
    return Promise.resolve(s);
  }

  function chamadaProtegida(path, options, tentarRenovar) {
    if (!configurado()) return Promise.reject(new Error('A integração Supabase não está configurada.'));
    return sessaoValida().then(function (s) {
      if (!s) throw new Error('Entre na sua conta para continuar.');
      options = options || {};
      options.headers = Object.assign({}, options.headers || {}, { Authorization: 'Bearer ' + s.access_token });
      return enviar(path, options).catch(function (e) {
        if (tentarRenovar !== false && e.status === 401) {
          return renovar(s).then(function (novo) {
            options.headers.Authorization = 'Bearer ' + novo.access_token;
            return enviar(path, options);
          });
        }
        throw e;
      });
    });
  }

  function urlLoginGitHub() {
    if (!configurado()) throw new Error('A integração Supabase não está configurada.');
    var url = new URL('/auth/v1/authorize', cfg.supabaseUrl);
    url.searchParams.set('provider', 'github');
    url.searchParams.set('redirect_to', global.location.origin + global.location.pathname);
    return url.toString();
  }
  function entrar(email, senha) {
    if (!configurado()) return Promise.reject(new Error('A integração Supabase não está configurada.'));
    return enviar('/auth/v1/token?grant_type=password', {
      method: 'POST', body: JSON.stringify({ email: String(email || '').trim(), password: String(senha || '') })
    }).then(function (data) {
      guardarSessao(data);
      return data.user || null;
    });
  }

  function entrarCompartilhado(senha) {
    if (!configurado()) return Promise.reject(new Error('A integração Supabase não está configurada.'));
    if (!String(senha || '')) return Promise.reject(new Error('Informe a senha de acesso.'));
    return global.fetch(cfg.supabaseUrl + '/functions/v1/shared-login', {
      method: 'POST',
      headers: {
        apikey: cfg.supabaseAnonKey,
        Authorization: 'Bearer ' + cfg.supabaseAnonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ password: String(senha) })
    }).then(function (res) {
      return res.text().then(function (texto) {
        var data = null;
        if (texto) {
          try { data = JSON.parse(texto); } catch (e) { data = { message: texto }; }
        }
        if (!res.ok) {
          var erro = new Error(erroDaResposta(data, res.status));
          erro.status = res.status;
          throw erro;
        }
        if (!data || !data.access_token || !data.refresh_token) {
          throw new Error('O servidor não retornou uma sessão válida.');
        }
        guardarSessao(data);
        return data.user || null;
      });
    });
  }

  function cadastrar(email, senha) {
    if (!configurado()) return Promise.reject(new Error('A integração Supabase não está configurada.'));
    return enviar('/auth/v1/signup', {
      method: 'POST', body: JSON.stringify({ email: String(email || '').trim(), password: String(senha || '') })
    }).then(function (data) {
      if (data && data.access_token && data.refresh_token) guardarSessao(data);
      return { user: data && data.user || data, autenticado: !!(data && data.access_token) };
    });
  }

  function recuperarSenha(email) {
    if (!configurado()) return Promise.reject(new Error('A integração Supabase não está configurada.'));
    var redirect = encodeURIComponent(global.location.origin + global.location.pathname);
    return enviar('/auth/v1/recover?redirect_to=' + redirect, {
      method: 'POST', body: JSON.stringify({ email: String(email || '').trim() })
    });
  }

  function sair() {
    var s = lerSessao();
    if (!s || !configurado()) { limparSessao(); limparAutorizacaoOffline(); return Promise.resolve(); }
    return chamadaProtegida('/auth/v1/logout', { method: 'POST' }, false)
      .catch(function () { /* revogação remota é melhor esforço; sempre limpa a sessão local */ })
      .then(function () { limparSessao(); limparAutorizacaoOffline(); });
  }

  function capturarCallback() {
    var hash = String(global.location.hash || '').replace(/^#/, '');
    if (!hash || hash.indexOf('access_token=') < 0) return null;
    var params = new URLSearchParams(hash);
    var access = params.get('access_token'), refresh = params.get('refresh_token');
    if (!access || !refresh) return null;
    guardarSessao({
      access_token: access,
      refresh_token: refresh,
      expires_in: Number(params.get('expires_in') || 3600),
      expires_at: params.get('expires_at') ? Number(params.get('expires_at')) : undefined,
      token_type: params.get('token_type') || 'bearer'
    });
    if (global.history && global.history.replaceState) {
      global.history.replaceState(null, '', global.location.pathname + global.location.search);
    }
    return params.get('type') || 'session';
  }

  function atualizarSenha(senha) {
    if (String(senha || '').length < 8) return Promise.reject(new Error('A senha deve ter pelo menos 8 caracteres.'));
    return chamadaProtegida('/auth/v1/user', {
      method: 'PUT', body: JSON.stringify({ password: String(senha) })
    });
  }

  function storageRequest(path, options, blobResponse, retry) {
    options = options || {};
    return sessaoValida().then(function (s) {
      if (!s) throw new Error('Entre na sua conta para continuar.');
      var headers = Object.assign({ apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + s.access_token }, options.headers || {});
      return global.fetch(cfg.supabaseUrl + path, Object.assign({}, options, { headers: headers })).then(function (res) {
        if (!res.ok) return res.text().then(function (txt) {
          var data = null;
          try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = { message: txt }; }
          var erro = new Error(erroDaResposta(data, res.status)); erro.status = res.status; throw erro;
        });
        if (blobResponse) return res.blob();
        return res.text().then(function (txt) { if (!txt) return {}; try { return JSON.parse(txt); } catch (e) { return { message: txt }; } });
      }).catch(function (e) {
        if (e.status === 401 && retry !== false) {
          return renovar(s).then(function () { return storageRequest(path, options, blobResponse, false); });
        }
        throw e;
      });
    });
  }

  function storageUpload(bucket, objectPath, blob, mime) {
    var path = '/storage/v1/object/' + encodeURIComponent(bucket) + '/' + String(objectPath || '').split('/').map(encodeURIComponent).join('/');
    return storageRequest(path, { method: 'POST', headers: { 'Content-Type': mime || 'image/jpeg', 'x-upsert': 'true' }, body: blob }, false, true);
  }

  function storageDownload(bucket, objectPath) {
    var path = '/storage/v1/object/authenticated/' + encodeURIComponent(bucket) + '/' + String(objectPath || '').split('/').map(encodeURIComponent).join('/');
    return storageRequest(path, { method: 'GET' }, true, true);
  }

  function rpc(nome, argumentos) {
    return chamadaProtegida('/rest/v1/rpc/' + encodeURIComponent(nome), {
      method: 'POST', body: JSON.stringify(argumentos || {})
    });
  }

  function contextoFuncionario() { return rpc('get_my_employee_context', {}); }
  function solicitarAcesso(codigo) { return rpc('request_employee_access', { p_employee_code: String(codigo || '').trim() }); }
  function listarSolicitacoes() { return rpc('list_pending_access_requests', {}); }
  function aprovarSolicitacao(id) { return rpc('approve_employee_access', { p_request_id: id }); }
  function recusarSolicitacao(id) { return rpc('deny_employee_access', { p_request_id: id }); }

  global.MeliNotepad = global.MeliNotepad || {};
  global.MeliNotepad.SupabaseAuth = {
    configurado: configurado,
    sessao: lerSessao,
    sessaoAtual: sessaoValida,
    salvarAutorizacaoOffline: salvarAutorizacaoOffline,
    obterAutorizacaoOffline: obterAutorizacaoOffline,
    limparAutorizacaoOffline: limparAutorizacaoOffline,
    entrar: entrar,
    urlLoginGitHub: urlLoginGitHub,
    entrarCompartilhado: entrarCompartilhado,
    cadastrar: cadastrar,
    recuperarSenha: recuperarSenha,
    capturarCallback: capturarCallback,
    atualizarSenha: atualizarSenha,
    storageUpload: storageUpload,
    storageDownload: storageDownload,
    sair: sair,
    rpc: rpc,
    contextoFuncionario: contextoFuncionario,
    solicitarAcesso: solicitarAcesso,
    listarSolicitacoes: listarSolicitacoes,
    aprovarSolicitacao: aprovarSolicitacao,
    recusarSolicitacao: recusarSolicitacao
  };
})(window);
