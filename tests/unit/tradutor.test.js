const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(
  path.join(__dirname, '..', '..', 'js', 'tradutor.js'),
  'utf8'
);

function criarTradutor(idioma) {
  const window = {};
  const document = {
    readyState: 'loading',
    addEventListener() {}
  };

  vm.runInNewContext(source, {
    window,
    document,
    localStorage: {
      getItem() {
        return idioma;
      }
    }
  }, { filename: 'js/tradutor.js' });

  return window.MeliNotepadTradutor;
}

test('tradutor mantém português quando o idioma salvo é pt', () => {
  const tradutor = criarTradutor('pt');

  assert.equal(tradutor.idioma(), 'pt');
  assert.equal(tradutor.traduzir('Expedição operacional'), 'Expedição operacional');
});

test('tradutor converte textos principais de NEX, XPT e Intervalos para espanhol', () => {
  const tradutor = criarTradutor('es');

  assert.equal(tradutor.idioma(), 'es');
  assert.equal(tradutor.traduzir('Expedição operacional'), 'Expedición operativa');
  assert.equal(
    tradutor.traduzir('Acesse as operações, auditorias, carregamentos e relatórios do XPT.'),
    'Acceda a las operaciones, auditorías, cargas e informes de XPT.'
  );
  assert.equal(tradutor.traduzir('Controle de intervalos'), 'Control de pausas');
  assert.equal(tradutor.traduzir('Funcionários e histórico'), 'Empleados e historial');
});

test('tradutor cobre mensagens de autenticação e erros operacionais', () => {
  const tradutor = criarTradutor('es');

  assert.equal(tradutor.traduzir('Esqueci minha senha'), 'Olvidé mi contraseña');
  assert.equal(
    tradutor.traduzir('As senhas não conferem.'),
    'Las contraseñas no coinciden.'
  );
  assert.equal(
    tradutor.traduzir('Não foi possível ler a planilha.'),
    'No fue posible leer la hoja de cálculo.'
  );
});

test('tradutor preserva identificadores e valores variáveis não cadastrados', () => {
  const tradutor = criarTradutor('es');

  assert.equal(tradutor.traduzir('AM101'), 'AM101');
  assert.equal(tradutor.traduzir('Carlos · 08:15'), 'Carlos · 08:15');
  assert.equal(
    tradutor.traduzir('Intervalo liberado: Carlos'),
    'Pausa iniciada: Carlos'
  );
});

test('tradutor apresenta o módulo como QRs e preserva as funções internas', () => {
  const tradutor = criarTradutor('es');

  assert.equal(tradutor.traduzir('QR Sacas'), 'QRs');
  assert.equal(tradutor.traduzir('Abrir QR Sacas'), 'Abrir QRs');
  assert.equal(tradutor.traduzir('Sacas'), 'Sacas');
  assert.equal(tradutor.traduzir('Rotas'), 'Rotas');
  assert.equal(
    tradutor.traduzir('Importar QR Codes'),
    'Importar códigos QR'
  );
});
