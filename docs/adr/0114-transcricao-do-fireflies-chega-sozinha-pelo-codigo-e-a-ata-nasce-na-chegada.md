---
status: accepted
amends: 0082
amended_by: 0115, 0127
---

# A Transcrição do Fireflies chega sozinha pelo Código da gravação, e a Ata nasce na chegada

Decisão do diretor no grill de 25/11/2026 (três rodadas), sobre a integração com o Fireflies em Reuniões e no Núcleo de Segurança do Paciente. Emenda a decisão 1 da ADR 0082. O Pedro aceitou no grill técnico de 09/12/2026, que somou as decisões técnicas abaixo.

## Decisões

1. **O destino vem só do Código da gravação.** O hospital tem uma conta única no Fireflies, com a senha dividida, por custo. O app não sabe quem gravou, então quem grava digita no título o código da Reunião agendada (letra do módulo e cinco números, o último conferindo os outros). A Transcrição entra sozinha só com código válido, Reunião agendada e a mesma data. O resto vai para a fila Transcrições sem destino, onde o app sugere a Reunião pelo horário e uma pessoa confirma. O app nunca adivinha.

2. **A Ata nasce sozinha quando a Transcrição entra na Reunião (exceção à decisão 1 da ADR 0082).** O gesto humano é encerrar a gravação com o código, ou puxar a Transcrição da fila. Cada gravação gera uma Ata só, então o custo tem teto, e o Facilitador continua revisando a Ata antes de ela sair para assinatura ou gerar Pendências.

3. **O Fireflies é só passagem.** O app apaga a gravação e a transcrição no Fireflies assim que guarda o texto, porque na conta única todo mundo que tem a senha ouve tudo. A exclusão automática do próprio Fireflies é do plano Enterprise e tem prazo mínimo de uma semana. A Transcrição parada na fila apaga com 15 dias, com aviso aos Facilitadores no sétimo.

4. **O Comitê de Conduta fica para um segundo card, com ADR própria.** Ele tem dois destinos (depoimento e reunião do Comitê), conteúdo cifrado e três regras da ADR 0097 em jogo: o protocolo aleatório, o arquivo que não sai por link e a transcrição crua que não vai ao fornecedor. Premissa do diretor para esse card: o app busca o áudio do depoimento no Fireflies e o guarda cifrado no módulo.

## Decisões técnicas (grill de 09/12/2026)

5. **Uma rota, resposta imediata.** `POST /api/webhooks/fireflies` aceita só o evento `meeting.transcribed` do Webhooks V2, confere o `X-Hub-Signature` (HMAC-SHA256 do corpo, comparado em bytes) com `FIREFLIES_WEBHOOK_SECRET`, responde 200 na hora e faz o resto em segundo plano. Sem o segredo configurado, recusa. O Fireflies espera 30 segundos e não tenta de novo quando a resposta passa disso.

6. **Um recibo por gravação.** A tabela `gravacoes_do_fireflies` guarda o `meeting_id` (único) e o estado (recebida, entregue, na fila, apagada, falhou). O reenvio e o `reprocessed_at` não geram segunda Ata: o teto da decisão 2 mora aqui.

7. **O código.** Coluna única na Reunião, sorteada ao agendar, com o dígito de conferência pelo Luhn, e preenchida nas Reuniões agendadas que ainda vão acontecer. A leitura do título aceita minúscula, espaço e hífen opcional. Casa quando o código existe, a letra é a do módulo da Reunião, a Reunião está agendada, a data é a mesma no fuso de São Paulo e a Reunião ainda não tem Transcrição. Se já tem, a gravação vai para a fila como segunda gravação.

8. **Só texto nas Reuniões.** A Transcrição se monta das frases do Fireflies, uma por linha, com o nome de quem fala, no formato do anexo manual. O app nunca pede o áudio de uma Reunião.

9. **A ordem.** O app grava a Transcrição no banco, apaga no Fireflies e só então gera a Ata. Se apagar falha, o recibo fica com o apagar pendente.

10. **Conferência periódica, sem IA.** A cada 15 minutos um job lê as gravações das últimas 26 horas pela API, faz entrar pelo mesmo caminho a que não tem recibo e tenta de novo o apagar pendente. O que entra pela conferência gera a Ata como o que entra pelo aviso, porque o gesto humano da decisão 2 é encerrar a gravação, venha o aviso por onde vier. Esta é a única porta por onde um job leva à IA com custo, e o recibo segura o teto.

11. **Avisos e log.** O e-mail "A Ata da reunião X está pronta para revisão" sai, um por Reunião, dentro da cota da ADR 0117. O aviso do sétimo dia da fila vai só no sino. O log leva só o `meeting_id` e o estado, nunca o título nem o texto.

12. **O que o Pedro faz na conta.** Na tela do Coolify, `FIREFLIES_API_KEY` e `FIREFLIES_WEBHOOK_SECRET`, como segredos. No Fireflies, o Webhook V2 do evento `meeting.transcribed` e o resumo por e-mail em "Only me". Antes de ligar, a confirmação do Fireflies de que apagar a transcrição apaga o áudio de vez.

## Alternativas consideradas

- **Uma conta do Fireflies por Facilitador**: rejeitada pelo custo das licenças. Daria o dono de cada gravação e separaria o que cada um vê.
- **O Facilitador toca em "Gerar Ata" depois que a Transcrição chega**: rejeitada. Somaria um passo sem proteger de nada que a revisão da Ata já não proteja.
- **Apagar no Fireflies só quando a Ata chega ao fim**: rejeitada. Daria para ouvir de novo na revisão, ao preço de deixar o áudio exposto na conta única por dias.
- **Ligar pela data e hora, sem código**: rejeitada como regra, mantida como sugestão na fila. Duas reuniões no mesmo horário cairiam uma na outra.
- **Falar o código no começo da gravação**: fora da primeira entrega. A transcrição de número falado erra com frequência.

## Consequências

- O código é dado novo da Reunião, e a fila é uma tabela nova: a entrega tem migration.
- Um código digitado errado que acerte o dígito de conferência e caia numa Reunião agendada no mesmo dia leva a Transcrição para a Reunião errada. A conferência e a data tornam isso raro, não impossível.
- Se apagar no Fireflies pela API não apagar o áudio, a decisão 3 não se cumpre: a confirmação com o Fireflies vem antes de a entrega subir.
- O anexo manual da Transcrição continua, como rede de segurança.
