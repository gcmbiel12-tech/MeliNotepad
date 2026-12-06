const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('../lib/carregar');

function carregarConfig(configuracao) {
  const classes = [];
  carregar(['js/supabase-config.js'], {
    MeliNotepadConfig: configuracao,
    document: {
      documentElement: {
        classList: {
          add: nome => classes.push(nome)
        }
      }
    },
    URL
  });
  return classes;
}

test('configuração injetada vazia desativa explicitamente o Supabase', () => {
  assert.deepEqual(carregarConfig({ supabaseUrl: '', supabaseAnonKey: '' }), []);
});

test('configuração injetada válida ativa a integração', () => {
  assert.deepEqual(carregarConfig({
    supabaseUrl: 'https://projeto-teste.supabase.co/',
    supabaseAnonKey: 'chave-publica-teste'
  }), ['auth-configured']);
});

test('propriedade ausente mantém o valor padrão, mas string vazia é respeitada', () => {
  assert.deepEqual(carregarConfig({ supabaseUrl: '' }), ['auth-config-incomplete']);
});
