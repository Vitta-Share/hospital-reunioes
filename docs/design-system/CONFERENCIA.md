# Conferência por foto das telas

Cada tela nova do visual do hospital é conferida por foto, lado a lado com a captura do site de referência, antes de seguir (issue #2461, PRD #2342, ADR 0118). A ferramenta é `tools/conferencia_por_foto.py`. Ela fotografa o app do seu worktree numa janela do Chrome em que você já entrou com o seu login e monta uma página local com a referência à esquerda e o app à direita.

O que ela nunca faz: digitar senha, clicar, digitar em campo ou gravar no app. Pedido do app que grava (POST, PUT, PATCH, DELETE) fica barrado enquanto a aba está aberta. Toda resposta da API do app e do Supabase sai trocada por dados fictícios antes de a tela aparecer, e a foto só é salva se nenhum valor original aparece na tela. Não existe opção para desligar a troca.

## 1. Baixar o pacote do diretor (uma vez por máquina)

As capturas da referência ficam em `local/anexos/2342/apoio/` do clone principal, fora do git:

```bash
python .claude/skills/pegar-issue/scripts/arquivo_de_apoio.py 2342
```

A ferramenta acha o pacote de qualquer worktree.

## 2. Subir o app do worktree com o visual novo

No worktree, dentro de `hospital-reunioes/frontend/`:

1. Copie o `.env.local` do clone principal: `cp "<clone principal>/hospital-reunioes/frontend/.env.local" .env.local`.
2. Acrescente a chave do visual novo ao `.env.local`: `NEXT_PUBLIC_VISUAL_NOVO=1`.
3. Instale e suba o front numa porta livre (cada worktree na sua): `pnpm install` e `pnpm dev --port 3101`.

## 3. Abrir a janela do Chrome e entrar uma vez

Não precisa fechar o seu Chrome: esta é uma janela à parte, com perfil próprio, que a ferramenta usa.

- Windows: `"C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9333 --user-data-dir=%LOCALAPPDATA%\conferencia-chrome`
- Mac: `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --remote-debugging-port=9333 --user-data-dir="$HOME/.conferencia-chrome"`

Nessa janela, abra `http://localhost:3101/login` e entre com o seu login. O cookie do localhost vale para qualquer porta, então a mesma janela serve para o app de qualquer worktree. Deixe a janela aberta. Outra porta de depuração: `CONFERENCIA_PORTA_CHROME=<porta>` ou `--porta-chrome <porta>`.

## 4. Fotografar e comparar

```bash
python tools/conferencia_por_foto.py --listar
python tools/conferencia_por_foto.py --issue <N> --porta 3101 --telas inicio,pendencias
```

- Sem `--telas`, fotografa as telas todas da tabela `tools/conferencia_telas.json` (as 59 capturas do pacote).
- Cada tela sai em 1440 px e, quando o pacote tem captura de celular dela, em 390 px com emulação de celular.
- Tela de um registro (um caso, uma Reunião, um usuário) precisa do id: `--registro comitecaso=<id>`, `--registro reuniao=<id>`, `--registro ouvcaso=<protocolo>`.
- Login, Manifestação e Conduta abrem numa janela à parte, sem a sessão, como o público as vê.

As fotos e a página ficam em `local/conferencia/<N>/` do clone principal (`app/<tela>_<largura>.png` e `comparacao.html`), fora do git. Mesmo fictícias, as fotos não vão para commit, PR nem issue: o PR cita só o caminho local.

## Quando a foto não sai

- "valores originais apareceram na tela; foto descartada": algum dado real chegou à tela por um caminho que a troca não cobre. A ferramenta diz quantos e, embaixo, de onde veio cada um: o campo da resposta e o tamanho do valor (`campo nome, 16 caracteres`), nunca o valor. Campo cujo nome é o próprio dado sai como "campo sem nome de código". Avise no PR com essas linhas; não fotografe por fora.
- A trava acusa o valor como palavra inteira, com a mesma régua da troca na tela: o setor "UTI" na tela conta, o "uti" dentro de "Executiva" não.
- "a página tem N px de altura; a foto mostra os primeiros 16000 px": a página passa do que o Chrome fotografa de uma vez. A foto sai recortada no alto da página, e a trava confere o texto da página inteira.
- "Nenhuma janela do Chrome na porta": a janela do passo 3 não está aberta, ou foi aberta sem `--remote-debugging-port`.
- "captura sem rota na tabela": o pacote ganhou captura nova. Ponha a rota dela em `tools/conferencia_telas.json`.
