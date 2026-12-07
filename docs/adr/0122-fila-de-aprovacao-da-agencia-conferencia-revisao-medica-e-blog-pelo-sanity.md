---
status: accepted
---

# Fila de aprovação da agência: conferência por IA, revisão médica pela Minha Fila e blog pelo Sanity

Decisão do Pedro (03/12/2026, grilling da Fila de aprovação e publicação da agência digital, #2480, filha da #2477, três rodadas). O diretor já tinha decidido que nada sai sem aprovação humana, que todo conteúdo passa pelas regras do CFM e, se clínico, por médico revisor, e que a peça aprovada sai sozinha, "para ninguém copiar e colar". Esta ADR fixa como, com o que se apurou do [Site] (repositório `lucassampaioc1/site-hospital-new`, lido em 03/12/2026) e da documentação do Instagram.

## Fatos que pesaram

- O blog do Site lê os 157 posts de um arquivo no código; post novo exige commit e build. O Sanity (Studio em `/studio`, modelo de post com autor e CRM, script de migração, aviso de revalidação) existe, mas as páginas não o leem e ninguém o usa desde junho de 2026.
- A API do Instagram publica imagem, carrossel (até 20 itens), Reels e story, mas não agenda, não põe figurinha de link no story e exige a mídia numa URL pública no momento da publicação.
- Link em legenda de post do Instagram não é clicável; o único link de um post de feed é o da bio.

## Decisões

1. **A Fila nasce antes da agência.** Nesta fase a [Peça] é cadastrada à mão na Central (texto, imagem, vídeo já editado fora do app); quando a agência chegar, o agente é só mais um autor.
2. **Conferência por IA em toda peça, ao enviar para aprovação.** Pela Resolução CFM 2.336/2023, sem ser mais rígida; cada ponto ok, atenção ou vedado, com trecho e artigo. Roda porque alguém clicou e custa centavos por peça, dentro da ADR 0082. Vedado trava o envio, com liberação do Super admin por justificativa escrita e registrada; a IA não tem a palavra final.
3. **Pessoa identificável só com termo.** Imagem e vídeo exigem a declaração; com sim, a aprovação pede o termo anexado. Rejeitado: detectar rosto por IA.
4. **Revisão médica pela Minha Fila.** A conferência marca a peça clínica; o Super admin escolhe o [Médico revisor] (sem escolha, o diretor). A revisão é uma fonte nova da Minha Fila (ADR 0104), com prazo de dois dias úteis antes da data, numa tela só com a peça. O médico não vê a Central (ADR 0058 intacta).
5. **Aprovar um período aprova só o que está pronto.** Peça sem conferência, sem revisão ou com vedado não liberado fica na Fila com o motivo. Recusa guarda o motivo para a Efetividade.
6. **Peça nunca vai ao ar sem aprovação.** O que acontece quando a data passa sem aprovação é pergunta ao diretor; a proposta é voltar à Fila com data nova sugerida, com aviso na véspera.
7. **O app publica na hora marcada.** Job sem IA. A [Pausa geral] segura tudo até alguém soltar. Falha de publicação e chave recusada viram aviso na Visão Geral e item na Minha Fila do Super admin, sem e-mail (ADR 0117).
8. **Chave do Instagram sem validade**, de usuário do sistema do gerenciador de negócios do hospital, guardada só no Coolify. Custo aceito: se vazar, vale até alguém revogar à mão.
9. **Story com link vira instrução para uma pessoa.** O app publica o story sem link; o que precisa de link sai como tarefa com a arte, o [Link com origem] e o horário.
10. **Blog pelo Sanity, com a Fila como única porta.** O Site passa a ler o blog do Sanity, com os 157 posts migrados. A peça de blog aprovada vira rascunho no Sanity, com o botão "Abrir no Sanity" para conferir a diagramação, e o app publica na data se ninguém publicar antes. O menu da Central ganha o atalho "Blog" para o Sanity. Até o Site mudar, a peça de blog aprovada fica pronta aguardando o blog, e o Instagram não espera.
11. **[Página de links] para a bio.** O Site ganha a página para onde a bio aponta, mantida pelo app via Sanity, com as peças recentes, cada uma com o próprio link e a [Frase de origem].
12. **A revisão passa sozinha para o diretor em dois casos** (Pedro, 06/12/2026, no protótipo). Peça clínica sem revisor escolhido 1 dia útil depois da conferência, e revisão sem resposta até o prazo (dois dias úteis antes da data), vão para a Minha Fila do diretor, que é médico.
13. **Texto de peça clínica que muda volta ao médico revisor** (Pedro, 06/12/2026, no protótipo). Quando o médico pede correção, a IA corrige só o trecho apontado com a nota dele, confere de novo e devolve ao mesmo médico, que vê o trecho corrigido em destaque. Quando o Super admin pede ajuste ou mais capricho numa peça clínica já revisada, a revisão deixa de valer e o texto novo volta ao médico antes da aprovação final. Rejeitado: a correção ir direto para a aprovação final, sem o médico ver o que a IA fez com a nota.
14. **A IA corrige sozinha o que a conferência aponta na peça dela** (Pedro, 06/12/2026, no protótipo). A IA já escreve com as regras do CFM; a conferência continua como segunda leitura, independente. Em peça feita pela IA, cada ponto de atenção ou vedado volta à própria IA, que reescreve o trecho e confere de novo, uma vez, antes de a peça chegar à Fila. A peça chega com "a IA corrigiu 1 trecho", mostrando o antes e o depois; só o que a correção não resolveu, ou o que depende da realidade do hospital, chega como atenção ou vedado. Peça feita por gente não é reescrita: o ponto volta para quem fez. Rejeitado: a conferência só no texto que a IA recebe, que deixa a peça feita à mão sem conferência e a peça da IA sem segunda leitura.
15. **O app escolhe o médico revisor pela área** (Pedro, 06/12/2026, no protótipo). A conferência marca a área da peça clínica (obstetrícia, pediatria, laboratório) e o app manda a revisão ao revisor cadastrado para ela, sem esperar ninguém; o Super admin só troca se quiser. Área sem revisor vai ao diretor. Emenda a decisão 4: o Super admin deixa de escolher, e a espera de 1 dia útil da decisão 12 some; vale o prazo do médico.
16. **Publicação que falha tenta de novo sozinha** (Pedro, 06/12/2026, no protótipo). O app tenta mais algumas vezes nos minutos seguintes; só avisa o Super admin, na Fila, na Visão Geral e na Minha Fila, se continuar falhando, com o motivo.
17. **Peça que passou da data é remanejada pela IA** (Pedro, 06/12/2026, no protótipo; trocou a primeira versão, em que o app só sugeria a vaga). Quando a data de uma [Peça] passa sem aprovação, a IA a leva sozinha para a próxima vaga livre do calendário e avisa na peça de onde ela veio. A aprovação continua humana: a peça remanejada espera o Super admin como qualquer outra, entra no aprovar a semana ou o mês, e ele pode arrastá-la para outro dia. Rejeitado: deixar a peça parada como "passou da data" até alguém decidir, que só acumula trabalho para o Super admin.

## Rejeitado

- **Escrever o blog direto no Sanity, fora da Fila.** Pula a conferência e a revisão médica que o diretor decidiu, e volta o copiar e colar.
- **O blog morar no app, com o Site lendo de um endereço público novo.** Um sistema a menos, mas o blog cairia junto com o app, que sobe várias vezes por dia, e o app ganharia uma porta pública a mais.
- **Médico revisor como Super admin.** Daria a Central inteira a quem só precisa ler uma peça.
- **Conferência só no texto que o agente recebe.** A peça feita à mão ficaria sem conferência.

## Consequências

- O card humano do Site (Medição, ADR 0119) cresce: ler o blog do Sanity, migrar os posts, ligar a revalidação, criar a chave de escrita do app e a Página de links.
- O #2478 recebe a chave sem validade do Instagram e a chave de escrita do Sanity.
