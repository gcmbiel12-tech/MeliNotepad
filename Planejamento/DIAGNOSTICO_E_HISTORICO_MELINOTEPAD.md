# MeliNotepad — Diagnóstico Técnico e Histórico

## Correção do fallback de autenticação offline — 17/11/2026

### Causa
- A validação do contexto operacional retornava HTTP 5xx quando o serviço de autenticação estava temporariamente indisponível.
- `falhaDeConexao()` em `js/auth-ui.js` só reconhecia falhas sem status HTTP (ex.: `TypeError` de rede). Por isso, um HTTP 503 não ativava a autorização offline já armazenada e a interface voltava para o login.

### Correção
- `js/auth-ui.js`: respostas HTTP 500–599 agora são classificadas como indisponibilidade temporária e permitem abrir o app com a última autorização operacional previamente validada.
- Respostas 4xx continuam fora do fallback; erros de autenticação/autorização não devem ser mascarados como falha de conexão.
- `tests/e2e/auth-gate.test.js`: cenário de recuperação offline agora simula HTTP 503, reproduzindo o erro observado na tela.
- `service-worker.js`: cache estático atualizado de v62 para v63.

### Segurança e limites
- Nenhuma senha foi removida ou armazenada de forma diferente.
- O acesso offline continua exigindo uma autorização operacional previamente validada e salva no próprio navegador.
- Sincronização e controles administrativos permanecem indisponíveis no modo offline.
- Ao restabelecer a conexão, o sistema tenta validar novamente a autorização no Supabase; uma negativa explícita continua bloqueando o acesso.
- A revogação de acesso durante uma desconexão só pode ser percebida quando a validação online voltar a funcionar.

### Validação
- `npm --prefix tests run unit`: 124/124 aprovados. `node tests/e2e/auth-gate.test.js`: aprovado, agora reproduzindo HTTP 503 e confirmando abertura com a autorização previamente validada, sincronização pausada e revalidação ao reconectar. `node --check` em `js/auth-ui.js`, `service-worker.js` e `tests/e2e/auth-gate.test.js`: aprovado. `git diff --check`: aprovado.


## Implantação Supabase remota — 08/11/2026

- Projeto remoto `tllmihednkqlbtfhabwu` vinculado à Supabase CLI.
- Aplicadas as nove migrations pendentes (`20261026000000` até `20261106120000`); a listagem posterior confirmou as 13 migrations locais registradas também no remoto.
- Publicada a Edge Function `shared-login`; `verify_jwt = false` conforme configuração versionada, com validação explícita da chave pública no handler.
- Configurada a secret `SHARED_LOGIN_PUBLIC_API_KEY` com a Publishable Key já configurada no cliente local.
- Teste controlado do endpoint retornou HTTP 503 e mensagem de configuração ausente, comportamento esperado enquanto não existirem a identidade técnica e os secrets da senha compartilhada. O endpoint não deve ser considerado pronto para login até essa configuração.
- A URL e a chave pública foram configuradas em `js/supabase-config.js`, mas a alteração permanece local; não houve push nem deploy do frontend no Vercel.
- Não houve criação de snapshot, migração de dados locais, commit ou push.

### Pendências

1. Criar usuário Auth técnico dedicado, confirmar o e-mail e cadastrar o UUID em `app_private.shared_access_identities`.
2. Configurar secrets `SHARED_ACCESS_PASSWORD`, `SHARED_AUTH_EMAIL`, `SHARED_AUTH_PASSWORD` e `SHARED_ACCESS_RATE_LIMIT_PEPPER`.
3. Habilitar GitHub OAuth no Supabase, configurar URLs de redirecionamento e confirmar o UUID da conta administradora vinculada; o e-mail isoladamente não é prova suficiente.
4. Configurar a URL pública do Vercel no Supabase Auth.
5. Revisar as alterações locais e publicar o frontend somente após autorização de commit/push.
6. Testar login e sincronização real em dispositivos distintos.


## Implementação de acesso compartilhado e validação Supabase local — 06/11/2026

### Implementação registrada

- Criada a identidade técnica compartilhada em `app_private.shared_access_identities`, separada das contas individuais de funcionários.
- O guard `app_private.assert_active_employee()` aceita funcionário ativo ou identidade técnica compartilhada ativa. O contexto compartilhado é identificado como `COMPARTILHADO`, com papel operacional; as RPCs administrativas continuam exigindo administrador individual.
- Criada a Edge Function `shared-login`: valida a senha no servidor, usa a identidade técnica do Supabase Auth e não expõe a senha técnica nem `service_role` ao navegador.
- Criado rate limit persistente de 10 falhas por IP em 15 minutos. O banco armazena somente hash do IP com pepper mantido no servidor; a RPC é executável somente por `service_role`.
- Preparado o botão de login GitHub para a conta individual do administrador. O provedor continua desabilitado até configuração de credenciais e confirmação do UUID real da identidade.
- A sessão continua usando `sessionStorage`; a sincronização existente por snapshots permanece separada por módulo.

### Arquivos desta implementação

- `supabase/migrations/20261106100000_add_shared_access_identity.sql`
- `supabase/migrations/20261106110000_add_shared_login_rate_limit.sql`
- `supabase/migrations/20261106120000_add_qr_sacas_snapshot.sql`
- `supabase/functions/shared-login/index.ts`
- `supabase/config.toml`
- `js/modulo-store.js` e `js/qr-sacas.js` (evento de persistencia e validador exportado)
- `js/supabase-auth.js`, `js/auth-ui.js`, `js/supabase-sync.js`, `index.html`, `css/auth.css`
- `supabase/README.md`
- `tests/supabase-shared-access-validation.sql`
- `tests/supabase-shared-login-rate-limit-validation.sql`
- `tests/supabase-snapshot-rpc-validation.sql`: aprovado com os quatro modulos, incluindo rejeicao de payload QR Sacas com versao incorreta.
- `tests/unit/shared-login-function.test.js`
- `tests/unit/supabase-auth.test.js` e `tests/e2e/auth-gate.test.js`

### Validações executadas em 06/11/2026

- Migrações `20261106100000` e `20261106110000` aplicadas ao Supabase local sem reset do banco; histórico local confirma ambas aplicadas.
- `tests/supabase-shared-access-validation.sql`: aprovado — identidade compartilhada ativa, bloqueio após desativação e grants restritos.
- `tests/supabase-shared-login-rate-limit-validation.sql`: aprovado — décima falha bloqueia por 15 minutos e permissões da tabela/RPC permanecem restritas.
- `supabase db lint --local`: `No schema errors found`.
- Testes unitários: **106 aprovados, 0 falhas**.
- E2E de autenticacao: aprovado, incluindo login individual/compartilhado, sincronizacao NEX/XPT/Intervalos/QR Sacas, inicio vazio na nuvem com backup dos dados antigos, conflito, upload de foto XPT, logout e revisao administrativa.
- E2E responsivo da autenticação: aprovado em 7 larguras (320–1280 px), sem overflow horizontal.
- `node --check` dos scripts de autenticação, importação/registro do handler TypeScript e `git diff --check`: aprovados. Permanecem apenas avisos de conversão LF/CRLF do Git no Windows.

### Pendências e limites

- Na data de 06/11/2026, o Supabase remoto ainda não estava vinculado e nenhuma migration/Edge Function havia sido publicada; consulte o registro de 08/11/2026 no início deste documento para o estado atualizado.
- GitHub OAuth ainda depende das credenciais do provedor e da confirmação do UUID da conta administradora.
- A sincronizacao por snapshots agora contempla NEX, XPT, Intervalos e QR Sacas. A integracao de QR Sacas foi validada localmente; nenhum dado antigo foi enviado automaticamente.
- Implementada no painel a acao `Iniciar vazio na nuvem` para modulos com dados locais e sem snapshot remoto. Exige confirmacao, preserva backup local, grava payload vazio validado com controle de versao e so depois substitui o estado local. O E2E confirma que os dados antigos nao sao enviados. A validacao ainda e simulada no frontend; falta executar o fluxo contra um projeto Supabase remoto autorizado.
- Em 06/11/2026, nenhum commit, push ou deploy havia sido realizado.

## Atualizacao das categorias e relatorios NEX - 04/11/2026

- A lista do NEX foi padronizada para somente oito categorias, nesta ordem: Pacotes Avariados; Pacotes Duplicados; Possiveis Duplicados; Pacotes nao Localizados em auditoria; Pacote sem Produto; Bingo; Faltando; Outra.
- Os identificadores internos foram preservados para nao invalidar ocorrencias existentes nem a restricao CHECK do banco. Pacote sem Produto permanece associado a despachar_nao_agregados; Pacotes Duplicados permanece associado a duplicados_inventario.
- O resumo de texto lista somente categorias com ocorrencias e suas quantidades, na ordem definida; o relatorio estruturado inclui as oito categorias, inclusive as zeradas; o historico agrega as quantidades pelos mesmos rotulos. Testes cobrem nomes, ordem e contagens nos tres formatos.
- Cache estatico atualizado para v41. Validacao: 87 testes unitarios e E2E NEX melhorias aprovados; sintaxe e git diff --check aprovados. Sem commit, push, deploy ou migracao remota.


> Documento consolidado de arquitetura, persistência, auditorias e validações. Os registros abaixo são históricos e podem descrever estados anteriores; para estado atual, consulte a seção “Situação da consolidação” no início e execute os testes indicados. Os conteúdos originais foram preservados integralmente.


## Atualização de navegação e validação — 29/10/2026

- Corrigido o resumo do cartão NEX para atualizar o status quando o painel de sessão muda de visibilidade e ao retornar à navegação entre módulos. O estado mostrado agora reflete a operação em andamento em vez de ficar preso ao valor calculado na inicialização.
- Corrigido o fluxo interno do NEX: ao abrir “Operação atual”, a navegação por abas aparece somente se houver sessão ativa; sem sessão, permanece a tela de início da operação.
- Adaptados os testes E2E afetados pela nova navegação por cartões, incluindo NEX, XPT e Intervalos. Os testes continuam verificando as regras de negócio, não apenas a presença dos seletores.
- Atualizada a versão do cache estático do service worker de `v28` para `v29`; `js/telas-iniciais.js` permanece incluído na lista de arquivos essenciais.
- **Testes confirmados nesta rodada:** 84 testes unitários aprovados; **11/11 scripts E2E aprovados** na execução sequencial; Intervalos 20/20 etapas; NEX regressão 31/31; NEX abas aprovado; NEX melhorias aprovado; scanner QR 7/7; XPT auditoria/carregamento/fotos/relatórios aprovado; XPT importação de planilha aprovado; tela inicial/status NEX aprovado; layout responsivo 8 larguras × 3 módulos sem overflow horizontal nem erros JavaScript; autenticação em 7 larguras aprovada. `node --check` nos scripts alterados e `git diff --check` aprovados.
- Os E2E são scripts independentes executados em sequência, sem um runner central do Playwright. A responsividade dos três módulos foi repetida nesta rodada e aprovada.
- Nenhum commit, push, deploy, publicação ou migração remota foi realizado. Todas as mudanças continuam locais.


## Atualização de implementação e regressão — 28/10/2026

- Corrigida a auditoria individual do XPT: agora exige e grava as três quantidades **G, V e P**. Antes, o formulário solicitava somente G/P e preenchia V automaticamente, o que podia registrar uma quantidade incorreta sem o usuário informar.
- Corrigida a validação central de quantidades de auditoria: G, V e P precisam ser inteiros não negativos e estar preenchidos. Auditoria individual e em lote usam a mesma regra.
- A tabela desktop de Gaiolas e Auditoria agora mostra as quantidades no formato compacto **G/V/P**, consistente com os cartões móveis e com a regra de quantidades por rota.
- Atualizado o E2E XPT para verificar G/V/P na auditoria individual, em lote e após recarregar a página; adicionados testes unitários para rejeitar V ausente e valores inválidos.
- Corrigido um seletor obsoleto no E2E de abas NEX: o teste tentava encontrar a ação de inclusão em lote dentro do cartão da rota, embora a interface atual disponibilize essa ação globalmente e a inclusão da rota seja feita por “Adicionar saca”.
- Cache estático da PWA atualizado de v23 para v24 para evitar servir os scripts antigos após a atualização.
- **Testes pós-alteração:** 80 testes unitários aprovados; 10/10 scripts E2E aprovados; responsividade validada em 8 larguras × 3 módulos, sem overflow horizontal nem erros JavaScript; sintaxe JavaScript validada; `git diff --check` aprovado.
- Nenhuma migração remota, sincronização operacional, publicação, push ou commit foi executado. As alterações permanecem locais para revisão.

## Situação da consolidação — 27/10/2026

- Pasta organizada em dois documentos por assunto.
- A suíte unitária executada nesta sessão: **79 aprovados, 0 falhas**.
- Sintaxe validada em **23 arquivos JavaScript de produção**; git diff --check sem erros (há apenas avisos de conversão LF/CRLF).
- O repositório já tinha alterações locais em css/modulos.css, index.html, js/nex-tabs.js, service-worker.js e 	ests/e2e/nex-abas.test.js; elas foram preservadas e não fazem parte desta consolidação.
- Nenhum push, deploy, commit ou migração remota foi realizado por esta organização.

## Fechamento da validação integrada — 27/10/2026

- **Unitários:** 79 aprovados, 0 falhas.
- **E2E NEX regressão:** 31 etapas aprovadas, 0 falhas. Inclui início, ocorrências, finalização, histórico, PDF, backup, câmera/fallback e registro do service worker em contexto seguro.
- **E2E Intervalos:** 20 etapas aprovadas, 0 falhas. Inclui cadastro, liberação, edição, retorno, filtros, persistência, backup e ausência de erros no console.
- **Demais E2E:** abas NEX e cores de auditoria, melhorias NEX, leitura QR (7 etapas), auditoria XPT, importação de planilha XPT, autenticação/sincronização simulada e layout responsivo aprovados.
- **Responsividade:** 8 larguras × 3 módulos sem overflow horizontal nem erros JavaScript; tela de autenticação validada em 7 larguras (320–1280 px).
- **JavaScript:** sintaxe validada em 23 arquivos de produção, sem falhas.
- **Supabase local:** 7 scripts SQL de validação passaram em transações revertidas (`ROLLBACK`), cobrindo RLS/grants, categorias NEX, esquema XPT, trilha de auditoria, contexto do funcionário, snapshots/RPC e armazenamento privado de fotos.
- Corrigidos seletores e expectativas E2E desatualizados após a reorganização das abas internas do NEX; os testes agora selecionam a aba onde os controles realmente ficam. A suíte de Intervalos limpa o toast de sucesso antes de testar ações na tabela móvel, evitando interferência visual artificial no teste.
- Corrigido o preenchimento inicial de data/hora da operação em `js/app.js`; o cache estático foi atualizado para `v20` e o `index.html` referencia a versão nova do script principal.
- `git diff --check` passou; apenas avisos normais de conversão LF/CRLF.
- **Limite do escopo:** a validação do Supabase foi feita no banco local e com E2E de autenticação/sync simulados. A sincronização operacional real do app com o Supabase remoto continua desativada; não foram aplicadas migrações remotas, abertas políticas RLS, enviados dados ou publicados artefatos.


---

## Fonte consolidada: `MAPA_ESTRUTURA_PROJETO.md` 

# Mapa da estrutura - MeliNotepad

## Arquivos de entrada e publicacao
- `index.html`: entrada da aplicacao e referencias aos scripts e estilos.
- `manifest.json`: metadados e icones da PWA.
- `service-worker.js`: cache/offline; a lista de cache deve acompanhar os arquivos carregados pelo HTML.
- `netlify.toml` e `vercel.json`: configuracoes de hospedagem para plataformas diferentes; manter a configuracao da plataforma efetivamente utilizada.
- `.gitignore`: arquivos locais e artefatos que nao devem ser publicados.
- `README.md`: instrucoes gerais e estado atual conhecido.

## Codigo ativo
- `css/`: estilos globais e dos modulos.
- `js/`: aplicacao NEX, XPT, Intervalos, armazenamento, relatorios, scanner e regras de negocio. Os scripts carregados por `index.html` sao dependencias ativas; nao remove-los sem rastrear as referencias.
- `icons/`: icones referenciados pelo HTML e pelo manifesto.
- `supabase/`: configuracao e migracoes SQL. Preservar para a evolucao da persistencia.
- `tests/`: testes unitarios, testes E2E, utilitarios e validacao de seguranca SQL. O `package.json` de testes e separado do app publicado.

## Documentacao de apoio preservada
- `AUDITORIA_INTEGRACAO_SUPABASE.md`, `MAPEAMENTO_PERSISTENCIA_E_BLOQUEIOS.md` e `PLANO_IMPLEMENTACAO_BANCO_DADOS_SUPABASE.md`: decisoes e analise de persistencia/Supabase.
- `PLANEJAMENTO_MELHORIAS_NEX_XPT.md` e `PROMPT_DEV_IMPLEMENTACAO_NEX_XPT.md`: planejamento e roteiro de implementacao; verificar o que ja foi implementado antes de executar novamente.
- `RELATORIO_VALIDACAO_NEX_XPT.md` e `REVISAO_TECNICA_NEX_XPT.md`: registros de validacao/revisao que podem conter observacoes historicas.

## Arquivos locais nao publicados
- `wip/`: prototipos, patches e capturas de trabalho em andamento; ignorados pelo Git e preservados localmente, mas nao fazem parte do app servido.
- `inventario-melinotepad.csv`: inventario local ignorado pelo Git; nao e necessario para executar o app.
- Artefatos regeneraveis como `node_modules/`, `tests/test-results/` e `supabase/.temp/` sao ignorados e nao devem ser versionados.

## Resultado da revisao de limpeza - 26/10/2026
- Os arquivos rastreados da raiz foram revisados. Nao foi identificado arquivo de execucao claramente descartavel: HTML, manifest, service worker, configuracoes de hospedagem e documentacao tem funcao operacional ou de manutencao.
- A pasta `wip/` e o CSV de inventario permanecem locais, ignorados e preservados; nao foram apagados.
- Corrigida a lista de arquivos essenciais do service worker para incluir `js/save-status.js`, ja carregado pelo HTML; cache atualizado para a versao `v7`.
- Os testes unitarios tiveram 60 aprovacoes e 1 falha conhecida. Testes E2E nao foram executados nesta revisao porque o Playwright nao esta instalado na pasta `tests/`.
- Nao excluir documentos de planejamento/revisao sem verificar se as decisoes historicas ainda sao necessarias. Evitar trata-los como especificacao atual sem conferir o codigo.


---

## Fonte consolidada: `MAPEAMENTO_PERSISTENCIA_E_BLOQUEIOS.md` 

# Mapeamento técnico — persistência e próximos passos

**Data da inspeção:** 2026-10-25  
**Escopo:** análise sem alteração funcional, sem migração de dados e sem publicação.

## 1. Estado confirmado no frontend

| Módulo | Persistência atual | Chave/armazenamento | Observações |
|---|---|---|---|
| NEX | LocalStorage | `melinotepad_data_v1` | `js/storage.js` centraliza validação, leitura, gravação e backup JSON. Modelo contém `currentSession` e `history`. |
| XPT | LocalStorage | `melinotepad_xpt_v1` | `js/modulo-store.js` e `js/xpt-regras.js`; coleção principal inclui operações e dados relacionados. Sem sincronização remota. |
| Intervalos | LocalStorage | `melinotepad_intervalos_v1` | Usa `js/modulo-store.js` e regras em `js/intervalos-regras.js`. Não usa o indicador global de salvamento da mesma forma que NEX/XPT. |
| Fotos XPT | IndexedDB | Banco `melinotepad_fotos_v1`, object store `fotos` | `js/fotos.js`; fotos são locais ao dispositivo. Não há Supabase Storage conectado. |

O HTML carrega scripts locais diretamente. A inspeção não encontrou inicialização de cliente Supabase no frontend.

## 2. Estado confirmado no banco

Migrações existentes:
- Identidade e acesso: funcionários, contas vinculadas e solicitações.
- Dados operacionais: NEX, ocorrências NEX, Intervalos e eventos de auditoria.
- Fluxo de solicitação/aprovação e bootstrap do administrador.
- Correção de tipo da RPC de listagem de solicitações pendentes.

O modelo SQL ainda não possui tabelas operacionais específicas para XPT. RLS está habilitada nas tabelas existentes, mas as tabelas permanecem fechadas para acesso direto do cliente. Isso é uma condição segura enquanto a autorização operacional não estiver implementada; o frontend não deve ser conectado por meio de permissões amplas.

## 3. Administrador inicial

O código informado para o administrador inicial é `2517361`, preservado como identificador numérico existente de sete dígitos.

Esse código, sozinho, não basta para ativar o administrador. O bootstrap atual exige:
1. Um registro ativo do funcionário em `public.employees`, com esse código e nome.
2. Uma identidade real já criada no Supabase Auth, identificada por UUID.
3. Execução do bootstrap administrativo por via controlada; a RPC não é acessível ao cliente autenticado.

Nenhum funcionário, conta Auth ou administrador foi criado. Não foi inventado nome, e-mail ou identidade. Essa etapa fica pendente até haver os dados mínimos reais para vincular a conta correta.

## 4. Sequência técnica recomendada

### Pode avançar sem decisões de regra de negócio
1. Preservar os adaptadores locais e documentar contratos de leitura/gravação.
2. Mapear os formatos completos de dados de XPT e fotos antes de desenhar tabelas definitivas.
3. Criar e testar a camada de configuração/cliente Supabase sem incluir chave secreta; não habilitar gravação remota ainda.
4. Preparar testes de autorização e migração em ambiente local descartável.
5. Definir uma estratégia de migração piloto que compare contagens e identificadores, mantendo os dados locais intactos.

### Deve esperar as alterações funcionais anunciadas
1. Congelar o modelo definitivo de XPT, principalmente estados de auditoria, quantidades G/V/P por rota, consolidação por veículo, cancelamento/finalização e relatórios.
2. Criar tabelas, constraints e RPCs definitivas de XPT.
3. Migrar a persistência dos módulos operacionais para o Supabase.
4. Remover ou alterar as chaves locais — somente após reconciliação, teste de recuperação e aprovação explícita.

## 5. Riscos que não devem ser introduzidos

- Não considerar o QR de sete dígitos, isoladamente, como autenticação.
- Não expor `service_role`, senha ou segredo administrativo no navegador ou no Git.
- Não conceder acesso amplo às tabelas para acelerar a integração.
- Não declarar dados salvos na nuvem enquanto a gravação remota não tiver sido confirmada.
- Não apagar LocalStorage/IndexedDB, nem importar os dados automaticamente para produção antes de validar mapeamentos e duplicidades.
- Não publicar nem enviar alterações ao GitHub sem autorização explícita.

## 6. Verificações executadas nesta inspeção

- `git diff --check`: passou.
- `node --check` em `storage.js`, `modulo-store.js`, `save-status.js`, `xpt.js` e `intervalos.js`: passou.
- Nenhum arquivo funcional foi alterado nesta inspeção.
- Nenhum commit, push, deploy ou publicação foi realizado.

## Conclusão

O trabalho seguro agora é preparar a integração e fechar o inventário, não conectar o aplicativo diretamente ao banco. Como haverá alterações internas nas regras, a implementação definitiva do modelo operacional deve esperar essas instruções para evitar retrabalho e incompatibilidades. A persistência local permanece intacta.


---

## Fonte consolidada: `AUDITORIA_INTEGRACAO_SUPABASE.md` 

# Auditoria inicial da integração Supabase — MeliNotepad

**Data:** 2026-10-25  
**Estado:** diagnóstico local inicial; integração funcional ainda não ativada.  
**Projeto Supabase vinculado localmente:** `tllmihednkqlbtfhabwu` (referência, não credencial).

## 1. Estado do repositório

- Repositório local: `C:\Users\gcmbi\Documents\Projetos\MeliNotepad`.
- Branch: `main`, alinhada com `origin/main` na verificação.
- Arquivos locais não rastreados preservados: `PLANO_IMPLEMENTACAO_BANCO_DADOS_SUPABASE.md`, `js/xpt-regras.js.pre-auditoria-contadores.bak`, `js/xpt.js.pre-auditoria-contadores.bak`.
- Nenhum commit, push para Git ou deploy do aplicativo foi realizado. Uma única migração corretiva aditiva foi aplicada ao banco Supabase remoto depois de validar o dry-run e testar localmente.

## 2. Configuração de ferramentas

- A pasta `supabase/` tem migrações SQL e README.
- `supabase/.temp/project-ref` existe e corresponde ao projeto informado.
- Supabase CLI disponível por `npx supabase` (sem instalação global).
- Criado `supabase/config.toml` para desenvolvimento local, com portas próprias para não interferir no stack Supabase já existente do projeto QR Ops.
- A conexão de leitura confirmou as três migrações iniciais; após a correção testada, a migração `20261025000000` também foi aplicada e a versão remota foi conferida.
- A validação identificou e corrigiu uma falha de tipo na RPC `list_pending_access_requests`; a correção foi adicionada em nova migração incremental `20261025000000_fix_pending_access_email_type.sql` e aplicada ao remoto após teste local.
- Não foi encontrado cliente Supabase inicializado no frontend; os módulos continuam usando armazenamento local.

## 3. Migrações existentes

1. `20261021000000_identity_access.sql`: funcionários, associação de contas, solicitações de acesso e objetos privados de tokens.
2. `20261021000100_operational_data.sql`: operações NEX, ocorrências NEX, registros de Intervalos e eventos de auditoria.
3. `20261021000200_access_workflow.sql`: funções RPC para solicitar, listar, aprovar e recusar acesso, além do fluxo de bootstrap do primeiro administrador.
4. `20261025000000_fix_pending_access_email_type.sql`: corrige o tipo de e-mail retornado pela RPC administrativa sem alterar dados.

### Segurança confirmada no banco remoto

Todas as tabelas operacionais e de identidade examinadas têm RLS habilitada, sem políticas, e não concedem `SELECT` direto a `anon` ou `authenticated`. As funções RPC de acesso são `SECURITY DEFINER`, pertencem a `postgres`, e as permissões verificadas negam execução anônima e `service_role`; o bootstrap administrativo também nega execução a `authenticated`. Isso mantém as tabelas fechadas, mas significa que a interface ainda não consegue usar dados operacionais. Não criar consultas diretas antes de implementar políticas e grants de menor privilégio.

A migração corretiva `20261025000000_fix_pending_access_email_type.sql` foi aplicada e verificada no remoto. O lint local passa sem erros e o fluxo de solicitação/aprovação foi validado em banco local descartável. A consulta de contagens confirmou que o banco remoto ainda não tem funcionários, contas Auth, administradores ativos ou pedidos de acesso; portanto, o bootstrap inicial depende de cadastrar a primeira identidade real e associá-la ao código de funcionário correto de sete dígitos.

### Cobertura incompleta do modelo operacional

As migrações atuais incluem NEX e Intervalos, mas não apresentam tabelas específicas de XPT. Como as regras de XPT ainda estão em evolução, o modelo desse módulo deve ser mapeado antes de criar estruturas definitivas.

## 4. Persistência atual do frontend

- NEX usa LocalStorage.
- XPT usa LocalStorage e IndexedDB para fotos.
- Intervalos usa LocalStorage.
- Os comentários e o README indicam que os dados operacionais ainda são locais e não sincronizam entre dispositivos.
- O Service Worker armazena arquivos estáticos; não é o banco dos dados operacionais.

## 5. Próximas etapas recomendadas

1. Completar o modelo de dados do XPT, incluindo referências a fotos/arquivos sem colocar imagens no banco relacional.
2. Definir as permissões operacionais por papel e criar políticas RLS/grants para NEX, XPT e Intervalos; manter as tabelas fechadas até concluir testes de leitura e escrita autorizadas/negadas.
3. Integrar Supabase Auth ao PWA e configurar somente a chave pública de cliente. A chave `service_role` nunca pode ir para o navegador.
4. Preparar o bootstrap do primeiro administrador com o código numérico existente de sete dígitos e uma identidade Auth verificada, sem credenciais padrão.
5. Implementar sincronização gradual com controle de versão/conflito, mantendo LocalStorage e IndexedDB como recuperação até reconciliar os dados.
6. Testar os fluxos no app real e executar uma migração-piloto com dados não críticos antes de habilitar os módulos operacionais.
7. Não remover dados locais nem publicar o app até passar pelos testes de segurança, integridade e recuperação.

## 6. Testes executados nesta rodada

- 61 testes unitários: todos passaram.
- Testes E2E existentes: NEX 31/31, Intervalos 18/18, leitura/normalização de QR 7/7 e XPT: aprovado.
- Banco Supabase local: as quatro migrações aplicam com sucesso; `supabase db lint --local --fail-on error` não encontrou erros.
- Validação SQL transacional: solicitação de acesso, aprovação pelo administrador, bloqueio de operador na listagem administrativa, grants diretos, RLS e restrição do bootstrap passaram; dados de teste foram revertidos.
- Banco remoto: histórico de migrações e definição/permissões da RPC corrigida foram verificados.

## 7. Atualização — 2026-10-26

A revisão do esquema identificou uma incompatibilidade entre as categorias NEX do frontend e a restrição SQL `nex_occurrences_category_valid`: o frontend passou a aceitar `bingo` e `faltando`, mas a migração inicial do banco não permitia gravá-las. Foi criada a migração incremental `20261026000000_add_nex_bingo_faltando_categories.sql`, junto com teste unitário de alinhamento frontend/SQL e script SQL transacional para validar inserções sintéticas.

A migração ainda não foi aplicada ao banco remoto. O Supabase CLI está disponível via `npx`, porém o projeto local não está vinculado e o Docker Desktop não está ativo nesta máquina; a validação de banco real fica pendente. Nenhuma política RLS foi aberta, nenhuma tabela remota foi alterada e nenhuma integração frontend foi ativada nesta etapa.

## 8. Conclusão e próximos passos

O banco remoto contém as migrações de identidade e dados para NEX/Intervalos, mas o frontend ainda não está integrado. As tabelas seguem fechadas por segurança. Antes de ativar sincronização, é necessário definir/testar políticas de acesso operacional, mapear XPT (ainda sem tabelas próprias), adicionar autenticação/configuração pública segura no PWA e planejar migração/reconciliação dos dados locais. Nenhum dado operacional foi migrado, nenhum dado local foi removido, e não houve push para Git nem publicação do app.


---

## Fonte consolidada: `REVISAO_TECNICA_NEX_XPT.md` 

# Revisão técnica — MeliNotepad (NEX, XPT e Supabase)

**Data:** 2026-10-25  
**Escopo:** leitura do planejamento, documentação, código de regras e testes existentes. Nenhum dado operacional foi alterado; nenhum deploy, push ou migração remota foi executado.

## 1. Estado confirmado

- A suíte unitária atual passou: **61/61 testes**.
- A sintaxe dos principais arquivos JavaScript foi validada e `git diff --check` não apontou problemas.
- O XPT já separa regras puras em `js/xpt-regras.js`, com testes de quantidades, auditoria, rotas, veículos e ocorrências. Essa separação deve ser preservada.
- O armazenamento atual do XPT/Intervalos é local (LocalStorage); as fotos do XPT ficam no IndexedDB. Isso não é sincronização em nuvem.
- O banco Supabase tem estrutura inicial de identidade/NEX/Intervalos, mas ainda não tem modelo operacional XPT nem cliente conectado no frontend. As tabelas remotas permanecem fechadas por segurança.
- Há um arquivo parcial em `wip/xpt-tela-parcial.js`; ele não é carregado pelo app e não deve ser tratado como implementação pronta.
- O Git está em `main`, sem alterações rastreadas pendentes no momento da inspeção; há documentos, configurações, migração e backups não rastreados. Esses arquivos devem ser revisados individualmente antes de qualquer checkpoint/commit, não adicionados em bloco.

## 2. Pontos que precisam ser resolvidos antes de mudanças maiores

### A. Quantidades G/V/P e tipo de gaiola
O código atual guarda G/V/P na auditoria da gaiola/rota e calcula redes como G + V, excluindo P. Também exclui VUC dos totais/percentuais de auditoria. O plano deve distinguir explicitamente:
- quantidade de gaiolas convencionais;
- quantidade de gaiolas de volumoso;
- quantidade de VUCs;
- paletes;
- redes de proteção calculadas por veículo.

**Recomendação:** manter G/V/P vinculados à rota, calcular redes a partir das quantidades auditadas das rotas atribuídas ao veículo e testar separadamente cenários com gaiola convencional, volumoso, VUC, rota sem auditoria e rota movida entre veículos. Não usar campos legados de redes como fonte de verdade.

### B. Auditoria e ocorrências
O status “Concluído com divergência” é derivado das ocorrências pendentes vinculadas à gaiola. Uma ocorrência resolvida deixa de marcar divergência no status calculado, embora permaneça no histórico.

**Recomendação:** preservar histórico de resolução/reabertura, documentar que o status representa divergências atualmente pendentes e garantir que o relatório histórico final não seja silenciosamente recalculado após encerramento. Se for necessário refletir correções posteriores, isso deve ser uma revisão explícita/versionada, não alteração retroativa do relatório fechado.

### C. Salvamento automático
O módulo de status já contempla “salvando/salvo/erro” e tentativa de repetição; `ModStore` também mantém uma mutação pendente se o LocalStorage falhar. Isso é uma base útil, mas não garante sozinho consistência entre duas abas/dispositivos nem persistência no Supabase.

**Recomendação:** primeiro fechar e testar a semântica local (fila/debounce, última gravação, retomada, falha e repetição idempotente); depois integrar nuvem com identificadores estáveis, controle de versão/conflito e política de autorização. O indicador “Salvo” deve sempre significar sucesso no destino ativo claramente indicado.

### D. Finalização e imutabilidade
Hoje os estados de operação distinguem carregamento encerrado de operação encerrada. Essa distinção é importante e deve continuar. A imutabilidade não pode depender só de esconder botões: as funções de mutação devem rejeitar alterações em operações finalizadas.

**Recomendação:** criar testes de regra que tentem alterar quantidades, gaiolas, veículos, auditoria e ocorrências após finalização; todos devem ser recusados. A finalização deve falhar se houver gravação pendente.

### E. Campos que serão removidos das abas
Paletes, redes, horário de saída e foto do HAND serão removidos de áreas atuais, mas o local de destino ainda precisa ser definido. Remover os campos da interface antes de definir e testar seu destino pode ocultar dados já existentes.

**Recomendação:** primeiro mapear todos os leitores/escritores e relatórios desses campos; manter leitura de dados legados; migrar a interface só depois de definir a fonte oficial. Não apagar propriedades antigas automaticamente.

### F. PDF e compartilhamento
O PDF do NEX usa a caixa de impressão do navegador; isso não equivale a gerar/baixar um arquivo PDF automaticamente. O compartilhamento nativo de arquivo depende do suporte do navegador/dispositivo.

**Recomendação:** testar geração do conteúdo, impressão e compartilhamento separadamente. Se for adotada uma biblioteca para baixar PDF diretamente, avaliar tamanho, funcionamento offline, quebras de página e suporte móvel antes de adicioná-la. A falha do PDF não deve bloquear o encerramento quando os dados estiverem salvos.

### G. Supabase e migração de dados
Não ativar consultas de frontend às tabelas atuais sem policies/grants de menor privilégio. Não colocar `service_role` no navegador. A integração deve começar com autenticação, autorização por papel e modelo XPT revisado.

**Recomendação:** fazer a integração em etapas: cliente público e Auth; teste de acesso; modelo XPT; persistência/sincronização com conflitos; migração piloto; reconciliação; só então considerar a nuvem como fonte operacional. Manter LocalStorage/IndexedDB até confirmar que nenhum dado foi perdido e que a recuperação funciona.

## 3. Ordem de execução sugerida

1. Fechar as regras de auditoria, redes, VUC/volumosos e campos removidos.
2. Implementar a experiência de auditoria XPT (individual e em lote), filtros e correções de deslocamento de tela.
3. Fortalecer ciclo de vida da operação: autosave, retomada, pré-encerramento, cancelamento, finalização imutável.
4. Consolidar relatórios completo/básico e PDF/compartilhamento.
5. Corrigir/validar o PDF do NEX e os estados de conferência.
6. Modelar XPT no Supabase e implementar autorização/autenticação antes da sincronização.
7. Executar regressão desktop/mobile e validar recuperação de falhas.

Cada fase deve ter testes próprios e não deve começar a fase seguinte enquanto os critérios de aceite não passarem.

## 4. Validações desta revisão

- `npm run unit`: **61 passaram, 0 falharam**.
- `node --check`: `js/xpt.js`, `js/xpt-regras.js`, `js/storage.js`, `js/modulo-store.js` sem erro de sintaxe.
- `git diff --check`: passou.
- Nenhuma alteração funcional, migração remota, publicação ou push foi executado nesta revisão.

## 5. Recomendação final

A principal melhoria agora não é conectar imediatamente o Supabase nem reescrever o XPT. É fechar as regras de origem dos dados e de encerramento, então implementar por fases com testes. Isso reduz o risco de duplicar quantidades, perder fotos/dados locais ou criar relatórios que mudem depois de encerrados.


---

## Fonte consolidada: `RELATORIO_VALIDACAO_NEX_XPT.md` 

# Registro de implementação e validação — NEX/XPT

Data da atualização: 24/10/2026

## Critério de encerramento das fases

As fases de implementação podem ser marcadas como **concluídas para desenvolvimento** quando o código previsto estiver implementado e as verificações automatizadas aplicáveis forem executadas. Os testes físicos de desktop e Android ficam registrados como **pendência de validação operacional**, sem bloquear o avanço das fases. Não declarar teste automatizado aprovado se não tiver execução concluída.

## Verificações automatizadas executadas

- [x] Testes unitários: 60 aprovados, 0 falhas (última execução registrada nesta sessão).
- [x] `node --check js/xpt.js`.
- [x] `node --check js/xpt-regras.js`.
- [x] `node --check tests/e2e/xpt-auditoria.test.js`.
- [x] `git diff --check` sem erros após limpeza do whitespace; avisos LF/CRLF são apenas de conversão de finais de linha.
- [ ] E2E XPT: execução iniciada; ainda sem resultado conclusivo.
- [ ] Regressão E2E NEX e Intervalos: executar novamente na validação integrada.

## Pendência de teste físico — NÃO BLOQUEIA O DESENVOLVIMENTO

**Status do item:** Concluído para a etapa de implementação; validação física pendente.

**Mensagem de pendência:** “A implementação automatizada desta fase foi concluída. Ainda falta validar fisicamente o fluxo no navegador desktop e em dispositivo Android, incluindo layout, formulários, janelas/diálogos, persistência e geração/compartilhamento de relatórios. Essa validação será realizada após a conclusão das fases previstas. Não representa aprovação dos testes físicos.”

## Observações técnicas abertas

- O teste E2E XPT está em diagnóstico e não deve ser tratado como aprovado até concluir.
- Paletes, redes de proteção, horário de saída e foto do HAND foram retirados do formulário de cadastro de veículo e estão explicitamente marcados como pendência de realocação para uma fonte de dados definida.
- Preservar alterações preexistentes no Git; não executar reset/revert global.
- Não realizar push, publicação, deploy ou migração destrutiva sem autorização explícita.

---

## Limpeza incremental de código — 27/10/2026

- Removidas 10 declarações CSS duplicadas do componente de sacas do NEX em `css/modulos.css`, preservando regras únicas de responsividade e estados.
- Atualizada a referência do stylesheet para `css/modulos.css?v=19` em `index.html`.
- Incrementada a versão do cache PWA para `v21` em `service-worker.js`, para que o navegador atualize a casca estática.
- `node --check` nos 24 arquivos JavaScript de `js/`: sem erros de sintaxe.
- Testes unitários: 79 aprovados, 0 falhas.
- `git diff --check`: sem erros; apenas avisos de conversão LF/CRLF.
- A execução agregada dos testes E2E foi iniciada, mas não apresentou resultado conclusivo nesta rodada; não registrar como aprovada.
- Nenhum arquivo foi removido ou movido. Não houve alteração de dados operacionais, migração remota, commit, push ou publicação.

### Pendências de organização

1. Consolidar as regras CSS restantes por componente sem alterar o layout aprovado.
2. Atualizar seções históricas do `README.md` que ainda descrevem a versão inicial do aplicativo.
3. Inventariar `wip/` e `inventario-melinotepad.csv`; não excluir antes de confirmar finalidade e referências.
4. Validar visualmente as cores do NEX no navegador e executar os E2E individualmente.
5. Preservar a consolidação documental em `Planejamento/` e confirmar o destino dos documentos antigos já marcados como removidos no Git.

A sequência recomendada é continuar com refatorações pequenas e cobertas por testes. A prioridade imediata permanece confirmar as cores do NEX e depois concluir a consolidação documental e do CSS.

## Limpeza e validação incremental — 27/10/2026 (continuação)

- Reescrito `README.md` para refletir os módulos atuais (NEX, XPT e Intervalos), a estrutura real, execução local, comandos de teste e os limites da validação de Supabase. O README anterior descrevia a aplicação como somente NEX e sem autenticação, o que já não correspondia ao projeto.
- Testes unitários executados novamente: 79 aprovados, 0 falhas.
- Dez suítes E2E executadas individualmente com Playwright/Chromium: `nex-abas`, `nex-melhorias`, `nex-regressao`, `intervalos`, `qr-scanner`, `responsive-layout`, `auth-gate`, `auth-layout`, `xpt-auditoria` e `xpt-importacao-planilha`; todas encerraram com código 0. A regressão NEX confirmou 31 passos e Intervalos confirmou 20 passos. A leitura física de QR pela câmera continua fora do escopo do teste headless.
- A suíte `nex-abas` confirmou por estilo computado que uma saca auditada sem ocorrência recebe o verde pastel esperado, tanto no número quanto no cartão de detalhe. As regras também definem as cores dos demais estados; teste de câmera física e de ambiente publicado continuam pendentes.
- O inventário de `wip/` confirmou que contém scripts de trabalho, rascunhos e uma planilha de teste; `wip/` e `inventario-melinotepad.csv` estão ignorados pelo Git. Foram preservados: não há evidência suficiente para excluir esses artefatos sem uma revisão de finalidade com o responsável.
- A revisão dos seletores CSS confirmou regras sobrepostas em contextos gerais, de auditoria, modal e responsividade. Elas não foram mescladas em bloco porque a cascata e a especificidade alteram o resultado; apenas duplicações exatas previamente identificadas foram removidas. Uma consolidação mais ampla exige testes de regressão visual específicos.
- Não foram realizadas exclusões adicionais, migrações remotas, commits, pushes ou publicações.

### Pendências remanescentes

1. Fazer inspeção manual em aparelho físico para câmera/QR e instalação PWA.
2. Validar a sincronização com Supabase real em ambiente autorizado antes de considerá-la operacional.
3. Consolidar CSS somente após testes visuais dedicados a desktop/mobile e aos estados de saca.
4. Revisar os artefatos ignorados de `wip/` e `inventario-melinotepad.csv` com o responsável antes de qualquer remoção.


## Consolidação CSS NEX — 27/10/2026

- Removidas declarações antigas de cor para estados de saca nos seletores `.nex-saca-numero` e `.nex-saca-dialog .nex-saca-item` que eram sobrescritas pela paleta pastel final com `!important`. Mantidas as regras de estrutura, hover, seleção e estado pendente que continuam necessárias.
- A paleta de estados fica centralizada no bloco final de status: pendente (branco), ocorrência pendente (`#fde8e7`), divergência (`#f0e6fa`) e auditada sem ocorrência (`#e5f4e8`).
- Incrementada a versão do CSS em `index.html`, de `modulos.css?v=19` para `modulos.css?v=20`, para evitar servir a versão anterior do cache.
- Validação após a alteração: 79/79 testes unitários aprovados; dez suítes E2E aprovadas (`nex-abas`, `nex-melhorias`, `nex-regressao`, `intervalos`, `qr-scanner`, `responsive-layout`, `auth-gate`, `auth-layout`, `xpt-auditoria`, `xpt-importacao-planilha`); sintaxe de 24 arquivos JS aprovada; `git diff --check` aprovado com avisos somente de conversão LF/CRLF.
- A consolidação foi intencionalmente limitada às regras de cor redundantes: os demais blocos repetidos de layout têm diferenças de especificidade, breakpoint ou contexto e não foram combinados sem evidência visual suficiente.


---

## Auditoria de fechamento do estado atual — 28/10/2026

### Escopo e preservação

- Revisados o estado do Git, a estrutura da raiz, os documentos principais, as camadas de armazenamento, autenticação/sincronização e o service worker.
- Branch atual: `main`.
- O repositório já apresenta alterações locais em `README.md`, `css/modulos.css`, `index.html`, `js/app.js`, `js/nex-tabs.js`, `service-worker.js` e quatro testes E2E; há também oito documentos antigos marcados como removidos e a pasta `Planejamento/` não rastreada. Essas alterações foram preservadas; não foi executado reset, checkout destrutivo, commit ou push.
- `git diff --check` não encontrou erros de whitespace; emitiu apenas avisos de conversão de finais de linha LF/CRLF.
- Os dois documentos consolidados existem em `Planejamento/`. Os documentos antigos marcados como removidos têm conteúdo consolidado no plano mestre e/ou no diagnóstico; manter o histórico Git intacto até uma revisão explícita de fechamento.
- Os artefatos temporários da inspeção mobile (`tests/test-results/mobile-visual-check.tmp.cjs` e `tests/test-results/mobile-inspection.png`) não existem mais.

### Validações executadas nesta auditoria

- Testes unitários: **79 aprovados, 0 falhas**.
- Sintaxe: **24 arquivos JavaScript** de `js/` verificados com `node --check`, sem falhas.
- E2E: **10/10 suítes aprovadas**, com `BASE_URL=http://127.0.0.1:4173`: `nex-abas`, `nex-melhorias`, `nex-regressao` (31 passos), `intervalos` (20 passos), `qr-scanner` (7 passos), `responsive-layout` (8 larguras × 3 módulos), `auth-gate`, `auth-layout` (7 larguras), `xpt-auditoria` e `xpt-importacao-planilha`.
- Servidor local: HTTP 200 em `http://127.0.0.1:4173`.
- Cache: `index.html` referencia `css/modulos.css?v=20`; `service-worker.js` declara `CACHE_VERSION = 'v21'`. São versões de mecanismos distintos e não há divergência que, por si só, exija alteração.

### Arquitetura observada e limites

- NEX usa a camada `js/storage.js` e sua chave de armazenamento própria.
- XPT e Intervalos usam `js/modulo-store.js`, com chaves separadas e persistência local; fotos do XPT usam IndexedDB conforme o histórico técnico existente.
- `js/supabase-auth.js` implementa chamadas reais de autenticação/RPC/Storage quando configurado; `js/supabase-sync.js` contém lógica de sincronização. Entretanto, os E2E de autenticação e sincronização executados usam simulações, e não demonstram conectividade, permissões ou reconciliação com um projeto Supabase real.
- O service worker mantém a casca estática em cache; os dados operacionais não são armazenados pelo service worker.
- Não foi executada validação contra banco Supabase local/remote, nem migração. Não há evidência nesta auditoria que autorize declarar a sincronização remota operacional.
- A inspeção automatizada mobile anterior cobriu a tela inicial em viewport 390 × 844; não equivale a uma revisão visual de todos os estados e fluxos nem substitui câmera física, instalação PWA ou validação em dispositivo real.

### Pendências identificadas

1. **Validação operacional física:** testar câmera/QR, instalação PWA e fluxos completos em dispositivo físico quando disponível.
2. **Supabase real:** validar configuração, permissões/RLS, autenticação, sincronização, conflitos, recuperação e upload/download em ambiente de teste autorizado antes de habilitar como fonte operacional.
3. **Regras ainda pendentes no plano:** definir o destino oficial de paletes, redes, horário de saída e foto do HAND removidos de formulários do XPT; confirmar o local de consulta de operações encerradas e a escolha entre relatórios completos/básicos. Não remover ou migrar dados legados antes dessas decisões.
4. **Artefatos ignorados:** `wip/` e `inventario-melinotepad.csv` continuam preservados até confirmação de finalidade; não excluir por conveniência de limpeza.
5. **Documentação de testes:** `tests/LEIA-ME.md` não listava todas as suítes E2E presentes no repositório. A lista foi complementada nesta auditoria.

### Resultado e decisão recomendada

**Estado automatizado: aprovado nos testes executados. Estado operacional completo: ainda não aprovado**, devido aos limites físicos e à ausência de validação real do Supabase. Não foram alterados arquivos de aplicação nem dados operacionais nesta auditoria; a atualização se restringiu à documentação de diagnóstico e à lista de comandos de teste. Próximo passo recomendado: tratar as decisões de negócio pendentes e, separadamente, planejar a validação Supabase em ambiente de teste, sem ativar sincronização remota por presunção.

## Verificação independente do Supabase local — 28/10/2026

### Escopo e segurança

Esta rodada manteve a sincronização operacional como etapa posterior. Não vinculou a CLI ao projeto remoto, não consultou dados remotos, não alterou configuração de autenticação, não aplicou migrações e não modificou dados operacionais. O estado Git preexistente foi preservado.

### Resultados executados

- Supabase local em execução; banco, Auth e Storage reportaram estado saudável.
- A CLI listou um projeto remoto na conta autenticada, mas informou que o repositório não está vinculado (`Not linked` / `Cannot find project ref`). O identificador do projeto não foi registrado neste documento.
- As 10 migrações locais aparecem registradas como aplicadas no banco local.
- `supabase db lint --local`: aprovado, sem erros de esquema.
- Sete validações SQL transacionais executadas no container de banco local: segurança, categorias NEX, esquema XPT, auditoria, contexto do funcionário, snapshots versionados e armazenamento de fotos. Todas passaram e terminaram com `ROLLBACK`, sem manter a massa de teste.
- `node --test tests/unit/*.test.js`: 79 aprovados, 0 falhas.
- `node --check` nos 23 arquivos JavaScript de `js/`: 0 falhas.
- `git diff --check`: aprovado; há apenas avisos existentes de conversão LF/CRLF.

### Limitações e achados

- A URL e a chave pública do frontend são obtidas de `window.MeliNotepadConfig`; `js/supabase-config.js` não contém valores embutidos e não foi encontrado arquivo `.env` na raiz nem em `supabase/`. Portanto, não há evidência de que a instância do frontend esteja configurada para o projeto remoto.
- O projeto remoto ainda não foi comparado ao esquema local. A configuração remota de Auth, RLS, RPCs, Storage e migrações permanece sem validação.
- O container opcional `supabase_vector_MeliNotepad` está reiniciando. Os logs mostram falha ao alcançar o endpoint Docker `tcp://[fdc4:f303:9324::254]:2375` por rede IPv6 indisponível. Banco, Auth e Storage permanecem saudáveis; a causa do serviço Vector deve ser investigada se o serviço de logs/analytics for necessário, sem reinicializações destrutivas.
- Os testes de frontend de Auth/RPC usam simulações e não equivalem a teste de integração remota.

### Próximos passos sem dependência do usuário

1. Continuar revisão estática das migrações, políticas de segurança e código de sincronização sem ativar sincronização.
2. Manter a comparação com o banco remoto, configuração de credenciais e qualquer migração remota bloqueadas até autorização/ambiente apropriado.
3. Fazer testes de regressão locais relevantes e registrar defeitos reproduzíveis antes de corrigir.



## Revisão estática de Supabase e configuração de reset local — 28/10/2026

### Revisão realizada

- Inspecionados `supabase/config.toml`, as dez migrações, o fluxo de autenticação (`js/supabase-auth.js`), a configuração pública (`js/supabase-config.js`), a sincronização (`js/supabase-sync.js`), o fluxo de acesso (`js/auth-ui.js`) e os testes relacionados.
- As tabelas operacionais permanecem com RLS habilitada e grants diretos revogados; as RPCs de acesso e snapshots usam `SECURITY DEFINER`, `search_path` fixo, verificação de funcionário/conta ativos e grants explícitos para `authenticated`. A revisão estática não identificou justificativa para alterar essas políticas sem teste adicional.
- A versão dos snapshots é incrementada pelo trigger `app_private.stamp_operational_row()` antes da atualização; o teste transacional confirma a versão seguinte e rejeita uma versão esperada obsoleta.
- As políticas do bucket `xpt-fotos` restringem leitura/upload/atualização a usuários autenticados com vínculo ativo; o bucket é privado e não há política de exclusão pelo cliente.

### Correção local

- `supabase/config.toml`
- `js/modulo-store.js` e `js/qr-sacas.js` (evento de persistencia e validador exportado) habilita o carregamento de seed e aponta para `./seed.sql`, mas esse arquivo não existia. Foi criado `supabase/seed.sql` intencionalmente sem registros iniciais, documentando que cadastros e o primeiro administrador devem ser configurados por fluxo administrativo controlado. Isso evita depender de dados fictícios ou credenciais predefinidas.
- Não executei `supabase db reset`: esse comando recria o banco local e poderia apagar estado de desenvolvimento existente. A existência e o caminho do arquivo de seed foram verificados, mas o reset completo continua não testado.

### Regressão após a correção

- Testes unitários: **79 aprovados, 0 falhas**.
- Sintaxe: **23 arquivos JavaScript** verificados, 0 falhas.
- E2E: **10/10 suítes aprovadas** (`nex-abas`, `nex-melhorias`, `nex-regressao`, `intervalos`, `qr-scanner`, `responsive-layout`, `auth-gate`, `auth-layout`, `xpt-auditoria`, `xpt-importacao-planilha`). Os fluxos Auth/sincronização são simulados nos testes E2E.
- `supabase db lint --local`: sem erros de esquema.
- `git diff --check`: aprovado, com avisos apenas de conversão LF/CRLF já observados.

### Limites mantidos

- A sincronização segue como última etapa e não foi ativada. Nenhuma configuração remota foi vinculada, consultada ou alterada; nenhuma migração remota foi executada.
- O container `supabase_vector_MeliNotepad` continua em reinicialização por falha de conectividade IPv6 com o endpoint Docker. Não foi reiniciado nem teve sua configuração alterada, pois banco, Auth e Storage estão saudáveis e a necessidade desse serviço ainda não foi estabelecida.
- Ainda faltam validação de reset local em ambiente descartável, testes em dispositivo físico e integração real do Supabase autorizada.


## Ajustes XPT — finalização por veículo, totais e auditoria — 28/10/2026

### Estado inicial e preservação

- Repositório oficial verificado em `C:\Users\gcmbi\Documents\Projetos\MeliNotepad`, branch `main`, HEAD `2a44c28`.
- Antes das alterações, já havia mudanças locais em `Planejamento/DIAGNOSTICO_E_HISTORICO_MELINOTEPAD.md`, `js/xpt-regras.js`, `js/xpt.js`, `service-worker.js`, `tests/e2e/nex-abas.test.js`, `tests/e2e/xpt-auditoria.test.js` e `tests/unit/xpt-regras.test.js`. Essas mudanças foram preservadas; não foi criado commit, push ou deploy.

### Alterações realizadas

- `js/xpt-regras.js`: adicionada consolidação de rotas, gaiolas (G + V) e paletes (P) por veículo, com deduplicação de IDs; totais do relatório separam quantidade de rotas de quantidades auditadas; rotas sem G/V/P completos ficam fora dos totais de gaiolas/paletes e são identificadas; a relação de rotas considera os códigos vinculados aos veículos; corrigida contagem de auditorias concluídas sem divergência; novo veículo inicia com `fimCarregamentoAt: null`.
- `js/xpt.js`: retirada a finalização global única da interface; cada veículo passa a registrar seu próprio horário de finalização, com opção de editar posteriormente; a finalização global da operação só é preenchida quando todos os veículos foram finalizados; rotas de veículo finalizado ficam protegidas contra associação/remoção/exclusão acidental; telas e relatórios separam rotas, gaiolas G+V e paletes P; relatórios básico e detalhado deixam de mostrar o horário de início; corrigida referência inexistente a `convencionais` no resumo de auditoria.
- `css/modulos.css`: status da auditoria ganhou cores e etiquetas visuais para pendente, auditando, concluída e concluída com divergência.
- `tests/unit/xpt-regras.test.js`: adicionados testes para contagens por veículo, deduplicação de rotas, totais G/V/P e relatório sem horário de início.
- `tests/e2e/xpt-auditoria.test.js`: adicionada validação de dois veículos, resumo individual, finalização independente, edição de horário e relatório.
- `Planejamento/PLANO_MESTRE_MELINOTEPAD.md`: registrada a decisão funcional mais recente para prevalecer sobre trechos históricos conflitantes.

### Validações executadas

- `node --check` em todos os arquivos JavaScript de `js/`: aprovado.
- `npm run unit` em `tests/`: **83 aprovados, 0 falhas**.
- `tests/e2e/xpt-auditoria.test.js`: aprovado, incluindo resumo G/V/P, finalização independente, edição de horário e relatório.
- `tests/e2e/responsive-layout.test.js`: aprovado — 8 larguras × 3 módulos, sem overflow horizontal ou erros JavaScript.
- `git diff --check`: aprovado; somente avisos de conversão LF/CRLF.

### Limites

- Não foi realizado commit, push, deploy nem alteração no Supabase remoto.
- Os testes E2E foram executados contra o servidor local já disponível em `127.0.0.1:4173`; não foi feito teste em dispositivo físico Android.
- Os registros legados que só possuem `op.fimCarregamentoAt` continuam sendo exibidos como finalizados para compatibilidade. Ao editar um horário legado, os veículos sem horário individual recebem o horário global anterior como base, preservando o estado existente.


## XPT — fotos separadas e relatórios com imagens — 29/10/2026

- O formulário de cada veículo agora aceita duas fotos opcionais e independentes: HAND e carreta. Cada foto é armazenada no IndexedDB local; substituições mantêm a referência anterior, sem apagar o arquivo.
- PDF básico e PDF completo incluem as fotos existentes com rótulos por tipo e placa. Os dois PDFs também estão disponíveis no histórico de operações encerradas.
- Registros antigos com foto combinada continuam sendo exibidos como foto legada. A foto antiga continua acessível mesmo quando fotos novas são adicionadas.
- O status de carregamento por veículo fica explícito na interface: pendente em amarelo e concluído em verde. A finalização continua individual por veículo, e a operação só registra fim global quando todos os veículos têm horário.
- Validação local: testes unitários 84/84; dez suítes E2E aprovadas, incluindo upload de duas imagens, presença nos PDFs básico/completo e acesso a ambos pelo histórico; sintaxe JavaScript aprovada; servidor local respondeu HTTP 200 em http://127.0.0.1:4173.
- Limite: a automação valida a geração do conteúdo de impressão, mas não verifica diálogo físico de impressão nem dispositivo móvel real. As fotos permanecem locais; sincronização real do Supabase/Storage segue pendente de validação autorizada.


## Reorganização da navegação inicial do NEX — 29/10/2026

### Alterações implementadas

- `index.html`: resumo NEX reorganizado com os cartões **Gaiolas e auditoria**, **Operação atual**, **Iniciar Nova Operação** e **Histórico e relatórios**. O cartão de operação atual e o de gaiolas só aparecem quando existe uma sessão ativa; sem sessão, aparece a ação de iniciar uma nova operação.
- `js/telas-iniciais.js`: separação entre a tela de resumo e as telas operacionais. A operação atual exibe os totais da sessão (sacas, pacotes e quantidade de rotas); os atalhos abrem as áreas corretas de gaiolas, quantidades e histórico.
- `css/modulos.css`: regras explícitas para respeitar o atributo `hidden` nos cartões e painéis, evitando que regras de layout façam conteúdo operacional aparecer junto do resumo.
- `service-worker.js`: cache estático atualizado para `v30`. `index.html` referencia `modulos.css?v=26`, `nex-tabs.js?v=19` e `telas-iniciais.js?v=2`.
- `tests/e2e/tela-inicial.test.js`: ampliado para validar ausência de operação, início de nova operação, métricas reais, acesso a gaiolas e histórico com e sem sessão ativa.

### Validações executadas

- Testes unitários: **84 aprovados, 0 falhas**.
- E2E: `tela-inicial` aprovado, incluindo navegação para histórico sem operação, navegação para gaiolas e histórico com operação ativa e conferência dos totais exibidos.
- E2E de regressão aprovados: `nex-abas`, `nex-melhorias`, `nex-regressao` (**31 passos**), `intervalos` (**20 passos**), `qr-scanner` (**7 passos**) e `responsive-layout` (**8 larguras × 3 módulos**, sem overflow horizontal ou erros JavaScript).
- Servidor local em `http://127.0.0.1:8000` respondeu HTTP 200 durante os testes.
- Não houve alteração em dados operacionais, armazenamento, regras de negócio, Supabase remoto, nem commit, push ou publicação.


## Correção da separação entre operação ativa e histórico NEX — 29/10/2026

- O histórico foi movido para uma tela independente, fora da aba Relatórios da operação em andamento.
- O atalho Histórico abre apenas a lista de conferências finalizadas; a operação atual nunca é apresentada como item de histórico.
- A consulta do histórico filtra explicitamente sessões com `status = finalizada` e `endTime` preenchido.
- A tela de histórico possui retorno ao resumo NEX. A navegação secundária duplicada de sessão/histórico foi ocultada, mantendo um único acesso ao histórico no resumo.
- A finalização continua registrando a sessão no histórico; ao finalizar, a sessão deixa de ser atual e passa a constar na lista histórica.
- Teste E2E atualizado para validar histórico vazio durante operação em aberto, inclusão após finalização e retorno ao resumo.
- Cache atualizado para `v32`; versões dos recursos: `app.js?v=21`, `nex-tabs.js?v=20`, `telas-iniciais.js?v=3` e `modulos.css?v=27`.

### Validações desta correção

- Testes unitários: **84/84 aprovados**.
- `tela-inicial.test.js`: aprovado, incluindo operação aberta fora do histórico e sessão finalizada incluída.
- `nex-abas.test.js`: aprovado.
- `nex-regressao.test.js`: **31 passos aprovados, 0 falhas**.
- `responsive-layout.test.js`: **8 larguras × 3 módulos**, sem overflow horizontal ou erros JavaScript.
- `node --check` nos arquivos JavaScript alterados e `git diff --check`: aprovados.
- Localhost `http://127.0.0.1:8000/index.html`: HTTP 200.


## Cancelamento de operação NEX com preservação no histórico — 01/11/2026

- A aba **Relatórios** passou a oferecer a ação **Cancelar operação** durante uma sessão ativa, independente da prévia do relatório.
- A ação exige confirmação explícita e informa que os dados serão preservados e que o cancelamento não pode ser desfeito.
- Ao confirmar, a sessão recebe `status = cancelada` e `endTime` com o instante do cancelamento; os dados existentes (ocorrências, rotas, sacas e auditorias) são mantidos integralmente no histórico.
- O histórico lista sessões finalizadas e canceladas, identificando claramente as canceladas. O detalhe exibe situação e horário de cancelamento.
- A validação do armazenamento aceita o novo estado `cancelada`. O cache estático foi incrementado para `v33`.
- Testes unitários: **84/84 aprovados**. A execução E2E `tela-inicial.test.js` foi tentada, mas parou em uma asserção anterior ao fluxo de cancelamento (histórico acessível sem operação ativa); portanto, o fluxo E2E de cancelamento ainda não foi validado neste ambiente.
- Nenhuma migração remota ou deploy foi executado.

## Detalhamento das ocorrências NEX e foto de evidência — 01/11/2026

- O relatório de texto passa a apresentar, junto ao código/categoria/status, data e hora, tipo do produto, rota, saca, gaiola encontrada, gaiola correta, responsável, descrição e observações quando preenchidos. Ocorrências antigas continuam compatíveis; campos ausentes são omitidos.
- O relatório estruturado também expõe os campos individualmente, além da nota consolidada, e mantém o identificador da foto quando houver.
- O formulário de ocorrência tem a ação **Tirar foto da ocorrência**. Em dispositivos móveis, o seletor usa capture=environment para solicitar a câmera traseira; a imagem é redimensionada e salva no IndexedDB existente, associada à ocorrência pelo identificador fotoId. A foto é opcional e não aumenta o LocalStorage.
- O resumo textual informa quando existe foto anexada; o arquivo binário permanece no armazenamento local do aparelho. Não foi implementada sincronização dessas fotos entre dispositivos nem incorporação binária no texto WhatsApp.
- O rodapé Nex Finalizado (HH:MM) foi removido do resumo. A saudação passa a considerar 04:00 como início de Bom dia.
- Cache estático atualizado para v34.
- Validações: testes unitários 86/86; E2E de foto/relatório aprovado; E2E de regressão NEX 31 passos, 0 falhas; sem erros JavaScript nos fluxos testados.


## Distribuição automática de sacas por Optimization — 02/11/2026

### Regra aplicada

- A importação inicial da Optimization cria automaticamente as sacas individuais a partir da quantidade informada em cada rota HYBRID.
- A distribuição segue ordem natural alfanumérica das rotas, independente da ordem das linhas: M1, M2, M3 ... M10, N1. A sequência começa em 1 e continua entre as rotas.
- A numeração é reiniciada em cada nova operação. O histórico é apenas o registro das operações anteriores; não participa da verificação de duplicidade de sacas.
- Ao importar uma nova Optimization durante a operação, o sistema pede confirmação antes de substituir as sacas individuais existentes. Cancelar preserva tudo. Confirmar recria as sacas, reinicia a numeração em 1 e remove auditorias ligadas às sacas antigas.
- Rotas que não constam na nova planilha permanecem cadastradas, mas sem sacas individuais; a distribuição nova é aplicada somente às rotas importadas.

### Arquivos alterados

- `js/app.js`: geração sequencial das sacas na criação da operação e na atualização por Optimization; duplicidade limitada à operação ativa.
- `js/nex-tabs.js`: confirmação explícita de substituição, aviso sobre remoção das auditorias associadas e estado de conclusão da importação.
- `index.html`: atualização das versões dos scripts `app.js?v=22` e `nex-tabs.js?v=21`.
- `service-worker.js`: cache estático incrementado para `v35`.
- `tests/e2e/nex-abas.test.js`: validação da distribuição inicial e atualização das expectativas de cadastro manual.
- `tests/e2e/nex-distribuicao-sacas.test.js`: cobertura de ordem natural, sequência entre rotas, cancelamento da confirmação e substituição da Optimization.
- `tests/LEIA-ME.md`: comando e escopo do novo E2E registrados.
- `Planejamento/PLANO_MESTRE_MELINOTEPAD.md`: regra funcional consolidada.

### Validações executadas

- Testes unitários: **86/86 aprovados**.
- `nex-distribuicao-sacas.test.js`: aprovado — ordem natural M1/M2/M10/N1, sequência contínua, cancelamento sem alterações e substituição confirmada.
- `nex-abas.test.js`: aprovado após ajustar as expectativas para as sacas geradas automaticamente.
- `node --check` nos arquivos JavaScript e testes alterados: aprovado.
- `git diff --check`: aprovado; avisos de conversão LF/CRLF do ambiente Windows.
- Servidor local utilizado: `http://127.0.0.1:8743` (HTTP 200).

### Observações

- A substituição de sacas também remove as auditorias vinculadas às sacas antigas; isso é informado antes da confirmação. Não há tentativa de associar auditorias antigas a novos identificadores.
- Não foi executado commit, push, deploy ou migração remota.


## Edição da numeração de sacas pelo card NEX — 02/11/2026

- O diálogo aberto ao selecionar o card da saca agora reúne as ações Fechar, Editar numeração, Auditar saca e Retirar saca.
- A edição altera o número da saca selecionada e recalcula as sacas seguintes na sequência global, respeitando a ordenação natural alfanumérica das rotas. O número informado deve ser maior que o da saca imediatamente anterior.
- Antes de aplicar, a interface informa que registros seguintes poderão ser renumerados. Os IDs das sacas e seus históricos de auditoria são preservados; somente o campo de numeração é atualizado.
- As ações foram reorganizadas em uma grade responsiva: auditoria em destaque e edição/remoção lado a lado, com empilhamento em telas estreitas.
- Arquivos alterados nesta etapa: `js/app.js`, `js/nex-tabs.js`, `css/modulos.css`, `index.html`, `service-worker.js`, `tests/e2e/nex-edicao-saca.test.js` e `tests/LEIA-ME.md`.
- Cache estático incrementado para `v36`; versões dos recursos atualizadas no HTML.
- Validações: E2E específico de edição aprovado; E2E `nex-abas.test.js` aprovado; testes unitários 86/86; `node --check` e `git diff --check` aprovados.
- Não foi executado commit, push, deploy ou migração remota.


## Vínculo de ocorrência NEX com Gaiolas e Auditoria — 02/11/2026

- O formulário de ocorrência removeu o campo **Gaiola encontrada**; em Localização ficam Tipo do produto, Rota, Saca e Gaiola correta.
- Rota e Saca passaram a ser seletores opcionais alimentados pelas rotas e sacas individuais cadastradas na operação ativa. A lista de sacas depende da rota selecionada; não é permitido registrar somente uma das duas.
- Quando selecionadas, a ocorrência persiste `sacaId` junto à rota e ao número da saca. A identificação usa o ID da saca, evitando perder o vínculo se sua numeração for alterada posteriormente.
- Uma ocorrência vinculada caracteriza divergência na saca. A contagem de divergências no resumo de Gaiolas e Auditoria e no relatório considera a união das sacas com auditoria divergente e das sacas com ocorrência vinculada, contando cada saca uma única vez. O total de sacas auditadas continua baseado nas auditorias registradas.
- Relatório textual e estruturado deixam de apresentar Gaiola encontrada; registros antigos continuam legíveis, mas o campo legado é omitido na saída.
- Cache estático atualizado para v39; versões dos scripts NEX incrementadas.

## Separação das ações de relatório NEX — 02/11/2026

- A prévia continua exibindo o relatório completo.
- **Copiar resumo** gera uma versão curta com cabeçalho, saudação, data/hora, totais e somente sacas que tiveram auditoria ou ocorrência vinculada; não lista sacas não realizadas nem detalha ocorrências.
- **Copiar Relatório Completo** copia o texto integral, com todas as sacas, status, ocorrências e detalhes.
- **Preparar relatório PDF** mantém a impressão do relatório completo e detalhado.
- As três ações ficam disponíveis tanto na prévia da operação quanto no detalhe da sessão no histórico. A cópia completa respeita eventuais edições feitas na caixa de texto do histórico.


## Captura manual pela câmera e preservação da rolagem — 06/11/2026

- O serviço compartilhado de câmera passou a abrir somente a transmissão de vídeo. A detecção por `BarcodeDetector` ocorre uma única vez, exclusivamente após o acionamento de **Capturar código**.
- O comportamento foi aplicado às ocorrências dos módulos NEX e XPT. A captura válida preenche o identificador interpretado; conteúdo inválido ou ausência de código não preenche campos e permite nova tentativa sem fechar a câmera.
- As duas interfaces exibem uma moldura de enquadramento e uma instrução para posicionar o QR Code/código de barras. A seleção de câmera continua disponível no NEX.
- Ao fechar ou concluir a captura, as faixas da câmera são interrompidas e a referência de vídeo é liberada, permitindo reabrir a câmera.
- As renderizações da lista de ocorrências NEX, telas/abas e filtros XPT, e atualização geral de Intervalos preservam a posição de rolagem. Focos após captura/registro e ao refazer a busca em gaiolas XPT usam `preventScroll` quando aplicável.
- Cache estático incrementado para `v44`.

### Arquivos alterados

- `js/scanner.js`, `js/app.js`, `js/xpt.js`, `js/nex-tabs.js`, `js/intervalos.js`
- `index.html`, `css/modulos.css`, `service-worker.js`
- `tests/e2e/qr-scanner.test.js`, `tests/e2e/xpt-camera.test.js`, `tests/LEIA-ME.md`

### Validações

- Testes unitários: **87/87 aprovados**.
- E2E de captura NEX: **7/7 etapas aprovadas**, incluindo ausência de detecção automática, leitura sob comando, tratamento de QR inválido, preservação de zeros à esquerda e rolagem.
- E2E XPT: captura manual e preservação de rolagem após registrar ocorrência aprovadas.
- E2E XPT auditoria: aprovado.
- Responsividade: **8 larguras × 3 módulos**, sem overflow horizontal nem erros JavaScript.
- E2E NEX abas e tela inicial: aprovados.
- `node --check` nos arquivos JavaScript alterados e `git diff --check`: aprovados.
- `nex-regressao.test.js`: a falha anterior era uma expectativa E2E desatualizada; em 14/11/2026, foi corrigida para o rótulo aprovado `Pacotes Avariados`, sem alteração da regra de negócio do relatório.
- Não foi validada câmera física em celular; os testes de captura usam câmera simulada do Chromium.
- Não foi executado commit, push ou deploy.

- Validação adicional em 06/11/2026: `tests/e2e/intervalos.test.js` — **20/20 etapas aprovadas** após a proteção da rolagem no módulo Intervalos.


## Auditoria rápida de saca por número — 06/11/2026

- Na área **Gaiolas e Auditoria**, foi adicionada a ação **Auditar Saca**, ao lado de **Adicionar rota** e **Adicionar sacas em lote**.
- A ação abre um cartão de diálogo com campo para número da saca, identificação automática da rota e campo para nome da pessoa responsável.
- A busca percorre as sacas individuais cadastradas em todas as rotas da operação ativa. O número é normalizado para a mesma regra já usada nos cadastros (sem zeros à esquerda).
- O cartão apresenta `Saca: 103 · Rota: K2` quando encontra exatamente uma correspondência. Saca inexistente ou número duplicado entre rotas bloqueia a confirmação.
- **Confirmar** grava auditoria concluída usando `NexOperations.auditSaca`, mantendo o histórico e a persistência existentes. **Cancelar** fecha sem gravar dados.
- A ação rápida não remove nem substitui o botão de auditoria que já existe no cartão individual de cada saca.
- Em operações sem sacas individuais cadastradas, a ação fica desabilitada.

### Arquivos desta melhoria

- `js/nex-tabs.js`
- `css/modulos.css`
- `index.html` (versões dos assets atualizadas)
- `service-worker.js` (cache `v45`)
- `tests/e2e/nex-auditoria-rapida.test.js` e `tests/LEIA-ME.md`

### Validação

- E2E da auditoria rápida em viewport de 390 px e 1280 px: aprovado; valida localização automática de rota, saca inexistente, nome obrigatório, cancelamento sem gravação e confirmação persistida na rota/saca corretas.
- Não foram alteradas as regras de distribuição, cadastro ou identificadores das sacas.
- Sem commit, push ou deploy.

## QR Sacas — registro técnico inicial (06/11/2026)

- Integração adicionada sem acoplar QR Sacas aos dados de sessão do NEX ou às operações do XPT.
- Armazenamento separado via ModStore/LocalStorage; não sincroniza entre dispositivos. Backup JSON manual disponível.
- A edição de numeração atualiza assignment e aplica deslocamento igual às sacas posteriores na ordem importada, preservando container_id, facility_id e IDs locais.
- O leitor PDF usa PDF.js e jsQR locais; o gerador de impressão usa qrcode-generator local. Licenças e versões estão registradas em js/vendor.
- Testes específicos foram adicionados para parser de intervalos, validação de payload, renumeração e fluxo básico de importação/impressão. Resultados serão registrados após execução.

- Testes executados: 92/92 unitários aprovados; fluxo E2E JSON/edição/seleção/impressão aprovado; importação E2E de PDF sintético com dois QR Codes na mesma página aprovada. Ainda falta validar os PDFs reais usados no trabalho e a impressão física.


## QR Sacas — importação da planilha NEX — 06/11/2026

- A área de importação do QR Sacas foi alinhada visualmente ao NEX, com seleção de arquivo, arrastar e soltar, estados de leitura e mensagens de resultado.
- O upload agora utiliza diretamente `MeliNotepad.NexPlanilha.analisarArquivo`, aceitando os mesmos formatos `.xlsx` e `.csv` e as mesmas colunas/regras do NEX (somente linhas HYBRID).
- São importadas as rotas e os totais de sacas e pacotes estimados. Rotas já existentes são atualizadas sem apagar QR Codes cadastrados; rotas que não aparecem no novo arquivo são preservadas.
- A quantidade estimada da planilha fica separada da quantidade de QR Codes efetivamente cadastrados. Nenhum payload, container_id ou assignment é inventado pela planilha.
- E2E dedicado com CSV: aprovado; valida rotas HYBRID, totais, preservação da ausência de payloads e layout em 390 px. `node --check`, `git diff --check` e localhost HTTP 200 aprovados.
- A importação de QR payloads via PDF/JSON/CSV precisa de uma etapa de interface própria para continuar acessível; não foi misturada à importação da planilha nesta alteração.

## QR Sacas — sacas individuais e auditoria no fluxo NEX — 06/11/2026

### Causa identificada
- A implementação anterior chamava somente o parser NexPlanilha.analisarArquivo e persistia metadados da Optimization. Não executava a etapa gerarSacasIndividuais usada pelo NEX ao iniciar/atualizar a operação. Por isso mostrava quantidades previstas, mas não criava as sacas individuais.

### Alterações
- js/qr-sacas.js: a importação agora gera cada saca individual a partir da quantidade de cada rota HYBRID, com numeração global sequencial iniciada em 1 e rotas em ordem natural alfanumérica. Rotas não presentes são mantidas vazias. A reimportação pede confirmação antes de substituir sacas e auditorias anteriores.
- js/qr-sacas.js: cada saca tem estado de auditoria, ações de edição e auditoria, status visual e histórico. Cadastro manual recebe número de saca, não payload QR.
- js/qr-sacas-regras.js: edição de numeração aceita sacas sem payload; quando existir payload QR associado, o assignment continua acompanhando a renumeração.
- css/qr-sacas.css: cartões e estados de auditoria alinhados visualmente ao padrão NEX.
- tests/e2e/qr-sacas-import-planilha.test.js: atualizado para validar geração de 18 sacas em duas rotas, sequência 1–18, ausência de payload fictício, registro de auditoria e viewport móvel.
- service-worker.js: cache atualizado para v48.

### Limite desta etapa
- Os QR payloads reais (container_id, facility_id, assignment) ainda não são associados às sacas criadas nesta importação. A associação/importação dos QR Codes e impressão ficam para a próxima etapa, conforme solicitado.
- Os dados QR preexistentes podem ser substituídos pela reimportação; a confirmação avisa que sacas e auditorias atuais serão substituídas.

## QR Sacas — estado vigente da interface e impressão (06/11/2026)

Este registro atualiza e prevalece sobre as descrições anteriores do módulo QR Sacas que mencionam auditorias, pacotes, pendências ou ocorrências. Essas descrições permanecem no histórico para explicar etapas anteriores, mas não representam o comportamento atual.

- O módulo QR Sacas não possui fluxo de auditoria, pacote, pendência ou ocorrência. Esses elementos foram removidos da interface e da lógica do módulo.
- A importação da planilha NEX permanece disponível e é responsável por criar/atualizar rotas e sacas individuais. Os payloads reais de QR não são inventados pela planilha.
- A seleção pode ser individual ou global: Selecionar Tudo e Deselecionar Tudo abrangem as sacas de todas as rotas, inclusive as recolhidas. O contador informa o total selecionado.
- Imprimir fica desabilitado sem seleção. Antes de gerar a impressão, o módulo valida se cada saca selecionada possui payload completo e assignment correspondente ao número atual. Se faltar payload, informa os números e bloqueia a impressão.
- Há um controle universal de quantidade, padrão 6, e um controle numérico individual ao lado de Retirar rota. As rotas acompanham o universal até receberem um valor individual; a exceção individual prevalece, e limpar o campo restaura o valor universal. A impressão repete a etiqueta/QR da saca conforme a quantidade efetiva da rota, sem alterar o payload ou a numeração original.
- Foram removidos os textos explicativos redundantes do topo e da seção Importar planilha, preservando os títulos, o seletor/arraste de arquivo e os status da importação.
- A origem/fluxo definitivo para associar os QR Codes reais às sacas continua pendente de decisão. Não assumir que a importação da planilha fornece esses códigos.
- No desktop, o painel de rotas ocupa uma área mais larga; em telas móveis, a lista permanece em uma coluna.
- Arquivos desta etapa: js/qr-sacas.js, css/qr-sacas.css, tests/e2e/qr-sacas-import-planilha.test.js, além das integrações do módulo no HTML, shell, tela inicial, tradutor e service worker.
- Validação: node --check nos arquivos JS alterados; node --test tests/unit/qr-sacas-regras.test.js (5/5); node tests/e2e/qr-sacas-import-planilha.test.js (aprovado, incluindo seleção, bloqueio sem payload, impressão com payload válido e largura desktop); node tests/e2e/nex-abas.test.js (aprovado); git diff --check sem erros de whitespace.
- Validação adicional do controle de cópias: node --check em js/qr-sacas.js e no E2E; node tests/e2e/qr-sacas-import-planilha.test.js aprovado, verificando quantidade independente por rota, mínimo de uma cópia e geração de duas etiquetas para uma saca configurada com duas cópias; node --test tests/unit/qr-sacas-regras.test.js (5/5); git diff --check sem erros de whitespace. Interface conferida por captura desktop e mobile, sem overflow horizontal.
- Os E2E legados qr-sacas.test.js e qr-sacas-pdf.test.js ainda usam seletores de uma interface anterior e não foram considerados aprovados nesta etapa.
- Os arquivos operacionais Planejamento/Aduana.csv, Planejamento/audited_shipments.csv e backups locais em dados/qr-sacas/ não fazem parte do código-fonte e não devem ser versionados.


## Implementação inicial de QR Rotas — 08/11/2026

Foi criada a primeira camada de interface e seleção visual do QR Rotas. A navegação interna separa QR Sacas e QR Rotas sem substituir o código existente de QR Sacas. A seleção em massa por rota, a seleção individual posterior e o recolhimento/expansão foram validados em E2E. A lista é montada a partir de texto digitado no formato `A1-A10,A14,B1-B12,C5` e não é persistida. A integração com os códigos reais, identificação de turno, payload, impressão e sincronização permanece pendente do arquivo de códigos e das próximas decisões. A regressão QR Sacas/importação e os 106 testes unitários passaram.


## Sincronização automática Realtime — auditoria e implementação local (08/11/2026)

### Diagnóstico
- A gravação local já disparava melios:local-change e o sincronizador já enviava snapshots por RPC para os módulos ativados.
- Faltava uma assinatura Supabase Realtime para detectar alterações feitas por outros dispositivos sem depender de foco/visibilidade.
- A ativação dos módulos era local por navegador; um dispositivo novo não baixava automaticamente snapshots existentes.
- A reconciliação já usava versionamento otimista e bloqueava conflitos, mas precisava reconhecer o eco de uma gravação própria e retomar tentativas após reconexão.

### Implementação local
- Adicionado o SDK oficial @supabase/supabase-js 2.119.0 como arquivo local versionado, com licença MIT, carregado antes de supabase-sync.js e incluído no cache do service worker.
- SupabaseAuth.sessaoAtual() expõe a sessão validada/renovada pelo mecanismo existente para autenticar o canal Realtime sem criar outra sessão persistente.
- supabase-sync.js assina INSERT/UPDATE/DELETE de public.module_snapshots, reconcilia snapshots alterados, revalida JWT periodicamente, tenta reconectar com backoff e reage aos eventos online/offline.
- NEX, XPT e Intervalos fazem bootstrap automático em dispositivo vazio: baixam snapshot existente ou ativam versão zero se a nuvem ainda não tiver dados. Dados locais não vazios e divergentes continuam protegidos por escolha explícita.
- QR Sacas foi deliberadamente excluído do bootstrap e da aplicação de eventos Realtime nesta etapa.
- O estado remoto aplicado é gravado no LocalStorage e comunicado aos módulos pelo evento interno melios:remote-change. NEX, XPT e Intervalos atualizam seus estados em memória sem recarregar a página inteira.

### Banco e segurança
- Nova migration local: supabase/migrations/20261108190000_enable_module_snapshot_realtime.sql.
- A migration concede somente SELECT a authenticated, protegido pela RLS que valida get_my_employee_context().authorized, e adiciona module_snapshots à publicação supabase_realtime. As RPCs versionadas permanecem como único caminho de escrita.
- Nova validação SQL: tests/supabase-realtime-validation.sql.
- A migration não foi aplicada no Supabase remoto; depende de revisão e autorização.

### Testes
- node --check em supabase-auth.js, supabase-sync.js, SDK local e service worker: aprovado.
- npm run unit: 107/107 aprovados, incluindo teste de bootstrap e evento Realtime simulado.
- node tests/e2e/auth-gate.test.js: aprovado com Auth/RPC/Storage simulados.
- Carregamento real do SDK UMD no Chromium local: window.supabase.createClient disponível e sem page errors.
- git diff --check: aprovado.
- Ainda não testado: migration no banco remoto, política RLS efetiva no Supabase remoto, WebSocket Realtime real e sincronização entre dois dispositivos.

### Limites conhecidos
- A atualização remota usa evento interno por módulo, sem recarregar a página inteira. Os módulos atualizam suas estruturas em memória e renderizam novamente suas áreas de dados.
- Dispositivo com dados locais antigos divergentes não é sobrescrito automaticamente.
- A primeira carga de dados locais existentes para a nuvem ainda exige decisão explícita por módulo.
- QR Sacas permanece fora da sincronização automática desta etapa.


## QR Rotas — agrupamento dos 884 QR Codes por setor — 09/11/2026

### Regra aplicada
- Abas: AM, PM, SD, SDE, CHP e CPM.
- AM1 e AM101 são apresentados na aba AM; PM1 e PM101 na aba PM; SDE1 na aba SDE. SD, CHP e CPM permanecem como setores próprios.
- A identificação original continua associada a cada QR. Assim, dois QR Codes com a mesma rota e numeração, mas origem AM1/AM101 ou PM1/PM101, não são mesclados nem descartados.
- Cada QR continua identificado pelo payload original, com container_id, facility_id e assignment preservados.

### Implementação local
- `js/qr-rotas.js`: leitura dos cinco TXT originais, validação dos payloads, agrupamento por setor/rota, abas com contagem, identificação de origem, seleção global, por rota e individual.
- `css/qr-rotas.css`: navegação e cartões responsivos.
- `service-worker.js`: inclusão dos cinco TXT no cache estático e atualização para v50.
- `tests/e2e/qr-rotas.test.js`: cobertura do inventário, agrupamento, seleção, troca de setor, recolhimento e viewport móvel.
- Os arquivos TXT originais não são alterados. A leitura é feita no navegador; a seleção é temporária e não é persistida.
- QR Sacas permanece inalterado. Não foi implementada geração ou impressão de etiquetas QR Rotas.

### Inventário validado antes da implementação
- Total: 884 payloads em cinco arquivos.
- AM: 297 (AM1).
- PM: 356 (PM1 + PM101).
- SD: 136.
- SDE: 56 (SDE1).
- CHP: 25.
- CPM: 14.
- Nenhum assignment ou container_id duplicado na análise dos arquivos originais.

### Publicação
- Alterações mantidas localmente, sem commit ou push. Como os cinco TXT estão em `dados/qr-rotas/originais` e ainda não estão versionados, será necessário incluí-los no Git junto com a implementação para que o módulo carregue os dados no Vercel.

## QR Rotas - geração de impressão local - 09/11/2026

Foi adicionada preparação de impressão a partir da seleção temporária existente. A interface oferece Grade A4, Grande A4 e etiqueta térmica para Zebra ZD411, com tamanhos Pequeno e Médio. O gerador usa a biblioteca QR já carregada pelo projeto e codifica o objeto JSON original de cada registro. A identificação visível usa o assignment completo, removendo o caractere > apenas na apresentação. Não há alteração dos TXT, payloads ou persistência. A impressão Zebra usa inicialmente 50 mm de largura e 30/40 mm de altura; a medida final deve ser validada com a mídia instalada na impressora.

## QR Rotas - geração de impressão local - 09/11/2026

Foi adicionada preparação de impressão a partir da seleção temporária existente. A interface oferece Grade A4, Grande A4 e etiqueta térmica para Zebra ZD411, com tamanhos Pequeno e Médio. O gerador usa a biblioteca QR já carregada pelo projeto e codifica o objeto JSON original de cada registro. A identificação visível usa o assignment completo, removendo o caractere > apenas na apresentação. Não há alteração dos TXT, payloads ou persistência. A impressão Zebra usa inicialmente 50 mm de largura e 30/40 mm de altura; a medida final deve ser validada com a mídia instalada na impressora.


## QR Rotas - seleção em massa por setor e validação da impressão - 09/11/2026

### Alterações
- js/qr-rotas.js: **Selecionar todos os QRs** percorre somente as rotas do setor ativo. Seleções feitas em outros setores permanecem acumuladas; **Limpar seleção** continua global.
- A impressão oferece Grade A4, Grande A4 e Zebra ZD411, tamanhos Pequeno/Médio, identificação visível pelo assignment sem o marcador inicial > e payload JSON original intacto. O cache estático foi incrementado para v53 para distribuir a alteração do JavaScript.
- O E2E verifica seleção AM/PM/CPM cumulativa e isolada por aba, além das seis combinações de formato/tamanho, conteúdo do QR, identificação e ausência de título de rota.

### Validação
- node ode --check js/qr-rotas.js: aprovado.
- node ode --check tests/e2e/qr-rotas.test.js: aprovado.
- node ode tests/e2e/qr-rotas.test.js: aprovado (884 payloads, seleção por setor/rota/individual, acumulação entre setores, recolhimento, impressão e layout móvel).
- `git diff --check`: aprovado; somente avisos de conversão LF/CRLF em arquivos já modificados.
- Impressão física na Zebra e calibração da mídia não foram testadas. As dimensões configuradas permanecem 50 x 30 mm (Pequeno) e 50 x 40 mm (Médio).
- Nenhum commit, push ou deploy foi realizado.


## QR Rotas - leitura dos arquivos separados por setor - 09/11/2026

- js/qr-rotas.js agora carrega os seis arquivos operacionais diretamente de dados/qr-rotas/: AM, PM, SD, SDE, CHP e CPM.
- O nome do arquivo é validado contra o setor extraído do assignment. AM1/AM101 continuam normalizados para AM; PM1/PM101 para PM; SDE1 para SDE.
- Os arquivos originais em dados/qr-rotas/originais/ não foram alterados e deixam de ser consultados pela interface.
- service-worker.js inclui os seis arquivos operacionais no cache estático e foi atualizado para v54.
- E2E verifica os totais por arquivo (297, 356, 136, 56, 25 e 14) e mantém os testes de interface/seleção/impressão.

## Atualização automática e persistência de autenticação - 09/11/2026

- Causa identificada: o Service Worker atendia primeiro pelo cache, inclusive navegações e arquivos sem versionamento individual. Isso podia manter uma versão antiga após publicação.
- O Service Worker agora tenta a rede primeiro para recursos da própria origem e usa o cache como fallback offline. A versão do cache foi incrementada para v55; caches antigos do próprio MeliNotepad são removidos na ativação.
- A sessão Supabase passa a ser persistida em localStorage, permitindo sobreviver a recargas, novas abas e reinicializações do navegador enquanto o refresh token continuar válido. Sessões existentes em sessionStorage são migradas automaticamente. Logout remove os dois registros.
- A senha digitada não é persistida; somente tokens emitidos pelo Supabase são armazenados. A validade continua controlada pelo Supabase e pela renovação do refresh token.
- O E2E de autenticação inclui recarga após login compartilhado.
- O teste E2E dedicado tests/e2e/auth-session-reload.test.js valida a persistência da sessão compartilhada após recarregar a página.
- tests/unit/supabase-auth.test.js cobre armazenamento persistente, migração de sessão anterior, renovação, logout e callbacks.
- A inicialização da sincronização também teve uma referência não declarada (nomes) corrigida: agora a indicação de dados locais considera os módulos realmente ativados.


---

## Consolidação de conversas antigas — decisões e verificações pendentes (10/11/2026)

O registro abaixo foi extraído dos resumos de conversas do projeto disponíveis nesta sessão, não de transcrições integrais. Ele preserva os pontos identificáveis sem afirmar resultados que não puderam ser comprovados.

### Conversas gerais de melhorias

- Foram solicitados ajustes para reduzir textos técnicos redundantes sobre acesso compartilhado e sincronização, reorganizar o cabeçalho e posicionar a ação de voltar/início à direita, próxima de Sair.
- Foi solicitada revisão completa da tradução da interface.
- Foi relatado que o botão Voltar em celular podia sair do aplicativo quando o usuário pretendia retornar à aba/tela inicial. O comportamento final deve ser conferido no código e no navegador; o resumo da conversa não comprova sozinho a validação definitiva.
- Também foi relatado que o botão de voltar ainda permanecia à esquerda após um ajuste visual. Confirmar a posição atual antes de qualquer nova alteração.

### Intervalos

- Solicitação registrada: incluir uma opção simples para excluir o histórico de intervalos.
- Solicitação registrada: sincronizar automaticamente novos intervalos entre computador e celular, sem exigir atualização manual e sem exibir download ao usuário.
- O histórico deve distinguir a exclusão de registros históricos da exclusão/alteração de dados operacionais atuais. A implementação e a proteção por confirmação precisam ser conferidas antes de considerar a tarefa concluída.

### QR Rotas

- Foram solicitados ajustes de legibilidade do texto da rota/assignment nos QR Codes impressos e refinamento do layout da folha.
- Os formatos acordados são Grade A4, Grande A4 e etiqueta Zebra ZD411, cada um com tamanhos Pequeno e Médio. Não é necessário imprimir a palavra Rota; deve aparecer a identificação operacional, por exemplo A2_AM1.
- A normalização visual acordada: AM1 e AM101 aparecem na aba AM; PM1 e PM101 na aba PM; SDE1 na aba SDE. A origem original deve continuar preservada para não mesclar payloads distintos.
- A seleção por setor, rota e QR individual deve ser cumulativa entre setores; “Selecionar todos” limita-se ao setor aberto e “Limpar seleção” é global.
- Os resumos das conversas indicam que houve implementação e pedidos de commit/push em etapas de QR, mas não constituem evidência suficiente para atestar o estado remoto atual de cada alteração. O código, Git e publicação devem ser usados para confirmar.

### Limites desta consolidação

- Os documentos já continham um histórico técnico extenso até 09/11/2026, incluindo QR Rotas, sincronização Realtime, atualização do Service Worker e persistência de sessão.
- Não foi possível recuperar por esta sessão o texto integral de todos os chats antigos; os resumos disponíveis não contêm cada detalhe, arquivo alterado, teste ou resultado de publicação.
- Portanto, não excluir conversas antigas ainda se a exigência for preservar absolutamente todo o conteúdo. Antes da exclusão, é necessário exportar/consultar as transcrições integrais e comparar com estes dois documentos.
- Nenhum código de aplicação foi alterado nesta consolidação. Nenhum commit, push, deploy, migração ou exclusão de conversa foi executado.

## Implementação — Recebimento XPT — 13/11/2026

### Arquivos envolvidos

- js/xpt-recebimento.js: interface, scanner, bloqueio de duplicidade, remoção de leitura, finalização, cópia tabulada e relatório para impressão/PDF.
- js/xpt.js e js/xpt-regras.js: integração da aba e validação compatível com o formato anterior do XPT.
- js/supabase-sync.js: recebimentos passam a contar como dados XPT ao avaliar se o snapshot está vazio.
- index.html, css/modulos.css e service-worker.js: carregamento, apresentação responsiva e cache estático v58.
- tests/unit/xpt-regras.test.js e tests/e2e/xpt-recebimento.test.js: validações do formato e fluxo de interface.

### Validações desta implementação

- Testes unitários: 118 aprovados, 0 falhas.
- E2E específico: cadastro, leitura sequencial, bloqueio de duplicidade, contador, finalização, cópia, impressão/PDF, retorno à aba Operações e largura móvel de 390 px aprovados.
- node --check nos scripts alterados e git diff --check aprovados.
- A geração de PDF usa a impressão do navegador; o usuário escolhe Salvar como PDF no diálogo de impressão. O compartilhamento direto de um arquivo PDF gerado pelo app não foi implementado nesta etapa.
- Não houve commit, push, deploy ou alteração no Supabase remoto.

## Melhoria do scanner — Recebimento XPT — 14/11/2026

### Regras implementadas
- O scanner aceita código de barras composto por exatamente 11 dígitos ou QR Code JSON no formato `{"id":"48298572616","t":"lm"}`. O campo `id` é normalizado como identificador único, de modo que os dois formatos do mesmo pacote são tratados como duplicidade.
- Conteúdo QR malformado, tipo diferente de `lm`, ausência de `id` ou identificador com quantidade diferente de 11 dígitos é rejeitado sem gravação.
- Leitura válida exibe confirmação verde e um bip curto; código inválido exibe alerta vermelho e dois bips; duplicidade exibe alerta vermelho e três bips. O feedback visual retorna ao estado verde após 1 segundo.
- O feedback visual não bloqueia a captura do scanner. O campo permanece focado e cada leitura é processada no Enter enviado pelo leitor.
- Durante a bipagem, a lista de códigos fica oculta; o contador permanece visível. A relação completa aparece após a finalização.
- Adicionada ação para desfazer a última leitura, com confirmação. A finalização apresenta resumo de empresa, rota, colaborador e quantidade antes de bloquear o recebimento.

### Arquivos alterados
- `js/xpt-recebimento.js`
- `css/modulos.css`
- `index.html` (versão do CSS atualizada)
- `service-worker.js` (cache v60)
- `tests/e2e/xpt-recebimento.test.js`
- `Planejamento/DIAGNOSTICO_E_HISTORICO_MELINOTEPAD.md`

### Limites de validação
- O som depende do suporte a Web Audio e da política de áudio do navegador; o feedback visual permanece disponível mesmo se o áudio for bloqueado.
- Scanner físico e sua configuração de sufixo Enter ainda precisam ser testados no equipamento real.
- A confirmação de 1 segundo é visual e não cria bloqueio artificial entre leituras.

## Ajuste de arquitetura de navegação — Recebimento XPT — 14/11/2026

### Causa
A implementação inicial colocou Recebimento XPT como terceira aba interna do módulo XPT. A decisão de navegação foi esclarecida posteriormente: o recebimento deve ser um módulo de primeiro nível, visível junto de NEX, XPT, QRs e Intervalos.

### Alterações
- `index.html`: novo contêiner independente `#modulo-recebimento-xpt` e cartão próprio na tela inicial, posicionado entre QRs e Intervalos.
- `js/shell.js`: inclusão de `recebimento-xpt` na lista de módulos válidos, permitindo navegação direta e hash `#recebimento-xpt`.
- `js/xpt.js`: removida a aba interna de recebimentos; o módulo XPT permanece com Operações e Histórico. A inicialização do componente de recebimento recebe o contêiner independente e continua compartilhando a store e a mutação XPT.
- `js/xpt-recebimento.js`: componente renderizado no novo contêiner; atualização da interface também reage ao evento de alteração remota do módulo XPT.
- `js/telas-iniciais.js`, `js/tradutor.js` e `css/modulos.css`: reconhecimento do módulo, textos em espanhol e estilos agora escopados ao contêiner independente.
- `service-worker.js`: cache atualizado para v59.
- `tests/e2e/xpt-recebimento.test.js`: fluxo ajustado para abrir Recebimento XPT diretamente pela tela geral e validar acesso independente ao XPT.

### Integridade dos dados
- Nenhum dado foi movido, convertido ou apagado. A coleção `recebimentos` continua dentro do snapshot XPT (`melinotepad_xpt_v1`).
- A mutação compartilhada preserva a revisão, o status de salvamento e a sincronização já usados pelo XPT.
- O validador, a compatibilidade com dados XPT antigos e os identificadores existentes não foram alterados nesta reorganização.

### Validação
- `node --check` em `js/shell.js`, `js/xpt.js`, `js/xpt-recebimento.js`, `js/telas-iniciais.js`, `js/tradutor.js` e `tests/e2e/xpt-recebimento.test.js`: aprovado.
- `node --test tests/unit/*.test.js`: 119 aprovados, 0 falhas.
- `node tests/e2e/xpt-recebimento.test.js`: aprovado; cadastro, scanner, duplicidade, contador, finalização, cópia, impressão/PDF, viewport móvel e navegação independente.
- `git diff --check`: aprovado; Git apresentou apenas avisos de conversão LF/CRLF.
- Scanner físico e sincronização remota real entre dispositivos não foram testados nesta tarefa.
- Sem commit, push, deploy ou alteração remota no Supabase.


## Ajustes de interface do Recebimento XPT - 14/11/2026

### Alterações
- `js/xpt-recebimento.js`: abas Operação/Histórico; scanner e digitação manual no mesmo campo, com confirmação manual explícita; lista dinâmica durante a bipagem; cartão de ações por pacote para alterar, excluir ou copiar; remoção da ação de desfazer última leitura.
- `css/modulos.css`: estilos responsivos para abas, lista de códigos e cartão de ações.
- `tests/e2e/xpt-recebimento.test.js`: cobertura de scanner, QR, validação de 11 dígitos, confirmação manual, edição, exclusão, cópia, histórico, finalização, PDF e viewport móvel.
### Regras preservadas
- Scanner continua aceitando código de barras de 11 dígitos e QR JSON `{ "id": "48298572616", "t": "lm" }`.
- Duplicidade continua bloqueada entre os dois formatos.
- Códigos só podem ser alterados ou excluídos antes da finalização.
- A persistência continua compartilhada com XPT; nenhum dado foi migrado ou removido.
### Validação
- `node --check` nos arquivos JavaScript alterados: aprovado.
- `node --test tests/unit/*.test.js`: 119 aprovados, 0 falhas.
- `node tests/e2e/xpt-recebimento.test.js`: aprovado, incluindo abas, confirmação manual, edição, exclusão, cópia, histórico, PDF e responsividade móvel.


## Unificação do campo de leitura e feedback do Recebimento XPT - 14/11/2026

- Scanner e preenchimento manual agora utilizam o mesmo campo `#xrec-scanner`. O scanner confirma automaticamente pelo Enter; a digitação manual utiliza o botão **Confirmar código**.
- O campo compartilhado não recebe `maxlength=11`, pois precisa aceitar o JSON completo do QR Code. A confirmação manual exige 11 dígitos e o parser do scanner/QR valida o identificador canônico com exatamente 11 dígitos.
- A confirmação bem-sucedida mantém indicação visual verde e um bip; código inválido apresenta vermelho e dois bips; duplicidade apresenta vermelho e três bips. O feedback visual permanece por 1 segundo.
- E2E atualizado para validar campo único, cores e contagem dos sons por resultado.
- Validação: `node --check` nos arquivos JavaScript alterados; `node tests/e2e/xpt-recebimento.test.js` aprovado; `node --test tests/unit/*.test.js` com 119 aprovados e 0 falhas; `git diff --check` aprovado.
- Scanner físico e reprodução sonora em aparelho real ainda precisam de validação no dispositivo utilizado na operação.


## Correção de foco e limite de entrada do Recebimento XPT - 14/11/2026

- Removido o foco automático do campo de leitura em cada renderização do detalhe. Selecionar um pacote ou abrir o cartão de ações não deve mais deslocar a página até o campo.
- O campo compartilhado limita entradas numéricas a 11 dígitos durante a digitação/colagem. Quando o conteúdo começa com `{`, mantém o JSON completo para leitura de QR Code.
- A confirmação manual continua validando exatamente 11 dígitos; o scanner continua validando código de barras e o `id` do QR.
- E2E cobre a preservação do JSON, truncamento de entrada numérica acima de 11 dígitos e ausência de foco forçado no scanner após selecionar um pacote.
- Validação: `node --check` dos arquivos JS; E2E Recebimento XPT aprovado; testes unitários 119/119; `git diff --check` aprovado.


## Edição de dados e reabertura de Recebimento XPT — 14/11/2026

### Alterações
- `js/xpt-recebimento.js`: adicionada edição posterior de Empresa, Rota e Colaborador, mantendo Colaborador obrigatório; edição disponível também após finalizar.
- `js/xpt-recebimento.js`: adicionada ação **Reabrir recebimento** para registros finalizados. A reabertura limpa o estado atual de finalização, preserva os códigos existentes e libera novamente leitura, alteração e exclusão. O registro pode ser finalizado novamente.
- `js/xpt-recebimento.js`: cada finalização e reabertura é acrescentada a `historicoStatus` com ação e timestamp. O detalhe exibe a linha do tempo e o histórico geral identifica a situação atual como **Reaberto** quando aplicável.
- `js/xpt-regras.js`: validador aceita registros antigos sem `historicoStatus` e valida a estrutura dos eventos novos.
- `tests/e2e/xpt-recebimento.test.js`: cobre edição dos dados após finalização, reabertura, preservação dos códigos anteriores, nova bipagem, segunda finalização e conteúdo do relatório.
- `tests/unit/xpt-regras.test.js`: cobre a validação do histórico de finalizações/reaberturas e rejeita eventos inválidos.

### Compatibilidade e integridade
- Nenhum recebimento ou código existente é removido ou recriado ao reabrir.
- Para registros antigos finalizados sem linha do tempo, a primeira reabertura registra a finalização existente usando `finalizadoEm` e depois registra a reabertura.
- `finalizadoEm` continua representando a finalização atual; quando reaberto, fica `null`. As datas anteriores permanecem em `historicoStatus`.
- Persistência permanece no estado XPT existente (`melinotepad_xpt_v1`), sem migração, alteração remota ou mudança de arquitetura.

### Validação
- `node --check js/xpt-recebimento.js`, `js/xpt-regras.js` e `tests/e2e/xpt-recebimento.test.js`: aprovado.
- `node --test tests/unit/*.test.js`: 119 aprovados, 0 falhas.
- `BASE_URL=http://127.0.0.1:8743 node tests/e2e/xpt-recebimento.test.js`: aprovado; edição de dados, reabertura, nova leitura, finalização repetida, histórico, PDF e responsividade.
- Scanner físico, sincronização real entre dispositivos e ambiente publicado não foram testados.
- Nenhum commit, push, deploy ou alteração remota no Supabase foi executado.


## Exclusão integral de recebimento XPT — 14/11/2026
- A aba Histórico agora oferece a ação **Excluir** em cada operação, independentemente de estar em andamento, reaberta ou finalizada.
- A exclusão exige confirmação explícita e remove o registro completo de `recebimentos`, incluindo todos os códigos e o histórico de finalizações/reaberturas.
- Se a operação excluída estiver aberta no detalhe, a seleção é limpa e a tela retorna à listagem atualizada.
- A alteração utiliza a mutação existente do módulo XPT, preservando o mecanismo atual de persistência e sincronização.
- O E2E foi ampliado para confirmar a exclusão integral e a lista vazia após a ação.

## Validação prioritária do Recebimento XPT - 14/11/2026

- O E2E agora recarrega a aplicação durante uma operação finalizada e confirma que o registro, os códigos e os dados editados continuam disponíveis no histórico. Isso valida a persistência local no navegador, não a sincronização remota.
- O fluxo de reabertura também verifica alteração e exclusão de códigos que já existiam, antes de registrar novos pacotes e finalizar novamente.
- A cobertura voltou a verificar o limite de 11 dígitos para entrada numérica e, separadamente, a preservação do JSON QR completo no campo compartilhado.
- `tests/unit/supabase-sync.test.js` ganhou cenário de snapshot remoto XPT contendo `recebimentos`, validando gravação no armazenamento local e evento interno de atualização (Supabase simulado).
- Validação executada: `node tests/e2e/xpt-recebimento.test.js` com `BASE_URL=http://127.0.0.1:8743` aprovado; `node --test tests/unit/*.test.js` com 120 aprovados e 0 falhas; `node --check` dos arquivos JS envolvidos e `git diff --check` aprovados.
- A sincronização Supabase real, concorrência entre aparelhos, scanner físico e ambiente publicado continuam pendentes. Os testes de persistência e snapshot usam navegador/RPC simulados; não representam teste de rede Supabase real.
- Nenhum arquivo de interface foi alterado nesta validação; não houve commit, push, deploy ou alteração remota.


## Correções de autenticação e navegação — 14/11/2026

- Causa do painel inacessível: `#auth-sync-toggle` e `#auth-sync-status` estavam ocultos no HTML e não eram exibidos após o login. `js/auth-ui.js` agora controla a visibilidade do rótulo do usuário, do painel e do status conforme o estado de autenticação.
- Causa da navegação local bloqueada: `#nav-voltar-app` estava dentro de `#auth-header`, que permanece oculto quando o Supabase não está configurado. `index.html` moveu o botão para fora desse contêiner; `js/auth-ui.js` o oculta antes do login e após logout e respeita o módulo atual depois da autenticação.
- `tests/e2e/auth-gate.test.js` verifica visibilidade do painel e do botão Voltar antes/depois do login, durante navegação autenticada e após logout. As verificações de ativação usam os flags de `localStorage`, não texto de status que não faz parte do contrato.
- `tests/e2e/nex-regressao.test.js` foi alinhado aos rótulos aprovados atuais: `Pacotes Avariados` e `Pacote sem Produto`. A lógica de `js/report.js` não precisou ser alterada.
- Revisão complementar de QR Sacas: o módulo consta no contrato das RPCs e no painel de análise, e o E2E valida envio local explícito. O bootstrap automático e a assinatura Realtime continuam excluindo `qr-sacas`, conforme decisão histórica registrada neste documento. A ausência de snapshot remoto não indica, isoladamente, falha; a sincronização continua dependendo de ativação/ação manual e não recebe eventos Realtime nesta etapa.

## Auditoria de integridade local e Supabase — 14/11/2026

### Inspeção local (somente leitura)

- Foi analisada uma cópia isolada do banco Local Storage LevelDB do perfil Chrome `Default`, na origem de produção `https://melinotepad-melinotepad.vercel.app`. A cópia foi removida após a leitura; o perfil original não foi alterado.
- NEX: a chave local `melinotepad_data_v1` não existe nesse perfil.
- XPT: a chave local `melinotepad_xpt_v1` não existe nesse perfil.
- Intervalos: JSON e esquema válidos; 3 funcionários e 6 intervalos (1 ativo e 5 encerrados).
- QR Sacas: a chave local `melinotepad_qr_sacas_v1` não existe nesse perfil.
- Flags locais de sincronização estão ativos para NEX, XPT e Intervalos. Não existe chave de sessão Supabase persistida nesse perfil. Antes da ação preventiva abaixo, não havia backup local de sincronização nem arquivo JSON de backup encontrado em Downloads ou na pasta do projeto.
- Metadados de Intervalos: última versão sincronizada local `13`; o hash atual dos dados locais é idêntico ao hash salvo na metadata (`f0411bce`).

### Snapshots remotos (consulta read-only confirmada)

| Módulo | Versão remota | Conteúdo |
|---|---:|---|
| NEX | 28 | 2 registros em `history` |
| XPT | 14 | 0 operações e 0 recebimentos |
| Intervalos | 44 | 0 funcionários e 0 intervalos |
| QR Sacas | — | Sem snapshot remoto; bootstrap e Realtime continuam excluídos por decisão registrada |

### Risco identificado — Intervalos

- Backup preventivo criado antes de qualquer login: `Downloads/MeliNotepad_Backup_Intervalos_2026-11-14.json`, no formato nativo `ModStore` (`modulo=intervalos`, `formato=1`). O arquivo foi relido e aceito por `ModStore.lerBackup`; o hash confere com os dados locais. Contém 3 funcionários e 6 intervalos.
- A versão remota de Intervalos (`44`) é maior que a versão registrada localmente (`13`), e o hash local ainda corresponde à última versão sincronizada.
- Pela regra atual de `reconciliarAtivos()` em `js/supabase-sync.js`, no próximo login autorizado a sincronização considera a nuvem mais recente e aplica o snapshot remoto vazio. Antes de substituir, cria uma cópia em `localStorage` com chave `melinotepad_sync_backup_intervalos_<timestamp>`, mas não dispara download de arquivo.
- Portanto, os 3 funcionários e 6 intervalos deste perfil podem desaparecer da tela após a próxima sincronização. O backup JSON já foi criado e validado. Ainda assim, não iniciar a sincronização até decidir se a nuvem vazia deve prevalecer ou se os dados locais devem ser preservados e enviados; não sobrescrever o snapshot remoto sem autorização.
- NEX e XPT não possuem dados locais neste perfil; os snapshots remotos serão comparados/baixados conforme as regras atuais. Isso não comprova ausência de dados em outro navegador ou no celular.
- Nenhum dado operacional local ou remoto foi alterado. Foi criado apenas o arquivo de backup preventivo acima; nenhum snapshot foi enviado/baixado e nenhuma configuração de sincronização foi modificada.

### Validação automatizada

- `npm run unit`: 120 testes aprovados, 0 falhas.
- Suíte E2E completa: 23 arquivos de teste aprovados, 0 falhas. Inclui autenticação, navegação, Intervalos (20 passos), NEX (incluindo regressão, 31 passos), QR Sacas, scanner, XPT e Recebimento XPT.
- Os E2E foram executados em servidor local isolado (porta 8744) que fornece configuração Supabase inválida por padrão; os testes de autenticação injetam configurações fictícias e mocks. Nenhuma escrita foi feita no Supabase de produção.
- `node --check` em todos os JavaScript de `js/`, `service-worker.js` e nos testes E2E alterados: aprovado.
- `git diff --check`: aprovado. O Service Worker já estava na versão de cache `v60`, que inclui `index.html` e `js/auth-ui.js`; não foi necessário novo bump.

### Limites desta auditoria

- A inspeção local cobre somente o perfil Chrome `Default` deste computador. Não acessa o armazenamento local do celular nem de outros navegadores/aparelhos.
- Sincronização real entre dispositivos, recuperação de conexão, concorrência, scanner físico e impressão física continuam pendentes.
- Nenhum commit, push, deploy ou migration foi executado.


## Autenticação offline — 17/11/2026

### Diagnóstico
- A autenticação anterior exigia consulta ao Supabase para validar o contexto do funcionário a cada abertura.
- A renovação de sessão removia os tokens locais em qualquer falha, inclusive erro de rede. Isso impedia reutilizar uma autorização previamente validada quando o dispositivo ficava sem internet.
- A sessão Supabase persistida, isoladamente, não comprova que o usuário possui autorização operacional; por isso o cache offline só é criado após resposta online com `authorized: true`, código e nome do funcionário.

### Implementação
- `js/supabase-auth.js): guarda em `localStorage` o contexto operacional mínimo já validado, a identidade do usuário e a data da última validação. Não armazena senha nem duplica access/refresh tokens nesse registro.
- `js/supabase-auth.js`: falha de rede durante a renovação preserva a sessão para tentativa posterior. Respostas HTTP 400/401/403 continuam limpando a sessão inválida.
- `js/auth-ui.js`: se a validação falhar por indisponibilidade de rede, abre o sistema com a última autorização local; também alterna para modo offline quando a conexão cai durante o uso.
- Em modo offline, o usuário é identificado com indicador OFFLINE, o painel administrativo e os controles de sincronização ficam ocultos e o Supabase Sync não é iniciado. Os módulos operam apenas com os dados locais já disponíveis.
- Ao voltar a conexão, o sistema consulta novamente o contexto no Supabase. Se autorizado, atualiza o cache e reativa a sincronização; se o acesso estiver negado ou a sessão não puder mais ser renovada, bloqueia o acesso autenticado.
- Logout explícito remove tanto a sessão quanto o cache de autorização offline.
- `service-worker.js`: cache atualizado para `v62`, incluindo a distribuição das alterações de autenticação.

### Limites e segurança
- A autorização offline permanece válida localmente até que seja possível consultar novamente o servidor. Uma revogação ocorrida durante o período sem conexão só será conhecida na próxima validação online.
- O cache está no armazenamento local do navegador; não é uma credencial criptograficamente protegida contra alguém com controle do dispositivo/perfil. O modo offline não deve ser tratado como proteção contra adulteração local.
- Dados ainda não sincronizados permanecem somente no dispositivo. Nenhum envio ou reconciliação acontece offline.
- O recurso depende de o aplicativo e seus arquivos estáticos já estarem disponíveis no dispositivo (cache do navegador/PWA). Primeiro acesso sem internet continua indisponível.
- A mudança é local nesta etapa: não houve alteração de schema, RPC, Edge Function, secrets ou dados no Supabase.

### Validação
- Testes unitários: 124 aprovados, 0 falhas, incluindo persistência/recuperação do cache offline, rejeição de contexto não autorizado, preservação da sessão em falha de rede e limpeza no logout.
- E2E `tests/e2e/auth-gate.test.js`: aprovado com cenário de login online, recarga simulando indisponibilidade do Supabase, abertura em modo offline, sincronização oculta e revalidação após retorno da conexão.
- `node --check` em `js/supabase-auth.js`, `js/auth-ui.js`, `tests/unit/supabase-auth.test.js` e `tests/e2e/auth-gate.test.js`: aprovado.
- `git diff --check`: aprovado.
- Não foi feito commit, push, deploy ou alteração remota. O comportamento no endereço publicado só estará disponível após publicação da versão atualizada.


## Abertura com autorização local sem consulta inicial (histórico supersedido em 19/11/2026) — 17/11/2026

### Decisão
- Quando já existe uma autorização operacional previamente validada e salva neste navegador, a abertura do MeliNotepad deve reutilizar esse contexto sem chamar get_my_employee_context no Supabase.
- O login de uma conta sem autorização local continua consultando o Supabase normalmente. A validação inicial após login permanece necessária para criar o primeiro cache.
- Logout explícito continua removendo a sessão e a autorização local.
- Com sessão local presente e navegador online, os módulos e a sincronização continuam disponíveis. Sem sessão ou sem conexão, a abertura usa o modo local e mantém a sincronização pausada.
- A revalidação prevista para quando uma sessão que entrou em modo offline recebe o evento de reconexão permanece ativa.

### Implementação
- js/auth-ui.js: recuperarSessao() prioriza a autorização operacional já salva. Se o registro for válido para a identidade da sessão, abre a aplicação diretamente e não consulta o contexto do funcionário durante a inicialização.
- tests/e2e/auth-gate.test.js: novo cenário garante que a autorização salva abre a aplicação sem RPC de contexto e que a sincronização continua visível quando existe sessão e conexão.
- service-worker.js: cache estático atualizado para v64.

### Risco e limite
- A interface passa a confiar na última autorização salva no dispositivo durante a abertura. Uma revogação feita no servidor depois dessa validação não será percebida nessa etapa inicial. Operações remotas ainda dependem dos tokens e das políticas/RPCs do Supabase; isso não transforma a autorização local em uma permissão remota nem garante sincronização.
- A primeira autorização ainda exige login e validação online. O cache local pode ser removido pelo logout ou por respostas de renovação de sessão que indiquem credenciais inválidas.

### Validação
- `node --test tests/unit/*.test.js`: 124/124 aprovados.
- `node tests/e2e/auth-gate.test.js`: aprovado, incluindo abertura com autorização local sem consulta inicial ao contexto Supabase e manutenção da sincronização quando há sessão/conexão.
- `node tests/e2e/auth-layout.test.js`: aprovado em 7 larguras (320–1280 px), sem overflow horizontal.
- `node --check` em `js/auth-ui.js`, `tests/e2e/auth-gate.test.js` e `service-worker.js`: aprovado.
- `git diff --check`: aprovado.


## Reconstrução Supabase em projeto novo e restauração do gate de autenticação — 17/11/2026

### Projeto remoto
- Projeto oficial identificado: `jmixmyivxnwkwrszptoa`, região `us-west-2`, status `ACTIVE_HEALTHY`, PostgreSQL 17.12. O usuário informou em seguida que o projeto anterior `tllmihednkqlbtfhabwu` foi excluído; não há origem remota disponível para recuperação ou migração.
- Auth Health e Auth Settings responderam HTTP 200. Email/password está habilitado; GitHub Provider está desabilitado; signup está habilitado no serviço.
- Aplicadas com sucesso as 14 migrations do repositório, em ordem, e uma migration corretiva adicional. A listagem remota confirma 15 migrations.
- Tabelas de negócio foram criadas com RLS habilitada. Não há usuários Auth, funcionários, employee_accounts ou snapshots no novo projeto; contagens verificadas em zero. Nenhum dado antigo foi copiado.
- Edge Function `shared-login` publicada e ativa, versão 1, `verify_jwt=false`. A função mantém validação explícita da chave pública, comparação de senha no servidor e rate limit via RPC; sem secrets específicos e identidade técnica, o fluxo falha fechado e ainda não autentica.

### Segurança
- O Security Advisor identificou `public.rls_auto_enable()` como SECURITY DEFINER executável anonimamente. Foi criada e aplicada `20261117170000_restrict_rls_auto_enable_function.sql`, que revoga EXECUTE de public/anon/authenticated/service_role. Consulta posterior confirmou que anon e authenticated não podem executá-la.
- Permanecem 17 avisos INFO de RLS habilitada sem policy: as tabelas de negócio foram projetadas sem acesso direto por roles da aplicação, com acesso por RPCs controladas. Permanecem 7 avisos WARN de funções SECURITY DEFINER acessíveis a authenticated; revisar individualmente as validações internas e grants antes da abertura de produção.
- Advisor de health sem alertas. Advisor de performance aponta 34 FKs sem índice e 22 índices ainda não usados, em banco recém-criado; nenhuma otimização foi aplicada sem carga real.

### Frontend e proteção
- `js/supabase-config.js`: URL e chave publishable locais alteradas para o projeto novo; nenhum segredo privilegiado foi inserido.
- `js/auth-ui.js`: removido o bypass por query `modo-local-temporario=1`. O parâmetro antigo agora não abre os módulos sem autenticação. O acesso por autorização offline previamente validada permanece, conforme decisão explícita anterior.
- `service-worker.js`: cache atualizado de v64 para v65.
- `tests/e2e/auth-gate.test.js`: cenário atualizado para garantir que o parâmetro antigo não contorna o gate.

### Validação executada
- Suíte unitária repetida após a remoção do bypass: 124/124 aprovados.
- E2E de autenticação aprovado após remoção do bypass, cobrindo login individual/compartilhado simulado, gate, sync, logout e revisão administrativa.
- E2E responsivo aprovado em 7 larguras (320–1280 px), sem overflow horizontal.
- E2E de persistência de sessão aprovado.
- `node --check` nos arquivos JS alterados e `git diff --check` aprovados.
- Auth Health/Settings HTTP 200; isso confirma disponibilidade do serviço, não autenticação de usuário real.

### Pendências e limites
- Criar usuário Auth inicial, inserir o cadastro real do funcionário e executar `app_private.bootstrap_first_administrator(text, uuid)` via procedimento SQL controlado. A função exige funcionário ativo existente e usuário Auth já criado.
- Configurar Authentication > URL Configuration: Site URL de produção e redirect URLs do domínio Vercel/local. Habilitar GitHub Provider e cadastrar OAuth Client ID/Secret apenas se o login GitHub for desejado.
- Provisionar secrets `SHARED_ACCESS_PASSWORD`, `SHARED_AUTH_EMAIL`, `SHARED_AUTH_PASSWORD`, `SHARED_ACCESS_RATE_LIMIT_PEPPER` e `SHARED_LOGIN_PUBLIC_API_KEY`; criar usuário Auth técnico dedicado e registrá-lo em `app_private.shared_access_identities`.
- A CLI local continua vinculada ao ref antigo em `supabase/.temp/project-ref`; não usar `supabase db push` até relink explícito. A conexão GitHub/Supabase não foi validada.
- Nenhum commit, push ou deploy Vercel foi executado. A produção ainda não recebeu a nova configuração do frontend.

### Auditoria complementar — 18/11/2026
- Reconsultado o Security Advisor: permanecem 17 avisos INFO de RLS habilitada sem policy e 7 avisos WARN de RPCs SECURITY DEFINER executáveis por authenticated. As tabelas sem policy não concedem acesso direto às roles da aplicação; o desenho usa RPCs controladas.
- Inspecionadas as definições completas das sete RPCs sinalizadas: `approve_employee_access` e `deny_employee_access` exigem administrador ativo; `list_pending_access_requests` também; `get_module_snapshot` e `save_module_snapshot` exigem funcionário ou identidade compartilhada ativa; `get_my_employee_context` exige sessão e só retorna contexto vinculado/compartilhado; `request_employee_access` exige sessão e aplica limite de solicitações. As funções internas `assert_active_administrator`, `bootstrap_first_administrator` e `register_shared_login_attempt` não são executáveis por anon/authenticated.
- `register_shared_login_attempt` valida `auth.role() = service_role`, hash IP SHA-256 e registra bloqueio após 10 falhas por janela, com bloqueio de 15 minutos.
- Teste HTTP real da Edge Function `shared-login` retornou 503 com a mensagem de configuração pendente. Resultado esperado: sem secrets e identidade técnica, não emite tokens (falha fechada).
- Testes locais repetidos: `node --test tests/unit/*.test.js` — 124/124 aprovados; `node tests/e2e/auth-gate.test.js` — aprovado; `node tests/e2e/auth-session-reload.test.js` — aprovado; `git diff --check` — aprovado. O primeiro E2E inicialmente falhou porque o teste assume porta 8000 e o servidor do projeto escuta em 4173; repetição com `BASE_URL=http://127.0.0.1:4173` passou sem alterar os testes.
- O MCP Supabase disponível não oferece operação para gravar Edge Function secrets nem alterar Auth Site URL/Redirect URLs. Esses passos permanecem no Dashboard/CLI autenticado. O primeiro administrador também depende dos dados reais do funcionário e da criação prévia do usuário Auth; nenhum dado foi inventado ou cadastrado.


## Continuidade operacional durante indisponibilidade do Supabase — 19/11/2026

### Causa e ajuste
- A abertura com autorização local anteriormente liberava a sincronização apenas com base em `navigator.onLine`. Esse indicador informa conectividade do navegador, não disponibilidade do Supabase; uma falha HTTP 503 podia deixar a interface em estado online e iniciar tentativas de sincronização antes da revalidação do vínculo.
- `js/auth-ui.js`: ao encontrar autorização local, abre imediatamente em modo offline. Se houver sessão armazenada e o navegador indicar conexão, executa `get_my_employee_context` em segundo plano. Somente uma resposta autorizada libera a sincronização; HTTP 5xx/falha de rede mantém a operação local, enquanto negativa explícita ou sessão inválida bloqueia o acesso.
- `tests/e2e/auth-gate.test.js`: cobre revalidação bem-sucedida e indisponibilidade HTTP 503 com `navigator.onLine` verdadeiro.
- `tests/e2e/offline-contingency.test.js`: novo teste verifica instalação/cache do Service Worker, abertura do aplicativo sem internet com autorização previamente validada e acesso à tela inicial NEX usando os arquivos em cache.

### Validação executada
- `node --test tests/unit/*.test.js`: 124/124 aprovados.
- `node tests/e2e/auth-gate.test.js`: aprovado, incluindo o cenário de HTTP 503 e sincronização bloqueada.
- `node tests/e2e/offline-contingency.test.js`: aprovado — cache dos arquivos essenciais, abertura sem internet, autorização offline e acesso ao NEX.
- `node --check` nos arquivos de teste e `git diff --check`: aprovados.

### Limites
- O primeiro acesso ao aplicativo ainda exige internet e uma autorização online prévia; a contingência só funciona em navegador/dispositivo que já tenha recebido e mantido os arquivos PWA e a autorização local.
- Durante indisponibilidade não há sincronização entre dispositivos. Os dados novos permanecem no dispositivo até a revalidação e sincronização posteriores.
- Revogação de acesso durante a indisponibilidade não pode ser detectada até o serviço responder novamente.
- Alterações locais ainda não foram enviadas ao GitHub nem publicadas no Vercel.


## Identificador interno sequencial de pessoas — 19/11/2026

### Decisão e implementação
- Aprovado pelo usuário: identificadores internos compostos somente por números, gerados em sequência para facilitar a identificação dos cadastros.
- Mantidos sem alteração os campos existentes: `employees.id` (UUID técnico), `employees.employee_code` (código operacional de sete dígitos) e todos os relacionamentos que usam UUID.
- Criada a coluna `public.employees.internal_number` como `integer GENERATED ALWAYS AS IDENTITY`, com restrição de valor positivo e unicidade. A exibição deve completar com zeros à esquerda para quatro posições (ex.: 0001).
- A sequência é gerenciada pelo PostgreSQL e não deve ser reiniciada ou reutilizada em exclusões.
- Migration local `supabase/migrations/20261119190000_add_employee_internal_number.sql` criada e aplicada ao projeto Supabase `jmixmyivxnwkwrszptoa`. A consulta de schema confirmou tipo integer, geração IDENTITY ALWAYS, check positivo, unicidade e RLS ainda habilitada.
- Não foram inseridos cadastros de pessoas nem alterados dados existentes. A interface ainda precisa apresentar o novo número no fluxo de cadastro/gestão de pessoas.


## Identificador interno de funcionários e primeiro administrador — 19/11/2026

- A coluna `employees.internal_number` é gerada automaticamente pelo PostgreSQL, sequencial, positiva e única. A interface apresenta quatro dígitos (ex.: 0001), sem substituir o UUID técnico nem o código operacional de sete dígitos.
- A RPC `get_my_employee_context` retorna o identificador interno somente no contexto do próprio funcionário autenticado. O acesso compartilhado recebe `internalNumber: null`.
- A lista administrativa de solicitações inclui identificador interno e nome quando o código solicitado corresponde a um cadastro existente; a aprovação continua exigindo validação externa da identidade.
- Primeiro administrador provisionado após confirmação de usuário Auth com e-mail confirmado: cadastro ativo, ID interno 0001, código operacional preservado e vínculo `administrator / is_primary_admin` ativo.
- Validações: 124 testes unitários aprovados; E2E auth-gate, recarga de sessão e layout responsivo aprovados. Nenhum commit, push ou deploy realizado.

- Configuração Supabase injetada: propriedade explicitamente vazia (`supabaseUrl`/`supabaseAnonKey`) é respeitada para desativar a integração em testes ou ambientes isolados; propriedades omitidas continuam usando os padrões do projeto.


## Retomada da operação local sem Supabase — 04/12/2026

### Decisão vigente
- O usuário definiu que o MeliNotepad deve funcionar diretamente em localhost, sem login, autenticação, Supabase ou dependência de internet para as funções operacionais.
- Os dados permanecem no armazenamento local do navegador. Não foi solicitada implementação de backup/recuperação; recursos de exportação já existentes devem ser preservados.
- Os arquivos antigos de Auth/Supabase e as migrations foram preservados como histórico/rollback. Não são carregados pelo ponto de entrada atual.

### Alterações desta etapa
- service-worker.js: cache atualizado de v67 para v68 e incluído js/pwa-install.js no precache, pois o script é carregado pelo index.html e precisa estar disponível no uso offline.
- tests/e2e/offline-contingency.test.js: substituída a validação antiga, que exigia sessão e arquivos de autenticação, por uma validação de funcionamento local sem autenticação. O teste verifica cache dos recursos essenciais, abertura offline, persistência local do NEX e leitura dos 884 QR Codes distribuídos nos seis arquivos locais de QR Rotas.
- js/intervalos.js, js/modulo-store.js e js/xpt.js: comentários técnicos atualizados para refletir a persistência local e a ausência de sincronização remota. Nenhuma regra operacional foi alterada nesses arquivos.
- O commit a736220 já havia removido do carregamento do index.html os scripts e estilos de autenticação/Supabase e retirado esses arquivos do precache. Esse commit está na branch main; as alterações desta etapa ainda não foram commitadas nem enviadas.

### Validação executada
- node --check service-worker.js: aprovado.
- node --check tests/e2e/offline-contingency.test.js: aprovado.
- node tests/e2e/offline-contingency.test.js em http://127.0.0.1:8743: aprovado; abertura offline, persistência NEX e 884 QR Codes locais.
- node --test tests/unit/*.test.js: 127/127 aprovados. A suíte ainda contém testes legados de Auth/Supabase; esses testes validam código histórico isoladamente e não significam que a integração esteja ativa no aplicativo.
- 21 E2E operacionais aprovados: Intervalos, NEX abas/auditoria/cancelamento/distribuição/edição/fotos/melhorias/regressão, PWA, QR Rotas, QR Sacas/importação/PDF/scanner, responsividade, tela inicial, XPT auditoria/câmera/importação e Recebimento XPT.
- git diff --check: aprovado; Git emitiu apenas avisos de conversão LF/CRLF em arquivos já modificados.

### Estado e pendências
- O index.html ainda contém marcação HTML antiga de autenticação, mas todos esses blocos estão ocultos e nenhum script de Auth/Supabase é carregado. A marcação foi preservada nesta etapa para evitar alteração de seletores usados por testes existentes.
- Os comentários de módulos ativos que mencionavam sincronização Supabase foram corrigidos. Não foram encontrados imports de Auth/Supabase nos scripts operacionais verificados; permanecem apenas textos/IDs antigos na marcação HTML e os arquivos históricos não carregados.
- Os testes E2E legados auth-gate.test.js, auth-layout.test.js e auth-session-reload.test.js não foram executados nesta rodada porque testam o fluxo de autenticação que deixou de fazer parte do escopo.
- Nenhum dado operacional do navegador foi apagado ou migrado. Nenhum commit, push, deploy ou alteração remota foi realizado nesta etapa.
- A auditoria de funcionamento offline foi validada no Chromium/localhost; câmera física e comportamento em aparelhos móveis reais não foram testados nesta rodada.

### Próximo passo
- Revisar e, se autorizado pelo escopo vigente, retirar a marcação HTML residual de autenticação e atualizar os testes/documentação legados; depois concluir a auditoria dos módulos em uso local, sem iniciar backup/recuperação.


## Persistência local validada — Bloco 4 concluído — 04/12/2026

- NEX: `melinotepad_data_v1` no LocalStorage, via `storage.js`.
- XPT e Recebimento XPT: compartilham intencionalmente a chave `melinotepad_xpt_v1` e a validação de `XptRegras`; o recebimento não possui uma base separada.
- Intervalos: `melinotepad_intervalos_v1` no LocalStorage, via `ModStore`.
- QR Sacas: `melinotepad_qr_sacas_v1` no LocalStorage, via `ModStore`.
- Fotos de veículos XPT e fotos de ocorrências NEX: banco `melinotepad_fotos_v1`, object store `fotos`, no IndexedDB. O XPT guarda o ID da imagem no registro do veículo e o blob no IndexedDB.
- QR Rotas: catálogo de leitura fornecido pelos seis arquivos de texto locais em `dados/qr-rotas`; não é uma coleção operacional gravável no LocalStorage.
- Preferências auxiliares (módulo inicial, idioma e dispensa do aviso PWA) também usam chaves locais separadas.
- Não foi identificada necessidade de migrar os dados nem de alterar o formato de persistência. Nenhum dado do navegador foi apagado ou transformado.
- Foi criado `tests/e2e/xpt-fotos-persistencia.test.js`, que comprova a gravação do vínculo do veículo no LocalStorage e da imagem no IndexedDB, seguida de recarga e leitura do mesmo blob.
- E2E executados nesta rodada: Intervalos (20 etapas), XPT auditoria (persistência após reload), XPT Recebimento (persistência após reload), QR Sacas e NEX fotos/relatório. Todos aprovados. Novo E2E de fotos XPT aprovado.
- Testes unitários: 127 aprovados, 0 falhas.
- Comentários de `storage.js`, `modulo-store.js` e `fotos.js` foram ajustados para descrever a arquitetura local real. Nenhuma lógica de negócio ou esquema de dados foi alterado.
- Resultado: Bloco 4 concluído. A persistência local dos módulos está coberta por testes de recarga; a validação integrada de todos os módulos sem internet permanece para o bloco seguinte.


## Correção de dependência offline — Bloco 5 — 04/12/2026

- Na revisão das chamadas de rede dos scripts carregados pelo `index.html`, foram encontradas somente duas leituras `fetch`, ambas para arquivos estáticos locais: os seis arquivos de QR Rotas e `dados/qr-sacas/Sacas-1-200.txt`.
- Os arquivos de QR Rotas já estavam no precache do Service Worker. O catálogo `dados/qr-sacas/Sacas-1-200.txt`, usado para associar os payloads completos aos registros de QR Sacas, não estava no precache. Isso poderia deixar a associação de payloads indisponível quando o app fosse aberto sem internet.
- Correção: incluído `./dados/qr-sacas/Sacas-1-200.txt` em `ARQUIVOS_ESSENCIAIS` e atualizado o cache para `v69`. Nenhuma URL externa foi introduzida.
- O E2E offline foi ampliado para conferir os scripts e arquivos essenciais, baixar os 200 registros do catálogo QR Sacas pelo cache, associar o payload da saca 1 sem internet, abrir NEX, XPT, Recebimento XPT, Intervalos e QR Sacas, e carregar os 884 registros de QR Rotas.
- Resultado do E2E offline ampliado: aprovado, sem erros JavaScript.
- Bloco 5 continua em andamento: o teste confirma abertura dos módulos e disponibilidade dos catálogos sem internet; ainda falta validar fluxos operacionais completos em modo offline e realizar validação de câmera em aparelho físico.


## QR Sacas - cadastro em lote por rota - 12/12/2026

- Foi adicionada a a??o "Adicionar sacas em lote". A funcion?ria pode informar uma rota por linha, com intervalos e n?meros individuais, por exemplo: `K1 10-15` e `K2 16-19,20,25-30`.
- O parser valida formato, intervalos, limite de 5.000 sacas e repeti??es dentro da entrada, inclusive entre rotas. A interface confere se as rotas j? existem e bloqueia numera??es j? cadastradas, preservando a regra atual de unicidade global das sacas.
- A pr?via mostra a quantidade de rotas e sacas por rota. O cadastro s? ? gravado ap?s confirma??o e usa uma ?nica muta??o do ModStore; n?o altera o formato de persist?ncia nem os IDs das rotas existentes.
- Quando o cat?logo local de QR j? est? carregado, os payloads originais correspondentes s?o associados ?s novas sacas. N?meros fora do cat?logo permanecem sem payload, conforme o comportamento atual.
- A a??o global antiga "+ Sacas", que solicitava rota e numera??o por prompts, foi substitu?da pelo cadastro em lote. O bot?o individual dentro de cada rota foi preservado.
- Arquivos: `js/qr-sacas-regras.js`, `js/qr-sacas.js`, `css/qr-sacas.css`, `tests/unit/qr-sacas-regras.test.js`, `tests/e2e/qr-sacas.test.js`, `tests/e2e/qr-sacas-cadastro-lote.test.js` e `service-worker.js` (cache v70 para v71).
- Valida??o: 129 testes unit?rios aprovados; `node --check` nos scripts e testes E2E alterados; `git diff --check` sem erros. O E2E de navegador n?o foi executado neste ambiente porque Playwright n?o est? instalado e o servidor local de teste n?o est? ativo.
- Nenhum cadastro local foi migrado ou apagado. Nenhum commit, push ou deploy foi realizado.


## QR Sacas - gerenciamento e organizacao - 12/12/2026

- O painel passou a exibir indicadores dinamicos de rotas cadastradas, total de sacas e sacas selecionadas. O contador de selecao acompanha a marcacao individual e por rota.
- As rotas continuam recolhidas inicialmente; a pesquisa existente foi preservada e agora informa explicitamente quando nao ha correspondencias. A pesquisa continua localizando tanto nomes de rotas quanto numeros de sacas.
- Cada saca passou a ter uma acao de remocao individual com confirmacao. A remocao atualiza a persistencia local, remove eventual selecao daquela saca e atualiza os indicadores. A remocao de rota existente permanece inalterada.
- Arquivos desta etapa: `js/qr-sacas.js`, `css/qr-sacas.css`, `tests/e2e/qr-sacas-gerenciamento.test.js` e `service-worker.js` (cache v71 para v72).
- E2E de cadastro em lote, gerenciamento e fluxo principal QR Sacas aprovados no navegador. Testes unitarios: 129/129 aprovados. Sintaxe JavaScript e git diff --check aprovados.
- Nenhuma estrutura de dados foi alterada; nenhum commit, push ou deploy foi realizado.



## QR Sacas - Bloco 3: central de impressão (12/12/2026)

- Reunidas as ações de impressão em uma central própria no painel QR Sacas.
- Mantidos os três formatos existentes: A4 tradicional, A4 adesiva e Zebra.
- Mantida a configuração de cópias global e por rota; o controle global foi reposicionado para a central.
- Adicionada pré-visualização textual da seleção, agrupada por rota, com total de sacas e etiquetas conforme as cópias configuradas.
- Adicionada impressão de teste de uma etiqueta, usando a primeira saca selecionada, uma cópia e o formato escolhido no controle de teste. O teste não altera as cópias configuradas nem a seleção.
- Mantidos os identificadores dos botões de impressão para compatibilidade com os testes e integrações existentes.
- Cache estático atualizado de v72 para v73.
- Validação: 129 testes unitários aprovados; E2E QR Sacas principal, importação, impressão PDF, cadastro em lote, gerenciamento e central aprovados; git diff --check aprovado.
- Não foi feita validação física em impressora. O teste de impressão atual gera uma etiqueta real; a folha de alinhamento A4 adesiva com 10 posições deve ser validada separadamente caso continue sendo necessária.
