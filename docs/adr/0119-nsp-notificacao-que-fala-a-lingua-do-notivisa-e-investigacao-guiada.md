---
status: accepted
amends: 0087, 0095, 0097, 0107
---

# Núcleo de Segurança do Paciente: notificação que já fala a língua do Notivisa e investigação guiada

Decisão do diretor no grill de 03/12/2026, depois da reunião com a gerente de enfermagem e Presidente do Núcleo. Antes do grill foram mapeados, na tela, o formulário do EpiMed (o sistema de referência) e o formulário de incidentes do Núcleo no Notivisa 2.21.6, na conta do Núcleo. O formulário público não trazia o mínimo para a Presidência triar e designar, a ponte da Ouvidoria perdia o paciente e trocava a data do ocorrido sem avisar, e a Presidência teria de traduzir cada caso para o Notivisa na hora de digitar. Não existe importação, lote nem API para o formulário do Núcleo no Notivisa (a importação do Notivisa 1.0 é de produtos, sem layout publicado, e a página dá erro no servidor da Anvisa); existe só a exportação em XLS, CSV ou XML.

## Decisões

1. **A notificação tem dados mínimos.** O que aconteceu, o setor da ocorrência, a data e o plantão, o paciente identificável (ou "não envolveu paciente") e até onde chegou, com a gravidade. No QR e no link são obrigatórios. No caso da Ouvidoria, o ouvidor os vê ao confirmar o envio, completa o que souber e marca "o manifestante não informou" no que faltar; o envio nunca trava, e nenhum dado é preenchido em silêncio (acaba a data de abertura no lugar da data do ocorrido).

2. **O paciente vai num campo próprio.** Pergunta obrigatória "O incidente envolveu um paciente?" e, no Sim, pelo menos um entre nome, leito ou atendimento, fora do relato. Veem a Presidência, quem investiga e o Acesso pleno; nunca vai ao agente nem ao Notivisa; vale também na notificação anônima. A ponte da Ouvidoria passa a levar o Paciente do caso, como o glossário já previa.

3. **A trilha do QR é fixa e não chama o agente (emenda a decisão 5 da ADR 0095 no que toca a quem notifica).** Quem notifica é quem trabalha no hospital, a maioria da enfermagem. Botões do dia a dia, cada um ligado a um tipo do Notivisa ou a um destino; de duas a três perguntas de detalhe só daquele botão, com as opções do Notivisa e "Não sei"; relato curto; paciente; data, plantão e hora já preenchidos; até onde chegou e o que foi feito na hora. Guarda o que só existe no momento (estava sozinho, grade levantada). Opção que já é never event acende o alerta das 72 horas no envio. O agente roda depois, por trás, só para a triagem. QR único para o hospital, nas telas dos computadores assistenciais.

4. **A pergunta de esclarecimento vai a quem investiga, nunca a quem notificou (emenda a decisão 11 da ADR 0107).** Ninguém volta para responder, sobretudo no anonimato. Vale para o QR e para a Ouvidoria.

5. **O agente do Núcleo classifica só na língua do Notivisa (emenda a ADR 0095, Anexo B).** Tipo entre os 22 do formulário do Núcleo, sublista com as opções exatas, grau de dano e sistema de destino. As 19 categorias próprias saem. O teste de aceite de 144 casos (decisão 9 da ADR 0107) roda de novo, com meta para o tipo do Notivisa. O never event marcado como possível conta as 72 horas, provisoriamente, até a Presidência confirmar ou descartar com motivo.

6. **A notificação externa sai pela Ficha do Notivisa.** Fila "A notificar na Anvisa" por prazo legal; cada caso com as seções e perguntas do formulário do Núcleo, na mesma ordem e com as mesmas palavras, opção exata a escolher, o que marcar e Copiar no texto. Campo que falta aparece marcado com quem deve trazê-lo. A Presidência cola o número do Notivisa; na faixa A, o caso volta com as seções 5 a 10. As 72 horas não esperam a investigação.

7. **Medicamento, infecção e transfusão saem por encaminhamento ao setor que notifica.** Farmácia (VigiMed), CCIH e Agência Transfusional, pelo titular vigente no cadastro de Responsável do setor. E-mail na hora, ok com login e com o número do sistema de destino, cobrança na escada da Ouvidoria, status na fila da Presidência. A Presidência só notifica no formulário do Núcleo.

8. **A investigação é designada pela faixa.** C, D e E: o titular vigente do setor da ocorrência (substituto quando o titular foi citado), que a Presidência confirma ou troca. A e B: uma pessoa só, sem time, entre a Presidência, a diretora médica e o diretor técnico; quem foi citado ou é chefia direta dos citados fica de fora, e o titular do setor colabora sem concluir. A designação trava sem setor, data e paciente (ou "não envolveu paciente"). A diretora médica ganha uma marca no cadastro, como o Responsável técnico (ADR 0112). A seção 13 da base de conhecimento sai do "time de três a quatro" e do "trio investigador".

9. **A investigação abre só com login, e a cobrança é a da Ouvidoria.** O e-mail só avisa. Quem ainda não tem login recebe acesso antes da designação. Vencido o prazo interno: titular, substituto, gestor, Presidência e Diretoria Executiva.

10. **O retorno vem em camadas, guiado pelo agente.** Em todo caso: paciente tirado do prontuário, confirmação do tipo e da sublista, o bloco do tipo (escala de risco de queda, Braden e estágio, grau de flebite) e os fatores contribuintes com a ação imediata; seções 5 a 10 completas na faixa A ou a pedido da Presidência. Na designação, o agente entrega o roteiro (o que apurar, o que reunir, a primeira cronologia, os fatores a investigar), pelo Protocolo de Londres. Ao concluir, a revisão do agente é obrigatória, com critérios escritos (ponto sem resposta, característica vaga, fator sem trecho, dano moderado ou maior sem ação forte ou intermediária, ação dirigida a uma pessoa); achando insuficiente, a pessoa corrige ou conclui assim mesmo, e a Presidência pode devolver uma vez. Agente fora do ar não trava. Teste de aceite próprio antes de publicar.

11. **O mesmo incidente conta uma vez.** O app aponta as notificações parecidas e a Presidência vincula: um caso principal, uma investigação, uma notificação externa, uma contagem nos indicadores, e os relatos somados.

12. **O agente da Ouvidoria aponta conduta grave ao Canal com régua rígida (emenda a ADR 0087 e a decisão 14 da ADR 0097).** Só com fato concreto, profissional identificável pela função e conduta de uma lista fechada, sempre com o trecho literal; na dúvida, não aponta, o inverso da triagem do próprio Canal. O ouvidor confirma ou descarta, o botão manual continua, e o alerta só existe com o Canal aberto. Descarte acima de um em cada três pede recalibração. O teste de aceite traz casos-armadilha (grosseria, demora, palavra forte sem fato).

## Alternativas descartadas

- **Copiar o formulário do EpiMed para o QR**: feito para quem já classifica; afasta quem notifica e baixa o volume.
- **O agente perguntar na trilha, antes da tela final**: segundos de espera, dependência de internet e de cota, por perguntas que o prontuário responde melhor.
- **Manter as categorias próprias e traduzir por tabela**: medicamento, sangue, infecção, equipamento e estrutura não têm tipo no formulário do Núcleo; a tradução erraria justo nesses casos.
- **Time de três a quatro investigadores em todo caso grave**: recomendação técnica do caderno da Anvisa, não exigência legal; o diretor preferiu uma pessoa sênior, com o setor colaborando e a trava de impedimento.
- **Link sem senha para a investigação**: expõe paciente identificado e dado clínico; a ADR 0107 já tinha tirado o relato das páginas por token do Núcleo.
- **Cartaz de QR por setor**: o QR do Núcleo fica nas telas dos computadores, não em cartaz.

## Consequências

- Mudam dois prompts em produção (o do Núcleo e o da Ouvidoria), cada um com teste de aceite rodado à mão antes de publicar, e nasce um terceiro (o roteiro e a revisão da investigação).
- O hospital precisa ter titular vigente na Farmácia, na CCIH e na Agência Transfusional, login para quem investiga, a coordenação da Farmácia com acesso ao VigiMed e a diretora médica marcada no cadastro.
- A tabela que liga botões e opções ao texto do Notivisa passa a ser mantida quando a Anvisa mudar o formulário.
