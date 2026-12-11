# ENTIDADES.md
<!-- gerado automaticamente por /snapshot — não editar -->
<!-- last_update: 2026-12-11T06:06+0000 -->

Modelo de dados do Hospital Reuniões. Tabelas no Postgres (via Supabase).

## participantes

> Origem: `001_create_participantes.sql` (alterada em: 014_add_externo_co_responsavel.sql, 017_add_super_admin.sql, 028_add_taxonomy_fks.sql, 036_add_access_profile.sql, 045_pops_fundacao_acesso.sql, 064_ouvidoria_manifestacao.sql, 103_tecnologia_vinculo.sql, 116_contas_medicas_fundacao.sql, 146_nsp_fundacao.sql, 175_conduta_fundacao.sql, 241_nsp_responsavel_tecnico.sql, 246_nsp_diretora_medica.sql, 250_organograma.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `VARCHAR(10)` | PK | `generate_participant_id()` | — |
| `nome_completo` | `TEXT` | NOT NULL | — | — |
| `cargo` | `TEXT` | NOT NULL | — | — |
| `email` | `TEXT` | UNIQUE, NOT NULL | — | — |
| `area` | `TEXT` | — | — | — |
| `setor` | `TEXT` | — | — | — |
| `role` | `user_role` | NOT NULL | `'coordenador'` | — |
| `ativo` | `BOOLEAN` | — | `TRUE` | — |
| `auth_user_id` | `UUID` | — | — | — |
| `data_cadastro` | `DATE` | — | `now()` | — |
| `created_at` | `TIMESTAMPTZ` | — | `now()` | — |
| `is_externo` | `BOOLEAN` | NOT NULL | `false` | — |
| `is_super_admin` | `BOOLEAN` | NOT NULL | `false` | — |
| `setor_id` | `UUID` | — | — | `setores.id` |
| `access_profile` | `TEXT` | — | — | — |
| `perfil_pop` | `TEXT` | — | — | — |
| `perfil_ouvidoria` | `TEXT` | — | — | — |
| `github_login` | `TEXT` | — | — | — |
| `perfil_contas_medicas` | `TEXT` | — | — | — |
| `perfil_nsp` | `TEXT` | — | — | — |
| `conselho_profissional` | `TEXT` | — | — | — |
| `registro_profissional` | `TEXT` | — | — | — |
| `registro_uf` | `TEXT` | — | — | — |
| `perfil_conduta` | `TEXT` | — | — | — |
| `responsavel_tecnico` | `BOOLEAN` | NOT NULL | `false` | — |
| `diretora_medica` | `BOOLEAN` | NOT NULL | `false` | — |
| `ve_hospital_inteiro` | `BOOLEAN` | NOT NULL | `FALSE` | — |
| `perfil_cadastro` | `TEXT` | — | — | — |

**Indexes:**
- `idx_participantes_email` em `(email)` (de `001_create_participantes.sql`)
- `idx_participantes_setor` em `(setor)` (de `001_create_participantes.sql`)
- `idx_participantes_ativo` em `(ativo)` (de `001_create_participantes.sql`)
- `idx_participantes_auth` em `(auth_user_id)` (de `001_create_participantes.sql`)
- `idx_participantes_super_admin` em `(is_super_admin)` (de `017_add_super_admin.sql`)
- `idx_participantes_access_profile` em `(access_profile)` (de `036_add_access_profile.sql`)
- `idx_participantes_setor_id` em `(setor_id)` (de `038_fk_indexes.sql`)
- `idx_participantes_cargo_id` em `(cargo_id)` (de `038_fk_indexes.sql`)
- `idx_participantes_perfil_pop` em `(perfil_pop)` (de `045_pops_fundacao_acesso.sql`)
- `idx_participantes_perfil_ouvidoria` em `(perfil_ouvidoria)` (de `064_ouvidoria_manifestacao.sql`)
- `participantes_github_login_lower_idx` em `((lower(github_login)` (de `103_tecnologia_vinculo.sql`)
- `idx_participantes_perfil_contas_medicas` em `(perfil_contas_medicas)` (de `116_contas_medicas_fundacao.sql`)
- `uq_participantes_responsavel_tecnico` em `(responsavel_tecnico)` (de `241_nsp_responsavel_tecnico.sql`)
- `uq_participantes_diretora_medica` em `(diretora_medica)` (de `246_nsp_diretora_medica.sql`)

## reunioes

> Origem: `002_create_reunioes.sql` (alterada em: 016_importacao_ata_legada.sql, 020_historico_importacao.sql, 028_add_taxonomy_fks.sql, 030_add_soft_delete.sql, 032_drop_local_reuniao.sql, 035_add_lembrete_24h_reunioes.sql, 036_add_access_profile.sql, 039_add_envelope_id_clicksign.sql, 044_add_metodo_geracao_reunioes.sql, 056_add_falha_envio_assinatura.sql, 058_finalizacao_envelope_contagem.sql, 059_modo_interno_reuniao.sql, 148_nsp_reunioes_do_nucleo.sql, 153_nsp_presenca_e_quorum.sql, 168_reunioes_setor_obrigatorio.sql, 218_nsp_reuniao_de_analise_e_avisos_da_confirmacao.sql, 249_local_da_reuniao.sql, 251_reunioes_codigo_da_gravacao.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id_reuniao` | `VARCHAR(20)` | PK | — | — |
| `data` | `DATE` | NOT NULL | — | — |
| `hora_inicio` | `TIME` | — | — | — |
| `hora_fim` | `TIME` | — | — | — |
| `titulo` | `TEXT` | — | — | — |
| `tipo` | `TEXT` | — | — | — |
| `facilitador_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `setor` | `TEXT` | — | — | — |
| `objetivo` | `TEXT` | — | — | — |
| `status_ata` | `TEXT` | — | `'PROCESSANDO'` | — |
| `total_acoes` | `INTEGER` | — | `0` | — |
| `acoes_concluidas` | `INTEGER` | — | `0` | — |
| `data_assinatura` | `DATE` | — | — | — |
| `url_audio` | `TEXT` | — | — | — |
| `url_transcricao` | `TEXT` | — | — | — |
| `url_pdf_preliminar` | `TEXT` | — | — | — |
| `url_pdf_assinado` | `TEXT` | — | — | — |
| `envelope_key_clicksign` | `TEXT` | — | — | — |
| `json_ata` | `JSONB` | — | — | — |
| `fireflies_meeting_id` | `TEXT` | — | — | — |
| `fonte` | `TEXT` | — | `'MOCK'` | — |
| `ciclo_correcao` | `INTEGER` | — | `0` | — |
| `participantes_nao_reconhecidos` | `JSONB` | — | `'[]'::jsonb` | — |
| `id_grupo_recorrencia` | `TEXT` | — | — | — |
| `nome_grupo_recorrencia` | `TEXT` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | — | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | — | `now()` | — |
| `documento_id_origem` | `TEXT` | — | — | — |
| `nome_arquivo_original` | `TEXT` | — | — | `participantes.id` |
| `tipo_id` | `UUID` | — | — | `tipos_reuniao.id` |
| `deleted_at` | `TIMESTAMPTZ` | — | — | — |
| `lembrete_24h_enviado_at` | `TIMESTAMPTZ` | — | — | — |
| `criada_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `envelope_id_clicksign` | `TEXT` | — | — | — |
| `falha_envio_assinatura` | `JSONB` | — | — | — |
| `signatarios_total` | `INTEGER` | — | — | — |
| `modo_interno_desde` | `TIMESTAMPTZ` | — | — | — |
| `colegiado_id` | `UUID` | — | — | `colegiados.id` |
| `reagendada_de` | `VARCHAR(20)` | — | — | `reunioes.id_reuniao` |
| `setor_id` | `UUID` | — | — | `setores.id` |
| `nsp_caso_id` | `UUID` | — | — | `nsp_notificacoes.id` |
| `local` | `TEXT` | — | — | — |
| `codigo_gravacao` | `TEXT` | — | — | — |

**Indexes:**
- `idx_reunioes_status` em `(status_ata)` (de `002_create_reunioes.sql`)
- `idx_reunioes_data` em `(data DESC)` (de `002_create_reunioes.sql`)
- `idx_reunioes_setor` em `(setor)` (de `002_create_reunioes.sql`)
- `idx_reunioes_fireflies` em `(fireflies_meeting_id)` (de `002_create_reunioes.sql`)
- `idx_reunioes_programada` em `(data, status_ata)` (de `002_create_reunioes.sql`)
- `idx_reunioes_documento_id_origem` em `(documento_id_origem)` (de `016_importacao_ata_legada.sql`)
- `idx_reunioes_arquivo_hash` em `(arquivo_hash)` (de `016_importacao_ata_legada.sql`)
- `idx_reunioes_importado_por` em `(importado_por_id)` (de `020_historico_importacao.sql`)
- `idx_reunioes_live` em `(data DESC)` (de `030_add_soft_delete.sql`)
- `idx_reunioes_lembrete_pendente` em `(data, hora_inicio)` (de `035_add_lembrete_24h_reunioes.sql`)
- `idx_reunioes_criada_por` em `(criada_por)` (de `036_add_access_profile.sql`)
- `idx_reunioes_facilitador` em `(facilitador_id)` (de `038_fk_indexes.sql`)
- `idx_reunioes_tipo_id` em `(tipo_id)` (de `038_fk_indexes.sql`)
- `idx_reunioes_colegiado` em `(colegiado_id)` (de `148_nsp_reunioes_do_nucleo.sql`)
- `idx_reunioes_reagendada_de` em `(reagendada_de)` (de `153_nsp_presenca_e_quorum.sql`)
- `idx_reunioes_setor_id` em `(setor_id)` (de `168_reunioes_setor_obrigatorio.sql`)
- `uq_reunioes_nsp_caso` em `(nsp_caso_id)` (de `218_nsp_reuniao_de_analise_e_avisos_da_confirmacao.sql`)
- `uq_reunioes_codigo_gravacao` em `(codigo_gravacao)` (de `251_reunioes_codigo_da_gravacao.sql`)

## reuniao_participantes

> Origem: `002_create_reunioes.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `id_reuniao` | `VARCHAR(20)` | — | — | `reunioes.id_reuniao` |
| `participante_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `sequence_assinatura` | `INTEGER` | — | `2` | — |

**Indexes:**
- `idx_reuniao_part_reuniao` em `(id_reuniao)` (de `002_create_reunioes.sql`)
- `idx_reuniao_part_participante` em `(participante_id)` (de `002_create_reunioes.sql`)

## pendencias

> Origem: `003_create_pendencias.sql` (alterada em: 014_add_externo_co_responsavel.sql, 030_add_soft_delete.sql, 042_add_id_nota_pendencias.sql, 052_descontinuar_notas.sql, 057_registro_aceites_incremental.sql, 169_ciclo_de_vida_da_pendencia.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id_acao` | `VARCHAR(10)` | PK | — | — |
| `id_reuniao` | `VARCHAR(20)` | — | — | `reunioes.id_reuniao` |
| `descricao_acao` | `TEXT` | NOT NULL | — | — |
| `responsavel_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `responsavel_nome` | `TEXT` | — | — | — |
| `cargo` | `TEXT` | — | — | — |
| `prazo` | `DATE` | — | — | — |
| `meta_entregavel` | `TEXT` | — | — | — |
| `status` | `TEXT` | — | `'PENDENTE'` | — |
| `created_at` | `TIMESTAMPTZ` | — | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | — | `now()` | — |
| `co_responsavel_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `co_responsavel_nome` | `TEXT` | — | — | — |
| `deleted_at` | `TIMESTAMPTZ` | — | — | — |
| `quadro_pos` | `INTEGER` | — | — | — |
| `concluida_em` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `idx_pendencias_reuniao` em `(id_reuniao)` (de `003_create_pendencias.sql`)
- `idx_pendencias_responsavel` em `(responsavel_id)` (de `003_create_pendencias.sql`)
- `idx_pendencias_status` em `(status)` (de `003_create_pendencias.sql`)
- `idx_pendencias_prazo` em `(prazo)` (de `003_create_pendencias.sql`)
- `idx_pendencias_co_responsavel` em `(co_responsavel_id)` (de `014_add_externo_co_responsavel.sql`)
- `idx_pendencias_live` em `(prazo)` (de `030_add_soft_delete.sql`)
- `idx_pendencias_nota` em `(id_nota)` (de `042_add_id_nota_pendencias.sql`)
- `ux_pendencias_reuniao_quadro_pos` em `(id_reuniao, quadro_pos)` (de `057_registro_aceites_incremental.sql`)
- `ux_pendencias_reuniao_quadro_pos_responsavel` em `(id_reuniao, quadro_pos, COALESCE(responsavel_id, '')` (de `243_pendencia_por_participante_na_linha_de_todos.sql`)

## agendamentos_email

> Origem: `003_create_pendencias.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `id_acao` | `VARCHAR(10)` | — | — | `pendencias.id_acao` |
| `tipo` | `TEXT` | — | — | — |
| `data_disparo` | `DATE` | NOT NULL | — | — |
| `enviado` | `BOOLEAN` | — | `FALSE` | — |
| `enviado_em` | `TIMESTAMPTZ` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | — | `now()` | — |

**Indexes:**
- `idx_agendamentos_disparo` em `(data_disparo, enviado)` (de `003_create_pendencias.sql`)
- `idx_agendamentos_email_id_acao` em `(id_acao)` (de `038_fk_indexes.sql`)

## tokens_validacao

> Origem: `004_create_tokens_validacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `token` | `UUID` | PK | `gen_random_uuid()` | — |
| `id_reuniao` | `VARCHAR(20)` | — | — | `reunioes.id_reuniao` |
| `tipo` | `TEXT` | — | — | — |
| `usado` | `BOOLEAN` | — | `FALSE` | — |
| `ciclo_correcao` | `INTEGER` | — | `0` | — |
| `expires_at` | `TIMESTAMPTZ` | NOT NULL | — | — |
| `created_at` | `TIMESTAMPTZ` | — | `now()` | — |

**Indexes:**
- `idx_tokens_reuniao` em `(id_reuniao)` (de `004_create_tokens_validacao.sql`)
- `idx_tokens_expires` em `(expires_at)` (de `004_create_tokens_validacao.sql`)

## comentarios_pendencias

> Origem: `007_create_comentarios_pendencias.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `id_acao` | `VARCHAR(10)` | NOT NULL | — | `pendencias.id_acao` |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `autor_nome` | `TEXT` | NOT NULL | — | — |
| `conteudo` | `TEXT` | NOT NULL | — | — |
| `mencoes` | `VARCHAR(10)[]` | — | `'{}'` | — |
| `created_at` | `TIMESTAMPTZ` | — | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | — | `now()` | — |

**Indexes:**
- `idx_comentarios_id_acao` em `(id_acao)` (de `007_create_comentarios_pendencias.sql`)
- `idx_comentarios_autor` em `(autor_id)` (de `007_create_comentarios_pendencias.sql`)
- `idx_comentarios_created` em `(created_at DESC)` (de `007_create_comentarios_pendencias.sql`)

## notificacoes

> Origem: `008_create_notificacoes.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `destinatario_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `tipo` | `TEXT` | NOT NULL | — | — |
| `titulo` | `TEXT` | NOT NULL | — | — |
| `mensagem` | `TEXT` | — | — | — |
| `referencia_id` | `VARCHAR(10)` | — | — | — |
| `lida` | `BOOLEAN` | — | `FALSE` | — |
| `created_at` | `TIMESTAMPTZ` | — | `now()` | — |

**Indexes:**
- `idx_notificacoes_destinatario` em `(destinatario_id, lida)` (de `008_create_notificacoes.sql`)
- `idx_notificacoes_created` em `(created_at DESC)` (de `008_create_notificacoes.sql`)
- `idx_notificacoes_referencia` em `(referencia_id)` (de `008_create_notificacoes.sql`)

## user_preferences

> Origem: `012_create_user_preferences.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `participante_id` | `VARCHAR(10)` | PK | — | `participantes.id` |
| `notificacoes` | `JSONB` | NOT NULL | `'{
        "mencao": true` | — |
| `emails` | `JSONB` | NOT NULL | `'{
        "validacao_ata": true` | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## audit_log

> Origem: `018_create_audit_log.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `timestamp` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | — |
| `actor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `actor_email` | `TEXT` | NOT NULL | — | — |
| `action` | `TEXT` | NOT NULL | — | — |
| `target_type` | `TEXT` | NOT NULL | — | — |
| `target_id` | `TEXT` | NOT NULL | — | — |
| `metadata` | `JSONB` | NOT NULL | `'{}'::jsonb` | — |
| `ip_address` | `INET` | — | — | — |
| `reason` | `TEXT` | — | — | — |

**Indexes:**
- `idx_audit_log_timestamp` em `(timestamp DESC)` (de `018_create_audit_log.sql`)
- `idx_audit_log_actor` em `(actor_id)` (de `018_create_audit_log.sql`)
- `idx_audit_log_target` em `(target_type, target_id)` (de `018_create_audit_log.sql`)
- `idx_audit_log_action` em `(action)` (de `018_create_audit_log.sql`)

## bulk_jobs

> Origem: `019_create_bulk_jobs.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | — |
| `actor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `actor_email` | `TEXT` | NOT NULL | — | — |
| `job_type` | `TEXT` | NOT NULL | — | — |
| `reenviar_email` | `status` | NOT NULL | — | — |
| `failed` | `target_ids` | NOT NULL | — | — |
| `sucessos` | `INTEGER` | NOT NULL | `0` | — |
| `falhas` | `JSONB` | NOT NULL | `'[]'::jsonb` | — |
| `started_at` | `TIMESTAMPTZ` | — | — | — |
| `finished_at` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `idx_bulk_jobs_actor` em `(actor_id)` (de `019_create_bulk_jobs.sql`)
- `idx_bulk_jobs_status` em `(status)` (de `019_create_bulk_jobs.sql`)
- `idx_bulk_jobs_created_at` em `(created_at DESC)` (de `019_create_bulk_jobs.sql`)

## cargos

> Origem: `027_create_taxonomy_tables.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `uuid_generate_v4()` | — |
| `nome` | `TEXT` | NOT NULL | — | — |
| `ativo` | `BOOLEAN` | NOT NULL | `TRUE` | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | — |

**Indexes:**
- `cargos_nome_lower_idx` em `((lower(nome)` (de `027_create_taxonomy_tables.sql`)

## tipos_reuniao

> Origem: `027_create_taxonomy_tables.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `uuid_generate_v4()` | — |
| `nome` | `TEXT` | NOT NULL | — | — |
| `ativo` | `BOOLEAN` | NOT NULL | `TRUE` | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | — |

**Indexes:**
- `tipos_reuniao_nome_lower_idx` em `((lower(nome)` (de `027_create_taxonomy_tables.sql`)

## pops_setores

> Origem: `045_pops_fundacao_acesso.sql` (alterada em: 053_pops_natureza_setor.sql, 055_pops_natureza_drop.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `nome` | `TEXT` | NOT NULL | — | — |
| `sigla` | `TEXT` | NOT NULL | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `pops_setores_nome_lower_idx` em `((lower(nome)` (de `045_pops_fundacao_acesso.sql`)
- `pops_setores_sigla_lower_idx` em `((lower(sigla)` (de `045_pops_fundacao_acesso.sql`)

## pops_setores_participantes

> Origem: `045_pops_fundacao_acesso.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `setor_id` | `UUID` | NOT NULL | — | `pops_setores.id` |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_pops_setores_participantes_participante` em `(participante_id)` (de `045_pops_fundacao_acesso.sql`)

## pops

> Origem: `046_pops_criar_pop.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `setor_id` | `UUID` | NOT NULL | — | `pops_setores.id` |
| `numero` | `INT` | NOT NULL | — | — |
| `codigo` | `TEXT` | NOT NULL | — | — |
| `nome` | `TEXT` | NOT NULL | — | — |
| `criticidade` | `TEXT` | NOT NULL | — | — |
| `base_normativa` | `TEXT` | — | — | — |
| `periodicidade_revisao` | `TEXT` | NOT NULL | — | — |
| `prazo_elaboracao_dias` | `INT` | NOT NULL | `15` | — |
| `prazo_revisao_dias` | `INT` | NOT NULL | `30` | — |
| `elaborador_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `revisor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `validador_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `criado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_pops_setor` em `(setor_id)` (de `046_pops_criar_pop.sql`)
- `idx_pops_elaborador` em `(elaborador_id)` (de `046_pops_criar_pop.sql`)

## pops_versoes

> Origem: `046_pops_criar_pop.sql` (alterada em: 047_pops_elaboracao.sql, 050_pops_clicksign_publicacao.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `pop_id` | `UUID` | NOT NULL | — | `pops.id` |
| `numero_versao` | `TEXT` | NOT NULL | `'1.0'` | — |
| `estado` | `TEXT` | NOT NULL | `'A_ELABORAR'` | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `rascunho` | `JSONB` | — | — | — |
| `envelope_id_clicksign` | `TEXT` | — | — | — |

**Indexes:**
- `idx_pops_versoes_pop` em `(pop_id)` (de `046_pops_criar_pop.sql`)
- `idx_pops_versoes_estado` em `(estado)` (de `046_pops_criar_pop.sql`)
- `idx_pops_versoes_envelope_key` em `(envelope_key_clicksign)` (de `050_pops_clicksign_publicacao.sql`)

## pops_devolucoes

> Origem: `048_pops_revisao_validacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `versao_id` | `UUID` | NOT NULL | — | `pops_versoes.id` |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `etapa_retorno` | `TEXT` | NOT NULL | — | — |
| `comentarios` | `TEXT` | NOT NULL | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_pops_devolucoes_versao` em `(versao_id)` (de `048_pops_revisao_validacao.sql`)

## pops_materiais_referencia

> Origem: `049_pops_materiais_referencia.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `versao_id` | `UUID` | NOT NULL | — | `pops_versoes.id` |
| `filename` | `TEXT` | NOT NULL | — | — |
| `extensao` | `TEXT` | NOT NULL | — | — |
| `tamanho_bytes` | `INTEGER` | NOT NULL | — | — |
| `storage_path` | `TEXT` | — | — | — |
| `texto` | `TEXT` | NOT NULL | — | — |
| `criado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `created_at` | `TIMESTAMPTZ` | — | `now()` | — |

**Indexes:**
- `idx_pops_materiais_versao` em `(versao_id)` (de `049_pops_materiais_referencia.sql`)

## reuniao_aceites

> Origem: `057_registro_aceites_incremental.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `participante_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `signer_key` | `TEXT` | — | — | — |
| `email` | `TEXT` | — | — | — |
| `origem` | `TEXT` | NOT NULL | — | — |
| `aceito_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `ux_reuniao_aceites_signer_key` em `(id_reuniao, signer_key)` (de `057_registro_aceites_incremental.sql`)
- `ux_reuniao_aceites_email` em `(id_reuniao, email)` (de `057_registro_aceites_incremental.sql`)
- `ux_reuniao_aceites_participante` em `(id_reuniao, participante_id)` (de `057_registro_aceites_incremental.sql`)
- `idx_reuniao_aceites_reuniao` em `(id_reuniao)` (de `057_registro_aceites_incremental.sql`)
- `idx_reuniao_aceites_participante` em `(participante_id)` (de `057_registro_aceites_incremental.sql`)

## reuniao_aceite_tokens

> Origem: `060_aceite_interno_tokens.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `token_hash` | `TEXT` | NOT NULL | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `usado_em` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `ux_reuniao_aceite_tokens_hash` em `(token_hash)` (de `060_aceite_interno_tokens.sql`)
- `ux_reuniao_aceite_tokens_participante` em `(id_reuniao, participante_id)` (de `060_aceite_interno_tokens.sql`)
- `idx_reuniao_aceite_tokens_reuniao` em `(id_reuniao)` (de `060_aceite_interno_tokens.sql`)

## consultas_particulares

> Origem: `061_consultas_particulares_ana.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `especialidade` | `TEXT` | UNIQUE, NOT NULL | — | — |
| `valor_rs` | `NUMERIC(10, 2)` | NOT NULL | — | — |
| `descricao_servico` | `TEXT` | NOT NULL | — | — |
| `diferencial_1` | `TEXT` | NOT NULL | `''` | — |
| `diferencial_2` | `TEXT` | NOT NULL | `''` | — |
| `diferencial_3` | `TEXT` | NOT NULL | `''` | — |
| `alta_demanda` | `BOOLEAN` | NOT NULL | `FALSE` | — |
| `observacoes_ana` | `TEXT` | NOT NULL | `''` | — |
| `ativo` | `BOOLEAN` | NOT NULL | `TRUE` | — |
| `ultima_atualizacao` | `DATE` | NOT NULL | `CURRENT_DATE` | — |

## exames

> Origem: `062_exames_cirurgias_convenios_ana.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `nome_exame` | `TEXT` | UNIQUE, NOT NULL | — | — |
| `tipo_exame` | `TEXT` | NOT NULL | — | — |
| `convenio_aceito` | `BOOLEAN` | NOT NULL | `FALSE` | — |
| `valor_particular_rs` | `NUMERIC(10, 2)` | NOT NULL | — | — |
| `requer_pedido_medico` | `BOOLEAN` | NOT NULL | `FALSE` | — |
| `preparo_necessario` | `BOOLEAN` | NOT NULL | `FALSE` | — |
| `instrucoes_preparo_completas` | `TEXT` | NOT NULL | `''` | — |
| `tempo_resultado` | `TEXT` | NOT NULL | `''` | — |
| `local_realizacao` | `TEXT` | NOT NULL | `''` | — |
| `diferencial_1` | `TEXT` | NOT NULL | `''` | — |
| `diferencial_2` | `TEXT` | NOT NULL | `''` | — |
| `observacoes_ana` | `TEXT` | NOT NULL | `''` | — |
| `ativo` | `BOOLEAN` | NOT NULL | `TRUE` | — |
| `ultima_atualizacao` | `DATE` | NOT NULL | `CURRENT_DATE` | — |

## cirurgias_estimativas

> Origem: `062_exames_cirurgias_convenios_ana.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `procedimento` | `TEXT` | UNIQUE, NOT NULL | — | — |
| `descricao_procedimento` | `TEXT` | NOT NULL | — | — |
| `honorarios_equipe_rs` | `NUMERIC(10, 2)` | NOT NULL | — | — |
| `valor_internacao_rs` | `NUMERIC(10, 2)` | NOT NULL | — | — |
| `estimativa_total_rs` | `NUMERIC(10, 2)` | NOT NULL | — | — |
| `o_que_inclui_honorarios` | `TEXT` | NOT NULL | `''` | — |
| `o_que_inclui_internacao` | `TEXT` | NOT NULL | `''` | — |
| `diferencial_1` | `TEXT` | NOT NULL | `''` | — |
| `diferencial_2` | `TEXT` | NOT NULL | `''` | — |
| `caveat_obrigatorio_ana` | `TEXT` | NOT NULL | — | — |
| `observacoes_ana` | `TEXT` | NOT NULL | `''` | — |
| `ativo` | `BOOLEAN` | NOT NULL | `TRUE` | — |
| `ultima_atualizacao` | `DATE` | NOT NULL | `CURRENT_DATE` | — |

## ouvidoria_movimentos

> Origem: `064_ouvidoria_manifestacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `manifestacao_id` | `UUID` | NOT NULL | — | `ouvidoria_protocolos.id` |
| `ocorrido_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `estado_anterior` | `TEXT` | — | — | — |
| `estado_novo` | `TEXT` | NOT NULL | — | — |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `autor_nome` | `TEXT` | NOT NULL | — | — |
| `observacao` | `TEXT` | — | — | — |

**Indexes:**
- `idx_ouvidoria_movimentos_manifestacao` em `(manifestacao_id, ocorrido_em)` (de `064_ouvidoria_manifestacao.sql`)

## ouvidoria_acessos

> Origem: `064_ouvidoria_manifestacao.sql` (alterada em: 112_ouvidoria_triagem_email.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `manifestacao_id` | `UUID` | NOT NULL | — | `ouvidoria_protocolos.id` |
| `ocorrido_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `ator_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `ator_nome` | `TEXT` | NOT NULL | — | — |
| `acao` | `TEXT` | NOT NULL | — | — |
| `email_recebido_id` | `UUID` | — | — | `ouvidoria_emails_recebidos.id` |

**Indexes:**
- `idx_ouvidoria_acessos_manifestacao` em `(manifestacao_id, ocorrido_em DESC)` (de `064_ouvidoria_manifestacao.sql`)
- `idx_ouvidoria_acessos_email_recebido` em `(email_recebido_id, ocorrido_em DESC)` (de `112_ouvidoria_triagem_email.sql`)

## ouvidoria_prazos

> Origem: `065_ouvidoria_prazos_calendario.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `gravidade` | `TEXT` | NOT NULL | — | — |
| `marco` | `TEXT` | NOT NULL | — | — |
| `valor` | `INTEGER` | — | — | — |
| `unidade` | `TEXT` | NOT NULL | — | — |
| `atualizado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## ouvidoria_prazos_historico

> Origem: `065_ouvidoria_prazos_calendario.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `gravidade` | `TEXT` | NOT NULL | — | — |
| `marco` | `TEXT` | NOT NULL | — | — |
| `valor_anterior` | `INTEGER` | — | — | — |
| `unidade_anterior` | `TEXT` | — | — | — |
| `valor_novo` | `INTEGER` | — | — | — |
| `unidade_nova` | `TEXT` | NOT NULL | — | — |
| `qualquer` | `acao` | — | — | — |
| `e` | `a` | — | — | — |
| `apagar` | `quem` | — | — | — |
| `autor_nome` | `TEXT` | NOT NULL | — | — |
| `ocorrido_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_ouvidoria_prazos_historico_celula` em `(gravidade, marco, ocorrido_em DESC)` (de `065_ouvidoria_prazos_calendario.sql`)

## ouvidoria_feriados

> Origem: `065_ouvidoria_prazos_calendario.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `data` | `DATE` | PK | — | — |
| `nome` | `TEXT` | NOT NULL | — | — |
| `abrangencia` | `TEXT` | NOT NULL | — | — |

## ouvidoria_anexos

> Origem: `066_ouvidoria_registro_manual_anexos.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `manifestacao_id` | `UUID` | NOT NULL | — | `ouvidoria_protocolos.id` |
| `filename` | `TEXT` | NOT NULL | — | — |
| `content_type` | `TEXT` | NOT NULL | — | — |
| `o` | `mesmo` | NOT NULL | — | — |
| `storage_path` | `TEXT` | NOT NULL | — | — |
| `enviado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `enviado_por_nome` | `TEXT` | NOT NULL | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_ouvidoria_anexos_manifestacao` em `(manifestacao_id, created_at)` (de `066_ouvidoria_registro_manual_anexos.sql`)

## ouvidoria_setor_responsaveis

> Origem: `068_ouvidoria_responsaveis_notificacoes.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `setor` | `TEXT` | NOT NULL | — | — |
| `papel` | `TEXT` | NOT NULL | — | — |
| `nome` | `TEXT` | NOT NULL | — | — |
| `email` | `TEXT` | NOT NULL | — | — |
| `com` | `data` | — | — | — |
| `o` | `titular` | NOT NULL | `CURRENT_DATE` | — |
| `vigencia_fim` | `DATE` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_ouvidoria_setor_responsaveis_setor` em `(setor, papel)` (de `068_ouvidoria_responsaveis_notificacoes.sql`)

## ouvidoria_notificacoes

> Origem: `068_ouvidoria_responsaveis_notificacoes.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `manifestacao_id` | `UUID` | NOT NULL | — | `ouvidoria_protocolos.id` |
| `gatilho` | `TEXT` | NOT NULL | — | — |
| `destinatario_nome` | `TEXT` | NOT NULL | — | — |
| `destinatario_email` | `TEXT` | NOT NULL | — | — |
| `papel_destinatario` | `TEXT` | — | — | — |
| `para` | `o` | NOT NULL | `'agendada'` | — |
| `tentativas` | `INTEGER` | NOT NULL | `0` | — |
| `e` | `falha` | NOT NULL | `now()` | — |
| `enviada_em` | `TIMESTAMPTZ` | — | — | — |
| `ultimo_erro` | `TEXT` | — | — | — |
| `detalhe` | `TEXT` | — | — | — |
| `criada_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_ouvidoria_notificacoes_fila` em `(enviar_a_partir_de)` (de `068_ouvidoria_responsaveis_notificacoes.sql`)
- `idx_ouvidoria_notificacoes_manifestacao` em `(manifestacao_id, criada_em DESC)` (de `068_ouvidoria_responsaveis_notificacoes.sql`)

## ouvidoria_setor_tokens

> Origem: `069_ouvidoria_portal_setor.sql` (alterada em: 106_ouvidoria_token_do_setor_revogado.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `manifestacao_id` | `UUID` | NOT NULL | — | `ouvidoria_protocolos.id` |
| `destinatario_nome` | `TEXT` | NOT NULL | — | — |
| `destinatario_email` | `TEXT` | NOT NULL | — | — |
| `token_hash` | `TEXT` | NOT NULL | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `expira_em` | `TIMESTAMPTZ` | NOT NULL | `now() + interval '30 days'` | — |
| `usado_em` | `TIMESTAMPTZ` | — | — | — |
| `revogado_em` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `idx_ouvidoria_setor_tokens_hash` em `(token_hash)` (de `069_ouvidoria_portal_setor.sql`)
- `idx_ouvidoria_setor_tokens_vigente` em `(manifestacao_id, destinatario_email)` (de `069_ouvidoria_portal_setor.sql`)
- `idx_ouvidoria_setor_tokens_destinatario` em `(manifestacao_id, destinatario_email)` (de `070_ouvidoria_setor_tokens_multiplos.sql`)

## ouvidoria_prorrogacoes

> Origem: `073_ouvidoria_prorrogacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `manifestacao_id` | `UUID` | NOT NULL | — | `ouvidoria_protocolos.id` |
| `justificativa` | `TEXT` | NOT NULL | — | — |
| `dias_uteis_pedidos` | `INTEGER` | NOT NULL | — | — |
| `e` | `sem` | — | — | — |
| `prazo_novo` | `TIMESTAMPTZ` | — | — | — |
| `status` | `TEXT` | NOT NULL | `'pendente'` | — |
| `solicitada_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `solicitante_nome` | `TEXT` | NOT NULL | — | — |
| `solicitante_email` | `TEXT` | — | — | — |
| `decidida_em` | `TIMESTAMPTZ` | — | — | — |
| `decidida_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `decidida_por_nome` | `TEXT` | — | — | — |
| `decisao_justificativa` | `TEXT` | — | — | — |

**Indexes:**
- `idx_ouvidoria_prorrogacoes_unica` em `(manifestacao_id)` (de `073_ouvidoria_prorrogacao.sql`)

## ouvidoria_tentativas_contato

> Origem: `075_ouvidoria_aguardando_manifestante.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `manifestacao_id` | `UUID` | NOT NULL | — | `ouvidoria_protocolos.id` |
| `tentada_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `canal` | `TEXT` | NOT NULL | — | — |
| `observacao` | `TEXT` | — | — | — |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `autor_nome` | `TEXT` | NOT NULL | — | — |

**Indexes:**
- `idx_ouvidoria_tentativas_manifestacao` em `(manifestacao_id, tentada_em)` (de `075_ouvidoria_aguardando_manifestante.sql`)

## ouvidoria_relatorios

> Origem: `080_ouvidoria_relatorios.sql` (alterada em: 080_ouvidoria_relatorios.sql, 083_ouvidoria_relatorio_sugestoes_ia.sql, 087_ouvidoria_relatorio_fila_recuperacao.sql, 088_ouvidoria_relatorio_entregas.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `e` | `o` | UNIQUE, NOT NULL | — | — |
| `periodo_inicio` | `DATE` | NOT NULL | — | — |
| `periodo_fim` | `DATE` | NOT NULL | — | — |
| `no` | `relogio` | NOT NULL | — | — |
| `gerado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `sem` | `nunca` | — | — | — |
| `quem` | `recebeu` | — | — | — |
| `os` | `destinatarios` | NOT NULL | `'{}'` | — |
| `e` | `quantas` | — | — | — |
| `um` | `documento` | — | — | — |
| `reenvios` | `INTEGER` | NOT NULL | `0` | — |
| `ou` | `o` | — | — | — |
| `reenviado_em` | `TIMESTAMPTZ` | — | — | — |
| `quando` | `e` | — | — | — |
| `e` | `so` | — | — | — |
| `sugestoes` | `JSONB` | — | — | — |
| `sugestoes_aviso` | `TEXT` | — | — | — |
| `tentativas` | `INTEGER` | NOT NULL | `0` | — |
| `desistido_em` | `TIMESTAMPTZ` | — | — | — |
| `entregas` | `JSONB` | NOT NULL | `'[]'::jsonb` | — |

**Indexes:**
- `idx_ouvidoria_relatorios_competencia` em `(competencia)` (de `080_ouvidoria_relatorios.sql`)
- `idx_ouvidoria_relatorios_nao_enviados` em `(periodo_fim DESC)` (de `080_ouvidoria_relatorios.sql`)
- `idx_ouvidoria_relatorios_periodo` em `(periodo_fim DESC)` (de `080_ouvidoria_relatorios.sql`)
- `idx_ouvidoria_relatorios_fila_recuperacao` em `(tentativas ASC, periodo_fim ASC)` (de `087_ouvidoria_relatorio_fila_recuperacao.sql`)

## ouvidoria_nota_externa

> Origem: `082_ouvidoria_nota_externa.sql` (alterada em: 137_ouvidoria_nota_do_google_automatica.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `fonte` | `TEXT` | NOT NULL | — | — |
| `nota` | `NUMERIC(4,2)` | NOT NULL | — | — |
| `no` | `banco` | — | — | — |
| `um` | `script` | — | — | — |
| `no` | `relogio` | — | — | — |
| `e` | `e` | NOT NULL | — | — |
| `e` | `o` | — | — | `participantes.id` |
| `registrada_por_nome` | `TEXT` | NOT NULL | `''` | — |
| `criada_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `total_avaliacoes` | `INTEGER` | NOT NULL | `'manual'` | — |

**Indexes:**
- `idx_ouvidoria_nota_externa_fonte` em `(fonte, registrada_em DESC)` (de `082_ouvidoria_nota_externa.sql`)

## ouvidoria_pontos

> Origem: `085_ouvidoria_pontos_de_escuta.sql` (alterada em: 135_ouvidoria_ponto_nome_publico_cartaz_a4.sql, 142_ouvidoria_convite_google_no_qr.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `setor` | `TEXT` | NOT NULL | — | — |
| `ponto` | `TEXT` | NOT NULL | — | — |
| `ativo` | `BOOLEAN` | NOT NULL | `TRUE` | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `criado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `e` | `nao` | — | — | — |
| `e` | `o` | — | — | — |
| `nome_publico` | `TEXT` | — | — | — |
| `descricao_local` | `TEXT` | — | — | — |
| `titulo_cartaz` | `TEXT` | NOT NULL | `'atendimento_hoje'` | — |
| `codigo_controle` | `TEXT` | — | — | — |
| `ala_internacao` | `BOOLEAN` | NOT NULL | `FALSE` | — |
| `google_teste_ativo` | `BOOLEAN` | NOT NULL | `FALSE` | — |

**Indexes:**
- `idx_ouvidoria_pontos_codigo` em `(codigo)` (de `085_ouvidoria_pontos_de_escuta.sql`)
- `idx_ouvidoria_pontos_setor` em `(setor, ponto)` (de `085_ouvidoria_pontos_de_escuta.sql`)

## tecnologia_produtos

> Origem: `102_tecnologia_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `nome` | `TEXT` | NOT NULL | — | — |
| `ativo` | `BOOLEAN` | NOT NULL | `true` | — |
| `dono_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `ordem` | `INTEGER` | NOT NULL | `0` | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `atualizado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `tecnologia_produtos_nome_lower_idx` em `((lower(nome)` (de `102_tecnologia_fundacao.sql`)

## tecnologia_demandas

> Origem: `102_tecnologia_fundacao.sql` (alterada em: 103_tecnologia_vinculo.sql, 115_tecnologia_anexos_e_em_producao.sql, 128_tecnologia_envio_falhou.sql, 130_tecnologia_adr_0084.sql, 133_tecnologia_demonstracao.sql, 134_tecnologia_numero_da_demanda.sql, 145_tecnologia_projeto_da_demanda.sql, 163_tecnologia_projeto_novo.sql, 164_tecnologia_atalho_do_plano.sql, 237_achei_um_problema.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `titulo` | `TEXT` | NOT NULL | — | — |
| `descricao` | `TEXT` | — | — | — |
| `tipo` | `TEXT` | NOT NULL | — | — |
| `produto_id` | `UUID` | NOT NULL | — | `tecnologia_produtos.id` |
| `estado` | `TEXT` | NOT NULL | `'nova'` | — |
| `responsavel_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `prioridade` | `TEXT` | NOT NULL | `'normal'` | — |
| `prazo` | `DATE` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `atualizado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `concluida_em` | `TIMESTAMPTZ` | — | — | — |
| `concluida_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `cancelada_em` | `TIMESTAMPTZ` | — | — | — |
| `cancelada_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `github_issue_numero` | `INTEGER` | — | — | — |
| `etapa` | `TEXT` | NOT NULL | `'registrada'` | — |
| `partes_entregues` | `INTEGER` | — | — | — |
| `partes_total` | `INTEGER` | — | — | — |
| `o_que_muda` | `JSONB` | — | — | — |
| `partes` | `JSONB` | — | — | — |
| `github_foto` | `JSONB` | — | — | — |
| `github_sincronizado_em` | `TIMESTAMPTZ` | — | — | — |
| `vinculado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `versao_em_producao` | `TEXT` | — | — | — |
| `entregue_em` | `TIMESTAMPTZ` | — | — | — |
| `envio_estado` | `TEXT` | — | — | — |
| `envio_motivo` | `TEXT` | — | — | — |
| `envio_em` | `TIMESTAMPTZ` | — | — | — |
| `origem` | `TEXT` | NOT NULL | `'diretor'` | — |
| `apagada_em` | `TIMESTAMPTZ` | — | — | — |
| `apagada_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `em_producao_em` | `TIMESTAMPTZ` | — | — | — |
| `demonstracao_url` | `TEXT` | — | — | — |
| `demonstracao_em` | `TIMESTAMPTZ` | — | — | — |
| `numero` | `BIGINT` | — | — | — |
| `projeto` | `TEXT` | NOT NULL | `'hospital'` | — |
| `projeto_nome` | `TEXT` | — | — | — |
| `raiz_url` | `TEXT` | — | — | — |
| `apresentacao_url` | `TEXT` | — | — | — |
| `plano_validado` | `BOOLEAN` | NOT NULL | `false` | — |
| `pedido_origem_id` | `uuid` | — | — | `tecnologia_perguntas.id` |
| `demanda_origem_id` | `uuid` | — | — | `tecnologia_demandas.id` |

**Indexes:**
- `idx_tecnologia_demandas_estado` em `(estado)` (de `102_tecnologia_fundacao.sql`)
- `idx_tecnologia_demandas_responsavel` em `(responsavel_id)` (de `102_tecnologia_fundacao.sql`)
- `idx_tecnologia_demandas_produto` em `(produto_id)` (de `102_tecnologia_fundacao.sql`)
- `tecnologia_demandas_github_issue_numero_idx` em `(github_issue_numero)` (de `103_tecnologia_vinculo.sql`)
- `tecnologia_demandas_projeto_github_issue_numero_idx` em `(projeto, github_issue_numero)` (de `145_tecnologia_projeto_da_demanda.sql`)
- `tecnologia_demandas_pedido_origem_id_idx` em `(pedido_origem_id)` (de `237_achei_um_problema.sql`)
- `tecnologia_demandas_demanda_origem_id_idx` em `(demanda_origem_id)` (de `237_achei_um_problema.sql`)

## tecnologia_conversas

> Origem: `102_tecnologia_fundacao.sql` (alterada em: 104_tecnologia_conversa_espelhada.sql, 105_tecnologia_mencoes_da_correcao.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `demanda_id` | `UUID` | NOT NULL | — | `tecnologia_demandas.id` |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `linha` | `TEXT` | NOT NULL | `'resposta'` | — |
| `texto` | `TEXT` | NOT NULL | — | — |
| `mencoes` | `VARCHAR(10)[]` | NOT NULL | `'{}'` | — |
| `movimento_campo` | `TEXT` | — | — | — |
| `movimento_de` | `TEXT` | — | — | — |
| `movimento_para` | `TEXT` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `editado_em` | `TIMESTAMPTZ` | — | — | — |
| `github_comentario_id` | `BIGINT` | — | — | — |
| `mencoes_da_correcao` | `VARCHAR(10)[]` | — | — | — |

**Indexes:**
- `idx_tecnologia_conversas_demanda` em `(demanda_id, criado_em)` (de `102_tecnologia_fundacao.sql`)

## ouvidoria_emails_recebidos_anexos

> Origem: `112_ouvidoria_triagem_email.sql` (alterada em: 112_ouvidoria_triagem_email.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `email_recebido_id` | `UUID` | NOT NULL | — | `ouvidoria_emails_recebidos.id` |
| `resend_anexo_id` | `TEXT` | NOT NULL | — | — |
| `filename` | `TEXT` | NOT NULL | — | — |
| `content_type` | `TEXT` | NOT NULL | — | — |
| `tamanho_bytes` | `BIGINT` | — | — | — |
| `storage_path` | `TEXT` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `motivo_sem_binario` | `TEXT` | — | — | — |

## migracoes_aplicadas

> Origem: `114_migracoes_aplicadas.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `numero` | `INTEGER` | PK | — | — |
| `aplicada_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## tecnologia_anexos

> Origem: `115_tecnologia_anexos_e_em_producao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `demanda_id` | `UUID` | NOT NULL | — | `tecnologia_demandas.id` |
| `ordem` | `INTEGER` | NOT NULL | — | — |
| `storage_path` | `TEXT` | NOT NULL | — | — |
| `nome_original` | `TEXT` | NOT NULL | — | — |
| `content_type` | `TEXT` | NOT NULL | — | — |
| `tamanho_bytes` | `BIGINT` | NOT NULL | — | — |
| `anexado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `conversa_id` | `UUID` | — | — | `tecnologia_conversas.id` |
| `apagado_em` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `idx_tecnologia_anexos_conversa` em `(conversa_id)` (de `115_tecnologia_anexos_e_em_producao.sql`)

## cm_perfil_permissao

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `perfil` | `TEXT` | NOT NULL | — | — |
| `permissao` | `TEXT` | NOT NULL | — | — |
| `ligada` | `BOOLEAN` | NOT NULL | `false` | — |

## cm_operadora

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `sigla` | `TEXT` | UNIQUE, NOT NULL | — | — |
| `nome` | `TEXT` | NOT NULL | — | — |
| `situacao` | `TEXT` | NOT NULL | `'SEM_MEMORIA'` | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## cm_operadora_plano

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `operadora_id` | `UUID` | NOT NULL | — | `cm_operadora.id` |
| `nome_mv` | `TEXT` | NOT NULL | — | — |
| `coluna_preco` | `TEXT` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_operadora_plano_nome_mv` em `((lower(nome_mv)` (de `116_contas_medicas_fundacao.sql`)

## cm_memoria_versao

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `operadora_id` | `UUID` | NOT NULL | — | `cm_operadora.id` |
| `versao` | `TEXT` | NOT NULL | — | — |
| `parametros_json` | `JSONB` | NOT NULL | `'{}'::jsonb` | — |
| `texto_md` | `TEXT` | — | — | — |
| `vigente` | `BOOLEAN` | NOT NULL | `false` | — |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `resumo` | `TEXT` | — | — | — |

**Indexes:**
- `idx_cm_memoria_versao_vigente` em `(operadora_id)` (de `116_contas_medicas_fundacao.sql`)

## cm_regra

> Origem: `116_contas_medicas_fundacao.sql` (alterada em: 118_contas_medicas_gestao.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `operadora_id` | `UUID` | NOT NULL | — | `cm_operadora.id` |
| `memoria_versao_id` | `UUID` | — | — | `cm_memoria_versao.id` |
| `codigo` | `TEXT` | NOT NULL | — | — |
| `secao` | `TEXT` | — | — | — |
| `texto` | `TEXT` | NOT NULL | — | — |
| `tipo` | `TEXT` | — | — | — |
| `origem` | `TEXT` | — | — | — |
| `status` | `TEXT` | NOT NULL | `'PENDENTE'` | — |
| `contrato_diz` | `TEXT` | — | — | — |
| `validado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `validado_em` | `TIMESTAMPTZ` | — | — | — |
| `ativa` | `BOOLEAN` | NOT NULL | `true` | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `modelo_id` | `TEXT` | — | — | — |

**Indexes:**
- `idx_cm_regra_operadora_codigo` em `(operadora_id, codigo)` (de `116_contas_medicas_fundacao.sql`)
- `idx_cm_regra_modelo` em `(modelo_id)` (de `118_contas_medicas_gestao.sql`)

## cm_tabela_preco

> Origem: `116_contas_medicas_fundacao.sql` (alterada em: 118_contas_medicas_gestao.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `nome` | `TEXT` | NOT NULL | — | — |
| `tipo` | `TEXT` | — | — | — |
| `versao` | `TEXT` | — | — | — |
| `vigencia_inicio` | `DATE` | — | — | — |
| `vigencia_fim` | `DATE` | — | — | — |
| `situacao` | `TEXT` | — | — | — |
| `arquivo_nome` | `TEXT` | — | — | — |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `mapeamento_json` | `JSONB` | — | — | — |
| `arquivo_original` | `TEXT` | — | — | — |

## cm_tabela_preco_item

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `tabela_id` | `UUID` | NOT NULL | — | `cm_tabela_preco.id` |
| `codigo` | `TEXT` | NOT NULL | — | — |
| `codigo_alternativo` | `TEXT` | — | — | — |
| `descricao` | `TEXT` | — | — | — |
| `grupo` | `TEXT` | — | — | — |
| `unidade` | `TEXT` | — | — | — |
| `precos_json` | `JSONB` | NOT NULL | `'{}'::jsonb` | — |
| `extra_json` | `JSONB` | NOT NULL | `'{}'::jsonb` | — |

**Indexes:**
- `idx_cm_tabela_preco_item_tabela_codigo` em `(tabela_id, codigo)` (de `116_contas_medicas_fundacao.sql`)

## cm_operadora_tabela

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `operadora_id` | `UUID` | NOT NULL | — | `cm_operadora.id` |
| `categoria` | `TEXT` | NOT NULL | — | — |
| `tabela_id` | `UUID` | NOT NULL | — | `cm_tabela_preco.id` |
| `regra_uso_json` | `JSONB` | NOT NULL | `'{}'::jsonb` | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_operadora_tabela_operadora` em `(operadora_id, categoria)` (de `116_contas_medicas_fundacao.sql`)

## cm_setor

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `nome_mv` | `TEXT` | NOT NULL | — | — |
| `acomodacao` | `TEXT` | — | — | — |
| `grupo_gases` | `TEXT` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_setor_nome_mv` em `((lower(nome_mv)` (de `116_contas_medicas_fundacao.sql`)

## cm_item_dicionario

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `termo` | `TEXT` | NOT NULL | — | — |
| `codigo_conta` | `TEXT` | — | — | — |
| `descricao_conta` | `TEXT` | — | — | — |
| `unidade_cobranca` | `TEXT` | — | — | — |
| `conteudo_por_unidade` | `TEXT` | — | — | — |
| `origem` | `TEXT` | NOT NULL | `'GESTAO'` | — |
| `situacao` | `TEXT` | NOT NULL | `'PROPOSTO'` | — |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_item_dicionario_termo` em `((lower(termo)` (de `116_contas_medicas_fundacao.sql`)

## cm_envio

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `usuario_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## cm_atendimento

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `numero_atendimento` | `TEXT` | NOT NULL | — | — |
| `paciente_rotulo` | `TEXT` | — | — | — |
| `idade_anos` | `INTEGER` | — | — | — |
| `operadora_id` | `UUID` | — | — | `cm_operadora.id` |
| `plano` | `TEXT` | — | — | — |
| `coluna_preco` | `TEXT` | — | — | — |
| `acomodacao_contratada` | `TEXT` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_atendimento_numero` em `(numero_atendimento)` (de `116_contas_medicas_fundacao.sql`)

## cm_arquivo

> Origem: `116_contas_medicas_fundacao.sql` (alterada em: 124_contas_medicas_etapa_do_processamento.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `envio_id` | `UUID` | NOT NULL | — | `cm_envio.id` |
| `tipo` | `TEXT` | NOT NULL | — | — |
| `atendimento_id` | `UUID` | — | — | `cm_atendimento.id` |
| `numero_atendimento` | `TEXT` | — | — | — |
| `paginas` | `INTEGER` | — | — | — |
| `chave_bucket` | `TEXT` | — | — | — |
| `hash` | `TEXT` | — | — | — |
| `apagar_em` | `TIMESTAMPTZ` | — | — | — |
| `apagado_em` | `TIMESTAMPTZ` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `paginas_ocr` | `INTEGER` | — | — | — |

**Indexes:**
- `idx_cm_arquivo_apagar_em` em `(apagar_em)` (de `116_contas_medicas_fundacao.sql`)

## cm_eventos

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `atendimento_id` | `UUID` | NOT NULL | — | `cm_atendimento.id` |
| `eventos_json` | `JSONB` | NOT NULL | `'{}'::jsonb` | — |
| `prontuario_ate` | `DATE` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_eventos_atendimento` em `(atendimento_id)` (de `116_contas_medicas_fundacao.sql`)

## cm_prescricao

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `atendimento_id` | `UUID` | NOT NULL | — | `cm_atendimento.id` |
| `data` | `DATE` | — | — | — |
| `hora` | `TIME` | — | — | — |
| `subtipo` | `TEXT` | — | — | — |
| `pagina` | `INTEGER` | — | — | — |

**Indexes:**
- `idx_cm_prescricao_atendimento` em `(atendimento_id, data)` (de `116_contas_medicas_fundacao.sql`)

## cm_prescricao_item

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `prescricao_id` | `UUID` | NOT NULL | — | `cm_prescricao.id` |
| `secao` | `TEXT` | — | — | — |
| `n` | `INTEGER` | — | — | — |
| `nome` | `TEXT` | — | — | — |
| `generico` | `TEXT` | — | — | — |
| `colunas` | `JSONB` | — | — | — |
| `doses_por_dia` | `NUMERIC(10, 2)` | — | — | — |
| `se_necessario` | `BOOLEAN` | NOT NULL | `false` | — |
| `suspenso` | `BOOLEAN` | NOT NULL | `false` | — |
| `obs` | `TEXT` | — | — | — |
| `componentes_json` | `JSONB` | — | — | — |
| `pedido` | `TEXT` | — | — | — |

**Indexes:**
- `idx_cm_prescricao_item_prescricao` em `(prescricao_id)` (de `116_contas_medicas_fundacao.sql`)

## cm_cirurgia

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `atendimento_id` | `UUID` | NOT NULL | — | `cm_atendimento.id` |
| `procedimentos_json` | `JSONB` | — | — | — |
| `inicio` | `TIMESTAMPTZ` | — | — | — |
| `fim` | `TIMESTAMPTZ` | — | — | — |
| `anestesia_inicio` | `TIMESTAMPTZ` | — | — | — |
| `anestesia_fim` | `TIMESTAMPTZ` | — | — | — |
| `tecnica` | `TEXT` | — | — | — |
| `gases_json` | `JSONB` | — | — | — |
| `medicamentos_ficha_json` | `JSONB` | — | — | — |

**Indexes:**
- `idx_cm_cirurgia_atendimento` em `(atendimento_id)` (de `116_contas_medicas_fundacao.sql`)

## cm_glicemia_dia

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `atendimento_id` | `UUID` | NOT NULL | — | `cm_atendimento.id` |
| `data` | `DATE` | NOT NULL | — | — |
| `quantidade` | `INTEGER` | NOT NULL | — | — |

## cm_conta

> Origem: `116_contas_medicas_fundacao.sql` (alterada em: 117_contas_medicas_ia.sql, 122_contas_medicas_codigo_do_erro.sql, 124_contas_medicas_etapa_do_processamento.sql, 176_contas_medicas_arquivar_por_competencia.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `atendimento_id` | `UUID` | NOT NULL | — | `cm_atendimento.id` |
| `arquivo_id` | `UUID` | — | — | `cm_arquivo.id` |
| `numero_conta` | `TEXT` | — | — | — |
| `parcial_ordem` | `INTEGER` | — | — | — |
| `periodo_inicio` | `DATE` | — | — | — |
| `periodo_fim` | `DATE` | — | — | — |
| `total_lancado` | `NUMERIC(14, 2)` | — | — | — |
| `situacao` | `TEXT` | NOT NULL | `'AGUARDANDO_ARQUIVO'` | — |
| `erro_motivo` | `TEXT` | — | — | — |
| `processando_desde` | `TIMESTAMPTZ` | — | — | — |
| `tentativas` | `INTEGER` | NOT NULL | `0` | — |
| `parecer_parcial` | `BOOLEAN` | NOT NULL | `false` | — |
| `faltantes` | `JSONB` | — | — | — |
| `nota_bruta` | `NUMERIC(6, 2)` | — | — | — |
| `nota_entrada` | `NUMERIC(6, 2)` | — | — | — |
| `valor_apontado` | `NUMERIC(14, 2)` | — | — | — |
| `valor_em_validacao` | `NUMERIC(14, 2)` | — | — | — |
| `faturista_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `ordem_fila` | `BIGINT` | — | — | — |
| `enviada_em` | `TIMESTAMPTZ` | — | — | — |
| `pronta_em` | `TIMESTAMPTZ` | — | — | — |
| `aberta_em` | `TIMESTAMPTZ` | — | — | — |
| `concluida_em` | `TIMESTAMPTZ` | — | — | — |
| `memoria_versao_id` | `UUID` | — | — | `cm_memoria_versao.id` |
| `modelo_ia` | `TEXT` | — | — | — |
| `tokens_entrada` | `INTEGER` | — | — | — |
| `tokens_saida` | `INTEGER` | — | — | — |
| `tokens_cache` | `INTEGER` | — | — | — |
| `custo_usd` | `NUMERIC(10, 4)` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `nota_saida` | `NUMERIC(6, 2)` | — | — | — |
| `reenviada_em` | `TIMESTAMPTZ` | — | — | — |
| `erro_codigo` | `TEXT` | — | — | — |
| `erro_detalhe` | `JSONB` | — | — | — |
| `etapa_atual` | `TEXT` | — | — | — |
| `etapa_desde` | `TIMESTAMPTZ` | — | — | — |
| `etapa_parte` | `INTEGER` | — | — | — |
| `etapa_partes` | `INTEGER` | — | — | — |
| `arquivada_em` | `TIMESTAMPTZ` | — | — | — |
| `arquivada_por` | `VARCHAR(10)` | — | — | `participantes.id` |

**Indexes:**
- `idx_cm_conta_faturista_situacao_ordem` em `(faturista_id, situacao, ordem_fila)` (de `116_contas_medicas_fundacao.sql`)
- `idx_cm_conta_atendimento` em `(atendimento_id)` (de `116_contas_medicas_fundacao.sql`)
- `idx_cm_conta_concluidas_nao_arquivadas` em `(situacao, ordem_fila)` (de `176_contas_medicas_arquivar_por_competencia.sql`)

## cm_conta_item

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `conta_id` | `UUID` | NOT NULL | — | `cm_conta.id` |
| `ordem` | `INTEGER` | — | — | — |
| `data` | `DATE` | — | — | — |
| `grupo_conta` | `TEXT` | — | — | — |
| `setor` | `TEXT` | — | — | — |
| `grupo_procedimento` | `TEXT` | — | — | — |
| `codigo` | `TEXT` | — | — | — |
| `descricao` | `TEXT` | — | — | — |
| `quantidade` | `NUMERIC(14, 4)` | — | — | — |
| `unidade` | `TEXT` | — | — | — |
| `valor_unitario` | `NUMERIC(14, 4)` | — | — | — |
| `valor_total` | `NUMERIC(14, 2)` | — | — | — |
| `percentual` | `NUMERIC(7, 2)` | — | — | — |
| `preco_tabela` | `NUMERIC(14, 4)` | — | — | — |
| `situacao_preco` | `TEXT` | — | — | — |

**Indexes:**
- `idx_cm_conta_item_conta` em `(conta_id)` (de `116_contas_medicas_fundacao.sql`)

## cm_guia_linha

> Origem: `116_contas_medicas_fundacao.sql` (alterada em: 119_contas_medicas_versao_da_tabela.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `conta_id` | `UUID` | NOT NULL | — | `cm_conta.id` |
| `ordem` | `INTEGER` | — | — | — |
| `acao` | `TEXT` | NOT NULL | — | — |
| `data` | `DATE` | — | — | — |
| `data_fim` | `DATE` | — | — | — |
| `setor` | `TEXT` | — | — | — |
| `codigo` | `TEXT` | — | — | — |
| `descricao` | `TEXT` | — | — | — |
| `quantidade_lancada` | `NUMERIC(14, 4)` | — | — | — |
| `quantidade_devida` | `NUMERIC(14, 4)` | — | — | — |
| `preco_lancado` | `NUMERIC(14, 4)` | — | — | — |
| `preco_tabela` | `NUMERIC(14, 4)` | — | — | — |
| `valor_diferenca` | `NUMERIC(14, 2)` | — | — | — |
| `regra_codigo` | `TEXT` | — | — | — |
| `motivo` | `TEXT` | — | — | — |
| `evidencia_pagina` | `INTEGER` | — | — | — |
| `evidencia_trecho` | `TEXT` | — | — | — |
| `nivel_evidencia` | `TEXT` | — | — | — |
| `causa_raiz` | `TEXT` | — | — | — |
| `confianca` | `TEXT` | — | — | — |
| `origem` | `TEXT` | NOT NULL | `'CODIGO'` | — |
| `estado` | `TEXT` | NOT NULL | `'ABERTA'` | — |
| `motivo_nao_procede` | `TEXT` | — | — | — |
| `texto_nao_procede` | `TEXT` | — | — | — |
| `marcado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `marcado_em` | `TIMESTAMPTZ` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `tabela_id` | `UUID` | — | — | `cm_tabela_preco.id` |

**Indexes:**
- `idx_cm_guia_linha_conta` em `(conta_id)` (de `116_contas_medicas_fundacao.sql`)
- `idx_cm_guia_linha_causa_raiz_data` em `(causa_raiz, data)` (de `117_contas_medicas_ia.sql`)
- `idx_cm_guia_linha_tabela` em `(tabela_id)` (de `119_contas_medicas_versao_da_tabela.sql`)

## cm_observacao

> Origem: `116_contas_medicas_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `conta_id` | `UUID` | NOT NULL | — | `cm_conta.id` |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `texto` | `TEXT` | NOT NULL | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_observacao_conta` em `(conta_id)` (de `116_contas_medicas_fundacao.sql`)

## cm_chamada_ia

> Origem: `117_contas_medicas_ia.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `conta_id` | `UUID` | — | — | `cm_conta.id` |
| `atendimento_id` | `UUID` | — | — | `cm_atendimento.id` |
| `passo` | `TEXT` | NOT NULL | — | — |
| `modelo` | `TEXT` | NOT NULL | — | — |
| `tokens_entrada` | `INTEGER` | NOT NULL | `0` | — |
| `tokens_saida` | `INTEGER` | NOT NULL | `0` | — |
| `tokens_cache` | `INTEGER` | NOT NULL | `0` | — |
| `custo_usd` | `NUMERIC(12, 6)` | NOT NULL | `0` | — |
| `duracao_ms` | `INTEGER` | NOT NULL | `0` | — |
| `tentativas` | `INTEGER` | NOT NULL | `1` | — |
| `sucesso` | `BOOLEAN` | NOT NULL | `true` | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_chamada_ia_conta` em `(conta_id)` (de `117_contas_medicas_ia.sql`)
- `idx_cm_chamada_ia_criado_em` em `(criado_em)` (de `117_contas_medicas_ia.sql`)

## cm_linha_formulario

> Origem: `117_contas_medicas_ia.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `familia` | `TEXT` | NOT NULL | — | — |
| `linha` | `TEXT` | NOT NULL | — | — |
| `contagem` | `INTEGER` | NOT NULL | `0` | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `atualizado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## cm_registro

> Origem: `118_contas_medicas_gestao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `data` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `entidade` | `TEXT` | NOT NULL | — | — |
| `entidade_id` | `TEXT` | NOT NULL | — | — |
| `antes_json` | `JSONB` | — | — | — |
| `depois_json` | `JSONB` | — | — | — |

**Indexes:**
- `idx_cm_registro_entidade` em `(entidade, entidade_id, data DESC)` (de `118_contas_medicas_gestao.sql`)

## cm_regra_historico

> Origem: `118_contas_medicas_gestao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `regra_id` | `UUID` | NOT NULL | — | `cm_regra.id` |
| `memoria_versao_id` | `UUID` | — | — | `cm_memoria_versao.id` |
| `texto_anterior` | `TEXT` | — | — | — |
| `texto_novo` | `TEXT` | NOT NULL | — | — |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_regra_historico_regra` em `(regra_id, criado_em DESC)` (de `118_contas_medicas_gestao.sql`)

## cm_validacao_tema

> Origem: `118_contas_medicas_gestao.sql` (alterada em: 126_contas_medicas_auditor.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `operadora_id` | `UUID` | — | — | `cm_operadora.id` |
| `tipo` | `TEXT` | NOT NULL | — | — |
| `regra_codigo` | `TEXT` | — | — | — |
| `codigo_item` | `TEXT` | — | — | — |
| `item_dicionario_id` | `UUID` | — | — | `cm_item_dicionario.id` |
| `titulo` | `TEXT` | NOT NULL | — | — |
| `estado` | `TEXT` | NOT NULL | `'ABERTO'` | — |
| `decisao` | `TEXT` | — | — | — |
| `resposta` | `TEXT` | — | — | — |
| `leitura_ia` | `TEXT` | — | — | — |
| `decidido_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `decidido_em` | `TIMESTAMPTZ` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `recomendacao` | `TEXT` | — | — | — |
| `recomendacao_motivo` | `TEXT` | — | — | — |
| `recomendacao_prova_id` | `UUID` | — | — | `cm_prova.id` |
| `recomendado_em` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `idx_cm_validacao_tema_estado` em `(estado, tipo)` (de `118_contas_medicas_gestao.sql`)

## cm_validacao_tema_linha

> Origem: `118_contas_medicas_gestao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `tema_id` | `UUID` | NOT NULL | — | `cm_validacao_tema.id` |
| `guia_linha_id` | `UUID` | — | — | `cm_guia_linha.id` |
| `observacao_id` | `UUID` | — | — | `cm_observacao.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_validacao_tema_linha_tema` em `(tema_id)` (de `118_contas_medicas_gestao.sql`)
- `idx_cm_validacao_tema_linha_guia` em `(tema_id, guia_linha_id)` (de `118_contas_medicas_gestao.sql`)

## cm_cenario

> Origem: `118_contas_medicas_gestao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `codigo` | `TEXT` | UNIQUE, NOT NULL | — | — |
| `nome` | `TEXT` | NOT NULL | — | — |
| `operadora_id` | `UUID` | — | — | `cm_operadora.id` |
| `gatilho_texto` | `TEXT` | NOT NULL | — | — |
| `orientacao` | `TEXT` | — | — | — |
| `ativo` | `BOOLEAN` | NOT NULL | `true` | — |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## cm_cenario_item

> Origem: `118_contas_medicas_gestao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `cenario_id` | `UUID` | NOT NULL | — | `cm_cenario.id` |
| `codigo` | `TEXT` | NOT NULL | — | — |
| `descricao` | `TEXT` | — | — | — |
| `quantidade` | `NUMERIC(14, 4)` | NOT NULL | `1` | — |

**Indexes:**
- `idx_cm_cenario_item_cenario` em `(cenario_id)` (de `118_contas_medicas_gestao.sql`)

## cm_lembrete

> Origem: `118_contas_medicas_gestao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `conta_id` | `UUID` | NOT NULL | — | `cm_conta.id` |
| `cenario_id` | `UUID` | NOT NULL | — | `cm_cenario.id` |
| `data` | `DATE` | — | — | — |
| `setor` | `TEXT` | — | — | — |
| `evidencia_pagina` | `INTEGER` | — | — | — |
| `evidencia_trecho` | `TEXT` | — | — | — |
| `estado` | `TEXT` | NOT NULL | `'ABERTO'` | — |
| `observacao` | `TEXT` | — | — | — |
| `marcado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `marcado_em` | `TIMESTAMPTZ` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_lembrete_conta` em `(conta_id)` (de `118_contas_medicas_gestao.sql`)
- `idx_cm_lembrete_estado` em `(estado, criado_em)` (de `118_contas_medicas_gestao.sql`)

## cm_lembrete_item

> Origem: `118_contas_medicas_gestao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `lembrete_id` | `UUID` | NOT NULL | — | `cm_lembrete.id` |
| `codigo` | `TEXT` | NOT NULL | — | — |
| `descricao` | `TEXT` | — | — | — |
| `quantidade` | `NUMERIC(14, 4)` | — | — | — |
| `preco_tabela` | `NUMERIC(14, 4)` | — | — | — |
| `valor` | `NUMERIC(14, 2)` | — | — | — |

**Indexes:**
- `idx_cm_lembrete_item_lembrete` em `(lembrete_id)` (de `118_contas_medicas_gestao.sql`)

## cm_contrato

> Origem: `118_contas_medicas_gestao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `operadora_id` | `UUID` | UNIQUE, NOT NULL | — | `cm_operadora.id` |
| `data_assinatura` | `DATE` | — | — | — |
| `aditivo_numero` | `TEXT` | — | — | — |
| `aditivo_data` | `DATE` | — | — | — |
| `vigencia_inicio` | `DATE` | — | — | — |
| `vencimento` | `DATE` | — | — | — |
| `vencimento_calculado` | `BOOLEAN` | NOT NULL | `false` | — |
| `vencimento_e_negociacao` | `BOOLEAN` | NOT NULL | `false` | — |
| `aviso_dias` | `INTEGER` | — | — | — |
| `arquivo` | `TEXT` | — | — | — |
| `confirmado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `confirmado_em` | `TIMESTAMPTZ` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## cm_aviso

> Origem: `118_contas_medicas_gestao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `contrato_id` | `UUID` | NOT NULL | — | `cm_contrato.id` |
| `data_prevista` | `DATE` | NOT NULL | — | — |
| `enviado_em` | `TIMESTAMPTZ` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## tecnologia_planejamentos

> Origem: `123_tecnologia_planejamento.sql` (alterada em: 130_tecnologia_adr_0084.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `demanda_id` | `UUID` | UNIQUE, NOT NULL | — | `tecnologia_demandas.id` |
| `estado` | `TEXT` | NOT NULL | `'em_andamento'` | — |
| `mensagens` | `JSONB` | NOT NULL | `'[]'::jsonb` | — |
| `decisoes` | `JSONB` | NOT NULL | `'[]'::jsonb` | — |
| `resumo` | `JSONB` | — | — | — |
| `modelo` | `TEXT` | NOT NULL | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `atualizado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `documento` | `JSONB` | — | — | — |
| `revisao_iniciada_em` | `TIMESTAMPTZ` | — | — | — |
| `revisao_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `revisao_versao_base` | `TEXT` | — | — | — |

## tecnologia_chamadas_ia

> Origem: `123_tecnologia_planejamento.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `demanda_id` | `UUID` | — | — | `tecnologia_demandas.id` |
| `passo` | `TEXT` | NOT NULL | — | — |
| `modelo` | `TEXT` | NOT NULL | — | — |
| `tokens_entrada` | `INTEGER` | NOT NULL | `0` | — |
| `tokens_saida` | `INTEGER` | NOT NULL | `0` | — |
| `tokens_cache` | `INTEGER` | NOT NULL | `0` | — |
| `custo_usd` | `NUMERIC(12, 6)` | NOT NULL | `0` | — |
| `duracao_ms` | `INTEGER` | NOT NULL | `0` | — |
| `sucesso` | `BOOLEAN` | NOT NULL | `true` | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_tecnologia_chamadas_ia_demanda` em `(demanda_id)` (de `123_tecnologia_planejamento.sql`)
- `idx_tecnologia_chamadas_ia_criado_em` em `(criado_em)` (de `123_tecnologia_planejamento.sql`)

## cm_conversa

> Origem: `126_contas_medicas_auditor.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `contexto` | `TEXT` | NOT NULL | — | — |
| `operadora_id` | `UUID` | — | — | `cm_operadora.id` |
| `conta_id` | `UUID` | — | — | `cm_conta.id` |
| `criado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_conversa_operadora` em `(operadora_id, criado_em)` (de `126_contas_medicas_auditor.sql`)
- `idx_cm_conversa_conta` em `(conta_id)` (de `126_contas_medicas_auditor.sql`)

## cm_conversa_mensagem

> Origem: `126_contas_medicas_auditor.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `conversa_id` | `UUID` | NOT NULL | — | `cm_conversa.id` |
| `autor` | `TEXT` | NOT NULL | — | — |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `texto` | `TEXT` | NOT NULL | — | — |
| `anexo_nome` | `TEXT` | — | — | — |
| `memoria_versao_id` | `UUID` | — | — | `cm_memoria_versao.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_conversa_mensagem_conversa` em `(conversa_id, criado_em)` (de `126_contas_medicas_auditor.sql`)
- `idx_cm_conversa_mensagem_versao` em `(memoria_versao_id)` (de `126_contas_medicas_auditor.sql`)

## cm_lote

> Origem: `126_contas_medicas_auditor.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `operadora_id` | `UUID` | — | — | `cm_operadora.id` |
| `conversa_id` | `UUID` | — | — | `cm_conversa.id` |
| `mensagem_id` | `UUID` | — | — | `cm_conversa_mensagem.id` |
| `fonte` | `TEXT` | NOT NULL | — | — |
| `estado` | `TEXT` | NOT NULL | `'PROPOSTO'` | — |
| `memoria_versao_id` | `UUID` | — | — | `cm_memoria_versao.id` |
| `criado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `aplicado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `aplicado_em` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `idx_cm_lote_operadora` em `(operadora_id, criado_em)` (de `126_contas_medicas_auditor.sql`)
- `idx_cm_lote_conversa` em `(conversa_id)` (de `126_contas_medicas_auditor.sql`)

## cm_lote_item

> Origem: `126_contas_medicas_auditor.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `lote_id` | `UUID` | NOT NULL | — | `cm_lote.id` |
| `numero` | `INTEGER` | NOT NULL | — | — |
| `tipo` | `TEXT` | NOT NULL | — | — |
| `regra_codigo` | `TEXT` | — | — | — |
| `proposta_json` | `JSONB` | NOT NULL | `'{}'::jsonb` | — |
| `motivo` | `TEXT` | — | — | — |
| `conflitos_json` | `JSONB` | NOT NULL | `'[]'::jsonb` | — |
| `estado` | `TEXT` | NOT NULL | `'PROPOSTO'` | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `atualizado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## cm_prova

> Origem: `126_contas_medicas_auditor.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `operadora_id` | `UUID` | NOT NULL | — | `cm_operadora.id` |
| `memoria_versao_id` | `UUID` | — | — | `cm_memoria_versao.id` |
| `lote_item_id` | `UUID` | — | — | `cm_lote_item.id` |
| `regra_codigo` | `TEXT` | — | — | — |
| `regra_texto` | `TEXT` | — | — | — |
| `contas` | `INTEGER` | NOT NULL | `0` | — |
| `mudaria` | `BOOLEAN` | NOT NULL | `false` | — |
| `resultado_json` | `JSONB` | NOT NULL | `'[]'::jsonb` | — |
| `criado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_prova_operadora` em `(operadora_id, criado_em)` (de `126_contas_medicas_auditor.sql`)
- `idx_cm_prova_lote_item` em `(lote_item_id)` (de `126_contas_medicas_auditor.sql`)

## cm_faltou_isto

> Origem: `126_contas_medicas_auditor.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `conta_id` | `UUID` | NOT NULL | — | `cm_conta.id` |
| `data` | `DATE` | NOT NULL | — | — |
| `item` | `TEXT` | NOT NULL | — | — |
| `pagina` | `INTEGER` | — | — | — |
| `texto` | `TEXT` | — | — | — |
| `origem` | `TEXT` | NOT NULL | — | — |
| `apontado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `conversa_id` | `UUID` | — | — | `cm_conversa.id` |
| `classificacao` | `TEXT` | — | — | — |
| `explicacao` | `TEXT` | — | — | — |
| `classificado_em` | `TIMESTAMPTZ` | — | — | — |
| `lote_item_id` | `UUID` | — | — | `cm_lote_item.id` |
| `issue_numero` | `INTEGER` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_cm_faltou_isto_conta` em `(conta_id, data)` (de `126_contas_medicas_auditor.sql`)
- `idx_cm_faltou_isto_criado_em` em `(criado_em)` (de `126_contas_medicas_auditor.sql`)
- `idx_cm_faltou_isto_conversa` em `(conversa_id)` (de `126_contas_medicas_auditor.sql`)

## tecnologia_conversa_da_demanda

> Origem: `129_tecnologia_conversa_da_demanda.sql` (alterada em: 161_tecnologia_origem_da_mensagem.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `demanda_id` | `UUID` | NOT NULL | — | `tecnologia_demandas.id` |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `texto` | `TEXT` | NOT NULL | — | — |
| `mencoes` | `VARCHAR(10)[]` | NOT NULL | `'{}'` | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `origem` | `TEXT` | NOT NULL | `'app'` | — |

**Indexes:**
- `idx_tecnologia_conversa_da_demanda_demanda` em `(demanda_id, criado_em)` (de `129_tecnologia_conversa_da_demanda.sql`)

## ouvidoria_acionamentos

> Origem: `136_ouvidoria_acionamento_de_ciencia.sql` (alterada em: 139_ouvidoria_envio_ao_nucleo.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `manifestacao_id` | `UUID` | NOT NULL | — | `ouvidoria_protocolos.id` |
| `setor` | `TEXT` | NOT NULL | — | — |
| `responsavel_nome` | `TEXT` | NOT NULL | — | — |
| `responsavel_email` | `TEXT` | NOT NULL | — | — |
| `tipo` | `TEXT` | NOT NULL | — | — |
| `motivo_ciencia` | `TEXT` | — | — | — |
| `status` | `TEXT` | NOT NULL | `'pendente'` | — |
| `prazo` | `TIMESTAMPTZ` | — | — | — |
| `enviado_em` | `TIMESTAMPTZ` | — | — | — |
| `respondido_em` | `TIMESTAMPTZ` | — | — | — |
| `resposta_texto` | `TEXT` | — | — | — |
| `token_hash` | `TEXT` | — | — | — |
| `reenviado_em` | `TIMESTAMPTZ` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `e` | `toda` | NOT NULL | — | — |
| `escalonado_gestor_em` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `idx_ouvidoria_acionamentos_token` em `(token_hash)` (de `136_ouvidoria_acionamento_de_ciencia.sql`)
- `idx_ouvidoria_acionamentos_caso` em `(manifestacao_id, criado_em)` (de `136_ouvidoria_acionamento_de_ciencia.sql`)
- `idx_ouvidoria_acionamentos_pendentes` em `(enviado_em)` (de `136_ouvidoria_acionamento_de_ciencia.sql`)
- `idx_ouvidoria_acionamentos_um_nucleo_por_caso` em `(manifestacao_id)` (de `139_ouvidoria_envio_ao_nucleo.sql`)

## ouvidoria_config

> Origem: `137_ouvidoria_nota_do_google_automatica.sql` (alterada em: 139_ouvidoria_envio_ao_nucleo.sql, 142_ouvidoria_convite_google_no_qr.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `BOOLEAN` | PK | `TRUE` | — |
| `google_place_id` | `TEXT` | NOT NULL | `''` | — |
| `google_review_url` | `TEXT` | NOT NULL | `''` | — |
| `atualizada_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `nsp_setor` | `TEXT` | NOT NULL | `''` | — |
| `google_teste_global` | `BOOLEAN` | NOT NULL | `FALSE` | — |
| `google_teste_ligado_em` | `TIMESTAMPTZ` | — | — | — |

## ouvidoria_avaliacoes

> Origem: `140_ouvidoria_avaliacao_do_qr.sql` (alterada em: 144_ouvidoria_motivo_do_arquivo_da_revisao.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `ponto_id` | `UUID` | — | — | `ouvidoria_pontos.id` |
| `canal` | `TEXT` | NOT NULL | `'qr'` | — |
| `nota` | `SMALLINT` | NOT NULL | — | — |
| `motivos` | `TEXT[]` | NOT NULL | `'{}'` | — |
| `comentario` | `TEXT` | — | — | — |
| `criada_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `convite_google_exibido` | `BOOLEAN` | NOT NULL | `FALSE` | — |
| `convite_google_clicado` | `BOOLEAN` | NOT NULL | `FALSE` | — |
| `pediu_retorno` | `BOOLEAN` | NOT NULL | `FALSE` | — |
| `revisar` | `BOOLEAN` | NOT NULL | `FALSE` | — |
| `revisar_motivo` | `TEXT` | — | — | — |
| `revisao_desfecho` | `TEXT` | — | — | — |
| `revisada_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `revisada_em` | `TIMESTAMPTZ` | — | — | — |
| `e` | `um` | — | — | — |
| `revisao_motivo` | `TEXT` | — | — | — |

**Indexes:**
- `idx_ouvidoria_avaliacoes_ponto` em `(ponto_id, criada_em)` (de `140_ouvidoria_avaliacao_do_qr.sql`)
- `idx_ouvidoria_avaliacoes_comentario` em `(criada_em)` (de `140_ouvidoria_avaliacao_do_qr.sql`)
- `idx_ouvidoria_avaliacoes_convite_google` em `(criada_em, ponto_id)` (de `142_ouvidoria_convite_google_no_qr.sql`)
- `idx_ouvidoria_avaliacoes_para_revisar` em `(criada_em)` (de `144_ouvidoria_motivo_do_arquivo_da_revisao.sql`)
- `idx_ouvidoria_avaliacoes_criada_em` em `(criada_em, id)` (de `144_ouvidoria_motivo_do_arquivo_da_revisao.sql`)

## ouvidoria_convite_google_auditoria

> Origem: `142_ouvidoria_convite_google_no_qr.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `chave` | `TEXT` | NOT NULL | — | — |
| `e` | `a` | — | — | — |
| `valor_anterior` | `BOOLEAN` | NOT NULL | — | — |
| `valor_novo` | `BOOLEAN` | NOT NULL | — | — |
| `alterado_por` | `VARCHAR(10)` | — | — | — |
| `alterado_por_nome` | `TEXT` | NOT NULL | — | — |
| `alterado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_ouvidoria_convite_google_auditoria_em` em `(alterado_em DESC)` (de `142_ouvidoria_convite_google_no_qr.sql`)

## ouvidoria_agente_cota

> Origem: `143_ouvidoria_agente_de_triagem.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `dia` | `DATE` | PK | — | — |
| `chamadas` | `INTEGER` | NOT NULL | `0` | — |

## colegiados

> Origem: `146_nsp_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `slug` | `TEXT` | UNIQUE, NOT NULL | — | — |
| `nome` | `TEXT` | NOT NULL | — | — |
| `setor_id` | `UUID` | — | — | `setores.id` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## participacoes

> Origem: `146_nsp_fundacao.sql` (alterada em: 150_nsp_membros.sql, 151_nsp_termo_de_adesao.sql, 184_conduta_membros_do_comite.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `colegiado_id` | `UUID` | NOT NULL | — | `colegiados.id` |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `papel` | `TEXT` | NOT NULL | — | — |
| `vigencia_inicio` | `DATE` | NOT NULL | — | — |
| `vigencia_fim` | `DATE` | NOT NULL | — | — |
| `termo_assinado_em` | `TIMESTAMPTZ` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `area` | `TEXT` | — | — | — |
| `encerrada_em` | `DATE` | — | — | — |
| `termo_gerado_em` | `TIMESTAMPTZ` | — | — | — |
| `termo_enviado_em` | `TIMESTAMPTZ` | — | — | — |
| `e_diretor` | `BOOLEAN` | NOT NULL | `false` | — |

**Indexes:**
- `idx_participacoes_participante` em `(participante_id, colegiado_id)` (de `146_nsp_fundacao.sql`)
- `idx_participacoes_colegiado_vigencia` em `(colegiado_id, vigencia_inicio, vigencia_fim)` (de `146_nsp_fundacao.sql`)
- `uq_participacoes_aberta_por_pessoa` em `(colegiado_id, participante_id)` (de `150_nsp_membros.sql`)

## nsp_documentos

> Origem: `147_nsp_documentos.sql` (alterada em: 151_nsp_termo_de_adesao.sql, 160_nsp_ata_assinada.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `tipo` | `TEXT` | NOT NULL | — | — |
| `versao` | `INTEGER` | NOT NULL | — | — |
| `titulo` | `TEXT` | NOT NULL | — | — |
| `texto` | `TEXT` | — | — | — |
| `natureza_revisao` | `TEXT` | — | — | — |
| `vigente` | `BOOLEAN` | NOT NULL | `false` | — |
| `arquivo_assinado_path` | `TEXT` | — | — | — |
| `publicado_por` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `publicado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `termo_envio_id` | `UUID` | UNIQUE | — | `nsp_termos_envios.id` |
| `reuniao_id` | `VARCHAR(20)` | UNIQUE | — | `reunioes.id_reuniao` |

**Indexes:**
- `nsp_documentos_um_vigente_por_tipo` em `(tipo)` (de `147_nsp_documentos.sql`)

## nsp_agenda_regulatoria

> Origem: `149_nsp_agenda_regulatoria.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `evento` | `TEXT` | NOT NULL | — | — |
| `periodicidade` | `TEXT` | NOT NULL | — | — |
| `regra` | `TEXT` | — | — | — |
| `proxima_data` | `DATE` | — | — | — |
| `link` | `TEXT` | — | — | — |
| `antecedencia_dias` | `INTEGER` | NOT NULL | `7` | — |
| `ativo` | `BOOLEAN` | NOT NULL | `true` | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_agenda_proxima_data` em `(proxima_data)` (de `149_nsp_agenda_regulatoria.sql`)

## nsp_agenda_ocorrencias

> Origem: `149_nsp_agenda_regulatoria.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `item_id` | `UUID` | NOT NULL | — | `nsp_agenda_regulatoria.id` |
| `data_prevista` | `DATE` | NOT NULL | — | — |
| `pendencia_id` | `VARCHAR(10)` | — | — | `pendencias.id_acao` |
| `resultado` | `TEXT` | — | — | — |
| `realizada_em` | `DATE` | — | — | — |
| `registrado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `registrado_em` | `TIMESTAMPTZ` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_agenda_ocorrencias_pendencia` em `(pendencia_id)` (de `149_nsp_agenda_regulatoria.sql`)

## participacoes_trilha

> Origem: `150_nsp_membros.sql` (alterada em: 151_nsp_termo_de_adesao.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `participacao_id` | `UUID` | NOT NULL | — | `participacoes.id` |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `acao` | `TEXT` | NOT NULL | — | — |
| `campo` | `TEXT` | — | — | — |
| `valor_anterior` | `TEXT` | — | — | — |
| `valor_novo` | `TEXT` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `motivo` | `TEXT` | — | — | — |

**Indexes:**
- `idx_participacoes_trilha_participacao` em `(participacao_id, created_at DESC)` (de `150_nsp_membros.sql`)
- `idx_participacoes_trilha_autor` em `(autor_id)` (de `150_nsp_membros.sql`)

## nsp_termos_envios

> Origem: `151_nsp_termo_de_adesao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `participacao_id` | `UUID` | NOT NULL | — | `participacoes.id` |
| `regimento_id` | `UUID` | — | — | `nsp_documentos.id` |
| `situacao` | `TEXT` | NOT NULL | `'gerado'` | — |
| `envelope_id` | `TEXT` | — | — | — |
| `documento_key` | `TEXT` | — | — | — |
| `arquivo_path` | `TEXT` | — | — | — |
| `erro` | `TEXT` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `enviado_em` | `TIMESTAMPTZ` | — | — | — |
| `assinado_em` | `TIMESTAMPTZ` | — | — | — |
| `cancelado_em` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `uq_nsp_termos_envios_documento_key` em `(documento_key)` (de `151_nsp_termo_de_adesao.sql`)
- `uq_nsp_termos_envios_aberto` em `(participacao_id)` (de `151_nsp_termo_de_adesao.sql`)
- `idx_nsp_termos_envios_participacao` em `(participacao_id, created_at DESC)` (de `151_nsp_termo_de_adesao.sql`)
- `idx_nsp_termos_envios_regimento` em `(regimento_id)` (de `151_nsp_termo_de_adesao.sql`)

## nsp_pautas

> Origem: `152_nsp_pauta_e_convocacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id_reuniao` | `VARCHAR(20)` | PK | — | `reunioes.id_reuniao` |
| `blocos` | `JSONB` | NOT NULL | — | — |
| `montada_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `editada_em` | `TIMESTAMPTZ` | — | — | — |
| `editada_por` | `VARCHAR(10)` | — | — | `participantes.id` |

**Indexes:**
- `idx_nsp_pautas_editada_por` em `(editada_por)` (de `152_nsp_pauta_e_convocacao.sql`)

## nsp_convocados

> Origem: `152_nsp_pauta_e_convocacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `id_reuniao` | `VARCHAR(20)` | NOT NULL | — | `reunioes.id_reuniao` |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `estado` | `TEXT` | NOT NULL | — | — |
| `email_enviado` | `BOOLEAN` | NOT NULL | `false` | — |
| `convocado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `convocado_por` | `VARCHAR(10)` | — | — | `participantes.id` |

**Indexes:**
- `idx_nsp_convocados_participante` em `(participante_id)` (de `152_nsp_pauta_e_convocacao.sql`)

## reuniao_presencas

> Origem: `153_nsp_presenca_e_quorum.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `id_reuniao` | `VARCHAR(20)` | NOT NULL | — | `reunioes.id_reuniao` |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `situacao` | `TEXT` | NOT NULL | — | — |
| `registrada_por` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_reuniao_presencas_participante` em `(participante_id)` (de `153_nsp_presenca_e_quorum.sql`)
- `idx_reuniao_presencas_registrada_por` em `(registrada_por)` (de `153_nsp_presenca_e_quorum.sql`)

## nsp_reunioes_rapidas

> Origem: `154_nsp_reunioes_rapidas.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `colegiado_id` | `UUID` | NOT NULL | — | `colegiados.id` |
| `data` | `DATE` | NOT NULL | — | — |
| `setor` | `TEXT` | NOT NULL | — | — |
| `participantes` | `VARCHAR(10)[]` | NOT NULL | — | — |
| `texto` | `TEXT` | NOT NULL | — | — |
| `criada_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_reunioes_rapidas_colegiado_data` em `(colegiado_id, data)` (de `154_nsp_reunioes_rapidas.sql`)

## nsp_temas_minimos

> Origem: `155_nsp_capacitacoes.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `nome` | `TEXT` | NOT NULL | — | — |
| `ativo` | `BOOLEAN` | NOT NULL | `true` | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `uq_nsp_temas_minimos_nome` em `(lower(btrim(nome)` (de `155_nsp_capacitacoes.sql`)

## nsp_capacitacoes

> Origem: `155_nsp_capacitacoes.sql` (alterada em: 228_nsp_capacitacao_formacao_do_instrutor.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `titulo` | `TEXT` | NOT NULL | — | — |
| `data` | `DATE` | NOT NULL | — | — |
| `carga_horaria` | `NUMERIC(5, 1)` | NOT NULL | — | — |
| `instrutor` | `TEXT` | NOT NULL | — | — |
| `publico` | `TEXT` | NOT NULL | — | — |
| `tema_ids` | `UUID[]` | NOT NULL | `'{}'` | — |
| `criado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `instrutor_formacao` | `TEXT` | — | — | — |

**Indexes:**
- `idx_nsp_capacitacoes_data` em `(data DESC)` (de `155_nsp_capacitacoes.sql`)
- `idx_nsp_capacitacoes_criado_por` em `(criado_por)` (de `155_nsp_capacitacoes.sql`)

## nsp_capacitacao_participantes

> Origem: `155_nsp_capacitacoes.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `capacitacao_id` | `UUID` | NOT NULL | — | `nsp_capacitacoes.id` |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `presenca_confirmada_em` | `TIMESTAMPTZ` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_capacitacao_participantes_pessoa` em `(participante_id)` (de `155_nsp_capacitacoes.sql`)

## nsp_avisos

> Origem: `158_nsp_avisos.sql` (alterada em: 173_nsp_registro_de_email.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `participacao_id` | `UUID` | NOT NULL | — | `participacoes.id` |
| `marco` | `TEXT` | NOT NULL | — | — |
| `referencia` | `TEXT` | NOT NULL | — | — |
| `destinatario_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `situacao` | `TEXT` | NOT NULL | `'pendente'` | — |
| `erro` | `TEXT` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `enviado_em` | `TIMESTAMPTZ` | — | — | — |
| `caso_id` | `UUID` | NOT NULL | `0` | — |

**Indexes:**
- `idx_nsp_avisos_destinatario` em `(destinatario_id)` (de `158_nsp_avisos.sql`)
- `uq_nsp_avisos_caso` em `(caso_id, marco, referencia, destinatario_id)` (de `173_nsp_registro_de_email.sql`)
- `idx_nsp_avisos_fila` em `(enviar_a_partir_de)` (de `173_nsp_registro_de_email.sql`)
- `idx_nsp_avisos_marco_referencia` em `(marco, referencia, situacao)` (de `173_nsp_registro_de_email.sql`)
- `idx_nsp_avisos_caso` em `(caso_id)` (de `174_nsp_notificacao_de_incidente.sql`)
- `uq_nsp_avisos_confirmacao` em `(caso_id, marco, referencia)` (de `182_nsp_caso_grave_e_confirmacao.sql`)

## nsp_documentos_envios

> Origem: `159_nsp_assinatura_dos_documentos.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `documento_id` | `UUID` | NOT NULL | — | `nsp_documentos.id` |
| `situacao` | `TEXT` | NOT NULL | `'gerado'` | — |
| `envelope_id` | `TEXT` | — | — | — |
| `documento_key` | `TEXT` | — | — | — |
| `erro` | `TEXT` | — | — | — |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `enviado_em` | `TIMESTAMPTZ` | — | — | — |
| `assinado_em` | `TIMESTAMPTZ` | — | — | — |
| `cancelado_em` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `uq_nsp_documentos_envios_documento_key` em `(documento_key)` (de `159_nsp_assinatura_dos_documentos.sql`)
- `uq_nsp_documentos_envios_aberto` em `(documento_id)` (de `159_nsp_assinatura_dos_documentos.sql`)
- `idx_nsp_documentos_envios_documento` em `(documento_id, created_at DESC)` (de `159_nsp_assinatura_dos_documentos.sql`)
- `idx_nsp_documentos_envios_autor` em `(autor_id)` (de `159_nsp_assinatura_dos_documentos.sql`)

## nsp_documentos_signatarios

> Origem: `159_nsp_assinatura_dos_documentos.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `envio_id` | `UUID` | NOT NULL | — | `nsp_documentos_envios.id` |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `qualidade` | `TEXT` | NOT NULL | — | — |
| `signatario_id` | `TEXT` | — | — | — |
| `assinado_em` | `TIMESTAMPTZ` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_documentos_signatarios_participante` em `(participante_id)` (de `159_nsp_assinatura_dos_documentos.sql`)

## tecnologia_envios_aos_desenvolvedores

> Origem: `165_tecnologia_envio_aos_desenvolvedores.sql` (alterada em: 166_tecnologia_observacao_da_validacao.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `demanda_id` | `UUID` | NOT NULL | — | `tecnologia_demandas.id` |
| `enviado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `topicos` | `JSONB` | NOT NULL | `'[]'::jsonb` | — |
| `cards` | `JSONB` | NOT NULL | `'[]'::jsonb` | — |
| `ate_mensagem_em` | `TIMESTAMPTZ` | NOT NULL | — | — |
| `ajuste_numero` | `INTEGER` | — | — | — |
| `estado` | `TEXT` | NOT NULL | `'interpretado'` | — |
| `motivo` | `TEXT` | — | — | — |
| `estado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `enviado_em` | `TIMESTAMPTZ` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `origem` | `TEXT` | NOT NULL | `'conversa'` | — |
| `texto_original` | `TEXT` | — | — | — |

**Indexes:**
- `idx_tecnologia_envios_aos_desenvolvedores_demanda` em `(demanda_id, ate_mensagem_em)` (de `165_tecnologia_envio_aos_desenvolvedores.sql`)
- `uq_tecnologia_envios_aos_desenvolvedores_um_ajuste` em `(demanda_id, ate_mensagem_em)` (de `165_tecnologia_envio_aos_desenvolvedores.sql`)

## registro_de_acesso

> Origem: `167_registro_de_acesso.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `dia` | `DATE` | NOT NULL | — | — |

**Indexes:**
- `idx_registro_de_acesso_dia` em `(dia)` (de `167_registro_de_acesso.sql`)

## pendencia_historico

> Origem: `169_ciclo_de_vida_da_pendencia.sql` (alterada em: 187_contestacao_do_item_da_ata.sql, 190_fluxo_continuo_vira_rotina.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `BIGINT` | PK | — | — |
| `id_acao` | `VARCHAR(10)` | NOT NULL | — | `pendencias.id_acao` |
| `comando` | `TEXT` | NOT NULL | — | — |
| `anotacao` | `TEXT` | NOT NULL | — | — |
| `autor_nome` | `TEXT` | NOT NULL | — | — |
| `status_antes` | `TEXT` | — | — | — |
| `status_depois` | `TEXT` | NOT NULL | — | — |
| `prazo_antes` | `DATE` | — | — | — |
| `prazo_depois` | `DATE` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `responsavel_antes` | `TEXT` | — | — | — |
| `responsavel_depois` | `TEXT` | — | — | — |
| `rotina_id` | `UUID` | — | — | `rotinas.id` |

**Indexes:**
- `idx_pendencia_historico_acao` em `(id_acao, criado_em)` (de `169_ciclo_de_vida_da_pendencia.sql`)
- `idx_pendencia_historico_repactuacao` em `(id_acao)` (de `169_ciclo_de_vida_da_pendencia.sql`)
- `idx_pendencia_historico_contestacao` em `(id_acao, criado_em)` (de `187_contestacao_do_item_da_ata.sql`)
- `idx_pendencia_historico_rotina` em `(rotina_id)` (de `190_fluxo_continuo_vira_rotina.sql`)

## nsp_protocolos

> Origem: `174_nsp_notificacao_de_incidente.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `ano` | `SMALLINT` | PK | — | — |
| `ultimo` | `INTEGER` | NOT NULL | — | — |

## nsp_notificacoes

> Origem: `174_nsp_notificacao_de_incidente.sql` (alterada em: 183_nsp_caso_vindo_da_ouvidoria.sql, 188_nsp_agente_de_triagem.sql, 245_nsp_paciente_e_dados_minimos.sql, 247_nsp_dados_minimos_da_ouvidoria.sql, 252_nsp_feito_na_hora.sql, 257_nsp_mesmo_incidente.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `protocolo` | `TEXT` | UNIQUE, NOT NULL | — | — |
| `ano` | `SMALLINT` | NOT NULL | — | — |
| `numero` | `INTEGER` | NOT NULL | — | — |
| `origem` | `TEXT` | NOT NULL | — | — |
| `estado` | `TEXT` | NOT NULL | `'recebida'` | — |
| `relato` | `TEXT` | NOT NULL | — | — |
| `leito_ou_atendimento` | `TEXT` | — | — | — |
| `setor_id` | `UUID` | — | — | `setores.id` |
| `data_ocorrencia` | `DATE` | NOT NULL | — | — |
| `turno` | `TEXT` | — | — | — |
| `hora_aproximada` | `TIME` | — | — | — |
| `chegou_ao_paciente` | `TEXT` | — | — | — |
| `grave_ou_morte` | `BOOLEAN` | — | — | — |
| `percebido_ou_reclamacao` | `TEXT` | — | — | — |
| `anonimo` | `BOOLEAN` | NOT NULL | — | — |
| `notificante_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `notificante_nome` | `TEXT` | — | — | — |
| `notificante_contato` | `TEXT` | — | — | — |
| `codigo_acompanhamento_hash` | `TEXT` | — | — | — |
| `editado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `atualizado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `manifestacao_id` | `UUID` | — | — | `ouvidoria_protocolos.id` |
| `classificar_manualmente` | `BOOLEAN` | NOT NULL | `false` | — |
| `motivo_classificar_manualmente` | `TEXT` | — | — | — |
| `envolveu_paciente` | `BOOLEAN` | — | — | — |
| `nao_informados` | `TEXT[]` | NOT NULL | `'{}'` | — |
| `notivisa_tipo` | `TEXT` | — | — | — |
| `notivisa_sublista` | `JSONB` | — | — | — |
| `dados_da_ouvidoria` | `JSONB` | NOT NULL | `'{}'::jsonb` | — |
| `feito_na_hora` | `TEXT` | — | — | — |
| `caso_principal_id` | `UUID` | — | — | `nsp_notificacoes.id` |
| `vinculado_em` | `TIMESTAMPTZ` | — | — | — |
| `vinculado_por` | `VARCHAR(10)` | — | — | `participantes.id` |

**Indexes:**
- `idx_nsp_notificacoes_criado_em` em `(criado_em DESC)` (de `174_nsp_notificacao_de_incidente.sql`)
- `idx_nsp_notificacoes_setor` em `(setor_id)` (de `174_nsp_notificacao_de_incidente.sql`)
- `idx_nsp_notificacoes_notificante` em `(notificante_id)` (de `174_nsp_notificacao_de_incidente.sql`)
- `idx_nsp_notificacoes_editado_por` em `(editado_por)` (de `174_nsp_notificacao_de_incidente.sql`)
- `uq_nsp_notificacoes_manifestacao` em `(manifestacao_id)` (de `183_nsp_caso_vindo_da_ouvidoria.sql`)
- `nsp_notificacoes_caso_principal_idx` em `(caso_principal_id)` (de `257_nsp_mesmo_incidente.sql`)
- `nsp_notificacoes_data_ocorrencia_idx` em `(data_ocorrencia)` (de `257_nsp_mesmo_incidente.sql`)
- `nsp_notificacoes_vinculado_por_idx` em `(vinculado_por)` (de `257_nsp_mesmo_incidente.sql`)

## nsp_notificacoes_trilha

> Origem: `174_nsp_notificacao_de_incidente.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `notificacao_id` | `UUID` | NOT NULL | — | `nsp_notificacoes.id` |
| `campo` | `TEXT` | NOT NULL | — | — |
| `de` | `TEXT` | — | — | — |
| `para` | `TEXT` | — | — | — |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `papel_do_banco` | `TEXT` | NOT NULL | `current_user` | — |
| `ocorrido_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_notificacoes_trilha_notificacao` em `(notificacao_id, ocorrido_em DESC)` (de `174_nsp_notificacao_de_incidente.sql`)
- `idx_nsp_notificacoes_trilha_autor` em `(autor_id)` (de `174_nsp_notificacao_de_incidente.sql`)

## conduta_casos

> Origem: `175_conduta_fundacao.sql` (alterada em: 185_conduta_triagem_e_ritos.sql, 202_conduta_sinalizacao_da_ouvidoria.sql, 214_conduta_rota_especial.sql, 216_conduta_voto_e_trava_de_robustez.sql, 221_conduta_ata_de_deliberacao.sql, 223_conduta_recomendacao_medida_e_retorno.sql, 229_conduta_verificacao_de_retaliacao.sql, 230_conduta_relato_em_passos.sql, 234_conduta_acompanhamento_e_mensagens.sql, 242_conduta_papel_guarda_e_eliminacao.sql, 255_conduta_codigo_da_gravacao.sql, 263_conduta_identidade_e_dados_minimos_da_ouvidoria.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `gerado` | `pelo` | UNIQUE, NOT NULL | `de sequência de propósito.
  protocolo          TEXT` | — |
| `codigo_hash` | `TEXT` | NOT NULL | — | — |
| `rota` | `TEXT` | NOT NULL | `'comum'` | — |
| `etapa` | `TEXT` | NOT NULL | `'triagem'` | — |
| `categoria` | `TEXT` | — | — | — |
| `recebido_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `prazo_em` | `DATE` | — | — | — |
| `relato_cifrado` | `TEXT` | NOT NULL | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `escopo` | `TEXT` | — | — | `participantes.id` |
| `origem` | `TEXT` | NOT NULL | — | `ouvidoria_protocolos.id` |
| `direcao_envolvida` | `TEXT` | NOT NULL | — | `participantes.id` |
| `rodada_do_voto` | `INTEGER` | NOT NULL | — | `participantes.id` |
| `reuniao_concluida_em` | `TIMESTAMPTZ` | — | — | `participantes.id` |
| `enviado_a_direcao_em` | `TIMESTAMPTZ` | — | — | `participantes.id` |
| `denunciante_informou_em` | `TIMESTAMPTZ` | — | — | — |
| `relator_nome_cifrado` | `TEXT` | — | — | — |
| `etapa_ao_arquivar` | `TEXT` | — | — | — |
| `papel_lacrado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `reuniao_codigo_gravacao` | `TEXT` | — | — | — |
| `relator_contato_cifrado` | `TEXT` | — | — | — |

**Indexes:**
- `idx_conduta_casos_rota_etapa` em `(rota, etapa, recebido_em DESC)` (de `175_conduta_fundacao.sql`)
- `idx_conduta_casos_triagem_por` em `(triagem_por)` (de `185_conduta_triagem_e_ritos.sql`)
- `idx_conduta_casos_conferida_por` em `(conferida_por)` (de `185_conduta_triagem_e_ritos.sql`)
- `idx_conduta_casos_prorrogado_por` em `(prorrogado_por)` (de `185_conduta_triagem_e_ritos.sql`)
- `idx_conduta_casos_abertos_prazo` em `(prazo_em)` (de `199_conduta_avisos_por_email.sql`)
- `uq_conduta_casos_manifestacao` em `(manifestacao_id)` (de `202_conduta_sinalizacao_da_ouvidoria.sql`)
- `idx_conduta_casos_desviado_por` em `(desviado_por)` (de `214_conduta_rota_especial.sql`)
- `idx_conduta_casos_votacao_concluida_por` em `(votacao_concluida_por)` (de `216_conduta_voto_e_trava_de_robustez.sql`)
- `idx_conduta_casos_reuniao_concluida_por` em `(reuniao_concluida_por)` (de `221_conduta_ata_de_deliberacao.sql`)
- `idx_conduta_casos_enviado_a_direcao_por` em `(enviado_a_direcao_por)` (de `223_conduta_recomendacao_medida_e_retorno.sql`)
- `idx_conduta_casos_retorno_aprovado_id` em `(retorno_aprovado_id)` (de `223_conduta_recomendacao_medida_e_retorno.sql`)
- `idx_conduta_casos_retorno_aprovado_por` em `(retorno_aprovado_por)` (de `223_conduta_recomendacao_medida_e_retorno.sql`)
- `idx_conduta_casos_papel_lacrado_por` em `(papel_lacrado_por)` (de `242_conduta_papel_guarda_e_eliminacao.sql`)
- `idx_conduta_casos_congelado_por` em `(congelado_por)` (de `242_conduta_papel_guarda_e_eliminacao.sql`)
- `idx_conduta_casos_em_guarda` em `(encerrado_em)` (de `242_conduta_papel_guarda_e_eliminacao.sql`)
- `uq_conduta_casos_reuniao_codigo_gravacao` em `(reuniao_codigo_gravacao)` (de `255_conduta_codigo_da_gravacao.sql`)

## conduta_atribuicoes

> Origem: `175_conduta_fundacao.sql` (alterada em: 191_conduta_impedimento_e_citado.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `motivo` | `TEXT` | NOT NULL | — | — |
| `termo_assinado_em` | `TIMESTAMPTZ` | — | — | — |
| `impedido_em` | `TIMESTAMPTZ` | — | — | — |
| `revogada_em` | `TIMESTAMPTZ` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `impedimento_motivo` | `TEXT` | — | — | `participantes.id` |

**Indexes:**
- `idx_conduta_atribuicoes_pessoa` em `(participante_id, caso_id)` (de `175_conduta_fundacao.sql`)
- `idx_conduta_atribuicoes_caso` em `(caso_id)` (de `175_conduta_fundacao.sql`)
- `idx_conduta_atribuicoes_substitui` em `(substitui_id)` (de `191_conduta_impedimento_e_citado.sql`)

## conduta_citados

> Origem: `175_conduta_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `participante_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `nome_cifrado` | `TEXT` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_citados_pessoa` em `(participante_id, caso_id)` (de `175_conduta_fundacao.sql`)
- `idx_conduta_citados_caso` em `(caso_id)` (de `175_conduta_fundacao.sql`)

## conduta_trilha

> Origem: `175_conduta_fundacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `seq` | `BIGINT` | PK | — | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `que` | `n` | — | — | `participantes.id` |
| `acao` | `TEXT` | NOT NULL | — | — |
| `detalhe` | `TEXT` | NOT NULL | `''` | — |
| `registrado_em` | `TIMESTAMPTZ` | NOT NULL | — | — |
| `codigo_anterior` | `TEXT` | — | — | — |
| `codigo` | `TEXT` | UNIQUE, NOT NULL | — | — |

**Indexes:**
- `idx_conduta_trilha_caso` em `(caso_id, seq DESC)` (de `175_conduta_fundacao.sql`)
- `idx_conduta_trilha_autor` em `(autor_id)` (de `175_conduta_fundacao.sql`)

## rotinas

> Origem: `177_rotina_e_verificacao.sql` (alterada em: 194_revisao_da_rotina.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `id_reuniao` | `VARCHAR(20)` | NOT NULL | — | `reunioes.id_reuniao` |
| `quadro_pos` | `INTEGER` | NOT NULL | — | — |
| `descricao` | `TEXT` | NOT NULL | — | — |
| `responsavel_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `responsavel_nome` | `TEXT` | NOT NULL | `''` | — |
| `frequencia` | `TEXT` | — | — | — |
| `comeca_em` | `DATE` | — | — | — |
| `status` | `TEXT` | NOT NULL | `'ATIVA'` | — |
| `encerrada_em` | `DATE` | — | — | — |
| `encerrada_por_id` | `VARCHAR(10)` | — | — | — |
| `encerrada_por_nome` | `TEXT` | — | — | — |
| `anotacao_encerramento` | `TEXT` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `revisada_em` | `DATE` | — | — | — |
| `revisada_por_nome` | `TEXT` | — | — | — |

**Indexes:**
- `idx_rotinas_responsavel` em `(responsavel_id)` (de `177_rotina_e_verificacao.sql`)
- `ux_rotinas_reuniao_quadro_pos_responsavel` em `(id_reuniao, quadro_pos, COALESCE(responsavel_id, '')` (de `243_pendencia_por_participante_na_linha_de_todos.sql`)

## definicoes_processo

> Origem: `178_definicoes_de_processo_do_setor.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `id_reuniao` | `VARCHAR(20)` | NOT NULL | — | `reunioes.id_reuniao` |
| `quadro_pos` | `INTEGER` | NOT NULL | — | — |
| `trecho` | `TEXT` | NOT NULL | — | — |
| `objetivo` | `TEXT` | — | — | — |
| `status` | `TEXT` | NOT NULL | `'ATIVA'` | — |
| `retirada_em` | `TIMESTAMPTZ` | — | — | — |
| `retirada_por_nome` | `TEXT` | — | — | — |
| `anotacao_retirada` | `TEXT` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## nsp_notificacao_anexos

> Origem: `181_nsp_anexos_da_notificacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `notificacao_id` | `UUID` | NOT NULL | — | `nsp_notificacoes.id` |
| `storage_path` | `TEXT` | UNIQUE, NOT NULL | — | — |
| `content_type` | `TEXT` | NOT NULL | — | — |
| `tamanho_bytes` | `BIGINT` | NOT NULL | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_notificacao_anexos_notificacao` em `(notificacao_id, criado_em)` (de `181_nsp_anexos_da_notificacao.sql`)

## conduta_registro

> Origem: `184_conduta_membros_do_comite.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `acao` | `TEXT` | NOT NULL | — | — |
| `ganhou` | `ou` | NOT NULL | — | `participantes.id` |
| `participacao_id` | `UUID` | — | — | `participacoes.id` |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `detalhe` | `TEXT` | NOT NULL | `''` | — |
| `registrado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_registro_quando` em `(registrado_em DESC)` (de `184_conduta_membros_do_comite.sql`)
- `idx_conduta_registro_pessoa` em `(participante_id)` (de `184_conduta_membros_do_comite.sql`)
- `idx_conduta_registro_autor` em `(autor_id)` (de `184_conduta_membros_do_comite.sql`)
- `idx_conduta_registro_participacao` em `(participacao_id)` (de `184_conduta_membros_do_comite.sql`)

## conduta_contestacoes

> Origem: `185_conduta_triagem_e_ritos.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | UNIQUE, NOT NULL | — | `conduta_casos.id` |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `motivo_cifrado` | `TEXT` | NOT NULL | — | — |
| `escopo` | `TEXT` | NOT NULL | — | — |
| `categoria` | `TEXT` | NOT NULL | — | — |
| `rito` | `TEXT` | NOT NULL | — | — |
| `destino` | `TEXT` | — | — | — |
| `resultado` | `TEXT` | — | — | — |
| `decidida_em` | `TIMESTAMPTZ` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_contestacoes_autor` em `(autor_id)` (de `185_conduta_triagem_e_ritos.sql`)

## conduta_contestacao_votos

> Origem: `185_conduta_triagem_e_ritos.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `contestacao_id` | `UUID` | NOT NULL | — | `conduta_contestacoes.id` |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `escolha` | `TEXT` | NOT NULL | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_contestacao_votos_pessoa` em `(participante_id)` (de `185_conduta_triagem_e_ritos.sql`)

## conduta_prazos_vencidos

> Origem: `185_conduta_triagem_e_ritos.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `rito` | `TEXT` | NOT NULL | — | — |
| `prazo_em` | `DATE` | NOT NULL | — | — |
| `registrado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## conduta_configuracoes

> Origem: `186_conduta_configuracoes_com_versao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `chave` | `TEXT` | NOT NULL | — | — |
| `versao` | `INTEGER` | NOT NULL | — | — |
| `texto` | `TEXT` | NOT NULL | — | — |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## nsp_categorias

> Origem: `188_nsp_agente_de_triagem.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `codigo` | `TEXT` | PK | — | — |
| `nome` | `TEXT` | NOT NULL | — | — |
| `incidentes` | `TEXT` | NOT NULL | — | — |
| `ordem` | `SMALLINT` | UNIQUE, NOT NULL | — | — |

## nsp_eventos_que_nunca_deveriam_ocorrer

> Origem: `188_nsp_agente_de_triagem.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `item` | `SMALLINT` | PK | — | — |
| `evento` | `TEXT` | NOT NULL | — | — |
| `exige_obito_ou_lesao_grave` | `BOOLEAN` | NOT NULL | — | — |

## nsp_triagens

> Origem: `188_nsp_agente_de_triagem.sql` (alterada em: 197_nsp_tela_de_triagem.sql, 253_nsp_triagem_no_tipo_do_notivisa.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `notificacao_id` | `UUID` | NOT NULL | — | `nsp_notificacoes.id` |
| `versao` | `INTEGER` | NOT NULL | — | — |
| `autor_tipo` | `TEXT` | NOT NULL | — | — |
| `assunto` | `TEXT` | NOT NULL | — | — |
| `natureza` | `TEXT` | NOT NULL | — | — |
| `grau_de_dano` | `TEXT` | NOT NULL | — | — |
| `categoria` | `TEXT` | NOT NULL | — | `nsp_categorias.codigo` |
| `incidente` | `TEXT` | — | — | — |
| `evento_situacao` | `TEXT` | NOT NULL | — | — |
| `evento_item` | `SMALLINT` | — | — | `nsp_eventos_que_nunca_deveriam_ocorrer.item` |
| `evento_motivo` | `TEXT` | — | — | — |
| `iras` | `BOOLEAN` | NOT NULL | — | — |
| `risco_de_imagem` | `BOOLEAN` | NOT NULL | — | — |
| `protocolo_basico` | `TEXT` | NOT NULL | — | — |
| `canais` | `TEXT[]` | NOT NULL | — | — |
| `motivo_do_encaminhamento` | `TEXT` | — | — | — |
| `faixa` | `TEXT` | NOT NULL | — | — |
| `revisao` | `TEXT` | NOT NULL | — | — |
| `justificativa` | `TEXT` | — | — | — |
| `confianca` | `TEXT` | — | — | — |
| `motivo_da_confianca` | `TEXT` | — | — | — |
| `alertas` | `TEXT[]` | NOT NULL | `'{}'` | — |
| `perguntas_ao_notificante` | `TEXT[]` | NOT NULL | `'{}'` | — |
| `prompt_versao` | `TEXT` | — | — | — |
| `base_versao` | `TEXT` | — | — | — |
| `modelo` | `TEXT` | — | — | — |
| `tentativas` | `SMALLINT` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `divergencias` | `TEXT[]` | — | — | — |
| `frequencia` | `TEXT` | — | — | — |
| `prioridade` | `TEXT` | — | — | — |
| `notivisa_tipo` | `TEXT` | — | — | — |
| `notivisa_sublista` | `JSONB` | NOT NULL | `'{}'::jsonb` | — |
| `destino` | `TEXT` | — | — | — |
| `perguntas_de_esclarecimento` | `TEXT[]` | NOT NULL | `'{}'` | — |

**Indexes:**
- `idx_nsp_triagens_notificacao` em `(notificacao_id, versao DESC)` (de `188_nsp_agente_de_triagem.sql`)
- `idx_nsp_triagens_categoria` em `(categoria)` (de `188_nsp_agente_de_triagem.sql`)
- `idx_nsp_triagens_evento_item` em `(evento_item)` (de `188_nsp_agente_de_triagem.sql`)
- `idx_nsp_triagens_autor` em `(autor_id)` (de `197_nsp_tela_de_triagem.sql`)
- `uq_nsp_triagens_uma_decisao_por_notificacao` em `(notificacao_id)` (de `197_nsp_tela_de_triagem.sql`)

## nsp_agente_cota

> Origem: `188_nsp_agente_de_triagem.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `dia` | `DATE` | PK | — | — |
| `chamadas` | `INTEGER` | NOT NULL | `0` | — |

## painel_fotografias

> Origem: `189_fotografia_semanal_do_painel.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `semana` | `DATE` | NOT NULL | — | — |
| `atas_paradas` | `INTEGER` | NOT NULL | `0` | — |
| `aguardam_assinatura` | `INTEGER` | NOT NULL | `0` | — |
| `atrasadas` | `INTEGER` | NOT NULL | `0` | — |
| `vencem_em_3_dias` | `INTEGER` | NOT NULL | `0` | — |
| `conformidade` | `INTEGER` | NOT NULL | `100` | — |
| `ativas` | `INTEGER` | NOT NULL | `0` | — |
| `fotografada_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_painel_fotografias_semana` em `(semana)` (de `189_fotografia_semanal_do_painel.sql`)

## conduta_contestacoes_de_participacao

> Origem: `191_conduta_impedimento_e_citado.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `contestado_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `motivo` | `TEXT` | NOT NULL | — | — |
| `resultado` | `TEXT` | — | — | — |
| `decidida_em` | `TIMESTAMPTZ` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_contestacoes_de_participacao_aberta` em `(caso_id, contestado_id)` (de `191_conduta_impedimento_e_citado.sql`)
- `idx_conduta_contestacoes_de_participacao_caso` em `(caso_id)` (de `191_conduta_impedimento_e_citado.sql`)
- `idx_conduta_contestacoes_de_participacao_contestado` em `(contestado_id)` (de `191_conduta_impedimento_e_citado.sql`)
- `idx_conduta_contestacoes_de_participacao_autor` em `(autor_id)` (de `191_conduta_impedimento_e_citado.sql`)

## conduta_participacao_votos

> Origem: `191_conduta_impedimento_e_citado.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `contestacao_id` | `UUID` | NOT NULL | — | `conduta_contestacoes_de_participacao.id` |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `escolha` | `TEXT` | NOT NULL | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_participacao_votos_pessoa` em `(participante_id)` (de `191_conduta_impedimento_e_citado.sql`)

## conduta_assinaturas

> Origem: `192_conduta_assinaturas.sql` (alterada em: 213_conduta_relatorio_de_apuracao.sql, 215_conduta_termo_de_declaracao.sql, 221_conduta_ata_de_deliberacao.sql, 224_conduta_trilha_e_dossie.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `tipo` | `TEXT` | NOT NULL | — | — |
| `caso_id` | `UUID` | — | — | `conduta_casos.id` |
| `participacao_id` | `UUID` | — | — | `participacoes.id` |
| `na` | `ordem` | NOT NULL | — | — |
| `situacao` | `TEXT` | NOT NULL | `'gerado'` | — |
| `envelope_id` | `TEXT` | — | — | — |
| `documento_key` | `TEXT` | UNIQUE | — | — |
| `cifrada` | `pela` | — | — | — |
| `erro` | `TEXT` | — | — | — |
| `enviado_em` | `TIMESTAMPTZ` | — | — | — |
| `assinado_em` | `TIMESTAMPTZ` | — | — | — |
| `cancelado_em` | `TIMESTAMPTZ` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `relatorio_id` | `UUID` | — | — | `conduta_relatorios.id` |
| `depoimento_id` | `UUID` | — | — | `conduta_depoimentos.id` |
| `ata_id` | `UUID` | — | — | `conduta_atas.id` |
| `codigo_integridade` | `TEXT` | — | — | — |

**Indexes:**
- `idx_conduta_assinaturas_participacao` em `(participacao_id, created_at DESC)` (de `192_conduta_assinaturas.sql`)
- `idx_conduta_assinaturas_caso` em `(caso_id)` (de `192_conduta_assinaturas.sql`)
- `idx_conduta_assinaturas_relatorio` em `(relatorio_id)` (de `213_conduta_relatorio_de_apuracao.sql`)
- `idx_conduta_assinaturas_depoimento` em `(depoimento_id)` (de `215_conduta_termo_de_declaracao.sql`)
- `idx_conduta_assinaturas_ata` em `(ata_id)` (de `221_conduta_ata_de_deliberacao.sql`)

## conduta_depoimentos

> Origem: `193_conduta_depoimentos.sql` (alterada em: 215_conduta_termo_de_declaracao.sql, 255_conduta_codigo_da_gravacao.sql, 262_conduta_fila_do_comite.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `nome_cifrado` | `TEXT` | NOT NULL | — | — |
| `cargo_cifrado` | `TEXT` | NOT NULL | — | — |
| `papel` | `TEXT` | NOT NULL | — | — |
| `criado_por` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `sem_gravacao_em` | `TIMESTAMPTZ` | — | — | — |
| `sem_gravacao_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `sem_gravacao_motivo_cifrado` | `TEXT` | — | — | — |
| `pontos_cifrados` | `TEXT` | — | — | — |
| `concluido_em` | `TIMESTAMPTZ` | — | — | — |
| `concluido_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `roteiro_cifrado` | `TEXT` | — | — | — |
| `codigo_gravacao` | `TEXT` | — | — | — |
| `audio_sem_codigo_em` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `idx_conduta_depoimentos_caso` em `(caso_id)` (de `193_conduta_depoimentos.sql`)
- `idx_conduta_depoimentos_criado_por` em `(criado_por)` (de `193_conduta_depoimentos.sql`)
- `idx_conduta_depoimentos_sem_gravacao_por` em `(sem_gravacao_por)` (de `193_conduta_depoimentos.sql`)
- `idx_conduta_depoimentos_concluido_por` em `(concluido_por)` (de `193_conduta_depoimentos.sql`)
- `uq_conduta_depoimentos_codigo_gravacao` em `(codigo_gravacao)` (de `255_conduta_codigo_da_gravacao.sql`)

## conduta_depoimento_arquivos

> Origem: `193_conduta_depoimentos.sql` (alterada em: 224_conduta_trilha_e_dossie.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `depoimento_id` | `UUID` | NOT NULL | — | `conduta_depoimentos.id` |
| `tipo` | `TEXT` | NOT NULL | — | — |
| `versao` | `INTEGER` | NOT NULL | — | — |
| `pagina` | `INTEGER` | NOT NULL | `1` | — |
| `storage_path` | `TEXT` | UNIQUE, NOT NULL | — | — |
| `content_type` | `TEXT` | NOT NULL | — | — |
| `tamanho_bytes` | `BIGINT` | NOT NULL | — | — |
| `enviado_por` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `enviado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `codigo_integridade` | `TEXT` | — | — | — |

**Indexes:**
- `idx_conduta_depoimento_arquivos_enviado_por` em `(enviado_por)` (de `193_conduta_depoimentos.sql`)

## conduta_depoimento_conferencia

> Origem: `193_conduta_depoimentos.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `depoimento_id` | `UUID` | NOT NULL | — | `conduta_depoimentos.id` |
| `item` | `TEXT` | NOT NULL | — | — |
| `marcado_por` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `marcado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_depoimento_conferencia_marcado_por` em `(marcado_por)` (de `193_conduta_depoimentos.sql`)

## email_de_segunda

> Origem: `196_email_de_segunda.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `semana` | `DATE` | NOT NULL | — | — |
| `enviado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_email_de_segunda_semana` em `(semana)` (de `196_email_de_segunda.sql`)

## nsp_cortes_de_frequencia

> Origem: `197_nsp_tela_de_triagem.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `BOOLEAN` | PK | `true` | — |
| `janela_meses` | `SMALLINT` | NOT NULL | `12` | — |
| `incomum_a_partir` | `SMALLINT` | NOT NULL | `1` | — |
| `ocasional_a_partir` | `SMALLINT` | NOT NULL | `2` | — |
| `frequente_a_partir` | `SMALLINT` | NOT NULL | `4` | — |
| `atualizado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `atualizado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_cortes_de_frequencia_atualizado_por` em `(atualizado_por)` (de `197_nsp_tela_de_triagem.sql`)

## conduta_codigo_versoes

> Origem: `198_conduta_codigo_de_conduta.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `versao` | `INTEGER` | NOT NULL | — | — |
| `vigente_desde` | `DATE` | NOT NULL | — | — |
| `storage_path` | `TEXT` | NOT NULL | — | — |
| `nome_arquivo` | `TEXT` | NOT NULL | — | — |
| `tamanho_bytes` | `INTEGER` | NOT NULL | — | — |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## conduta_avisos

> Origem: `199_conduta_avisos_por_email.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `motivo` | `TEXT` | NOT NULL | — | — |
| `referencia` | `TEXT` | NOT NULL | — | — |
| `na_hora` | `BOOLEAN` | NOT NULL | `false` | — |
| `situacao` | `TEXT` | NOT NULL | `'pendente'` | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `enviado_em` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `idx_conduta_avisos_pendentes` em `(na_hora, criado_em)` (de `199_conduta_avisos_por_email.sql`)

## conduta_sugestoes

> Origem: `200_conduta_agente_de_triagem.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `caso_id` | `UUID` | PK | — | `conduta_casos.id` |
| `situacao` | `TEXT` | NOT NULL | — | — |
| `motivo_manual` | `TEXT` | — | — | — |
| `sugestao_cifrada` | `TEXT` | — | — | — |
| `modelo` | `TEXT` | NOT NULL | — | — |
| `prompt_versao` | `TEXT` | NOT NULL | — | — |
| `criada_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

## conduta_sugestao_respostas

> Origem: `200_conduta_agente_de_triagem.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_sugestoes.caso_id` |
| `item` | `TEXT` | NOT NULL | — | — |
| `resposta` | `TEXT` | NOT NULL | — | — |
| `motivo_cifrado` | `TEXT` | — | — | — |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `respondida_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_sugestao_respostas_autor` em `(autor_id)` (de `200_conduta_agente_de_triagem.sql`)

## conduta_agente_cota

> Origem: `200_conduta_agente_de_triagem.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `dia` | `DATE` | PK | — | — |
| `chamadas` | `INTEGER` | NOT NULL | `0` | — |

## conduta_notas_nsp

> Origem: `203_conduta_nota_ao_nucleo.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `texto_cifrado` | `TEXT` | NOT NULL | — | — |
| `escrita_por` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `escrita_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `enviada_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `enviada_em` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `uq_conduta_notas_nsp_pendente` em `(caso_id)` (de `203_conduta_nota_ao_nucleo.sql`)
- `idx_conduta_notas_nsp_caso` em `(caso_id)` (de `203_conduta_nota_ao_nucleo.sql`)
- `idx_conduta_notas_nsp_escrita_por` em `(escrita_por)` (de `203_conduta_nota_ao_nucleo.sql`)
- `idx_conduta_notas_nsp_enviada_por` em `(enviada_por)` (de `203_conduta_nota_ao_nucleo.sql`)

## nsp_notas_do_comite

> Origem: `203_conduta_nota_ao_nucleo.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `texto` | `TEXT` | NOT NULL | — | — |
| `enviada_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_notas_do_comite_enviada_em` em `(enviada_em DESC)` (de `203_conduta_nota_ao_nucleo.sql`)

## nsp_esclarecimentos

> Origem: `207_nsp_perguntas_de_esclarecimento.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `notificacao_id` | `UUID` | NOT NULL | — | `nsp_notificacoes.id` |
| `triagem_id` | `UUID` | NOT NULL | — | `nsp_triagens.id` |
| `pergunta` | `TEXT` | NOT NULL | — | — |
| `resposta` | `TEXT` | NOT NULL | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_esclarecimentos_triagem` em `(triagem_id)` (de `207_nsp_perguntas_de_esclarecimento.sql`)

## nsp_tabela_de_prazos

> Origem: `208_nsp_prazos_do_caso.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `faixa` | `TEXT` | NOT NULL | — | — |
| `marco` | `TEXT` | NOT NULL | — | — |
| `valor` | `SMALLINT` | — | — | — |
| `unidade` | `TEXT` | — | — | — |
| `atualizado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `atualizado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_tabela_de_prazos_atualizado_por` em `(atualizado_por)` (de `208_nsp_prazos_do_caso.sql`)

## nsp_tabela_de_prazos_historico

> Origem: `208_nsp_prazos_do_caso.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `faixa` | `TEXT` | NOT NULL | — | — |
| `marco` | `TEXT` | NOT NULL | — | — |
| `de_valor` | `SMALLINT` | — | — | — |
| `de_unidade` | `TEXT` | — | — | — |
| `para_valor` | `SMALLINT` | — | — | — |
| `para_unidade` | `TEXT` | — | — | — |
| `alterado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `alterado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_tabela_de_prazos_historico_alterado_em` em `(alterado_em DESC)` (de `208_nsp_prazos_do_caso.sql`)
- `idx_nsp_tabela_de_prazos_historico_alterado_por` em `(alterado_por)` (de `208_nsp_prazos_do_caso.sql`)

## nsp_prazos_do_caso

> Origem: `208_nsp_prazos_do_caso.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `notificacao_id` | `UUID` | NOT NULL | — | `nsp_notificacoes.id` |
| `marco` | `TEXT` | NOT NULL | — | — |
| `tipo` | `TEXT` | NOT NULL | — | — |
| `valor` | `SMALLINT` | NOT NULL | — | — |
| `unidade` | `TEXT` | NOT NULL | — | — |
| `contado_de` | `TIMESTAMPTZ` | NOT NULL | — | — |
| `vence_em` | `TIMESTAMPTZ` | NOT NULL | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_prazos_do_caso_vence_em` em `(vence_em)` (de `208_nsp_prazos_do_caso.sql`)

## nsp_notificacoes_externas

> Origem: `208_nsp_prazos_do_caso.sql` (alterada em: 256_nsp_numero_do_notivisa.sql, 260_nsp_investigacao_guiada.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `notificacao_id` | `UUID` | UNIQUE, NOT NULL | — | `nsp_notificacoes.id` |
| `sistema` | `TEXT` | NOT NULL | — | — |
| `prazo_legal` | `TIMESTAMPTZ` | NOT NULL | — | — |
| `estado` | `TEXT` | NOT NULL | `'pendente'` | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `numero_notivisa` | `TEXT` | — | — | — |
| `enviada_em` | `TIMESTAMPTZ` | — | — | — |
| `enviada_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `complemento_pendente` | `BOOLEAN` | NOT NULL | — | `participantes.id` |

**Indexes:**
- `idx_nsp_notificacoes_externas_prazo` em `(estado, prazo_legal)` (de `208_nsp_prazos_do_caso.sql`)
- `idx_nsp_notificacoes_externas_enviada_por` em `(enviada_por)` (de `256_nsp_numero_do_notivisa.sql`)
- `idx_nsp_notificacoes_externas_complemento` em `(sistema)` (de `260_nsp_investigacao_guiada.sql`)
- `idx_nsp_notificacoes_externas_complemento_por` em `(complemento_enviado_por)` (de `260_nsp_investigacao_guiada.sql`)

## nsp_encaminhamentos

> Origem: `209_nsp_encaminhamento.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `notificacao_id` | `UUID` | NOT NULL | — | `nsp_notificacoes.id` |
| `destinos` | `TEXT[]` | NOT NULL | — | — |
| `motivo` | `TEXT` | NOT NULL | — | — |
| `orientacao` | `TEXT` | — | — | — |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_encaminhamentos_notificacao` em `(notificacao_id, criado_em)` (de `209_nsp_encaminhamento.sql`)
- `idx_nsp_encaminhamentos_autor` em `(autor_id)` (de `209_nsp_encaminhamento.sql`)

## nsp_recalibracoes

> Origem: `210_nsp_recalibracao_do_agente.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `marco` | `SMALLINT` | PK | — | — |
| `devida_em` | `DATE` | NOT NULL | — | — |
| `pendencias` | `TEXT[]` | NOT NULL | `'{}'` | — |
| `criada_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `decisao` | `TEXT` | — | — | — |
| `decidido_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `decidido_em` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `idx_nsp_recalibracoes_decidido_por` em `(decidido_por)` (de `210_nsp_recalibracao_do_agente.sql`)

## tecnologia_perguntas

> Origem: `211_tecnologia_pergunta_da_vitta.sql` (alterada em: 232_pedido_da_vitta_passo_a_passo.sql, 236_pedido_espera_outro.sql, 237_achei_um_problema.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `demanda_id` | `UUID` | NOT NULL | — | `tecnologia_demandas.id` |
| `mensagem_id` | `UUID` | UNIQUE | — | `tecnologia_conversa_da_demanda.id` |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `destinatario_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `assunto` | `TEXT` | NOT NULL | — | — |
| `texto` | `TEXT` | NOT NULL | — | — |
| `por_que_precisa` | `TEXT` | NOT NULL | — | — |
| `o_que_esta_parado` | `TEXT` | NOT NULL | — | — |
| `o_que_anda_depois` | `TEXT` | NOT NULL | — | — |
| `ganho` | `TEXT` | NOT NULL | — | — |
| `opcoes` | `JSONB` | NOT NULL | `'[]'::jsonb` | — |
| `recomendada` | `TEXT` | — | — | — |
| `porque_da_recomendada` | `TEXT` | — | — | — |
| `estado` | `TEXT` | NOT NULL | `'aberta'` | — |
| `resposta_opcao` | `TEXT` | — | — | — |
| `resposta_texto` | `TEXT` | — | — | — |
| `respondida_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `respondida_em_nome_de` | `VARCHAR(10)` | — | — | `participantes.id` |
| `respondida_em` | `TIMESTAMPTZ` | — | — | — |
| `resolucao_decidido` | `TEXT` | — | — | — |
| `resolucao_destravou` | `TEXT` | — | — | — |
| `resolvida_em` | `TIMESTAMPTZ` | — | — | — |
| `cancelada_em` | `TIMESTAMPTZ` | — | — | — |
| `lembrete_enviado_em` | `TIMESTAMPTZ` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `tipo` | `TEXT` | NOT NULL | `'pergunta'` | `participantes.id` |
| `espera_pedido_id` | `uuid` | — | — | `tecnologia_perguntas.id` |
| `espera_demanda_id` | `uuid` | — | — | `tecnologia_demandas.id` |

**Indexes:**
- `idx_tecnologia_perguntas_demanda` em `(demanda_id, criado_em)` (de `211_tecnologia_pergunta_da_vitta.sql`)
- `idx_tecnologia_perguntas_abertas` em `(criado_em)` (de `211_tecnologia_pergunta_da_vitta.sql`)
- `idx_tecnologia_perguntas_destinatario` em `(destinatario_id)` (de `211_tecnologia_pergunta_da_vitta.sql`)
- `idx_tecnologia_perguntas_card` em `(card_projeto, card_numero)` (de `232_pedido_da_vitta_passo_a_passo.sql`)
- `tecnologia_perguntas_espera_pedido_id_idx` em `(espera_pedido_id)` (de `236_pedido_espera_outro.sql`)
- `tecnologia_perguntas_espera_demanda_id_idx` em `(espera_demanda_id)` (de `237_achei_um_problema.sql`)

## tecnologia_conversas_do_me_explique

> Origem: `211_tecnologia_pergunta_da_vitta.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `pergunta_id` | `UUID` | NOT NULL | — | `tecnologia_perguntas.id` |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `mensagens` | `JSONB` | NOT NULL | `'[]'::jsonb` | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `atualizado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_tecnologia_conversas_do_me_explique_participante` em `(participante_id)` (de `211_tecnologia_pergunta_da_vitta.sql`)

## nsp_ausencias_da_presidencia

> Origem: `212_nsp_suplente_em_exercicio.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `participacao_id` | `UUID` | NOT NULL | — | `participacoes.id` |
| `inicio` | `DATE` | NOT NULL | — | — |
| `fim` | `DATE` | NOT NULL | — | — |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_ausencias_da_presidencia_participacao` em `(participacao_id, inicio, fim)` (de `212_nsp_suplente_em_exercicio.sql`)
- `idx_nsp_ausencias_da_presidencia_autor` em `(autor_id)` (de `212_nsp_suplente_em_exercicio.sql`)

## conduta_relatorios

> Origem: `213_conduta_relatorio_de_apuracao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `tipo` | `TEXT` | NOT NULL | — | — |
| `versao` | `INTEGER` | NOT NULL | — | — |
| `texto_cifrado` | `TEXT` | NOT NULL | — | — |
| `origem` | `TEXT` | NOT NULL | — | — |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_relatorios_autor` em `(autor_id)` (de `213_conduta_relatorio_de_apuracao.sql`)

## conduta_selos

> Origem: `214_conduta_rota_especial.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `caso_id` | `UUID` | PK | — | `conduta_casos.id` |
| `relato_cifrado` | `TEXT` | NOT NULL | — | — |
| `selado_em` | `TIMESTAMPTZ` | NOT NULL | — | — |
| `codigo` | `TEXT` | NOT NULL | — | — |

## conduta_entregas_do_parecer

> Origem: `214_conduta_rota_especial.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `caso_id` | `UUID` | PK | — | `conduta_casos.id` |
| `destinatario_cifrado` | `TEXT` | NOT NULL | — | — |
| `entregue_em` | `DATE` | NOT NULL | — | — |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `registrado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_entregas_do_parecer_autor` em `(autor_id)` (de `214_conduta_rota_especial.sql`)

## conduta_votos

> Origem: `216_conduta_voto_e_trava_de_robustez.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `rodada` | `INTEGER` | NOT NULL | — | — |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `voto_cifrado` | `TEXT` | NOT NULL | — | — |
| `votado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_votos_participante` em `(participante_id)` (de `216_conduta_voto_e_trava_de_robustez.sql`)

## conduta_trava_preenchimentos

> Origem: `216_conduta_voto_e_trava_de_robustez.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `versao` | `INTEGER` | NOT NULL | — | — |
| `itens_cifrado` | `TEXT` | NOT NULL | — | — |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_trava_preenchimentos_autor` em `(autor_id)` (de `216_conduta_voto_e_trava_de_robustez.sql`)

## conduta_trava_confirmacoes

> Origem: `216_conduta_voto_e_trava_de_robustez.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `item` | `TEXT` | NOT NULL | — | — |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `confirmado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_trava_confirmacoes_participante` em `(participante_id)` (de `216_conduta_voto_e_trava_de_robustez.sql`)

## conduta_ciencias_do_codigo

> Origem: `216_conduta_voto_e_trava_de_robustez.sql` (alterada em: 224_conduta_trilha_e_dossie.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `versao` | `INTEGER` | NOT NULL | — | — |
| `storage_path` | `TEXT` | NOT NULL | — | — |
| `content_type` | `TEXT` | NOT NULL | — | — |
| `tamanho_bytes` | `BIGINT` | NOT NULL | — | — |
| `enviado_por` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `enviado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `codigo_integridade` | `TEXT` | — | — | — |

**Indexes:**
- `idx_conduta_ciencias_do_codigo_enviado_por` em `(enviado_por)` (de `216_conduta_voto_e_trava_de_robustez.sql`)

## conduta_afastamentos

> Origem: `217_conduta_afastamento_cautelar.sql` (alterada em: 224_conduta_trilha_e_dossie.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `citado_id` | `UUID` | NOT NULL | — | `conduta_citados.id` |
| `rota` | `TEXT` | NOT NULL | — | — |
| `quem_cifrado` | `TEXT` | NOT NULL | — | — |
| `motivo_cifrado` | `TEXT` | NOT NULL | — | — |
| `registrado_por` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `registrado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `entregue_ao_dp_em` | `DATE` | — | — | — |
| `entregue_ao_dp_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `entregue_ao_juridico_em` | `DATE` | — | — | — |
| `entregue_ao_juridico_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `parecer_storage_path` | `TEXT` | — | — | — |
| `parecer_tamanho_bytes` | `INTEGER` | — | — | — |
| `parecer_anexado_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `parecer_anexado_em` | `TIMESTAMPTZ` | — | — | — |
| `parecer_resultado` | `TEXT` | — | — | — |
| `ciencia_de` | `TEXT[]` | — | — | — |
| `ele` | `leva` | — | — | — |
| `parecer_codigo_integridade` | `TEXT` | — | — | — |

**Indexes:**
- `idx_conduta_afastamentos_caso` em `(caso_id)` (de `217_conduta_afastamento_cautelar.sql`)
- `idx_conduta_afastamentos_citado` em `(citado_id)` (de `217_conduta_afastamento_cautelar.sql`)
- `idx_conduta_afastamentos_registrado_por` em `(registrado_por)` (de `217_conduta_afastamento_cautelar.sql`)
- `idx_conduta_afastamentos_entregue_ao_dp_por` em `(entregue_ao_dp_por)` (de `217_conduta_afastamento_cautelar.sql`)
- `idx_conduta_afastamentos_entregue_ao_juridico_por` em `(entregue_ao_juridico_por)` (de `217_conduta_afastamento_cautelar.sql`)
- `idx_conduta_afastamentos_parecer_anexado_por` em `(parecer_anexado_por)` (de `217_conduta_afastamento_cautelar.sql`)
- `idx_conduta_afastamentos_rota` em `(rota, registrado_em DESC)` (de `217_conduta_afastamento_cautelar.sql`)

## nsp_recebimentos

> Origem: `220_nsp_recebido_do_setor.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `encaminhamento_id` | `UUID` | NOT NULL | — | `nsp_encaminhamentos.id` |
| `notificacao_id` | `UUID` | NOT NULL | — | `nsp_notificacoes.id` |
| `destino` | `TEXT` | NOT NULL | — | — |
| `setor` | `TEXT` | NOT NULL | — | — |
| `destinatario_nome` | `TEXT` | NOT NULL | — | — |
| `destinatario_email` | `TEXT` | NOT NULL | — | — |
| `papel` | `TEXT` | NOT NULL | — | — |
| `token_hash` | `TEXT` | UNIQUE | — | — |
| `expira_em` | `TIMESTAMPTZ` | — | — | — |
| `enviado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `reenviado_em` | `TIMESTAMPTZ` | — | — | — |
| `recebido_em` | `TIMESTAMPTZ` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_nsp_recebimentos_notificacao` em `(notificacao_id, enviado_em)` (de `220_nsp_recebido_do_setor.sql`)
- `idx_nsp_recebimentos_sem_clique` em `(enviado_em)` (de `220_nsp_recebido_do_setor.sql`)

## conduta_atas

> Origem: `221_conduta_ata_de_deliberacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `versao` | `INTEGER` | NOT NULL | — | — |
| `rodada` | `INTEGER` | NOT NULL | — | — |
| `votantes` | `VARCHAR(10)[]` | NOT NULL | — | — |
| `ata_cifrada` | `TEXT` | NOT NULL | — | — |
| `pontos_cifrados` | `TEXT` | — | — | — |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_atas_autor` em `(autor_id)` (de `221_conduta_ata_de_deliberacao.sql`)

## conduta_reuniao_transcricoes

> Origem: `221_conduta_ata_de_deliberacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `versao` | `INTEGER` | NOT NULL | — | — |
| `storage_path` | `TEXT` | NOT NULL | — | — |
| `content_type` | `TEXT` | NOT NULL | — | — |
| `tamanho_bytes` | `BIGINT` | NOT NULL | — | — |
| `enviado_por` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `enviado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_reuniao_transcricoes_enviado_por` em `(enviado_por)` (de `221_conduta_ata_de_deliberacao.sql`)

## conduta_reuniao_conferencia

> Origem: `221_conduta_ata_de_deliberacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `item` | `TEXT` | NOT NULL | — | — |
| `marcado_por` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `marcado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_reuniao_conferencia_marcado_por` em `(marcado_por)` (de `221_conduta_ata_de_deliberacao.sql`)

## pendencias_links_pessoais

> Origem: `222_link_pessoal_das_pendencias.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `token_hash` | `TEXT` | NOT NULL | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `expira_em` | `TIMESTAMPTZ` | NOT NULL | `now() + interval '14 days'` | — |
| `revogado_em` | `TIMESTAMPTZ` | — | — | — |

**Indexes:**
- `idx_pendencias_links_pessoais_hash` em `(token_hash)` (de `222_link_pessoal_das_pendencias.sql`)
- `idx_pendencias_links_pessoais_vivos` em `(participante_id)` (de `222_link_pessoal_das_pendencias.sql`)

## conduta_retornos

> Origem: `223_conduta_recomendacao_medida_e_retorno.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `versao` | `INTEGER` | NOT NULL | — | — |
| `denunciante_cifrado` | `TEXT` | NOT NULL | — | — |
| `acusado_cifrado` | `TEXT` | NOT NULL | — | — |
| `origem` | `TEXT` | NOT NULL | — | — |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_retornos_autor` em `(autor_id)` (de `223_conduta_recomendacao_medida_e_retorno.sql`)

## conduta_decisoes_da_medida

> Origem: `223_conduta_recomendacao_medida_e_retorno.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | UNIQUE, NOT NULL | — | `conduta_casos.id` |
| `decisao` | `TEXT` | NOT NULL | — | — |
| `justificativa_cifrada` | `TEXT` | — | — | — |
| `decidida_em` | `DATE` | NOT NULL | — | — |
| `registrada_por` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `registrada_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_decisoes_da_medida_registrada_por` em `(registrada_por)` (de `223_conduta_recomendacao_medida_e_retorno.sql`)

## conduta_comunicacoes_da_medida

> Origem: `223_conduta_recomendacao_medida_e_retorno.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `versao` | `INTEGER` | NOT NULL | — | — |
| `storage_path` | `TEXT` | NOT NULL | — | — |
| `content_type` | `TEXT` | NOT NULL | — | — |
| `tamanho_bytes` | `BIGINT` | NOT NULL | — | — |
| `enviado_por` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `enviado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_comunicacoes_da_medida_enviado_por` em `(enviado_por)` (de `223_conduta_recomendacao_medida_e_retorno.sql`)

## conduta_correcoes_sugeridas

> Origem: `223_conduta_recomendacao_medida_e_retorno.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `versao` | `INTEGER` | NOT NULL | — | — |
| `itens_cifrado` | `TEXT` | NOT NULL | — | — |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_correcoes_sugeridas_autor` em `(autor_id)` (de `223_conduta_recomendacao_medida_e_retorno.sql`)

## conduta_correcoes

> Origem: `223_conduta_recomendacao_medida_e_retorno.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `texto_cifrado` | `TEXT` | NOT NULL | — | — |
| `responsavel_cifrado` | `TEXT` | NOT NULL | — | — |
| `prazo_em` | `DATE` | NOT NULL | — | — |
| `escolhida_por` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `escolhida_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_conduta_correcoes_caso` em `(caso_id)` (de `223_conduta_recomendacao_medida_e_retorno.sql`)
- `idx_conduta_correcoes_escolhida_por` em `(escolhida_por)` (de `223_conduta_recomendacao_medida_e_retorno.sql`)

## conduta_verificacoes_de_retaliacao

> Origem: `229_conduta_verificacao_de_retaliacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `caso_id` | `UUID` | NOT NULL | — | `conduta_casos.id` |
| `marco` | `SMALLINT` | NOT NULL | — | — |
| `houve` | `BOOLEAN` | NOT NULL | — | — |
| `observacao_cifrada` | `TEXT` | — | — | — |
| `verificada_por` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `verificada_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `caso_novo_id` | `UUID` | — | — | `conduta_casos.id` |

**Indexes:**
- `idx_conduta_verificacoes_de_retaliacao_verificada_por` em `(verificada_por)` (de `229_conduta_verificacao_de_retaliacao.sql`)
- `idx_conduta_verificacoes_de_retaliacao_caso_novo` em `(caso_novo_id)` (de `229_conduta_verificacao_de_retaliacao.sql`)

## tecnologia_checks_do_pedido

> Origem: `232_pedido_da_vitta_passo_a_passo.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `pedido_id` | `UUID` | NOT NULL | — | `tecnologia_perguntas.id` |
| `passo` | `SMALLINT` | NOT NULL | — | — |
| `marcado` | `BOOLEAN` | NOT NULL | — | — |
| `por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `em_nome_de` | `VARCHAR(10)` | — | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_tecnologia_checks_do_pedido_pedido` em `(pedido_id, criado_em)` (de `232_pedido_da_vitta_passo_a_passo.sql`)

## pendencia_anexos

> Origem: `239_anexo_da_conclusao_da_pendencia.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `BIGINT` | PK | — | — |
| `id_acao` | `VARCHAR(10)` | NOT NULL | — | `pendencias.id_acao` |
| `evento_id` | `BIGINT` | UNIQUE, NOT NULL | — | `pendencia_historico.id` |
| `storage_path` | `TEXT` | NOT NULL | — | — |
| `nome_original` | `TEXT` | NOT NULL | — | — |
| `content_type` | `TEXT` | NOT NULL | — | — |
| `tamanho_bytes` | `BIGINT` | NOT NULL | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_pendencia_anexos_acao` em `(id_acao)` (de `239_anexo_da_conclusao_da_pendencia.sql`)

## nsp_pacientes_da_notificacao

> Origem: `245_nsp_paciente_e_dados_minimos.sql` (alterada em: 247_nsp_dados_minimos_da_ouvidoria.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `notificacao_id` | `UUID` | PK | — | `nsp_notificacoes.id` |
| `nome` | `TEXT` | — | — | — |
| `leito` | `TEXT` | — | — | — |
| `atendimento` | `TEXT` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `atualizado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `nascimento` | `DATE` | — | — | — |

## setor_lideres

> Origem: `250_organograma.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `setor_id` | `UUID` | NOT NULL | — | `setores.id` |
| `participante_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `created_by` | `VARCHAR(10)` | — | — | `participantes.id` |

**Indexes:**
- `idx_setor_lideres_participante` em `(participante_id)` (de `250_organograma.sql`)
- `idx_setor_lideres_created_by` em `(created_by)` (de `250_organograma.sql`)

## organograma_registro

> Origem: `250_organograma.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `BIGINT` | PK | — | — |
| `autor_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `tipo` | `TEXT` | NOT NULL | — | — |
| `alvo` | `TEXT` | NOT NULL | — | — |
| `antes` | `JSONB` | — | — | — |
| `depois` | `JSONB` | — | — | — |

**Indexes:**
- `idx_organograma_registro_autor` em `(autor_id)` (de `250_organograma.sql`)
- `idx_organograma_registro_created_at` em `(created_at DESC)` (de `250_organograma.sql`)

## gravacoes_do_fireflies

> Origem: `254_gravacoes_do_fireflies.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `BIGINT` | PK | — | — |
| `meeting_id` | `TEXT` | NOT NULL | — | — |
| `estado` | `TEXT` | NOT NULL | `'recebida'` | — |
| `id_reuniao` | `VARCHAR(20)` | — | — | `reunioes.id_reuniao` |
| `apagar_pendente` | `BOOLEAN` | NOT NULL | `FALSE` | — |
| `apagada_no_fireflies_em` | `TIMESTAMPTZ` | — | — | — |
| `titulo` | `TEXT` | — | — | — |
| `texto` | `TEXT` | — | — | — |
| `data` | `DATE` | — | — | — |
| `hora` | `TIME` | — | — | — |
| `duracao_minutos` | `NUMERIC` | — | — | — |
| `expira_em` | `TIMESTAMPTZ` | — | — | — |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `idx_gravacoes_do_fireflies_id_reuniao` em `(id_reuniao)` (de `254_gravacoes_do_fireflies.sql`)
- `idx_gravacoes_do_fireflies_na_fila` em `(expira_em)` (de `254_gravacoes_do_fireflies.sql`)
- `idx_gravacoes_do_fireflies_apagar_pendente` em `(meeting_id)` (de `254_gravacoes_do_fireflies.sql`)

## nsp_designacoes

> Origem: `259_nsp_designacao_da_investigacao.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `notificacao_id` | `UUID` | NOT NULL | — | `nsp_notificacoes.id` |
| `investigador_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `colaborador_id` | `VARCHAR(10)` | — | — | `participantes.id` |
| `faixa` | `TEXT` | NOT NULL | — | — |
| `citados` | `VARCHAR(10)[]` | NOT NULL | `'{}'` | — |
| `autor_id` | `VARCHAR(10)` | NOT NULL | — | `participantes.id` |
| `degrau_cobrado` | `SMALLINT` | NOT NULL | `0` | — |
| `concluida_em` | `TIMESTAMPTZ` | — | — | — |
| `substituida_em` | `TIMESTAMPTZ` | — | — | — |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |

**Indexes:**
- `uq_nsp_designacoes_vigente` em `(notificacao_id)` (de `259_nsp_designacao_da_investigacao.sql`)
- `idx_nsp_designacoes_notificacao` em `(notificacao_id)` (de `259_nsp_designacao_da_investigacao.sql`)
- `idx_nsp_designacoes_abertas` em `(notificacao_id)` (de `259_nsp_designacao_da_investigacao.sql`)
- `idx_nsp_designacoes_investigador` em `(investigador_id)` (de `259_nsp_designacao_da_investigacao.sql`)
- `idx_nsp_designacoes_colaborador` em `(colaborador_id)` (de `259_nsp_designacao_da_investigacao.sql`)
- `idx_nsp_designacoes_autor` em `(autor_id)` (de `259_nsp_designacao_da_investigacao.sql`)

## nsp_investigacoes

> Origem: `260_nsp_investigacao_guiada.sql` (alterada em: 261_nsp_revisao_da_investigacao.sql)

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `notificacao_id` | `UUID` | PK | — | `nsp_notificacoes.id` |
| `roteiro` | `JSONB` | — | — | — |
| `roteiro_em` | `TIMESTAMPTZ` | — | — | — |
| `roteiro_modelo` | `TEXT` | — | — | — |
| `roteiro_prompt_versao` | `TEXT` | — | — | — |
| `retorno` | `JSONB` | NOT NULL | `'{}'::jsonb` | — |
| `secoes_completas_pedidas_em` | `TIMESTAMPTZ` | — | — | — |
| `secoes_completas_pedidas_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `concluida_em` | `TIMESTAMPTZ` | — | — | — |
| `concluida_por` | `VARCHAR(10)` | — | — | `participantes.id` |
| `criado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `atualizado_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `revisao` | `JSONB` | NOT NULL | — | `participantes.id` |

**Indexes:**
- `idx_nsp_investigacoes_pedidas_por` em `(secoes_completas_pedidas_por)` (de `260_nsp_investigacao_guiada.sql`)
- `idx_nsp_investigacoes_concluida_por` em `(concluida_por)` (de `260_nsp_investigacao_guiada.sql`)
- `idx_nsp_investigacoes_devolvida_por` em `(devolvida_por)` (de `261_nsp_revisao_da_investigacao.sql`)

## conduta_gravacoes_sem_destino

> Origem: `262_conduta_fila_do_comite.sql`

| Campo | Tipo | Constraints | Default | FK |
|-------|------|-------------|---------|-----|
| `id` | `UUID` | PK | `gen_random_uuid()` | — |
| `meeting_id` | `TEXT` | NOT NULL | — | — |
| `data` | `DATE` | — | — | — |
| `hora` | `TIME` | — | — | — |
| `duracao_minutos` | `NUMERIC` | — | — | — |
| `transcricao_path` | `TEXT` | — | — | — |
| `audio_path` | `TEXT` | — | — | — |
| `apagada_no_fireflies_em` | `TIMESTAMPTZ` | — | — | — |
| `recebida_em` | `TIMESTAMPTZ` | NOT NULL | `now()` | — |
| `expira_em` | `TIMESTAMPTZ` | NOT NULL | — | — |

**Indexes:**
- `idx_conduta_gravacoes_sem_destino_expira_em` em `(expira_em)` (de `262_conduta_fila_do_comite.sql`)

---

**Resumo:** 185 tabelas vivas.
