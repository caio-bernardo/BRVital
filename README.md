# BRVital

Aplicativo de pré-triagem, recomendação de hospitais e geração de senhas para atendimento.

**Estado: alfa local apresentável. Não distribua a pacientes nem use para decidir atendimento.** O app mostra hospitais reais de São Paulo e perguntas reais, mas as regras não têm aprovação clínica e as senhas terminam em um HAPI FHIR local, não na fila de um hospital. A API e o worker recusam produção. Os desvios em relação à RFC estão no [ADR 0003](docs/adr/0003-mvp-apresentavel.md).

## Executar localmente

Requisitos: Node.js **22.19+** (recomendado 24 LTS), npm e Docker com Compose. Execute os comandos na raiz do repositório.

```sh
npm ci
npm run local:setup
docker compose up -d
npm run local:wait
npm run db:migrate
npm run db:seed
npm run build -w @brvital/contracts
```

`local:setup` gera as chaves de aplicação em `.env` não versionado, com permissão restrita; não sobrescreve configurações existentes. As senhas do PostgreSQL são públicas e exclusivas do Compose local. Não exponha esse ambiente à internet. O primeiro boot do HAPI pode levar alguns minutos.

Abra terminais separados:

```sh
# API em http://localhost:3000; Swagger em /docs; JSON em /openapi.json
npm run dev:api
```

```sh
# Worker FHIR: necessário para confirmar emissão, cancelamento e expiração
npm run dev:worker
```

```sh
# App Expo no navegador, normalmente http://localhost:8081
npm run dev:web
```

```sh
# Painel do triador em http://localhost:5173, com acesso local da equipe
VITE_SYNTHETIC_AUTH=true npm run dev:panel
```

Para Android/iOS, execute `npm run dev:mobile`. A API escuta apenas em loopback. Em Android conectado por USB, use `adb reverse tcp:3000 tcp:3000`; configure `EXPO_PUBLIC_API_URL` se necessário. Em aparelho físico, valide também a conectividade do Metro. Os testes de interface usam React Native Web; não substituem testes em dispositivo.

### Experimentar o fluxo

1. O app abre direto na home, sem login: cada aparelho recebe uma conta anônima ([ADR 0003](docs/adr/0003-mvp-apresentavel.md)). A home mostra a busca e o mapa dos seis hospitais de São Paulo do seed.
2. **Triagem rápida** pede, na primeira vez, só o nome e a autorização da pré-triagem, que inclui a declaração de ter 18 anos ou mais.
3. Responda uma pergunta por tela: sexo, condições de saúde (múltipla escolha), dor, motivo da procura e as perguntas da queixa escolhida.
4. Um sinal de alerta encerra as perguntas com resultado **Emergência** (urgência 1). O fluxo segue para hospital e senha; o resultado mostra o link "ligue 192".
5. No resultado, use **Usar minha localização** ou informe bairro/CEP. Sem chave do Google, a busca por texto conhece **Centro**, **Sé** e **01001-000**.
6. Escolha um hospital, autorize o envio dos dados e toque em **Pedir senha**. O worker grava os quatro recursos FHIR no HAPI.
7. A senha (três letras e três dígitos, por exemplo `KTR482`) aparece com a posição na fila e o mapa até o hospital. **Abrir rota no Google Maps** abre a navegação externa. **Nenhuma senha chega a um hospital de verdade.**
8. No painel, escolha o mesmo hospital, entre como equipe de triagem, abra o laudo e registre a classificação. O laudo original não muda.
9. **Marcar como atendido** confirma `Encounter.status=finished` no HAPI antes de encerrar a senha como `attended`. Repetir não duplica eventos; falhas mantêm a senha ativa.
10. O cancelamento fica pendente até a confirmação do HAPI. Em **Dados e privacidade** (menu da home) é possível revogar autorizações e registrar pedidos LGPD com prazo de 15 dias.

O `expo start` em modo de observação pode encerrar com `eventsQueue is not iterable` no Node 25 ao salvar um arquivo. Use `CI=1 npm run dev:web` e reinicie após editar, ou Node 22/24.

### Google Maps opcional

A navegação externa funciona **sem API key**. Para preencher o tempo estimado de deslocamento e buscar outros bairros/CEPs do município de São Paulo:

1. No Google Cloud, habilite **Routes API** e **Geocoding API**, com faturamento e cotas/alertas de orçamento.
2. Acrescente `GOOGLE_MAPS_API_KEY=sua_chave` ao `.env` **da raiz**, gerado por `npm run local:setup`, e reinicie a API. Não versione esse arquivo nem use prefixos `EXPO_PUBLIC_`/`VITE_` para essa chave.
3. Restrinja a chave às duas APIs e, quando houver IP fixo de saída, a esse IP. Não use restrição por referer de navegador: as chamadas partem do backend.

O backend consulta no máximo 10 candidatas da busca PostGIS e usa cache em memória por 3 minutos (até 256 entradas). A origem é aproximada em duas casas decimais; somente coordenadas de rota ou texto do bairro/CEP são compartilhados, sem credenciais do paciente, dados de cadastro ou respostas clínicas. Chamadas ao Google podem gerar cobrança e compartilham localização com esse provedor; use dados de teste e revise a política de privacidade antes do piloto.

Sem chave ou em falha de rotas, o app mantém distância e informa que o tempo de deslocamento está indisponível, sem estimá-lo artificialmente. Centro, Sé e 01001-000 continuam locais mesmo com chave configurada. Outros bairros dependem do Google; se a geocodificação falhar, informe coordenadas ou use o catálogo local. A espera hospitalar continua indisponível sem fonte confiável. As unidades desta demonstração são 24h; não há cálculo de abertura na chegada para unidades não 24h.

Parar infraestrutura preservando o volume PostgreSQL:

```sh
docker compose stop
```

O HAPI usa H2 dentro do container. Recriar/remover esse container perde os recursos FHIR; referências anteriores podem deixar de existir. Não remova volumes se precisar preservar dados de demonstração.

## Organização

```text
apps/core-api/       NestJS modular e worker separado
  src/domain/       regras determinísticas, consentimento e estados
  src/auth/         OTP local, tokens, perfil e consentimentos
  src/triage/       sessões persistidas e laudos imutáveis
  src/network/      recomendações PostGIS e disponibilidade local
  src/tickets/      emissão transacional, idempotência e cancelamento
  src/gateway/      FHIR R4, PDF, outbox e tentativas limitadas
  src/panel/        fila autorizada por unidade e classificação final
  src/privacy/      recibos dos pedidos de direitos LGPD
apps/mobile/        Expo: PatientApp (estado e navegação), screens/ e ui.tsx
apps/triage-panel/  React/Vite, tela W-01 e Cognito PKCE
packages/contracts/ contratos, validação e cliente HTTP compartilhados
database/           migrações PostgreSQL 16/PostGIS e seed com seis hospitais de São Paulo
rules/              regras YAML de pré-triagem, ainda sem aprovação clínica
docs/adr/           decisões e limites da entrega
```

O banco é a fila. Não há Redis, SQS, Kafka, ML, LLM ou chat. O mapa do app usa tiles públicos do OpenStreetMap, sem SDK nem chave. Os estilos seguem `DESIGN.md`: Bricolage Grotesque/Figtree locais, coluna de 420 px no app e até 1040 px no painel, cartões brancos sobre névoa e ações verdes com texto escuro para contraste.

## Verificar

```sh
npm run typecheck
npm run lint
npm run test:coverage
npm run test:integration
npm run build
npm run smoke
npm audit --audit-level=high
```

Os testes de integração exigem Compose disponível, migrações/seed aplicados e `.env`. **Só execute contra o banco sintético local.** Criam registros fictícios e preservam os laudos/eventos imutáveis; não são testes de banco descartável em uma instalação compartilhada.

Validação local registrada em 16/11/2026: 73 testes de domínio/gateway/rotas/interface e 17 de integração passaram. O fluxo completo (triagem comum e com alerta, senha e painel) foi percorrido no Chromium contra API, worker, PostgreSQL e HAPI locais. Domínio: 100% de linhas, branches, funções e statements; isso não significa 100% da aplicação ou validade clínica. Builds da API, painel e exportação web do Expo passaram. O smoke local verifica API compilada, banco, OpenAPI, autenticação e bloqueio de produção. Typecheck, lint e auditoria sem findings altos/críticos passaram. Permanecem 8 findings baixos, derivados de `deepmerge` no tooling Expo; não processe configuração de projeto não confiável. Overrides de Metro/PostCSS/glob/minimatch e Vitest atualizado estão no lockfile; reexecute builds e auditoria ao atualizar Expo.

CI: `.github/workflows/ci.yml` repete verificações e integrações locais em runner Linux. Publicação remota e smoke test de staging ainda não foram executados.

## Limites e próximos marcos

`TASKS.md` acompanha entregas e pendências. [ADR 0001](docs/adr/0001-mdp-sintetico.md) registra as escolhas e o [ADR 0003](docs/adr/0003-mvp-apresentavel.md), os desvios da alfa apresentável. [Banco](database/README.md) e [gateway](apps/core-api/src/gateway/README.md) detalham os contratos.

Ainda faltam validação clínica das regras, decisão do responsável clínico sobre a tela do 192, provedores reais de SMS/push, validação das rotas/geocodificação com chave Google real, conector hospitalar homologado e mTLS, KMS/Secrets Manager, infraestrutura AWS/Terraform, Sentry/CloudWatch e execução operacional dos pedidos LGPD. Cognito tem código de integração, mas não foi verificado contra um user pool real. Não houve auditoria manual WCAG/leitor de tela nem teste em aparelho físico.

A liberação clínica exige protocolo licenciado/aprovado, casos revisados por responsável clínico, hospital piloto, RIPD/DPO e enquadramento SaMD. O MDP da RFC só estará pronto quando uma senha aparecer na fila real do hospital com essas condições atendidas.
