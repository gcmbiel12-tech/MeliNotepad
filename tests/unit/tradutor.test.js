const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(
  path.join(__dirname, '..', '..', 'js', 'tradutor.js'),
  'utf8'
);

function criarTradutor(idioma, dialogos) {
  const window = {
    alert: dialogos && dialogos.alert ? dialogos.alert : function () {},
    confirm: dialogos && dialogos.confirm ? dialogos.confirm : function () { return true; },
    prompt: dialogos && dialogos.prompt ? dialogos.prompt : function () { return null; }
  };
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

  if (dialogos) {
    dialogos.alert = window.alert;
    dialogos.confirm = window.confirm;
    dialogos.prompt = window.prompt;
  }

  return window.MeliNotepadTradutor;
}

test('tradutor observa alterações dinâmicas nos atributos traduzíveis', () => {
  assert.match(source, /attributes:\s*true/);
  assert.match(source, /attributeFilter:\s*\['placeholder', 'title', 'aria-label'\]/);
  assert.match(source, /mutacao\.type === 'attributes'[\s\S]*?traduzirAtributos\(mutacao\.target\)/);
  assert.match(source, /atual !== registro\.traduzido/);
});

test('tradutor traduz diálogos nativos sem alterar retornos ou valores padrão', () => {
  const recebidos = [];
  const dialogos = {
    alert(mensagem) {
      recebidos.push(['alert', mensagem]);
    },
    confirm(mensagem) {
      recebidos.push(['confirm', mensagem]);
      return false;
    },
    prompt(mensagem, valorPadrao) {
      recebidos.push(['prompt', mensagem, valorPadrao]);
      return null;
    }
  };

  criarTradutor('es', dialogos);

  dialogos.alert('Informe um numero inteiro maior que zero.');
  assert.equal(
    recebidos[0][1],
    'Introduzca un número entero mayor que cero.'
  );

  assert.equal(
    dialogos.confirm('Deseja finalizar esta operação? Após a finalização, os dados ficarão somente para consulta.'),
    false
  );
  assert.equal(
    recebidos[1][1],
    '¿Desea finalizar esta operación? Después de finalizarla, los datos quedarán disponibles solo para consulta.'
  );

  assert.equal(dialogos.prompt('Novo numero para a saca 13:', '13'), null);
  assert.deepEqual(
    recebidos[2],
    ['prompt', 'Nuevo número para la saca 13:', '13']
  );
});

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
  assert.equal(
    tradutor.traduzir('Remover a saca 22 da rota K1?'),
    '¿Eliminar la saca 22 de la ruta K1?'
  );
  assert.equal(
    tradutor.traduzir('Confirmar alteração da ocorrência para "Avariado"? O histórico será preservado.'),
    '¿Confirmar el cambio de la incidencia a "Avariado"? Se conservará el historial.'
  );
  assert.equal(
    tradutor.traduzir('Excluir este recebimento inteiro?\n\nColaborador: Ana\nPacotes: 3\n\nEsta ação apagará a operação e todos os seus códigos. Não poderá ser desfeita.'),
    '¿Eliminar esta recepción completa?\n\nEmpleado: Ana\nPaquetes: 3\n\nEsta acción eliminará la operación y todos sus códigos. No se podrá deshacer.'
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
  assert.equal(tradutor.traduzir('Recebimento iniciado.'), 'Recepción iniciada.');
  assert.equal(tradutor.traduzir('Pacotes bipados'), 'Paquetes escaneados');
  assert.equal(tradutor.traduzir('Finalizar recebimento'), 'Finalizar recepción');
  assert.equal(tradutor.traduzir('Histórico de recebimentos'), 'Historial de recepciones');
  assert.equal(tradutor.traduzir('Nova operação XPT'), 'Nueva operación XPT');
  assert.equal(tradutor.traduzir('Encerrar operação'), 'Finalizar operación');
  assert.equal(tradutor.traduzir('Fim do carregamento'), 'Fin de la carga');
  assert.equal(tradutor.traduzir('Adicionar veículo'), 'Añadir vehículo');
  assert.equal(tradutor.traduzir('Registrar ocorrência'), 'Registrar incidencia');
  assert.equal(tradutor.traduzir('Ver detalhes'), 'Ver detalles');
  assert.equal(
    tradutor.traduzir('Importar QR Codes'),
    'Importar códigos QR'
  );
});


test('tradutor cobre as principais telas e ações do módulo Intervalos', () => {
  const tradutor = criarTradutor('es');
  assert.equal(tradutor.traduzir('Novo intervalo'), 'Nueva pausa');
  assert.equal(tradutor.traduzir('Liberar intervalo'), 'Iniciar pausa');
  assert.equal(tradutor.traduzir('REGISTRAR RETORNO'), 'REGISTRAR REGRESO');
  assert.equal(tradutor.traduzir('Todos os funcionários'), 'Todos los empleados');
  assert.equal(tradutor.traduzir('Histórico de intervalos'), 'Historial de pausas');
  assert.equal(tradutor.traduzir('Copiar histórico para WhatsApp'), 'Copiar historial a WhatsApp');
  assert.equal(tradutor.traduzir('Gerar backup em PDF'), 'Generar copia de seguridad en PDF');
  assert.equal(tradutor.traduzir('Nenhum intervalo em andamento.'), 'No hay pausas en curso.');
});
