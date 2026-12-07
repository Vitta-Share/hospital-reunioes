---
status: accepted
---

# Módulos profundos para o que o app repete

Decisão do Pedro (05/12/2026, no terminal). Ele pediu uma revisão de arquitetura do código e delegou o desenho. A revisão achou regras copiadas por todo o app: 38 definições do relógio, 7 chamadas ao WeasyPrint, 9 cópias da chamada de IA de uma volta, a mesma fila de e-mail na Ouvidoria e no Núcleo, 273 `except APIError` com códigos do Postgres escritos à mão, cerca de 188 bancos falsos nos testes, a regra da Manifestação dentro do router, cinco mecanismos de permissão com seis `guard.ts` quase iguais, e 152 telas montando a própria chamada ao servidor. O PR #2486 tirou o prazo do router da Ouvidoria; o PRD #2491 faz o resto. Esta ADR guarda as regras que valem para o código novo, para que a próxima revisão não sugira de novo o que já foi decidido.

## Decisões

1. **Um módulo por regra repetida, com interface pequena.** Cada regra abaixo mora num módulo só, e o código novo usa esse módulo em vez de copiar a regra:
   - **Relógio do hospital:** `agora()`, `hoje()` e o fuso. Chamado sempre pelo nome do módulo (`relogio.agora()`), nunca importando a função solta, para que o teste troque a hora num lugar só. Ninguém mais chama `datetime.now(`.
   - **PDF:** html e arquivos permitidos entram, bytes saem. Ninguém mais chama o WeasyPrint direto.
   - **Agente de texto:** pedir texto ou JSON ao modelo, com os nomes de volta e sem travessão; recusa, corte, falta de chave e queda viram um erro do domínio. Vale para chamada de uma volta; stream e ferramenta ficam fora.
   - **Envio de e-mail:** a função pública do `email_service`, testada por um transporte falso. Nenhum teste troca função privada.
   - **Fila de avisos:** reivindicar, enviar, tentar de novo (5, 15 e 45 minutos), falhar e avisar o admin, sobre um adaptador por tabela. A tabela de cada módulo fica como está.
   - **Acesso a dados:** a falha do PostgREST vira não encontrado, conflito, recusado ou banco indisponível, inclusive `httpx.HTTPError`. Código novo não escreve 23505, 23514 nem PGRST116.
   - **Acesso:** o que cada pessoa pode em cada módulo, numa resposta só, juntando as regras que já existem.
   - **Cliente da API no frontend:** sessão, token, base e leitura do `detail` num lugar só. Tela nova não chama `fetch(` para o backend nem `getSession()` para pegar token.
2. **A Manifestação mora fora do router.** As transições (acionar a área, ciência do elogio, mandar ao Núcleo, redirecionar, pausar, retomar) e a leitura do caso ficam em módulos da Ouvidoria em `app/services`. O router só fala HTTP. `app/services` e `app/cron` não importam de `app/routers`, e um teste trava isso.
3. **Um banco em memória da casa nos testes.** O banco falso do Canal de Conduta vira o da casa. Teste novo usa ele; os bancos falsos antigos migram quando o código deles for mexido, não de uma vez.
4. **Expandir, migrar e tirar.** O módulo novo nasce ao lado do antigo, os chamadores migram em lotes com a suíte verde, e a forma antiga sai quando não sobra chamador. Nenhum comportamento muda.

## Rejeitado

- **Unificar as tabelas de fila numa só.** Exige migration e mexe em dado de produção para ganhar o que o adaptador por tabela já dá.
- **Trocar os `require_*` pelo módulo de Acesso agora.** O risco de mudar quem entra é alto; primeiro o Acesso responde igual a eles, com teste de paridade.
- **freezegun ou time-machine.** Um relógio chamado pelo nome do módulo resolve sem dependência nova.
- **Um módulo por agregado para todo o banco de uma vez (repositórios).** Grande demais; o acesso a dados estreia na Manifestação e cresce quando outro módulo for mexido.
- **Pôr o Canal de Conduta na Fila de avisos.** Ele junta os avisos num e-mail por pessoa e não tem tentativa; forçar a mesma fila mudaria o comportamento.

## Consequências

- Uma revisão de arquitetura futura não precisa propor de novo estes oito módulos; o que sobrar é migração de chamador antigo.
- A trava de cota da Resend (ADR 0117, "fica para depois") tem lugar na Fila de avisos se um dia entrar.
- Revisor e corretor de onda podem cobrar estas regras: chamada nova a `datetime.now(`, ao WeasyPrint, ao cliente da Anthropic de uma volta, a `_enviar_email`, a código do Postgres ou a `fetch(` direto em tela é must-fix.
