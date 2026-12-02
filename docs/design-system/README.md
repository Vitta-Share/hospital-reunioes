# Design system do hospital

As regras e os valores que o diretor aprovou em 28 e 29/11/2026 (pacote 1.1). O app segue estas regras pela ADR 0118 (`docs/adr/0118-design-system-do-hospital-no-codigo-do-app.md`).

| Arquivo | O que é |
|---|---|
| `NUCLEO.md` | Regras da marca, versão 1.9: cores, fonte, forma, espaço e elementos da marca. Vale para tudo o que o hospital produz |
| `PLATAFORMA.md` | Regras da plataforma de gestão, versão 1.5: componentes, listas, estados, navegação e pontos de quebra. Acrescenta ao núcleo e nunca o contradiz |
| `tokens.json` | A fonte única dos valores (cores, tipografia, raio, espaço). Para mudar um valor, muda-se aqui |
| `tokens.css` | Os mesmos valores como variáveis CSS, com os nomes que o código usa |
| `CONFERENCIA.md` | Como conferir cada tela por foto, lado a lado com a referência: subir o app do worktree, abrir a janela logada e rodar `tools/conferencia_por_foto.py` |

Os dados de demonstração, as capturas e o site de referência do pacote não entram aqui: continuam no repositório `hospital-arquivos` (ADR 0044). Nos documentos, os nomes de pessoa do pacote viraram o papel de cada um (o diretor, o designer da marca) ou um marcador como `[nome]`, e a célula de tabela que vinha com travessão ficou vazia.
