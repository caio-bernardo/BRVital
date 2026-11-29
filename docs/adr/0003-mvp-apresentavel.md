# ADR 0003 — MVP apresentável: acesso sem celular, alerta sem bloqueio e dados reais

- Estado: aceito para desenvolvimento local e apresentação.
- Data: 2026-11-16.
- Referências: RFC v0.2.0 (US-01, US-03, Apêndice D), ADR 0001, ADR 0002 e pedido do responsável pelo produto de tornar a alfa apresentável.

## Contexto

A alfa sintética funcionava, mas não servia para apresentação: pedia OTP por celular sem enviar SMS, mostrava "sintético" e "fictício" em todas as telas, usava perguntas e uma clínica inventadas e interrompia o formulário com a tela do SAMU. O responsável pelo produto pediu nomes reais, o fim do direcionamento ao SAMU dentro do formulário, a dispensa do login por celular e uma interface recomposta a partir de rascunhos em papel. Dois desses pedidos contrariam a RFC e ficam registrados aqui.

## Decisão

1. **Acesso sem celular (desvio da US-01).** `POST /v1/auth/guest` cria um paciente anônimo e devolve um token de 30 dias. O app o chama na primeira abertura e guarda a credencial no aparelho. `phone_hmac` recebe o HMAC de um valor aleatório e `phone_enc` fica nulo, sem migração. As rotas de OTP continuam na API e nos testes; o app não as usa.
2. **Sinal de alerta não interrompe o fluxo (desvio da US-03).** Um alerta encerra as perguntas e gera laudo com urgência 1, `redFlags` preenchido e especialidades mantidas. Recomendação e senha seguem disponíveis, e a senha entra com prioridade máxima. O resultado mostra uma linha "Se piorar no caminho, ligue 192". Saem a tela de emergência, a barra fixa do 192 e os bloqueios em `network`, `tickets` e no worker. O resultado `EMERGENCY` e o estado `emergency` deixam de existir no contrato.
3. **Regras com sintomas reais.** `rules/adulto-geral-0.3.0.yaml` substitui a fixture A/B: seis queixas, um sinal de alerta e um discriminador por queixa. O texto foi escrito pela engenharia, inspirado em discriminadores do tipo Manchester, **sem validação nem aprovação de responsável clínico**. O campo `synthetic: true` continua obrigatório no esquema e marca exatamente isso.
4. **Hospitais reais.** O seed cadastra seis hospitais de São Paulo com nome, endereço e coordenadas reais (OpenStreetMap). Todos continuam `synthetic=true` e apontam para o HAPI local; nenhuma senha chega a um hospital. CNPJ não é inventado, e as especialidades por unidade são ilustrativas. `GET /v1/facilities` é público e alimenta o mapa e a busca.
5. **Senha.** O código exibido passa de `DEMO-<UUID>` para três letras e três dígitos derivados do id. `Ticket.queuePosition` informa a posição entre as senhas ativas da unidade, por prioridade e ordem de emissão.
6. **Mapa embutido (antecipa item do Apêndice D).** O app desenha o mapa com tiles públicos do OpenStreetMap e pinos por projeção Web Mercator, sem SDK nem chave. A linha entre o paciente e o hospital é reta e não representa o trajeto; a rota abre no Google Maps. Tempo de deslocamento só aparece quando o backend tem chave do Google.
7. **Cadastro só com nome.** O app pede apenas o nome. CPF/CNS e nascimento ficam opcionais em `PUT /v1/profile`; quando o nascimento vem, a regra de maioridade continua valendo. Sem ele, a idade é declarada no consentimento de triagem ("Tenho 18 anos ou mais"). O `Patient` FHIR segue sem identificador nem `birthDate`, e o hospital completa a ficha na chegada.
8. **Textos.** Saem os avisos de ambiente sintético das telas, do Swagger e do PDF. Fica uma frase em Dados e privacidade: "BR Vital é um protótipo: as senhas ainda não estão integradas à fila dos hospitais."

## Consequências

- Mantidos: `APP_MODE=synthetic`, bloqueio de produção na API, no worker, no seed e nas migrações, destinos FHIR restritos ao HAPI local, consentimentos separados, laudo imutável, idempotência e estados da senha.
- O app mostra hospitais reais e emite senhas que nenhum hospital recebe. Fora de uma apresentação acompanhada, isso pode levar alguém a um pronto-socorro contando com uma vaga que não existe. Não distribuir o app a pacientes neste estado.
- Remover a interrupção por alerta retira uma proteção clínica prevista na RFC. Antes de qualquer piloto, o responsável clínico precisa decidir se a tela do 192 volta e aprovar as regras.
- Sem telefone não há retomada da conta em outro aparelho nem canal para avisos. Na web a credencial vive em `sessionStorage` e some ao fechar a aba.
- Os tiles do OpenStreetMap têm política de uso para baixo volume. `EXPO_PUBLIC_MAP_TILES` permite trocar o provedor. O aparelho pede os tiles diretamente, o que revela ao provedor a região vista no mapa, sem identificação do paciente.
- Sem documento, o hospital não consegue casar o paciente com um prontuário existente antes da chegada, e a restrição a adultos depende de autodeclaração.
- `GET /v1/facilities` expõe só dados públicos da rede; fila e espera continuam restritas.
