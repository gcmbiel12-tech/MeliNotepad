
(function (window, document) {
  'use strict';

  var CHAVE_IDIOMA = 'melinotepad_idioma';
  var idioma = 'pt';
  var observador = null;
  var textosOriginais = new WeakMap();
  var atributosOriginais = new WeakMap();
  var reportInstalado = false;
  var dialogosInstalados = false;

  try {
    idioma = localStorage.getItem(CHAVE_IDIOMA) || 'pt';
  } catch (e) {}

  if (idioma !== 'es') idioma = 'pt';

  var DICIONARIO = {
    'Pular para o conteúdo': 'Saltar al contenido',
    'Como deseja começar?': '¿Cómo desea comenzar?',
    'Escolha uma área para continuar. Cada módulo mantém seus próprios dados e fluxo de trabalho.': 'Elija un área para continuar. Cada módulo mantiene sus propios datos y flujo de trabajo.',
    'Rotas, sacas e auditorias.': 'Rutas, sacas y auditorías.',
    'Operações, carregamento e auditorias.': 'Operaciones, carga y auditorías.',
    'Intervalos ativos, funcionários e histórico.': 'Pausas activas, empleados e historial.',
    'Abrir NEX': 'Abrir NEX',
    'Abrir XPT': 'Abrir XPT',
    'Abrir Intervalos': 'Abrir pausas',
    'Recebimento XPT': 'Recepción XPT',
    'Registre pacotes devolvidos pelo caminhão e gere a relação para o responsável.': 'Registre los paquetes devueltos por el camión y genere la lista para el responsable.',
    'Abrir Recebimento XPT': 'Abrir recepción XPT',
    'Pacotes Avariados': 'Paquetes dañados',
    'Pacotes Duplicados': 'Paquetes duplicados',
    'Possíveis Duplicados': 'Posibles duplicados',
    'Pacotes não Localizados em auditoria': 'Paquetes no localizados en auditoría',
    'Pacote sem Produto': 'Paquete sin producto',
    'Bingo': 'Bingo',
    'Faltando': 'Faltante',
    'Outra': 'Otra',
    'Sem sessão ativa': 'Sin sesión activa',
    'Sessão atual': 'Sesión actual',
    'Sessões finalizadas': 'Sesiones finalizadas',
    'Sessão • Finalizada • Data:': 'Sesión • Finalizada • Fecha:',
    'Sessão': 'Sesión',
    'sessão': 'sesión',
    'sessões': 'sesiones',

    'Nova conferência': 'Nuevo control',
    'Iniciar conferência': 'Iniciar control',
    'Finalizar conferência': 'Finalizar control',
    'Finalizar control': 'Finalizar control',
    'Editar totais': 'Editar totales',
    'Pré-visualizar relatório': 'Vista previa del informe',
    'Pré-visualizar': 'Vista previa',
    'Relatório': 'Informe',
    'Relatórios': 'Informes',
    'Histórico': 'Historial',
    'Historial': 'Historial',

    'Informe os totais operacionais para começar uma nova conferência de rota NEX.':
      'Introduzca los totales operativos para iniciar un nuevo control de ruta NEX.',
    'Esses valores são digitados manualmente e nunca são recalculados a partir das ocorrências registradas.':
      'Estos valores se introducen manualmente y nunca se recalculan a partir de las incidencias registradas.',

    'Total de sacas': 'Total de sacas',
    'Total de pacotes': 'Total de paquetes',
    'Sacas:': 'Sacas:',
    'Pacotes:': 'Paquetes:',
    'Sacas': 'Sacas',
    'Pacotes': 'Paquetes',
    'Pacote': 'Paquete',
    'Data:': 'Fecha:',
    'Data': 'Fecha',
    'Hora': 'Hora',
    'Código': 'Código',
    'Código do pacote': 'Código del paquete',
    'Buscar código': 'Buscar código',
    'Buscar por código': 'Buscar por código',

    'Registrar ocorrência': 'Registrar incidencia',
    'Registrar nova ocorrência': 'Registrar nueva incidencia',
    'Nova ocorrência': 'Nueva incidencia',
    'Ocorrências': 'Incidencias',
    'Ocorrência': 'Incidencia',
    'Incidências': 'Incidencias',
    'Incidencias da sessão': 'Incidencias de la sesión',
    'Categoria da ocorrência': 'Categoría de la incidencia',
    'Categoria': 'Categoría',
    'Estado da ocorrência': 'Estado de la incidencia',
    'Status da ocorrência': 'Estado de la incidencia',
    'Estado': 'Estado',
    'Status': 'Estado',
    'Observação (opcional)': 'Observación (opcional)',
    'Observação': 'Observación',
    'Observações': 'Observaciones',
    'Ler pela câmera': 'Escanear con la cámara',
    'Selecione uma categoria': 'Seleccione una categoría',
    'Selecione': 'Seleccione',
    'Todas': 'Todas',
    'Todos': 'Todos',

    'Pendente': 'Pendiente',
    'Pendentes': 'Pendientes',
    'Resolvido': 'Resuelto',
    'Resolvida': 'Resuelta',
    'Resolvidos': 'Resueltos',
    'Resolvidas': 'Resueltas',
    'Em andamento': 'En curso',
    'Finalizada': 'Finalizada',
    'Finalizado': 'Finalizado',
    'Finalizadas': 'Finalizadas',
    'Finalizados': 'Finalizados',

    'Pacotes avariados e retirados':
      'Paquetes dañados y retirados',
    'Pacotes duplicados/sem produto encaminhados ao inventário':
      'Paquetes duplicados/sin producto enviados al inventario',
    'Possíveis duplicados': 'Posibles duplicados',
    'Pacotes não localizados em auditoria':
      'Paquetes no localizados en auditoría',
    'Pacotes com status "despachar" não agregados':
      'Paquetes con estado "despachar" no agregados',
    'Categoria desconhecida': 'Categoría desconocida',

    'Total de ocorrências:': 'Total de incidencias:',
    'Total de ocorrências': 'Total de incidencias',
    'ocorrência(s) ao todo': 'incidencia(s) en total',
    'resolvida(s)': 'resuelta(s)',
    'pendente(s)': 'pendiente(s)',
    'Zero': 'Cero',

    'Total': 'Total',
    'Quantidade': 'Cantidad',
    'Detalhes': 'Detalles',
    'Editar': 'Editar',
    'Salvar': 'Guardar',
    'Salvar alterações': 'Guardar cambios',
    'Excluir': 'Eliminar',
    'Cancelar': 'Cancelar',
    'Confirmar': 'Confirmar',
    'Fechar': 'Cerrar',
    'Voltar': 'Volver',
    'Adicionar': 'Añadir',
    'Atualizar': 'Actualizar',
    'Limpar': 'Limpiar',
    'Limpar filtros': 'Limpiar filtros',
    'Exportar': 'Exportar',
    'Importar': 'Importar',
    'Exportar relatório': 'Exportar informe',
    'Copiar relatório': 'Copiar informe',
    'Copiar': 'Copiar',
    'Baixar': 'Descargar',

    'Nenhuma ocorrência encontrada com os filtros atuais.':
      'No se encontraron incidencias con los filtros actuales.',
    'Nenhuma ocorrência encontrada':
      'No se encontraron incidencias',
    'Nenhuma ocorrência registrada':
      'No se registraron incidencias',
    'Nenhuma sessão encontrada':
      'No se encontraron sesiones',
    'Nenhum registro encontrado':
      'No se encontraron registros',
    'Nenhum resultado encontrado':
      'No se encontraron resultados',
    'Nenhuma sessão finalizada':
      'No hay sesiones finalizadas',
    'Nenhuma ocorrência registrada — tudo certo!':
      '¡No se registraron incidencias: todo correcto!',

    'Copia de seguridad dos dados':
      'Copia de seguridad de los datos',
    'Cópia de segurança dos dados':
      'Copia de seguridad de los datos',
    'Backup': 'Copia de seguridad',
    'Restaurar backup': 'Restaurar copia de seguridad',
    'Exportar backup': 'Exportar copia de seguridad',
    'Importar backup': 'Importar copia de seguridad',
    'Exportar cópia de segurança (JSON)':
      'Exportar copia de seguridad (JSON)',
    'Exportar copia de segurança (JSON)':
      'Exportar copia de seguridad (JSON)',
    'Importar backup (JSON)':
      'Importar copia de seguridad (JSON)',
    'Importar copia de seguridad (JSON)':
      'Importar copia de seguridad (JSON)',
    'O MeliNotepad guarda tudo apenas neste navegador (LocalStorage).':
      'MeliNotepad guarda todos los datos únicamente en este navegador (LocalStorage).',
    'Limpar os dados do navegador apaga os registros, e os dados não sincronizam sozinhos entre dispositivos. Exporte um backup regularmente.':
      'Borrar los datos del navegador elimina los registros y los datos no se sincronizan automáticamente entre dispositivos. Exporte una copia de seguridad periódicamente.',

    'Erro': 'Error',
    'Sucesso': 'Éxito',
    'Atenção': 'Atención',
    'Aviso': 'Aviso',
    'Carregando...': 'Cargando...',
    'Campo obrigatório': 'Campo obligatorio',
    'Código obrigatório': 'El código es obligatorio',
    'Tem certeza?': '¿Está seguro?',
    'Deseja realmente excluir?': '¿Realmente desea eliminar?',
    'Sessão finalizada': 'Sesión finalizada',
    'Conferência finalizada': 'Control finalizado',
    'Finalização:': 'Finalización:',
    'Conferência NEX': 'Control NEX',
    'Rotas Nex finalizadas hoje': 'Rutas NEX finalizadas hoy',
    'Rotas Nex finalizadas hoje ': 'Rutas NEX finalizadas hoy ',
    'Nex Finalizado': 'NEX finalizado',
    'Sim': 'Sí',
    'Não': 'No',
    'Manhã': 'Mañana',
    'Bom dia': 'Buenos días',
    'Boa tarde': 'Buenas tardes',
    'Boa noite': 'Buenas noches',

    // Autenticação e acesso
    'Entrar com GitHub': 'Iniciar sesión con GitHub',
    'Esqueci minha senha': 'Olvidé mi contraseña',
    'Criar conta': 'Crear cuenta',
    'Enviar instruções': 'Enviar instrucciones',
    'Salvar nova senha': 'Guardar nueva contraseña',
    'Solicitar acesso': 'Solicitar acceso',
    'Sua conta está autenticada, mas ainda não possui acesso operacional ativo.': 'Su cuenta está autenticada, pero todavía no tiene acceso operativo activo.',
    'Sua conta ainda não possui acesso operacional ativo.': 'Su cuenta todavía no tiene acceso operativo activo.',
    'Verificando sua autorização…': 'Verificando su autorización…',
    'A sessão existe, mas não foi possível validar a autorização:': 'La sesión existe, pero no fue posible validar la autorización:',
    'Nenhuma solicitação pendente.': 'No hay solicitudes pendientes.',
    'Não foi possível carregar as solicitações:': 'No fue posible cargar las solicitudes:',
    'Registrando decisão…': 'Registrando la decisión…',
    'Solicitação recusada.': 'Solicitud rechazada.',
    'A decisão não foi concluída:': 'La decisión no se completó:',
    'Conta criada. Confira o e-mail para confirmar a conta e depois entre no MeliNotepad.': 'Cuenta creada. Revise su correo electrónico para confirmar la cuenta y después inicie sesión en MeliNotepad.',
    'Informe o e-mail usado na conta.': 'Introduzca el correo electrónico de la cuenta.',
    'Se a conta existir, as instruções de recuperação serão enviadas ao e-mail informado.': 'Si la cuenta existe, las instrucciones de recuperación se enviarán al correo electrónico indicado.',
    'As senhas não conferem.': 'Las contraseñas no coinciden.',
    'O código deve conter exatamente sete dígitos numéricos.': 'El código debe contener exactamente siete dígitos numéricos.',
    'Enviando solicitação…': 'Enviando solicitud…',
    'Solicitação registrada para análise. Esta resposta não confirma se o código está elegível.': 'Solicitud registrada para su revisión. Esta respuesta no confirma si el código cumple los requisitos.',
    'Muitas tentativas. Aguarde antes de tentar novamente.': 'Demasiados intentos. Espere antes de volver a intentarlo.',
    'Credenciais inválidas ou acesso não autorizado.': 'Credenciales no válidas o acceso no autorizado.',
    'O serviço de autenticação está temporariamente indisponível.': 'El servicio de autenticación no está disponible temporalmente.',
    'Sua sessão expirou. Entre novamente.': 'Su sesión ha caducado. Inicie sesión nuevamente.',
    'O servidor não retornou uma sessão válida.': 'El servidor no devolvió una sesión válida.',

    // NEX e operações gerais
    'NEX — Operação': 'NEX — Operación',
    'Prepare e inicie uma operação para acessar as gaiolas, ocorrências, quantidades e relatórios.': 'Prepare e inicie una operación para acceder a las jaulas, incidencias, cantidades e informes.',
    'Os totais da operação são estimativas da planilha ou valores informados no início. As sacas cadastradas e suas auditorias são contagens individuais, separadas desses totais.': 'Los totales de la operación son estimaciones de la hoja de cálculo o valores indicados al inicio. Las sacas registradas y sus auditorías son recuentos individuales, separados de esos totales.',
    'Para conferir ou corrigir os totais, use os controles da sessão abaixo. Para auditar uma saca, abra Gaiolas e Auditoria.': 'Para revisar o corregir los totales, utilice los controles de la sesión que aparecen abajo. Para auditar una saca, abra Jaulas y auditoría.',
    'Formatos aceitos: Excel (.xlsx) ou CSV (.csv). Também é possível arrastar o arquivo para esta área.': 'Formatos admitidos: Excel (.xlsx) o CSV (.csv). También puede arrastrar el archivo hasta esta área.',
    'A função de importação não está disponível. Atualize a página e tente novamente.': 'La función de importación no está disponible. Actualice la página e inténtelo de nuevo.',
    'A planilha não contém cabeçalho e linhas de dados.': 'La hoja de cálculo no contiene encabezado ni filas de datos.',
    'Não encontrei as colunas obrigatórias:': 'No se encontraron las columnas obligatorias:',
    'Não encontrei linhas com serviço HYBRID nesta planilha.': 'No se encontraron filas con el servicio HYBRID en esta hoja de cálculo.',
    'O leitor de Excel não foi carregado. Atualize a página e tente novamente.': 'El lector de Excel no se ha cargado. Actualice la página e inténtelo de nuevo.',
    'O arquivo Excel não contém uma planilha.': 'El archivo Excel no contiene ninguna hoja de cálculo.',
    'Selecione a categoria que melhor descreve a ocorrência.': 'Seleccione la categoría que mejor describa la incidencia.',
    'Selecione uma saca cadastrada': 'Seleccione una saca registrada',
    'Selecione primeiro uma rota': 'Seleccione primero una ruta',
    'Selecione uma rota cadastrada (opcional)': 'Seleccione una ruta registrada (opcional)',
    'Remover arquivo': 'Eliminar archivo',
    'Aguarde a conclusão da leitura da planilha antes de iniciar a operação.': 'Espere a que termine la lectura de la hoja de cálculo antes de iniciar la operación.',
    'Já existe uma conferência em andamento. Retome a sessão atual.': 'Ya hay una revisión en curso. Reanude la sesión actual.',
    'Informe números inteiros não negativos para sacas e pacotes.': 'Introduzca números enteros no negativos para las sacas y los paquetes.',
    'Informe uma data e hora válidas para a operação.': 'Introduzca una fecha y hora válidas para la operación.',
    'Descartar sessão atual': 'Descartar la sesión actual',
    'Descartar sessão': 'Descartar sesión',
    'Sessão descartada.': 'Sesión descartada.',
    'Excluir sessão do histórico': 'Eliminar sesión del historial',
    'Sessão excluída do histórico.': 'Sesión eliminada del historial.',
    'Nenhuma conferência foi finalizada ainda.': 'Todavía no se ha finalizado ninguna revisión.',
    'Nenhuma conferência encontrada com estes filtros.': 'No se encontraron revisiones con estos filtros.',
    'Buscar código, categoria ou observação': 'Buscar código, categoría u observación',
    'Detalhe da sessão': 'Detalle de la sesión',
    'Voltar à lista': 'Volver a la lista',
    'Copiar resumo': 'Copiar resumen',
    'Copiar Relatório Completo': 'Copiar informe completo',
    'Preparar relatório PDF': 'Preparar informe PDF',
    'Exporte ou importe um backup dos dados do NEX.': 'Exporte o importe una copia de seguridad de los datos de NEX.',
    'Finalize ou descarte a sessão atual antes de iniciar uma nova conferência.': 'Finalice o descarte la sesión actual antes de iniciar una nueva revisión.',
    'Essa ação substitui todos os dados atuais (sessão ativa e histórico) pelos dados do arquivo. Essa operação não pode ser desfeita.': 'Esta acción sustituye todos los datos actuales (sesión activa e historial) por los datos del archivo. Esta operación no se puede deshacer.',
    'Substituir dados': 'Sustituir datos',
    'Não foi possível ler a planilha.': 'No fue posible leer la hoja de cálculo.',
    'Não foi possível receber o arquivo arrastado. Selecione-o pelo botão.': 'No fue posible recibir el archivo arrastrado. Selecciónelo con el botón.',
    'Nenhum arquivo selecionado. Você também pode preencher os totais manualmente.': 'No se ha seleccionado ningún archivo. También puede introducir los totales manualmente.',
    'O arquivo está vazio. Selecione outra planilha.': 'El archivo está vacío. Seleccione otra hoja de cálculo.',
    'O arquivo excede o limite de 20 MB para importação.': 'El archivo supera el límite de 20 MB para la importación.',
    'A importação preencherá novamente os totais de sacas e pacotes. Deseja continuar?': 'La importación volverá a completar los totales de sacas y paquetes. ¿Desea continuar?',
    'Não foi possível identificar a rota na linha': 'No fue posible identificar la ruta en la fila',
    'Os totais calculados ultrapassam o limite numérico seguro.': 'Los totales calculados superan el límite numérico seguro.',
    'Informe o nome de quem realizou a auditoria.': 'Introduzca el nombre de quien realizó la auditoría.',
    'Informe o nome de quem está realizando a auditoria.': 'Introduzca el nombre de quien está realizando la auditoría.',
    'Informe G, V e P como inteiros não negativos.': 'Introduzca G, V y P como números enteros no negativos.',
    'Veículo ou gaiola não encontrado.': 'No se encontró el vehículo o la jaula.',
    'Veículo não encontrado.': 'No se encontró el vehículo.',
    'A gaiola não está neste veículo.': 'La jaula no está en este vehículo.',
    'Informe ou leia o identificador do produto.': 'Introduzca o lea el identificador del producto.',
    'Informe a gaiola onde o produto foi encontrado.': 'Indique la jaula donde se encontró el producto.',
    'Informe quem encontrou o produto.': 'Indique quién encontró el producto.',

    // XPT
    'Expedição operacional': 'Expedición operativa',
    'OPERAÇÕES': 'OPERACIONES',
    'Acesse as operações, auditorias, carregamentos e relatórios do XPT.': 'Acceda a las operaciones, auditorías, cargas e informes de XPT.',
    'Operações e histórico': 'Operaciones e historial',
    'Inicie uma operação ou retome uma operação em andamento.': 'Inicie una operación o reanude una operación en curso.',
    'Auditoria e carregamento': 'Auditoría y carga',
    'Continue nas áreas existentes de gaiolas, ocorrências e veículos.': 'Continúe en las áreas de jaulas, incidencias y vehículos.',
    'Consulte relatórios da operação selecionada e do histórico.': 'Consulte los informes de la operación seleccionada y del historial.',
    'Abrir operações': 'Abrir operaciones',
    'Abrir auditoria': 'Abrir auditoría',
    'Abrir relatórios': 'Abrir informes',
    'Gaiolas e auditoria': 'Jaulas y auditoría',
    'Veículos e carregamento': 'Vehículos y carga',
    'Operação não encontrada.': 'No se encontró la operación.',
    'Informe data e horário válidos.': 'Introduzca una fecha y hora válidas.',
    'Data e horário': 'Fecha y hora',
    'Vem com o horário atual; ajuste se necessário.': 'Se completa con la hora actual; ajústela si es necesario.',
    'Nova operação XPT': 'Nueva operación XPT',
    'A data da operação é a data do início.': 'La fecha de la operación es la fecha de inicio.',
    'Início da operação': 'Inicio de la operación',
    'Iniciar operação': 'Iniciar operación',
    'Operação iniciada.': 'Operación iniciada.',
    'Fim do carregamento': 'Fin de la carga',
    'Não registrado': 'No registrado',
    'Carregamento encerrado': 'Carga finalizada',
    'Operação encerrada': 'Operación finalizada',
    'Encerrar operação': 'Finalizar operación',
    'O fim do carregamento ainda não foi registrado.': 'Aún no se ha registrado el fin de la carga.',
    'Pré-encerramento — operação de': 'Pre-cierre — operación de',
    'Confira o relatório antes de confirmar. Os dados não podem ser editados nesta etapa.': 'Revise el informe antes de confirmar. Los datos no se pueden editar en esta etapa.',
    'Não foi possível copiar automaticamente.': 'No fue posible copiar automáticamente.',
    'Copie o texto do relatório manualmente.': 'Copie el texto del informe manualmente.',
    'Deseja finalizar esta operação? Após a finalização, os dados ficarão somente para consulta.': '¿Desea finalizar esta operación? Después de finalizarla, los datos quedarán disponibles solo para consulta.',
    'A operação já foi encerrada.': 'La operación ya ha finalizado.',
    'Operação encerrada e enviada ao histórico.': 'Operación finalizada y enviada al historial.',
    'Excluir definitivamente a operação XPT de': 'Eliminar definitivamente la operación XPT de',
    'Gaiolas, auditorias, ocorrências, veículos e os dados associados desta operação também serão removidos. Esta ação não pode ser desfeita.': 'También se eliminarán las jaulas, auditorías, incidencias, vehículos y los datos asociados a esta operación. Esta acción no se puede deshacer.',
    'Operação excluída do histórico deste navegador.': 'Operación eliminada del historial de este navegador.',
    'Nenhum arquivo selecionado. A planilha não será importada nem alterará os dados atuais.': 'No se ha seleccionado ningún archivo. La hoja de cálculo no se importará ni modificará los datos actuales.',
    'O arquivo está vazio ou não pôde ser recebido. Selecione outro arquivo.': 'El archivo está vacío o no se pudo recibir. Seleccione otro archivo.',
    'Arquivo recebido nesta tela. O conteúdo ainda não foi lido nem importado.': 'Archivo recibido en esta pantalla. El contenido todavía no se ha leído ni importado.',
    'Nenhum arquivo foi selecionado.': 'No se ha seleccionado ningún archivo.',
    'Selecione uma planilha para preparar a importação': 'Seleccione una hoja de cálculo para preparar la importación',
    'Ou arraste o arquivo do computador e solte nesta área.': 'O arrastre el archivo desde el equipo y suéltelo en esta área.',
    'Salvar quantidades': 'Guardar cantidades',
    'Total de produtos': 'Total de productos',
    'Auditoria (convencionais)': 'Auditoría (rutas convencionales)',
    'Este veículo já teve o carregamento finalizado; não é possível alterar a associação.': 'La carga de este vehículo ya ha finalizado; no es posible modificar la asociación.',
    'Buscar rota, tipo, status, auditor ou veículo': 'Buscar ruta, tipo, estado, auditor o vehículo',
    'Concluir auditoria': 'Completar auditoría',
    'Excluir gaiola': 'Eliminar jaula',
    'Etapas 1 e 2 — cadastro e auditoria': 'Etapas 1 y 2 — registro y auditoría',
    'Primeiro cadastre todas as gaiolas da operação. Depois, audite as gaiolas cadastradas e registre o resultado de cada uma.': 'Primero registre todas las jaulas de la operación. Después, audite las jaulas registradas y anote el resultado de cada una.',
    'Resumo de gaiolas e auditoria': 'Resumen de jaulas y auditoría',

    // Intervalos
    'Controle de intervalos': 'Control de pausas',
    'Gerencie funcionários, intervalos ativos e histórico.': 'Gestione empleados, pausas activas e historial.',
    'Intervalos ativos': 'Pausas activas',
    'Acompanhe os intervalos em andamento e os registros de funcionários.': 'Consulte las pausas en curso y los registros de empleados.',
    'Funcionários e histórico': 'Empleados e historial',
    'Acesse os cadastros e os registros anteriores.': 'Acceda a los registros de empleados y a los registros anteriores.',
    'Abrir intervalos ativos': 'Abrir pausas activas',
    'Abrir funcionários': 'Abrir empleados',
    'Abrir histórico': 'Abrir historial',
    'Novo intervalo': 'Nueva pausa',
    'Duração (min)': 'Duración (min)',
    'Digite o nome para buscar': 'Escriba el nombre para buscar',
    'Nenhum funcionário cadastrado. Digite um nome para cadastrar.': 'No hay empleados registrados. Escriba un nombre para registrarlo.',
    'Pode ficar em branco. Se o cadastro tiver setor, ele vem sugerido e pode ser alterado ou limpo.': 'Puede dejarse en blanco. Si el registro tiene un sector, se sugerirá y podrá cambiarlo o borrarlo.',
    'O contador só começa quando você confirmar.': 'El contador solo comienza cuando usted confirme.',
    'já possui um intervalo em aberto. Registre o retorno antes de liberar outro.': 'ya tiene una pausa abierta. Registre su regreso antes de liberar otra.',
    'Intervalo liberado:': 'Pausa iniciada:',
    'Salve as alterações antes de registrar o retorno.': 'Guarde los cambios antes de registrar el regreso.',
    'Este intervalo já foi encerrado em outra aba.': 'Esta pausa ya se ha cerrado en otra pestaña.',
    'Horários atualizados. A alteração ficou no histórico.': 'Horarios actualizados. El cambio quedó registrado en el historial.',
    'Intervalo não encontrado.': 'No se encontró la pausa.',
    'Alterações anteriores neste intervalo:': 'Cambios anteriores en esta pausa:',
    'O cadastro recebeu intervalos vinculados. O histórico foi preservado e a exclusão foi cancelada.': 'El registro recibió pausas vinculadas. Se conservó el historial y se canceló la eliminación.',
    'Cadastro não encontrado.': 'No se encontró el registro.',
    'Editar funcionário': 'Editar empleado',
    'Informe o nome completo.': 'Introduzca el nombre completo.',
    'Cadastro atualizado. Intervalos já registrados não foram alterados.': 'Registro actualizado. Las pausas ya registradas no se modificaron.',
    'Alterar o setor não cria outro funcionário nem muda intervalos antigos.': 'Cambiar el sector no crea otro empleado ni modifica las pausas anteriores.',
    'Cadastro ativo (aparece na liberação)': 'Registro activo (aparece al iniciar una pausa)',
    'Importação concluída:': 'Importación completada:',
    'Nenhum intervalo em andamento.': 'No hay pausas en curso.',
    'Nenhum funcionário encontrado.': 'No se encontraron empleados.',
    'Buscar por nome ou setor': 'Buscar por nombre o sector',
    'Buscar funcionário': 'Buscar empleado',
    'Buscar funcionário no histórico': 'Buscar empleado en el historial',
    'Todo o histórico': 'Todo el historial',
    'Data específica': 'Fecha específica',
    'Intervalo de datas': 'Intervalo de fechas',
    'Nenhum intervalo encerrado com estes filtros.': 'No se encontraron pausas finalizadas con estos filtros.',
    'Nenhum intervalo encerrado encontrado no período selecionado.': 'No se encontraron pausas finalizadas en el período seleccionado.',
    'Informe a duração em minutos, inteira, de 1 a': 'Introduzca una duración en minutos, como número entero, de 1 a',
    'A duração não pode passar de': 'La duración no puede superar',
    'Selecione o funcionário.': 'Seleccione al empleado.',
    'A HR saída não pode estar no futuro.': 'La hora de salida no puede estar en el futuro.',
    'Este intervalo já foi encerrado.': 'Esta pausa ya ha finalizado.',

    // Armazenamento, câmera e erros comuns
    'Este navegador não oferece armazenamento de fotos (IndexedDB).': 'Este navegador no permite almacenar fotos (IndexedDB).',
    'Falha ao abrir o armazenamento de fotos.': 'No se pudo abrir el almacenamiento de fotos.',
    'Falha ao gravar a foto.': 'No se pudo guardar la foto.',
    'Gravação da foto cancelada.': 'Se canceló el guardado de la foto.',
    'Não foi possível ler a imagem (formato não suportado neste navegador).': 'No fue posible leer la imagen (formato no compatible con este navegador).',
    'Nenhuma imagem selecionada.': 'No se ha seleccionado ninguna imagen.',
    'O arquivo selecionado não é uma imagem.': 'El archivo seleccionado no es una imagen.',
    'Não foi possível converter a imagem.': 'No fue posible convertir la imagen.',
    'Este navegador não oferece acesso à câmera.': 'Este navegador no permite acceder a la cámara.',
    'Permissão de câmera negada. Autorize o acesso à câmera nas configurações do navegador.': 'Permiso de cámara denegado. Autorice el acceso a la cámara en la configuración del navegador.',
    'Nenhuma câmera foi encontrada neste dispositivo.': 'No se encontró ninguna cámara en este dispositivo.',
    'A câmera está sendo usada por outro aplicativo. Feche-o e tente novamente.': 'Otra aplicación está utilizando la cámara. Ciérrela e inténtelo de nuevo.',
    'A câmera selecionada não atende aos requisitos. Tente selecionar outra câmera.': 'La cámara seleccionada no cumple los requisitos. Intente seleccionar otra.',
    'Este navegador não oferece suporte à leitura de códigos pela câmera. Digite o código manualmente.': 'Este navegador no admite la lectura de códigos con la cámara. Introduzca el código manualmente.',
    'A câmera ainda está preparando a imagem. Aguarde um instante e tente novamente.': 'La cámara todavía está preparando la imagen. Espere un momento e inténtelo de nuevo.',
    'O navegador não informou formatos compatíveis para leitura.': 'El navegador no indicó formatos compatibles para la lectura.',
    'Não foi possível acessar o armazenamento local do navegador. Os dados não serão salvos nesta sessão.': 'No fue posible acceder al almacenamiento local del navegador. Los datos no se guardarán en esta sesión.',
    'Dados inválidos, não foram salvos:': 'Datos no válidos; no se guardaron:',
    'Falha ao salvar os dados localmente.': 'No se pudieron guardar los datos localmente.',
    'O arquivo selecionado não é um JSON válido.': 'El archivo seleccionado no es un JSON válido.',
    'O armazenamento local não está disponível.': 'El almacenamiento local no está disponible.',
    'O JSON local está corrompido. Exporte/recupere um backup antes de sincronizar.': 'El JSON local está dañado. Exporte o recupere una copia de seguridad antes de sincronizar.',
    'Supabase não está configurado.': 'Supabase no está configurado.',
    'Não há dados locais para enviar.': 'No hay datos locales para enviar.',
    'Não há snapshot remoto para baixar.': 'No hay ninguna instantánea remota para descargar.',
    'Sincronização pausada': 'Sincronización pausada',
    'A sincronização automática tentará se reconectar.': 'La sincronización automática intentará reconectarse.',
    'Sem conexão; aguardando reconexão automática': 'Sin conexión; esperando la reconexión automática',
    'Descrição:': 'Descripción:',
    'Finalização': 'Finalización',
    'Situação': 'Situación',
    'Funcionário': 'Empleado',
    'No prazo': 'Dentro del plazo',
    'Intervalos': 'Pausas',
    'intervalos': 'pausas',
    'Intervalo': 'Pausa',
    'intervalo': 'pausa',
    'OPERAÇÃO CANCELADA': 'OPERACIÓN CANCELADA',
    'Aprovar': 'Aprobar',
    'Recusar': 'Rechazar',
    'Código já registrado nesta sessão': 'Código ya registrado en esta sesión',
    'Informe o código e a categoria.': 'Introduzca el código y la categoría.',
    'Código não reconhecido:': 'Código no reconocido:',
    'Nada foi alterado.': 'No se modificó nada.',
    'Deseja registrar mesmo assim?': '¿Desea registrarlo de todos modos?',
    'Deseja manter o código repetido?': '¿Desea conservar el código duplicado?',
    'Remover o código': 'Eliminar el código',
    'desta sessão? Esta ação não pode ser desfeita.': 'de esta sesión? Esta acción no se puede deshacer.',
    'Excluir a conferência de': 'Eliminar la revisión del',
    'ocorrência(s))? Esta ação não pode ser desfeita e não existe backup automático — exporte um backup antes, se precisar guardar esses dados.': 'incidencia(s))? Esta acción no se puede deshacer y no existe una copia de seguridad automática; exporte una antes si necesita conservar estos datos.',
    'esta solicitação? Confirme que a identidade do funcionário foi verificada fora do sistema.': 'esta solicitud? Confirme que la identidad del empleado se verificó fuera del sistema.',
    'Excluir o cadastro de': 'Eliminar el registro de',
    '? Esta ação só é permitida porque não há intervalos vinculados.': '? Esta acción solo está permitida porque no hay pausas vinculadas.',
    'A partir desta saca,': 'A partir de esta saca,',
    'saca(s) da sequencia serao renumeradas. A distribuicao por rota e o historico das auditorias serao preservados. Deseja continuar?': 'saca(s) de la secuencia se renumerarán. La distribución por ruta y el historial de auditorías se conservarán. ¿Desea continuar?',
    'Abrir o pré-encerramento desta operação? O relatório será somente para leitura.': '¿Abrir el pre-cierre de esta operación? El informe será solo de lectura.',
    'Remover esta rota do veículo? O histórico da associação será preservado.': '¿Eliminar esta ruta del vehículo? Se conservará el historial de la asociación.',
    'Este navegador não é compatível com a captura de códigos pela câmera. Digite o código manualmente abaixo.': 'Este navegador no es compatible con la captura de códigos con la cámara. Introduzca el código manualmente a continuación.',
    'Falha ao capturar o código. Tente novamente.': 'No se pudo capturar el código. Inténtelo de nuevo.',
    'A rota selecionada não está mais cadastrada. Atualize a seleção.': 'La ruta seleccionada ya no está registrada. Actualice la selección.',
    'Informe o código do pacote.': 'Introduzca el código del paquete.',
    'Informe uma data e hora válidas.': 'Introduzca una fecha y hora válidas.',
    'Liberar intervalo': 'Iniciar pausa',
    '+ NOVO INTERVALO': '+ NUEVA PAUSA',
    'Ativo': 'Activo',
    'Ativa': 'Activa',
    'Inativo': 'Inactivo',
    'Excedidos': 'Fuera del plazo',
    'Duração prevista': 'Duración prevista',
    'Duração decorrida': 'Tiempo transcurrido',
    'Data da saída': 'Fecha de salida',
    'Marcar resolvida': 'Marcar como resuelta',
    'Reabrir': 'Reabrir',
    'Ver todas': 'Ver todas',
    'Ver pendentes': 'Ver pendientes',
    'Registrado em': 'Registrado el',
    'Atualizado em': 'Actualizado el',
    'Tipo do produto:': 'Tipo de producto:',
    'Gaiola correta:': 'Jaula correcta:',
    'Encontrado por:': 'Encontrado por:',
    'Foto opcional para registrar evidências.': 'Foto opcional para registrar evidencias.',
    'Foto registrada; selecione outra para substituir mantendo o histórico.': 'Foto registrada; seleccione otra para sustituirla conservando el historial.',
    'Ainda não registrada.': 'Todavía no registrada.',
    'Carregamento concluído': 'Carga completada',
    'Carregamento pendente': 'Carga pendiente',
    'Carregamento finalizado:': 'Carga finalizada:',
    'Carregamento ainda não finalizado': 'La carga todavía no ha finalizado',
    'Nenhuma rota carregada.': 'No hay rutas cargadas.',
    'Nenhuma operação XPT registrada.': 'No hay operaciones XPT registradas.',
    'Histórico de operações XPT': 'Historial de operaciones XPT',
    'O histórico reúne operações encerradas. Abra uma operação para consultar o relatório, copiar, imprimir/salvar em PDF ou excluir.': 'El historial reúne operaciones finalizadas. Abra una operación para consultar el informe, copiarlo, imprimirlo/guardarlo en PDF o eliminarla.',
    'Buscar operação, placa, motorista, rota ou conteúdo': 'Buscar operación, matrícula, conductor, ruta o contenido',
    'Digite para buscar': 'Escriba para buscar',
    'Encerrada a partir de': 'Finalizada desde',
    'Encerrada até': 'Finalizada hasta',
    'Nenhuma operação encerrada no histórico.': 'No hay operaciones finalizadas en el historial.',
    'Nenhuma operação corresponde aos filtros.': 'Ninguna operación coincide con los filtros.',
    'Relatório básico de expedição': 'Informe básico de expedición',
    'O relatório usa somente os dados registrados nesta operação. Campos não informados não são inventados. Redes por veículo são calculadas pelas quantidades G + V das rotas associadas; paletes não entram nesse cálculo.': 'El informe utiliza únicamente los datos registrados en esta operación. No se inventan los campos no informados. Las redes por vehículo se calculan con las cantidades G + V de las rutas asociadas; los palés no se incluyen en ese cálculo.',
    'Resumo de auditoria': 'Resumen de auditoría',
    'Histórico de auditorias e reauditorias': 'Historial de auditorías y reauditaciones',
    'Ocorrências e resoluções': 'Incidencias y resoluciones',
    'Nenhuma gaiola registrada.': 'No hay jaulas registradas.',
    'Nenhuma reauditoria registrada.': 'No hay reauditaciones registradas.',

    'QR Sacas': 'QRs',
    'Organize e imprima QR Codes por rota.': 'Organice e imprima códigos QR por ruta.',
    'Abrir QR Sacas': 'Abrir QRs',
    'Importar QR Codes': 'Importar códigos QR',
    'Selecione a rota de destino e importe um PDF com QR Codes, um JSON ou um CSV com container_id, facility_id e assignment.': 'Seleccione la ruta de destino e importe un PDF con códigos QR, un JSON o un CSV con container_id, facility_id y assignment.',
    'Adicionar códigos à rota': 'Añadir códigos a la ruta',
    'Arquivo de códigos': 'Archivo de códigos',
    'Importar arquivo': 'Importar archivo',
    'Exportar backup JSON': 'Exportar copia JSON',
    'Adicionar rota': 'Añadir ruta',
    'Nome da nova rota': 'Nombre de la nueva ruta',
    'Selecionar Tudo': 'Seleccionar todo',
    'Deselecionar Tudo': 'Deseleccionar todo',
    'Imprimir selecionadas': 'Imprimir seleccionadas',
    'selecionadas': 'seleccionadas',
    'Imprimir selecionadas da rota': 'Imprimir seleccionadas de la ruta',
    'Imprimir números desta rota': 'Imprimir números de esta ruta',
    'Imprimir números': 'Imprimir números',
    'Editar numeração': 'Editar numeración',
    'Novo número da saca': 'Nuevo número de la saca',
    'As sacas seguintes desta rota serão renumeradas em sequência. O campo assignment do QR Code também será atualizado.': 'Las sacas siguientes de esta ruta se renumerarán en secuencia. El campo assignment del código QR también se actualizará.',
    'Retirar rota': 'Retirar ruta',
    'Nenhuma saca nesta rota. Importe um arquivo ou adicione um QR Code.': 'No hay sacas en esta ruta. Importe un archivo o añada un código QR.',

    '+ Adicionar Rotas e Sacas': '+ Añadir rutas y sacas',
    'Adicionar sacas em lote': 'Añadir sacas en lote',
    'Informe uma rota por linha. Rotas que ainda não existem serão criadas automaticamente. Use intervalos e números separados por vírgula. Ex.: K1 10-15\nK2 16-19,20,25-30': 'Introduzca una ruta por línea. Las rutas que aún no existan se crearán automáticamente. Use intervalos y números separados por comas. Ej.: K1 10-15\nK2 16-19,20,25-30',
    'Rotas e números das sacas para cadastro em lote': 'Rutas y números de sacas para el registro por lotes',
    'Confirmar cadastro': 'Confirmar registro',
    'Cópias por saca': 'Copias por saca',
    'Quantidade de cópias por saca para todas as rotas': 'Cantidad de copias por saca para todas las rutas',
    'Quantidade de cópias aplicada a todas as rotas. Padrão: 6.': 'Cantidad de copias aplicada a todas las rutas. Predeterminado: 6.',
    'Buscar rota ou número da saca...': 'Buscar ruta o número de saca...',
    'Buscar rota ou número da saca': 'Buscar ruta o número de saca',
    'Sacas cadastradas': 'Sacas registradas',
    'Selecionadas': 'Seleccionadas',
    'Selecionar planilha': 'Seleccionar hoja de cálculo',
    'Importar planilha': 'Importar hoja de cálculo',
    'Central de impressão': 'Centro de impresión',
    'Confira a seleção, ajuste as cópias e escolha o formato antes de imprimir.': 'Revise la selección, ajuste las copias y elija el formato antes de imprimir.',
    'Formato do teste': 'Formato de prueba',
    'Formato para impressão de teste': 'Formato para impresión de prueba',
    'A4 adesiva': 'A4 adhesivo',
    'Imprimir A4 adesiva': 'Imprimir A4 adhesivo',
    'Imprimir teste de alinhamento': 'Imprimir prueba de alineación',
    'Selecione uma saca para imprimir o teste.': 'Seleccione una saca para imprimir la prueba.',
    'O gerador de QR Code não foi carregado.': 'No se ha cargado el generador de códigos QR.',
    'O navegador bloqueou a janela de impressão. Permita pop-ups para este site.': 'El navegador bloqueó la ventana de impresión. Permita las ventanas emergentes para este sitio.',
    'Não foi possível gerar as etiquetas. Nenhum trabalho foi enviado à impressora.': 'No fue posible generar las etiquetas. No se envió ningún trabajo a la impresora.',
    'Imprimir Zebra': 'Imprimir Zebra',
    'saca adicionada.': 'saca añadida.',
    'sacas adicionadas.': 'sacas añadidas.',
    'Rota retirada.': 'Ruta retirada.',


    'Voltar ao NEX': 'Volver a NEX',
    'NEX - Operação': 'NEX - Operación',
    'Resumo da conferência': 'Resumen del control',
    'Resumo de quantidades e auditorias': 'Resumen de cantidades y auditorías',
    'Selecionar ou arrastar uma planilha para atualizar as quantidades': 'Seleccione o arrastre una hoja de cálculo para actualizar las cantidades',
    'Selecionar planilha para atualizar': 'Seleccionar hoja de cálculo para actualizar',
    'Formato não suportado. Selecione um arquivo .xlsx ou .csv.': 'Formato no compatible. Seleccione un archivo .xlsx o .csv.',
    'O arquivo está vazio ou excede o limite de 20 MB.': 'El archivo está vacío o supera el límite de 20 MB.',
    'Lendo e validando a planilha.': 'Leyendo y validando la hoja de cálculo.',
    'Totais estimados da operação não representam cadastros individuais.': 'Los totales estimados de la operación no representan registros individuales.',
    'Ocorrências da sessão:': 'Incidencias de la sesión:',
    'Rotas e auditorias': 'Rutas y auditorías',
    'Resumo de rotas e auditorias individuais de sacas': 'Resumen de rutas y auditorías individuales de sacas',
    'Cancelar operação': 'Cancelar operación',
    'Texto do relatório para copiar': 'Texto del informe para copiar',
    'Selecione o texto exibido e copie manualmente.': 'Seleccione el texto mostrado y cópielo manualmente.',
    'Gerar PDF / imprimir relatório detalhado': 'Generar PDF / imprimir informe detallado',
    'A impressão não está disponível neste momento.': 'La impresión no está disponible en este momento.',
    'Não foi possível preparar o relatório para impressão.': 'No fue posible preparar el informe para imprimir.',
    'Ex.: J1_AM1': 'Ej.: J1_AM1',
    'Informe a identificação da rota.': 'Introduzca la identificación de la ruta.',
    'Ex.: 60': 'Ej.: 60',
    'Informe um número de saca usando apenas dígitos.': 'Introduzca un número de saca usando solo dígitos.',
    'Informe ao menos um número de saca.': 'Introduzca al menos un número de saca.',
    'Informe ao menos uma rota com numeros de sacas validos.': 'Introduzca al menos una ruta con números de sacas válidos.',
    'Digite as rotas e os numeros para validar antes de salvar.': 'Introduzca las rutas y los números para validarlos antes de guardar.',
    'Nome do auditor': 'Nombre del auditor',
    'Informe o número para localizar a rota.': 'Introduzca el número para localizar la ruta.',
    'Digite um número de saca válido.': 'Introduzca un número de saca válido.',
    'Número duplicado em mais de uma rota. Corrija o cadastro antes de auditar.': 'Número duplicado en más de una ruta. Corrija el registro antes de auditar.',
    'Saca não encontrada nesta operação.': 'No se encontró la saca en esta operación.',
    'Informe o número da saca.': 'Introduzca el número de saca.',
    'Informe o nome da pessoa que realizou a auditoria.': 'Introduzca el nombre de la persona que realizó la auditoría.',
    'Não foi possível registrar a auditoria.': 'No fue posible registrar la auditoría.',
    'Selecione uma rota para ver as sacas vinculadas. Vermelho indica ocorrência aguardando auditoria; roxo, auditoria concluída com ocorrência; verde, auditoria sem ocorrência. Rotas com ocorrência pendente têm prioridade visual.': 'Seleccione una ruta para ver las sacas vinculadas. El rojo indica una incidencia pendiente de auditoría; el morado, una auditoría completada con incidencia; el verde, una auditoría sin incidencias. Las rutas con incidencias pendientes tienen prioridad visual.',
    'Nenhuma rota cadastrada. Você pode importar uma planilha ou adicionar uma rota manualmente.': 'No hay rutas registradas. Puede importar una hoja de cálculo o añadir una ruta manualmente.',
    '+ Adicionar rota': '+ Añadir ruta',
    '+ Adicionar sacas em lote': '+ Añadir sacas en lote',
    'Cadastre ou importe uma rota antes de adicionar sacas.': 'Registre o importe una ruta antes de añadir sacas.',
    'Auditar Saca': 'Auditar saca',
    'Cadastre ou importe as sacas antes de iniciar uma auditoria.': 'Registre o importe las sacas antes de iniciar una auditoría.',
    '+ Adicionar saca': '+ Añadir saca',
    'Realizar nova auditoria': 'Realizar nueva auditoría',
    'Auditar saca': 'Auditar saca',
    'Retirar saca': 'Retirar saca',
    'Gaiolas e Auditoria': 'Jaulas y auditoría',

    // Recebimento XPT
    'Conteúdo copiado.': 'Contenido copiado.',
    'Recurso de impressão indisponível.': 'Recurso de impresión no disponible.',
    'Data e horário:': 'Fecha y hora:',
    'Empresa:': 'Empresa:',
    'Não informada': 'No informada',
    'Colaborador:': 'Colaborador:',
    'Quantidade total de pacotes:': 'Cantidad total de paquetes:',
    'Nº': 'N.º',
    'Não foi possível preparar o PDF.': 'No fue posible preparar el PDF.',
    'Informe o colaborador para iniciar o recebimento.': 'Introduzca el nombre del colaborador para iniciar la recepción.',
    'Recebimento iniciado.': 'Recepción iniciada.',
    'Informe o nome do colaborador.': 'Introduzca el nombre del colaborador.',
    'Dados do recebimento atualizados.': 'Datos de la recepción actualizados.',
    'Reabrir este recebimento? A bipagem e a edição dos códigos serão liberadas novamente.': '¿Reabrir esta recepción? Se volverá a permitir el escaneo y la edición de los códigos.',
    'Recebimento excluído.': 'Recepción eliminada.',
    'O código deve conter exatamente 11 números.': 'El código debe contener exactamente 11 dígitos.',
    'Este pacote já está registrado.': 'Este paquete ya está registrado.',
    'Código alterado.': 'Código modificado.',
    'Excluir o código': 'Eliminar el código',
    'Leia pelo menos um código antes de finalizar.': 'Escanee al menos un código antes de finalizar.',
    'Finalizar recebimento?': '¿Finalizar la recepción?',
    'Após finalizar, os códigos não poderão ser alterados.': 'Después de finalizar, los códigos no podrán modificarse.',
    'Operação': 'Operación',
    'Empresa (opcional)': 'Empresa (opcional)',
    'Rota (opcional)': 'Ruta (opcional)',
    'Colaborador (obrigatório)': 'Colaborador (obligatorio)',
    'Iniciar recebimento': 'Iniciar recepción',
    'Novo Recebimento': 'Nueva recepción',
    'Alterar código': 'Modificar código',
    'Salvar alteração': 'Guardar modificación',
    'Salvar dados': 'Guardar datos',
    'Editar dados': 'Editar datos',
    'Reaberto': 'Reabierto',
    'Recebimento reaberto em': 'Recepción reabierta el',
    'A bipagem está liberada.': 'El escaneo está habilitado.',
    'Histórico de finalizações e reaberturas': 'Historial de finalizaciones y reaperturas',
    'Reaberto em': 'Reabierto el',
    'Finalizado em': 'Finalizado el',
    'pacote(s) recebido(s)': 'paquete(s) recibido(s)',
    'Bipe ou digite o código do pacote': 'Escanee o introduzca el código del paquete',
    'Confirmar código': 'Confirmar código',
    'Pacotes bipados': 'Paquetes escaneados',
    'Recebimento finalizado em': 'Recepción finalizada el',
    'Os códigos não podem mais ser alterados.': 'Los códigos ya no se pueden modificar.',
    'Reabrir recebimento': 'Reabrir recepción',
    'Copiar códigos (tabela)': 'Copiar códigos (tabla)',
    'Gerar PDF / imprimir': 'Generar PDF / imprimir',
    'Finalizar recebimento': 'Finalizar recepción',
    'Histórico de recebimentos': 'Historial de recepciones',
    'Consulte e gerencie as operações registradas.': 'Consulte y gestione las operaciones registradas.',
    'Nenhum recebimento registrado.': 'No hay recepciones registradas.',
    'Ações': 'Acciones',
    'Abrir': 'Abrir',

    // XPT - operações, auditorias, veículos e relatórios
    'Operação de ': 'Operación del ',
    'ocorrência(s) ainda pendente(s): elas continuarão registradas como pendentes.': 'incidencia(s) aún pendiente(s): seguirán registradas como pendientes.',
    'Pré-encerramento — operação de ': 'Pre-cierre — operación del ',
    'Relatório copiado.': 'Informe copiado.',
    'Operação(ões) encerrada(s)': 'Operación(es) finalizada(s)',
    'Ver detalhes': 'Ver detalles',
    'Encerrada em': 'Finalizada el',
    'não registrado': 'no registrado',
    'Fim do carregamento:': 'Fin de la carga:',
    'Aberta há ': 'Abierta hace ',
    'dia(s)': 'día(s)',
    'Pendências': 'Pendientes',
    'Veículos': 'Vehículos',
    'Veículo': 'Vehículo',
    'Placa': 'Matrícula',
    'Motorista': 'Conductor',
    'Auditor': 'Auditor',
    'Auditoria': 'Auditoría',
    'Reauditoria': 'Reauditoría',
    'Concluída': 'Completada',
    'Concluído': 'Completado',
    'Resolver': 'Resolver',
    'Adicionar veículo': 'Añadir vehículo',
    'Editar veículo': 'Editar vehículo',
    'Remover veículo': 'Eliminar vehículo',
    'Associar rota': 'Asociar ruta',
    'Rotas associadas': 'Rutas asociadas',
    'Carregamento encerrado às ': 'Carga finalizada a las ',
    'encerrada em ': 'finalizada el ',
    'O relatório usa somente os dados registrados nesta operação.': 'El informe utiliza únicamente los datos registrados en esta operación.',
    'Crie uma rota para começar a organizar seus QR Codes.': 'Cree una ruta para empezar a organizar sus códigos QR.',
    "Ativos": "Activos",
    "Funcionários": "Empleados",
    "Informe o nome completo do funcionário.": "Introduzca el nombre completo del empleado.",
    "Já existe um cadastro com este nome: ": "Ya existe un registro con este nombre: ",
    "Já existe um cadastro com este nome.": "Ya existe un registro con este nombre.",
    "HR saída": "Hora de salida",
    "HR entrada": "Hora de entrada",
    "Funcionário cadastrado.": "Empleado registrado.",
    "Funcionário (obrigatório)": "Empleado (obligatorio)",
    "Setor (opcional)": "Sector (opcional)",
    "REGISTRAR RETORNO": "REGISTRAR REGRESO",
    "Intervalo liberado: ": "Pausa iniciada: ",
    "Retorno registrado: ": "Regreso registrado: ",
    "Sem setor": "Sin sector",
    " min decorridos · ": " min transcurridos · ",
    "Histórico de intervalos": "Historial de pausas",
    "Copiar ativos para WhatsApp": "Copiar pausas activas a WhatsApp",
    "Copiar histórico para WhatsApp": "Copiar historial a WhatsApp",
    "Não foi possível copiar automaticamente neste navegador.": "No fue posible copiar automáticamente en este navegador.",
    "Não há intervalos encerrados para excluir.": "No hay pausas finalizadas para eliminar.",
    "Excluir histórico": "Eliminar historial",
    "Período da saída": "Período de salida",
    "Até": "Hasta",
    "Gerar backup em PDF": "Generar copia de seguridad en PDF",
    "Importar e mesclar (JSON)": "Importar y combinar (JSON)",
    "Backup de dados (JSON) exportado.": "Copia de seguridad (JSON) exportada.",
    "Backup de Intervalos": "Copia de seguridad de pausas",
    "Gerado em: ": "Generado el: ",
    "Cadastro de funcionários": "Registro de empleados",
    "Registros de intervalos": "Registros de pausas",
    "Funcionário / setor": "Empleado / sector",
    "Saída": "Salida",
    "Retorno previsto": "Regreso previsto",
    "Retorno real": "Regreso real",
    "Tempo decorrido": "Tiempo transcurrido",
    "Em andamento · excedido": "En curso · excedida",
    "Encerrado · excedido": "Finalizada · excedida",
    "Encerrado · no prazo": "Finalizada · dentro del plazo",
    "Mensagem copiada. Cole no WhatsApp.": "Mensaje copiado. Péguelo en WhatsApp.",
    "Todos os funcionários": "Todos los empleados",
    "Todos os setores": "Todos los sectores",
    "(sem setor)": "(sin sector)",
    "Nome completo": "Nombre completo",
    "Setor: ": "Sector: ",
    "Nome contém “": "El nombre contiene “",
    "Backup inválido: ": "Copia de seguridad no válida: ",
    "Importação concluída: ": "Importación completada: ",
    "Já existe outro cadastro com este nome.": "Ya existe outro registro con este nombre.",
    "Cadastrar funcionário": "Registrar empleado",
    "Cadastrar": "Registrar",
    "No prazo (": "Dentro del plazo (",
    "Excedeu em ": "Se excedió por ",
    "Cadastro de funcionário excluýdo.": "Registro del empleado eliminado.",
    "Excluir o cadastro de ": "¿Eliminar el registro de ",
  };

  // Diálogos nativos (alert, confirm e prompt).
  Object.assign(DICIONARIO, {
    " esta solicitação? Confirme que a identidade do funcionário foi verificada fora do sistema.": " esta solicitud? Confirme que la identidad del empleado se verificó fuera del sistema.",
    "? Esta ação só é permitida porque não há intervalos vinculados.": "? Esta acción solo está permitida porque no hay pausas vinculadas.",
    "Excluir todo o histórico de intervalos (": "¿Eliminar todo el historial de pausas (",
    " registro(s))? Os intervalos ativos e os cadastros de funcionários serão preservados. Esta ação não pode ser desfeita.": " registro(s))? Se conservarán las pausas activas y los registros de empleados. Esta acción no se puede deshacer.",
    "Importar \"": "¿Importar \"",
    "\"? Os totais e as rotas serão atualizados, todas as sacas individuais desta operação serão substituídas e as auditorias vinculadas a elas serão removidas. A numeração começará novamente em 1. As rotas ausentes da planilha serão mantidas sem sacas individuais. Deseja continuar?": "\"? Se actualizarán los totales y las rutas, se sustituirán todas las sacas individuales de esta operación y se eliminarán las auditorías vinculadas. La numeración comenzará nuevamente en 1. Las rutas ausentes de la hoja se mantendrán sin sacas individuales. ¿Desea continuar?",
    "Novo numero para a saca ": "Nuevo número para la saca ",
    "Informe um numero inteiro maior que zero.": "Introduzca un número entero mayor que cero.",
    "A partir desta saca, ": "A partir de esta saca, ",
    " saca(s) da sequencia serao renumeradas. A distribuicao por rota e o historico das auditorias serao preservados. Deseja continuar?": " saca(s) de la secuencia se renumerarán. Se conservarán la distribución por ruta y el historial de auditorías. ¿Desea continuar?",
    "Nome do Auditor:": "Nombre del auditor:",
    "Informe o nome do auditor.": "Introduzca el nombre del auditor.",
    "Confirmar auditoria da saca ": "¿Confirmar la auditoría de la saca ",
    " realizada por ": " realizada por ",
    " da rota ": " de la ruta ",
    "Retirar a rota ": "¿Retirar la ruta ",
    "? Todas as sacas vinculadas tambem serao removidas deste aparelho.": "? Todas las sacas vinculadas también se eliminarán de este dispositivo.",
    "Número da nova saca:": "Número de la nueva saca:",
    "Este arquivo é um backup completo do QR Sacas. Deseja substituir os dados locais atuais?": "Este archivo es una copia de seguridad completa de QR Sacas. ¿Desea sustituir los datos locales actuales?",
    "Reabrir este recebimento? A bipagem e a edição dos códigos serão liberadas novamente.": "¿Reabrir esta recepción? Se volverán a habilitar el escaneo y la edición de los códigos.",
    "Excluir o código ": "¿Eliminar el código ",
    "Abrir o pré-encerramento desta operação? O relatório será somente para leitura.": "¿Abrir el pre-cierre de esta operación? El informe será de solo lectura.",
    "Deseja finalizar esta operação? Após a finalização, os dados ficarão somente para consulta.": "¿Desea finalizar esta operación? Después de finalizarla, los datos quedarán disponibles solo para consulta.",
    "Excluir definitivamente a operação XPT de ": "¿Eliminar definitivamente la operación XPT del ",
    "? Gaiolas, auditorias, ocorrências, veículos e os dados associados desta operação também serão removidos. Esta ação não pode ser desfeita.": "? También se eliminarán las jaulas, auditorías, incidencias, vehículos y los datos asociados a esta operación. Esta acción no se puede deshacer.",
    "Remover esta rota do veículo? O histórico da associação será preservado.": "¿Eliminar esta ruta del vehículo? Se conservará el historial de la asociación.",
    "A importação preencherá novamente os totais de sacas e pacotes. Deseja continuar?": "La importación volverá a completar los totales de sacas y paquetes. ¿Desea continuar?",
    "Remover a saca ": "¿Eliminar la saca ",
    "? As sacas atualmente cadastradas serão substituídas pelas sacas recriadas a partir da planilha, seguindo a mesma sequência global do NEX. Deseja continuar?": "? Las sacas registradas actualmente se sustituirán por las sacas recreadas a partir de la hoja de cálculo, siguiendo la misma secuencia global de NEX. ¿Desea continuar?",
    " vazio na nuvem? Uma cópia dos dados locais será preservada neste aparelho e o módulo local será iniciado vazio.": " vacío en la nube? Se conservará una copia de los datos locales en este dispositivo y el módulo local se iniciará vacío.",
    "Confirmar alteração da ocorrência para \"": "¿Confirmar el cambio de la incidencia a \"",
    "\"? O histórico será preservado.": "\"? Se conservará el historial.",
    "Excluir este recebimento inteiro?": "¿Eliminar esta recepción completa?",
    "Esta ação apagará a operação e todos os seus códigos. Não poderá ser desfeita.": "Esta acción eliminará la operación y todos sus códigos. No se podrá deshacer.",
    "Após finalizar, os códigos não poderão ser alterados.": "Después de finalizar, los códigos no podrán modificarse.",
    "Total de pacotes: ": "Total de paquetes: ",
    "Colaborador: ": "Empleado: ",
    "Rota: ": "Ruta: "
  });

  var CHAVES = Object.keys(DICIONARIO).sort(function (a, b) {
    return b.length - a.length;
  });

  function traduzirTexto(texto) {
    if (idioma !== 'es' || typeof texto !== 'string' || !texto) {
      return texto;
    }

    var resultado = texto;

    CHAVES.forEach(function (original) {
      resultado = resultado.split(original).join(DICIONARIO[original]);
    });

    return resultado;
  }

  function traduzirNo(no) {
    if (!no || no.nodeType !== Node.TEXT_NODE) return;

    var pai = no.parentElement;
    if (!pai || pai.closest('#meli-idioma')) return;

    if (pai.closest('script, style, textarea, [data-sem-traducao]')) {
      return;
    }

    var atual = no.nodeValue;
    var registro = textosOriginais.get(no);
    var original = atual;

    if (registro && atual === registro.traduzido) {
      original = registro.original;
    }

    var novoTexto = traduzirTexto(original);

    textosOriginais.set(no, {
      original: original,
      traduzido: novoTexto
    });

    if (atual !== novoTexto) {
      no.nodeValue = novoTexto;
    }
  }

  function traduzirAtributos(raiz) {
    if (!raiz || raiz.nodeType !== Node.ELEMENT_NODE) return;

    var elementos = [raiz];

    if (raiz.querySelectorAll) {
      elementos = elementos.concat(
        Array.prototype.slice.call(
          raiz.querySelectorAll('[placeholder], [title], [aria-label]')
        )
      );
    }

    elementos.forEach(function (el) {
      if (el.closest && el.closest('#meli-idioma')) return;

      var originais = atributosOriginais.get(el);

      if (!originais) {
        originais = {};
        atributosOriginais.set(el, originais);
      }

      ['placeholder', 'title', 'aria-label'].forEach(function (atributo) {
        if (!el.hasAttribute(atributo)) return;

        var atual = el.getAttribute(atributo);
        var registro = originais[atributo];

        // Se o valor atual não for o último valor aplicado pelo tradutor,
        // a aplicação atualizou o atributo e esse passa a ser o novo original.
        if (!registro || atual !== registro.traduzido) {
          registro = {
            original: atual,
            traduzido: atual
          };
        }

        var traduzido = traduzirTexto(registro.original);
        registro.traduzido = traduzido;
        originais[atributo] = registro;

        if (atual !== traduzido) {
          el.setAttribute(atributo, traduzido);
        }
      });
    });
  }

  function traduzirArvore(raiz) {
    if (!raiz) return;

    if (raiz.nodeType === Node.TEXT_NODE) {
      traduzirNo(raiz);
      return;
    }

    if (raiz.nodeType !== Node.ELEMENT_NODE &&
        raiz.nodeType !== Node.DOCUMENT_NODE) {
      return;
    }

    var walker = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    var nos = [];

    while (walker.nextNode()) {
      nos.push(walker.currentNode);
    }

    nos.forEach(traduzirNo);

    if (raiz.nodeType === Node.ELEMENT_NODE) {
      traduzirAtributos(raiz);
    }
  }

  function criarSeletor() {
    var botao = document.getElementById('meli-idioma-toggle');
    if (!botao || botao.dataset.tradutorAtivo === 'true') return;

    botao.dataset.tradutorAtivo = 'true';
    botao.addEventListener('click', function () {
      idioma = idioma === 'es' ? 'pt' : 'es';

      try {
        localStorage.setItem(CHAVE_IDIOMA, idioma);
      } catch (e) {}

      aplicarIdioma();
    });
  }

  function instalarTraducaoRelatorios() {
    var app = window.MeliNotepad;
    var report = app && app.Report;

    if (!report || reportInstalado) return;

    reportInstalado = true;

    if (typeof report.gerarTextoRelatorio === 'function') {
      var gerarOriginal = report.gerarTextoRelatorio;

      report.gerarTextoRelatorio = function () {
        return traduzirTexto(
          gerarOriginal.apply(this, arguments)
        );
      };
    }

    if (typeof report.montarDadosCompletos === 'function') {
      var montarOriginal = report.montarDadosCompletos;

      report.montarDadosCompletos = function () {
        var dados = montarOriginal.apply(this, arguments);

        if (idioma !== 'es' || !dados) return dados;

        // Traduz uma cópia para não modificar os dados originais.
        var copia = JSON.parse(JSON.stringify(dados));

        function traduzirObjeto(obj) {
          if (!obj || typeof obj !== 'object') return;

          Object.keys(obj).forEach(function (chave) {
            if (typeof obj[chave] === 'string') {
              obj[chave] = traduzirTexto(obj[chave]);
            } else if (obj[chave] && typeof obj[chave] === 'object') {
              traduzirObjeto(obj[chave]);
            }
          });
        }

        traduzirObjeto(copia);
        return copia;
      };
    }
  }

  function instalarTraducaoDialogos() {
    if (dialogosInstalados) return;
    dialogosInstalados = true;

    var alertOriginal = window.alert;
    var confirmOriginal = window.confirm;
    var promptOriginal = window.prompt;

    if (typeof alertOriginal === 'function') {
      window.alert = function (mensagem) {
        return alertOriginal.call(window, traduzirTexto(mensagem));
      };
    }

    if (typeof confirmOriginal === 'function') {
      window.confirm = function (mensagem) {
        return confirmOriginal.call(window, traduzirTexto(mensagem));
      };
    }

    if (typeof promptOriginal === 'function') {
      window.prompt = function (mensagem, valorPadrao) {
        return promptOriginal.call(window, traduzirTexto(mensagem), valorPadrao);
      };
    }
  }

  function aplicarIdioma() {
    document.documentElement.lang = idioma === 'es' ? 'es' : 'pt-BR';

    traduzirArvore(document.body);

    var botao = document.getElementById('meli-idioma-toggle');
    if (botao) {
      botao.textContent = 'PT | ES';
      botao.setAttribute('aria-label', idioma === 'es' ? 'Cambiar idioma a portugués' : 'Mudar idioma para espanhol');
      botao.title = idioma === 'es' ? 'Cambiar a portugués' : 'Mudar para espanhol';
    }

    instalarTraducaoRelatorios();

    if (window.MeliNotepad) {
      window.MeliNotepad.idioma = idioma;
    }
  }

  function iniciar() {
    criarSeletor();
    aplicarIdioma();

    if (observador) observador.disconnect();

    observador = new MutationObserver(function (mutacoes) {
      mutacoes.forEach(function (mutacao) {
        if (mutacao.type === 'characterData') {
          traduzirNo(mutacao.target);
          return;
        }

        if (mutacao.type === 'attributes') {
          traduzirAtributos(mutacao.target);
          return;
        }

        Array.prototype.forEach.call(mutacao.addedNodes, function (no) {
          if (no.nodeType === Node.TEXT_NODE) {
            traduzirNo(no);
          } else if (no.nodeType === Node.ELEMENT_NODE) {
            traduzirArvore(no);
          }
        });
      });
    });

    observador.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['placeholder', 'title', 'aria-label']
    });
  }

  instalarTraducaoDialogos();

  window.MeliNotepadTradutor = {
    idioma: function () {
      return idioma;
    },
    traduzir: traduzirTexto,
    aplicar: aplicarIdioma
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }

})(window, document);
