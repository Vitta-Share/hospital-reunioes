# ROTAS.md
<!-- gerado automaticamente por /snapshot — não editar -->
<!-- last_update: 2026-12-11T08:19+0000 -->

Endpoints HTTP expostos pelo backend FastAPI do Hospital Reuniões.

## aceite (`app/routers/aceite.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/aceite/meu-link` | Link de aceite do próprio signatário, para o sino do Facilitador. | ✅ |
| GET | `/aceite/{token}` | Dados da página pública: a ata completa + quem está aceitando. | ❌ |
| POST | `/aceite/{token}/aceitar` | Botão "Li e aceito": registra o aceite (origem `aceite_interno`), cria | ❌ |

## admin (`app/routers/admin/acertos_de_setor.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/admin/acertos-de-setor` | Listar sem setor | ✅ |
| PATCH | `/admin/acertos-de-setor/responsaveis/{participante_id}` | Preencher setor do responsavel | ✅ |
| PATCH | `/admin/acertos-de-setor/reunioes/{id_reuniao}` | Preencher setor da reuniao | ✅ |

## acesso (`app/routers/acesso.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/acesso` | Meu acesso | ✅ |

## ana (`app/routers/ana.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/ana/cirurgias-estimativas` | Estimativas de cirurgias ativas, com valores e caveat obrigatório. | ✅ |
| GET | `/ana/consultas-particulares` | Consultas particulares ativas, com preços e diferenciais. | ✅ |
| GET | `/ana/exames` | Exames ativos, com valores, preparo e local de realização. | ✅ |
| POST | `/ana/ouvidoria/protocolos` | Registra a manifestação e devolve o protocolo ANO-NNNN gerado pelo banco | ✅ |
| GET | `/ana/ouvidoria/protocolos/{protocolo}` | Consulta o índice da manifestação pelo número de protocolo (ANO-NNNN). | ✅ |

## pops (`app/routers/pops/assinatura.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/pops/{pop_id}/assinatura/reenviar` | Re-tenta o envio ao ClickSign de uma Versão EM_ASSINATURA. Exclusivo | ✅ |

## assistente-do-app (`app/routers/assistente_do_app.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/assistente-do-app/bug` | As quatro respostas viram a Demanda Registrada e o resumo. | ✅ |
| POST | `/assistente-do-app/bug/{demanda_id}/enviar` | O clique de envio: cria a issue. A falha sai com o motivo, e só outro | ✅ |
| POST | `/assistente-do-app/bug/{demanda_id}/print` | O print vira Anexo da Demanda, e nunca vai ao GitHub. | ✅ |
| POST | `/assistente-do-app/conversa` | Conversa | ✅ |

## auth (`app/routers/auth.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/auth/me` | Retorna dados do usuário autenticado via JWT. | ✅ |

## pops (`app/routers/pops/biblioteca.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/pops/biblioteca` | Os POPs Publicados do escopo do perfil, com metadados completos. | ✅ |

## cadastro (`app/routers/cadastro_setores.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/cadastro/setores` | Listar | ✅ |
| PATCH | `/cadastro/setores/{participante_id}` | Trocar | ✅ |

## admin (`app/routers/admin/central_de_comando.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/admin/central-de-comando/ao-vivo` | Quantas pessoas estão no Site agora, direto da fonte de tempo real do | ✅ |
| POST | `/admin/central-de-comando/atualizar-agora` | Força a renovação da tela pedida, no período pedido, e devolve o | ✅ |
| GET | `/admin/central-de-comando/dados-do-google` | Dados do Google no período: os Visitantes por dia e as Visitas por | ✅ |
| GET | `/admin/central-de-comando/instagram` | A tela do Instagram no período: Seguidores e crescimento, Alcance, | ✅ |
| GET | `/admin/central-de-comando/objetivos` | A galeria dos Objetivos: os seis do catálogo, com o número de hoje (28 | ✅ |
| GET | `/admin/central-de-comando/objetivos/google-reputacao` | A lente de "Melhorar a nota no Google" (issue #1619, ADR 0089): a nota, | ✅ |
| GET | `/admin/central-de-comando/objetivos/{identificador}` | A lente de um Objetivo: os números dele no período, as sugestões (cada uma | ✅ |
| GET | `/admin/central-de-comando/visao-geral` | A Visão Geral no período, por bloco (issue #821): o número-manchete e o | ✅ |

## comentarios (`app/routers/comentarios.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/pendencias/{id_acao}/comentarios` | Lista comentários de uma pendência, ordenados do mais antigo ao mais recente. | ✅ |
| POST | `/pendencias/{id_acao}/comentarios` | Cria um comentário na pendência e gera notificações de menção. | ✅ |
| DELETE | `/pendencias/{id_acao}/comentarios/{comentario_id}` | Exclui um comentário. Apenas o autor pode excluir. | ✅ |
| GET | `/pendencias/{id_acao}/mencionaveis` | Lista participantes mencionáveis no chat da Pendência (quem enxerga a Pendência). | ✅ |

## canal-de-conduta-publico (`app/routers/conduta_acompanhamento.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/conduta/acompanhamento` | A situação do caso e as mensagens do Comitê, com o protocolo e o | ❌ |
| POST | `/conduta/acompanhamento/complemento` | O complemento de quem relatou. Devolve a página já com ele. | ❌ |

## canal-de-conduta (`app/routers/conduta_afastamento.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/comite-de-conduta/afastamentos/pedidos` | Os pedidos de afastamento da Rota Especial, para a coordenação: sem | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/afastamentos` | No caso comum, a decisão do coordenador; na Rota Especial, o pedido do | ✅ |
| GET | `/comite-de-conduta/casos/{caso_id}/afastamentos/{afastamento_id}` | O pedido ao DP e ao Jurídico: só quem afastar e o motivo. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/afastamentos/{afastamento_id}/entrega` | Registrar entrega | ✅ |
| GET | `/comite-de-conduta/casos/{caso_id}/afastamentos/{afastamento_id}/parecer` | O parecer decifrado, entregue pelo backend. Nada de cache. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/afastamentos/{afastamento_id}/parecer` | O parecer do Jurídico em PDF. Na Rota Especial, com o resultado que ele | ✅ |

## canal-de-conduta (`app/routers/conduta_ata.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/comite-de-conduta/casos/{caso_id}/ata` | GERAR ATA: o agente do Anexo D redige. Roda no executor da IA (issue #773). | ✅ |
| GET | `/comite-de-conduta/casos/{caso_id}/ata/assinada` | A cópia da ata assinada, entregue pelo backend, sem cache. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/ata/assinatura` | A última versão da ata vai à ClickSign para os três votantes. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/ata/reconsulta` | Reconsultar status: pergunta à ClickSign sem depender do webhook. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/reuniao/conclusao` | CONCLUIR REUNIÃO: com os quatro itens, e a transcrição é eliminada. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/reuniao/conferencia` | Marcar item da reuniao | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/reuniao/transcricao` | ANEXAR TRANSCRIÇÃO DA REUNIÃO DO COMITÊ, na etapa Voto do rito Completo. | ✅ |

## canal-de-conduta (`app/routers/conduta_codigo.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/comite-de-conduta/codigo-de-conduta` | Listar versoes | ✅ |
| POST | `/comite-de-conduta/codigo-de-conduta` | Publicar versao | ✅ |
| GET | `/comite-de-conduta/codigo-de-conduta/arquivo` | Baixar versao | ✅ |
| GET | `/comite-de-conduta/codigo-de-conduta/vigente` | A versão que valia na data, ou `null` se nenhuma valia ainda. | ✅ |

## canal-de-conduta (`app/routers/conduta_comite.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/comite-de-conduta/casos` | Listar casos | ✅ |
| GET | `/comite-de-conduta/casos/{caso_id}` | Abrir caso | ✅ |
| GET | `/comite-de-conduta/casos/{caso_id}/anexos/{anexo_id}` | Um anexo do relato (issue #1844), decifrado e entregue pelo backend, | ✅ |
| GET | `/comite-de-conduta/casos/{caso_id}/cadastro` | Para ligar o Citado ao cadastro: só id e nome. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/citados` | Marcar citado | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/conferencia` | Conferir triagem | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/contestacao` | Contestar triagem | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/contestacao/decisao` | Decidir contestacao | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/contestacoes-de-participacao` | Contestar participacao | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/contestacoes-de-participacao/{contestacao_id}/decisao` | Decidir participacao | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/encaminhamento` | Enviar orientacao | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/impedimento` | Declarar impedimento | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/nota-ao-nsp` | Sinalizar ao NSP (issue #1850): um membro escreve a nota ao Núcleo. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/nota-ao-nsp/envio` | A coordenação envia ao Núcleo a nota escrita, e só ela (issue #1850). | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/prorrogacao` | Prorrogar prazo | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/sugestao` | A coordenação confirma ou discorda de um item da sugestão do agente | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/triagem` | Confirmar triagem | ✅ |
| GET | `/comite-de-conduta/configuracoes` | Listar configuracoes | ✅ |
| POST | `/comite-de-conduta/configuracoes/{chave}` | Salvar configuracao | ✅ |
| GET | `/comite-de-conduta/minha-vez` | `termo_pendente`: a pessoa está no Comitê e ainda não assinou o Termo | ✅ |
| GET | `/comite-de-conduta/resumo` | Os quatro números do topo do módulo (issue #2410): só contagens, com o | ✅ |

## canal-de-conduta (`app/routers/conduta_convites.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/comite-de-conduta/casos/{caso_id}/convites` | Quem foi convidado e o termo de cada um, para quem pode convidar. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/convites` | Convidar | ✅ |

## canal-de-conduta (`app/routers/conduta_depoimentos.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/comite-de-conduta/casos/{caso_id}/cronologia` | MONTAR CRONOLOGIA: o agente monta a cronologia dos fatos. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/cronologia/versoes` | Editar cronologia | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/depoimentos` | Adicionar pessoa a ouvir | ✅ |
| GET | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/arquivos/{arquivo_id}` | O arquivo decifrado, entregue pelo backend. Nada de cache no navegador | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/audio` | Anexar audio | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/conclusao` | Concluir depoimento | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/conferencia` | Marcar item da lista | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/recusa` | A pessoa se recusou a assinar: a certidão vai à ClickSign para quem | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/roteiro` | O clique que pede ao agente o roteiro de perguntas. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/sem-gravacao` | Registrar sem gravacao | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/termo` | O clique que pede ao agente o termo de declaração (Anexo C). | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/termo-assinado` | Arquivo ou câmera do celular: uma foto por página, até cinco. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/termo/correcoes` | Cada correção lançada é uma versão nova do termo. | ✅ |
| GET | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/termo/pdf` | IMPRIMIR TERMO: o PDF da última versão, no modelo do Anexo E.1. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/transcricao` | Anexar transcricao | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/envio-para-voto` | ENVIAR PARA VOTO: fecha a Apuração. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/relatorio` | GERAR RELATÓRIO: o agente redige o relatório de uma página. | ✅ |
| GET | `/comite-de-conduta/casos/{caso_id}/relatorio/assinado` | A cópia do relatório assinado, entregue pelo backend. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/relatorio/assinatura` | No rito Completo, a última versão vai à ClickSign para os apuradores. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/relatorio/reconsulta` | Reconsultar status: pergunta à ClickSign sem depender do webhook. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/relatorio/versoes` | Editar relatorio | ✅ |

## canal-de-conduta (`app/routers/conduta_direcao.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/comite-de-conduta/direcao/recomendacoes` | Os casos que o Comitê enviou à Direção, só com os metadados. | ✅ |
| GET | `/comite-de-conduta/direcao/recomendacoes/{caso_id}` | A página de conclusão, com a leitura gravada na trilha. | ✅ |
| GET | `/comite-de-conduta/direcao/recomendacoes/{caso_id}/ata` | A ata assinada, entregue pelo backend, sem cache. | ✅ |
| POST | `/comite-de-conduta/direcao/recomendacoes/{caso_id}/comunicacao` | A cópia da comunicação da medida, anexada à trilha. | ✅ |
| POST | `/comite-de-conduta/direcao/recomendacoes/{caso_id}/decisao` | A diretoria executiva registra a decisão do Presidente. | ✅ |

## canal-de-conduta (`app/routers/conduta_fila_do_comite.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/fila-das-reunioes` | BUSCAR NA FILA: a fila Transcrições sem destino, com data, hora e | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/fila-das-reunioes/{id_recibo}` | Puxar da fila das reunioes para o depoimento | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/depoimentos/{depoimento_id}/fila-do-comite/{item_id}` | Puxar da fila do comite para o depoimento | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/reuniao/fila-do-comite/{item_id}` | Puxar da fila do comite para a reuniao | ✅ |
| GET | `/comite-de-conduta/fila-do-comite` | Data, hora e duração de cada gravação, e para onde a pessoa pode puxar. | ✅ |

## canal-de-conduta (`app/routers/conduta_membros.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/comite-de-conduta/membros` | Listar membros | ✅ |
| POST | `/comite-de-conduta/membros` | Incluir membro | ✅ |
| GET | `/comite-de-conduta/membros/pessoas` | As pessoas ativas do cadastro, só id e nome. | ✅ |
| GET | `/comite-de-conduta/membros/registro` | Quem entrou, saiu, ganhou ou perdeu um perfil do Canal, por quem e quando. | ✅ |
| POST | `/comite-de-conduta/membros/{participacao_id}/encerrar` | Encerra sem apagar: a vigência termina no dia (inclusive) e a linha | ✅ |
| POST | `/comite-de-conduta/membros/{participacao_id}/termo/reconsultar` | Pergunta à ClickSign e aplica o mesmo tratamento do webhook. | ✅ |
| POST | `/comite-de-conduta/membros/{participacao_id}/termo/reenviar` | Cancela o envio aberto e manda outro Termo, com outro identificador. | ✅ |

## canal-de-conduta (`app/routers/conduta_mensagens.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/comite-de-conduta/casos/{caso_id}/arquivamento` | ARQUIVAR POR FALTA DE ELEMENTOS. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/mensagens` | ENVIAR PERGUNTA: aparece para quem relatou na página de acompanhamento. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/reabertura` | REABRIR CASO, com o complemento que chegou depois do arquivamento. | ✅ |

## canal-de-conduta-publico (`app/routers/conduta_publico.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/conduta/abertura` | Se o canal está aberto. Fechado, a rota nem aparece (404). | ❌ |
| GET | `/conduta/codigo-de-conduta` | O PDF do Código de Conduta vigente hoje (issue #1841), num endereço que | ❌ |
| GET | `/conduta/protecao` | A página "Como este canal protege você" (issue #1846), bloco a bloco, | ❌ |
| POST | `/conduta/relatos` | Recebe o relato inteiro, do passo 1 ao 5, e devolve o protocolo e o | ❌ |
| POST | `/conduta/relatos/anexos` | Um anexo do relato: imagem, PDF ou áudio. O backend apaga os dados de | ❌ |
| POST | `/conduta/relatos/aviso` | Se o texto do relato parece de outro destino: `{"aviso": "DP" \| | ❌ |
| POST | `/conduta/relatos/confianca` | A pergunta opcional do P6, de 1 a 5. Vale uma vez por relato. Código | ❌ |
| GET | `/conduta/textos` | Os textos vigentes das telas públicas (issue #1826), cada um com o | ❌ |

## canal-de-conduta (`app/routers/conduta_retaliacao.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/comite-de-conduta/casos/{caso_id}/verificacoes-de-retaliacao` | REGISTRAR VERIFICAÇÃO: um clique, houve ou não houve. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/verificacoes-de-retaliacao/caso-novo` | ABRIR CASO DE RETALIAÇÃO: a verificação em que houve vira caso novo, na | ✅ |

## canal-de-conduta (`app/routers/conduta_retorno.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/comite-de-conduta/casos/{caso_id}/correcoes` | O Comitê escolhe a correção de processo, com responsável e prazo. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/correcoes/sugestao` | SUGERIR CORREÇÕES: o agente sugere de uma a três. Roda no executor da IA. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/direcao` | ENVIAR À DIREÇÃO: libera a Recomendação do Comitê ao Presidente e à | ✅ |
| GET | `/comite-de-conduta/casos/{caso_id}/medida/comunicacao` | A última cópia da comunicação da medida, entregue pelo backend, sem cache. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/retorno` | GERAR RETORNO: o agente redige. Roda no executor da IA (issue #773). | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/retorno/aprovacao` | APROVAR RETORNO: a última versão sai, e o caso é concluído. | ✅ |
| GET | `/comite-de-conduta/casos/{caso_id}/retorno/comunicacao-ao-acusado` | A comunicação ao acusado, só depois da aprovação. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/retorno/versoes` | Editar retorno | ✅ |

## canal-de-conduta (`app/routers/conduta_rota_especial.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/comite-de-conduta/casos/{caso_id}/desvio-especial` | Confirmar desvio | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/entrega-do-parecer` | Registrar entrega | ✅ |
| GET | `/comite-de-conduta/rota-especial/contagem` | Casos da Rota Especial recebidos, concluídos e em aberto. Nada além. | ✅ |

## canal-de-conduta (`app/routers/conduta_trilha.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/comite-de-conduta/casos/{caso_id}/congelamento` | Congelar caso | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/descongelamento` | Descongelar caso | ✅ |
| GET | `/comite-de-conduta/casos/{caso_id}/dossie` | BAIXAR DOSSIÊ: o pacote ZIP do caso, sem cache. 403 a quem não é do | ✅ |
| GET | `/comite-de-conduta/casos/{caso_id}/etiqueta` | IMPRIMIR ETIQUETA: a folha A4 do envelope, sem nome, setor nem assunto. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/lacre` | Registrar lacre | ✅ |

## canal-de-conduta (`app/routers/conduta_voto.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/comite-de-conduta/casos/{caso_id}/conclusao-da-votacao` | CONCLUIR VOTAÇÃO: o resultado da maioria, e o caso vai à Ata. | ✅ |
| GET | `/comite-de-conduta/casos/{caso_id}/trava/ciencia` | A ciência decifrada, entregue pelo backend, sem cache. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/trava/ciencia` | A ciência do Código que o DP registrou fora do aplicativo. | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/trava/confirmacao` | Confirmar item da trava | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/trava/preenchimento` | PREENCHER TRAVA: o agente preenche a lista. Roda no executor da IA | ✅ |
| POST | `/comite-de-conduta/casos/{caso_id}/voto` | VOTAR: o voto do membro, oculto até todos votarem. | ✅ |

## conector-mcp (`app/routers/conector_mcp.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/.well-known/oauth-protected-resource` | O documento de metadados do recurso protegido (RFC 9728). Sem config, é | ❌ |
| POST | `/mcp` | O transporte Streamable HTTP do MCP. Config ausente é 503; token que não | ❌ |

## configuracoes (`app/routers/configuracoes.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/configuracoes` | Get configuracoes | ✅ |
| PATCH | `/configuracoes` | Update configuracoes | ✅ |

## contas-medicas (`app/routers/contas_medicas.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/contas-medicas/me` | O perfil de Contas médicas da pessoa e as permissões ligadas para ela. | ✅ |

## contas-medicas (`app/routers/contas_medicas_contratos.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/contas-medicas/contratos` | Uma linha por operadora, com o contrato, os dias que faltam e a situação. | ✅ |
| POST | `/contas-medicas/contratos/{sigla}` | Os campos confirmados passam a valer, com quem confirmou e quando. | ✅ |
| GET | `/contas-medicas/contratos/{sigla}/arquivo` | O contrato ou o aditivo confirmado da operadora. | ✅ |
| POST | `/contas-medicas/contratos/{sigla}/arquivo` | Guarda o contrato ou o aditivo e devolve os campos que a IA leu, para a | ✅ |

## contas-medicas (`app/routers/contas_medicas_conversa.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/contas-medicas/operadoras/{sigla}/conversa` | As falas da conversa da Operadora e o lote aberto. | ✅ |
| POST | `/contas-medicas/operadoras/{sigla}/conversa` | A mensagem ao Auditor. Devolve a conversa como fica e, no ok, a versão | ✅ |
| POST | `/contas-medicas/operadoras/{sigla}/conversa/contrato` | O contrato ou o aditivo (PDF ou imagem, como na aba Contratos) subido na | ✅ |

## contas-medicas (`app/routers/contas_medicas_coordenacao.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/contas-medicas/coordenacao` | Os três números e os lembretes abertos por conta, o mais antigo | ✅ |
| GET | `/contas-medicas/coordenacao/cenarios` | Todos os cenários, ativos e inativos, e as operadoras, para quem cadastra. | ✅ |
| POST | `/contas-medicas/coordenacao/cenarios` | Grava o cenário com o próximo código CEN-NNN, o autor e a data. | ✅ |
| POST | `/contas-medicas/coordenacao/cenarios/proposta` | Os campos que a IA lê do texto da pessoa, com os códigos conferidos | ✅ |
| PUT | `/contas-medicas/coordenacao/cenarios/{cenario_id}` | Edita, ativa ou desativa o cenário, com o antes e o depois no registro. | ✅ |
| POST | `/contas-medicas/coordenacao/lembretes/{lembrete_id}/marcacao` | Incluído ou Não se aplica, um clique, com a observação opcional. | ✅ |

## contas-medicas (`app/routers/contas_medicas_envio.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/contas-medicas/arquivadas` | A etapa Arquivadas (issue #1958, ADR 0105): só quando a etapa é aberta, | ✅ |
| GET | `/contas-medicas/busca` | A busca da tela de contas (issue #1956, ADR 0105, decisão 4): parte do | ✅ |
| POST | `/contas-medicas/competencias/{mes}/arquivar` | "Arquivar o mês": as Concluídas da pessoa naquela Competência, ou todas | ✅ |
| POST | `/contas-medicas/contas/{conta_id}/analisar-assim-mesmo` | A conta parada por folha digitalizada que não deu para ler | ✅ |
| POST | `/contas-medicas/contas/{conta_id}/analisar-de-novo` | A conta em Erro da IA, da configuração ou do app volta para a fila com | ✅ |
| POST | `/contas-medicas/contas/{conta_id}/arquivar` | A conta concluída sai da Esteira com o carimbo de quando e quem | ✅ |
| POST | `/contas-medicas/contas/{conta_id}/desarquivar` | A conta arquivada volta para as Concluídas, com a mesma regra de quem pode. | ✅ |
| POST | `/contas-medicas/contas/{conta_id}/descartar` | A conta em Erro ou Aguardando arquivo sai do banco, e os PDFs dela, do | ✅ |
| GET | `/contas-medicas/contas/{conta_id}/processamento` | O painel lateral do cartão do envio (issue #1418): as cinco etapas com o | ✅ |
| POST | `/contas-medicas/envios` | Um lote de PDFs de um envio. Sem `envio_id`, abre um envio novo; com | ✅ |
| GET | `/contas-medicas/fila` | A Fila, as Em análise e as Concluídas de todas, com quem está com cada | ✅ |
| GET | `/contas-medicas/meus-envios` | As contas que a pessoa enviou e ainda não ficaram prontas. Quem tem | ✅ |

## contas-medicas (`app/routers/contas_medicas_guia.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/contas-medicas/contas/{conta_id}/devolver` | Devolver à fila (issue #1309, ADR 0073 decisão 5): a conta Em correção | ✅ |
| GET | `/contas-medicas/contas/{conta_id}/guia` | O Guia da Conta: cabeçalho, os três números e as linhas por dia e setor. | ✅ |
| POST | `/contas-medicas/contas/{conta_id}/guia/concluir` | Concluir é sempre possível. Sem pendência, a Conta fica Concluída; com | ✅ |
| POST | `/contas-medicas/contas/{conta_id}/guia/dia/feito` | Feito em todas as linhas abertas do grupo (dia e setor). As já marcadas | ✅ |
| POST | `/contas-medicas/contas/{conta_id}/guia/faltou-isto` | Faltou isto: quem vê o Guia aponta o item e a página que o módulo não | ✅ |
| POST | `/contas-medicas/contas/{conta_id}/guia/faltou-isto/{faltou_id}/pedido` | O ok de quem apontou: a página não lida ou o defeito vira issue | ✅ |
| DELETE | `/contas-medicas/contas/{conta_id}/guia/linhas/{linha_id}/marcacao` | Desfazer: a linha volta a aberta, enquanto a Conta não foi concluída. | ✅ |
| POST | `/contas-medicas/contas/{conta_id}/guia/linhas/{linha_id}/marcacao` | Feito, Não procede (com motivo) ou Bloqueado numa linha do Guia. O | ✅ |
| POST | `/contas-medicas/contas/{conta_id}/reanalisar` | Reanalisar (issue #1130): a conta A fazer ou Em correção volta para a | ✅ |
| POST | `/contas-medicas/contas/{conta_id}/reenvio` | Reenviar conta corrigida (issue #1136): só o PDF da conta, de uma conta | ✅ |

## contas-medicas (`app/routers/contas_medicas_habilitacao.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/contas-medicas/habilitacao` | A matriz perfil x permissão como o guard a lê agora. | ✅ |
| PUT | `/contas-medicas/habilitacao/matriz` | Liga ou desliga uma permissão de um perfil; vale na próxima requisição. | ✅ |
| GET | `/contas-medicas/habilitacao/pessoas` | Sem busca, quem tem perfil no módulo; com busca, as pessoas pelo nome. | ✅ |
| PUT | `/contas-medicas/habilitacao/pessoas/{participante_id}` | Dá, troca ou tira o perfil de Contas médicas de uma pessoa. | ✅ |

## contas-medicas (`app/routers/contas_medicas_memoria.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/contas-medicas/operadoras/{sigla}` | A memória da operadora para a tela: cabeçalho, regras, tabelas, histórico | ✅ |
| POST | `/contas-medicas/operadoras/{sigla}/regras` | Validar regra: a regra ensinada entra vigente numa versão nova da memória. | ✅ |
| POST | `/contas-medicas/operadoras/{sigla}/regras/proposta` | A IA propõe a regra no formato da memória: a regra, o parâmetro que | ✅ |
| PUT | `/contas-medicas/operadoras/{sigla}/regras/{codigo}` | Edita a regra vigente: versão nova da memória, com o texto anterior guardado. | ✅ |
| POST | `/contas-medicas/operadoras/{sigla}/regras/{codigo}/decisao` | Decide a regra pendente: vira vigente, com quem validou e a data, numa versão nova. | ✅ |

## contas-medicas (`app/routers/contas_medicas_operadoras.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/contas-medicas/dicionario` | Carrega o dicionário de itens do hospital: termo atualizado ou novo, um por sinônimo. | ✅ |
| GET | `/contas-medicas/dicionario/propostas` | Os termos que a IA ligou a um código da conta, à espera da gestão. | ✅ |
| POST | `/contas-medicas/dicionario/propostas/{proposta_id}/confirmar` | A proposta vira termo confirmado do dicionário, com o código que a IA deu. | ✅ |
| POST | `/contas-medicas/dicionario/propostas/{proposta_id}/rejeitar` | O código proposto sai; o termo fica decidido, sem par, e a IA não é perguntada de novo. | ✅ |
| GET | `/contas-medicas/operadoras` | As operadoras com a situação, a versão da memória, as regras e as tabelas carregadas. | ✅ |
| POST | `/contas-medicas/operadoras/memoria` | Importa o arquivo de memória: versão nova, vigente, com as regras dela. | ✅ |
| POST | `/contas-medicas/operadoras/memoria/previa` | O que o arquivo de memória mudaria na versão vigente, Regra a Regra, sem gravar nada. | ✅ |
| GET | `/contas-medicas/operadoras/{sigla}/memoria` | A memória vigente no formato do arquivo, gerada do banco com o cabeçalho inteiro, para baixar. | ✅ |
| POST | `/contas-medicas/operadoras/{sigla}/tabelas` | Carrega o CSV como uma versão nova da tabela da categoria, ao lado das anteriores. | ✅ |
| POST | `/contas-medicas/operadoras/{sigla}/tabelas/mapeada` | Grava a tabela lida pelo mapeamento confirmado como uma versão nova da categoria. | ✅ |
| POST | `/contas-medicas/operadoras/{sigla}/tabelas/proposta` | O mapeamento das colunas (da IA, de um arquivo já confirmado ou o ajuste | ✅ |
| GET | `/contas-medicas/planos` | Os nomes de plano que o MV imprime, cada um com a operadora e a coluna de preço. | ✅ |
| POST | `/contas-medicas/planos` | Cadastra um nome de plano do MV. Sem cadastro, a conta desse plano é recusada no envio. | ✅ |
| GET | `/contas-medicas/setores` | Os setores como o MV imprime, cada um com a acomodação. | ✅ |
| POST | `/contas-medicas/setores` | Cadastra um setor do MV com a acomodação, que decide a diária e o teto por dia. | ✅ |

## contas-medicas (`app/routers/contas_medicas_painel.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/contas-medicas/painel` | Os agregados da semana escolhida (qualquer dia dela), da operadora e do | ✅ |
| GET | `/contas-medicas/painel/segundo-agente` | O que o botão "Reler contas concluídas" mostra antes do clique (ADR | ✅ |
| POST | `/contas-medicas/painel/segundo-agente` | O clique no botão (ADR 0082, issue #1523): o segundo agente relê, em | ✅ |

## contas-medicas (`app/routers/contas_medicas_validacao.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/contas-medicas/validacao` | Os temas abertos, do maior R$ em jogo para o menor, e os três números do topo. | ✅ |
| POST | `/contas-medicas/validacao/lote` | "Aprovar o lote" (#1491): cada tema aberto com recomendação recebe a | ✅ |
| GET | `/contas-medicas/validacao/recomendacao` | O que o botão "Pedir recomendação ao Auditor" mostra antes do clique | ✅ |
| POST | `/contas-medicas/validacao/recomendacao` | O clique no botão (ADR 0082, issue #1523): o Auditor recomenda, em | ✅ |
| GET | `/contas-medicas/validacao/temas/{tema_id}/cadastro` | A lista do tema já enviado ao cadastro, de novo: o aprovado no lote. | ✅ |
| POST | `/contas-medicas/validacao/temas/{tema_id}/cadastro` | "Enviar ao cadastro": fecha o tema do código bloqueado e devolve a lista | ✅ |
| POST | `/contas-medicas/validacao/temas/{tema_id}/decisao` | Decide o tema: grava quem decidiu e quando, e o tema sai da fila. | ✅ |
| POST | `/contas-medicas/validacao/temas/{tema_id}/leitura` | A leitura da IA sobre as observações do tema: a guardada ou, na falta, | ✅ |

## admin (`app/routers/admin/dados_atendimento.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/admin/dados-atendimento/cirurgias-estimativas` | Lista todas as linhas (ativas e desativadas) e a data da última | ✅ |
| POST | `/admin/dados-atendimento/cirurgias-estimativas` | Create cirurgias estimativas | ✅ |
| PATCH | `/admin/dados-atendimento/cirurgias-estimativas/{item_id}` | Update cirurgias estimativas | ✅ |
| GET | `/admin/dados-atendimento/consultas-particulares` | Lista todas as linhas (ativas e desativadas) e a data da última | ✅ |
| POST | `/admin/dados-atendimento/consultas-particulares` | Create consultas particulares | ✅ |
| PATCH | `/admin/dados-atendimento/consultas-particulares/{item_id}` | Update consultas particulares | ✅ |
| GET | `/admin/dados-atendimento/exames` | Lista todas as linhas (ativas e desativadas) e a data da última | ✅ |
| POST | `/admin/dados-atendimento/exames` | Create exames | ✅ |
| PATCH | `/admin/dados-atendimento/exames/{item_id}` | Update exames | ✅ |

## definicoes-processo (`app/routers/definicoes_processo.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/definicoes-processo` | A lista de definições de processo dos setores de quem pede. | ✅ |
| POST | `/definicoes-processo/{id_definicao}/retirar` | Tira o item da lista (repetido ou que deixou de valer), com anotação. | ✅ |

## pops (`app/routers/pops/documento.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/pops/{pop_id}/documento` | PDF institucional das seções dinâmicas, com o nome travado do DRF §3.3. | ✅ |

## pops (`app/routers/pops/elaboracao.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/pops/{pop_id}/elaboracao` | Estado completo da tela de elaboração — reabrir recupera o rascunho | ✅ |
| POST | `/pops/{pop_id}/elaboracao/aprovar` | "Aprovar versão final": EM_ELABORACAO → EM_REVISAO (auditado) + email | ✅ |
| POST | `/pops/{pop_id}/elaboracao/chat` | Chat do agente de elaboração — stateless, síncrono, sem pipeline. | ✅ |
| POST | `/pops/{pop_id}/elaboracao/fluxograma-svg` | Persiste na Versão o SVG do fluxograma renderizado no cliente (ADR 0017). | ✅ |
| POST | `/pops/{pop_id}/elaboracao/materiais` | Upload múltiplo de Materiais de referência (.pdf/.docx/.txt/.md) — o | ✅ |
| DELETE | `/pops/{pop_id}/elaboracao/materiais/{material_id}` | Remove um Material de referência — sai do contexto das interações | ✅ |
| PATCH | `/pops/{pop_id}/elaboracao/periodicidade` | Escolha final do Elaborador para a Periodicidade de revisão — o agente | ✅ |

## admin (`app/routers/admin/espelho_global_health.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/admin/espelho-global-health/especialidades` | Elo 1: especialidades publicadas na agenda, ao vivo. | ✅ |
| GET | `/admin/espelho-global-health/especialidades/{especialidade_id}/convenios` | Elo 2a: convênios aceitos na especialidade escolhida. | ✅ |
| GET | `/admin/espelho-global-health/especialidades/{especialidade_id}/convenios/{convenio_id}/planos` | Elo 3: planos do convênio, dentro da especialidade escolhida. | ✅ |
| GET | `/admin/espelho-global-health/especialidades/{especialidade_id}/convenios/{convenio_id}/planos/{plano_id}/horarios` | Elo 4: os horários livres da combinação escolhida na tela. | ✅ |
| GET | `/admin/espelho-global-health/especialidades/{especialidade_id}/profissionais` | Elo 2b: profissionais disponíveis na especialidade escolhida. | ✅ |

## health (`app/routers/health.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/health` | Health check | ❌ |

## inicio (`app/routers/inicio.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/inicio` | Get inicio | ✅ |
| GET | `/inicio/contadores-do-menu` | Os contadores do menu (issue #2462): o que espera a pessoa em Pendências, | ✅ |
| GET | `/inicio/meus-numeros` | Os próprios números de 90 dias e o que foi entregue nos últimos 7 dias | ✅ |
| GET | `/inicio/quem-responde` | O bloco Quem responde a você (issue #1943), em pedido separado do resto | ✅ |

## admin (`app/routers/admin/legacy.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/admin/email/status` | Get email status | ✅ |
| POST | `/admin/email/test` | Send test email | ✅ |
| GET | `/admin/integracoes` | Get integracoes | ✅ |
| POST | `/admin/integracoes/{nome}/test` | Test integracao | ✅ |

## admin (`app/routers/admin/manual.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/admin/manual/ana/retrato/{caminho}` | Arquivo do retrato | ✅ |

## organograma (`app/routers/minha_equipe.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/minha-equipe` | Minha equipe | ✅ |

## notificacoes (`app/routers/notificacoes.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/notificacoes` | Lista notificações do usuário autenticado. | ✅ |
| GET | `/notificacoes/count` | Retorna a contagem de notificações não lidas. | ✅ |
| PATCH | `/notificacoes/ler-todas` | Marca todas as notificações do usuário como lidas. | ✅ |
| PATCH | `/notificacoes/{notificacao_id}/lida` | Marca uma notificação como lida. | ✅ |

## admin (`app/routers/admin/organograma.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/admin/organograma` | Os Setores com os Líderes, quantas pessoas cada um tem e se está na | ✅ |
| GET | `/admin/organograma/exportar` | A árvore atual no formato da planilha de importação. | ✅ |
| POST | `/admin/organograma/importacao/gravar` | Grava a planilha com as escolhas da prévia (casar ou criar cada unidade | ✅ |
| POST | `/admin/organograma/importacao/previa` | O que a planilha mudaria, sem gravar nada. | ✅ |
| GET | `/admin/organograma/pessoas` | Os participantes internos ativos, para escolher Líder e marcar. | ✅ |
| PUT | `/admin/organograma/pessoas/{participante_id}/marca` | Marcar hospital inteiro | ✅ |
| GET | `/admin/organograma/pessoas/{participante_id}/ver-como` | Um resumo do que a pessoa enxerga pela hierarquia (issue #2609, ADR | ✅ |
| GET | `/admin/organograma/registro` | O registro de mudanças, do mais novo para o mais antigo, com o nome de | ✅ |
| POST | `/admin/organograma/setores` | Criar setor | ✅ |
| PATCH | `/admin/organograma/setores/{setor_id}` | Renomear setor | ✅ |
| POST | `/admin/organograma/setores/{setor_id}/desativar` | Desativar setor | ✅ |
| POST | `/admin/organograma/setores/{setor_id}/lideres` | Incluir lider | ✅ |
| DELETE | `/admin/organograma/setores/{setor_id}/lideres/{participante_id}` | Tirar lider | ✅ |
| PUT | `/admin/organograma/setores/{setor_id}/responde-a` | Mover setor | ✅ |
| PUT | `/admin/organograma/setores/{setor_id}/visao` | Liga ou desliga a visão liberada do Setor; com `com_os_de_baixo`, de | ✅ |

## ouvidoria (`app/routers/ouvidoria.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/ouvidoria/avaliacoes` | A lista da aba, a mais nova primeiro, com os filtros de ponto, nota, | ✅ |
| GET | `/ouvidoria/avaliacoes/numeros` | Os indicadores e os gráficos da aba sobre o período (padrão: últimos 30 | ✅ |
| GET | `/ouvidoria/avaliacoes/para-revisar` | O contador Para revisar do Painel (issue #1628, seção 4.6 do anexo): | ✅ |
| POST | `/ouvidoria/avaliacoes/{avaliacao_id}/arquivamento` | Arquiva a revisão: tira a marca Para revisar com o motivo, sem abrir | ✅ |
| POST | `/ouvidoria/avaliacoes/{avaliacao_id}/conversao` | Converte a avaliação em caso (ADR 0086, decisão 4): canal `qr`, o | ✅ |
| PUT | `/ouvidoria/convite-google` | A chave geral do teste do convite ao Google (issue #1625, ADR 0089 | ✅ |
| GET | `/ouvidoria/feriados` | Os dias que saem do calendário útil (RN-22). | ✅ |
| POST | `/ouvidoria/feriados` | Cadastra um feriado. A partir daqui o motor deixa de contar esse dia. | ✅ |
| DELETE | `/ouvidoria/feriados/{data}` | Remove um feriado: o dia volta a contar no calendário útil. | ✅ |
| POST | `/ouvidoria/manifestacoes` | Registra a manifestação que chegou por telefone, balcão ou email. | ✅ |
| POST | `/ouvidoria/manifestacoes/arquivo-dos-encerrados` | Guarda de uma vez todo caso encerrado que ainda não está no arquivo | ✅ |
| GET | `/ouvidoria/manifestacoes/por-protocolo/{protocolo}` | Abre o Dossiê pelo protocolo, que é o endereço público do caso (RN-53). | ✅ |
| GET | `/ouvidoria/manifestacoes/{manifestacao_id}` | Abre o Dossiê completo de uma manifestação. | ✅ |
| GET | `/ouvidoria/manifestacoes/{manifestacao_id}/anexos` | Anexos do caso, sem o caminho no storage: o acesso ao binário é sempre | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/anexos` | Guarda a evidência junto do caso: foto, PDF, áudio ou documento. | ✅ |
| GET | `/ouvidoria/manifestacoes/{manifestacao_id}/anexos/{anexo_id}/url` | URL assinada, com expiração, para abrir o anexo. | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/apagamento` | Apaga hoje o Dossiê de um caso encerrado, por ato da Diretoria. | ✅ |
| DELETE | `/ouvidoria/manifestacoes/{manifestacao_id}/arquivo` | Devolve o caso à lista, limpando os dois carimbos. | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/arquivo` | Tira da vista da lista um caso que já acabou (ADR 0047, decisão 3). | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/canal-de-conduta` | O botão Encaminhar ao Canal de Conduta do Dossiê (issue #1849, ADR 0097 | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/classificacao` | Classifica a manifestação e, no mesmo ato, resolve o sigilo dela. | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/cobrar-setor` | Acorda de novo a área que está devendo resposta, pelo botão da fila. | ✅ |
| GET | `/ouvidoria/manifestacoes/{manifestacao_id}/dados-minimos` | Os Dados mínimos que faltam para encaminhar (issue #2369, ADR 0125). | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/devolucoes` | Devolve ao setor a resposta que não resolve, com meio prazo novo. | ✅ |
| GET | `/ouvidoria/manifestacoes/{manifestacao_id}/movimentos` | A linha do tempo do caso: a trilha imutável lida, enfim (issue #485). | ✅ |
| GET | `/ouvidoria/manifestacoes/{manifestacao_id}/notificacoes` | Toda notificação que o caso já gerou, da mais recente para a mais antiga. | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/notificacoes/{notificacao_id}/reenviar` | Manda a mesma notificação de novo, quando o setor diz que não recebeu. | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/nsp` | O botão Enviar ao NSP do Dossiê, sempre disponível (ADR 0088, decisão 4). | ✅ |
| GET | `/ouvidoria/manifestacoes/{manifestacao_id}/prorrogacoes` | O pedido de prorrogação do caso, quando existe. É uma lista de zero ou | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/prorrogacoes/{prorrogacao_id}/decidir` | O ouvidor aprova ou nega o pedido da área (PRD #318, história 3). | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/reaberturas` | Devolve à área um caso encerrado que o manifestante voltou a cobrar. | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/redirecionamentos` | O Redirecionamento: o caso sai da área antiga e entra na nova, numa | ✅ |
| GET | `/ouvidoria/manifestacoes/{manifestacao_id}/respostas` | O histórico de respostas do caso, um ciclo por resposta da área. | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/salvaguarda-da-resposta` | A salvaguarda da resposta no caso com o selo do Núcleo (issue #1627, | ✅ |
| GET | `/ouvidoria/manifestacoes/{manifestacao_id}/tentativas-contato` | O que já se tentou NESTE ciclo do caso, em ordem cronológica. | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/tentativas-contato` | Grava que a Ouvidoria tentou falar com o manifestante. | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/transicoes` | Porta de entrada única da máquina de estados: pausar, retomar e | ✅ |
| POST | `/ouvidoria/manifestacoes/{manifestacao_id}/validar` | Valida a manifestação e aciona a área na mesma ação. | ✅ |
| GET | `/ouvidoria/metricas` | Os números da Ouvidoria no período (PRD #319, fatia I1). | ✅ |
| GET | `/ouvidoria/nota-externa` | A última nota de cada fonte, com a escala junto do número. | ✅ |
| POST | `/ouvidoria/nota-externa` | Registra a nota atual do Reclame Aqui (PRD #319, história 10). O Google é 422 (issue #1619). | ✅ |
| GET | `/ouvidoria/novidades` | O total de casos com novidade, para o distintivo do menu (issue #487, | ✅ |
| GET | `/ouvidoria/nucleo` | O setor do Núcleo na configuração da Ouvidoria, "" quando ninguém o | ✅ |
| PUT | `/ouvidoria/nucleo` | O ouvidor escolhe qual setor é o Núcleo (ADR 0088, decisão 3). O setor | ✅ |
| GET | `/ouvidoria/pontos` | Os cartazes, com o QR já embutido. | ✅ |
| POST | `/ouvidoria/pontos` | Cria o cartaz e devolve o código sorteado. | ✅ |
| PATCH | `/ouvidoria/pontos/{ponto_id}` | Renomeia o cartaz, aposenta ou traz de volta. | ✅ |
| GET | `/ouvidoria/pontos/{ponto_id}/cartaz.pdf` | O cartaz pronto para a gráfica: A4 por padrão, no modelo aprovado pela | ✅ |
| PUT | `/ouvidoria/pontos/{ponto_id}/convite-google` | A chave de um cartaz no teste do convite ao Google (issue #1625). Mesmo | ✅ |
| GET | `/ouvidoria/pontos/{ponto_id}/qr.png` | O PNG do QR, para quem quer montar o próprio material. | ✅ |
| GET | `/ouvidoria/prazos` | A tabela de prazos por gravidade que alimenta o motor. Leitura para | ✅ |
| GET | `/ouvidoria/prazos/historico` | Quem mudou qual prazo, quando, de quanto para quanto. | ✅ |
| PUT | `/ouvidoria/prazos/{gravidade}/{marco}` | Edita um prazo (RN-21). A mudança vale para validação nova: nenhum caso | ✅ |
| GET | `/ouvidoria/protocolos` | Todos os protocolos, mais recentes primeiro, com prazo e status. | ✅ |
| GET | `/ouvidoria/relatorios` | Os relatórios já gerados (PRD #319, fatia I3). | ✅ |
| POST | `/ouvidoria/relatorios/{relatorio_id}/reenvio` | Manda de novo um relatório já gerado, para recuperar email perdido. | ✅ |
| GET | `/ouvidoria/responsaveis` | Quem responde por cada setor. O ouvidor precisa enxergar o cadastro para | ✅ |
| POST | `/ouvidoria/responsaveis` | Cadastra titular, substituto ou gestor de um setor. | ✅ |
| GET | `/ouvidoria/responsaveis/pessoas` | Os usuários ativos que o cadastro de responsáveis pode escolher (issue | ✅ |
| DELETE | `/ouvidoria/responsaveis/{responsavel_id}` | Tira a pessoa do cadastro. Para guardar a história de quem respondeu | ✅ |
| PUT | `/ouvidoria/responsaveis/{responsavel_id}` | Edita o cadastro. Encerrar a vigência aqui é o que faz a próxima demanda | ✅ |

## ouvidoria-publica (`app/routers/ouvidoria_publica.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/ouvidoria/publico/acompanhamento` | Página pública de acompanhamento (issue #1623, seção 4.3 do anexo). | ❌ |
| GET | `/ouvidoria/publico/avaliacoes/{avaliacao_id}/convite-google` | O botão "Avaliar no Google" da tela N3 (issue #1625, ADR 0089 decisão | ❌ |
| GET | `/ouvidoria/publico/locais` | A lista de "Onde" da Manifestação guiada (issue #1620): o nome público | ❌ |
| POST | `/ouvidoria/publico/manifestacoes` | Registra a manifestação do canal aberto e devolve o protocolo ANO-NNNN. | ❌ |
| GET | `/ouvidoria/publico/pontos/{codigo}` | De qual cartaz veio quem está com o formulário aberto. | ❌ |
| POST | `/ouvidoria/publico/pontos/{codigo}/avaliacoes` | Grava a nota de um cartaz (issue #1622). Não abre caso nem protocolo: a | ❌ |
| GET | `/ouvidoria/qr` | O QR dos cartazes de antes da ADR 0086: redireciona ao endereço curto | ❌ |

## ouvidoria-responder (`app/routers/ouvidoria_responder.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/ouvidoria/responder/{manifestacao_id}` | A Tela do responsável aberta pelo app, com o mesmo conteúdo do link. | ✅ |
| POST | `/ouvidoria/responder/{manifestacao_id}/devolver` | A Devolução à Ouvidoria pelo app. Consome os links vivos do caso. | ✅ |
| POST | `/ouvidoria/responder/{manifestacao_id}/prorrogacao` | O pedido de mais prazo pelo app. Como no link, não gasta o uso único: | ✅ |
| POST | `/ouvidoria/responder/{manifestacao_id}/responder` | A resposta da área pelo app. Consome os links vivos do caso. | ✅ |

## ouvidoria-setor (`app/routers/ouvidoria_setor.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/ouvidoria-setor/elogio/{token}/recebido` | O responsável do setor confirma que o elogio chegou à equipe, sem senha. | ❌ |
| GET | `/ouvidoria-setor/nsp/{token}` | A tela que o link do email do Núcleo abre, sem senha (ADR 0088, | ❌ |
| POST | `/ouvidoria-setor/nsp/{token}/recebido` | O botão Recebido pelo NSP, sem senha e uma vez só (ADR 0088, decisão 4). | ❌ |
| GET | `/ouvidoria-setor/{token}` | O que o titular vê ao abrir o link do email: extrato, prazo e se o caso | ❌ |
| POST | `/ouvidoria-setor/{token}/devolver` | A Devolução à Ouvidoria pelo link do email (issue #600): este caso não é | ❌ |
| POST | `/ouvidoria-setor/{token}/prorrogacao` | O pedido de mais prazo, feito pelo próprio link do email (issue #333). | ❌ |
| POST | `/ouvidoria-setor/{token}/responder` | A resposta da área pelo link do email. O token é de uso único, com | ❌ |

## ouvidoria-triagem-email (`app/routers/ouvidoria_triagem_email.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/ouvidoria/triagem-email` | Os e-mails recebidos, pendentes primeiro, na ordem de chegada. Só o | ✅ |
| GET | `/ouvidoria/triagem-email/{email_id}` | O item aberto: cabeçalho, corpo em texto e anexos. O HTML do e-mail fica | ✅ |
| GET | `/ouvidoria/triagem-email/{email_id}/anexos/{anexo_id}/url` | URL assinada, com expiração, para abrir o anexo do e-mail. O bucket é o | ✅ |
| GET | `/ouvidoria/triagem-email/{email_id}/caso-para-juntar` | O caso a que o e-mail pode ser juntado, em resumo (protocolo, estado e | ✅ |
| POST | `/ouvidoria/triagem-email/{email_id}/descarte` | Descarta o item: fica só o cabeçalho e quem descartou (issue #649, ADR | ✅ |
| POST | `/ouvidoria/triagem-email/{email_id}/juntada` | Junta o e-mail a um caso que já existe (issue #651, ADR 0051 decisão 4): | ✅ |
| GET | `/ouvidoria/triagem-email/{email_id}/pre-carga` | Os valores com que o modal "Nova manifestação" abre quando o e-mail vira | ✅ |

## participantes (`app/routers/participantes.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/participantes` | List participantes | ✅ |
| POST | `/participantes` | Cadastra a pessoa e provisiona a conta de login dela. | ✅ |
| GET | `/participantes/cargos` | Retorna a lista canônica de cargos do organograma hospitalar. | ✅ |
| GET | `/participantes/facilitadores` | Lista participantes que já foram facilitadores de alguma reunião viva. | ✅ |
| GET | `/participantes/me` | Retorna o participante do usuario autenticado. | ✅ |
| GET | `/participantes/setores` | Retorna a lista canonica de setores ativos. | ✅ |
| DELETE | `/participantes/{participante_id}` | Desliga a pessoa do hospital: soft delete na tabela e conta de login | ✅ |
| GET | `/participantes/{participante_id}` | Cadastro de um participante. Gate de contexto Reuniões (issue #440): | ✅ |
| PATCH | `/participantes/{participante_id}` | Edita o cadastro. Só o dono da linha ou o Super Admin chegam aqui | ✅ |

## pendencias (`app/routers/pendencias.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/pendencias` | Lista as pendências do recorte de quem pede (issue #1863): as dele, as das | ✅ |
| GET | `/pendencias/minhas` | Lista apenas as pendências atreladas diretamente ao usuário autenticado. | ✅ |
| GET | `/pendencias/painel` | O painel de Reuniões (issue #1868): os cards, as situações e as Atas dos | ✅ |
| GET | `/pendencias/stats` | Retorna contadores de pendências agrupados por status para o dashboard. | ✅ |
| GET | `/pendencias/{id_acao}` | Retorna uma pendência específica. | ✅ |
| POST | `/pendencias/{id_acao}/acoes` | Iniciar, anotar, concluir, repactuar, cancelar, reabrir, contestar, | ✅ |
| GET | `/pendencias/{id_acao}/anexos/{anexo_id}/link` | Link assinado de poucos minutos, só para o responsável, o Facilitador da | ✅ |
| POST | `/pendencias/{id_acao}/conclusao` | Concluir com anotação e, se quiser, uma foto ou um PDF. | ✅ |
| GET | `/pendencias/{id_acao}/historico` | O histórico em ordem e as ações que quem olha pode fazer agora. | ✅ |

## minhas-pendencias (`app/routers/pendencias_link_pessoal.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/minhas-pendencias/{token}` | As Pendências abertas da pessoa dona do link. | ❌ |
| POST | `/minhas-pendencias/{token}/pendencias/{id_acao}/acoes` | Iniciar, anotar, concluir ou repactuar, sempre com anotação. Devolve a | ❌ |

## perfil (`app/routers/perfil.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/perfil/stats` | Get stats | ✅ |

## pops (`app/routers/pops/pops.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/pops` | Lista os POPs do escopo do perfil, com a versão corrente de cada um. | ✅ |
| POST | `/pops` | Cria um POP no Setor informado: gera o Código travado e a Versão 1.0. | ✅ |
| GET | `/pops/designaveis` | Usuários elegíveis a Elaborador/Revisor/Validador no formulário de criação. | ✅ |
| DELETE | `/pops/{pop_id}` | Exclui um POP que ainda não chegou à assinatura (issue #185): limpeza | ✅ |
| PATCH | `/pops/{pop_id}` | Edita os papéis do fluxo (Elaborador, Revisor, Validador) de um POP, | ✅ |

## reunioes (`app/routers/reunioes.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/reunioes` | List reunioes | ✅ |
| POST | `/reunioes/agendar` | Cria uma reunião programada no calendário (sem transcrição). | ✅ |
| GET | `/reunioes/calendario` | Lista reuniões para exibição no calendário, com participantes vinculados. | ✅ |
| DELETE | `/reunioes/grupo/{id_grupo_recorrencia}` | Deleta permanentemente todas as reuniões PROGRAMADAS ou em ERRO de um mesmo grupo de recorrência. | ✅ |
| POST | `/reunioes/upload-transcricao` | Cria a reunião a partir de uma transcrição anexada e dispara o pipeline. | ✅ |
| DELETE | `/reunioes/{id_reuniao}` | Deleta permanentemente uma reunião PROGRAMADA ou em ERRO. | ✅ |
| GET | `/reunioes/{id_reuniao}` | Get reuniao | ✅ |
| PATCH | `/reunioes/{id_reuniao}` | Edita campos de uma reunião PROGRAMADA. | ✅ |
| POST | `/reunioes/{id_reuniao}/anexar-transcricao` | Anexa uma transcrição a uma reunião PROGRAMADA existente e dispara o pipeline de IA. | ✅ |
| POST | `/reunioes/{id_reuniao}/aprovar` | Aprovar reuniao | ✅ |
| POST | `/reunioes/{id_reuniao}/aprovar-sem-assinatura` | Finaliza a Ata sem assinatura digital: cria as Pendências na hora e leva a | ✅ |
| POST | `/reunioes/{id_reuniao}/ata-guiada/chat` | Chat da Ata Guiada — stateless, síncrono, sem pipeline. Recebe o rascunho | ✅ |
| POST | `/reunioes/{id_reuniao}/ata-guiada/concluir` | Persiste a Ata Guiada: grava o `json_ata` enxuto (resumo + quadro), marca | ✅ |
| POST | `/reunioes/{id_reuniao}/ata-guiada/extrair-documento` | Extrai o texto de um Documento de apoio (ADR 0006) para a Ata Guiada, | ✅ |
| POST | `/reunioes/{id_reuniao}/ata-participantes` | Adiciona um participante do cadastro à lista da Ata na validação (ADR 0023). | ✅ |
| POST | `/reunioes/{id_reuniao}/ata-participantes/excluir` | Exclui um participante da lista da Ata na validação (ADR 0023). | ✅ |
| POST | `/reunioes/{id_reuniao}/chat-correcao` | Chat conversacional para correção de ATA. Leve, síncrono, sem pipeline. | ✅ |
| POST | `/reunioes/{id_reuniao}/corrigir` | Corrigir reuniao | ✅ |
| PATCH | `/reunioes/{id_reuniao}/force` | Super admin only: edita qualquer campo de uma reuniao em qualquer status. | ✅ |
| PATCH | `/reunioes/{id_reuniao}/force-status` | Super admin only: forca qualquer transicao de status (mesmo invalidas). Motivo obrigatorio. | ✅ |
| POST | `/reunioes/{id_reuniao}/participantes` | Adiciona participantes a uma reunião PROGRAMADA. | ✅ |
| DELETE | `/reunioes/{id_reuniao}/participantes/{participante_id}` | Remove um participante de uma reunião PROGRAMADA. | ✅ |
| POST | `/reunioes/{id_reuniao}/pular-resolucao` | Ignora participantes não reconhecidos e retoma o pipeline sem cadastrá-los. | ✅ |
| PATCH | `/reunioes/{id_reuniao}/quadro-atribuicoes/{index}` | Edita um item do `json_ata.quadro_atribuicoes` antes da liberação de pendências. | ✅ |
| POST | `/reunioes/{id_reuniao}/reprocessar` | Reprocessar reuniao | ✅ |
| POST | `/reunioes/{id_reuniao}/resolver-participantes` | Resolve participantes não reconhecidos pela IA e retoma o pipeline. | ✅ |
| POST | `/reunioes/{id_reuniao}/signatarios/cobrar` | O Cobrar da lista de Atas que aguardam assinatura, no painel (issue | ✅ |
| POST | `/reunioes/{id_reuniao}/signatarios/sincronizar` | Botão "Sincronizar" do card de Signatários (issue #279, ADR 0030). | ✅ |
| GET | `/reunioes/{id_reuniao}/signatarios/status` | Retorna lista live de signatarios do ClickSign pra essa reuniao. | ✅ |
| POST | `/reunioes/{id_reuniao}/signatarios/{participante_id}/aceite-manual` | Botão "Registrar aceite manualmente" do card de Signatários (issue #278). | ✅ |
| POST | `/reunioes/{id_reuniao}/signatarios/{signer_id}/lembrar` | Reenvia o email de assinatura para um signatário pendente. | ✅ |
| POST | `/reunioes/{id_reuniao}/transferir-facilitador` | Super admin troca o facilitador de uma reuniao por outro super admin. | ✅ |
| POST | `/reunioes/{id_reuniao}/trocar-transcricao` | Apaga transcrição, Ata e PDF preliminar e volta a reunião para PROGRAMADA, | ✅ |

## pops (`app/routers/pops/revisao.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/pops/{pop_id}/revisao/aprovar` | Aprovação do Revisor: EM_REVISAO → EM_VALIDACAO (auditado) + email ao | ✅ |
| POST | `/pops/{pop_id}/revisao/devolver` | Devolução do Revisor: EM_REVISAO → EM_ELABORACAO, comentários | ✅ |
| POST | `/pops/{pop_id}/validacao/aprovar` | Aprovação final do Validador: EM_VALIDACAO → EM_ASSINATURA (auditado) | ✅ |
| POST | `/pops/{pop_id}/validacao/devolver` | Devolução do Validador: EM_VALIDACAO → EM_ELABORACAO com etapa de | ✅ |
| GET | `/pops/{pop_id}/versao` | A Versão completa para leitura formal — mesma renderização das 11 | ✅ |

## rotinas (`app/routers/rotinas.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/rotinas` | As Rotinas de quem pede, com os ciclos em aberto e as Verificações. | ✅ |
| GET | `/rotinas/numeros` | A faixa e os cartões de Rotinas (issue #2406): as ativas no nome de | ✅ |
| POST | `/rotinas/{id_rotina}/ciclos/{inicio}/nao-realizada` | Não realizada pede anotação. | ✅ |
| POST | `/rotinas/{id_rotina}/ciclos/{inicio}/realizada` | Realizada é um clique, sem anotação. | ✅ |
| POST | `/rotinas/{id_rotina}/encerrar` | O Facilitador (ou o Super admin) encerra a qualquer momento, com anotação. | ✅ |
| POST | `/rotinas/{id_rotina}/frequencia` | O Facilitador (ou o Super admin) escolhe a frequência da Rotina que veio | ✅ |
| POST | `/rotinas/{id_rotina}/manter` | A revisão de 90 dias (issue #1944): o Facilitador (ou o Super admin) | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/acao-de-hoje` | A faixa "o que exige ação hoje" do início do módulo (issue #2000): casos | ✅ |
| GET | `/nsp/configuracao` | A configuração técnica do módulo, a única parte que o super admin | ✅ |
| GET | `/nsp/configuracao/qr-da-notificacao.png` | O QR único da notificação (issue #2046), para o cartaz e o papel de | ✅ |
| GET | `/nsp/inicio` | A página inicial do módulo: o Núcleo, quantos membros estão com a | ✅ |
| GET | `/nsp/notas-do-comite` | As notas que o Comitê de Conduta mandou ao Núcleo (issue #1850): só o | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_agenda.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/agenda` | Listar agenda | ✅ |
| POST | `/nsp/agenda` | Incluir evento | ✅ |
| PATCH | `/nsp/agenda/{item_id}` | Editar evento | ✅ |
| POST | `/nsp/agenda/{item_id}/resultado` | Registrar resultado | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_capacitacoes.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/capacitacoes` | Listar capacitacoes | ✅ |
| POST | `/nsp/capacitacoes` | Cadastrar capacitacao | ✅ |
| POST | `/nsp/capacitacoes/temas` | Incluir tema | ✅ |
| PATCH | `/nsp/capacitacoes/temas/{tema_id}` | Editar tema | ✅ |
| POST | `/nsp/capacitacoes/{capacitacao_id}/presenca` | Confirmar minha presenca | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_designacao.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/designacao/{caso_id}` | Opcoes da designacao | ✅ |
| POST | `/nsp/designacao/{caso_id}` | Designar quem investiga | ✅ |
| POST | `/nsp/designacao/{caso_id}/devolucao` | A Presidência devolve a investigação concluída, uma vez só, com motivo | ✅ |
| POST | `/nsp/designacao/{caso_id}/secoes-completas` | A Presidência pede as seções 5 a 10 a quem investiga. | ✅ |
| GET | `/nsp/investigacoes/{caso_id}` | A investigação abre só com login, para quem a designação aponta. O | ✅ |
| POST | `/nsp/investigacoes/{caso_id}/conclusao` | A conclusão, só de quem investiga: o retorno mínimo em todo caso, e as | ✅ |
| PUT | `/nsp/investigacoes/{caso_id}/retorno` | O rascunho do retorno, de quem investiga ou colabora. | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_documentos.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/documentos` | Todas as versões de todos os tipos, a mais nova primeiro em cada tipo. | ✅ |
| POST | `/nsp/documentos` | Publica a versão seguinte do tipo, que passa a ser a vigente. | ✅ |
| GET | `/nsp/documentos/{documento_id}` | Uma versão inteira, com o texto (o Regimento e o Plano lidos na tela). | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_documentos_assinatura.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/assinaturas-dos-documentos` | O último envio de cada versão assinada: quem já assinou e quem falta. | ✅ |
| POST | `/nsp/documentos/assinatura` | Grava a versão seguinte do tipo fora da vigência e a manda para os | ✅ |
| GET | `/nsp/documentos/{documento_id}/arquivo-assinado` | O link do PDF assinado da versão, válido por 10 minutos. Só dos tipos que | ✅ |
| POST | `/nsp/documentos/{documento_id}/assinatura/reconsultar` | Pergunta à assinatura eletrônica quem já assinou e aplica o mesmo | ✅ |
| POST | `/nsp/documentos/{documento_id}/assinatura/reenviar` | Cancela o envio aberto da versão e manda outro, com os signatários de | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_membros.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/membros` | Todas as Participações do Núcleo, encerradas inclusive, com o estado de | ✅ |
| POST | `/nsp/membros` | Cadastrar membro | ✅ |
| GET | `/nsp/membros/pessoas` | As pessoas ativas do cadastro, só id e nome, para escolher no cadastro. | ✅ |
| PATCH | `/nsp/membros/{participacao_id}` | Editar membro | ✅ |
| POST | `/nsp/membros/{participacao_id}/ausencia-da-presidencia` | Na ficha do suplente: o período em que ele responde pela Presidência. | ✅ |
| POST | `/nsp/membros/{participacao_id}/encerrar` | Encerra sem apagar: a vigência termina no dia (inclusive) e a linha | ✅ |
| POST | `/nsp/membros/{participacao_id}/renovar` | Estende o fim da vigência. A mesma Participação segue, com a trilha | ✅ |
| GET | `/nsp/membros/{participacao_id}/trilha` | Trilha do membro | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_mesmo_incidente.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/notificacoes/{caso_id}/parecidas` | As parecidas com o caso, com o que bateu em cada uma. | ✅ |
| DELETE | `/nsp/notificacoes/{caso_id}/vinculo` | Desfaz o vínculo: o caso volta a contar sozinho. | ✅ |
| PUT | `/nsp/notificacoes/{caso_id}/vinculo` | Vincula o caso ao principal: o principal passa a ter os relatos dele, e | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_notificacao_externa.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/notificacao-externa/{encaminhamento_id}` | O protocolo e o encaminhamento, para quem pode dar o ok. | ✅ |
| POST | `/nsp/notificacao-externa/{encaminhamento_id}/ok` | O ok com o número do sistema de destino. O segundo é 409. | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_notificacoes.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/notificacoes` | Notificações: todos os casos, para quem tem o recurso de casos. Quem | ✅ |
| POST | `/nsp/notificacoes` | O botão "Notificar incidente" do módulo: a identificação vem da sessão, | ✅ |
| POST | `/nsp/notificacoes/registro-rapido` | Relato, setor, data e origem. Quem registrou é o autor, pela sessão, e | ✅ |
| GET | `/nsp/notificacoes/{caso_id}` | Um caso do Núcleo. O caso que veio da Ouvidoria traz o que ela apurou | ✅ |
| GET | `/nsp/notificacoes/{notificacao_id}/anexos/{anexo_id}` | O arquivo do caso, entregue pelo backend: sem URL assinada, que valeria | ✅ |
| POST | `/nsp/publico/acompanhamento` | A página de acompanhamento: só o estado, em palavras simples. O limite | ❌ |
| POST | `/nsp/publico/notificacoes` | O formulário público, pelo QR ou pelo endereço. | ❌ |
| POST | `/nsp/publico/perguntas` | As perguntas do agente que ainda esperam resposta (issue #1991), com a | ❌ |
| POST | `/nsp/publico/respostas` | Quem notificou responde as perguntas, na confirmação ou no | ❌ |
| GET | `/nsp/publico/setores` | A lista de "Onde" do formulário: os setores ativos, pelo id. | ❌ |
| GET | `/nsp/publico/trilha` | Os botões da trilha do QR e as perguntas de cada um, com o texto do | ❌ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_notivisa.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/notivisa` | Os casos a notificar na Anvisa, do prazo legal mais perto ao mais longe. | ✅ |
| GET | `/nsp/notivisa/{notificacao_id}` | A Ficha do Notivisa do caso, sem o paciente. | ✅ |
| POST | `/nsp/notivisa/{notificacao_id}/complemento` | As seções 5 a 10 foram completadas no Notivisa; o caso sai da fila. | ✅ |
| POST | `/nsp/notivisa/{notificacao_id}/numero` | Grava o número que o Notivisa deu; o caso sai da fila. | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_prazos.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/configuracao/prazos` | A tabela inteira: quem só alcança a configuração lê sem editar. | ✅ |
| PUT | `/nsp/configuracao/prazos/{faixa}/{marco}` | Vale para os casos confirmados daqui para a frente. | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_recalibracao.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/configuracao/concordancia` | Concordancia do agente | ✅ |
| GET | `/nsp/recalibracao` | Tela da recalibracao | ✅ |
| POST | `/nsp/recalibracao/{marco}` | Grava a decisão, quem decidiu e quando, e conclui as pendências do marco. | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_recebimento.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/recebimento/{token}` | O resumo do caso encaminhado ao setor. | ❌ |
| POST | `/nsp/recebimento/{token}/recebido` | O clique em Recebido. O segundo clique, ou o que cruza com outro, é 410. | ❌ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_reunioes.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/reunioes` | As reuniões do Núcleo, por data, sem as canceladas, e o que a pessoa | ✅ |
| POST | `/nsp/reunioes` | A Presidência cria a reunião à mão, programada, e fica como | ✅ |
| GET | `/nsp/reunioes/atas/{documento_id}/arquivo-assinado` | O link do PDF da ata assinada, válido por 10 minutos. Só o documento | ✅ |
| POST | `/nsp/reunioes/calendario` | As doze ordinárias do ano, uma por mês, programadas. Mês que já tem | ✅ |
| POST | `/nsp/reunioes/rapidas` | A reunião rápida de segurança (issue #1777): data, setor, participantes | ✅ |
| GET | `/nsp/reunioes/{id_reuniao}/ata` | A ata em dez blocos e se a pessoa pode revisar e validar. | ✅ |
| PUT | `/nsp/reunioes/{id_reuniao}/ata` | A Presidência reescreve os blocos do agente antes de validar. Os | ✅ |
| POST | `/nsp/reunioes/{id_reuniao}/ata/reenviar` | A ata com o envelope cancelado (recusa ou cancelamento no painel) vai | ✅ |
| POST | `/nsp/reunioes/{id_reuniao}/ata/validar` | Só a Presidência, o suplente em exercício ou o Acesso pleno valida. | ✅ |
| POST | `/nsp/reunioes/{id_reuniao}/convocacao` | Um clique: e-mail nominal a quem conta para quórum, com data e hora | ✅ |
| POST | `/nsp/reunioes/{id_reuniao}/nao-instalada` | Sem quórum, a reunião fica como não instalada e nasce a reagendada, | ✅ |
| GET | `/nsp/reunioes/{id_reuniao}/pauta` | A pauta da reunião. Da data da pauta em diante ela é montada pelo | ✅ |
| PUT | `/nsp/reunioes/{id_reuniao}/pauta` | A Presidência ajusta a pauta montada: muda texto, tira, inclui item ou | ✅ |
| GET | `/nsp/reunioes/{id_reuniao}/presenca` | A presença registrada e o quórum apurado da reunião do Núcleo. | ✅ |
| PUT | `/nsp/reunioes/{id_reuniao}/presenca` | A Presidência registra a presença de cada pessoa. O registro novo | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_termo.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/membros/{participacao_id}/termo` | O último envio do membro: situação, erro e o link do documento. | ✅ |
| POST | `/nsp/membros/{participacao_id}/termo/liberar` | Libera o membro sem a assinatura eletrônica. Justificativa obrigatória, | ✅ |
| POST | `/nsp/membros/{participacao_id}/termo/reconsultar` | Pergunta à assinatura eletrônica e aplica o mesmo tratamento do | ✅ |
| POST | `/nsp/membros/{participacao_id}/termo/reenviar` | Cancela o envio anterior e gera outro documento, com outro identificador. | ✅ |
| GET | `/nsp/meu-termo` | Para a faixa das telas bloqueadas: a pessoa tem Termo pendente numa | ✅ |

## seguranca-do-paciente (`app/routers/seguranca_do_paciente_triagem.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/nsp/configuracao/cortes-de-frequencia` | Quem só alcança a configuração lê os cortes sem editar. | ✅ |
| PUT | `/nsp/configuracao/cortes-de-frequencia` | Os cortes novos valem para o que for calculado daqui para a frente. | ✅ |
| GET | `/nsp/triagem` | A fila de triagem: sem relato e sem quem notificou. | ✅ |
| POST | `/nsp/triagem/lote` | Confirma a sugestão de cada caso como veio. Um caso fora das faixas D e | ✅ |
| GET | `/nsp/triagem/{notificacao_id}` | A tela única: o caso, com os anexos, a sugestão (ou nenhuma) e o que o | ✅ |
| POST | `/nsp/triagem/{notificacao_id}` | Confirmar ou ajustar. Grava a linha da pessoa ao lado da sugestão e leva | ✅ |
| GET | `/nsp/triagem/{notificacao_id}/contexto` | A recorrência, os casos parecidos, a frequência e a prioridade para o | ✅ |
| POST | `/nsp/triagem/{notificacao_id}/encaminhamento` | Grava o encaminhamento, preservando o protocolo. Sem o Núcleo entre os | ✅ |

## pops (`app/routers/pops/setores.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/pops/setores` | Lista os Setores. Leitura aberta a todos os perfis do contexto POPs. | ✅ |
| POST | `/pops/setores` | Cria um Setor. Sigla é normalizada para maiúsculas (base do Código). | ✅ |
| GET | `/pops/setores/meus` | Setores do escopo do usuário — popula o select do formulário de criação. | ✅ |
| PATCH | `/pops/setores/{setor_id}` | Edita nome e/ou sigla de um Setor, mantendo a unicidade dos dois. | ✅ |

## admin (`app/routers/admin/super_admins.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/admin/super-admins` | Lista todos os participantes com access_profile super_admin (fonte da verdade). | ✅ |
| POST | `/admin/super-admins/{participante_id}/demote` | Rebaixa um participante de super admin. Motivo obrigatorio. Loga em audit_log. | ✅ |
| POST | `/admin/super-admins/{participante_id}/promote` | Promove um participante a super admin. Motivo obrigatorio. Loga em audit_log. | ✅ |

## admin (`app/routers/admin/taxonomia.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/admin/cargos` | List cargos | ✅ |
| POST | `/admin/cargos` | Create cargos | ✅ |
| DELETE | `/admin/cargos/{item_id}` | Archive cargos | ✅ |
| PATCH | `/admin/cargos/{item_id}` | Update cargos | ✅ |
| GET | `/admin/setores` | List setores | ✅ |
| POST | `/admin/setores` | Create setores | ✅ |
| DELETE | `/admin/setores/{item_id}` | Archive setores | ✅ |
| PATCH | `/admin/setores/{item_id}` | Update setores | ✅ |
| GET | `/admin/tipos-reuniao` | List tipos reuniao | ✅ |
| POST | `/admin/tipos-reuniao` | Create tipos reuniao | ✅ |
| DELETE | `/admin/tipos-reuniao/{item_id}` | Archive tipos reuniao | ✅ |
| PATCH | `/admin/tipos-reuniao/{item_id}` | Update tipos reuniao | ✅ |

## admin (`app/routers/admin/tecnologia.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/admin/tecnologia/chat` | A lista ao lado do chat (issue #1384): as Demandas, com o titulo e a | ✅ |
| GET | `/admin/tecnologia/desenvolvedores` | O "Quem cuida disto?" do resumo (ADR 0083, decisao 5). `padrao` marca | ✅ |
| GET | `/admin/tecnologia/entregas` | A aba Entregas como ritmo semanal (issue #1701, ADR 0092, decisoes 1 e 7). | ✅ |
| GET | `/admin/tecnologia/eu` | Se quem esta logado e Desenvolvedor (ADR 0083, decisao 2). | ✅ |
| GET | `/admin/tecnologia/projetos` | As opcoes do filtro Projeto do Quadro e das Entregas (issue #1967): o | ✅ |

## automacao (`app/routers/tecnologia_automacao.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/automacao/tecnologia/demandas/{demanda_id}/anexos` | Nome, tipo e URL assinada de cada anexo não apagado da Demanda. | ✅ |

## transcricao (`app/routers/transcricao.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/transcricao/voz` | Comando por voz (issue #35): recebe o áudio ditado e devolve o texto | ✅ |

## reunioes (`app/routers/transcricoes_sem_destino.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/transcricoes-sem-destino` | A fila, sem o texto, com a sugestão de quem olha. | ✅ |
| POST | `/transcricoes-sem-destino/{id_recibo}/criar-reuniao` | Cria a Reunião com esta Transcrição, como o `upload-transcricao`, com a | ✅ |
| POST | `/transcricoes-sem-destino/{id_recibo}/descartar` | Descartar apaga o texto e marca o recibo como apagado. | ✅ |
| POST | `/transcricoes-sem-destino/{id_recibo}/juntar` | Juntar e refazer a Ata: a segunda gravação entra depois da primeira e a | ✅ |
| POST | `/transcricoes-sem-destino/{id_recibo}/puxar` | Puxar para a sugerida ou Escolher outra: a Reunião agendada dele, sem | ✅ |

## admin (`app/routers/admin/usuarios.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| GET | `/admin/usuarios` | Lista participantes (incluindo inativos) com filtros e paginacao. | ✅ |
| POST | `/admin/usuarios` | Cria um novo participante. Loga CREATE_USUARIO em audit_log. | ✅ |
| POST | `/admin/usuarios/{externo_id}/merge` | Mescla participante externo com interno existente via RPC atomica. | ✅ |
| PATCH | `/admin/usuarios/{externo_id}/promote` | Promove participante externo a interno. | ✅ |
| DELETE | `/admin/usuarios/{participante_id}` | Hard delete. Motivo obrigatorio. Bloqueia auto-delete. | ✅ |
| GET | `/admin/usuarios/{participante_id}` | Detalhe + ultimos 20 audit logs em que o participante e actor ou target. | ✅ |
| PATCH | `/admin/usuarios/{participante_id}` | Atualizacao parcial. Loga EDIT_USUARIO com antes/depois por campo. | ✅ |
| POST | `/admin/usuarios/{participante_id}/grant-super-admin` | Concede flag is_super_admin=true. Motivo obrigatorio. | ✅ |
| PATCH | `/admin/usuarios/{participante_id}/perfil-ouvidoria` | Concede, troca ou revoga (null) o perfil da Ouvidoria de uma pessoa. | ✅ |
| POST | `/admin/usuarios/{participante_id}/reset-password` | Reseta senha no Supabase Auth. Motivo obrigatorio. | ✅ |
| POST | `/admin/usuarios/{participante_id}/revoke-super-admin` | Revoga flag is_super_admin=false. Motivo obrigatorio. | ✅ |
| GET | `/pops/admin/usuarios` | Lista pessoas para o admin POPs (conceder/revogar perfil, vínculos). | ✅ |
| PATCH | `/pops/admin/usuarios/{participante_id}/perfil-pop` | Concede, troca ou revoga (null) o perfil POP de uma pessoa. | ✅ |
| GET | `/pops/admin/usuarios/{participante_id}/setores` | Lista os Setores vinculados à pessoa. | ✅ |
| PUT | `/pops/admin/usuarios/{participante_id}/setores` | Substitui os vínculos pessoa↔Setor pelo conjunto informado. | ✅ |

## webhooks (`app/routers/webhooks.py`)

| Método | Rota | O que faz | Auth |
|--------|------|-----------|------|
| POST | `/webhooks/clicksign` | Recebe notificações da ClickSign sobre assinaturas e fechamento de documentos. | ❌ |
| POST | `/webhooks/deploy` | Uma versão subiu: Em produção nas Demandas do lote (ADR 0069, decisão 4). | ❌ |
| POST | `/webhooks/fireflies` | A gravação do Fireflies chega à Reunião pelo Código da gravação (ADR 0114, | ❌ |
| POST | `/webhooks/github` | A Demanda vinculada aprendendo do GitHub em segundos (ADR 0054, decisão 2). | ❌ |
| POST | `/webhooks/resend` | O e-mail que chegou em ouvidoria@ entra na Triagem de e-mail (ADR 0051). | ❌ |

---

**Totais:** 577 endpoints em 92 routers · 92% exigem auth.
