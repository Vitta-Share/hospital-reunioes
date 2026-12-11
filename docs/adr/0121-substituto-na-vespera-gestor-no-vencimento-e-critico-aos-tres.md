---
status: accepted
amends: 0034
---

# Substituto na véspera, gestor no vencimento e crítico direto aos três responsáveis

Decisão do diretor (01/12/2026), validada na conversa que originou a issue #2366 e registrada na issue #2368. Até aqui o substituto só era avisado quando o prazo da área já tinha vencido, e o gestor só um dia útil depois do estouro. No caso crítico o acionamento ia só ao titular. A escada nova avisa mais cedo quem está fora da primeira linha. Emenda as decisões 5 e 7 da ADR 0034.

O pedido original era avisar o substituto 48 horas antes do vencimento. A escada anda em dias úteis: no caso alto o prazo da área é de 2 dias úteis e no crítico de 4 horas úteis, então o aviso de 48 horas cairia no próprio acionamento e não sairia. A véspera (um dia útil antes) já existia e funciona no médio e no alto, e foi ela que ganhou o substituto.

## Decisões

1. **Casos médio e alto.** Emenda a decisão 7 da ADR 0034.

   | Momento | Titular | Substituto | Gestor da área | Diretoria Executiva |
   |---|---|---|---|---|
   | Acionamento | sim, com o link | | | |
   | Véspera (1 dia útil antes) | sim | sim (novo) | | |
   | Vencimento | sim | sim | sim (novo, a única notificação dele) | |
   | +24h úteis | | | deixa de receber aqui | |
   | +48h úteis | | | | sim, como antes |

   Setor sem gestor cadastrado: o alerta à Diretoria sai no vencimento, e não mais em +24h úteis. O caso baixo não tem prazo da área e não entra na escada.

2. **Caso crítico: titular, substituto e gestor na hora.** Emenda a decisão 5 da ADR 0034.

   | Momento | Titular | Substituto | Gestor da área | Diretoria Executiva |
   |---|---|---|---|---|
   | Acionamento (validação) | sim | sim (novo) | sim (novo) | sim, como antes (`critico_imediato`) |
   | Vencimento (4 horas úteis) | sim | sim | sim | |
   | +48h úteis | | | | sim |

   O acionamento do crítico vai a titular, substituto e gestor vigentes com e-mail, cada um com o próprio link. O mesmo e-mail em dois papéis recebe um envio só. O e-mail sai fora do horário comercial, como todo e-mail do crítico. Não há resposta dupla: a primeira resposta, pelo link ou pelo app, consome os links vivos do caso (ADR 0099, decisão 6). Setor sem titular continua sendo acionado pelo gestor, com o alerta de setor sem titular à Diretoria.

3. **Sem migration.** O degrau de +24h úteis sai da escada, e o carimbo dele (`escalonado_gestor_em`) fica no banco como histórico. A cobrança do vencimento lê esse carimbo: o caso que o degrau antigo já levou ao gestor (ou à Diretoria, no setor sem gestor) não recebe o mesmo aviso de novo na subida. A prorrogação, a devolução e o reacionamento continuam zerando o carimbo, para o prazo novo cobrar o gestor no vencimento novo.

## Por que é surpreendente

- O gestor passa a ser cobrado mais cedo, no estouro, e deixa de ter um degrau só dele.
- Cadastrar gestor deixa de destravar caso parado na escada por falta de destinatário; quem destrava agora é titular, substituto ou o perfil de Diretoria Executiva.
- Passado o vencimento, a única saída da escada é a Diretoria: setor completo com Diretoria vazia trava em +48h úteis e o admin técnico é avisado.

## Alternativas descartadas

- **Aviso de 48 horas antes do vencimento.** Só sairia no caso médio; no alto e no crítico cairia no próprio acionamento.
- **Incluir o caso alto no acionamento direto aos três.** Decisão em aberto do diretor; o alto fica coberto pela véspera com o substituto e pelo gestor no vencimento.
- **Migration para um carimbo novo do gestor no vencimento.** O carimbo da cobrança (`prazo_rompido_em`) já cobre os três de uma vez.

## Consequências

- Mais um e-mail por caso médio ou alto (o substituto na véspera) e mais dois por crítico, pequeno perto da cota da ADR 0117.
- O alerta de setor sem gestor (`alerta_cadastro_setor`) muda de texto: fala da cobrança do vencimento, e não mais da de 24 horas úteis.
- O e-mail só chega a quem tem o endereço certo no cadastro: a correção do cadastro pelo ouvidor (issue #2366) vem antes.
