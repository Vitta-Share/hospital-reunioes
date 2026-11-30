# Canal de Conduta: backup, restauração e vazamento

Procedimento do módulo Canal de Conduta (ADR 0097). O roteiro é o `hospital-reunioes/backend/scripts/conduta_backup.py` (issue #2330). Aqui não entra nome de pessoa: quem faz cada coisa aparece pelo papel.

## O que o backup leva

- O esquema e os dados de todas as tabelas `conduta_*`.
- Os arquivos do bucket `conduta-arquivos` (anexos do relato, depoimentos, pareceres, assinaturas).
- Um manifesto com o número de linhas de cada tabela e o hash SHA-256 de cada arquivo.

Tudo vai num arquivo só, cifrado com a senha do backup (scrypt e AES-256-GCM). O conteúdo dos casos já está cifrado no banco pela `CONDUTA_CHAVE_CIFRA`; a senha do backup é uma segunda camada, para o arquivo perdido não abrir nada.

A senha do backup e a `CONDUTA_CHAVE_CIFRA` ficam no cofre, nunca junto do arquivo. Sem a chave da cifra, o backup restaura linhas que ninguém consegue ler: perder a chave é perder os casos.

## Segredos

- A senha do backup é pedida no terminal, sem eco. O script não aceita senha por argumento nem por variável de ambiente.
- A URL do banco, a service key e a chave da cifra vêm de variáveis de ambiente. Nenhum desses valores aparece na saída nem em mensagem de erro.
- Não cole esses valores em chat, issue ou PR.

## Backup

Quando:

- uma vez por mês;
- antes de trocar a chave da cifra.

Como rodar, de uma máquina com acesso ao banco de produção, com o `pg_dump` da versão do servidor ou mais novo:

```bash
cd hospital-reunioes/backend
export CONDUTA_BACKUP_BANCO_URL=...     # o banco de produção (postgresql://...)
export SUPABASE_URL=...                 # o Supabase de produção
export SUPABASE_SERVICE_ROLE_KEY=...    # a service key de produção
uv run python -m scripts.conduta_backup backup
```

O script pede a senha duas vezes (pelo menos 12 caracteres) e grava `local/conduta-backup/conduta-AAAA-MM-DD-HHMMSS.backup`, que fica fora do git. No fim mostra quantas tabelas, linhas e arquivos levou.

Onde guardar: fora do servidor. Copie o arquivo para o armazenamento de backup da Vitta e apague a cópia da máquina que rodou o comando.

## Restauração (teste)

O teste roda num banco de teste com as migrations aplicadas (o Supabase local serve) e num bucket de teste, nunca em produção.

```bash
cd hospital-reunioes/backend
export CONDUTA_RESTAURAR_BANCO_URL=...          # o banco de teste
export CONDUTA_RESTAURAR_SUPABASE_URL=...       # o Supabase de teste
export CONDUTA_RESTAURAR_SERVICE_ROLE_KEY=...   # a service key de teste
export CONDUTA_PRODUCAO_BANCO_URL=...           # a URL de produção, para o script recusar
export CONDUTA_CHAVE_CIFRA=...                  # a chave guardada no cofre
uv run python -m scripts.conduta_backup restaurar local/conduta-backup/<arquivo>.backup
```

O que o script faz:

1. Recusa se o banco de destino é o de produção (mesma máquina, porta e banco da `CONDUTA_PRODUCAO_BANCO_URL`) ou se essa variável falta.
2. Abre o arquivo com a senha. Senha errada ou arquivo alterado: para, sem mostrar nada do conteúdo.
3. Apaga as linhas das tabelas `conduta_*` do banco de teste e carrega as do backup. A carga roda em modo réplica (`session_replication_role`), porque o banco de teste não tem os participantes de produção; o usuário do banco de teste precisa ter essa permissão (no Supabase, o `supabase_admin`).
4. Sobe os arquivos para o bucket `conduta-arquivos-restauracao`.
5. Confere contra o manifesto: linhas por tabela, hash de cada arquivo e um registro cifrado de cada tabela aberto com a `CONDUTA_CHAVE_CIFRA`. Esse último mostra que a chave do cofre abre os casos restaurados.
6. Termina com `restauração conferida` ou com a lista do que divergiu.

Onde anotar: a data do teste, o nome do arquivo e o resultado vão para o registro de backup do manual interno da Vitta. Divergência no teste é tratada como backup perdido: rode um backup novo e teste de novo.

Depois do teste, apague os dados do banco de teste e o bucket `conduta-arquivos-restauracao`.

## Vazamento

Conta como vazamento:

- arquivo de backup perdido, copiado para lugar errado ou enviado a quem não devia;
- senha do backup ou `CONDUTA_CHAVE_CIFRA` exposta (em chat, log, print, máquina de terceiro);
- acesso indevido a um caso, pelo app ou fora dele;
- dump do banco fora do lugar, mesmo que parcial.

Na dúvida, trate como vazamento.

### Quem avisa e em quanto tempo

1. Quem descobre avisa a coordenação do Comitê de Conduta em até 24 horas. A coordenação também é o encarregado de dados do módulo.
2. A coordenação avalia o risco para as pessoas envolvidas.
3. Se houver risco ou dano relevante, a coordenação comunica a ANPD e as pessoas afetadas em até três dias úteis contados do conhecimento do incidente (Resolução CD/ANPD nº 15/2024).
4. Todo incidente fica registrado por cinco anos, inclusive o que não foi comunicado à ANPD, com o que aconteceu, a avaliação de risco e a decisão de comunicar ou não.

O nome e o contato do encarregado ficam no manual interno da Vitta, fora do repositório. Este documento não traz nome.

### Rota Especial

Quando o vazamento envolve um caso da rota Especial, quem é avisado primeiro é o grupo Especial do caso. A coordenação recebe só o aviso de que houve um incidente, sem o conteúdo do caso, como no pedido de afastamento. O grupo Especial avalia o risco e conduz a comunicação daquele caso.

### Chave ou senha exposta

- Senha do backup exposta: troque a senha no cofre, faça um backup novo com a senha nova, teste a restauração e apague os arquivos feitos com a senha antiga.
- `CONDUTA_CHAVE_CIFRA` exposta: trocar a chave exige recifrar todo o conteúdo do módulo (ADR 0097). Isso não se faz à mão: abra um card para a recifragem, com o incidente ligado. Até o card fechar, a chave antiga continua valendo, e o backup antes da troca é obrigatório.
