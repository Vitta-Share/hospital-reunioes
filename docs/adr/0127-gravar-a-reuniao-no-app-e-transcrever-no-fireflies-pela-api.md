---
status: proposed
amends: 0114, 0115
---

# Gravar a reunião no próprio app e transcrever no Fireflies pela API

Decisão do diretor no grill de 11/12/2026 (três rodadas), depois de uma pesquisa na documentação oficial do Fireflies. Emenda as decisões 1, 3 e 8 da ADR 0114 e as decisões 1, 3 e 9 da ADR 0115. Fica `proposed` até o grill técnico do Pedro, que soma as decisões técnicas.

## Contexto

Hoje quem grava sai do app: abre o Fireflies, grava, digita o Código da gravação no título e encerra. No Capture do Fireflies o título não aparece antes de gravar, e o código esquecido leva a Transcrição para a fila. A API do Fireflies tem o `uploadAudio`: recebe o áudio por um link https (público com prazo curto, ou com token no `download_auth`), em mp3, mp4, wav, m4a ou ogg, até 200 MB, no plano Pro ou acima. Aceita um `client_reference_id`, que volta no aviso de transcrição pronta, e um `meeting_date`. Com isso o app grava, manda e sabe de qual Reunião é a Transcrição sem código.

## Decisões

1. **Botão Gravar no app, em Reuniões, no Núcleo e no Comitê de Conduta.** A tela da Reunião (e do depoimento e da reunião do Comitê) ganha um botão que grava o áudio no navegador, no computador e no celular. Ao encerrar, o app manda o áudio ao Fireflies pelo `uploadAudio`, com o identificador do destino no `client_reference_id`. O destino vem dele, não do título (emenda a decisão 1 da ADR 0114).

2. **O código continua como reserva.** O cartão Gravar no Fireflies, o lembrete com o código e a fila Transcrições sem destino ficam para a reunião gravada fora do app: a reunião online com o robô do Fireflies, ou a gravação feita no aplicativo do Fireflies.

3. **Quem grava.** Nas Reuniões e no Núcleo, só o Facilitador da Reunião. No Comitê, quem conduz o depoimento ou a reunião, inclusive o apurador designado e o membro da CIPA, que não precisam da senha do Fireflies para isso (emenda a decisão 9 da ADR 0115).

4. **Quando o botão aparece.** Reunião PROGRAMADA, no dia dela, sem Transcrição nem Ata. É a mesma regra de data que o código já usa.

5. **Aviso aos presentes.** Ao lado do botão, a legenda "Avise os presentes que a reunião será gravada". Antes de começar, quem grava confirma "Avisei os presentes que a reunião será gravada", e o app guarda quem confirmou e a hora.

6. **O áudio no app é só passagem, fora do depoimento.** O app guarda o áudio o tempo de o Fireflies baixar e apaga quando a Transcrição chega. Ninguém ouve pelo app. A regra "só texto nas Reuniões" (decisão 8 da ADR 0114) continua no que importa: nenhum áudio fica guardado nem é ouvido nas Reuniões, mas o áudio passa pelo app (emenda a decisão 8 da ADR 0114).

7. **Cópia da reunião comum no Fireflies, com prazo.** Nas Reuniões e no Núcleo, a gravação fica no Fireflies até a Ata ser aprovada ou assinada, com limite de 30 dias, e então o app apaga. Serve para ouvir de novo na revisão. O diretor aceitou que, nesse prazo, quem tem a senha da conta única ouve as reuniões, inclusive as da Diretoria (emenda a decisão 3 da ADR 0114, que apagava na chegada).

8. **Cópia do depoimento só no app, cifrada.** No Comitê, o app guarda o áudio do depoimento cifrado no cartão da pessoa ouvida no momento em que grava, como já previa a ADR 0115, e manda ao Fireflies só para transcrever. Quando a transcrição chega, o app apaga no Fireflies. O depoimento nunca fica no Fireflies para consulta (emenda a decisão 3 da ADR 0115, que trazia o áudio do Fireflies e deixava o `uploadAudio` fora do Comitê).

9. **Reunião do Comitê: só o texto.** O áudio da reunião do Comitê passa pelo app, vai ao Fireflies e é apagado nos dois quando a transcrição chega. A transcrição continua eliminada ao concluir a reunião (decisão 4 da ADR 0115).

10. **Título no Fireflies.** Reuniões e Núcleo: o Código da gravação, o nome da Reunião e a data, para achar a cópia no Fireflies. Comitê: só o código (decisão 1 da ADR 0115).

11. **Atalho para a cópia.** Enquanto a cópia da reunião comum existe, a tela da Reunião mostra "Ouvir no Fireflies" ao Facilitador. O link só abre para quem entra na conta do Fireflies. Quando o app apaga a cópia, o link sai.

12. **Pausa e queda.** Pausar e Retomar juntam tudo num áudio só. O app manda o áudio em pedaços durante a gravação: se a gravação cair (aba fechada, computador dormindo, celular bloqueado), o que já chegou fica guardado, e ao voltar à tela quem grava escolhe continuar ou encerrar. No celular, o app mantém a tela acesa e avisa para não bloquear nem trocar de aplicativo.

13. **Se a transcrição não voltar.** O app tenta de novo por até 24 horas. Depois avisa quem gravou no sino e por e-mail e oferece "Enviar de novo" ou anexar a transcrição à mão. O áudio fica no app por até 7 dias para isso e então é apagado. No depoimento, a cópia cifrada segue a regra do cartão.

14. **O que não muda.** A Ata das Reuniões nasce sozinha na chegada da Transcrição (decisão 2 da ADR 0114). No Comitê nada nasce sozinho (decisão 5 da ADR 0115). Um recibo por gravação segura o teto de uma Ata por gravação (decisão 6 da ADR 0114).

## Para o grill técnico

Pontos que a pesquisa levantou e que são do Pedro: o Chrome grava em webm, que o Fireflies não aceita, então o áudio precisa virar ogg ou mp3 antes do envio; onde o áudio fica guardado de passagem e como o Fireflies o baixa (link com prazo curto ou token no `download_auth`); o envio em pedaços durante a gravação; a conferência periódica (decisão 10 da ADR 0114) para as gravações feitas pelo botão; o apagar com prazo da decisão 7; e a confirmação, já pedida no card de ligar o Fireflies, de que apagar tira o áudio de vez.

## Alternativas consideradas

- **Transcrever direto num serviço de transcrição, sem Fireflies**: rejeitada por agora. Acabaria com a exposição na conta única, mas o Fireflies já está pago e separa quem fala em português. Fica como caminho se a exposição pesar.
- **Substituir o código pelo botão**: rejeitada. O botão não grava a reunião online.
- **Guardar o áudio da reunião comum no app para ouvir na revisão**: rejeitada. A consulta fica no Fireflies, com prazo.
- **Guardar o depoimento também no Fireflies**: rejeitada. Ficaria ao alcance de todos que têm a senha, inclusive numa Rota Especial que envolva alguém com a senha.
- **Cópia da reunião comum sem prazo no Fireflies**: rejeitada. Exposição sem fim na conta única.

## Consequências

- O áudio passa a entrar no app, ainda que de passagem: o verbete Gravação e o verbete Transcrição do glossário mudam.
- O Fireflies precisa estar no plano Pro ou acima, e o envio de arquivo não pode estar desligado pelo administrador da conta.
- A gravação no navegador do celular para se o aparelho bloquear ou trocar de aplicativo; o aviso na tela diminui isso, não elimina.
- Durante a cópia de 30 dias, quem tem a senha da conta única ouve as reuniões comuns.
