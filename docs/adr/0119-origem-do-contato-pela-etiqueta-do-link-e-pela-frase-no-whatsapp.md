---
status: accepted
---

# Origem do contato pela etiqueta do link e pela frase no WhatsApp

Decisão do Pedro (03/12/2026, grilling da Medição da agência digital, #2479, filha da #2477). A agência digital precisa saber qual peça trouxe cada contato, do clique no [Site] até a conversa no WhatsApp, onde a [Ana] atende. O ciclo atravessa três produtos: este app, o Site (outro repositório) e a Ana (Vitta-Share/programa-ana#110).

## Decisões

1. **Só o app gera o link de uma peça.** O [Link com origem] sai com a etiqueta no padrão fixo (origem, forma e o nome da peça terminando em ano e mês, por exemplo `instagram`, `post`, `parto-humanizado-2026-12`), sempre sozinho, na publicação: em toda peça que o app publica e na [Página de links] da bio. Não há botão para gerar link (Pedro, 06/12/2026, no protótipo): a bio já sai pela Página de links, anúncio pago não passa pela Central e post feito à mão só existe antes da agência rodar. Etiqueta escrita à mão vira duas origens diferentes por uma letra.
2. **A Central lê a origem da GA4, sem tabela própria.** Os [Contatos por origem] são o evento de contato do Site contado pela origem da visita e pela etiqueta (as dimensões de sessão da GA4, nunca as de atribuição, que não combinam com contagem de evento). O link gerado não é guardado: a Central lista as etiquetas que a GA4 devolve, e o cadastro de peças, quando nascer, adota a etiqueta.
3. **Dentro do WhatsApp, a origem viaja de dois jeitos.** No anúncio que abre o WhatsApp, vale o bilhete da Meta (o `referral` do webhook, com o anúncio e o identificador do clique), que o paciente não vê nem apaga. Fora do anúncio, a Meta não oferece origem nenhuma além do texto pré-preenchido, e o texto é uma [Frase de origem] natural, num molde fixo com o título da peça, que a Ana reconhece mesmo com uma palavra trocada.
4. **A origem do contato tem quatro estados honestos**: confirmada (bilhete da Meta), declarada (frase), provável (um clique no Site com aquela origem minutos antes, quando a frase sumiu) e não identificada. Provável nunca é mostrada como confirmada.

## Rejeitado

- **Etiqueta técnica ou código curto no fim do texto.** Parece erro para o paciente, que apaga; o código ainda exigiria uma tabela de tradução.
- **Link curto oficial do WhatsApp (`wa.me/message/...`) por peça.** A Meta não informa qual link abriu a conversa e não guarda esse dado; a origem continuaria só no texto.
- **O Site pedir o telefone e o hospital iniciar a conversa.** Origem à prova de edição, mas exige autorização no formulário, mensagem paga com modelo aprovado e um passo a mais para quem só queria falar.
- **Botão "Gerar link" na Central** (Pedro, 06/12/2026). Fazia o Super admin copiar e colar o link de cada post, para casos que o app já cobre sozinho.
- **Cada lado inventar o seu formato.** O app, o Site e a Ana precisam do mesmo contrato, ou o ciclo não fecha.

## Consequências

- O Site muda em três pontos (o botão de agendar avisa a GA4, a etiqueta chega até o clique de contato e o botão do WhatsApp leva a frase), num card humano para quem cuida dele, com o teste de que a etiqueta sobrevive ao redirecionamento do Instagram. O Site já tem a rota `/wa` com uma frase por página e o evento `wa_click`; falta a rota guardar a etiqueta e pôr o título da peça na frase. Post de feed do Instagram só chega ao contato pela Página de links da bio (ADR 0122).
- A Ana precisa guardar o `referral` da Meta; o intermediário que recebe as mensagens pode descartá-lo, e isso se confere no card dela.
