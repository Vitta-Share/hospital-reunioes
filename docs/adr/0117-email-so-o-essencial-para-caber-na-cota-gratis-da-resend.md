---
status: accepted
amends: 0098
---

# E-mail só o essencial, para caber na cota grátis da Resend

Decisão do Pedro (30/11/2026, no terminal). O plano grátis da Resend permite 100 e-mails por dia, contando cada destinatário e também cada e-mail recebido (o endereço da Ouvidoria recebe pela Resend). Nos 28 dias até 30/11/2026 saíram 1.008 e-mails, uns 36 por dia, mas quatro dias passaram de 100: 12/11 (108 com os recebidos), 23/11 (93), 26/11 (107) e 30/11 (101). O que estoura a cota são as rajadas: o e-mail de segunda (56 de uma vez às 8h), o convite seguido do lembrete de 24h para a mesma reunião (35 mais 35 em 26/11) e os avisos da Tecnologia que repetem o sino. O e-mail recusado pela cota não volta: a Resend responde 429 e não tenta de novo.

## Decisões

1. **O e-mail de segunda fica pausado.** Sai do agendamento; o código e os testes do envio ficam, e religar é voltar o `add_job` (comentário no `scheduler.py`). Emenda as decisões 8 e 10 da ADR 0098: a fotografia da semana continua, e o link pessoal de quem nunca entrou deixa de ser emitido. Quem tem um link válido usa até vencer (14 dias). Depois disso, a pessoa entra no app com o próprio e-mail; o link vencido diz isso, e não promete mais um link novo toda semana.
2. **Os avisos da Tecnologia ficam só no sino.** "Entrou no ar", "Demonstração pronta" e o lembrete da Pergunta aberta há 3 dias deixam de ir por e-mail; o aviso no sino não muda. O `tecnologia_email.py` e os dois templates saem. O diretor já age pelo GitHub (ADR 0113), que avisa por conta própria.
3. **Sem lembrete de 24h para a reunião criada a menos de 36h do início.** O convite acabou de chegar. A reunião criada antes disso segue com o lembrete.
4. **O resto fica.** Ouvidoria, Núcleo de Segurança do Paciente, Canal de Conduta, convites, aceite, POP, relatórios e senha continuam como estão: são prazo legal, assinatura ou acesso.

## Rejeitado

- **Plano Pro da Resend** (sem limite diário). Resolve na hora, mas o Pedro preferiu enxugar o que não é essencial.
- **Espalhar o e-mail de segunda pela semana.** Mantém o volume semanal; o Pedro preferiu tirar.
- **Trava de cota no app** (contador diário com prioridade). Fica para depois, se os cortes não bastarem.

## Consequências

- O pico do dia cai para perto de 60 na segunda e de 70 no dia de reunião grande criada na véspera.
- O colaborador que nunca entrou no app perde o caminho sem senha para atualizar as próprias Pendências quando o último link vencer.
- O texto de ajuda do assistente (Reuniões e Tecnologia) e o verbete E-mail de segunda do `CONTEXT.md` dizem a pausa.
