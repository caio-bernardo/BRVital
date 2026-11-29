---
version: alpha
name: BR Vital
description: >-
  Design system do BR Vital, app mobile-first de pré-triagem e orientação
  hospitalar. Superfícies brancas e macias sobre névoa, o verde da logo como
  cor de ação, vinho nos títulos e o creme da estrela como apoio.
colors:
  primary: "#45B08C"
  on-primary: "#0B3B2D"
  primary-soft: "#E3F3EC"
  secondary: "#5A1E16"
  tertiary: "#FBE4BA"
  tertiary-soft: "#FDF3DE"
  neutral: "#F3F6F4"
  surface: "#FFFFFF"
  surface-page: "#E6ECE8"
  on-surface: "#2A2524"
  on-surface-muted: "#5C6660"
  outline: "#DDE5E0"
  danger: "#B3263A"
  danger-soft: "#FBEAEC"
  on-danger: "#FFFFFF"
  warning: "#E8B923"
  warning-soft: "#FFF6D6"
typography:
  display:
    fontFamily: Bricolage Grotesque
    fontSize: 30px
    fontWeight: 700
    lineHeight: 1.13
    letterSpacing: -0.02em
  headline:
    fontFamily: Bricolage Grotesque
    fontSize: 21px
    fontWeight: 600
    lineHeight: 1.28
    letterSpacing: -0.01em
  ticket:
    fontFamily: Bricolage Grotesque
    fontSize: 44px
    fontWeight: 700
    letterSpacing: 0.045em
  body:
    fontFamily: Figtree
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: Figtree
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.43
  action:
    fontFamily: Figtree
    fontSize: 17px
    fontWeight: 600
    lineHeight: 1.41
  caption:
    fontFamily: Figtree
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.43
rounded:
  sm: 14px
  md: 16px
  lg: 20px
  xl: 24px
  full: 999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  base: 16px
  lg: 20px
  xl: 28px
  screen-max: 420px
  panel-max: 1040px
components:
  screen:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body}"
    padding: 16px 20px 40px
    width: 420px
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.action}"
    rounded: "{rounded.md}"
    padding: 14px 18px
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.action}"
    rounded: "{rounded.md}"
    padding: 14px 18px
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.secondary}"
    typography: "{typography.action}"
    padding: 10px 18px
  button-compact:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.full}"
    padding: 8px 14px
  button-danger:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger}"
    rounded: "{rounded.md}"
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.sm}"
    padding: 14px 16px
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.lg}"
    padding: 18px
  notice:
    backgroundColor: "{colors.tertiary-soft}"
    textColor: "{colors.on-surface}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    padding: 12px 14px
  chip:
    backgroundColor: "{colors.tertiary}"
    textColor: "{colors.secondary}"
    rounded: "{rounded.full}"
    padding: 4px 10px
  ticket-stub-confirmed:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.tertiary}"
    typography: "{typography.ticket}"
    rounded: "{rounded.xl}"
  ticket-stub-pending:
    backgroundColor: "{colors.tertiary}"
    textColor: "{colors.secondary}"
    typography: "{typography.ticket}"
    rounded: "{rounded.xl}"
---

# BR Vital

## Visão geral

O BR Vital ajuda pessoas em situação de urgência a decidir para onde ir e a
reduzir a espera: pré-triagem por regras, recomendação de hospital e senha de
fila. A interface deve transmitir **calma, clareza e confiança**, sem a
frieza clínica típica de apps de saúde.

As três cores da identidade vêm da própria logo e do que já funcionava: o
**verde** do símbolo é a cor de ação, o **creme** da estrela aquece avisos e
etiquetas, e o **vinho** dá peso aos títulos e à senha. O resto é névoa,
branco e sombra suave.

Princípios:

- **Uma ação dominante por tela**: um único botão verde; o restante é
  branco, discreto ou texto.
- **Superfície antes de contorno**: cartões brancos de cantos amplos com
  sombra leve esverdeada sobre o fundo névoa. Bordas são finas (1–1,5px) e
  só aparecem em controles.
- **A senha é o momento marcante**: o canhoto da senha é o único elemento
  de cor cheia além dos botões. Todo o resto fica quieto.
- **Acessível em estresse**: alvos ≥ 40px (botões principais com 54px),
  contraste AA, foco visível e urgência sempre em cor **e** texto.
- **Uma tarefa por tela**: cabeçalho com voltar e o nome da etapa, título
  grande alinhado à esquerda e a ação principal ancorada no rodapé quando a
  tela termina em uma decisão.
- **192 sem bloqueio** (ADR 0003): o app não interrompe o fluxo nem mantém
  barra fixa de emergência. No resultado de urgência 1 há um link em rubi
  “ligue 192” dentro da faixa de urgência.

## Marca e logo

![Marca BR Vital](logo-brvital.png)

`logo-brvital.png` é o arquivo original da marca e a fonte única utilizada
pelo app Expo e pelo painel hospitalar.

- **Composição:** `[símbolo]  BR Vital  [etiqueta de contexto]`, centralizada
  verticalmente, com 10px entre símbolo e nome. O nome usa Bricolage
  Grotesque 700 em 22px, vinho.
- **Dimensão no cabeçalho:** 54 × 32px para o símbolo, preservando a
  proporção original de 1094 × 649 com `contain`, sem recortar.
- **Contexto:** o app não usa etiqueta. O painel mostra o nome do hospital
  (ou “Equipe de triagem”) em etiqueta creme com texto vinho, na mesma
  linha.
- **Integridade:** não recolorir, distorcer, aplicar sombras, animar ou usar
  o símbolo como indicação de risco.
- **Acessibilidade:** a imagem tem o nome acessível “BR Vital”; o nome
  visual adjacente fica oculto do leitor de tela.
- **Hierarquia:** marca compacta e constante no topo; não é botão.

## Cores

A paleta é curta e semântica; cada cor tem um papel.

- **Verde da logo (`#45B08C`)**: ação principal, foco, progresso,
  interruptor ligado e urgência baixa. Texto sobre ele é **verde-profundo
  `#0B3B2D`** (branco não atinge contraste AA). Versão suave `#E3F3EC` para
  confirmações e fundo de urgência baixa.
- **Vinho (`#5A1E16`)**: títulos de tela, nome da marca, botões discretos e
  o canhoto da senha confirmada. Não é mais cor de borda.
- **Creme da estrela (`#FBE4BA`)**: etiquetas e o canhoto de senha pendente.
  Versão suave `#FDF3DE` para o aviso de demonstração e demais avisos
  informativos.
- **Névoa (`#F3F6F4`)**: fundo das telas. Fora da coluna, `#E6ECE8` com um
  halo difuso de verde e creme no topo (somente web).
- **Texto (`#2A2524`)** para conteúdo; **cinza (`#5C6660`)** para apoio.
- **Linha (`#DDE5E0`)**: bordas de controles, trilho de progresso e
  divisores.
- **Rubi (`#B3263A`)**: emergência (sólido, texto branco), erros e ações
  destrutivas (texto rubi sobre `#FBEAEC`).
- **Âmbar (`#E8B923`)**: urgência intermediária, sobre `#FFF6D6`. Nunca com
  texto branco.

Semáforo de urgência: verde (níveis 4–5) → âmbar (3) → rubi (1–2), aplicado
como barra esquerda de 4px **e** fundo suave, sempre junto do rótulo textual
do nível.

## Tipografia

- **Bricolage Grotesque** (600/700): títulos de tela em 30px/700 com
  tracking −0.02em, em vinho; subtítulos, perguntas e nomes de unidade em
  21px/600, na cor de texto; a senha em 44px/700 com algarismos tabulares
  (22px quando o código passa de 10 caracteres). Fallback: system-ui.
- **Figtree** (400/600): todo o restante. Corpo 16px/1.5; botões 17px/600;
  rótulos de campo 14px/600; apoio e avisos 14px.

Use Bricolage apenas para títulos, perguntas e a senha; nunca em texto
corrido ou em botões.

## Layout

- **App do paciente:** coluna única de **420px máx.**, padding
  `8px 20px 32px`, blocos separados por 12px. Cabeçalho fixo de 60px: na
  home, marca e botão de menu; nas demais telas, botão voltar circular de
  44px e o nome da etapa em Figtree 600 17px. Rodapé fixo, com linha
  superior, só nas telas que terminam em uma decisão (cadastro inicial e
  confirmação do hospital).
- **Painel hospitalar:** largura máx. de **1040px**. Cabeçalho com marca à
  esquerda e ações da conta à direita; fila em lista ordenada por
  urgência, uma linha por paciente (urgência, senha, atendimento indicado
  e hora, ação); laudo e formulário de classificação lado a lado,
  com o formulário fixo ao rolar. Abaixo de 760px tudo vira uma coluna.
- Escala de espaçamento: 4 · 8 · 12 · 16 · 20 · 28px.

## Elevação e profundidade

Dois níveis apenas:

1. **Cartão**: `0 1px 2px rgba(11,59,45,.06), 0 10px 28px rgba(11,59,45,.07)`.
   A sombra é tingida de verde, nunca cinza puro.
2. **Ação principal**: brilho verde `0 8px 20px rgba(69,176,140,.35)` sob o
   botão primário.

Foco usa `outline: 3px solid #45B08C` com offset de 2px; campos também
trocam a borda para verde.

## Formas

- **14px**: campos, avisos, faixas de urgência e erro.
- **16px**: botões e linhas de consentimento.
- **20px**: cartões. **24px**: canhoto da senha.
- **Pílula (999px)**: etiquetas e atalhos compactos (“Ir ao início”,
  “Voltar à fila”, ações da conta).

## Componentes

- **Botão primário**: verde, texto verde-profundo, 54px de altura, com
  brilho. Um por tela.
- **Botão secundário**: branco com borda de 1px na cor de linha.
- **Botão primário com dica**: na home, 20px de raio, texto de 20px à
  esquerda e uma segunda linha de 14px (“Leva cerca de 2 minutos”).
- **Opção de resposta**: pílula branca de 60px (raio 30px, borda 1,5px),
  uma por linha, com a letra da opção em círculo névoa de 36px à esquerda.
  Em pergunta de múltipla escolha o círculo vira caixa de seleção; a opção
  marcada fica com borda verde e fundo verde suave.
- **Botão de ícone**: círculo branco de 44px com borda de linha (voltar,
  menu). Os ícones são desenhados com formas, sem fonte de ícones.
- **Busca**: pílula branca de 52px com lupa à esquerda.
- **Botão discreto**: só texto em vinho; para voltar, sair e alternativas.
- **Botão destrutivo**: texto rubi sobre rubi suave.
- **Campo**: rótulo 14px/600 acima; caixa branca de 54px, borda 1,5px, que
  fica verde no foco.
- **Cartão**: branco, raio 20px, padding 18px, sombra de cartão.
- **Consentimento**: linha branca com texto à esquerda e interruptor à
  direita (trilho verde quando ligado).
- **Aviso**: fundo creme suave, texto 14px, sem borda. **Confirmação**:
  fundo verde suave. **Erro**: fundo rubi suave com barra esquerda rubi.
- **Faixa de urgência**: barra esquerda de 4px + fundo suave na cor do
  nível, com o rótulo do nível em texto.
- **Progresso**: trilho de 6px arredondado, preenchimento verde.
- **Canhoto da senha**: topo em cor cheia com o código centralizado, linha
  picotada com dois recortes laterais e corpo branco com estado, hospital e
  validade. Com a senha confirmada, a posição na fila (“13º na fila”) fica à
  direita do código, separada por um fio creme. **Creme com texto vinho** enquanto pendente; **vinho com código
  creme** quando o hospital confirma. O estado também aparece em texto.

- **Mapa**: quadro de raio 20px com tiles do OpenStreetMap sob um véu névoa
  de 42%. Hospital é um pino vinho com ponto creme (verde quando
  selecionado); o paciente é um ponto verde com halo. A ligação entre os
  dois é uma linha pontilhada vinho, reta, que não representa o trajeto. O
  crédito do mapa fica no canto inferior direito.
- **Menu**: folha inferior sobre véu escuro de 40%, com botões secundários.

## Do e Don't

**Faça**

- Use verde só para a ação principal e para progresso/confirmação.
- Mantenha superfícies brancas com sombra tingida sobre o fundo névoa.
- Acompanhe toda cor de urgência com o texto do nível.
- Preserve foco visível e alvos de toque ≥ 40px.

**Não faça**

- Não use texto branco sobre o verde ou sobre o âmbar.
- Não volte a usar vinho como contorno, nem bordas acima de 1,5px.
- Não use rubi sólido; rubi aparece como texto, link ou barra sobre rubi
  suave.
- Não empilhe cartão dentro de cartão; listas usam linhas com divisor.
- Não crie um segundo elemento de cor cheia que dispute com a senha.
- Não use Bricolage Grotesque em texto corrido ou em botões.
