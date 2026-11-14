const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('../lib/carregar');

function criarAmbiente(snapshotNex, snapshotXpt) {
  const valores = new Map();
  const localStorage = {
    getItem: chave => valores.has(chave) ? valores.get(chave) : null,
    setItem: (chave, valor) => valores.set(chave, String(valor)),
    removeItem: chave => valores.delete(chave)
  };
  const snapshots = {
    nex: snapshotNex,
    xpt: snapshotXpt || { version: 0, payload: null, updatedAt: null },
    intervalos: { version: 0, payload: null, updatedAt: null }
  };
  let callbackRealtime = null;
  let filtroRealtime = null;
  let tokenRealtime = null;
  let recargas = 0;
  const eventos = [];
  const document = {
    readyState: 'complete',
    hidden: false,
    getElementById: () => null,
    addEventListener: () => {},
    dispatchEvent: evento => { eventos.push(evento); }
  };
  const client = {
    realtime: { setAuth: token => { tokenRealtime = token; } },
    channel: () => {
      const canal = {
        on: (evento, filtro, callback) => { filtroRealtime = filtro; callbackRealtime = callback; return canal; },
        subscribe: callback => { callback('SUBSCRIBED'); return canal; }
      };
      return canal;
    },
    removeChannel: () => Promise.resolve('ok'),
    removeAllChannels: () => Promise.resolve([])
  };
  const ns = carregar(['js/supabase-sync.js'], {
    document,
    localStorage,
    MeliNotepadConfig: { supabaseUrl: 'https://project.example', supabaseAnonKey: 'public-test-key' },
    CustomEvent: function (tipo, opcoes) { this.type = tipo; this.detail = opcoes.detail; },
    MeliNotepad: {
      Storage: { validarDados: () => ({ valido: true }) },
      XptRegras: { validarDados: () => [] },
      IntervalosRegras: { validarDados: () => [] },
      SupabaseAuth: {
      configurado: () => true,
      sessaoAtual: () => Promise.resolve({ access_token: 'jwt-realtime-test' }),
      rpc: (nome, args) => {
        if (nome === 'get_module_snapshot') return Promise.resolve(snapshots[args.p_module_name]);
        if (nome === 'save_module_snapshot') {
          const atual = snapshots[args.p_module_name];
          if (atual.version !== args.p_expected_version) return Promise.reject(new Error('CONFLICT'));
          atual.version += 1;
          atual.payload = args.p_payload;
          return Promise.resolve({ version: atual.version });
        }
        return Promise.reject(new Error('RPC inesperada: ' + nome));
      }
      }
    },
    supabase: { createClient: () => client },
    location: { reload: () => { recargas += 1; } },
    addEventListener: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout,
    clearTimeout
  });
  return {
    sync: ns.SupabaseSync,
    localStorage,
    snapshots,
    callback: () => callbackRealtime,
    filtro: () => filtroRealtime,
    token: () => tokenRealtime,
    recargas: () => recargas,
    eventos: () => eventos
  };
}

const aguardar = ms => new Promise(resolve => setTimeout(resolve, ms));

test('baixa snapshot remoto em aparelho vazio e recebe alterações pelo Realtime', async () => {
  const remotoInicial = {
    versao: 1,
    currentSession: null,
    history: [{ id: 'registro-remoto-v1' }]
  };
  const env = criarAmbiente({ version: 1, payload: remotoInicial, updatedAt: '2026-11-08T10:00:00Z' });

  env.sync.iniciar();
  await aguardar(40);

  assert.equal(env.recargas(), 0, 'o snapshot remoto é aplicado sem recarregar a página');
  assert.ok(env.eventos().some(e => e.type === 'melios:remote-change' && e.detail.module === 'nex'));
  assert.deepEqual(
    JSON.parse(env.localStorage.getItem('melinotepad_data_v1')),
    remotoInicial
  );

  env.sync.parar();
  env.sync.iniciar();
  await aguardar(40);

  assert.equal(env.token(), 'jwt-realtime-test', 'o JWT da sessão é aplicado ao canal Realtime');
  assert.equal(typeof env.callback(), 'function', 'o canal se inscreve nas alterações da tabela');
  assert.equal(env.filtro().filter, 'module_name=neq.qr-sacas', 'QR Sacas permanece fora da assinatura Realtime');
  assert.ok(env.sync.ativados().includes('nex'), 'o módulo remoto fica ativado automaticamente');

  const remotoAtualizado = {
    versao: 1,
    currentSession: null,
    history: [{ id: 'registro-remoto-v2' }]
  };
  env.snapshots.nex = {
    version: 2,
    payload: remotoAtualizado,
    updatedAt: '2026-11-08T10:01:00Z'
  };
  env.callback()({ new: { module_name: 'nex' } });
  await aguardar(350);

  assert.equal(env.recargas(), 0, 'a notificação remota atualiza o estado sem recarregar a página');
  assert.ok(env.eventos().filter(e => e.type === 'melios:remote-change' && e.detail.module === 'nex').length >= 2);
  assert.deepEqual(
    JSON.parse(env.localStorage.getItem('melinotepad_data_v1')),
    remotoAtualizado
  );
  env.sync.parar();
});

test('baixa snapshot XPT com recebimentos e preserva a coleção no armazenamento local', async () => {
  const remotoXpt = {
    operacoes: [],
    recebimentos: [{
      id: 'recebimento-remoto-1',
      criadoEm: 1794686400000,
      empresa: 'Transportadora Teste',
      rota: 'Rota 12',
      colaborador: 'Operador Teste',
      codigos: ['48298572616'],
      finalizadoEm: null,
      historicoStatus: []
    }],
    rev: 3
  };
  const env = criarAmbiente(
    { version: 0, payload: null, updatedAt: null },
    { version: 4, payload: remotoXpt, updatedAt: '2026-11-14T12:00:00Z' }
  );

  env.sync.iniciar();
  await aguardar(60);

  assert.deepEqual(
    JSON.parse(env.localStorage.getItem('melinotepad_xpt_v1')),
    remotoXpt,
    'snapshot XPT remoto, incluindo recebimentos, é gravado localmente'
  );
  assert.ok(env.eventos().some(e => e.type === 'melios:remote-change' && e.detail.module === 'xpt'));
  assert.ok(env.sync.ativados().includes('xpt'));

  env.sync.parar();
});