# Tabela do formulário do Núcleo no Notivisa 2.21.6

Gerada da tabela do Notivisa do sistema (`formulario_do_notivisa`). Copie o nome do tipo, a pergunta e a opção exatamente como estão aqui: resposta com outras palavras é recusada.

## Destinos

- `notivisa`: o formulário do Núcleo no Notivisa 2.21.6, com o tipo e a sublista
- `medicamento`: Farmácia (VigiMed), sem tipo
- `infeccao`: CCIH (Notivisa 1.0), sem tipo
- `transfusao`: Agência Transfusional (Notivisa 1.0), sem tipo
- `nenhum`: só quando a natureza é nao_e_do_nsp (na indeterminada, se não der para decidir)

## Os 22 tipos

### Acidentes do paciente

- Pergunta: Qual foi o mecanismo do acidente? (marque uma)
  - Ameaça à respiração (ameaça mecânica à respiração, afogamento / quase afogamento / confinamento a local com deficiência em oxigênio)
  - Exposição a efeitos de condições climáticas, desastres naturais ou outras forças da natureza
  - Exposição à substância química (envenenamento ou corrosão por substância química)
  - Força contundente (esmagamento, abrasão ou fricção / cisalhamento)
  - Força perfurante / penetrante (arranhão, corte, ruptura)
  - Lesão de pele associada a adesivos
  - Mecanismo de lesão por eletricidade
    - Óbito ou lesão grave de paciente associados a choque elétrico durante a assistência no serviço de saúde (Never event)
  - Mecanismo de lesão por onda de choque
  - Mecanismo de lesão por pressão do ar
  - Mecanismo de lesão por radiação
  - Mecanismo de lesão por ruído ou vibrações
  - Mecanismo térmico (fogo / sobreaquecimento / congelamento / frio excessivo)
    - Hipotermia
    - Queimadura
    - Óbito ou lesão grave de paciente associado à queimadura decorrente de qualquer fonte durante a assistência no serviço de saúde (Never event)

### Broncoaspiração

- Pergunta: Processo / dispositivo envolvido (marque uma)
  - Alimentação / hidratação oral
  - Paciente em decúbito inadequado
  - Procedimento endoscópico
  - Traqueostomia
  - Tubo orotraqueal
  - Uso de sondas para dietas

### Incidentes envolvendo intubação traqueal

- Pergunta: Problema ocorrido (marque uma)
  - Estenose traqueal
  - Extubação acidental
  - Falhas na insuflação do balonete
  - Lesão traqueal
  - Múltiplas tentativas de intubação sem sucesso
  - Obstrução do tubo
  - Perfuração
  - Traumas na cavidade oral
  - Tubo inserido em local errado
  - Ventilação unilateral

### Incidentes relacionados a falhas em procedimentos cirúrgicos

- Pergunta: Problema ocorrido (marque uma)
  - Abertura involuntária da ferida operatória (deiscência)
  - Embolia pulmonar após a cirurgia
  - Exodontia de dente errado (Never event)
  - Exposição repentina de órgãos pela ferida operatória após a cirurgia (evisceração)
  - Falhas durante procedimentos anestésicos
    - Complicações cardiovasculares
    - Complicações neurológicas
    - Hematoma
    - Parestesia / lesão de nervo
    - Reação alérgica
  - Hemorragia durante / após a cirurgia
  - Lesão de órgão durante a cirurgia / perfuração
  - Lesão por posicionamento cirúrgico
  - Perda de peça anatomopatológica
  - Procedimento cirúrgico realizado em local errado (Never event)
  - Procedimento cirúrgico realizado no lado errado do corpo (Never event)
  - Procedimento cirúrgico realizado no paciente errado (Never event)
  - Queimadura por bisturi elétrico
  - Realização de cirurgia errada em um paciente (Never event)
  - Retenção não intencional de corpo estranho em um paciente após a cirurgia (Never event)
  - Trombose venosa profunda após cirurgia
  - Óbito intra-operatório ou imediatamente pós-operatório / pós-procedimento em paciente ASA Classe 1 (Never event)

### Incidentes relacionados a falhas em processo ou procedimento clínico

- Pergunta: Procedimento / Processo envolvido (marque uma)
  - Triagem
  - Consulta
  - Diagnóstico Clínico
  - Exame diagnóstico / exame invasivo
  - Rastreio / prevenção / exame periódico
  - Procedimento / tratamento
  - Internação
- Pergunta: Problema ocorrido (marque uma)
  - Incompleto / inadequado
  - Indisponível
  - Membro / lado / região anatômica errada
  - Não efetuado quando indicado
  - Paciente errado
  - Perfuração de órgãos
  - Procedimento / tratamento / intervenção errada
  - Suspensão
  - Suspensão / atraso falta de recursos humanos
  - Suspensão / atraso por falta de recurso material/equipamento
  - Óbito ou lesão grave de paciente associado ao uso de contenção física ou grades da cama durante a assistência no serviço de saúde (Never event)

### Incidentes relacionados a falhas na administração de dietas

- Pergunta: Procedimento / Processo envolvido (marque uma)
  - Prescrição
  - Requisição
  - Preparação
  - Fornecimento
  - Apresentação
  - Distribuição
  - Entrega
  - Administração
  - Armazenamento
- Pergunta: Problema ocorrido (marque uma)
  - Armazenamento em condições inadequadas
  - Atraso na prescrição
  - Consistência errada
  - Desabastecimento
  - Dieta errada
  - Dieta prescrita e não administrada
  - Frequência errada
  - Local errado / via de administração errada
  - Não prescrita
  - Paciente errado
  - Quantidade errada

### Incidentes relacionados a falhas na administração de oxigênio ou outros gases medicinais

- Pergunta: Procedimento / Processo envolvido (marque uma)
  - Rotulagem dos cilindros / código de cores
  - Prescrição
  - Administração
  - Entrega
  - Fornecimento / requisição
  - Armazenamento
- Pergunta: Problema ocorrido (marque uma)
  - Armazenamento errado
  - Concentração errada
  - Contaminação do gás (Never event)
  - Contraindicação
  - Gás errado (Never event)
  - Modo de administração errada
  - Paciente errado
  - Prescrito e não administrado
  - Velocidade / fluxo errado

### Incidentes relacionados a falhas na assistência ao parto e nascimento

- Pergunta: Problema ocorrido (marque uma)
  - Complicações devido ao quadro de hipertensão arterial específica da gravidez, não identificada ou não tratada durante o pré-natal
  - Desaparecimento do corpo do recém-nascido que foi à óbito (Never event)
  - Hemorragia materna durante ou após o parto
  - Lesão de recém-nascido associada ao trabalho de parto ou parto
  - Near miss materno ou morbidade materna grave
  - Perfuração de órgãos do recém-nascido durante o parto ou em outros procedimentos
  - Perfuração de órgãos maternos durante o parto
  - Queda do recém-nascido durante o parto (Never event)
  - Rotura uterina
  - Sofrimento fetal (por conduta / avaliação inadequada)
  - Troca de bebês (Never event)
  - Óbito neonatal por asfixia perinatal
  - Óbito ou lesão grave de recém-nascido associado(a) ao trabalho de parto, ou parto em gestação de baixo risco (Never event)
  - Óbito ou lesão materna associada ao trabalho de parto ou parto
  - Óbito ou lesão materna grave associado(a) ao trabalho de parto ou parto em gestação de baixo risco (Never event)

### Incidentes relacionados a falhas na assistência odontológica

- Pergunta: Problema ocorrido (marque uma)
  - Comunicação buco-sinusal
  - Extravasamento de substâncias químicas
  - Fratura de dentes
  - Fratura de instrumento durante o procedimento
  - Fratura óssea
  - Ingestão ou aspiração de objetos estranhos
  - Laceração de tecidos
  - Lesão de Articulação Temporomandibular - ATM
  - Lesões nos nervos sensitivos ou motores
  - Lesões oculares
  - Luxação de dentes
  - Necrose pulpar
  - Osteonecrose
  - Perfuração de furca
  - Perfuração radicular
  - Trismo
  - Úlceras

### Incidentes relacionados a falhas na assistência radiológica / radioterápica / medicina nuclear

- Pergunta: Procedimento / Processo envolvido (marque uma)
  - Ultrassonografia
  - Tomografia computadorizada
  - Ressonância magnética
  - Radiologia geral
  - Radiologia odontológica
  - Radiologia intervencionista
  - Radioterapia
  - Mamografia
  - Exame ou tratamento com material radioativo (Medicina Nuclear)
- Pergunta: Problema ocorrido (marque uma)
  - Alterações cardiológicas (arritmias, depressão da contratilidade miocárdica, edema pulmonar cardiogênico)
  - Alterações da pele (alopecia transitória, eritema e necrose cutânea), do cristalino (cataratas) ou das gônadas (esterilidade)
  - Aquecimento dos tecidos / queimadura
  - Cavitação acústica
  - Colisão com material ferromagnético
  - Mutação celular
  - Queda de peça ou parte do equipamento sobre o paciente
  - Radiodermatite
  - Reação alérgica ao contraste
  - Reações vasovagais (hipotensão, bradicardia)
  - Óbito ou lesão grave de paciente ou colaborador associado à introdução de objeto metálico em área de Ressonância Magnética (Never event)
  - Óbito ou lesão grave resultante de falha no acompanhamento ou na comunicação dos resultados de exames radiológicos/de radiodiagnóstico (Never event)

### Incidentes relacionados a falhas na diálise peritoneal

- Pergunta: Problema ocorrido (marque uma)
  - Administração da solução em temperatura inadequada
  - Administração da solução errada
  - Administração de volume de solução de diálise errada
  - Desconexão / deslocamento acidental do cateter de diálise peritoneal
  - Extravasamento de líquido ao redor do cateter / tecido subcutâneo
  - Granuloma do orifício de saída
  - Lesões de pele na região do óstio do cateter de diálise peritoneal
  - Obstrução do cateter de diálise peritoneal
  - Perfuração intestinal

### Incidentes relacionados a falhas na documentação

- Pergunta: Documento envolvido (marque uma)
  - Formulários
  - Instruções / informações / procedimentos / protocolos
  - Listas de verificação / check lists
  - Prontuário do paciente
  - Relatórios / resultados / imagens
  - Requisições / pedidos / prescrições
  - Tabelas / registros de profissionais de saúde / avaliações / recomendações
- Pergunta: Problema ocorrido (marque uma)
  - Atraso no acesso ao documento
  - Ausência de registro
  - Documento em falta ou indisponível
  - Documento entregue para paciente errado ou documento errado
  - Informação ambígua / ilegível / incompleta / incorreta

### Incidentes relacionados a falhas na hemodiálise

- Pergunta: Problema ocorrido (marque uma)
  - Coagulação do sistema extracorpóreo
  - Desconexão acidental da agulha de punção da fístula arteriovenosa às linhas de hemodiálise
  - Desconexão acidental do cateter às linhas de hemodiálise
  - Embolia pulmonar relacionada à hemodiálise
  - Exteriorização ou saída acidental da agulha de punção da fístula arteriovenosa
  - Exteriorização ou saída acidental do cateter de hemodiálise
  - Falha na identificação da máquina de hemodiálise
  - Falha na identificação de dialisador ou das linhas de hemodiálise
  - Falhas relacionadas ao fluxo de sangue na fístula arteriovenosa
  - Falhas relacionadas ao fluxo de sangue no cateter de hemodiálise
  - Hematoma durante a passagem do cateter de hemodiálise
  - Hemólise relacionada à hemodiálise
  - Hipotensão
  - Infiltração, edema ou hematoma na fístula arteriovenosa
  - Pirogenia
  - Pneumotórax durante a passagem do cateter de hemodiálise
  - Pseudoaneurisma na fístula arteriovenosa
  - Punção arterial acidental durante inserção do cateter de hemodiálise
  - Rotura da fístula arteriovenosa
  - Sangramento pelo óstio do cateter de hemodiálise
  - Tromboembolia relacionada à hemodiálise

### Incidentes relacionados a falhas na identificação do paciente

- Pergunta: Mecanismo de identificação envolvido (marque uma)
  - Pulseira de identificação
  - Identificação do leito
  - Etiquetas / rótulos
  - Prontuário / fichas de atendimento
  - Dois ou mais mecanismos de identificação
- Pergunta: Problema ocorrido (marque uma)
  - Ausência de insumos para a identificação
  - Incompleto / inadequado
  - Incorreto
  - Informação apagada / danificada / falha na impressão
  - Não efetuada quando indicada
  - Não realizada a conferência da identificação
  - Troca de nome dos pacientes

### Incidentes relacionados a falhas nas atividades administrativas

- Pergunta: Procedimento / Processo envolvido (marque uma)
  - Marcação / agendamento
  - Lista de espera
  - Regulação / referenciamento
  - Autorização de procedimentos por convênios de saúde
  - Admissão
  - Alta
  - Transferência de paciente interinstitucional
  - Transferência de paciente intersetorial
  - Transferência entre equipes / transição de cuidado
  - Consentimento informado
- Pergunta: Problema ocorrido (marque uma)
  - Equivocado(a)
  - Incompleto / inadequado
  - Indisponível
  - Não efetuado quando indicado
  - Paciente errado

### Incidentes relacionados a falhas no cuidado / proteção do paciente

- Pergunta: Problema ocorrido (marque uma)
  - Agressão ao paciente (física / verbal)
  - Alta ou liberação de paciente de qualquer idade que seja incapaz de tomar decisões, para outra pessoa não autorizada (Never event).
  - Evasão do paciente
  - Falta de adesão ao tratamento
  - Inseminação artificial ou fertilização in vitro com o esperma do doador errado ou com o óvulo errado (Never event)
  - Sequestro de paciente
  - Suicídio de paciente, tentativa de suicídio, dano auto infligido que resulte em lesão grave durante a assistência dentro do serviço de saúde (Never event).
  - Óbito ou lesão grave de paciente associado à fuga do paciente (Never event)

### Incidentes relacionados a falhas nos procedimentos endoscópicos

- Pergunta: Problema ocorrido (marque uma)
  - Abdome agudo perfurativo
  - Dor e distensão abdominal
  - Perfuração de órgãos após procedimentos endoscópicos
  - Preparo inadequado para realização do exame
  - Sangramento durante ou após procedimentos endoscópicos levando à internação, reintervenção endoscópica e/ou cirúrgica

### Incidentes relacionados a falhas ocorridas em laboratórios clínicos ou de patologia

- Pergunta: Problema ocorrido (marque uma)
  - Coleta errada
  - Falha na identificação de espécime / amostra
  - Falha no acondicionamento de espécime / amostra
  - Paciente errado
  - Perda / extravio de espécime / amostra
  - Processamento errado
  - Resultado errado
  - Troca de espécime / amostra
  - Óbito ou lesão grave de paciente resultante de perda irrecuperável de amostra biológica insubstituível (Never event)
  - Óbito ou lesão grave resultante de falha no acompanhamento ou na comunicação dos resultados de exames laboratoriais ou de patologia clínica (Never event)
- Pergunta: Em que fase do processo ocorreu o incidente / evento adverso? (marque uma)
  - Fase analítica
  - Fase pré-analítica
  - Fase pós-analítica

### Incidentes relacionados à assistência à saúde envolvendo cateter / sonda / outros dispositivos

- Pergunta: Tipo de cateter / sonda / dispositivo (marque uma)
  - Cateter venoso / arterial
  - Dispositivo para incontinência urinária não invasivo
  - Sonda / cateter de aspiração
  - Sonda / cateter enteral
  - Sonda / cateter gástrico
  - Sonda / cateter vesical
- Pergunta: Problema ocorrido (marque uma)
  - Embolia
  - Flebite
  - Hematoma durante tentativa de passagem de cateter
  - Inapropriado para a função / calibre errado para o tipo de procedimento
  - Infiltração / extravasamento de soluções próximo à região do cateter
  - Inserção errada / local errado
  - Isquemia local ou de extremidade
  - Lesão acidental de vasos ou nervos durante passagem de cateter
  - Obstrução
  - Perda / deslocamento / desconexão acidental
  - Perfuração de órgãos
  - Pneumotórax durante a passagem do cateter
  - Remoção traumática

### Lesão por pressão

- Pergunta: Classificação da lesão por pressão: (marque uma)
  - Em membranas mucosas
  - Estágio 1 (pele íntegra com eritema que não embranquece)
  - Estágio 2 (perda parcial da espessura da pele com exposição da derme)
  - Estágio 3 (perda total da espessura da pele) - Never event
  - Estágio 4 (perda total da espessura da pele e perda tissular) - Never event
  - Não Classificável (perda total da espessura da pele e perda tissular não visível) - Never event
  - Tissular Profunda (descoloração vermelho escura, marrom ou púrpura, persistente e que não embranquece)
- Pergunta: Envolveu dispositivo para a saúde (cateteres, sondas ou equipamentos): (marque uma)
  - Não
  - Sim, cateter intravenoso
  - Sim, sonda / cateter enteral
  - Sim, sonda / cateter gástrico
  - Sim, sonda / cateter retal
  - Sim, sonda / cateter vesical
  - Sim, tubo orotraqueal / traqueostomia / cateter / cânula nasal

### Queda do paciente

- Pergunta: Tipo de queda (marque uma)
  - Desmaio
  - Escorregar
  - Perda do equilíbrio
  - Tropeçar
- Pergunta: Queda envolvendo / local do incidente (marque uma ou mais (lista))
  - Banheiro
  - Berço
  - Cadeira / poltrona
  - Cadeira de rodas
  - Cadeira higiênica
  - Cama / leito
  - Consultório
  - Corredor
  - Enquanto transportado / apoiado por outro indivíduo
  - Equipamento terapêutico / diagnóstico
  - Escadas / degraus
  - Incubadora
  - Maca
  - Mesa cirúrgica
  - Própria altura
  - Quarto / enfermaria
  - Sala de espera
  - Vaso sanitário
- Pergunta: Problema ocorrido (marque uma)
  - Lesão grave associada à queda do paciente durante prestação de cuidados / atendimento (Never event)
  - Óbito associado à queda do paciente durante prestação de cuidados / atendimento (Never event)

### Tromboembolismo venoso (TEV)

Sem sublista: só o relato.
