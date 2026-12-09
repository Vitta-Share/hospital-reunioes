-- Local da reunião no agendamento (issue #2458).
-- A coluna `local` saiu na 032 porque todas as reuniões eram na mesma sala.
-- O hospital passou a usar mais de um espaço, então ela volta: guarda o nome
-- do local escolhido (Auditório, Sala de reuniões da Diretoria, Online) ou o
-- que a pessoa escreveu em Outro. A lista fixa mora na tela. Nulo para as
-- reuniões antigas: a obrigação é do agendamento, não da coluna.
ALTER TABLE reunioes ADD COLUMN IF NOT EXISTS local TEXT;


-- recibo: a subida espera este número no /api/health (issue #969)
INSERT INTO migracoes_aplicadas (numero) VALUES (249) ON CONFLICT (numero) DO NOTHING;
