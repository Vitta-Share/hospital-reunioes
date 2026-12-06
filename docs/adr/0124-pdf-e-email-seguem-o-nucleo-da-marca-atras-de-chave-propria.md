---
status: accepted
amends: 0118
---

# PDF e e-mail seguem o núcleo da marca, atrás de chave própria

Decisão do Pedro (06/12/2026, Refino da Demanda #2526, uma rodada, todas as recomendações aceitas). O diretor pediu que os 15 modelos de PDF e os 35 e-mails sigam o `NUCLEO.md` 1.9 e o `tokens.css`, como as telas: azuis oficiais, HP Simplified sem negrito, um raio só. Ele já decidiu que entram todos, que o texto e o formato da página não mudam, que o documento assinado fica como está e que confere uma amostra de cada modelo antes de produção. É o card que o item 9 da ADR 0118 deixou para depois. A subida mergeia direto em produção, e PDF e e-mail não tinham chave: sem uma, cada fatia mudaria o que todo mundo recebe antes da conferência dele.

## Decisões

1. **Chave própria no backend.** `VISUAL_NOVO_DOCUMENTOS`, desligada em produção e ligada no `docker-compose` local, no mesmo molde da `NEXT_PUBLIC_VISUAL_NOVO` (decisão 10 da ADR 0118). Com o ok do diretor na amostra, vai para `1` em produção, e uma fatia final tira a chave e os valores antigos.
2. **Os valores viram variáveis antes de mudar.** Cor, peso, raio, fundo e fonte dos modelos passam a vir de um módulo Python do backend, primeiro com os valores de hoje; os valores do núcleo entram atrás da chave. O HTML e o texto dos modelos não mudam: o `<strong>` continua no lugar e só o peso dele passa a 400. É o que garante o texto idêntico dos termos que vão para assinatura.
3. **Uma fonte de valores, conferida pelo CI.** O módulo traz os valores escritos e um teste compara cada um com `docs/design-system/tokens.json`, porque a pasta `docs/` não entra na imagem do backend.
4. **Fonte do e-mail.** A moldura declara `@font-face` com a HP Simplified que o app já serve (`/fonts/HPSimplified_Rg.ttf`, endereço absoluto) e, logo depois, a reserva do núcleo (`'Segoe UI', 'Helvetica Neue', Arial, sans-serif`). Apple Mail, iPhone e Outlook do Mac mostram a HP Simplified; Gmail e Outlook do Windows caem na reserva.
5. **Mapa por papel.** Título e faixa em `--cor-texto-titulo` e `--cor-superficie-marca` (`#252158`); botão e link em `--cor-acao` (`#1E4694`), sólido, sem degradê e sem sombra; cinzas pelos tokens de papel. Cada aviso em tom pastel vai para um dos cinco estados pelo que significa; o violeta do "POP em validação" vira Informação.
6. **Raio da tela também no PDF**: 12 px, 8 px abaixo de 32 px de altura, nunca pílula. A conferência pode pedir o raio proporcional de peça impressa.
7. **Entram os cartazes da Ouvidoria**, como Aviso (nível 3 da seção 3.10), e o fluxograma do POP, com as cores do tema do Mermaid tiradas dos mesmos valores.
8. **Documento assinado não é gerado de novo.** Termos e atas assinados ficam guardados (ClickSign e a guarda da Conduta). O PDF sem assinatura gerado a cada download, como a ata e o POP, sai no visual novo depois da virada, com o mesmo texto.
9. **Amostra dos documentos.** Um script gera os 50 modelos com dados fictícios, com a chave ligada: uma página na Vercel com os PDFs e os e-mails, e o envio real dos 35 e-mails para a caixa do diretor, num dia sem reunião grande (35 dos 100 da cota diária da Resend, ADR 0117). A conferência é um card no nome dele (ADR 0113) e bloqueia a virada.
10. **Os 4 e-mails de acesso mudam na virada.** São arquivos que o front serve ao GoTrue, sem chave possível. A fatia da virada troca as cores, tira os dois travessões de cada um e estende a trava de travessão do CI até `supabase/templates/`.

## Rejeitado

- **Fonte embutida em base64 no e-mail.** Aumenta cada mensagem em uns 100 KB, e o Gmail corta a mensagem acima de 102 KB.
- **Só a fonte de reserva no e-mail.** Desperdiça os programas que mostram a HP Simplified.
- **Parada humana em cada PR da Onda.** A ADR 0118 já a recusou.
- **Duas versões de cada modelo.** Dobra 50 arquivos e abre espaço para o texto divergir.
- **Ler o `tokens.json` com o app rodando.** O arquivo não está na imagem do backend.
- **Congelar o visual do PDF na data de emissão.** O que precisa ficar parado é o documento assinado, e ele já está guardado.

## Consequências

- A ordem com o #2491 deixou de importar: as fatias de backend dele (PDF e e-mail inclusive) fecharam antes deste card.
- A virada das telas (#2342) e a dos documentos são independentes, cada uma com a sua chave.
- Os testes que leem os modelos (`test_pdf_caixa_alta_titulos.py`, `test_email_*`) continuam valendo; o `test_email_ouvidoria_botao_cor_solida.py` passa a afirmar o token de ação.
