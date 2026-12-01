---
status: accepted
amends: 0001
---

# O servidor do Hospital ganha firewall e snapshot, perde o que não usa, e fica com o Painel dele

Decisão do Pedro (30/11/2026, grill no terminal). Uma leitura do servidor (VPS Hostinger, 4 vCPU, 16 GB, Coolify 4.7.10) mostrou que não existia backup nenhum (nem do Supabase nem do banco do Coolify), que um Postgres do n8n estava aberto para a internet na porta 5432 com o firewall desligado, e que a máquina vivia cheia: CPU com load 5,4 em 4 núcleos e 11,2 GB de RAM em uso. O dado real do Hospital no banco é de 110 MB; o resto do disco era log.

## Decisões

1. **Snapshot antes de qualquer limpeza.** Antes de cada mudança no servidor, um snapshot da VPS na Hostinger. Não há backup diário: o Pedro decidiu em 30/11/2026 não montar o backup no R2 por agora. A única cópia é o snapshot, que a Hostinger guarda por um dia e troca a cada snapshot novo.
2. **Firewall da Hostinger com só as portas 22, 80 e 443.** O Painel continua pelo domínio. Fecham a 5432, a 8000, a 6001, a 6002 e a 8080.
3. **Saem o n8n da mala-ia e o Postgres dele** (o dono, o Pedro, não usa mais), com os volumes.
4. **O Supabase desliga o analytics e o vector**, e os 12 GB do banco `_analytics` são limpos. Some só a tela de logs do Studio. O Studio fica, porque é por ele que a migration é colada.
5. **O Langfuse fica.** Saem só os logs internos do ClickHouse (cerca de 27 GB); os traces ficam. O `trace_log` e o `text_log` do ClickHouse ficam desligados por um arquivo `system-logs.xml` no compose do Langfuse (eram 22 dos 27 GB). A regra de 7 dias nos outros logs foi tentada e derrubou o ClickHouse (o padrão dele já define o engine dessas tabelas); eles crescem uns 1,5 GB por mês.
6. **Saem o site velho (`velho.hospitalsaomatheus.cloud`), as imagens de builds antigos e o cache de build.** Fica a última imagem anterior de cada app, porque o backend e o frontend são construídos no próprio servidor e o Rollback do Coolify usa essas imagens locais.
7. **A mudança que reinicia o Supabase roda à noite, depois das 22h e depois do snapshot.** O firewall e a saída do n8n não derrubam nada e podem rodar antes.
8. **O KVM 8 fica para fevereiro de 2027**, depois de medir a máquina limpa. **O Hospital fica com o Painel dele, inclusive depois do upgrade.** Em 30/11/2026 o Pedro pesou passar o servidor para o Painel do Coolify da Vitta (ADR 0003 do repositório VittaOS) e desistiu: o ganho seria uns 530 MB de RAM, e passar exigiria recriar os 7 recursos (3 apps e 4 serviços), copiar os dados e reapontar a subida.

## Considered Options

- Backup diário do Supabase e do banco do Coolify na Cloudflare R2 do Hospital. Escolhida no grill e depois retirada pelo Pedro no mesmo dia: fica para depois.
- Desligar o Langfuse. Rejeitada pelo Pedro: ele segue em uso pelos agentes.
- Comprar o KVM 8 agora, no preço de Black Friday. Rejeitada: a limpeza deve devolver uns 3,7 GB de RAM, e a medição decide.

## Consequências

- Resultado da limpeza de 30/11/2026: disco de 88 GB para 35 GB em uso, RAM de 11,2 GB para cerca de 9 GB. O NocoDB da Ana saiu com uma cópia guardada no Mac do Pedro.
- Sem backup diário, um disco perdido ou um erro descoberto depois de um dia não tem volta. O dado real do Hospital tem 110 MB, então montar o backup depois é barato.
- O slot de replicação do realtime segura 3,3 GB de WAL. Fica para investigar; ninguém mexe à mão.
- Nenhum app tem limite de memória no Coolify. Fica como está até a fase 2.
