# Fluxo local e implantação remota de acesso

## Estado remoto — 08/11/2026

O projeto remoto `tllmihednkqlbtfhabwu` já recebeu as nove migrations pendentes e a Edge Function `shared-login` foi publicada. A secret `SHARED_LOGIN_PUBLIC_API_KEY` foi configurada com a Publishable Key usada pelo frontend. A função foi testada e respondeu HTTP 503 por ausência dos dados de provisionamento da identidade técnica e da senha compartilhada; portanto, a autenticação compartilhada ainda não está pronta para uso.

Ainda é necessário criar um usuário Auth técnico dedicado, inserir seu UUID em `app_private.shared_access_identities` e configurar `SHARED_ACCESS_PASSWORD`, `SHARED_AUTH_EMAIL`, `SHARED_AUTH_PASSWORD` e `SHARED_ACCESS_RATE_LIMIT_PEPPER`. A URL/chave do cliente estão configuradas em `js/supabase-config.js` localmente, mas o frontend ainda não foi publicado no Vercel. Nenhum dado local foi migrado para a nuvem.


## Decisão de arquitetura

Solicitar, listar e aprovar acesso usa RPCs PostgreSQL `SECURITY DEFINER`. O banco recebe a identidade pelo contexto JWT (`auth.uid()`), verifica no servidor se o aprovador continua sendo administrador ativo e grava associação e aprovação na mesma transação. Os clientes não recebem grants diretos nas tabelas. A conta Auth e sua senha são criadas pelo próprio funcionário pelo Supabase Auth; o banco operacional guarda apenas o UUID da identidade.

Uma Edge Function pode ser acrescentada para CAPTCHA, limitação por IP e entrega de notificações. Não é necessária para a atomicidade do vínculo e não foi criada nesta etapa. O limite SQL atual é cinco solicitações por identidade autenticada por hora, com resposta genérica para não confirmar códigos. Configure também confirmação de e-mail, CAPTCHA e limites do Supabase Auth antes de disponibilizar o cadastro publicamente; contas Auth descartáveis podem contornar limites por identidade.

## Primeiro administrador

1. Cadastre o funcionário autorizado em `public.employees` por um canal administrativo controlado.
2. O próprio administrador cria sua conta no Supabase Auth e define a senha. Não existe senha padrão.
3. Em ambiente local ou no SQL Editor autenticado como proprietário `postgres`, execute uma única vez, substituindo o código e o UUID reais:

```sql
select app_private.bootstrap_first_administrator('0000123', 'UUID-DO-AUTH-USER');
```

A migração transfere explicitamente a propriedade da função para `postgres` e revoga execução de `PUBLIC`, `anon`, `authenticated` e `service_role`. O proprietário conserva execução por regra do PostgreSQL; portanto, a segurança depende de `postgres` ser um papel administrativo confiável, acessível somente por operadores autorizados. Se o papel que executa a migração não puder transferir a propriedade para `postgres`, a migração falha e não deve ser contornada removendo essa transferência.

Depois de aplicar em Supabase local, confirme proprietário e modo `SECURITY DEFINER`:

```sql
select n.nspname,
       p.proname,
       pg_get_userbyid(p.proowner) as owner,
       p.prosecdef as security_definer,
       p.proconfig
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where p.oid = 'app_private.bootstrap_first_administrator(text,uuid)'::regprocedure;
```

O resultado esperado é `owner = postgres`, `security_definer = true` e `search_path` fixo. Confirme também que os papéis da aplicação não têm execução:

```sql
select has_function_privilege('anon', 'app_private.bootstrap_first_administrator(text,uuid)', 'EXECUTE') as anon_can_execute,
       has_function_privilege('authenticated', 'app_private.bootstrap_first_administrator(text,uuid)', 'EXECUTE') as authenticated_can_execute,
       has_function_privilege('service_role', 'app_private.bootstrap_first_administrator(text,uuid)', 'EXECUTE') as service_role_can_execute;
```

Todos os três resultados devem ser `false`. Não conceda `EXECUTE` a papéis da aplicação; não use credenciais de `postgres` no navegador. O bootstrap não cria usuário Auth ou senha, e não deve ser chamado por uma rota da aplicação.

### Pedidos legados

Ao aplicar esta migração, pedidos que ainda estejam `pending` e não tenham `requested_by` são atualizados para `cancelled`. A linha e seus demais dados são preservados, e `review_note` recebe a razão da transição sem apagar uma nota anterior. Nenhum usuário é atribuído por inferência. O novo `CHECK` impede que pedidos futuros permaneçam pendentes sem identidade registrada. Se for necessária revisão humana dos pedidos antigos, faça isso antes de aplicar a migração e por canal administrativo controlado; depois da transição eles não aparecem como pendentes nas RPCs.

## Fluxo

1. O funcionário cria sua própria credencial pelo Supabase Auth e, já autenticado, chama `request_employee_access(codigo_texto)`. O código deve ser texto para preservar zeros à esquerda.
2. A resposta não confirma se o código existe ou se outra solicitação já o utiliza. No máximo uma solicitação pendente por identidade e por código é armazenada.
3. Um administrador ativo lista pendências com `list_pending_access_requests()`, que mostra código, horário e identidade Auth (UUID/e-mail) do solicitante. O administrador confirma a identidade do funcionário por um canal organizacional confiável e então aprova por `approve_employee_access(request_id)` ou recusa por `deny_employee_access(request_id)`.
4. A função verifica novamente autorização, estado do funcionário e pedido pendente; cria a associação como `operator` ativo e marca a solicitação aprovada numa única transação. Unicidades existentes impedem associação duplicada.

O código por si só não prova que o solicitante é o funcionário. A aprovação requer a verificação humana da identidade pelo administrador; a confirmação de e-mail do Supabase Auth deve estar habilitada para o método por e-mail.

Não envie `service_role` ao navegador. Use a chave pública/anon apenas com sessão Auth; as tabelas não têm acesso direto concedido. Não habilite publicação antes de políticas e validações de autorização para os demais dados do sistema.

## Validação local

As migrações pressupõem Supabase Auth (`auth.users`, `auth.uid()`) e papéis `anon`, `authenticated`, `service_role` e `postgres`; PostgreSQL puro não comprova esses comportamentos. Com Supabase CLI e Docker já instalados e projeto local configurado, aplique as migrações **somente no ambiente local descartável** (`supabase start` e `supabase db reset`) e teste:

- chamadas anônimas negadas e RPC de solicitação sem acesso direto às tabelas;
- resposta indistinguível para código inexistente, ocupado ou solicitação já pendente;
- limite de seis chamadas na mesma janela e concorrência de chamadas;
- listagem/aprovação negadas a operador, conta desativada e funcionário inativo;
- aprovação válida associa o UUID solicitante ao funcionário e define `operator`;
- segunda aprovação, funcionário já associado e identidade já vinculada a outro funcionário falham sem estado parcial;
- recusa autorizada finaliza solicitação mesmo quando o código não corresponde a funcionário ativo;
- bootstrap único pelo papel proprietário; chamadas por `anon`, `authenticated` e `service_role` falham;
- introspecção de grants efetivos e confirmação de que `app_private` não está exposto pelo PostgREST.

## Migração de categorias NEX (26/10/2026)

O frontend agora inclui as categorias `bingo` e `faltando`. A migração `20261026000000_add_nex_bingo_faltando_categories.sql` atualiza a restrição `nex_occurrences_category_valid` para aceitar essas categorias sem apagar ou reescrever ocorrências existentes. Ela usa `NOT VALID` seguido de `VALIDATE CONSTRAINT` para explicitar a validação da restrição.

Validação automatizada do contrato frontend/SQL: `node --test tests/unit/supabase-nex-schema.test.js`. Para testar inserções reais, depois de aplicar as migrações num Supabase local descartável, execute `tests/supabase-nex-category-validation.sql`; o script insere dados sintéticos dentro de uma transação e faz `ROLLBACK`.

**Estado histórico em 26/10/2026:** a migração havia sido aplicada e validada somente no Supabase local. Em 08/11/2026, ela e as demais migrations pendentes foram aplicadas ao projeto remoto; a sincronização continua opt-in e depende de validação com usuários e dispositivos reais.

## Cliente de autenticação do frontend (26/10/2026)

O frontend tem uma camada REST própria (`js/supabase-auth.js`) para Supabase Auth e RPCs, sem enviar `service_role` ao navegador. O arquivo `js/supabase-config.js` mantém valores vazios como padrão de código, mas a cópia de trabalho do MeliNotepad já está configurada com a URL e a Publishable Key do projeto `tllmihednkqlbtfhabwu`. Não coloque senhas nem chaves secret/service-role nesse arquivo.

Quando URL e chave estão configuradas, a tela de login bloqueia a navegação dos módulos até o contexto de funcionário ser validado. O fluxo inclui criar conta, confirmar por e-mail, entrar/sair, recuperar senha, solicitar acesso com código numérico de sete dígitos e revisar solicitações como administrador. A sessão fica em `sessionStorage`, não persiste ao fechar a aba. Configure no Supabase Auth as URLs de site/redirecionamento para o endereço real da aplicação e habilite confirmação de e-mail/CAPTCHA conforme a política de publicação.

**Limite importante:** a aplicação das migrations e a publicação da Edge Function não significam que os dados operacionais já estejam sincronizados em produção. O frontend oferece sincronização opt-in de snapshots JSON versionados para NEX, XPT, Intervalos e QR Sacas, com comparação, escolha explícita de versão, backup e proteção contra conflito. O fluxo ainda precisa ser testado com identidade autenticada real e em mais de um dispositivo; não migra automaticamente os dados locais e não substitui a integração relacional XPT. Mantenha a sincronização desativada até concluir esses testes.

Testes: `node --test tests/unit/supabase-auth.test.js` e `node tests/e2e/auth-gate.test.js` (o E2E simula as respostas Auth/RPC; não substitui teste contra o projeto Supabase real).

## Modelo XPT (26/10/2026)

A migração `20261026100000_add_xpt_operational_schema.sql` adiciona o modelo relacional para operações, gaiolas/auditorias, veículos, associações gaiola-veículo com histórico de remoção, ocorrências e reauditorias. O esquema mantém códigos legados, quantidades, históricos JSON, vínculos entre registros da mesma operação e restrições de unicidade/validação. As seis tabelas têm RLS habilitada e grants diretos revogados para `PUBLIC`, `anon`, `authenticated` e `service_role`.

O modelo relacional XPT foi aplicado no Supabase local e remoto em 08/11/2026; a validação transacional detalhada foi executada no ambiente local. O frontend ainda não grava diretamente nesse esquema relacional. A sincronização frontend usa snapshots JSON versionados por módulo e um bucket privado para fotos XPT, sem migrar automaticamente os registros locais. Antes de ativar em produção, ainda é necessário provisionar a identidade compartilhada e testar autenticação, políticas de Storage, concorrência e recuperação com usuários de teste.

Validação transacional: `tests/supabase-xpt-schema-validation.sql`. O teste insere dados sintéticos, valida relações e constraints (inclusive exclusividade da gaiola ativa e preservação da reauditoria original) e faz `ROLLBACK`.

## Autoria e trilha de auditoria (26/10/2026)

A migração `20261026110000_add_operational_audit_triggers.sql` adiciona triggers nas tabelas de identidade e operacionais NEX, Intervalos e XPT. Quando há identidade autenticada, `created_by`/`updated_by` são derivados de `auth.uid()` em vez de confiar no valor enviado pelo navegador; `updated_at` é definido no servidor e a coluna `version` incrementa em atualizações. Eventos `INSERT`, `UPDATE` e `DELETE` registram snapshots `before_data`/`after_data` em `audit_events`. A tabela de auditoria continua fechada aos papéis da aplicação.

Quando uma mudança ocorre por operação administrativa sem JWT, o evento é marcado como `system` e a autoria permanece nula, sem inventar identidade. Os triggers não substituem as RPCs de autorização nem resolvem conflitos concorrentes por si só: as próximas RPCs precisam validar conta/funcionário ativos e a versão esperada antes de gravar.

Validação transacional: `tests/supabase-audit-trigger-validation.sql`, que verifica autoria derivada do JWT, versão, timestamps, snapshots e bloqueio de leitura/escrita direta na trilha; faz `ROLLBACK`.

## Contexto de identidade para o frontend (26/10/2026)

A migração `20261026120000_add_employee_context_rpc.sql` adiciona `get_my_employee_context()`, que retorna apenas o contexto do usuário autenticado (código e nome do funcionário, papel e indicador de administrador principal), sem grants de leitura direta às tabelas de identidade. Usuário autenticado sem associação ativa recebe uma resposta genérica sem detalhes do cadastro. O helper interno `app_private.assert_active_employee()` exige conta e cadastro ativos e bloqueia as linhas durante a operação; ele está inacessível aos papéis da aplicação e deverá ser chamado pelas futuras RPCs operacionais.

Validação transacional: `tests/supabase-employee-context-validation.sql`, cobrindo contexto autorizado, conta desativada e grants; faz `ROLLBACK`.

## Snapshots versionados para sincronização (26/10/2026)

A migração `20261026130000_add_versioned_module_snapshots.sql` adiciona uma camada de compatibilidade com o estado JSON que o frontend já usa. Há um snapshot compartilhado por módulo (`nex`, `xpt`, `intervalos`, `qr-sacas`), protegido por RLS e sem grants diretos; as RPCs `get_module_snapshot` e `save_module_snapshot` exigem funcionário individual ativo ou identidade técnica compartilhada ativa. A gravação usa `expected_version`: conflito concorrente retorna SQLSTATE `40001` em vez de sobrescrever silenciosamente alterações de outro dispositivo. A trilha de auditoria guarda versão e hash do payload, não uma segunda cópia do JSON inteiro.

O frontend agora inclui um painel de sincronização por módulo. A primeira comparação não substitui dados automaticamente: o usuário escolhe se envia a cópia local (preservando antes uma cópia da versão remota), baixa a cópia remota (com backup local antes de substituir) ou mantém o módulo apenas neste aparelho.

Quando ha dados locais e ainda nao existe snapshot remoto, o painel tambem oferece `Iniciar vazio na nuvem`. A acao exige confirmacao, guarda um backup local antes de qualquer alteracao, grava um payload vazio validado usando `expected_version` e somente depois substitui o estado local e ativa a sincronizacao. Se a gravacao remota falhar, o estado local nao e substituido. A opcao nao aparece quando ja existe snapshot remoto, evitando apagar dados compartilhados de outros dispositivos. No XPT, os arquivos de fotos existentes no IndexedDB nao sao excluidos.
### Snapshot de QR Sacas

A migracao `20261106120000_add_qr_sacas_snapshot.sql` adiciona `qr-sacas` ao mesmo registro `module_snapshots` e as RPCs versionadas. O payload exige `versao: 1` e `rotas` como array no servidor; a validacao completa de rotas, sacas, numeros e payloads de QR permanece no validador do frontend. O armazenamento local em `melinotepad_qr_sacas_v1` emite o evento `qr-sacas`, permitindo que inclusoes, importacoes, renumeracoes e alteracoes sejam enviadas pelo sincronizador existente. A primeira comparacao continua opt-in e nao envia dados antigos automaticamente.

Validacao transacional: `tests/supabase-snapshot-rpc-validation.sql` agora cobre leitura, gravacao e rejeicao de payload QR Sacas invalido.
### Fotos do XPT

A migração `20261026140000_add_xpt_photo_storage.sql` prepara o bucket privado `xpt-fotos`, limitado a JPEG de até 10 MiB por objeto. Leitura, upload e atualização dependem de uma sessão autenticada vinculada a funcionário autorizado; não há política de exclusão pelo cliente. A sincronização transfere as fotos referenciadas antes de enviar ou aplicar o snapshot XPT e interrompe a operação se uma foto necessária não existir localmente nem na nuvem. O teste `tests/supabase-photo-storage-validation.sql` valida a configuração do bucket e as políticas no banco local.

As migrations foram aplicadas ao projeto remoto em 08/11/2026, após autorização explícita. A sincronização continua desativada por módulo até configuração da identidade compartilhada e validação real. Depois de ativado, cada gravação local é enviada com versão esperada; conflito concorrente desativa a sincronização daquele módulo e preserva os dados locais. Ao voltar a abrir a aplicação, alterações remotas podem ser baixadas automaticamente somente quando a cópia local não mudou desde a última sincronização.

O XPT com referências de fotos transfere os arquivos do IndexedDB para o bucket privado antes de sincronizar o snapshot. Os testes de interface simulam as respostas Auth/RPC; ainda é necessário testar contra um projeto Supabase configurado com usuários de teste. O modelo relacional XPT continua disponível como destino para uma migração gradual.

Validação transacional: `tests/supabase-snapshot-rpc-validation.sql`, incluindo os três contratos de módulo, versionamento, conflito, payload inválido e grants. O fluxo frontend é coberto por `tests/e2e/auth-gate.test.js`.

## Dependências de etapas seguintes

- URL e chave pública configuradas localmente em `js/supabase-config.js`; as migrations aprovadas já foram aplicadas no projeto remoto em 08/11/2026. Falta publicar o frontend no Vercel e testar Auth/RPC com usuários reais.
- Estratégia de recuperação/restauração lógica e testes de concorrência e reconciliação antes de ativar a sincronização dos dados operacionais.
- Tokens de ativação/recuperação, caso sejam necessários além do fluxo de senha escolhido pelo usuário no Supabase Auth.
- Rate limit por IP foi implantado para o login compartilhado; CAPTCHA e limites adicionais do Supabase Auth ainda precisam ser avaliados antes da abertura pública.
## Acesso compartilhado (implantado; provisionamento pendente)

O endpoint supabase/functions/shared-login/index.ts valida a senha compartilhada exclusivamente no servidor e, em caso positivo, autentica uma identidade técnica dedicada pelo Supabase Auth. O navegador recebe apenas a sessão JWT dessa identidade; a senha compartilhada e a senha técnica não são enviadas ao frontend nem armazenadas no sessionStorage.

Secrets necessários para a Edge Function shared-login:

- SHARED_ACCESS_PASSWORD: senha informada pelos usuários na tela de acesso.
- SHARED_AUTH_EMAIL: e-mail da identidade técnica criada no Supabase Auth.
- SHARED_AUTH_PASSWORD: senha forte dessa identidade técnica.
- SHARED_ACCESS_RATE_LIMIT_PEPPER: segredo aleatório usado para gerar hashes dos IPs no rate limit.

A função também utiliza SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY do ambiente Supabase. A chave pública usada pelo frontend deve ser igual à SHARED_LOGIN_PUBLIC_API_KEY; se essa variável não for definida, a função usa SUPABASE_ANON_KEY. Para usar uma chave publishable (sb_publishable_), configure SHARED_LOGIN_PUBLIC_API_KEY com o mesmo valor do frontend. A chave service_role é usada exclusivamente no servidor para acionar o rate limit e nunca é enviada ao navegador. O limite é de 10 falhas por IP em 15 minutos; os IPs são persistidos apenas como hash com pepper. A identidade técnica compartilhada é autorizada por app_private.shared_access_identities e não precisa de vínculo em employees/employee_accounts. Contas individuais continuam exigindo funcionário ativo. Não reutilize a conta administradora pessoal como identidade técnica.

A interface já apresenta o formulário de senha compartilhada, mas o acesso só funcionará após configurar o Supabase e provisionar a identidade técnica. Ela é cadastrada separadamente em app_private.shared_access_identities; não exige código de funcionário nem simula uma pessoa. Crie um usuário Auth dedicado, confirme o e-mail, copie seu UUID e insira-o nessa tabela pelo SQL Editor como postgres. Depois configure os secrets no projeto Supabase e valide a função em ambiente de teste. A conta administradora pessoal permanece separada. Como todos entram pela mesma identidade técnica, os registros de auditoria identificarão o acesso compartilhado, não a pessoa física que executou cada ação. Não aplicar migrações nem publicar a função remotamente sem autorização.

Validação transacional da identidade técnica: tests/supabase-shared-access-validation.sql.

Validação transacional do rate limit: tests/supabase-shared-login-rate-limit-validation.sql.

Login GitHub da conta individual: o frontend agora oferece o botão Entrar com GitHub e redireciona para Supabase Auth com callback para o próprio MeliNotepad. Para ativar, habilite GitHub em Authentication > Sign In / Providers no painel Supabase, informe Client ID e Client Secret do OAuth App GitHub e configure a URL de callback do Supabase no GitHub. Em Authentication > URL Configuration, permita a URL de origem do MeliNotepad. O callback OAuth do Supabase é https://SEU-PROJETO.supabase.co/auth/v1/callback. Nunca coloque o Client Secret no frontend. A conta GitHub gcmbiel12@gmail.com só terá o acesso administrativo se a identidade Supabase resultante estiver vinculada ao cadastro ativo de administrador já existente; não altere employee_accounts sem conferir o UUID real.
### Provisionamento da identidade técnica

1. No painel Supabase, crie um usuário Auth dedicado para o MeliNotepad e confirme o e-mail. Não use o usuário GitHub pessoal do administrador.
2. Copie o UUID desse usuário e execute no SQL Editor como postgres:

   insert into app_private.shared_access_identities (auth_user_id, display_name)
   values ('UUID_REAL_DO_USUARIO_AUTH', 'Acesso compartilhado');

3. Configure os secrets da Edge Function em ambiente seguro, sem gravá-los no repositório:

   supabase secrets set SHARED_ACCESS_PASSWORD="SENHA_COMPARTILHADA_FORTE" SHARED_AUTH_EMAIL="EMAIL_TECNICO" SHARED_AUTH_PASSWORD="SENHA_TECNICA_FORTE" SHARED_ACCESS_RATE_LIMIT_PEPPER="SEGREDO_ALEATORIO_COM_32_OU_MAIS_BYTES" SHARED_LOGIN_PUBLIC_API_KEY="MESMA_CHAVE_PUBLICA_DO_FRONTEND"

A senha compartilhada deve ter pelo menos 4 caracteres. Para testes tempor?rios, foi solicitada a senha 1234; ela ? fraca e n?o deve ser mantida em produ??o. Antes de disponibilizar o sistema, substitua-a por uma senha forte com pelo menos 12 caracteres. O pepper deve ser aleatório, ter pelo menos 32 caracteres e ser mantido em segredo. A função falha de forma fechada se faltar qualquer configuração ou se o rate limit não puder ser consultado. A chave service_role é usada apenas dentro da Edge Function para o rate limit; nunca deve ser colocada no frontend.

A conta técnica deve ser desativada removendo sua autorização em app_private.shared_access_identities (is_active = false). Isso bloqueia novas operações após a próxima validação da sessão. A auditoria continuará registrando a identidade técnica compartilhada, não cada pessoa individualmente.

A função shared-login usa verify_jwt = false porque precisa aceitar usuários ainda não autenticados. Ela valida explicitamente a chave pública apikey, confere a senha compartilhada no servidor e aplica rate limit persistente antes de emitir a sessão técnica.

## Sincronização automática Realtime — implementação local em 08/11/2026

O frontend agora usa o SDK local @supabase/supabase-js 2.119.0 para assinar mudanças da tabela public.module_snapshots pelo Supabase Realtime. O SDK está em js/vendor/supabase-js-2.119.0.js, com licença MIT ao lado. A sessão JWT é fornecida pelo fluxo Supabase Auth já existente; o SDK não persiste nem renova uma segunda sessão.

A migration 20261108190000_enable_module_snapshot_realtime.sql concede somente SELECT à role authenticated, protegido por RLS via public.get_my_employee_context(), e adiciona module_snapshots à publicação supabase_realtime. Não concede INSERT, UPDATE ou DELETE direto. As gravações continuam exclusivamente pelas RPCs versionadas save_module_snapshot.

O cliente recebe eventos Realtime e consulta novamente a RPC de snapshot. Se a cópia local não mudou desde a última versão sincronizada, aplica o snapshot remoto no LocalStorage e dispara o evento interno melios:remote-change; NEX, XPT e Intervalos recarregam seus estados em memória sem atualizar a página inteira. Se a cópia local também mudou, preserva os dados e mantém o conflito explícito; não sobrescreve alterações locais silenciosamente.

Na primeira abertura de um dispositivo sem dados locais, NEX, XPT e Intervalos detectam os snapshots existentes e os baixam automaticamente. Módulos vazios sem snapshot são ativados com versão zero. Dados locais não vazios sem snapshot, ou diferentes do remoto, continuam exigindo uma escolha explícita para impedir perda de dados. QR Sacas fica fora desta inicialização automática e desta assinatura até a conclusão do trabalho do módulo.

A reconexão usa backoff progressivo, o evento online dispara nova tentativa e a sessão é revalidada periodicamente para atualizar o JWT do canal. A sincronização local continua preservando a versão e o mecanismo de conflito.

### Validação pendente no Supabase remoto

1. Aplicar a migration somente após revisão/autorização.
2. Executar tests/supabase-realtime-validation.sql no SQL Editor.
3. Testar com dois dispositivos autenticados: gravação local → snapshot → evento Realtime → aplicação no segundo dispositivo.
4. Testar queda/retorno da rede e concorrência real.

Os testes automatizados locais cobrem o bootstrap de um dispositivo vazio, a assinatura do canal e a aplicação de uma atualização remota simulada. Eles não substituem o teste de dois dispositivos no projeto remoto. Nenhuma migration remota foi aplicada nesta etapa.
