# ADR 0002 — Conclusão sintética no HAPI e navegação opcional Google

- Estado: aceito para desenvolvimento local.
- Data: 2026-11-11.
- Referências: RFC v0.2.0, ADR 0001 e solicitação de mockup do HIS com conclusão de atendimento e navegação.

## Contexto

A demonstração já persiste e confirma o código DEMO no HAPI, mas não oferecia ao paciente uma forma de experimentar a conclusão do atendimento. O trajeto precisa funcionar sem chave do Google e passar a fornecer estimativas quando a chave for configurada, sem transformar dados fictícios em indicação de hospital real.

## Decisão

1. Reaproveitar emissão transacional, worker/outbox, recursos FHIR e código `DEMO-<UUID>`. Não criar um segundo armazenamento de fila nem um gerador de senhas no cliente.
2. Expor `POST /v1/tickets/:id/simulate-attendance` somente ao titular de uma senha ativa em unidade sintética FHIR R4, sem cancelamento pendente e fora de produção. A ação é explicitamente rotulada como simulação no app.
3. Confirmar `Encounter.status=finished` no HAPI com validação dos identificadores, unidade e tag sintética e controle de versão `If-Match`; só então persistir `attended`, evento e auditoria. A repetição é idempotente. Não criar ou modificar classificação ou desfecho clínico em `ops.outcome`.
4. Executar a conclusão de forma síncrona no endpoint para a demonstração. A emissão/cancelamento continuam na outbox. Não existe transação distribuída: `finished` remoto é aceito na repetição para recuperação caso o commit ou a resposta local se percam. Em falha não confirmada, manter estado ativo e permitir nova tentativa.
5. Manter navegação externa pelo link oficial do Google Maps, sem chave, a partir de uma tela de resumo de trajeto. Avisar que o destino é fictício e não deve ser procurado para atendimento real. Não adicionar mapa embutido.
6. Consultar Google Geocoding/Routes apenas no backend quando `GOOGLE_MAPS_API_KEY` estiver configurada. Geocodificação é restrita ao município de São Paulo; Centro/Sé/01001-000 permanecem no catálogo local. Routes recebe até 10 candidatas PostGIS e origem aproximada, nunca identificadores de paciente ou informações clínicas. Aplicar timeout de 2 segundos e cache em memória de 3 minutos limitado a 256 entradas.
7. Na ausência ou falha de Routes, manter distância e ETA nula. Não inventar espera hospitalar. Preservar os gates de emergência, consentimento e produção.

## Consequências

- A experiência demonstra emissão e conclusão com persistência FHIR, mas continua sem fila ou atendimento hospitalar real.
- O endpoint mantém lock do ticket durante a confirmação HAPI, aceitável apenas para esta demonstração local. Uma reconciliação de HIS real deverá usar seu contrato homologado e política de recuperação própria.
- A API key do Google fica no `.env` local não versionado; nunca no bundle Expo/painel. Em um futuro ambiente homologado, usar Secrets Manager e restrições de chave, cotas e orçamento.
- A configuração da chave habilita compartilhamento de localização com o Google e potencial cobrança. O app informa esse compartilhamento; aprovação de privacidade e validação externa continuam pendentes.
- As unidades atuais são 24h. Horário de funcionamento na chegada, validade baseada em ETA, push e reconciliação de chegada/atendimento com HIS real continuam fora desta fatia.
