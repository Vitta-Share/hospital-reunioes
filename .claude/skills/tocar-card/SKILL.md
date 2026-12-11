---
name: tocar-card
description: 'A sessão que o botão do card no PedroOS abre: olha o card e toca até o fim pelo caminho certo. Card cru é refinado pela /triage; issue pronta vai até produção pela /pegar-issue; PRD é fatiado pela /to-issues e vira sessões /onda-enxuta pela /montar-ondas-enxutas, que pergunta "Posso lançar?". Sintaxe `/tocar-card <N>`.'
---

# Tocar card

A porta de entrada do botão "Dá pra tocar" da árvore de cards do PedroOS. Uma sessão, um card, sem parar para perguntar (decisão do fluxo): o que precisar de uma pessoa vira `ready-for-human` com uma linha de motivo. A única parada de propósito é o "Posso lançar?" do PRD.

## 1. Ler o card

```bash
gh issue view <N> --json number,title,body,labels,state,assignees
gh api repos/{owner}/{repo}/issues/<N>/sub_issues --jq '[.[] | {number, state}]'
```

Leia também os comentários de autor `OWNER`, `MEMBER` ou `COLLABORATOR` (`## Triagem` e `## Decisão` valem como spec). Card fechado: diga que já fechou e termine.

O card é **PRD** quando o título começa com `PRD` ou quando ele tem sub-issues. O resto é **issue**.

## 2. Escolher o caminho

Siga o primeiro que casar:

1. **Em curso** (`in-progress`, ou PR aberto com `Closes #<N>`): outra sessão já toca. Diga qual (PR, branch) e termine, sem pegar de novo.
2. **Card cru** (`needs-triage`, `needs-info`, ou issue sem a seção "Critérios de aceite"): chame a Skill tool com `triage` para o card. Saiu `ready-for-agent`: volte ao passo 2. Saiu `ready-for-human` ou `needs-info`: termine com a linha de motivo.
3. **PRD sem fatias abertas**: chame a Skill tool com `to-issues` passando o PRD, sem esperar aprovação da lista (o "ok" do botão vale como aprovação). Depois siga para o caminho 4.
4. **PRD com fatias abertas**: chame a Skill tool com `montar-ondas-enxutas`, só com as fatias deste PRD. Ela monta as sessões e termina em "Posso lançar?". Com o "pode", lança a onda 1 de cada fila; dali em diante cada `/onda-enxuta` lança a onda seguinte sozinha quando os PRs dela ficam verdes.
5. **Issue `ready-for-agent`**: chame a Skill tool com `pegar-issue` e o número. Ela faz o claim, o `/tdd`, o `/subir` e a subida até produção; a sessão só para nas paradas da subida (migration, rollback, baixa).
6. **Issue `ready-for-human`**: conduza o passo a passo do card um passo por vez e faça o que dá para automatizar.
7. **Bloqueada** (bloqueio nativo aberto): diga o que trava e termine. Se a bloqueadora está pronta para tocar, diga o número dela.

## 3. Fim

Uma linha com o caminho escolhido e onde o card parou (PR e versão, issues criadas, sessões lançadas ou o motivo da baixa).
