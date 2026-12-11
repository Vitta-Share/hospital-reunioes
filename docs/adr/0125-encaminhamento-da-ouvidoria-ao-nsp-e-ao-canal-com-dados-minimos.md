---
status: accepted
amends: 0087, 0088, 0097, 0107
---

# Encaminhamento da Ouvidoria ao Núcleo e ao Canal de Conduta com Dados mínimos

Decisão do diretor no grill de 01/12/2026, sobre o card da Diretoria Executiva "Melhoria: encaminhamento da Ouvidoria ao NSP e ao Canal de Conduta com dados mínimos" (versão 1.0, de 01/12/2026). O card fica fora do repositório. Muitas manifestações chegavam ao Núcleo sem paciente, sem data, sem setor ou só com opinião, e a apuração não conseguia começar. Todo caso encaminhado é apurado: quem conclui se houve dano ou falta de conduta é a apuração, nunca a Ouvidoria nem o agente.

## Decisões

1. **Um botão Encaminhar para os dois destinos (emenda a decisão 4 da ADR 0088 e a decisão 14 da ADR 0097).** Em "Validar e acionar", o ouvidor decide Encaminhar ou Descartar para cada destino, o Núcleo e o Canal de Conduta, um ou os dois na mesma manifestação, com um protocolo só na Ouvidoria. Descartar pede motivo de uma linha. O envio manual, sem sugestão do agente, passa pela mesma conferência dos Dados mínimos.

2. **O agente da Ouvidoria passa a sugerir o Canal e a apontar o que falta (emenda a ADR 0087).** O agente avalia os dez casos de conduta grave do card e a lista do que fica na Ouvidoria (grosseria, cobrança sem pedido de vantagem, perda sem suspeita, discordância da conduta médica). A menção a assédio, discriminação, ameaça, violência, retaliação, fraude, desvio ou falsificação faz o agente sugerir o Canal mesmo que o tema principal seja outro. No alerta ao ouvidor vai a linha "Para encaminhar, faltam: [itens]". O agente nunca avalia dano, nunca diz se o relato é verdadeiro e nunca sugere punição.

3. **Os Dados mínimos são preenchidos pelo app, e o agente só diz o que o relato traz.** O agente lê o relato pseudonimizado (ADR 0034) e não vê nomes. O paciente, o nascimento, o número do atendimento, o setor e a data vêm dos campos da manifestação. O agente diz se o relato traz o fato concreto, a data ou o período e o profissional citado, por função, descrição ou marcador. O marcador volta a ser nome dentro do app. Nenhum nome vai à IA.

4. **Nunca trava.** Cada campo que falta aparece na janela COMPLETAR PARA ENCAMINHAR, uma vez só quando os dois destinos pedem o mesmo campo, e aceita "Não informado pelo manifestante" com motivo de uma linha. O destino recebe os dados, o relato integral e a lista do que ficou como não informado.

5. **A urgência usa a régua que já existe.** No Núcleo, o botão "Encaminhar agora e completar depois" aparece no caso crítico, e o agente passa a marcar crítico também no relato de morte, internação em CTI, cirurgia não planejada ou sequela. O aviso imediato ao Núcleo é o da ADR 0088 (decisão 8). No Canal, o botão aparece com o risco imediato (assédio sexual, ameaça ou violência com a pessoa ainda exposta), e a Coordenação do Comitê recebe na hora um aviso sem protocolo, nome ou trecho do relato.

6. **O Núcleo recebe o paciente, mesmo quando é ele quem manifesta (emenda a decisão 7 da ADR 0107).** A notificação de origem Ouvidoria passa a levar o paciente (nome e nascimento, ou o número do atendimento), como o link da Fase 1 já mostrava até no sigilo reforçado (ADR 0088, decisão 5). O contato de quem manifestou continua não indo.

7. **O Canal recebe o nome e o contato só com o aceite (emenda a decisão 14 da ADR 0097).** O ouvidor pergunta se a pessoa aceita ser procurada pelo Comitê. Com "Sim", o nome e o contato vão ao caso, cifrados como o resto do Canal. Com "Não", ou na manifestação anônima, em que a pergunta nem aparece, a identidade fica só na Ouvidoria.

8. **O Comitê pede complemento pela Ouvidoria, e o ouvidor continua fora do caso.** "Pedir complemento via Ouvidoria" vira pendência do ouvidor. Ele vê só o texto da pergunta, na manifestação. O e-mail avisa sem trazer o texto, e a resposta volta cifrada ao caso.

9. **A pendência do ouvidor tem prazo.** O campo deixado para depois e o pedido de complemento do Comitê aparecem na manifestação e no Início do ouvidor, com prazo de 2 dias úteis. Ao preencher, o dado chega sozinho ao caso do destino.

10. **A manifestação segue independente.** Encaminhar não encerra nem bloqueia a manifestação, que ganha o selo do destino ("Em análise pelo NSP" ou "Encaminhado ao Canal de Conduta"). A resposta ao paciente não menciona a apuração.

11. **Sem retroatividade.** Só os encaminhamentos feitos depois da entrega passam pelos Dados mínimos.

## Alternativas consideradas

- **Mandar o relato com os nomes ao agente, para ele extrair paciente e profissional**: rejeitada. Abriria uma exceção à pseudonimização da ADR 0034, e o app já tem os campos estruturados.
- **Só o número do atendimento ao Núcleo, nunca o nome**: rejeitada. O Núcleo investiga o paciente no prontuário, e o nome com o nascimento já ia na Fase 1.
- **O caso do Canal sempre sem nome**: rejeitada. Com o consentimento explícito, o Comitê ganha quem viu o fato para ouvir.
- **Uma marca de urgência nova ao lado da gravidade crítico**: rejeitada. Duas réguas de urgência confundiriam o ouvidor.
- **O ouvidor lendo o caso do Canal para responder o complemento**: rejeitada. Furaria o portão único da ADR 0097 (decisão 4).

## Consequências

- O caso do Canal passa a poder guardar a identidade de quem manifestou. O aviso de privacidade do hospital precisa dizer isso.
- A notificação do Núcleo ganha os campos do paciente e a lista do que ficou como não informado, o que pede migration.
- O prompt do agente da Ouvidoria muda. O teste de aceite dos dez casos e das quatro exclusões segue o formato da ADR 0097 (decisão 15): comando manual, fora do CI.
