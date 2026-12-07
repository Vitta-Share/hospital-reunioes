---
status: accepted
amends: 0080
amended_by: 0124
---

# Design system do hospital no código do app

Decisão do Lucas (01/12/2026, Refino da Demanda #2342, duas rodadas, todas as recomendações aceitas). O diretor fechou o design system do hospital em 28 e 29/11/2026 (`PLATAFORMA.md` 1.5, `NUCLEO.md` 1.9, pacote 1.1) e o aplicou por cima do protótipo, com duas camadas (`hsm.css` e `hsm.js`). O app não usa a marcação do protótipo: é Next.js 15 com Tailwind 4, sem componente de base, com cerca de 20 mapas de cor de selo espalhados e três paletas convivendo (tokens do `globals.css`, os hex da Demanda #1527 e a paleta crua do Tailwind). As camadas não entram; os componentes são refeitos com os valores do pacote (o caminho B do roteiro).

## Decisões

1. **Uma fonte de valores.** O `tokens.css` do pacote entra no front e o `@theme` do Tailwind aponta para ele. Componente usa token de papel (`--cor-acao`), nunca primitivo nem valor escrito. As regras (`PLATAFORMA.md`, `NUCLEO.md`) moram em `docs/design-system/`, sem os dados de demonstração e as capturas do pacote, que continuam no `hospital-arquivos` (ADR 0044).
2. **A cor do selo nasce no backend.** Uma função única devolve o nível do prazo (0 a 5) e o rótulo curto, contando dias úteis com os feriados do servidor; cada fila manda os dois campos e o front pinta pelo nível. A data do prazo de cada módulo não muda (o rito da Conduta, a [Tabela de prazos] da Ouvidoria): só o nível conta os dias úteis até ela. "Parado, aguardando alguém" (nível 3) é uma tabela situação para nível por fila, dentro da mesma função.
3. **Componentes base próprios** em `components/ui/` (botão, campo, selo de situação, etiqueta, gravidade, aviso, abas, avatar, linha de lista, tabela que vira cartão no celular), feitos à mão como o `Select` da ADR 0012, sem biblioteca. O selo recebe o nível, nunca a cor.
4. **Trava no CI.** Regra de ESLint contra classe de peso, `rounded-full` (fora o avatar) e cor escrita no `className`, inclusive em template literal, com lista de exceções que só encolhe.
5. **Teste afirma significado, não cor**: `data-nivel` no selo e `data-etapa` no cabeçalho de grupo.
6. **Pontos de quebra 490, 768 e 1040 px** para todos desde a primeira fatia.
7. **Ordem.** Tokens, estrutura da tela e componentes base valem para o app inteiro; listas, regra de dado, celular e os pontos que só o código resolve vêm módulo a módulo.
8. **Emenda da ADR 0080.** A caixa alta continua só na exibição e por tipo de elemento; a lista passa a ser a do design system (título, subtítulo, botão, aba, rótulo, cabeçalho de tabela, selo, item de menu), com entreletra de 0,05em. Nenhum negrito em lugar nenhum: todo `--font-weight-*` vale 400 e `<strong>` também.
9. **Escopo**: as telas. PDF e e-mail seguem o `NUCLEO.md` só se o diretor abrir outro card.

## Resposta do diretor (01/12/2026)

10. **Sem homologação separada para o diretor, com a conferência do Lucas antes de produção.** O diretor confere no app de sempre, sem chave por pessoa e sem endereço na Vercel. Lucas decidiu (01/12/2026, no fatiamento) segurar o visual novo até conferir no localhost: uma chave por ambiente (`NEXT_PUBLIC_VISUAL_NOVO`) liga `data-visual="hsm"` no `<html>` e o hook `useVisualNovo`. Todo o código entra na `main` pelo fluxo normal, desligado em produção e ligado no `docker-compose.yml` local. A virada é em três tempos: as cores escritas à mão viram token com o mesmo valor; os tokens novos passam a valer sob o atributo; depois vêm estrutura e módulos, que leem o hook. Com o ok do Lucas, a variável vai para `1` em produção, para todos de uma vez, e uma fatia final tira a chave e o caminho antigo. Rejeitadas: branch de integração (a subida só mergeia na `main` e a ADR 0022 já a recusou) e parada humana em cada PR visível.
11. **Kanban de Pendências e Quadro da Tecnologia continuam em colunas** (a ADR 0090 vale). Abaixo de 768 px o Kanban vira lista, como o Quadro já faz abaixo de 1280 px: nenhuma tela rola de lado no celular. A tela de Pendências fica em lista.

## Rejeitado

- **Caminho A, levar `hsm.css` e `hsm.js`.** Os seletores são os do protótipo e não existem no app.
- **Cada tela calcular a cor pela data do prazo.** O dia útil depende dos feriados, que só o servidor tem, e a mesma Pendência teria cores diferentes no Início e na lista.
- **Biblioteca de componentes (shadcn, Radix).** A ADR 0012 já a rejeitou; o padrão feito à mão existe.
- **Converter os prazos dos módulos para dias úteis.** O diretor pediu a cor pelo prazo, não prazo novo.

## Consequências

- O verbete [Semáforo de prazo] do `CONTEXT.md` muda de lugar: o prazo vai para o selo cheio e a gravidade para etiqueta clara ou letra. A separação da RN-71 entre "é grave?" e "está atrasado?" continua.
- 32 arquivos de teste que afirmam classe CSS são reescritos na fatia do módulo de cada um.
- Os 120 prints do manual são refeitos numa fatia depois da virada para todos.
- O azul `#282760`, escrito 97 vezes, vira token; o teste de identidade (`app/identidade.test.tsx`) passa a conferir o `#252158` do design system.
